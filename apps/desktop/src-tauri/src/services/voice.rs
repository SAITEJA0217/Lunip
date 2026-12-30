use crate::windows::hidden_command;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, serde::Serialize)]
pub struct AudioDeviceInfo {
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct VoiceStatus {
    pub recording: bool,
    pub whisper_binary_available: bool,
    pub whisper_binary_path: Option<String>,
    pub available_models: Vec<ModelStatus>,
    pub tts_available: bool,
    pub models_dir: String,
    pub readiness_state: String,
    pub readiness_message: String,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ModelStatus {
    pub id: String,
    pub name: String,
    pub languages: String,
    pub size_mb: u32,
    pub license: String,
    pub installed: bool,
    pub valid_size: bool,
    pub path: String,
}

pub struct VoiceRecorderState {
    pub is_recording: Arc<Mutex<bool>>,
    pub samples: Arc<Mutex<Vec<f32>>>,
    pub sample_rate: Arc<Mutex<u32>>,
    pub stream_holder: Mutex<Option<SendStream>>,
}

#[allow(dead_code)]
pub struct SendStream(cpal::Stream);
unsafe impl Send for SendStream {}
unsafe impl Sync for SendStream {}

impl Default for VoiceRecorderState {
    fn default() -> Self {
        Self {
            is_recording: Arc::new(Mutex::new(false)),
            samples: Arc::new(Mutex::new(Vec::new())),
            sample_rate: Arc::new(Mutex::new(16000)),
            stream_holder: Mutex::new(None),
        }
    }
}

pub fn list_input_devices() -> Result<Vec<AudioDeviceInfo>, String> {
    let host = cpal::default_host();
    let default_name = host
        .default_input_device()
        .and_then(|d| d.name().ok())
        .unwrap_or_default();

    let devices = host
        .input_devices()
        .map_err(|e| format!("Failed to enumerate audio input devices: {}", e))?;

    let mut list = Vec::new();
    for dev in devices {
        if let Ok(name) = dev.name() {
            list.push(AudioDeviceInfo {
                is_default: name == default_name,
                name,
            });
        }
    }
    Ok(list)
}

pub fn models_directory(app_data_dir: &Path) -> PathBuf {
    let workspace_models = PathBuf::from("data").join("models");
    if workspace_models.exists() {
        workspace_models
    } else {
        app_data_dir.join("models")
    }
}

pub fn find_whisper_binary(models_dir: &Path) -> Option<PathBuf> {
    let mut candidates = vec![
        models_dir.join("whisper-cli.exe"),
        models_dir.join("main.exe"),
        PathBuf::from("data").join("models").join("whisper-cli.exe"),
        PathBuf::from("whisper-cli.exe"),
    ];

    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join("whisper-cli.exe"));
            candidates.push(parent.join("models").join("whisper-cli.exe"));
        }
    }

    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            candidates.push(dir.join("whisper-cli.exe"));
        }
    }

    candidates.into_iter().find(|p| p.exists() && p.is_file())
}

pub fn get_model_catalog(models_dir: &Path) -> Vec<ModelStatus> {
    let defs = [
        (
            "ggml-tiny.en",
            "Whisper Tiny (English)",
            "English",
            75,
            "MIT (OpenAI Whisper / whisper.cpp)",
            "ggml-tiny.en.bin",
        ),
        (
            "ggml-base",
            "Whisper Base (Multilingual: EN + TE)",
            "English, Telugu, Multilingual",
            142,
            "MIT (OpenAI Whisper / whisper.cpp)",
            "ggml-base.bin",
        ),
        (
            "ggml-small",
            "Whisper Small (High Accuracy EN + TE)",
            "English, Telugu, Multilingual",
            466,
            "MIT (OpenAI Whisper / whisper.cpp)",
            "ggml-small.bin",
        ),
    ];

    defs.iter()
        .map(|(id, name, langs, size, license, file)| {
            let p = models_dir.join(file);
            let meta = std::fs::metadata(&p).ok();
            let installed = meta.is_some();
            // Valid GGML models are > 1 MB
            let valid_size = meta.map(|m| m.len() > 1_000_000).unwrap_or(false);
            ModelStatus {
                id: (*id).to_string(),
                name: (*name).to_string(),
                languages: (*langs).to_string(),
                size_mb: *size,
                license: (*license).to_string(),
                installed,
                valid_size,
                path: p.to_string_lossy().to_string(),
            }
        })
        .collect()
}

pub fn compute_file_sha256(path: &Path) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("Failed to read '{}': {}", path.display(), e))?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Ok(hex::encode(hasher.finalize()))
}

pub fn start_audio_capture(
    state: &VoiceRecorderState,
    preferred_device: Option<&str>,
) -> Result<(), String> {
    let host = cpal::default_host();
    let device = if let Some(pref) = preferred_device {
        if pref != "default" && !pref.is_empty() {
            host.input_devices()
                .ok()
                .and_then(|mut devs| devs.find(|d| d.name().ok().as_deref() == Some(pref)))
                .or_else(|| host.default_input_device())
        } else {
            host.default_input_device()
        }
    } else {
        host.default_input_device()
    }
    .ok_or_else(|| "No microphone input device available.".to_string())?;

    let config = device
        .default_input_config()
        .map_err(|e| format!("Failed to get microphone config: {}", e))?;

    let sr = config.sample_rate().0;
    let channels = config.channels() as usize;
    *state.sample_rate.lock().unwrap() = sr;
    state.samples.lock().unwrap().clear();
    *state.is_recording.lock().unwrap() = true;

    let samples_ref = Arc::clone(&state.samples);
    let recording_flag = Arc::clone(&state.is_recording);

    let stream = match config.sample_format() {
        cpal::SampleFormat::F32 => device.build_input_stream(
            &config.into(),
            move |data: &[f32], _| {
                if !*recording_flag.lock().unwrap() {
                    return;
                }
                let mut buf = samples_ref.lock().unwrap();
                for frame in data.chunks(channels) {
                    let mono: f32 = frame.iter().sum::<f32>() / channels as f32;
                    buf.push(mono);
                }
            },
            |err| eprintln!("Audio capture error: {}", err),
            None,
        ),
        cpal::SampleFormat::I16 => device.build_input_stream(
            &config.into(),
            move |data: &[i16], _| {
                if !*recording_flag.lock().unwrap() {
                    return;
                }
                let mut buf = samples_ref.lock().unwrap();
                for frame in data.chunks(channels) {
                    let mono: f32 =
                        frame.iter().map(|&s| s as f32 / i16::MAX as f32).sum::<f32>()
                            / channels as f32;
                    buf.push(mono);
                }
            },
            |err| eprintln!("Audio capture error: {}", err),
            None,
        ),
        _ => return Err("Unsupported microphone sample format.".to_string()),
    }
    .map_err(|e| format!("Failed to build audio stream: {}", e))?;

    stream
        .play()
        .map_err(|e| format!("Failed to start microphone stream: {}", e))?;

    *state.stream_holder.lock().unwrap() = Some(SendStream(stream));
    Ok(())
}

pub fn stop_and_transcribe(
    state: &VoiceRecorderState,
    models_dir: &Path,
    model_id: &str,
    language: &str,
) -> Result<String, String> {
    *state.is_recording.lock().unwrap() = false;
    *state.stream_holder.lock().unwrap() = None;

    let raw_samples = state.samples.lock().unwrap().clone();
    let src_rate = *state.sample_rate.lock().unwrap();

    if raw_samples.len() < (src_rate as usize / 4) {
        return Err("Recording too short. Hold the microphone button while speaking.".to_string());
    }

    // Resample to 16kHz mono for Whisper
    let resampled = resample_linear(&raw_samples, src_rate, 16000);
    let temp_wav = std::env::temp_dir().join(format!("avesya-voice-{}.wav", uuid::Uuid::new_v4()));

    let spec = hound::WavSpec {
        channels: 1,
        sample_rate: 16000,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };
    {
        let mut writer =
            hound::WavWriter::create(&temp_wav, spec).map_err(|e| e.to_string())?;
        for s in resampled {
            let amp = (s.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
            writer.write_sample(amp).map_err(|e| e.to_string())?;
        }
        writer.finalize().map_err(|e| e.to_string())?;
    }

    let whisper_bin = find_whisper_binary(models_dir).ok_or_else(|| {
        let _ = std::fs::remove_file(&temp_wav);
        "Local Whisper binary (whisper-cli.exe) not found in data/models/. Run scripts/setup-models.ps1 to install offline speech recognition.".to_string()
    })?;

    let model_file = match model_id {
        "ggml-tiny.en" => "ggml-tiny.en.bin",
        "ggml-small" => "ggml-small.bin",
        _ => "ggml-base.bin",
    };
    let model_path = models_dir.join(model_file);
    if !model_path.exists() {
        let _ = std::fs::remove_file(&temp_wav);
        return Err(format!(
            "Speech model '{}' is not installed at '{}'. Run scripts/setup-models.ps1 or download it in Settings.",
            model_id,
            model_path.display()
        ));
    }

    let lang_flag = match language {
        "en" => "en",
        "te" => "te",
        _ => "auto",
    };

    let output = hidden_command(&whisper_bin.to_string_lossy())
        .args([
            "-m",
            &model_path.to_string_lossy(),
            "-f",
            &temp_wav.to_string_lossy(),
            "-l",
            lang_flag,
            "--no-timestamps",
            "-nt",
        ])
        .output();

    let _ = std::fs::remove_file(&temp_wav);

    let out = output.map_err(|e| format!("Failed to run whisper-cli: {}", e))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Whisper transcription failed: {}", err));
    }

    let transcript = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if transcript.is_empty() {
        Err("No speech detected in recording.".to_string())
    } else {
        Ok(transcript)
    }
}

pub fn resample_linear(input: &[f32], from_rate: u32, to_rate: u32) -> Vec<f32> {
    if input.is_empty() || from_rate == 0 || to_rate == 0 {
        return Vec::new();
    }
    if from_rate == to_rate {
        return input
            .iter()
            .map(|&s| if s.is_finite() { s.clamp(-1.0, 1.0) } else { 0.0 })
            .collect();
    }
    let ratio = from_rate as f64 / to_rate as f64;
    let out_len = ((input.len() as f64) / ratio).round() as usize;
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let pos = i as f64 * ratio;
        let idx = (pos.floor() as usize).min(input.len() - 1);
        let frac = (pos - idx as f64) as f32;
        let raw_a = input[idx];
        let a = if raw_a.is_finite() { raw_a } else { 0.0 };
        let raw_b = input.get(idx + 1).copied().unwrap_or(a);
        let b = if raw_b.is_finite() { raw_b } else { a };
        out.push((a + (b - a) * frac).clamp(-1.0, 1.0));
    }
    out
}

pub struct TtsState {
    pub active_child: Mutex<Option<std::process::Child>>,
}

impl Default for TtsState {
    fn default() -> Self {
        Self {
            active_child: Mutex::new(None),
        }
    }
}

pub fn stop_local_sapi(tts: &TtsState) {
    if let Ok(mut guard) = tts.active_child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

pub fn speak_local_sapi_tracked(text: &str, rate: i32, tts: &TtsState) -> Result<(), String> {
    stop_local_sapi(tts);
    let clean: String = text
        .chars()
        .filter(|c| c.is_alphanumeric() || " .,!?-:'()".contains(*c))
        .take(350)
        .collect();
    if clean.is_empty() {
        return Ok(());
    }
    let clamped_rate = rate.clamp(-5, 5);
    let ps_script = format!(
        "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = {}; $s.Speak('{}');",
        clamped_rate,
        clean.replace('\'', "''")
    );
    let child = hidden_command("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &ps_script,
        ])
        .spawn()
        .map_err(|e| format!("Windows SAPI TTS failed: {}", e))?;
    if let Ok(mut guard) = tts.active_child.lock() {
        *guard = Some(child);
    }
    Ok(())
}

pub fn speak_local_sapi(text: &str, rate: i32) -> Result<(), String> {
    // Sanitize text strictly: strip quotes/backticks/control chars so no script injection is possible
    let clean: String = text
        .chars()
        .filter(|c| c.is_alphanumeric() || " .,!?-:'()".contains(*c))
        .take(300)
        .collect();
    if clean.is_empty() {
        return Ok(());
    }
    let clamped_rate = rate.clamp(-5, 5);
    let ps_script = format!(
        "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = {}; $s.Speak('{}');",
        clamped_rate,
        clean.replace('\'', "''")
    );
    hidden_command("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &ps_script,
        ])
        .spawn()
        .map_err(|e| format!("Windows SAPI TTS failed: {}", e))?;
    Ok(())
}

pub fn verify_sha256(path: &Path, expected_hex: &str) -> Result<bool, String> {
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    let actual = hex::encode(hasher.finalize());
    Ok(actual.eq_ignore_ascii_case(expected_hex))
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContinuousVoiceEvent {
    pub state: String, // "listening" | "processing" | "transcript" | "error" | "stopped"
    pub message: Option<String>,
    pub transcript: Option<String>,
}

pub struct ContinuousVoiceState {
    pub active: Arc<AtomicBool>,
    pub handle: Mutex<Option<std::thread::JoinHandle<()>>>,
}

impl Default for ContinuousVoiceState {
    fn default() -> Self {
        Self {
            active: Arc::new(AtomicBool::new(false)),
            handle: Mutex::new(None),
        }
    }
}

pub fn check_microphone_permission() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // Check Windows microphone privacy consent via hidden reg query
        for key in [
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged",
        ] {
            if let Ok(out) = hidden_command("reg")
                .args(["query", key, "/v", "Value"])
                .output()
            {
                let text = String::from_utf8_lossy(&out.stdout).to_lowercase();
                if text.contains("deny") {
                    return Err("Microphone access is denied in Windows Privacy Settings. Enable microphone access for desktop apps in Settings > Privacy & security > Microphone.".to_string());
                }
            }
        }
    }

    let host = cpal::default_host();
    if host.default_input_device().is_none() {
        return Err("No microphone input device detected. Connect a microphone and try again.".to_string());
    }
    Ok(())
}

fn is_non_speech_transcript(text: &str) -> bool {
    let t = text.trim();
    if t.is_empty() {
        return true;
    }
    let lower = t.to_lowercase();
    lower == "[blank_audio]"
        || lower == "[music]"
        || lower == "[music] [music]"
        || lower.starts_with('(') && lower.ends_with(')')
        || lower.starts_with('[') && lower.ends_with(']')
}

fn transcribe_buffer(
    raw_samples: &[f32],
    src_rate: u32,
    whisper_bin: &Path,
    model_path: &Path,
    language: &str,
) -> Result<String, String> {
    let resampled = resample_linear(raw_samples, src_rate, 16000);
    let temp_wav =
        std::env::temp_dir().join(format!("avesya-vad-{}.wav", uuid::Uuid::new_v4()));

    let spec = hound::WavSpec {
        channels: 1,
        sample_rate: 16000,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };
    {
        let mut writer = hound::WavWriter::create(&temp_wav, spec).map_err(|e| e.to_string())?;
        for s in resampled {
            let amp = (s.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
            writer.write_sample(amp).map_err(|e| e.to_string())?;
        }
        writer.finalize().map_err(|e| e.to_string())?;
    }

    let lang_flag = match language {
        "en" => "en",
        "te" => "te",
        _ => "auto",
    };

    let output = hidden_command(&whisper_bin.to_string_lossy())
        .args([
            "-m",
            &model_path.to_string_lossy(),
            "-f",
            &temp_wav.to_string_lossy(),
            "-l",
            lang_flag,
            "--no-timestamps",
            "-nt",
        ])
        .output();

    let _ = std::fs::remove_file(&temp_wav);
    let out = output.map_err(|e| format!("Failed to run whisper-cli: {}", e))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Whisper transcription failed: {}", err.trim()));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn stop_continuous_mode(state: &ContinuousVoiceState) {
    state.active.store(false, Ordering::SeqCst);
    if let Ok(mut guard) = state.handle.lock() {
        if let Some(h) = guard.take() {
            let _ = h.join();
        }
    }
}

pub fn start_continuous_mode(
    app: AppHandle,
    state: &ContinuousVoiceState,
    manual_recorder: &VoiceRecorderState,
    models_dir: PathBuf,
    preferred_device: Option<String>,
    model_id: String,
    language: String,
) -> Result<(), String> {
    if *manual_recorder.is_recording.lock().unwrap() {
        return Err("Manual microphone recording is currently active. Stop it before enabling Continuous Voice Mode.".to_string());
    }
    if state.active.load(Ordering::SeqCst) {
        return Ok(());
    }

    check_microphone_permission()?;

    let whisper_bin = find_whisper_binary(&models_dir).ok_or_else(|| {
        "Local Whisper binary (whisper-cli.exe) not found. Run scripts/setup-models.ps1 first.".to_string()
    })?;
    let model_file = match model_id.as_str() {
        "ggml-tiny.en" => "ggml-tiny.en.bin",
        "ggml-small" => "ggml-small.bin",
        _ => "ggml-base.bin",
    };
    let model_path = models_dir.join(model_file);
    if !model_path.exists() {
        return Err(format!(
            "Speech model '{}' is not installed at '{}'.",
            model_id,
            model_path.display()
        ));
    }

    let host = cpal::default_host();
    let device = if let Some(ref pref) = preferred_device {
        if pref != "default" && !pref.is_empty() {
            host.input_devices()
                .ok()
                .and_then(|mut devs| devs.find(|d| d.name().ok().as_deref() == Some(pref)))
                .or_else(|| host.default_input_device())
        } else {
            host.default_input_device()
        }
    } else {
        host.default_input_device()
    }
    .ok_or_else(|| "No microphone input device available.".to_string())?;

    let config = device
        .default_input_config()
        .map_err(|e| format!("Failed to read microphone config: {}", e))?;

    let sr = config.sample_rate().0;
    let channels = config.channels() as usize;
    let active_flag = Arc::clone(&state.active);
    active_flag.store(true, Ordering::SeqCst);

    let join_handle = std::thread::spawn(move || {
        let vad_samples: Arc<Mutex<Vec<f32>>> = Arc::new(Mutex::new(Vec::new()));
        let speech_active = Arc::new(AtomicBool::new(false));
        let stream_error = Arc::new(AtomicBool::new(false));
        let last_voice_at = Arc::new(Mutex::new(Instant::now()));
        let speech_started_at = Arc::new(Mutex::new(Instant::now()));

        let samples_ref = Arc::clone(&vad_samples);
        let speech_ref = Arc::clone(&speech_active);
        let err_ref = Arc::clone(&stream_error);
        let last_voice_ref = Arc::clone(&last_voice_at);
        let speech_start_ref = Arc::clone(&speech_started_at);
        let active_cb = Arc::clone(&active_flag);

        let process_mono = move |mono_slice: &[f32]| {
            if !active_cb.load(Ordering::SeqCst) || mono_slice.is_empty() {
                return;
            }
            let sum_sq: f32 = mono_slice.iter().map(|s| s * s).sum();
            let rms = (sum_sq / mono_slice.len() as f32).sqrt();
            let now = Instant::now();

            if rms > 0.015 {
                if !speech_ref.load(Ordering::SeqCst) {
                    speech_ref.store(true, Ordering::SeqCst);
                    *speech_start_ref.lock().unwrap() = now;
                }
                *last_voice_ref.lock().unwrap() = now;
            }

            if speech_ref.load(Ordering::SeqCst) {
                let mut buf = samples_ref.lock().unwrap();
                // Cap single utterance at 12 seconds
                if buf.len() < (sr as usize * 12) {
                    buf.extend_from_slice(mono_slice);
                }
            }
        };

        let p_f32 = process_mono.clone();
        let err_cb = Arc::clone(&err_ref);
        let stream_res = match config.sample_format() {
            cpal::SampleFormat::F32 => device.build_input_stream(
                &config.into(),
                move |data: &[f32], _| {
                    let mut mono = Vec::with_capacity(data.len() / channels + 1);
                    for frame in data.chunks(channels) {
                        mono.push(frame.iter().sum::<f32>() / channels as f32);
                    }
                    p_f32(&mono);
                },
                move |err| {
                    eprintln!("AVESYA continuous mic stream error: {}", err);
                    err_cb.store(true, Ordering::SeqCst);
                },
                None,
            ),
            cpal::SampleFormat::I16 => device.build_input_stream(
                &config.into(),
                move |data: &[i16], _| {
                    let mut mono = Vec::with_capacity(data.len() / channels + 1);
                    for frame in data.chunks(channels) {
                        let m: f32 = frame
                            .iter()
                            .map(|&s| s as f32 / i16::MAX as f32)
                            .sum::<f32>()
                            / channels as f32;
                        mono.push(m);
                    }
                    process_mono(&mono);
                },
                move |err| {
                    eprintln!("AVESYA continuous mic stream error: {}", err);
                    err_cb.store(true, Ordering::SeqCst);
                },
                None,
            ),
            _ => {
                let _ = app.emit(
                    "continuous-voice-event",
                    ContinuousVoiceEvent {
                        state: "error".into(),
                        message: Some("Unsupported microphone sample format.".into()),
                        transcript: None,
                    },
                );
                active_flag.store(false, Ordering::SeqCst);
                return;
            }
        };

        let stream = match stream_res {
            Ok(s) => s,
            Err(e) => {
                let _ = app.emit(
                    "continuous-voice-event",
                    ContinuousVoiceEvent {
                        state: "error".into(),
                        message: Some(format!("Microphone stream failed: {}", e)),
                        transcript: None,
                    },
                );
                active_flag.store(false, Ordering::SeqCst);
                return;
            }
        };

        if let Err(e) = stream.play() {
            let _ = app.emit(
                "continuous-voice-event",
                ContinuousVoiceEvent {
                    state: "error".into(),
                    message: Some(format!("Failed to start microphone: {}", e)),
                    transcript: None,
                },
            );
            active_flag.store(false, Ordering::SeqCst);
            return;
        }

        let _ = app.emit(
            "continuous-voice-event",
            ContinuousVoiceEvent {
                state: "listening".into(),
                message: Some("Listening for commands.".into()),
                transcript: None,
            },
        );

        let mut last_transcript = String::new();
        let mut last_transcript_at = Instant::now() - Duration::from_secs(10);

        while active_flag.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(120));

            if stream_error.load(Ordering::SeqCst) {
                let _ = app.emit(
                    "continuous-voice-event",
                    ContinuousVoiceEvent {
                        state: "error".into(),
                        message: Some("Microphone disconnected or audio stream interrupted.".into()),
                        transcript: None,
                    },
                );
                active_flag.store(false, Ordering::SeqCst);
                break;
            }

            if speech_active.load(Ordering::SeqCst) {
                let silence_elapsed = last_voice_at.lock().unwrap().elapsed();
                let speech_dur = speech_started_at.lock().unwrap().elapsed();

                if silence_elapsed >= Duration::from_millis(1250) || speech_dur >= Duration::from_secs(11) {
                    speech_active.store(false, Ordering::SeqCst);
                    let chunk = {
                        let mut guard = vad_samples.lock().unwrap();
                        let cloned = guard.clone();
                        guard.clear();
                        cloned
                    };

                    // Require at least 0.4s of audio
                    if chunk.len() < (sr as usize * 2 / 5) {
                        continue;
                    }

                    let _ = app.emit(
                        "continuous-voice-event",
                        ContinuousVoiceEvent {
                            state: "processing".into(),
                            message: Some("Understanding your command.".into()),
                            transcript: None,
                        },
                    );

                    match transcribe_buffer(&chunk, sr, &whisper_bin, &model_path, &language) {
                        Ok(text) if !is_non_speech_transcript(&text) => {
                            let norm = text.trim().to_lowercase();
                            if norm == last_transcript
                                && last_transcript_at.elapsed() < Duration::from_millis(2500)
                            {
                                // Duplicate cooldown: skip
                            } else {
                                last_transcript = norm;
                                last_transcript_at = Instant::now();
                                let _ = app.emit(
                                    "continuous-voice-event",
                                    ContinuousVoiceEvent {
                                        state: "transcript".into(),
                                        message: None,
                                        transcript: Some(text),
                                    },
                                );
                            }
                        }
                        Ok(_) => {
                            // Silence/music token only; return to listening
                        }
                        Err(err) => {
                            let _ = app.emit(
                                "continuous-voice-event",
                                ContinuousVoiceEvent {
                                    state: "error".into(),
                                    message: Some(err),
                                    transcript: None,
                                },
                            );
                        }
                    }

                    if active_flag.load(Ordering::SeqCst) {
                        let _ = app.emit(
                            "continuous-voice-event",
                            ContinuousVoiceEvent {
                                state: "listening".into(),
                                message: Some("Listening for commands.".into()),
                                transcript: None,
                            },
                        );
                    }
                }
            }
        }

        drop(stream);
        let _ = app.emit(
            "continuous-voice-event",
            ContinuousVoiceEvent {
                state: "stopped".into(),
                message: Some("Voice mode disabled.".into()),
                transcript: None,
            },
        );
    });

    *state.handle.lock().unwrap() = Some(join_handle);
    Ok(())
}
