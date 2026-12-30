use std::path::PathBuf;
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
pub const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Creates a `Command` configured with `CREATE_NO_WINDOW` on Windows
/// so background utilities never flash a visible console window.
pub fn hidden_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[cfg(target_os = "windows")]
use windows::{
    Win32::Foundation::{BOOL, HWND, LPARAM, WPARAM},
    Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    },
    Win32::Media::Audio::{
        eMultimedia, eRender, Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator,
        MMDeviceEnumerator,
    },
    Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
    },
    Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
    Win32::System::Shutdown::LockWorkStation,
    Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetSystemMetrics, GetWindowTextW, IsWindowVisible,
        PostMessageW, SetForegroundWindow, ShowWindow, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN,
        SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, WM_CLOSE,
    },
};

pub fn lock_workstation() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        LockWorkStation().map_err(|e| format!("Failed to lock workstation: {}", e))?;
        Ok("Workstation locked.".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    Err("Lock workstation is only supported on Windows.".to_string())
}

pub fn get_battery_info() -> (Option<u8>, Option<bool>) {
    #[cfg(target_os = "windows")]
    unsafe {
        let mut status = SYSTEM_POWER_STATUS::default();
        if GetSystemPowerStatus(&mut status).is_ok() {
            let pct = if status.BatteryLifePercent <= 100 {
                Some(status.BatteryLifePercent)
            } else {
                None
            };
            let charging = if status.BatteryFlag == 128 {
                None // No system battery
            } else {
                Some(status.ACLineStatus == 1)
            };
            return (pct, charging);
        }
    }
    (None, None)
}

#[cfg(target_os = "windows")]
unsafe fn with_endpoint_volume<F, R>(f: F) -> Result<R, String>
where
    F: FnOnce(&IAudioEndpointVolume) -> Result<R, String>,
{
    let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    let should_uninit = hr.is_ok();
    let res = (|| {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("Audio enumerator error: {}", e))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| format!("No default audio output device: {}", e))?;
        let volume: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("Audio endpoint activation failed: {}", e))?;
        f(&volume)
    })();
    if should_uninit {
        CoUninitialize();
    }
    res
}

pub fn get_volume_and_mute() -> (u8, bool) {
    #[cfg(target_os = "windows")]
    unsafe {
        if let Ok(res) = with_endpoint_volume(|vol| {
            let level = vol
                .GetMasterVolumeLevelScalar()
                .map_err(|e| e.to_string())?;
            let muted = vol.GetMute().map_err(|e| e.to_string())?;
            Ok(((level * 100.0).round() as u8, muted.as_bool()))
        }) {
            return res;
        }
    }
    (50, false)
}

pub fn set_volume_percent(percent: u8) -> Result<u8, String> {
    let clamped = percent.min(100);
    #[cfg(target_os = "windows")]
    unsafe {
        with_endpoint_volume(|vol| {
            vol.SetMasterVolumeLevelScalar(clamped as f32 / 100.0, std::ptr::null())
                .map_err(|e| format!("Failed to set volume: {}", e))?;
            Ok(clamped)
        })
    }
    #[cfg(not(target_os = "windows"))]
    Err("Volume control is only supported on Windows.".to_string())
}

pub fn adjust_volume_delta(delta: i16) -> Result<u8, String> {
    let (current, _) = get_volume_and_mute();
    let next = (current as i16 + delta).clamp(0, 100) as u8;
    set_volume_percent(next)
}

pub fn set_mute(mute: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        with_endpoint_volume(|vol| {
            vol.SetMute(BOOL(if mute { 1 } else { 0 }), std::ptr::null())
                .map_err(|e| format!("Failed to change mute state: {}", e))?;
            Ok(mute)
        })
    }
    #[cfg(not(target_os = "windows"))]
    Err("Mute control is only supported on Windows.".to_string())
}

pub fn take_screenshot() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let x = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let y = GetSystemMetrics(SM_YVIRTUALSCREEN);
        let width = GetSystemMetrics(SM_CXVIRTUALSCREEN);
        let height = GetSystemMetrics(SM_CYVIRTUALSCREEN);
        if width <= 0 || height <= 0 {
            return Err("Invalid virtual screen dimensions.".to_string());
        }

        let hdc_screen = GetDC(HWND::default());
        let hdc_mem = CreateCompatibleDC(hdc_screen);
        let hbitmap = CreateCompatibleBitmap(hdc_screen, width, height);
        let old_obj = SelectObject(hdc_mem, hbitmap);

        let blt_res = BitBlt(hdc_mem, 0, 0, width, height, hdc_screen, x, y, SRCCOPY);
        if blt_res.is_err() {
            SelectObject(hdc_mem, old_obj);
            let _ = DeleteObject(hbitmap);
            let _ = DeleteDC(hdc_mem);
            ReleaseDC(HWND::default(), hdc_screen);
            return Err("Screen capture BitBlt failed.".to_string());
        }

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height, // top-down DIB
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bgra = vec![0u8; (width * height * 4) as usize];
        let lines = GetDIBits(
            hdc_mem,
            hbitmap,
            0,
            height as u32,
            Some(bgra.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );

        SelectObject(hdc_mem, old_obj);
        let _ = DeleteObject(hbitmap);
        let _ = DeleteDC(hdc_mem);
        ReleaseDC(HWND::default(), hdc_screen);

        if lines == 0 {
            return Err("Failed to read screen pixels.".to_string());
        }

        // Convert BGRA -> RGBA
        for chunk in bgra.chunks_exact_mut(4) {
            chunk.swap(0, 2);
            chunk[3] = 255;
        }

        let pictures = dirs::picture_dir()
            .or_else(dirs::desktop_dir)
            .unwrap_or_else(|| PathBuf::from("."));
        let out_dir = pictures.join("LUNIP Screenshots");
        std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
        let filename = format!(
            "lunip-screenshot-{}.png",
            chrono::Local::now().format("%Y%m%d-%H%M%S")
        );
        let out_path = out_dir.join(filename);

        let file = std::fs::File::create(&out_path).map_err(|e| e.to_string())?;
        let w = std::io::BufWriter::new(file);
        let mut encoder = png::Encoder::new(w, width as u32, height as u32);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(&bgra).map_err(|e| e.to_string())?;

        Ok(out_path)
    }
    #[cfg(not(target_os = "windows"))]
    Err("Screenshot capture is only supported on Windows.".to_string())
}

pub fn close_active_window() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return Err("No active window found.".to_string());
        }
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, &mut buf);
        let title = String::from_utf16_lossy(&buf[..len as usize]);
        PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0))
            .map_err(|e| format!("Failed to close window: {}", e))?;
        Ok(format!("Closed active window '{}'.", title))
    }
    #[cfg(not(target_os = "windows"))]
    Err("Window control is only supported on Windows.".to_string())
}

pub fn minimize_active_window() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return Err("No active window found.".to_string());
        }
        let _ = ShowWindow(hwnd, SW_MINIMIZE);
        Ok("Minimized active window.".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    Err("Window control is only supported on Windows.".to_string())
}

pub fn maximize_active_window() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return Err("No active window found.".to_string());
        }
        let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        Ok("Maximized active window.".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    Err("Window control is only supported on Windows.".to_string())
}

pub fn switch_window_by_title(query: &str) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    unsafe {
        struct SearchState {
            query: String,
            found: Option<(HWND, String)>,
        }

        unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
            if !IsWindowVisible(hwnd).as_bool() {
                return BOOL(1);
            }
            let mut buf = [0u16; 256];
            let len = GetWindowTextW(hwnd, &mut buf);
            if len == 0 {
                return BOOL(1);
            }
            let title = String::from_utf16_lossy(&buf[..len as usize]);
            let state = &mut *(lparam.0 as *mut SearchState);
            if title.to_lowercase().contains(&state.query) {
                state.found = Some((hwnd, title));
                return BOOL(0);
            }
            BOOL(1)
        }

        let mut state = SearchState {
            query: query.trim().to_lowercase(),
            found: None,
        };
        let _ = EnumWindows(Some(enum_proc), LPARAM(&mut state as *mut _ as isize));

        if let Some((hwnd, title)) = state.found {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
            Ok(format!("Switched to window '{}'.", title))
        } else {
            Err(format!("No open window matching '{}' was found.", query))
        }
    }
    #[cfg(not(target_os = "windows"))]
    Err("Window switching is only supported on Windows.".to_string())
}

/// Launches an allowlisted application directly without passing arbitrary shell strings.
pub fn launch_allowlisted_app(executable: &str, explicit_path: Option<&str>) -> Result<String, String> {
    launch_allowlisted_app_with_args(executable, explicit_path, &[])
}

pub fn launch_allowlisted_app_with_args(
    executable: &str,
    explicit_path: Option<&str>,
    args: &[&str],
) -> Result<String, String> {
    if let Some(p) = explicit_path {
        if !p.is_empty() && std::path::Path::new(p).exists() {
            Command::new(p)
                .args(args)
                .spawn()
                .map_err(|e| format!("Failed to launch '{}': {}", p, e))?;
            return Ok(format!("Launched '{}'.", executable));
        }
    }

    // Try direct spawn from PATH
    if Command::new(executable).args(args).spawn().is_ok() {
        return Ok(format!("Launched '{}'.", executable));
    }

    // Try common Windows install locations for known safe executables
    let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let program_files = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    let program_files_x86 =
        std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| "C:\\Program Files (x86)".into());

    let candidate_paths: Vec<String> = match executable.to_lowercase().as_str() {
        "chrome.exe" | "chrome" => vec![
            format!("{}\\Google\\Chrome\\Application\\chrome.exe", program_files),
            format!("{}\\Google\\Chrome\\Application\\chrome.exe", program_files_x86),
            format!("{}\\Google\\Chrome\\Application\\chrome.exe", local_app_data),
        ],
        "msedge.exe" | "msedge" => vec![
            format!("{}\\Microsoft\\Edge\\Application\\msedge.exe", program_files_x86),
            format!("{}\\Microsoft\\Edge\\Application\\msedge.exe", program_files),
        ],
        "code.exe" | "code" => vec![
            format!("{}\\Programs\\Microsoft VS Code\\Code.exe", local_app_data),
            format!("{}\\Microsoft VS Code\\Code.exe", program_files),
        ],
        "spotify.exe" | "spotify" => vec![
            format!("{}\\Spotify\\Spotify.exe", std::env::var("APPDATA").unwrap_or_default()),
        ],
        "vlc.exe" | "vlc" => vec![
            format!("{}\\VideoLAN\\VLC\\vlc.exe", program_files),
            format!("{}\\VideoLAN\\VLC\\vlc.exe", program_files_x86),
        ],
        _ => vec![],
    };

    for candidate in candidate_paths {
        if std::path::Path::new(&candidate).exists() {
            Command::new(&candidate)
                .args(args)
                .spawn()
                .map_err(|e| format!("Failed to launch '{}': {}", candidate, e))?;
            return Ok(format!("Launched '{}'.", executable));
        }
    }

    Err(format!(
        "Could not locate '{}' on this system. You can configure its path in Settings.",
        executable
    ))
}

pub fn wait_for_window_by_title(query: &str, timeout_ms: u64) -> bool {
    let deadline = std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms.min(15000));
    while std::time::Instant::now() < deadline {
        if switch_window_by_title(query).is_ok() {
            return true;
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
    false
}

pub fn get_wifi_status() -> (bool, Option<String>) {
    match hidden_command("netsh")
        .args(["wlan", "show", "interfaces"])
        .output()
    {
        Ok(output) => {
            if !output.status.success() {
                let err = String::from_utf8_lossy(&output.stderr);
                eprintln!("AVESYA netsh wlan error: {}", err.trim());
            }
            let text = String::from_utf8_lossy(&output.stdout);
            let mut connected = false;
            let mut ssid = None;
            for line in text.lines() {
                let trimmed = line.trim();
                if trimmed.starts_with("State") && trimmed.to_lowercase().contains("connected") && !trimmed.to_lowercase().contains("disconnected") {
                    connected = true;
                }
                if trimmed.starts_with("SSID") && !trimmed.starts_with("BSSID") {
                    if let Some((_, val)) = trimmed.split_once(':') {
                        let s = val.trim().to_string();
                        if !s.is_empty() {
                            ssid = Some(s);
                        }
                    }
                }
            }
            return (connected, ssid);
        }
        Err(e) => eprintln!("AVESYA failed to run netsh: {}", e),
    }
    (false, None)
}

pub fn get_bluetooth_status() -> Option<bool> {
    match hidden_command("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            "(Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'OK' }).Count -gt 0",
        ])
        .output()
    {
        Ok(output) => {
            if !output.status.success() {
                let err = String::from_utf8_lossy(&output.stderr);
                if !err.trim().is_empty() {
                    eprintln!("AVESYA Bluetooth query error: {}", err.trim());
                }
            }
            let text = String::from_utf8_lossy(&output.stdout).trim().to_lowercase();
            if text == "true" {
                return Some(true);
            } else if text == "false" {
                return Some(false);
            }
        }
        Err(e) => eprintln!("AVESYA failed to query Bluetooth: {}", e),
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hidden_command_sets_no_window_constant() {
        assert_eq!(CREATE_NO_WINDOW, 0x08000000);
        let _ = hidden_command("cmd");
    }
}
