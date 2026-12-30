use crate::services::voice::{
    check_microphone_permission, find_whisper_binary, list_input_devices, models_directory,
    resample_linear,
};
use crate::windows::hidden_command;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use std::collections::VecDeque;
use std::ffi::{CStr, CString};
use std::os::raw::{c_char, c_float, c_int, c_void};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AudioSessionMode {
    Standby,
    Listening,
    Speaking,
    Muted,
    Error,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MicrophoneDeviceInfo {
    pub name: String,
    pub is_default: bool,
    pub supported_sample_rates: String,
    pub supported_channels: String,
    pub supported_formats: String,
    pub status: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTelemetry {
    pub mode: AudioSessionMode,
    pub input_level: f32,
    pub rms_level: f32,
    pub peak_level: f32,
    pub noise_floor: f32,
    pub callback_count: u64,
    pub frames_received: u64,
    pub last_callback_ms: i64,
    pub sherpa_chunks_fed: u64,
    pub sherpa_initialized: bool,
    pub decoder_invocations: u64,
    pub last_inference_ms: i64,
    pub last_recognition_result: Option<String>,
    pub keywords_file_path: Option<String>,
    pub model_config_summary: Option<String>,
    pub last_detection_keyword: Option<String>,
    pub last_detection_ms: i64,
    pub sample_rate: u32,
    pub channels: u32,
    pub sample_format: String,
    pub active_device: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WakeWordStatus {
    pub mode: AudioSessionMode,
    pub enabled: bool,
    pub muted: bool,
    pub model_available: bool,
    pub engine_name: String,
    pub model_path: Option<String>,
    pub active_device: Option<String>,
    pub sensitivity: f32,
    pub session_timeout_sec: u64,
    pub input_level: f32,
    pub rms_level: f32,
    pub peak_level: f32,
    pub noise_floor: f32,
    pub callback_count: u64,
    pub frames_received: u64,
    pub last_callback_ms: i64,
    pub sherpa_chunks_fed: u64,
    pub sherpa_initialized: bool,
    pub decoder_invocations: u64,
    pub last_inference_ms: i64,
    pub last_recognition_result: Option<String>,
    pub keywords_file_path: Option<String>,
    pub model_config_summary: Option<String>,
    pub last_detection_keyword: Option<String>,
    pub last_detection_ms: i64,
    pub sample_rate: u32,
    pub channels: u32,
    pub sample_format: String,
    pub last_error: Option<String>,
    pub cpu_usage_percent: f32,
    pub memory_mb: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceDiagnosticCheck {
    pub id: String,
    pub name: String,
    pub status: String, // "passed" | "warning" | "failed"
    pub detail: String,
    pub fix: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceDiagnosticsReport {
    pub overall: String,
    pub checks: Vec<VoiceDiagnosticCheck>,
    pub timestamp: String,
}

pub struct WakeWordState {
    pub mode: Arc<Mutex<AudioSessionMode>>,
    pub enabled: Arc<AtomicBool>,
    pub muted: Arc<AtomicBool>,
    pub run_in_background: Arc<AtomicBool>,
    pub start_in_floating_mode: Arc<AtomicBool>,
    pub started_in_background: Arc<AtomicBool>,
    pub sleep_paused: Arc<AtomicBool>,
    pub tts_active: Arc<AtomicBool>,
    pub tts_suppress_until_ms: Arc<AtomicI64>,
    pub last_activation_ms: Arc<AtomicI64>,
    pub sensitivity: Arc<Mutex<f32>>,
    pub session_timeout_sec: Arc<Mutex<u64>>,
    pub preferred_device: Arc<Mutex<Option<String>>>,
    pub whisper_model_id: Arc<Mutex<String>>,
    pub language: Arc<Mutex<String>>,
    pub active_device: Arc<Mutex<Option<String>>>,
    pub last_error: Arc<Mutex<Option<String>>>,
    pub input_level_bits: Arc<AtomicU32>,
    pub rms_level_bits: Arc<AtomicU32>,
    pub peak_level_bits: Arc<AtomicU32>,
    pub noise_floor_bits: Arc<AtomicU32>,
    pub callback_count: Arc<AtomicU64>,
    pub frames_received: Arc<AtomicU64>,
    pub last_callback_ms: Arc<AtomicI64>,
    pub sherpa_chunks_fed: Arc<AtomicU64>,
    pub sherpa_initialized: Arc<AtomicBool>,
    pub decoder_invocations: Arc<AtomicU64>,
    pub last_inference_ms: Arc<AtomicI64>,
    pub last_recognition_result: Arc<Mutex<Option<String>>>,
    pub keywords_file_path: Arc<Mutex<Option<String>>>,
    pub model_config_summary: Arc<Mutex<Option<String>>>,
    pub last_detection_keyword: Arc<Mutex<Option<String>>>,
    pub last_detection_ms: Arc<AtomicI64>,
    pub sample_rate: Arc<AtomicU32>,
    pub channels: Arc<AtomicU32>,
    pub sample_format: Arc<Mutex<String>>,
    pub worker_running: Arc<AtomicBool>,
    pub worker_handle: Mutex<Option<std::thread::JoinHandle<()>>>,
    pub cancel_listening: Arc<AtomicBool>,
    pub app_data_dir: Mutex<PathBuf>,
}

impl Default for WakeWordState {
    fn default() -> Self {
        Self {
            mode: Arc::new(Mutex::new(AudioSessionMode::Muted)),
            enabled: Arc::new(AtomicBool::new(false)),
            muted: Arc::new(AtomicBool::new(false)),
            run_in_background: Arc::new(AtomicBool::new(true)),
            start_in_floating_mode: Arc::new(AtomicBool::new(false)),
            started_in_background: Arc::new(AtomicBool::new(false)),
            sleep_paused: Arc::new(AtomicBool::new(false)),
            tts_active: Arc::new(AtomicBool::new(false)),
            tts_suppress_until_ms: Arc::new(AtomicI64::new(0)),
            last_activation_ms: Arc::new(AtomicI64::new(0)),
            sensitivity: Arc::new(Mutex::new(0.55)),
            session_timeout_sec: Arc::new(Mutex::new(12)),
            preferred_device: Arc::new(Mutex::new(None)),
            whisper_model_id: Arc::new(Mutex::new("ggml-base".to_string())),
            language: Arc::new(Mutex::new("auto".to_string())),
            active_device: Arc::new(Mutex::new(None)),
            last_error: Arc::new(Mutex::new(None)),
            input_level_bits: Arc::new(AtomicU32::new(0)),
            rms_level_bits: Arc::new(AtomicU32::new(0)),
            peak_level_bits: Arc::new(AtomicU32::new(0)),
            noise_floor_bits: Arc::new(AtomicU32::new(0)),
            callback_count: Arc::new(AtomicU64::new(0)),
            frames_received: Arc::new(AtomicU64::new(0)),
            last_callback_ms: Arc::new(AtomicI64::new(0)),
            sherpa_chunks_fed: Arc::new(AtomicU64::new(0)),
            sherpa_initialized: Arc::new(AtomicBool::new(false)),
            decoder_invocations: Arc::new(AtomicU64::new(0)),
            last_inference_ms: Arc::new(AtomicI64::new(0)),
            last_recognition_result: Arc::new(Mutex::new(None)),
            keywords_file_path: Arc::new(Mutex::new(None)),
            model_config_summary: Arc::new(Mutex::new(None)),
            last_detection_keyword: Arc::new(Mutex::new(None)),
            last_detection_ms: Arc::new(AtomicI64::new(0)),
            sample_rate: Arc::new(AtomicU32::new(0)),
            channels: Arc::new(AtomicU32::new(0)),
            sample_format: Arc::new(Mutex::new(String::new())),
            worker_running: Arc::new(AtomicBool::new(false)),
            worker_handle: Mutex::new(None),
            cancel_listening: Arc::new(AtomicBool::new(false)),
            app_data_dir: Mutex::new(PathBuf::from("data")),
        }
    }
}

pub fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn compute_rms_and_peak(samples: &[f32]) -> (f32, f32) {
    if samples.is_empty() {
        return (0.0, 0.0);
    }
    let mut sum_sq: f64 = 0.0;
    let mut peak: f32 = 0.0;
    let mut valid_count: usize = 0;
    for &s in samples {
        if !s.is_finite() {
            continue;
        }
        let clamped = s.clamp(-1.0, 1.0);
        let abs = clamped.abs();
        if abs > peak {
            peak = abs;
        }
        sum_sq += (clamped as f64) * (clamped as f64);
        valid_count += 1;
    }
    if valid_count == 0 {
        return (0.0, 0.0);
    }
    let rms = (sum_sq / valid_count as f64).sqrt() as f32;
    (rms, peak)
}

pub fn normalize_input_level(rms: f32, peak: f32) -> f32 {
    if !rms.is_finite() || !peak.is_finite() {
        return 0.0;
    }
    // Combine RMS (weighted) and peak so normal laptop speech visibly moves the meter
    let combined = (rms * 10.0).max(peak * 2.5);
    combined.clamp(0.0, 1.0)
}

pub fn downmix_to_mono_f32(interleaved: &[f32], channels: usize) -> Vec<f32> {
    if interleaved.is_empty() {
        return Vec::new();
    }
    let ch = channels.max(1);
    let mut mono = Vec::with_capacity(interleaved.len() / ch + 1);
    for frame in interleaved.chunks(ch) {
        let mut sum = 0.0f32;
        for &s in frame {
            if s.is_finite() {
                sum += s.clamp(-1.0, 1.0);
            }
        }
        mono.push((sum / frame.len() as f32).clamp(-1.0, 1.0));
    }
    mono
}

pub fn set_tts_speaking(state: &WakeWordState, active: bool) {
    state.tts_active.store(active, Ordering::SeqCst);
    if active {
        state
            .tts_suppress_until_ms
            .store(now_epoch_ms() + 15000, Ordering::SeqCst);
    } else {
        state
            .tts_suppress_until_ms
            .store(now_epoch_ms() + 450, Ordering::SeqCst);
    }
}

pub fn suppress_wakeword_for_tts(state: &WakeWordState, duration_ms: i64) {
    state.tts_active.store(true, Ordering::SeqCst);
    let until = now_epoch_ms() + duration_ms.max(450);
    state.tts_suppress_until_ms.store(until, Ordering::SeqCst);
}

pub fn is_tts_suppressed(state: &WakeWordState) -> bool {
    state.tts_active.load(Ordering::SeqCst)
        || now_epoch_ms() < state.tts_suppress_until_ms.load(Ordering::SeqCst)
}

pub fn wakeword_directory(app_data_dir: &Path) -> PathBuf {
    let local_dir = PathBuf::from("data").join("models").join("wakeword");
    if local_dir.exists() {
        local_dir
    } else {
        app_data_dir.join("models").join("wakeword")
    }
}

pub struct SherpaKwsAssets {
    pub dll_path: PathBuf,
    pub encoder: PathBuf,
    pub decoder: PathBuf,
    pub joiner: PathBuf,
    pub tokens: PathBuf,
    pub keywords: PathBuf,
}

pub fn ensure_default_keywords_file(dir: &Path) -> PathBuf {
    let kw_path = dir.join("keywords.txt");
    let valid = std::fs::read_to_string(&kw_path)
        .map(|s| s.contains("▁HE Y ▁ LU N Y") && s.contains("▁HE Y ▁LO O N Y"))
        .unwrap_or(false);
    if !valid {
        let content = "▁HE Y ▁ LU N I @HEY_LUNI\n▁HE Y ▁ LU NE @HEY_LUNI\n▁HE Y ▁ LU N Y @HEY_LUNI\n▁HE Y ▁ L U N I @HEY_LUNI\n▁HE Y ▁LO O N I @HEY_LUNI\n▁HE Y ▁LO O N Y @HEY_LUNI\n▁HE Y ▁LO O NE @HEY_LUNI\n▁HE Y ▁LO O N E @HEY_LUNI\n▁HE Y ▁ LO O N Y @HEY_LUNI\n▁HE Y ▁ LO O NE @HEY_LUNI\n";
        let _ = std::fs::write(&kw_path, content);
    }
    kw_path
}

pub fn find_sherpa_kws_assets(app_data_dir: &Path) -> Option<SherpaKwsAssets> {
    let dir = wakeword_directory(app_data_dir);
    if !dir.exists() {
        return None;
    }

    let dll_path = dir.join("sherpa-onnx-c-api.dll");
    if !dll_path.exists() {
        return None;
    }

    let mut encoder = None;
    let mut decoder = None;
    let mut joiner = None;
    let mut tokens = None;

    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = p
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_lowercase();
            if name.starts_with("encoder") && name.ends_with(".onnx") {
                encoder = Some(p);
            } else if name.starts_with("decoder") && name.ends_with(".onnx") {
                decoder = Some(p);
            } else if name.starts_with("joiner") && name.ends_with(".onnx") {
                joiner = Some(p);
            } else if name == "tokens.txt" {
                tokens = Some(p);
            }
        }
    }

    let keywords = ensure_default_keywords_file(&dir);
    Some(SherpaKwsAssets {
        dll_path,
        encoder: encoder?,
        decoder: decoder?,
        joiner: joiner?,
        tokens: tokens?,
        keywords,
    })
}

pub fn list_microphone_devices_detailed() -> Result<Vec<MicrophoneDeviceInfo>, String> {
    let host = cpal::default_host();
    let default_name = host
        .default_input_device()
        .and_then(|d| d.name().ok())
        .unwrap_or_default();

    let devices = host
        .input_devices()
        .map_err(|e| format!("Failed to enumerate audio input devices: {}", e))?;

    let mut out = Vec::new();
    for dev in devices {
        let name = dev.name().unwrap_or_else(|_| "Unknown Input Device".into());
        let is_default = name == default_name;
        let mut rates = Vec::new();
        let mut channels = Vec::new();
        let mut formats = Vec::new();

        let status = match dev.supported_input_configs() {
            Ok(cfgs) => {
                for c in cfgs {
                    let r = format!("{}-{} Hz", c.min_sample_rate().0, c.max_sample_rate().0);
                    if !rates.contains(&r) {
                        rates.push(r);
                    }
                    let ch = format!("{} ch", c.channels());
                    if !channels.contains(&ch) {
                        channels.push(ch);
                    }
                    let fmt = format!("{:?}", c.sample_format());
                    if !formats.contains(&fmt) {
                        formats.push(fmt);
                    }
                }
                if rates.is_empty() {
                    "No supported configs".to_string()
                } else {
                    "Ready".to_string()
                }
            }
            Err(e) => format!("Unavailable: {}", e),
        };

        out.push(MicrophoneDeviceInfo {
            name,
            is_default,
            supported_sample_rates: if rates.is_empty() {
                "Unknown".into()
            } else {
                rates.join(", ")
            },
            supported_channels: if channels.is_empty() {
                "Unknown".into()
            } else {
                channels.join(", ")
            },
            supported_formats: if formats.is_empty() {
                "Unknown".into()
            } else {
                formats.join(", ")
            },
            status,
        });
    }
    Ok(out)
}

fn write_wav_i16(path: &Path, samples: &[f32], sample_rate: u32) -> Result<(), String> {
    let spec = hound::WavSpec {
        channels: 1,
        sample_rate,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };
    let mut writer =
        hound::WavWriter::create(path, spec).map_err(|e| format!("WAV create error: {}", e))?;
    for &s in samples {
        let clamped = (s.clamp(-1.0, 1.0) * 32767.0) as i16;
        writer
            .write_sample(clamped)
            .map_err(|e| format!("WAV write error: {}", e))?;
    }
    writer
        .finalize()
        .map_err(|e| format!("WAV finalize error: {}", e))?;
    Ok(())
}

// --- Persistent In-Process sherpa-onnx C-API FFI (v1.10.30 ABI) ---
#[repr(C)]
struct SherpaOnnxFeatureConfig {
    sample_rate: i32,
    feature_dim: i32,
}

#[repr(C)]
struct SherpaOnnxOnlineTransducerModelConfig {
    encoder: *const c_char,
    decoder: *const c_char,
    joiner: *const c_char,
}

#[repr(C)]
struct SherpaOnnxOnlineParaformerModelConfig {
    encoder: *const c_char,
    decoder: *const c_char,
}

#[repr(C)]
struct SherpaOnnxOnlineZipformer2CtcModelConfig {
    model: *const c_char,
}

#[repr(C)]
struct SherpaOnnxOnlineModelConfig {
    transducer: SherpaOnnxOnlineTransducerModelConfig,
    paraformer: SherpaOnnxOnlineParaformerModelConfig,
    zipformer2_ctc: SherpaOnnxOnlineZipformer2CtcModelConfig,
    tokens: *const c_char,
    num_threads: i32,
    provider: *const c_char,
    debug: i32,
    model_type: *const c_char,
    modeling_unit: *const c_char,
    bpe_vocab: *const c_char,
    tokens_buf: *const c_char,
    tokens_buf_size: i32,
}

#[repr(C)]
struct SherpaOnnxKeywordSpotterConfig {
    feat_config: SherpaOnnxFeatureConfig,
    model_config: SherpaOnnxOnlineModelConfig,
    max_active_paths: i32,
    num_trailing_blanks: i32,
    keywords_score: f32,
    keywords_threshold: f32,
    keywords_file: *const c_char,
    keywords_buf: *const c_char,
    keywords_buf_size: i32,
}

#[repr(C)]
struct SherpaOnnxKeywordResult {
    keyword: *const c_char,
    tokens: *const c_char,
    tokens_arr: *const *const c_char,
    count: i32,
    timestamps: *mut f32,
    start_time: f32,
    json: *const c_char,
}

#[cfg(target_os = "windows")]
pub struct SherpaKwsEngine {
    hmodule: windows::Win32::Foundation::HMODULE,
    spotter: *mut c_void,
    stream: *mut c_void,
    fn_destroy_spotter: unsafe extern "C" fn(*mut c_void),
    fn_create_stream: unsafe extern "C" fn(*const c_void) -> *mut c_void,
    fn_destroy_stream: unsafe extern "C" fn(*mut c_void),
    fn_accept_waveform: unsafe extern "C" fn(*mut c_void, c_int, *const c_float, c_int),
    fn_is_ready: unsafe extern "C" fn(*const c_void, *mut c_void) -> c_int,
    fn_decode: unsafe extern "C" fn(*const c_void, *mut c_void),
    fn_get_result: unsafe extern "C" fn(*const c_void, *mut c_void) -> *const SherpaOnnxKeywordResult,
    fn_destroy_result: unsafe extern "C" fn(*const SherpaOnnxKeywordResult),
}

#[cfg(target_os = "windows")]
unsafe impl Send for SherpaKwsEngine {}

#[cfg(target_os = "windows")]
impl SherpaKwsEngine {
    pub fn new(assets: &SherpaKwsAssets, sensitivity: f32) -> Result<Self, String> {
        use windows::core::{PCSTR, PCWSTR};
        use windows::Win32::System::LibraryLoader::{
            GetProcAddress, LoadLibraryW, SetDllDirectoryW,
        };

        let dll_dir = assets
            .dll_path
            .parent()
            .ok_or_else(|| "Invalid sherpa-onnx DLL directory.".to_string())?;
        let dir_wide: Vec<u16> = format!("{}\0", dll_dir.display()).encode_utf16().collect();
        let dll_wide: Vec<u16> = format!("{}\0", assets.dll_path.display())
            .encode_utf16()
            .collect();

        unsafe {
            let _ = SetDllDirectoryW(PCWSTR(dir_wide.as_ptr()));
            let hmodule = LoadLibraryW(PCWSTR(dll_wide.as_ptr()))
                .map_err(|e| format!("Failed to load sherpa-onnx-c-api.dll: {}", e))?;

            macro_rules! load_sym {
                ($name:literal, $ty:ty) => {{
                    let sym = GetProcAddress(hmodule, PCSTR(concat!($name, "\0").as_ptr()))
                        .ok_or_else(|| format!("Missing symbol {} in sherpa-onnx-c-api.dll", $name))?;
                    std::mem::transmute::<_, $ty>(sym)
                }};
            }

            let fn_create_spotter = load_sym!(
                "SherpaOnnxCreateKeywordSpotter",
                unsafe extern "C" fn(*const SherpaOnnxKeywordSpotterConfig) -> *mut c_void
            );
            let fn_destroy_spotter = load_sym!(
                "SherpaOnnxDestroyKeywordSpotter",
                unsafe extern "C" fn(*mut c_void)
            );
            let fn_create_stream = load_sym!(
                "SherpaOnnxCreateKeywordStream",
                unsafe extern "C" fn(*const c_void) -> *mut c_void
            );
            let fn_destroy_stream = load_sym!(
                "SherpaOnnxDestroyOnlineStream",
                unsafe extern "C" fn(*mut c_void)
            );
            let fn_accept_waveform = load_sym!(
                "SherpaOnnxOnlineStreamAcceptWaveform",
                unsafe extern "C" fn(*mut c_void, c_int, *const c_float, c_int)
            );
            let fn_is_ready = load_sym!(
                "SherpaOnnxIsKeywordStreamReady",
                unsafe extern "C" fn(*const c_void, *mut c_void) -> c_int
            );
            let fn_decode = load_sym!(
                "SherpaOnnxDecodeKeywordStream",
                unsafe extern "C" fn(*const c_void, *mut c_void)
            );
            let fn_get_result = load_sym!(
                "SherpaOnnxGetKeywordResult",
                unsafe extern "C" fn(*const c_void, *mut c_void) -> *const SherpaOnnxKeywordResult
            );
            let fn_destroy_result = load_sym!(
                "SherpaOnnxDestroyKeywordResult",
                unsafe extern "C" fn(*const SherpaOnnxKeywordResult)
            );

            let c_enc = CString::new(assets.encoder.to_string_lossy().as_ref()).map_err(|e| e.to_string())?;
            let c_dec = CString::new(assets.decoder.to_string_lossy().as_ref()).map_err(|e| e.to_string())?;
            let c_joi = CString::new(assets.joiner.to_string_lossy().as_ref()).map_err(|e| e.to_string())?;
            let c_tok = CString::new(assets.tokens.to_string_lossy().as_ref()).map_err(|e| e.to_string())?;
            let c_kw = CString::new(assets.keywords.to_string_lossy().as_ref()).map_err(|e| e.to_string())?;
            let c_prov = CString::new("cpu").unwrap();
            let c_empty = CString::new("").unwrap();
            let c_unit = CString::new("cjkchar").unwrap();

            let s = sensitivity.clamp(0.15, 0.95);
            let threshold = (0.38 - s * 0.34).clamp(0.05, 0.35);
            let score = 1.35 + s * 0.90;

            let config = SherpaOnnxKeywordSpotterConfig {
                feat_config: SherpaOnnxFeatureConfig {
                    sample_rate: 16000,
                    feature_dim: 80,
                },
                model_config: SherpaOnnxOnlineModelConfig {
                    transducer: SherpaOnnxOnlineTransducerModelConfig {
                        encoder: c_enc.as_ptr(),
                        decoder: c_dec.as_ptr(),
                        joiner: c_joi.as_ptr(),
                    },
                    paraformer: SherpaOnnxOnlineParaformerModelConfig {
                        encoder: c_empty.as_ptr(),
                        decoder: c_empty.as_ptr(),
                    },
                    zipformer2_ctc: SherpaOnnxOnlineZipformer2CtcModelConfig {
                        model: c_empty.as_ptr(),
                    },
                    tokens: c_tok.as_ptr(),
                    num_threads: 1,
                    provider: c_prov.as_ptr(),
                    debug: 0,
                    model_type: c_empty.as_ptr(),
                    modeling_unit: c_unit.as_ptr(),
                    bpe_vocab: c_empty.as_ptr(),
                    tokens_buf: std::ptr::null(),
                    tokens_buf_size: 0,
                },
                max_active_paths: 4,
                num_trailing_blanks: 1,
                keywords_score: score,
                keywords_threshold: threshold,
                keywords_file: c_kw.as_ptr(),
                keywords_buf: std::ptr::null(),
                keywords_buf_size: 0,
            };

            let spotter = fn_create_spotter(&config);
            if spotter.is_null() {
                let _ = windows::Win32::Foundation::FreeLibrary(hmodule);
                return Err("SherpaOnnxCreateKeywordSpotter returned null (check model & keywords.txt).".to_string());
            }

            let stream = fn_create_stream(spotter);
            if stream.is_null() {
                fn_destroy_spotter(spotter);
                let _ = windows::Win32::Foundation::FreeLibrary(hmodule);
                return Err("SherpaOnnxCreateKeywordStream returned null.".to_string());
            }

            Ok(Self {
                hmodule,
                spotter,
                stream,
                fn_destroy_spotter,
                fn_create_stream,
                fn_destroy_stream,
                fn_accept_waveform,
                fn_is_ready,
                fn_decode,
                fn_get_result,
                fn_destroy_result,
            })
        }
    }

    pub fn feed_and_detect(&mut self, samples_16k: &[f32]) -> Option<String> {
        let (det, _, _) = self.feed_and_detect_with_stats(samples_16k);
        det
    }

    pub fn feed_and_detect_with_stats(
        &mut self,
        samples_16k: &[f32],
    ) -> (Option<String>, u64, Option<String>) {
        if samples_16k.is_empty() {
            return (None, 0, None);
        }
        let mut decode_steps: u64 = 0;
        unsafe {
            (self.fn_accept_waveform)(
                self.stream,
                16000,
                samples_16k.as_ptr(),
                samples_16k.len() as i32,
            );
            while (self.fn_is_ready)(self.spotter, self.stream) != 0 {
                (self.fn_decode)(self.spotter, self.stream);
                decode_steps += 1;
            }
            let res_ptr = (self.fn_get_result)(self.spotter, self.stream);
            if !res_ptr.is_null() {
                let kw_ptr = (*res_ptr).keyword;
                let json_ptr = (*res_ptr).json;
                let detected = if !kw_ptr.is_null() {
                    CStr::from_ptr(kw_ptr).to_string_lossy().trim().to_string()
                } else {
                    String::new()
                };
                let raw_json = if !json_ptr.is_null() {
                    Some(CStr::from_ptr(json_ptr).to_string_lossy().trim().to_string())
                } else {
                    None
                };
                (self.fn_destroy_result)(res_ptr);
                if !detected.is_empty() {
                    self.reset();
                    return (Some(detected), decode_steps, raw_json);
                }
                return (None, decode_steps, raw_json);
            }
        }
        (None, decode_steps, None)
    }

    pub fn reset(&mut self) {
        unsafe {
            (self.fn_destroy_stream)(self.stream);
            self.stream = (self.fn_create_stream)(self.spotter);
        }
    }
}

#[cfg(target_os = "windows")]
impl Drop for SherpaKwsEngine {
    fn drop(&mut self) {
        unsafe {
            (self.fn_destroy_stream)(self.stream);
            (self.fn_destroy_spotter)(self.spotter);
            let _ = windows::Win32::Foundation::FreeLibrary(self.hmodule);
        }
    }
}

pub fn get_process_diagnostics() -> (f32, f64) {
    let mut sys = System::new();
    let pid = Pid::from_u32(std::process::id());
    sys.refresh_processes_specifics(
        ProcessesToUpdate::Some(&[pid]),
        true,
        ProcessRefreshKind::nothing().with_cpu().with_memory(),
    );
    if let Some(proc_info) = sys.process(pid) {
        let cpu = (proc_info.cpu_usage() * 10.0).round() / 10.0;
        let mem_mb = ((proc_info.memory() as f64) / (1024.0 * 1024.0) * 10.0).round() / 10.0;
        (cpu, mem_mb)
    } else {
        (0.0, 0.0)
    }
}

pub fn build_wakeword_status(state: &WakeWordState) -> WakeWordStatus {
    let app_dir = state.app_data_dir.lock().unwrap().clone();
    let assets = find_sherpa_kws_assets(&app_dir);
    let (cpu_usage_percent, memory_mb) = get_process_diagnostics();
    let muted = state.muted.load(Ordering::SeqCst);
    let enabled = state.enabled.load(Ordering::SeqCst);
    let input_level = f32::from_bits(state.input_level_bits.load(Ordering::Relaxed));
    let rms_level = f32::from_bits(state.rms_level_bits.load(Ordering::Relaxed));
    let peak_level = f32::from_bits(state.peak_level_bits.load(Ordering::Relaxed));
    let noise_floor = f32::from_bits(state.noise_floor_bits.load(Ordering::Relaxed));

    let mode = if muted || !enabled {
        AudioSessionMode::Muted
    } else if state.tts_active.load(Ordering::SeqCst) {
        AudioSessionMode::Speaking
    } else {
        *state.mode.lock().unwrap()
    };

    WakeWordStatus {
        mode,
        enabled,
        muted,
        model_available: assets.is_some(),
        engine_name: "sherpa-onnx C-API Streaming KWS".to_string(),
        model_path: assets.map(|a| a.encoder.parent().unwrap_or(&a.encoder).to_string_lossy().to_string()),
        active_device: state.active_device.lock().unwrap().clone(),
        sensitivity: *state.sensitivity.lock().unwrap(),
        session_timeout_sec: *state.session_timeout_sec.lock().unwrap(),
        input_level,
        rms_level,
        peak_level,
        noise_floor,
        callback_count: state.callback_count.load(Ordering::Relaxed),
        frames_received: state.frames_received.load(Ordering::Relaxed),
        last_callback_ms: state.last_callback_ms.load(Ordering::Relaxed),
        sherpa_chunks_fed: state.sherpa_chunks_fed.load(Ordering::Relaxed),
        sherpa_initialized: state.sherpa_initialized.load(Ordering::Relaxed),
        decoder_invocations: state.decoder_invocations.load(Ordering::Relaxed),
        last_inference_ms: state.last_inference_ms.load(Ordering::Relaxed),
        last_recognition_result: state.last_recognition_result.lock().unwrap().clone(),
        keywords_file_path: state.keywords_file_path.lock().unwrap().clone(),
        model_config_summary: state.model_config_summary.lock().unwrap().clone(),
        last_detection_keyword: state.last_detection_keyword.lock().unwrap().clone(),
        last_detection_ms: state.last_detection_ms.load(Ordering::Relaxed),
        sample_rate: state.sample_rate.load(Ordering::Relaxed),
        channels: state.channels.load(Ordering::Relaxed),
        sample_format: state.sample_format.lock().unwrap().clone(),
        last_error: state.last_error.lock().unwrap().clone(),
        cpu_usage_percent,
        memory_mb,
    }
}

pub fn build_audio_telemetry(state: &WakeWordState) -> AudioTelemetry {
    let muted = state.muted.load(Ordering::SeqCst);
    let enabled = state.enabled.load(Ordering::SeqCst);
    let mode = if muted || !enabled {
        AudioSessionMode::Muted
    } else if state.tts_active.load(Ordering::SeqCst) {
        AudioSessionMode::Speaking
    } else {
        *state.mode.lock().unwrap()
    };

    AudioTelemetry {
        mode,
        input_level: f32::from_bits(state.input_level_bits.load(Ordering::Relaxed)),
        rms_level: f32::from_bits(state.rms_level_bits.load(Ordering::Relaxed)),
        peak_level: f32::from_bits(state.peak_level_bits.load(Ordering::Relaxed)),
        noise_floor: f32::from_bits(state.noise_floor_bits.load(Ordering::Relaxed)),
        callback_count: state.callback_count.load(Ordering::Relaxed),
        frames_received: state.frames_received.load(Ordering::Relaxed),
        last_callback_ms: state.last_callback_ms.load(Ordering::Relaxed),
        sherpa_chunks_fed: state.sherpa_chunks_fed.load(Ordering::Relaxed),
        sherpa_initialized: state.sherpa_initialized.load(Ordering::Relaxed),
        decoder_invocations: state.decoder_invocations.load(Ordering::Relaxed),
        last_inference_ms: state.last_inference_ms.load(Ordering::Relaxed),
        last_recognition_result: state.last_recognition_result.lock().unwrap().clone(),
        keywords_file_path: state.keywords_file_path.lock().unwrap().clone(),
        model_config_summary: state.model_config_summary.lock().unwrap().clone(),
        last_detection_keyword: state.last_detection_keyword.lock().unwrap().clone(),
        last_detection_ms: state.last_detection_ms.load(Ordering::Relaxed),
        sample_rate: state.sample_rate.load(Ordering::Relaxed),
        channels: state.channels.load(Ordering::Relaxed),
        sample_format: state.sample_format.lock().unwrap().clone(),
        active_device: state.active_device.lock().unwrap().clone(),
        last_error: state.last_error.lock().unwrap().clone(),
    }
}

pub fn emit_wakeword_status(app: &AppHandle, state: &WakeWordState) {
    let status = build_wakeword_status(state);
    let _ = app.emit("wakeword-status-changed", status);
}

pub fn stop_wakeword_listener(app: Option<&AppHandle>, state: &WakeWordState) {
    state.worker_running.store(false, Ordering::SeqCst);
    state.cancel_listening.store(true, Ordering::SeqCst);
    if let Ok(mut guard) = state.worker_handle.lock() {
        if let Some(h) = guard.take() {
            let _ = h.join();
        }
    }
    state.sherpa_initialized.store(false, Ordering::Relaxed);
    *state.mode.lock().unwrap() = AudioSessionMode::Muted;
    *state.active_device.lock().unwrap() = None;
    state.input_level_bits.store(0f32.to_bits(), Ordering::Relaxed);
    state.rms_level_bits.store(0f32.to_bits(), Ordering::Relaxed);
    state.peak_level_bits.store(0f32.to_bits(), Ordering::Relaxed);
    if let Some(a) = app {
        emit_wakeword_status(a, state);
    }
}

fn select_input_device(preferred: Option<&str>) -> Result<cpal::Device, String> {
    let host = cpal::default_host();
    if let Some(pref) = preferred {
        if pref != "default" && !pref.is_empty() {
            if let Ok(mut devs) = host.input_devices() {
                if let Some(found) = devs.find(|d| d.name().ok().as_deref() == Some(pref)) {
                    return Ok(found);
                }
            }
        }
    }
    host.default_input_device()
        .ok_or_else(|| "No default Windows microphone input device available.".to_string())
}

pub fn start_wakeword_listener(app: AppHandle, state: &WakeWordState) -> Result<(), String> {
    if state.muted.load(Ordering::SeqCst) || !state.enabled.load(Ordering::SeqCst) {
        state.sherpa_initialized.store(false, Ordering::Relaxed);
    *state.mode.lock().unwrap() = AudioSessionMode::Muted;
        emit_wakeword_status(&app, state);
        return Ok(());
    }

    if state.worker_running.load(Ordering::SeqCst) {
        return Ok(());
    }

    let app_dir = state.app_data_dir.lock().unwrap().clone();
    let assets = match find_sherpa_kws_assets(&app_dir) {
        Some(a) => a,
        None => {
            let msg = "Hey Luni wake-word model or sherpa-onnx-c-api.dll is not installed. Run scripts/setup-wakeword.ps1.".to_string();
            *state.last_error.lock().unwrap() = Some(msg.clone());
            *state.mode.lock().unwrap() = AudioSessionMode::Error;
            emit_wakeword_status(&app, state);
            return Err(msg);
        }
    };

    if let Err(e) = check_microphone_permission() {
        *state.last_error.lock().unwrap() = Some(e.clone());
        *state.mode.lock().unwrap() = AudioSessionMode::Error;
        emit_wakeword_status(&app, state);
        return Err(e);
    }

    let sens = *state.sensitivity.lock().unwrap();
    let s_clamped = sens.clamp(0.15, 0.95);
    let threshold = (0.38 - s_clamped * 0.34).clamp(0.05, 0.35);
    let score = 1.35 + s_clamped * 0.90;
    let cfg_summary = format!(
        "Zipformer Transducer (16kHz mono, fbank=80, unit=cjkchar, threads=1, threshold={:.2}, score={:.2}, max_paths=4)",
        threshold, score
    );
    *state.keywords_file_path.lock().unwrap() = Some(assets.keywords.to_string_lossy().to_string());
    *state.model_config_summary.lock().unwrap() = Some(cfg_summary);

    #[cfg(target_os = "windows")]
    let mut kws_engine = match SherpaKwsEngine::new(&assets, sens) {
        Ok(eng) => {
            state.sherpa_initialized.store(true, Ordering::Relaxed);
            eng
        }
        Err(e) => {
            state.sherpa_initialized.store(false, Ordering::Relaxed);
            *state.last_error.lock().unwrap() = Some(e.clone());
            *state.mode.lock().unwrap() = AudioSessionMode::Error;
            emit_wakeword_status(&app, state);
            return Err(e);
        }
    };

    let preferred = state.preferred_device.lock().unwrap().clone();
    let device = match select_input_device(preferred.as_deref()) {
        Ok(d) => d,
        Err(msg) => {
            *state.last_error.lock().unwrap() = Some(msg.clone());
            *state.mode.lock().unwrap() = AudioSessionMode::Error;
            emit_wakeword_status(&app, state);
            return Err(msg);
        }
    };

    let dev_name = device.name().ok();
    let config = device.default_input_config().map_err(|e| {
        let msg = format!("Failed to read microphone config: {}", e);
        *state.last_error.lock().unwrap() = Some(msg.clone());
        *state.mode.lock().unwrap() = AudioSessionMode::Error;
        msg
    })?;

    let sr = config.sample_rate().0;
    let channels = config.channels() as usize;
    let fmt_str = format!("{:?}", config.sample_format());

    state.sample_rate.store(sr, Ordering::Relaxed);
    state.channels.store(channels as u32, Ordering::Relaxed);
    *state.sample_format.lock().unwrap() = fmt_str;
    state.callback_count.store(0, Ordering::Relaxed);
    state.frames_received.store(0, Ordering::Relaxed);
    state.last_callback_ms.store(0, Ordering::Relaxed);
    state.sherpa_chunks_fed.store(0, Ordering::Relaxed);
    state.decoder_invocations.store(0, Ordering::Relaxed);
    state.last_inference_ms.store(0, Ordering::Relaxed);
    *state.last_recognition_result.lock().unwrap() = None;

    *state.active_device.lock().unwrap() = dev_name.clone();
    *state.last_error.lock().unwrap() = None;
    *state.mode.lock().unwrap() = AudioSessionMode::Standby;
    state.cancel_listening.store(false, Ordering::SeqCst);
    state.worker_running.store(true, Ordering::SeqCst);
    emit_wakeword_status(&app, state);

    let running_flag = Arc::clone(&state.worker_running);
    let enabled_flag = Arc::clone(&state.enabled);
    let muted_flag = Arc::clone(&state.muted);
    let sleep_flag = Arc::clone(&state.sleep_paused);
    let cancel_flag = Arc::clone(&state.cancel_listening);
    let mode_arc = Arc::clone(&state.mode);
    let tts_active_arc = Arc::clone(&state.tts_active);
    let tts_until_arc = Arc::clone(&state.tts_suppress_until_ms);
    let last_act_arc = Arc::clone(&state.last_activation_ms);
    let timeout_arc = Arc::clone(&state.session_timeout_sec);
    let model_id_arc = Arc::clone(&state.whisper_model_id);
    let lang_arc = Arc::clone(&state.language);
    let err_arc = Arc::clone(&state.last_error);
    let level_arc = Arc::clone(&state.input_level_bits);
    let rms_arc = Arc::clone(&state.rms_level_bits);
    let peak_arc = Arc::clone(&state.peak_level_bits);
    let noise_arc = Arc::clone(&state.noise_floor_bits);
    let cb_count_arc = Arc::clone(&state.callback_count);
    let frames_arc = Arc::clone(&state.frames_received);
    let last_cb_arc = Arc::clone(&state.last_callback_ms);
    let chunks_fed_arc = Arc::clone(&state.sherpa_chunks_fed);
    let sherpa_init_arc = Arc::clone(&state.sherpa_initialized);
    let dec_inv_arc = Arc::clone(&state.decoder_invocations);
    let last_inf_arc = Arc::clone(&state.last_inference_ms);
    let last_rec_res_arc = Arc::clone(&state.last_recognition_result);
    let kw_path_arc = Arc::clone(&state.keywords_file_path);
    let cfg_sum_arc = Arc::clone(&state.model_config_summary);
    let last_det_kw_arc = Arc::clone(&state.last_detection_keyword);
    let last_det_ms_arc = Arc::clone(&state.last_detection_ms);
    let sr_arc = Arc::clone(&state.sample_rate);
    let ch_arc = Arc::clone(&state.channels);
    let fmt_arc = Arc::clone(&state.sample_format);
    let dev_arc = Arc::clone(&state.active_device);
    let app_clone = app.clone();

    let handle = std::thread::spawn(move || {
        #[cfg(target_os = "windows")]
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }

        let stream_queue: Arc<Mutex<Vec<f32>>> = Arc::new(Mutex::new(Vec::new()));
        let preroll_cap = (sr as usize * 6) / 10;
        let preroll_buf: Arc<Mutex<VecDeque<f32>>> =
            Arc::new(Mutex::new(VecDeque::with_capacity(preroll_cap)));
        let cmd_buf: Arc<Mutex<Vec<f32>>> = Arc::new(Mutex::new(Vec::new()));
        let capturing_cmd = Arc::new(AtomicBool::new(false));
        let last_voice_at = Arc::new(Mutex::new(Instant::now()));
        let stream_err = Arc::new(AtomicBool::new(false));

        let sq_cb = Arc::clone(&stream_queue);
        let pr_cb = Arc::clone(&preroll_buf);
        let cmd_cb = Arc::clone(&cmd_buf);
        let cap_cb = Arc::clone(&capturing_cmd);
        let last_v_cb = Arc::clone(&last_voice_at);
        let run_cb = Arc::clone(&running_flag);
        let mute_cb = Arc::clone(&muted_flag);
        let sleep_cb = Arc::clone(&sleep_flag);
        let lvl_cb = Arc::clone(&level_arc);
        let rms_cb = Arc::clone(&rms_arc);
        let peak_cb = Arc::clone(&peak_arc);
        let noise_cb = Arc::clone(&noise_arc);
        let count_cb = Arc::clone(&cb_count_arc);
        let frames_cb = Arc::clone(&frames_arc);
        let ts_cb = Arc::clone(&last_cb_arc);

        let process_mono = move |mono: &[f32]| {
            if !run_cb.load(Ordering::SeqCst)
                || mute_cb.load(Ordering::SeqCst)
                || sleep_cb.load(Ordering::SeqCst)
                || mono.is_empty()
            {
                return;
            }
            count_cb.fetch_add(1, Ordering::Relaxed);
            frames_cb.fetch_add(mono.len() as u64, Ordering::Relaxed);
            ts_cb.store(now_epoch_ms(), Ordering::Relaxed);

            let (rms, peak) = compute_rms_and_peak(mono);
            let norm_lvl = normalize_input_level(rms, peak);
            let prev_noise = f32::from_bits(noise_cb.load(Ordering::Relaxed));
            let next_noise = if prev_noise == 0.0 {
                rms
            } else {
                prev_noise * 0.96 + rms * 0.04
            };
            rms_cb.store(rms.to_bits(), Ordering::Relaxed);
            peak_cb.store(peak.to_bits(), Ordering::Relaxed);
            noise_cb.store(next_noise.to_bits(), Ordering::Relaxed);
            lvl_cb.store(norm_lvl.to_bits(), Ordering::Relaxed);

            if rms > 0.012 {
                *last_v_cb.lock().unwrap() = Instant::now();
            }

            if cap_cb.load(Ordering::SeqCst) {
                let mut cb = cmd_cb.lock().unwrap();
                if cb.len() < (sr as usize * 15) {
                    cb.extend_from_slice(mono);
                }
            } else {
                {
                    let mut pr = pr_cb.lock().unwrap();
                    for &s in mono {
                        if pr.len() >= preroll_cap {
                            pr.pop_front();
                        }
                        pr.push_back(s);
                    }
                }
                let mut sq = sq_cb.lock().unwrap();
                if sq.len() < (sr as usize * 3) {
                    sq.extend_from_slice(mono);
                }
            }
        };

        let p_f32 = process_mono.clone();
        let se_cb = Arc::clone(&stream_err);
        let sample_format = config.sample_format();
        let stream_cfg: cpal::StreamConfig = config.into();
        let stream_res = match sample_format {
            cpal::SampleFormat::F32 => device.build_input_stream(
                &stream_cfg,
                move |data: &[f32], _| {
                    let mono = downmix_to_mono_f32(data, channels);
                    p_f32(&mono);
                },
                move |_| se_cb.store(true, Ordering::SeqCst),
                None,
            ),
            cpal::SampleFormat::I16 => {
                let p_i16 = process_mono;
                device.build_input_stream(
                    &stream_cfg,
                    move |data: &[i16], _| {
                        let f32s: Vec<f32> = data.iter().map(|&s| s as f32 / 32768.0).collect();
                        let mono = downmix_to_mono_f32(&f32s, channels);
                        p_i16(&mono);
                    },
                    move |_| se_cb.store(true, Ordering::SeqCst),
                    None,
                )
            }
            cpal::SampleFormat::I32 => {
                let p_i32 = process_mono;
                device.build_input_stream(
                    &stream_cfg,
                    move |data: &[i32], _| {
                        let f32s: Vec<f32> =
                            data.iter().map(|&s| s as f32 / 2147483648.0).collect();
                        let mono = downmix_to_mono_f32(&f32s, channels);
                        p_i32(&mono);
                    },
                    move |_| se_cb.store(true, Ordering::SeqCst),
                    None,
                )
            }
            cpal::SampleFormat::U16 => {
                let p_u16 = process_mono;
                device.build_input_stream(
                    &stream_cfg,
                    move |data: &[u16], _| {
                        let f32s: Vec<f32> = data
                            .iter()
                            .map(|&s| (s as f32 - 32768.0) / 32768.0)
                            .collect();
                        let mono = downmix_to_mono_f32(&f32s, channels);
                        p_u16(&mono);
                    },
                    move |_| se_cb.store(true, Ordering::SeqCst),
                    None,
                )
            }
            cpal::SampleFormat::I8 => {
                let p_i8 = process_mono;
                device.build_input_stream(
                    &stream_cfg,
                    move |data: &[i8], _| {
                        let f32s: Vec<f32> = data.iter().map(|&s| s as f32 / 128.0).collect();
                        let mono = downmix_to_mono_f32(&f32s, channels);
                        p_i8(&mono);
                    },
                    move |_| se_cb.store(true, Ordering::SeqCst),
                    None,
                )
            }
            cpal::SampleFormat::U8 => {
                let p_u8 = process_mono;
                device.build_input_stream(
                    &stream_cfg,
                    move |data: &[u8], _| {
                        let f32s: Vec<f32> =
                            data.iter().map(|&s| (s as f32 - 128.0) / 128.0).collect();
                        let mono = downmix_to_mono_f32(&f32s, channels);
                        p_u8(&mono);
                    },
                    move |_| se_cb.store(true, Ordering::SeqCst),
                    None,
                )
            }
            other => {
                let msg = format!("Unsupported microphone sample format: {:?}", other);
                *err_arc.lock().unwrap() = Some(msg.clone());
                *mode_arc.lock().unwrap() = AudioSessionMode::Error;
                running_flag.store(false, Ordering::SeqCst);
                let _ = app_clone.emit("wakeword-error", msg);
                return;
            }
        };

        let stream = match stream_res {
            Ok(s) => s,
            Err(e) => {
                let msg = format!("Microphone stream creation failed: {}", e);
                *err_arc.lock().unwrap() = Some(msg.clone());
                *mode_arc.lock().unwrap() = AudioSessionMode::Error;
                running_flag.store(false, Ordering::SeqCst);
                let _ = app_clone.emit("wakeword-error", msg);
                return;
            }
        };

        if let Err(e) = stream.play() {
            let msg = format!("Failed to start microphone stream playback: {}", e);
            *err_arc.lock().unwrap() = Some(msg.clone());
            *mode_arc.lock().unwrap() = AudioSessionMode::Error;
            running_flag.store(false, Ordering::SeqCst);
            let _ = app_clone.emit("wakeword-error", msg);
            return;
        }

        let stream_started_at = Instant::now();
        let mut no_audio_flagged = false;

        while running_flag.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(85));

            // Watchdog: never sit in a false STANDBY if CPAL never fires callbacks
            if !muted_flag.load(Ordering::SeqCst)
                && !sleep_flag.load(Ordering::SeqCst)
                && !no_audio_flagged
                && stream_started_at.elapsed().as_millis() > 2500
                && cb_count_arc.load(Ordering::Relaxed) == 0
            {
                no_audio_flagged = true;
                let msg = "Microphone audio is not being received. Check Windows microphone permissions and selected input device.".to_string();
                *err_arc.lock().unwrap() = Some(msg.clone());
                *mode_arc.lock().unwrap() = AudioSessionMode::Error;
                let _ = app_clone.emit("wakeword-error", msg);
            }

            // Emit throttled telemetry (~11 Hz) to frontend
            let current_mode = if muted_flag.load(Ordering::SeqCst) || !enabled_flag.load(Ordering::SeqCst) {
                AudioSessionMode::Muted
            } else if tts_active_arc.load(Ordering::SeqCst) {
                AudioSessionMode::Speaking
            } else {
                *mode_arc.lock().unwrap()
            };
            let _ = app_clone.emit(
                "wakeword-telemetry",
                AudioTelemetry {
                    mode: current_mode,
                    input_level: f32::from_bits(level_arc.load(Ordering::Relaxed)),
                    rms_level: f32::from_bits(rms_arc.load(Ordering::Relaxed)),
                    peak_level: f32::from_bits(peak_arc.load(Ordering::Relaxed)),
                    noise_floor: f32::from_bits(noise_arc.load(Ordering::Relaxed)),
                    callback_count: cb_count_arc.load(Ordering::Relaxed),
                    frames_received: frames_arc.load(Ordering::Relaxed),
                    last_callback_ms: last_cb_arc.load(Ordering::Relaxed),
                    sherpa_chunks_fed: chunks_fed_arc.load(Ordering::Relaxed),
                    sherpa_initialized: sherpa_init_arc.load(Ordering::Relaxed),
                    decoder_invocations: dec_inv_arc.load(Ordering::Relaxed),
                    last_inference_ms: last_inf_arc.load(Ordering::Relaxed),
                    last_recognition_result: last_rec_res_arc.lock().unwrap().clone(),
                    keywords_file_path: kw_path_arc.lock().unwrap().clone(),
                    model_config_summary: cfg_sum_arc.lock().unwrap().clone(),
                    last_detection_keyword: last_det_kw_arc.lock().unwrap().clone(),
                    last_detection_ms: last_det_ms_arc.load(Ordering::Relaxed),
                    sample_rate: sr_arc.load(Ordering::Relaxed),
                    channels: ch_arc.load(Ordering::Relaxed),
                    sample_format: fmt_arc.lock().unwrap().clone(),
                    active_device: dev_arc.lock().unwrap().clone(),
                    last_error: err_arc.lock().unwrap().clone(),
                },
            );

            if stream_err.load(Ordering::SeqCst) {
                let msg = "Microphone disconnected or interrupted.".to_string();
                *err_arc.lock().unwrap() = Some(msg.clone());
                *mode_arc.lock().unwrap() = AudioSessionMode::Error;
                let _ = app_clone.emit("wakeword-error", msg);
                break;
            }

            if muted_flag.load(Ordering::SeqCst) || sleep_flag.load(Ordering::SeqCst) {
                stream_queue.lock().unwrap().clear();
                continue;
            }

            let now_ms = now_epoch_ms();
            if tts_active_arc.load(Ordering::SeqCst) || now_ms < tts_until_arc.load(Ordering::SeqCst) {
                stream_queue.lock().unwrap().clear();
                #[cfg(target_os = "windows")]
                kws_engine.reset();
                continue;
            }

            if now_ms - last_act_arc.load(Ordering::SeqCst) < 2200 {
                stream_queue.lock().unwrap().clear();
                continue;
            }

            let chunk: Vec<f32> = {
                let mut sq = stream_queue.lock().unwrap();
                if sq.is_empty() {
                    continue;
                }
                std::mem::take(&mut *sq)
            };

            let resampled = resample_linear(&chunk, sr, 16000);
            if resampled.is_empty() {
                continue;
            }
            chunks_fed_arc.fetch_add(1, Ordering::Relaxed);

            #[cfg(target_os = "windows")]
            let detected = {
                let (det, dec_steps, raw_json) = kws_engine.feed_and_detect_with_stats(&resampled);
                if dec_steps > 0 {
                    dec_inv_arc.fetch_add(dec_steps, Ordering::Relaxed);
                    last_inf_arc.store(now_epoch_ms(), Ordering::Relaxed);
                }
                if let Some(json) = raw_json {
                    *last_rec_res_arc.lock().unwrap() = Some(json);
                }
                det
            };
            #[cfg(not(target_os = "windows"))]
            let detected: Option<String> = None;

            if let Some(kw) = detected {
                let det_ms = now_epoch_ms();
                last_act_arc.store(det_ms, Ordering::SeqCst);
                *last_det_kw_arc.lock().unwrap() = Some(kw.clone());
                last_det_ms_arc.store(det_ms, Ordering::SeqCst);
                cancel_flag.store(false, Ordering::SeqCst);

                {
                    let mut cb = cmd_buf.lock().unwrap();
                    cb.clear();
                    let pr = preroll_buf.lock().unwrap();
                    cb.extend(pr.iter().copied());
                }
                *last_voice_at.lock().unwrap() = Instant::now();
                capturing_cmd.store(true, Ordering::SeqCst);
                *mode_arc.lock().unwrap() = AudioSessionMode::Listening;

                if let Some(win) = app_clone.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                let _ = app_clone.emit("wakeword-detected", kw);

                let timeout_sec = *timeout_arc.lock().unwrap();
                let listen_start = Instant::now();
                while running_flag.load(Ordering::SeqCst)
                    && !muted_flag.load(Ordering::SeqCst)
                    && !cancel_flag.load(Ordering::SeqCst)
                {
                    std::thread::sleep(Duration::from_millis(120));
                    let silence_ms = last_voice_at.lock().unwrap().elapsed().as_millis();
                    if (listen_start.elapsed().as_millis() > 1400 && silence_ms > 1300)
                        || listen_start.elapsed().as_secs() >= timeout_sec
                    {
                        break;
                    }
                }

                capturing_cmd.store(false, Ordering::SeqCst);
                let captured: Vec<f32> = {
                    let mut cb = cmd_buf.lock().unwrap();
                    std::mem::take(&mut *cb)
                };

                if !cancel_flag.load(Ordering::SeqCst)
                    && !muted_flag.load(Ordering::SeqCst)
                    && captured.len() > (sr as usize / 2)
                {
                    let models_dir = models_directory(&app_dir);
                    if let Some(whisper_bin) = find_whisper_binary(&models_dir) {
                        let model_id = model_id_arc.lock().unwrap().clone();
                        let model_file = match model_id.as_str() {
                            "ggml-tiny.en" => "ggml-tiny.en.bin",
                            "ggml-small" => "ggml-small.bin",
                            _ => "ggml-base.bin",
                        };
                        let model_path = models_dir.join(model_file);
                        if model_path.exists() {
                            let wav_path = std::env::temp_dir()
                                .join(format!("lunip_cmd_{}.wav", std::process::id()));
                            let cmd_16k = resample_linear(&captured, sr, 16000);
                            if write_wav_i16(&wav_path, &cmd_16k, 16000).is_ok() {
                                let lang = lang_arc.lock().unwrap().clone();
                                let w_lang = match lang.as_str() {
                                    "en" => "en",
                                    "te" => "te",
                                    _ => "auto",
                                };
                                if let Ok(out) = hidden_command(
                                    whisper_bin.to_string_lossy().as_ref(),
                                )
                                .args([
                                    "-m",
                                    model_path.to_string_lossy().as_ref(),
                                    "-f",
                                    wav_path.to_string_lossy().as_ref(),
                                    "-l",
                                    w_lang,
                                    "--no-timestamps",
                                ])
                                .output()
                                {
                                    let text = String::from_utf8_lossy(&out.stdout)
                                        .lines()
                                        .map(|l| l.trim())
                                        .filter(|l| !l.is_empty() && !l.starts_with('['))
                                        .collect::<Vec<_>>()
                                        .join(" ")
                                        .trim()
                                        .to_string();
                                    if !text.is_empty() {
                                        let _ = app_clone
                                            .emit("wakeword-command-transcript", text);
                                    }
                                }
                                let _ = std::fs::remove_file(&wav_path);
                            }
                        }
                    }
                }

                preroll_buf.lock().unwrap().clear();
                stream_queue.lock().unwrap().clear();
                #[cfg(target_os = "windows")]
                kws_engine.reset();
                *mode_arc.lock().unwrap() = if muted_flag.load(Ordering::SeqCst) {
                    AudioSessionMode::Muted
                } else {
                    AudioSessionMode::Standby
                };
            }
        }
        drop(stream);
    });

    *state.worker_handle.lock().unwrap() = Some(handle);
    Ok(())
}

pub fn run_full_voice_diagnostics(
    app: &AppHandle,
    ww: &WakeWordState,
    continuous_active: bool,
    manual_recording: bool,
) -> VoiceDiagnosticsReport {
    let mut checks = Vec::new();
    let app_dir = ww.app_data_dir.lock().unwrap().clone();

    // 1. Audio host initialization
    let host = cpal::default_host();
    checks.push(VoiceDiagnosticCheck {
        id: "audio_host".into(),
        name: "Audio Host Initialization".into(),
        status: "passed".into(),
        detail: format!("Initialized CPAL host: {:?}.", host.id()),
        fix: None,
    });

    // 2. Microphone enumeration
    let devices = list_input_devices().unwrap_or_default();
    checks.push(VoiceDiagnosticCheck {
        id: "mic_enum".into(),
        name: "Microphone Enumeration".into(),
        status: if devices.is_empty() { "failed" } else { "passed" }.into(),
        detail: if devices.is_empty() {
            "No microphone input devices enumerated.".into()
        } else {
            format!("{} input device(s): {}", devices.len(), devices.iter().map(|d| d.name.as_str()).collect::<Vec<_>>().join(", "))
        },
        fix: if devices.is_empty() {
            Some("Connect or enable a Windows microphone input device.".into())
        } else {
            None
        },
    });

    // 3. Default microphone detection
    let default_dev = host.default_input_device();
    checks.push(VoiceDiagnosticCheck {
        id: "default_mic".into(),
        name: "Default Microphone Detection".into(),
        status: if default_dev.is_some() { "passed" } else { "failed" }.into(),
        detail: default_dev
            .as_ref()
            .and_then(|d| d.name().ok())
            .unwrap_or_else(|| "No default input device configured in Windows.".into()),
        fix: if default_dev.is_none() {
            Some("Set a default input device in Windows Sound Settings.".into())
        } else {
            None
        },
    });

    // 4. Selected device availability
    let pref = ww.preferred_device.lock().unwrap().clone();
    let sel_res = select_input_device(pref.as_deref());
    checks.push(VoiceDiagnosticCheck {
        id: "selected_device".into(),
        name: "Selected Device Availability".into(),
        status: if sel_res.is_ok() { "passed" } else { "failed" }.into(),
        detail: match &sel_res {
            Ok(d) => format!("Selected: {}", d.name().unwrap_or_else(|_| "Default".into())),
            Err(e) => e.clone(),
        },
        fix: if sel_res.is_err() {
            Some("Select an available microphone in Settings > Microphone Settings.".into())
        } else {
            None
        },
    });

    // 5-8: Live stream creation, playback, actual callback execution & frames received
    let mut probe_frames: u64 = 0;
    let mut probe_callbacks: u64 = 0;
    let mut probe_rms: f32 = 0.0;
    let mut probe_sr: u32 = 0;
    let mut stream_created = false;
    let mut stream_played = false;

    if ww.worker_running.load(Ordering::SeqCst) {
        stream_created = true;
        stream_played = true;
        probe_callbacks = ww.callback_count.load(Ordering::Relaxed);
        probe_frames = ww.frames_received.load(Ordering::Relaxed);
        probe_rms = f32::from_bits(ww.rms_level_bits.load(Ordering::Relaxed));
        probe_sr = ww.sample_rate.load(Ordering::Relaxed);
    } else if let Ok(dev) = sel_res {
        if let Ok(cfg) = dev.default_input_config() {
            probe_sr = cfg.sample_rate().0;
            let ch = cfg.channels() as usize;
            let cb_cnt = Arc::new(AtomicU64::new(0));
            let fr_cnt = Arc::new(AtomicU64::new(0));
            let last_rms = Arc::new(AtomicU32::new(0));
            let cb_c = Arc::clone(&cb_cnt);
            let fr_c = Arc::clone(&fr_cnt);
            let lr_c = Arc::clone(&last_rms);
            let scfg: cpal::StreamConfig = cfg.clone().into();
            let s_res = match cfg.sample_format() {
                cpal::SampleFormat::F32 => dev.build_input_stream(
                    &scfg,
                    move |d: &[f32], _| {
                        cb_c.fetch_add(1, Ordering::Relaxed);
                        let m = downmix_to_mono_f32(d, ch);
                        fr_c.fetch_add(m.len() as u64, Ordering::Relaxed);
                        let (r, _) = compute_rms_and_peak(&m);
                        lr_c.store(r.to_bits(), Ordering::Relaxed);
                    },
                    |_| {},
                    None,
                ),
                cpal::SampleFormat::I16 => dev.build_input_stream(
                    &scfg,
                    move |d: &[i16], _| {
                        cb_c.fetch_add(1, Ordering::Relaxed);
                        let f: Vec<f32> = d.iter().map(|&s| s as f32 / 32768.0).collect();
                        let m = downmix_to_mono_f32(&f, ch);
                        fr_c.fetch_add(m.len() as u64, Ordering::Relaxed);
                        let (r, _) = compute_rms_and_peak(&m);
                        lr_c.store(r.to_bits(), Ordering::Relaxed);
                    },
                    |_| {},
                    None,
                ),
                _ => Err(cpal::BuildStreamError::StreamConfigNotSupported),
            };
            if let Ok(stream) = s_res {
                stream_created = true;
                if stream.play().is_ok() {
                    stream_played = true;
                    std::thread::sleep(Duration::from_millis(650));
                }
                drop(stream);
            }
            probe_callbacks = cb_cnt.load(Ordering::Relaxed);
            probe_frames = fr_cnt.load(Ordering::Relaxed);
            probe_rms = f32::from_bits(last_rms.load(Ordering::Relaxed));
        }
    }

    checks.push(VoiceDiagnosticCheck {
        id: "stream_create".into(),
        name: "Input Stream Creation".into(),
        status: if stream_created { "passed" } else { "failed" }.into(),
        detail: if stream_created {
            format!("CPAL input stream created ({} Hz).", probe_sr)
        } else {
            "Failed to create CPAL input stream.".into()
        },
        fix: if !stream_created { Some("Check Windows Sound settings and exclusive mode.".into()) } else { None },
    });

    checks.push(VoiceDiagnosticCheck {
        id: "stream_play".into(),
        name: "Input Stream Playback".into(),
        status: if stream_played { "passed" } else { "failed" }.into(),
        detail: if stream_played { "Input stream started successfully.".into() } else { "stream.play() failed.".into() },
        fix: if !stream_played { Some("Verify Windows microphone privacy permission is enabled.".into()) } else { None },
    });

    checks.push(VoiceDiagnosticCheck {
        id: "callback_exec".into(),
        name: "Actual Callback Execution".into(),
        status: if probe_callbacks > 0 { "passed" } else { "failed" }.into(),
        detail: if probe_callbacks > 0 {
            format!("{} audio callbacks executed.", probe_callbacks)
        } else {
            "0 audio callbacks executed. Microphone audio is not being received.".into()
        },
        fix: if probe_callbacks == 0 {
            Some("Check Windows Settings > Privacy & Security > Microphone and selected device.".into())
        } else {
            None
        },
    });

    checks.push(VoiceDiagnosticCheck {
        id: "frames_received".into(),
        name: "Audio Frames Received".into(),
        status: if probe_frames > 0 { "passed" } else { "failed" }.into(),
        detail: format!("{} mono audio frames received.", probe_frames),
        fix: if probe_frames == 0 {
            Some("Microphone stream delivered 0 frames; try switching microphone devices.".into())
        } else {
            None
        },
    });

    // 9. Sample-rate conversion
    let resampled = resample_linear(&vec![0.1f32; 480], 48000, 16000);
    let sr_ok = resampled.len() == 160 && resampled.iter().all(|x| x.is_finite());
    checks.push(VoiceDiagnosticCheck {
        id: "sample_rate".into(),
        name: "Sample-Rate Conversion (16 kHz Mono)".into(),
        status: if sr_ok { "passed" } else { "failed" }.into(),
        detail: format!("48 kHz -> 16 kHz produced {} finite samples.", resampled.len()),
        fix: None,
    });

    // 10. Live RMS calculation (distinguish silence from no-callback)
    let rms_status = if probe_callbacks == 0 {
        "failed"
    } else if probe_rms == 0.0 {
        "warning"
    } else {
        "passed"
    };
    checks.push(VoiceDiagnosticCheck {
        id: "live_rms".into(),
        name: "Live RMS Calculation".into(),
        status: rms_status.into(),
        detail: if probe_callbacks == 0 {
            "Cannot compute RMS without audio callbacks.".into()
        } else if probe_rms == 0.0 {
            "Callbacks active, but RMS is 0.0 (mic may be hardware-muted or completely silent).".into()
        } else {
            format!("Live RMS = {:.5} (normal active capture).", probe_rms)
        },
        fix: if rms_status == "warning" {
            Some("Check physical microphone mute switch or speak near the mic.".into())
        } else {
            None
        },
    });

    // 11 & 12: Audio delivery to sherpa-onnx & keyword inference execution
    let assets = find_sherpa_kws_assets(&app_dir);
    #[cfg(target_os = "windows")]
    let (delivery_ok, inf_detail) = match &assets {
        Some(a) => match SherpaKwsEngine::new(a, *ww.sensitivity.lock().unwrap()) {
            Ok(mut eng) => {
                let _ = eng.feed_and_detect(&vec![0.0f32; 1600]);
                (true, "In-process sherpa-onnx C-API accepted 16 kHz PCM & executed inference.".to_string())
            }
            Err(e) => (false, e),
        },
        None => (false, "sherpa-onnx KWS model or DLL missing.".to_string()),
    };
    #[cfg(not(target_os = "windows"))]
    let (delivery_ok, inf_detail) = (false, "Windows only".to_string());

    checks.push(VoiceDiagnosticCheck {
        id: "sherpa_delivery".into(),
        name: "Audio Delivery to sherpa-onnx".into(),
        status: if delivery_ok { "passed" } else { "failed" }.into(),
        detail: if delivery_ok {
            format!("16 kHz PCM delivery ready (chunks fed so far: {}).", ww.sherpa_chunks_fed.load(Ordering::Relaxed))
        } else {
            inf_detail.clone()
        },
        fix: if !delivery_ok { Some("Run scripts/setup-wakeword.ps1.".into()) } else { None },
    });

    checks.push(VoiceDiagnosticCheck {
        id: "keyword_inference".into(),
        name: "Keyword Inference Execution".into(),
        status: if delivery_ok { "passed" } else { "failed" }.into(),
        detail: inf_detail,
        fix: if !delivery_ok { Some("Verify keywords.txt BPE tokens & ONNX model files.".into()) } else { None },
    });

    // 13 & 14: Wake-word event & Frontend telemetry event delivery
    let det_ev_ok = app.emit("wakeword-diagnostics-ping", true).is_ok();
    checks.push(VoiceDiagnosticCheck {
        id: "wakeword_event".into(),
        name: "Wake-Word Detection Event".into(),
        status: if det_ev_ok { "passed" } else { "failed" }.into(),
        detail: if ww.last_detection_ms.load(Ordering::Relaxed) > 0 {
            format!("Last detection: {}", ww.last_detection_keyword.lock().unwrap().as_deref().unwrap_or("HEY_LUNI"))
        } else {
            "Event channel verified (no wake-word triggered in this session yet).".into()
        },
        fix: None,
    });

    let tel_ok = app.emit("wakeword-telemetry", build_audio_telemetry(ww)).is_ok();
    checks.push(VoiceDiagnosticCheck {
        id: "frontend_telemetry".into(),
        name: "Frontend Event Delivery".into(),
        status: if tel_ok { "passed" } else { "failed" }.into(),
        detail: if tel_ok {
            "Telemetry event delivered to React frontend.".into()
        } else {
            "Failed to emit telemetry event.".into()
        },
        fix: None,
    });

    let _ = (continuous_active, manual_recording);

    let has_fail = checks.iter().any(|c| c.status == "failed");
    let has_warn = checks.iter().any(|c| c.status == "warning");
    let overall = if has_fail {
        "failed"
    } else if has_warn {
        "warning"
    } else {
        "passed"
    }
    .to_string();

    VoiceDiagnosticsReport {
        overall,
        checks,
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

#[cfg(target_os = "windows")]
pub fn set_windows_startup(enabled: bool) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    let subkey: Vec<u16> = "Software\\Microsoft\\Windows\\CurrentVersion\\Run\0"
        .encode_utf16()
        .collect();
    let val_name: Vec<u16> = "LUNIP\0".encode_utf16().collect();

    unsafe {
        let mut hkey = Default::default();
        let rc = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        );
        if rc.is_err() {
            return Err("Failed to open HKCU Run registry key.".to_string());
        }

        let res = if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let cmd = format!("\"{}\" --background\0", exe.display());
            let wide: Vec<u16> = cmd.encode_utf16().collect();
            let bytes = std::slice::from_raw_parts(
                wide.as_ptr() as *const u8,
                wide.len() * std::mem::size_of::<u16>(),
            );
            RegSetValueExW(hkey, PCWSTR(val_name.as_ptr()), 0, REG_SZ, Some(bytes))
        } else {
            RegDeleteValueW(hkey, PCWSTR(val_name.as_ptr()))
        };

        let _ = RegCloseKey(hkey);
        if enabled && res.is_err() {
            return Err("Failed to write LUNIP startup registry entry.".to_string());
        }
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn set_windows_startup(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(target_os = "windows")]
pub struct SingleInstanceGuard(windows::Win32::Foundation::HANDLE);

#[cfg(target_os = "windows")]
impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        unsafe {
            let _ = windows::Win32::Foundation::CloseHandle(self.0);
        }
    }
}

#[cfg(target_os = "windows")]
pub fn acquire_single_instance_or_focus() -> Option<SingleInstanceGuard> {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    let name: Vec<u16> = "Local\\LUNIP_SingleInstance_Mutex\0"
        .encode_utf16()
        .collect();
    unsafe {
        let handle = CreateMutexW(None, false, PCWSTR(name.as_ptr())).ok()?;
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let title: Vec<u16> = "LUNIP — Intelligence, Within Reach.\0"
                .encode_utf16()
                .collect();
            if let Ok(hwnd) = FindWindowW(None, PCWSTR(title.as_ptr())) {
                if !hwnd.is_invalid() {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                    let _ = SetForegroundWindow(hwnd);
                }
            }
            let _ = windows::Win32::Foundation::CloseHandle(handle);
            return None;
        }
        Some(SingleInstanceGuard(handle))
    }
}

#[cfg(target_os = "windows")]
pub fn start_power_and_hotkey_listener(app: AppHandle) {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        RegisterHotKey, UnregisterHotKey, MOD_CONTROL, MOD_SHIFT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW,
        TranslateMessage, HWND_MESSAGE, MSG, PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMESUSPEND,
        PBT_APMSUSPEND, WM_HOTKEY, WM_POWERBROADCAST, WNDCLASSW,
    };

    static APP_PTR: Mutex<Option<AppHandle>> = Mutex::new(None);
    *APP_PTR.lock().unwrap() = Some(app);

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_POWERBROADCAST {
            if let Some(app) = APP_PTR.lock().unwrap().as_ref().cloned() {
                if let Some(ww) = app.try_state::<WakeWordState>() {
                    let code = wparam.0 as u32;
                    if code == PBT_APMSUSPEND {
                        ww.sleep_paused.store(true, Ordering::SeqCst);
                        stop_wakeword_listener(Some(&app), &ww);
                    } else if code == PBT_APMRESUMEAUTOMATIC || code == PBT_APMRESUMESUSPEND {
                        ww.sleep_paused.store(false, Ordering::SeqCst);
                        if ww.enabled.load(Ordering::SeqCst) && !ww.muted.load(Ordering::SeqCst) {
                            let _ = start_wakeword_listener(app.clone(), &ww);
                        }
                    }
                }
            }
        } else if msg == WM_HOTKEY && wparam.0 == 1 {
            if let Some(app) = APP_PTR.lock().unwrap().as_ref().cloned() {
                if let Some(ww) = app.try_state::<WakeWordState>() {
                    let next_muted = !ww.muted.load(Ordering::SeqCst);
                    ww.muted.store(next_muted, Ordering::SeqCst);
                    if next_muted {
                        stop_wakeword_listener(Some(&app), &ww);
                    } else if ww.enabled.load(Ordering::SeqCst) {
                        let _ = start_wakeword_listener(app.clone(), &ww);
                    } else {
                        emit_wakeword_status(&app, &ww);
                    }
                }
            }
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    std::thread::spawn(move || unsafe {
        let class_name: Vec<u16> = "LUNIP_Lifecycle_Wnd\0".encode_utf16().collect();
        let wc = WNDCLASSW {
            lpfnWndProc: Some(wnd_proc),
            lpszClassName: PCWSTR(class_name.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&wc);
        let hwnd = CreateWindowExW(
            Default::default(),
            PCWSTR(class_name.as_ptr()),
            PCWSTR(class_name.as_ptr()),
            Default::default(),
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            None,
            None,
            None,
        )
        .unwrap_or_default();

        if !hwnd.is_invalid() {
            let _ = RegisterHotKey(hwnd, 1, MOD_CONTROL | MOD_SHIFT, 0x4D);
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let _ = UnregisterHotKey(hwnd, 1);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rms_and_peak_handle_empty_and_normal_signals() {
        assert_eq!(compute_rms_and_peak(&[]), (0.0, 0.0));
        let (rms, peak) = compute_rms_and_peak(&[0.5, -0.5, 0.5, -0.5]);
        assert!((rms - 0.5).abs() < 0.001);
        assert!((peak - 0.5).abs() < 0.001);
    }

    #[test]
    fn normalization_clamps_and_handles_non_finite() {
        assert_eq!(normalize_input_level(f32::NAN, 0.5), 0.0);
        assert_eq!(normalize_input_level(0.5, 1.0), 1.0);
        assert!(normalize_input_level(0.02, 0.05) > 0.1);
    }

    #[test]
    fn mono_downmix_and_resampling_handle_edge_cases() {
        let mono = downmix_to_mono_f32(&[0.5, -0.5, 0.8, 0.4], 2);
        assert_eq!(mono.len(), 2);
        assert!(mono[0].abs() < 0.001);
        assert!((mono[1] - 0.6).abs() < 0.001);

        assert!(resample_linear(&[], 48000, 16000).is_empty());
        let res = resample_linear(&vec![0.25, f32::NAN, 0.25, 0.25, 0.25, 0.25], 48000, 16000);
        assert_eq!(res.len(), 2);
        assert!(res.iter().all(|v| v.is_finite()));
    }

    #[test]
    fn default_wakeword_state_is_muted_and_disabled() {
        let state = WakeWordState::default();
        let status = build_wakeword_status(&state);
        assert_eq!(status.mode, AudioSessionMode::Muted);
        assert!(!status.enabled);
        assert!(!status.muted);
    }

    #[test]
    fn muted_overrides_enabled_in_status() {
        let state = WakeWordState::default();
        state.enabled.store(true, Ordering::SeqCst);
        *state.mode.lock().unwrap() = AudioSessionMode::Standby;
        state.muted.store(true, Ordering::SeqCst);
        let status = build_wakeword_status(&state);
        assert_eq!(status.mode, AudioSessionMode::Muted);
        assert!(status.muted);
    }

    #[test]
    fn tts_suppression_tracks_active_and_clears_after_stop() {
        let state = WakeWordState::default();
        assert!(!is_tts_suppressed(&state));
        set_tts_speaking(&state, true);
        assert!(is_tts_suppressed(&state));
        set_tts_speaking(&state, false);
        assert!(!state.tts_active.load(Ordering::SeqCst));
    }

    #[test]
    fn keywords_file_contains_verified_bpe_tokens() {
        let tmp = std::env::temp_dir().join(format!("lunip_kw_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&tmp);
        let kw = ensure_default_keywords_file(&tmp);
        let content = std::fs::read_to_string(&kw).unwrap();
        assert!(content.contains("@HEY_LUNI"));
        assert!(content.contains("▁HE Y ▁ LU N I"));
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn process_diagnostics_reports_memory() {
        let (cpu, mem_mb) = get_process_diagnostics();
        assert!(cpu >= 0.0);
        assert!(mem_mb > 0.0);
    }

    #[test]
    fn diag_inprocess_sherpa_on_ref_wav() {
        let wav_path = std::env::temp_dir().join("hey_luni_ref.wav");
        if !wav_path.exists() {
            println!("SKIP: hey_luni_ref.wav not found");
            return;
        }
        let app_dir = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("data"))
            .join("com.avesya.desktop");
        let assets = match find_sherpa_kws_assets(&app_dir) {
            Some(a) => a,
            None => {
                println!("SKIP: wakeword assets not found at {:?}", app_dir);
                return;
            }
        };
        let mut reader = hound::WavReader::open(&wav_path).unwrap();
        let samples: Vec<f32> = reader
            .samples::<i16>()
            .map(|s| s.unwrap() as f32 / 32768.0)
            .collect();
        println!("WAV samples: {}, rate: {}", samples.len(), reader.spec().sample_rate);

        let mut engine = SherpaKwsEngine::new(&assets, 0.55).expect("SherpaKwsEngine init failed");
        let mut detected = None;
        let mut total_dec_steps = 0u64;
        for (idx, chunk) in samples.chunks(1600).enumerate() {
            let (kw_opt, dec_steps, raw_json) = engine.feed_and_detect_with_stats(chunk);
            total_dec_steps += dec_steps;
            if let Some(kw) = kw_opt {
                println!("DETECTED at chunk {}: {} (raw: {:?})", idx, kw, raw_json);
                detected = Some(kw);
                break;
            }
        }
        println!("FINAL DETECTED: {:?}, decoder steps: {}", detected, total_dec_steps);
        assert!(total_dec_steps > 0, "Expected decoder steps > 0");
        assert!(detected.is_some(), "In-process SherpaKwsEngine failed to detect HEY_LUNI!");
    }
}
