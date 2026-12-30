use crate::services::voice::{
    check_microphone_permission, compute_file_sha256, find_whisper_binary, get_model_catalog,
    list_input_devices, models_directory, speak_local_sapi_tracked, start_audio_capture,
    start_continuous_mode, stop_and_transcribe, stop_continuous_mode, stop_local_sapi,
    AudioDeviceInfo, ContinuousVoiceState, TtsState, VoiceRecorderState, VoiceStatus,
};
use crate::services::wakeword::{
    build_wakeword_status, emit_wakeword_status, find_sherpa_kws_assets,
    list_microphone_devices_detailed, run_full_voice_diagnostics, set_tts_speaking,
    set_windows_startup, start_wakeword_listener, stop_wakeword_listener, MicrophoneDeviceInfo,
    VoiceDiagnosticsReport, WakeWordState, WakeWordStatus,
};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager, State};

#[tauri::command]
pub fn list_audio_devices() -> Result<Vec<AudioDeviceInfo>, String> {
    list_input_devices()
}

#[tauri::command]
pub fn get_voice_status(
    app: AppHandle,
    recorder: State<'_, VoiceRecorderState>,
) -> Result<VoiceStatus, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let models_dir = models_directory(&app_dir);
    let recording = *recorder.is_recording.lock().unwrap();
    let binary = find_whisper_binary(&models_dir);
    let models = get_model_catalog(&models_dir);
    let has_valid_model = models.iter().any(|m| m.installed && m.valid_size);

    let (readiness_state, readiness_message) = if recording {
        ("recording".to_string(), "Listening to microphone...".to_string())
    } else if binary.is_none() {
        (
            "missing_binary".to_string(),
            "whisper-cli.exe not found. Run scripts/setup-models.ps1 to install local speech runtime.".to_string(),
        )
    } else if !has_valid_model {
        (
            "missing_model".to_string(),
            "No Whisper model installed. Download ggml-base in Settings or via setup-models.ps1.".to_string(),
        )
    } else {
        ("ready".to_string(), "Offline Voice Engine Ready".to_string())
    };

    Ok(VoiceStatus {
        recording,
        whisper_binary_available: binary.is_some(),
        whisper_binary_path: binary.map(|p| p.to_string_lossy().to_string()),
        available_models: models,
        tts_available: cfg!(target_os = "windows"),
        models_dir: models_dir.to_string_lossy().to_string(),
        readiness_state,
        readiness_message,
    })
}

#[tauri::command]
pub fn verify_model_integrity(app: AppHandle, model_id: String) -> Result<String, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let models_dir = models_directory(&app_dir);
    let models = get_model_catalog(&models_dir);
    let model = models
        .into_iter()
        .find(|m| m.id == model_id)
        .ok_or_else(|| format!("Unknown model '{}'.", model_id))?;
    if !model.installed {
        return Err(format!("Model '{}' is not installed.", model_id));
    }
    if !model.valid_size {
        return Err(format!(
            "Model '{}' at '{}' appears incomplete or corrupted (< 1 MB).",
            model_id, model.path
        ));
    }
    let sha = compute_file_sha256(std::path::Path::new(&model.path))?;
    Ok(format!("Verified {} (SHA-256: {})", model.id, sha))
}

#[tauri::command]
pub fn start_recording(
    recorder: State<'_, VoiceRecorderState>,
    device_name: Option<String>,
) -> Result<(), String> {
    start_audio_capture(&recorder, device_name.as_deref())
}

#[tauri::command]
pub fn stop_recording_and_transcribe(
    app: AppHandle,
    recorder: State<'_, VoiceRecorderState>,
    model_id: Option<String>,
    language: Option<String>,
) -> Result<String, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let models_dir = models_directory(&app_dir);
    stop_and_transcribe(
        &recorder,
        &models_dir,
        model_id.as_deref().unwrap_or("ggml-base"),
        language.as_deref().unwrap_or("auto"),
    )
}

#[tauri::command]
pub fn speak_text(
    app: AppHandle,
    tts: State<'_, TtsState>,
    ww: State<'_, WakeWordState>,
    text: String,
    rate: Option<i32>,
) -> Result<(), String> {
    set_tts_speaking(&ww, true);
    emit_wakeword_status(&app, &ww);
    let res = speak_local_sapi_tracked(&text, rate.unwrap_or(1), &tts);
    // Watch active SAPI child process in background so suppression clears right after speech ends
    let app_clone = app.clone();
    let tts_active = std::sync::Arc::clone(&ww.tts_active);
    let suppress_until = std::sync::Arc::clone(&ww.tts_suppress_until_ms);
    let est_ms = (text.len() as u64 * 65).clamp(900, 12000);
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(est_ms));
        tts_active.store(false, Ordering::SeqCst);
        suppress_until.store(
            crate::services::wakeword::now_epoch_ms() + 450,
            Ordering::SeqCst,
        );
        if let Some(w) = app_clone.try_state::<WakeWordState>() {
            emit_wakeword_status(&app_clone, &w);
        }
    });
    res
}

#[tauri::command]
pub fn stop_speaking(app: AppHandle, tts: State<'_, TtsState>, ww: State<'_, WakeWordState>) -> Result<(), String> {
    stop_local_sapi(&tts);
    set_tts_speaking(&ww, false);
    emit_wakeword_status(&app, &ww);
    Ok(())
}

#[tauri::command]
pub fn download_whisper_model(app: AppHandle, model_id: String) -> Result<String, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let models_dir = models_directory(&app_dir);
    std::fs::create_dir_all(&models_dir).map_err(|e| e.to_string())?;

    let file_name = match model_id.as_str() {
        "ggml-tiny.en" => "ggml-tiny.en.bin",
        "ggml-base" => "ggml-base.bin",
        "ggml-small" => "ggml-small.bin",
        _ => return Err("Unknown model ID.".to_string()),
    };

    let dest = models_dir.join(file_name);
    if dest.exists() {
        return Ok(format!("Model '{}' is already installed at '{}'.", model_id, dest.display()));
    }

    let url = format!(
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/{}",
        file_name
    );

    let script = format!(
        "$ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest -Uri '{}' -OutFile '{}'",
        url,
        dest.to_string_lossy().replace('\'', "''")
    );

    let out = crate::windows::hidden_command("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &script,
        ])
        .output()
        .map_err(|e| format!("Download failed to start: {}", e))?;

    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Model download failed: {}", err));
    }

    Ok(format!("Downloaded '{}' to '{}'.", model_id, dest.display()))
}

#[tauri::command]
pub fn check_mic_permission() -> Result<bool, String> {
    check_microphone_permission()?;
    Ok(true)
}

#[tauri::command]
pub fn start_continuous_listening(
    app: AppHandle,
    continuous: State<'_, ContinuousVoiceState>,
    recorder: State<'_, VoiceRecorderState>,
    ww: State<'_, WakeWordState>,
    device_name: Option<String>,
    model_id: Option<String>,
    language: Option<String>,
) -> Result<(), String> {
    stop_wakeword_listener(Some(&app), &ww);
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let models_dir = models_directory(&app_dir);
    start_continuous_mode(
        app,
        &continuous,
        &recorder,
        models_dir,
        device_name,
        model_id.unwrap_or_else(|| "ggml-base".to_string()),
        language.unwrap_or_else(|| "auto".to_string()),
    )
}

#[tauri::command]
pub fn stop_continuous_listening(continuous: State<'_, ContinuousVoiceState>) -> Result<(), String> {
    stop_continuous_mode(&continuous);
    Ok(())
}

#[tauri::command]
pub fn get_wakeword_status(ww: State<'_, WakeWordState>) -> WakeWordStatus {
    build_wakeword_status(&ww)
}

#[tauri::command]
pub fn configure_wakeword(
    app: AppHandle,
    ww: State<'_, WakeWordState>,
    continuous: State<'_, ContinuousVoiceState>,
    enabled: bool,
    sensitivity: f32,
    session_timeout_sec: u64,
    device_name: Option<String>,
    model_id: Option<String>,
    language: Option<String>,
    run_in_background: bool,
    launch_on_startup: bool,
) -> Result<WakeWordStatus, String> {
    ww.enabled.store(enabled, Ordering::SeqCst);
    ww.run_in_background.store(run_in_background, Ordering::SeqCst);
    *ww.sensitivity.lock().unwrap() = sensitivity.clamp(0.1, 0.95);
    *ww.session_timeout_sec.lock().unwrap() = session_timeout_sec.clamp(5, 30);
    *ww.preferred_device.lock().unwrap() = device_name;
    if let Some(m) = model_id {
        *ww.whisper_model_id.lock().unwrap() = m;
    }
    if let Some(l) = language {
        *ww.language.lock().unwrap() = l;
    }

    let _ = set_windows_startup(launch_on_startup);

    if enabled && !ww.muted.load(Ordering::SeqCst) {
        stop_continuous_mode(&continuous);
        if ww.worker_running.load(Ordering::SeqCst) {
            stop_wakeword_listener(Some(&app), &ww);
        }
        let _ = start_wakeword_listener(app.clone(), &ww);
    } else {
        stop_wakeword_listener(Some(&app), &ww);
    }

    Ok(build_wakeword_status(&ww))
}

#[tauri::command]
pub fn set_mic_muted(
    app: AppHandle,
    ww: State<'_, WakeWordState>,
    muted: bool,
) -> WakeWordStatus {
    ww.muted.store(muted, Ordering::SeqCst);
    if muted {
        stop_wakeword_listener(Some(&app), &ww);
    } else if ww.enabled.load(Ordering::SeqCst) {
        let _ = start_wakeword_listener(app.clone(), &ww);
    } else {
        emit_wakeword_status(&app, &ww);
    }
    build_wakeword_status(&ww)
}

#[tauri::command]
pub fn cancel_wakeword_listening(ww: State<'_, WakeWordState>) {
    ww.cancel_listening.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub fn test_wakeword_setup(app: AppHandle, _ww: State<'_, WakeWordState>) -> Result<String, String> {
    check_microphone_permission()?;
    let devices = list_input_devices()?;
    if devices.is_empty() {
        return Err("No microphone input device detected.".to_string());
    }
    let app_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("data"));
    let assets = find_sherpa_kws_assets(&app_dir).ok_or_else(|| {
        "Microphone OK, but sherpa-onnx Hey Luni KWS model or DLL is not installed. Run scripts/setup-wakeword.ps1.".to_string()
    })?;
    #[cfg(target_os = "windows")]
    {
        let _engine = crate::services::wakeword::SherpaKwsEngine::new(&assets, 0.55)?;
    }
    Ok(format!(
        "In-process sherpa-onnx KWS & microphone ready (devices: {}, keywords: {}).",
        devices.len(),
        assets.keywords.display()
    ))
}

#[tauri::command]
pub fn run_voice_diagnostics(
    app: AppHandle,
    ww: State<'_, WakeWordState>,
    continuous: State<'_, ContinuousVoiceState>,
    recorder: State<'_, VoiceRecorderState>,
) -> VoiceDiagnosticsReport {
    let cont_active = continuous.active.load(Ordering::SeqCst);
    let rec_active = *recorder.is_recording.lock().unwrap();
    run_full_voice_diagnostics(&app, &ww, cont_active, rec_active)
}

#[tauri::command]
pub fn list_microphone_devices() -> Result<Vec<MicrophoneDeviceInfo>, String> {
    list_microphone_devices_detailed()
}

#[tauri::command]
pub fn test_microphone_input(ww: State<'_, WakeWordState>) -> Result<String, String> {
    check_microphone_permission()?;
    let devices = list_input_devices()?;
    if devices.is_empty() {
        return Err("No microphone input device found.".to_string());
    }
    let lvl = f32::from_bits(ww.input_level_bits.load(Ordering::Relaxed));
    Ok(format!(
        "Microphone accessible ({} device(s), current input level: {:.0}%).",
        devices.len(),
        (lvl * 100.0).min(100.0)
    ))
}
