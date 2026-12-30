use crate::security::{check_intent_permission, find_allowed_app, validate_url};
use crate::services::database::DbState;
use crate::services::filesystem;
use crate::windows as win_api;
use rusqlite::params;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;
use sysinfo::System;
use tauri::State;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PendingAction {
    pub intent: String,
    pub category: String,
    pub entities: HashMap<String, String>,
    pub raw_command: String,
    pub detected_language: String,
    pub source: String,
}

pub struct PendingConfirmationState {
    pub items: Mutex<HashMap<String, PendingAction>>,
}

impl Default for PendingConfirmationState {
    fn default() -> Self {
        Self {
            items: Mutex::new(HashMap::new()),
        }
    }
}

#[derive(Debug, serde::Deserialize)]
pub struct ExecuteCommandRequest {
    pub raw_text: String,
    pub normalized_text: String,
    pub detected_language: String,
    pub intent: String,
    pub category: String,
    pub entities: HashMap<String, String>,
    pub source: String,
    pub confirmed: Option<bool>,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteCommandResponse {
    pub id: String,
    pub success: bool,
    pub intent: String,
    pub message: String,
    pub spoken_response: Option<String>,
    pub data: Option<serde_json::Value>,
    pub error: Option<String>,
    pub requires_confirmation: bool,
    pub confirmation_token: Option<String>,
    pub duration_ms: u128,
    pub timestamp: String,
}

#[tauri::command]
pub fn get_system_metrics() -> serde_json::Value {
    let mut sys = System::new_all();
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let cpu_usage = sys.global_cpu_usage();
    let total_mem_mb = sys.total_memory() / (1024 * 1024);
    let used_mem_mb = sys.used_memory() / (1024 * 1024);
    let mem_pct = if total_mem_mb > 0 {
        ((used_mem_mb as f64 / total_mem_mb as f64) * 100.0).round()
    } else {
        0.0
    };

    let (battery_pct, is_charging) = win_api::get_battery_info();
    let (volume_pct, is_muted) = win_api::get_volume_and_mute();
    let (wifi_connected, wifi_ssid) = win_api::get_wifi_status();
    let bluetooth_enabled = win_api::get_bluetooth_status();

    serde_json::json!({
        "cpuUsagePercent": cpu_usage.round(),
        "memoryUsedMb": used_mem_mb,
        "memoryTotalMb": total_mem_mb,
        "memoryUsagePercent": mem_pct,
        "batteryPercent": battery_pct,
        "isCharging": is_charging,
        "volumePercent": volume_pct,
        "isMuted": is_muted,
        "wifiConnected": wifi_connected,
        "wifiSsid": wifi_ssid,
        "bluetoothEnabled": bluetooth_enabled,
        "osVersion": System::long_os_version().unwrap_or_else(|| "Windows".to_string()),
        "hostname": System::host_name().unwrap_or_else(|| "Desktop".to_string()),
    })
}

pub fn execute_intent_internal(
    db: &DbState,
    intent: &str,
    entities: &HashMap<String, String>,
    allow_overwrite: bool,
) -> Result<(String, Option<serde_json::Value>), String> {
    match intent {
        "OPEN_APPLICATION" => {
            let app_query = entities
                .get("application")
                .ok_or_else(|| "Missing application name.".to_string())?;
            let conn = db.conn.lock().map_err(|e| e.to_string())?;

            // Ensure discovered_apps is populated on first use
            let count: i64 = conn
                .query_row("SELECT COUNT(*) FROM discovered_apps", [], |r| r.get(0))
                .unwrap_or(0);
            if count == 0 {
                let _ = crate::services::discovery::refresh_discovered_apps(&conn);
            }

            let mut resolved = crate::services::discovery::resolve_discovered_app(&conn, app_query);
            if let Err(ref err) = resolved {
                if !err.contains("Multiple installed applications match") {
                    // Refresh once on cache miss if last refresh was > 60s ago
                    let stale = conn
                        .query_row(
                            "SELECT value FROM settings WHERE key = 'apps_last_refreshed_at'",
                            [],
                            |r| r.get::<_, String>(0),
                        )
                        .ok()
                        .and_then(|ts| chrono::DateTime::parse_from_rfc3339(&ts).ok())
                        .map(|dt| chrono::Utc::now().signed_duration_since(dt).num_seconds() > 60)
                        .unwrap_or(true);
                    if stale && crate::services::discovery::refresh_discovered_apps(&conn).is_ok() {
                        resolved = crate::services::discovery::resolve_discovered_app(&conn, app_query);
                    }
                }
            }

            match resolved {
                Ok(app) => {
                    if app.launch_method == "uwp" {
                        let target = format!("shell:AppsFolder\\{}", app.executable_path);
                        std::process::Command::new("explorer.exe")
                            .arg(&target)
                            .spawn()
                            .map_err(|e| format!("Failed to launch '{}': {}", app.display_name, e))?;
                        return Ok((format!("Launched '{}'.", app.display_name), None));
                    }
                    let msg = win_api::launch_allowlisted_app(
                        &app.executable_path,
                        Some(&app.executable_path),
                    )?;
                    return Ok((msg, None));
                }
                Err(err) if err.contains("Multiple installed applications match") => {
                    return Err(err);
                }
                Err(_) => {}
            }

            // Fallback to static allowlist
            let app = find_allowed_app(&conn, app_query)?;
            let msg = win_api::launch_allowlisted_app(&app.executable, app.path.as_deref())?;
            Ok((msg, None))
        }
        "REFRESH_APPS" => {
            let conn = db.conn.lock().map_err(|e| e.to_string())?;
            let summary = crate::services::discovery::refresh_discovered_apps(&conn)?;
            Ok((
                format!(
                    "Refreshed installed applications catalogue ({} apps discovered).",
                    summary.total_count
                ),
                Some(serde_json::json!({ "totalCount": summary.total_count })),
            ))
        }
        "LIST_APPS" => {
            let conn = db.conn.lock().map_err(|e| e.to_string())?;
            let summary = crate::services::discovery::get_discovery_summary(&conn)?;
            let names: Vec<String> = summary
                .apps
                .iter()
                .take(15)
                .map(|a| a.display_name.clone())
                .collect();
            Ok((
                format!(
                    "{} installed applications discovered (e.g. {}).",
                    summary.total_count,
                    names.join(", ")
                ),
                Some(serde_json::json!({ "totalCount": summary.total_count })),
            ))
        }
        "FIND_APP" => {
            let query = entities
                .get("application")
                .ok_or_else(|| "Missing application name.".to_string())?;
            let conn = db.conn.lock().map_err(|e| e.to_string())?;
            let app = crate::services::discovery::resolve_discovered_app(&conn, query)?;
            Ok((
                format!(
                    "Found '{}' ({} via {}).",
                    app.display_name, app.executable_path, app.source
                ),
                Some(serde_json::to_value(app).unwrap_or_default()),
            ))
        }
        "CLOSE_APPLICATION" => {
            let msg = win_api::close_active_window()?;
            Ok((msg, None))
        }
        "SWITCH_WINDOW" => {
            let target = entities
                .get("application")
                .or_else(|| entities.get("window"))
                .ok_or_else(|| "Missing window or application name.".to_string())?;
            let msg = win_api::switch_window_by_title(target)?;
            Ok((msg, None))
        }
        "OPEN_FOLDER" => {
            let folder = entities
                .get("folder")
                .ok_or_else(|| "Missing folder name.".to_string())?;
            let msg = filesystem::open_folder(folder)?;
            Ok((msg, None))
        }
        "CREATE_FOLDER" => {
            let folder = entities
                .get("folder")
                .ok_or_else(|| "Missing folder name to create.".to_string())?;
            let msg = filesystem::create_folder(folder)?;
            Ok((msg, None))
        }
        "SEARCH_FILES" => {
            let query = entities
                .get("query")
                .ok_or_else(|| "Missing file search query.".to_string())?;
            let items = filesystem::search_files(query, 25)?;
            let msg = format!("Found {} matching item(s) for '{}'.", items.len(), query);
            Ok((msg, Some(serde_json::to_value(items).unwrap_or_default())))
        }
        "SEARCH_BY_EXTENSION" => {
            let ext = entities
                .get("extension")
                .ok_or_else(|| "Missing file extension.".to_string())?;
            let items = filesystem::search_by_extension(ext, 25)?;
            let msg = format!("Found {} .{} file(s).", items.len(), ext);
            Ok((msg, Some(serde_json::to_value(items).unwrap_or_default())))
        }
        "FIND_RECENT_FILES" => {
            let items = filesystem::find_recent_files(15)?;
            let msg = format!("Found {} recent file(s).", items.len());
            Ok((msg, Some(serde_json::to_value(items).unwrap_or_default())))
        }
        "OPEN_FILE" => {
            let query = entities
                .get("file")
                .or_else(|| entities.get("query"))
                .ok_or_else(|| "Missing file name.".to_string())?;
            let msg = filesystem::open_file(query)?;
            Ok((msg, None))
        }
        "RENAME_FILE" => {
            let src = entities
                .get("source")
                .ok_or_else(|| "Missing source file path.".to_string())?;
            let name = entities
                .get("target")
                .ok_or_else(|| "Missing new file name.".to_string())?;
            let msg = filesystem::rename_file(src, name, allow_overwrite)?;
            Ok((msg, None))
        }
        "MOVE_FILE" => {
            let src = entities
                .get("source")
                .ok_or_else(|| "Missing source file path.".to_string())?;
            let dest = entities
                .get("destination")
                .ok_or_else(|| "Missing destination path.".to_string())?;
            let msg = filesystem::move_file(src, dest, allow_overwrite)?;
            Ok((msg, None))
        }
        "COPY_FILE" => {
            let src = entities
                .get("source")
                .ok_or_else(|| "Missing source file path.".to_string())?;
            let dest = entities
                .get("destination")
                .ok_or_else(|| "Missing destination path.".to_string())?;
            let msg = filesystem::copy_file(src, dest, allow_overwrite)?;
            Ok((msg, None))
        }
        "DELETE_FILE" => {
            let target = entities
                .get("target")
                .or_else(|| entities.get("file"))
                .ok_or_else(|| "Missing target path to delete.".to_string())?;
            let msg = filesystem::delete_file_confirmed(target)?;
            Ok((msg, None))
        }
        "OPEN_WEBSITE" => {
            let raw_url = entities
                .get("url")
                .ok_or_else(|| "Missing website URL.".to_string())?;
            let safe_url = validate_url(raw_url)?;
            if let Some(browser) = entities.get("browser") {
                let conn = db.conn.lock().map_err(|e| e.to_string())?;
                let app = find_allowed_app(&conn, browser)?;
                win_api::launch_allowlisted_app_with_args(
                    &app.executable,
                    app.path.as_deref(),
                    &[&safe_url],
                )?;
                Ok((format!("Opened '{}' in {}.", safe_url, app.name), None))
            } else {
                win_api::hidden_command("cmd")
                    .args(["/C", "start", "", &safe_url])
                    .spawn()
                    .map_err(|e| format!("Failed to open website: {}", e))?;
                Ok((format!("Opened website '{}'.", safe_url), None))
            }
        }
        "WEB_SEARCH" => {
            let query = entities
                .get("query")
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Search query cannot be empty.".to_string())?;
            let encoded = percent_encode_query(query);
            let url = if entities.get("site").map(|s| s.as_str()) == Some("youtube") {
                format!("https://www.youtube.com/results?search_query={}", encoded)
            } else {
                format!("https://www.google.com/search?q={}", encoded)
            };

            if let Some(browser) = entities.get("browser") {
                let conn = db.conn.lock().map_err(|e| e.to_string())?;
                let app = find_allowed_app(&conn, browser)?;
                win_api::launch_allowlisted_app_with_args(
                    &app.executable,
                    app.path.as_deref(),
                    &[&url],
                )?;
                Ok((
                    format!("Searched for '{}' in {}.", query, app.name),
                    Some(serde_json::json!({ "url": url, "browser": app.name })),
                ))
            } else {
                win_api::hidden_command("cmd")
                    .args(["/C", "start", "", &url])
                    .spawn()
                    .map_err(|e| format!("Failed to open web search: {}", e))?;
                Ok((
                    format!("Searched for '{}'.", query),
                    Some(serde_json::json!({ "url": url })),
                ))
            }
        }
        "WRITE_NOTE" => {
            let text = entities
                .get("text")
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Note text cannot be empty.".to_string())?;
            let docs = dirs::document_dir().unwrap_or_else(|| std::path::PathBuf::from("."));
            let notes_dir = docs.join("LUNIP Notes");
            std::fs::create_dir_all(&notes_dir).map_err(|e| e.to_string())?;
            let note_path = notes_dir.join(format!(
                "note-{}.txt",
                chrono::Local::now().format("%Y%m%d-%H%M%S")
            ));
            std::fs::write(&note_path, text).map_err(|e| e.to_string())?;
            let path_str = note_path.to_string_lossy().to_string();
            let _ = win_api::launch_allowlisted_app_with_args("notepad.exe", None, &[&path_str]);
            Ok((
                format!("Saved note to '{}' and opened Notepad.", note_path.display()),
                Some(serde_json::json!({ "path": path_str })),
            ))
        }
        "BROWSER_WORKFLOW" => {
            let steps_val: serde_json::Value = if let Some(steps_str) = entities.get("steps") {
                serde_json::from_str(steps_str)
                    .map_err(|e| format!("Invalid browser workflow steps JSON: {}", e))?
            } else if let Some(raw_url) = entities.get("url") {
                let safe_url = validate_url(raw_url)?;
                serde_json::json!([{ "action": "goto", "url": safe_url }])
            } else {
                return Err("Missing 'steps' or 'url' for BROWSER_WORKFLOW.".to_string());
            };

            let runner_candidates = [
                std::path::PathBuf::from("packages/integrations/browser/dist/cli.js"),
                std::path::PathBuf::from("../../packages/integrations/browser/dist/cli.js"),
                dirs::data_local_dir()
                    .unwrap_or_default()
                    .join("AVESYA")
                    .join("browser")
                    .join("cli.js"),
            ];
            let runner = runner_candidates
                .into_iter()
                .find(|p| p.exists())
                .ok_or_else(|| {
                    "Playwright runner (cli.mjs) not found. Run 'pnpm --filter @avesya/integration-browser build'.".to_string()
                })?;

            let payload = serde_json::json!({
                "steps": steps_val,
                "headless": true,
                "timeoutMs": 30000
            });

            let output = win_api::hidden_command("node")
                .arg(&runner)
                .arg(payload.to_string())
                .output()
                .map_err(|e| format!("Failed to launch Node Playwright runner: {}", e))?;

            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            if !stderr.is_empty() {
                eprintln!("AVESYA Playwright stderr: {}", stderr);
            }
            let parsed: serde_json::Value = serde_json::from_str(&stdout).unwrap_or_else(|_| {
                serde_json::json!({
                    "success": false,
                    "error": format!("Unexpected Playwright output: {}", stdout)
                })
            });

            if parsed.get("success").and_then(|v| v.as_bool()) == Some(true) {
                let title = parsed
                    .get("title")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Page loaded");
                let count = parsed
                    .get("stepsCompleted")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(1);
                Ok((
                    format!("Playwright workflow completed {} step(s): '{}'.", count, title),
                    Some(parsed),
                ))
            } else {
                let err = parsed
                    .get("error")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Playwright workflow failed.");
                Err(err.to_string())
            }
        }
        "VOLUME_UP" => {
            let next = win_api::adjust_volume_delta(10)?;
            Ok((format!("Volume increased to {}%.", next), None))
        }
        "VOLUME_DOWN" => {
            let next = win_api::adjust_volume_delta(-10)?;
            Ok((format!("Volume decreased to {}%.", next), None))
        }
        "VOLUME_SET" => {
            let lvl: u8 = entities
                .get("level")
                .and_then(|s| s.parse().ok())
                .ok_or_else(|| "Missing or invalid volume level (0-100).".to_string())?;
            let next = win_api::set_volume_percent(lvl)?;
            Ok((format!("Volume set to {}%.", next), None))
        }
        "MUTE" => {
            win_api::set_mute(true)?;
            Ok(("System audio muted.".to_string(), None))
        }
        "UNMUTE" => {
            win_api::set_mute(false)?;
            Ok(("System audio unmuted.".to_string(), None))
        }
        "TAKE_SCREENSHOT" => {
            let path = win_api::take_screenshot()?;
            Ok((
                format!("Screenshot saved to '{}'.", path.display()),
                Some(serde_json::json!({ "path": path.to_string_lossy() })),
            ))
        }
        "LOCK_COMPUTER" => {
            let msg = win_api::lock_workstation()?;
            Ok((msg, None))
        }
        "BATTERY_STATUS" => {
            let (pct, charging) = win_api::get_battery_info();
            let msg = match (pct, charging) {
                (Some(p), Some(true)) => format!("Battery is at {}% and charging.", p),
                (Some(p), Some(false)) => format!("Battery is at {}% (on battery power).", p),
                _ => "No system battery detected (desktop AC power).".to_string(),
            };
            Ok((msg, Some(serde_json::json!({ "batteryPercent": pct, "isCharging": charging }))))
        }
        "SYSTEM_INFO" => {
            let metrics = get_system_metrics();
            let msg = format!(
                "CPU {}%, Memory {}% ({} / {} MB).",
                metrics["cpuUsagePercent"],
                metrics["memoryUsagePercent"],
                metrics["memoryUsedMb"],
                metrics["memoryTotalMb"]
            );
            Ok((msg, Some(metrics)))
        }
        "WINDOW_MINIMIZE" => {
            let msg = win_api::minimize_active_window()?;
            Ok((msg, None))
        }
        "WINDOW_MAXIMIZE" => {
            let msg = win_api::maximize_active_window()?;
            Ok((msg, None))
        }
        "WIFI_STATUS" => {
            let (connected, ssid) = win_api::get_wifi_status();
            let msg = if connected {
                format!(
                    "Wi-Fi is connected{}.",
                    ssid.as_deref()
                        .map(|s| format!(" to '{}'", s))
                        .unwrap_or_default()
                )
            } else {
                "Wi-Fi is currently disconnected.".to_string()
            };
            Ok((msg, Some(serde_json::json!({ "connected": connected, "ssid": ssid }))))
        }
        "BLUETOOTH_STATUS" => {
            let bt = win_api::get_bluetooth_status();
            let msg = match bt {
                Some(true) => "Bluetooth adapter is active.".to_string(),
                Some(false) => "Bluetooth adapter is disabled or unavailable.".to_string(),
                None => "Unable to determine Bluetooth status.".to_string(),
            };
            Ok((msg, Some(serde_json::json!({ "enabled": bt }))))
        }
        "HELP" => Ok((
            "LUNIP supports English, Telugu, and Tenglish commands for apps, files, browser, system controls, and workflows. Open the Commands tab to browse all commands.".to_string(),
            None,
        )),
        _ => Err(format!(
            "Command intent '{}' is not recognized or not yet supported.",
            intent
        )),
    }
}

fn percent_encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char);
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[tauri::command]
pub fn wait_for_window(query: String, timeout_ms: Option<u64>) -> bool {
    win_api::wait_for_window_by_title(&query, timeout_ms.unwrap_or(5000))
}

#[tauri::command]
pub fn research_web_cmd(query: String) -> crate::services::research::WebResearchResult {
    crate::services::research::research_web(&query)
}

#[tauri::command]
pub fn get_weather_cmd(city: String) -> crate::services::research::WeatherResult {
    crate::services::research::get_weather_for_city(&city)
}

fn log_activity(
    db: &DbState,
    req: &ExecuteCommandRequest,
    status: &str,
    message: &str,
    error_details: Option<&str>,
    duration_ms: u128,
) {
    if let Ok(conn) = db.conn.lock() {
        let now = chrono::Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let entities_json = serde_json::to_string(&req.entities).unwrap_or_else(|_| "{}".into());
        let _ = conn.execute(
            "INSERT INTO command_history (id, raw_command, normalized_command, detected_language, intent, entities_json, source, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![id, req.raw_text, req.normalized_text, req.detected_language, req.intent, entities_json, req.source, now],
        );
        let _ = conn.execute(
            "INSERT INTO activity_logs (id, raw_command, detected_language, intent, category, status, message, error_details, duration_ms, source, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                uuid::Uuid::new_v4().to_string(),
                req.raw_text,
                req.detected_language,
                req.intent,
                req.category,
                status,
                message,
                error_details,
                duration_ms as i64,
                req.source,
                now
            ],
        );
    }
}

#[tauri::command]
pub fn execute_command(
    db: State<'_, DbState>,
    pending: State<'_, PendingConfirmationState>,
    request: ExecuteCommandRequest,
) -> ExecuteCommandResponse {
    let start = Instant::now();
    let now = chrono::Utc::now().to_rfc3339();
    let id = uuid::Uuid::new_v4().to_string();

    if request.intent == "UNKNOWN" {
        let msg = format!(
            "Unrecognized command: '{}'. Try 'Open Chrome', 'Take a screenshot', or 'Chrome open cheyyi'.",
            request.raw_text
        );
        let dur = start.elapsed().as_millis();
        log_activity(&db, &request, "failed", &msg, Some("UNKNOWN_INTENT"), dur);
        return ExecuteCommandResponse {
            id,
            success: false,
            intent: request.intent,
            message: msg.clone(),
            spoken_response: Some("Sorry, I did not recognize that command.".to_string()),
            data: None,
            error: Some("UNKNOWN_INTENT".to_string()),
            requires_confirmation: false,
            confirmation_token: None,
            duration_ms: dur,
            timestamp: now,
        };
    }

    // Check permission policy in SQLite
    let policy = {
        let conn = match db.conn.lock() {
            Ok(c) => c,
            Err(e) => {
                return ExecuteCommandResponse {
                    id,
                    success: false,
                    intent: request.intent,
                    message: "Database lock error.".to_string(),
                    spoken_response: None,
                    data: None,
                    error: Some(e.to_string()),
                    requires_confirmation: false,
                    confirmation_token: None,
                    duration_ms: start.elapsed().as_millis(),
                    timestamp: now,
                };
            }
        };
        check_intent_permission(&conn, &request.intent).unwrap_or_else(|_| "allow".to_string())
    };

    if policy == "restrict" {
        let msg = format!(
            "Action '{}' is restricted by your Permissions settings.",
            request.intent
        );
        let dur = start.elapsed().as_millis();
        log_activity(&db, &request, "failed", &msg, Some("RESTRICTED"), dur);
        return ExecuteCommandResponse {
            id,
            success: false,
            intent: request.intent,
            message: msg.clone(),
            spoken_response: Some(msg),
            data: None,
            error: Some("RESTRICTED".to_string()),
            requires_confirmation: false,
            confirmation_token: None,
            duration_ms: dur,
            timestamp: now,
        };
    }

    let confirmed = request.confirmed.unwrap_or(false);
    if (policy == "confirm" || request.intent == "DELETE_FILE") && !confirmed {
        let token = uuid::Uuid::new_v4().to_string();
        if let Ok(mut map) = pending.items.lock() {
            map.insert(
                token.clone(),
                PendingAction {
                    intent: request.intent.clone(),
                    category: request.category.clone(),
                    entities: request.entities.clone(),
                    raw_command: request.raw_text.clone(),
                    detected_language: request.detected_language.clone(),
                    source: request.source.clone(),
                },
            );
        }
        let msg = format!(
            "Confirmation required before executing '{}' on '{}'.",
            request.intent, request.raw_text
        );
        let dur = start.elapsed().as_millis();
        log_activity(&db, &request, "pending_confirmation", &msg, None, dur);
        return ExecuteCommandResponse {
            id,
            success: false,
            intent: request.intent,
            message: msg.clone(),
            spoken_response: Some("Please confirm this action.".to_string()),
            data: None,
            error: None,
            requires_confirmation: true,
            confirmation_token: Some(token),
            duration_ms: dur,
            timestamp: now,
        };
    }

    match execute_intent_internal(&db, &request.intent, &request.entities, confirmed) {
        Ok((msg, data)) => {
            let dur = start.elapsed().as_millis();
            log_activity(&db, &request, "success", &msg, None, dur);
            ExecuteCommandResponse {
                id,
                success: true,
                intent: request.intent,
                message: msg.clone(),
                spoken_response: Some(msg),
                data,
                error: None,
                requires_confirmation: false,
                confirmation_token: None,
                duration_ms: dur,
                timestamp: now,
            }
        }
        Err(err) => {
            let dur = start.elapsed().as_millis();
            log_activity(&db, &request, "failed", &err, Some(&err), dur);
            ExecuteCommandResponse {
                id,
                success: false,
                intent: request.intent,
                message: err.clone(),
                spoken_response: Some(err.clone()),
                data: None,
                error: Some(err),
                requires_confirmation: false,
                confirmation_token: None,
                duration_ms: dur,
                timestamp: now,
            }
        }
    }
}

#[tauri::command]
pub fn confirm_command(
    db: State<'_, DbState>,
    pending: State<'_, PendingConfirmationState>,
    token: String,
    approved: bool,
) -> ExecuteCommandResponse {
    let start = Instant::now();
    let now = chrono::Utc::now().to_rfc3339();
    let id = uuid::Uuid::new_v4().to_string();

    let action = {
        let mut map = pending.items.lock().unwrap();
        map.remove(&token)
    };

    let Some(action) = action else {
        return ExecuteCommandResponse {
            id,
            success: false,
            intent: "UNKNOWN".to_string(),
            message: "Confirmation token expired or invalid.".to_string(),
            spoken_response: None,
            data: None,
            error: Some("INVALID_TOKEN".to_string()),
            requires_confirmation: false,
            confirmation_token: None,
            duration_ms: start.elapsed().as_millis(),
            timestamp: now,
        };
    };

    let req = ExecuteCommandRequest {
        raw_text: action.raw_command,
        normalized_text: String::new(),
        detected_language: action.detected_language,
        intent: action.intent.clone(),
        category: action.category,
        entities: action.entities.clone(),
        source: action.source,
        confirmed: Some(approved),
    };

    if !approved {
        let msg = format!("Action '{}' cancelled by user.", action.intent);
        let dur = start.elapsed().as_millis();
        log_activity(&db, &req, "cancelled", &msg, None, dur);
        return ExecuteCommandResponse {
            id,
            success: false,
            intent: action.intent,
            message: msg,
            spoken_response: Some("Action cancelled.".to_string()),
            data: None,
            error: None,
            requires_confirmation: false,
            confirmation_token: None,
            duration_ms: dur,
            timestamp: now,
        };
    }

    match execute_intent_internal(&db, &action.intent, &action.entities, true) {
        Ok((msg, data)) => {
            let dur = start.elapsed().as_millis();
            log_activity(&db, &req, "success", &msg, None, dur);
            ExecuteCommandResponse {
                id,
                success: true,
                intent: action.intent,
                message: msg.clone(),
                spoken_response: Some(msg),
                data,
                error: None,
                requires_confirmation: false,
                confirmation_token: None,
                duration_ms: dur,
                timestamp: now,
            }
        }
        Err(err) => {
            let dur = start.elapsed().as_millis();
            log_activity(&db, &req, "failed", &err, Some(&err), dur);
            ExecuteCommandResponse {
                id,
                success: false,
                intent: action.intent,
                message: err.clone(),
                spoken_response: Some(err.clone()),
                data: None,
                error: Some(err),
                requires_confirmation: false,
                confirmation_token: None,
                duration_ms: dur,
                timestamp: now,
            }
        }
    }
}
