pub mod commands;
pub mod security;
pub mod services;
pub mod windows;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
    Emitter, Manager, WindowEvent,
};

static EXPLICIT_EXIT: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn set_floating_mode(
    window: tauri::Window,
    floating: bool,
    always_on_top: bool,
) -> Result<(), String> {
    if floating {
        window
            .set_size(tauri::LogicalSize::new(440.0, 560.0))
            .map_err(|e| e.to_string())?;
        window
            .set_always_on_top(always_on_top)
            .map_err(|e| e.to_string())?;
    } else {
        window
            .set_always_on_top(false)
            .map_err(|e| e.to_string())?;
        window
            .set_size(tauri::LogicalSize::new(1180.0, 780.0))
            .map_err(|e| e.to_string())?;
        window.center().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "LUNIP",
        "fullName": "LUNIP — Intelligent Desktop Agent",
        "version": env!("CARGO_PKG_VERSION"),
        "tagline": "Intelligence, Within Reach.",
        "publisher": "InternLink",
        "offline": true
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    let _single_instance = match services::wakeword::acquire_single_instance_or_focus() {
        Some(g) => g,
        None => return,
    };

    let background_launch = std::env::args().any(|a| a == "--background");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(move |app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("data"));
            std::fs::create_dir_all(&app_data_dir)?;
            let db_path = app_data_dir.join("avesya.db");
            let conn = services::database::init_database(&db_path)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

            // Load persisted settings for wake-word & background startup
            let saved_settings: serde_json::Value = conn
                .query_row(
                    "SELECT value FROM settings WHERE key = 'app_settings'",
                    [],
                    |r| r.get::<_, String>(0),
                )
                .ok()
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default();

            let ww_state = services::wakeword::WakeWordState::default();
            *ww_state.app_data_dir.lock().unwrap() = app_data_dir.clone();
            ww_state
                .started_in_background
                .store(background_launch, Ordering::SeqCst);

            let ww_enabled = saved_settings
                .get("wakeWordEnabled")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let run_bg = saved_settings
                .get("runInBackground")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let sens = saved_settings
                .get("wakeWordSensitivity")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.55) as f32;
            let timeout_sec = saved_settings
                .get("voiceSessionTimeoutSec")
                .and_then(|v| v.as_u64())
                .unwrap_or(12);
            let mic_dev = saved_settings
                .get("microphoneDevice")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let model_id = saved_settings
                .get("whisperModel")
                .and_then(|v| v.as_str())
                .unwrap_or("ggml-base")
                .to_string();
            let lang = saved_settings
                .get("language")
                .and_then(|v| v.as_str())
                .unwrap_or("auto")
                .to_string();

            let start_floating = saved_settings
                .get("startInFloatingMode")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);

            ww_state.enabled.store(ww_enabled, Ordering::SeqCst);
            ww_state.run_in_background.store(run_bg, Ordering::SeqCst);
            ww_state
                .start_in_floating_mode
                .store(start_floating, Ordering::SeqCst);
            *ww_state.sensitivity.lock().unwrap() = sens;
            *ww_state.session_timeout_sec.lock().unwrap() = timeout_sec;
            *ww_state.preferred_device.lock().unwrap() = mic_dev;
            *ww_state.whisper_model_id.lock().unwrap() = model_id;
            *ww_state.language.lock().unwrap() = lang;

            app.manage(services::database::DbState::new(conn));
            app.manage(commands::system::PendingConfirmationState::default());
            app.manage(services::voice::VoiceRecorderState::default());
            app.manage(services::voice::ContinuousVoiceState::default());
            app.manage(services::voice::TtsState::default());
            app.manage(ww_state);

            // System Tray setup
            let open_item = MenuItemBuilder::with_id("open", "Open LUNIP").build(app)?;
            let float_item = MenuItemBuilder::with_id("float", "Floating LUNI").build(app)?;
            let mute_item = MenuItemBuilder::with_id("mute", "Toggle Microphone Mute").build(app)?;
            let exit_item = MenuItemBuilder::with_id("exit", "Exit LUNIP").build(app)?;
            let tray_menu = MenuBuilder::new(app)
                .items(&[&open_item, &float_item, &mute_item, &exit_item])
                .build()?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("LUNIP — Intelligence, Within Reach.");
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder
                .on_menu_event(|app_handle, event| match event.id().as_ref() {
                    "open" => {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = app_handle.emit("tray-open-main", true);
                        }
                    }
                    "float" => {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                            let _ = app_handle.emit("tray-open-floating", true);
                        }
                    }
                    "mute" => {
                        if let Some(ww) = app_handle.try_state::<services::wakeword::WakeWordState>() {
                            let next = !ww.muted.load(Ordering::SeqCst);
                            ww.muted.store(next, Ordering::SeqCst);
                            if next {
                                services::wakeword::stop_wakeword_listener(Some(app_handle), &ww);
                            } else if ww.enabled.load(Ordering::SeqCst) {
                                let _ = services::wakeword::start_wakeword_listener(
                                    app_handle.clone(),
                                    &ww,
                                );
                            } else {
                                services::wakeword::emit_wakeword_status(app_handle, &ww);
                            }
                        }
                    }
                    "exit" => {
                        EXPLICIT_EXIT.store(true, Ordering::SeqCst);
                        if let Some(cont) = app_handle.try_state::<services::voice::ContinuousVoiceState>() {
                            services::voice::stop_continuous_mode(&cont);
                        }
                        if let Some(ww) = app_handle.try_state::<services::wakeword::WakeWordState>() {
                            services::wakeword::stop_wakeword_listener(Some(app_handle), &ww);
                        }
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::DoubleClick { .. } = event {
                        let app_handle = tray.app_handle();
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.unminimize();
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;

            // Hide main window if launched with --background at Windows login
            if background_launch {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            } else if start_floating {
                let _ = app.emit("tray-open-floating", true);
            }

            // Start power sleep/resume & Ctrl+Shift+M global mute listener
            #[cfg(target_os = "windows")]
            services::wakeword::start_power_and_hotkey_listener(app.handle().clone());

            // Auto-start wake-word standby if enabled in saved settings
            if ww_enabled {
                if let Some(ww) = app.try_state::<services::wakeword::WakeWordState>() {
                    let _ = services::wakeword::start_wakeword_listener(app.handle().clone(), &ww);
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !EXPLICIT_EXIT.load(Ordering::SeqCst) {
                    if let Some(ww) = window.app_handle().try_state::<services::wakeword::WakeWordState>() {
                        if ww.run_in_background.load(Ordering::SeqCst) {
                            api.prevent_close();
                            let _ = window.hide();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            set_floating_mode,
            commands::system::get_system_metrics,
            commands::system::execute_command,
            commands::system::confirm_command,
            commands::system::wait_for_window,
            commands::system::research_web_cmd,
            commands::system::get_weather_cmd,
            commands::database::get_activity_logs,
            commands::database::clear_activity_logs,
            commands::database::get_workflows,
            commands::database::save_workflow,
            commands::database::delete_workflow,
            commands::database::toggle_workflow,
            commands::database::run_workflow_steps,
            commands::database::get_permissions,
            commands::database::update_permission,
            commands::database::get_settings,
            commands::database::save_settings,
            commands::database::get_applications,
            commands::database::get_discovered_apps,
            commands::database::refresh_discovered_apps_cmd,
            commands::voice::list_audio_devices,
            commands::voice::get_voice_status,
            commands::voice::start_recording,
            commands::voice::stop_recording_and_transcribe,
            commands::voice::speak_text,
            commands::voice::stop_speaking,
            commands::voice::download_whisper_model,
            commands::voice::verify_model_integrity,
            commands::voice::check_mic_permission,
            commands::voice::start_continuous_listening,
            commands::voice::stop_continuous_listening,
            commands::voice::get_wakeword_status,
            commands::voice::configure_wakeword,
            commands::voice::set_mic_muted,
            commands::voice::cancel_wakeword_listening,
            commands::voice::test_wakeword_setup,
            commands::voice::run_voice_diagnostics,
            commands::voice::test_microphone_input,
            commands::voice::list_microphone_devices,
        ])
        .build(tauri::generate_context!())
        .expect("error while building LUNIP desktop application")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit | tauri::RunEvent::ExitRequested { .. }) {
                if let Some(cont) = app_handle.try_state::<services::voice::ContinuousVoiceState>() {
                    services::voice::stop_continuous_mode(&cont);
                }
                if let Some(ww) = app_handle.try_state::<services::wakeword::WakeWordState>() {
                    services::wakeword::stop_wakeword_listener(Some(app_handle), &ww);
                }
            }
        });
}
