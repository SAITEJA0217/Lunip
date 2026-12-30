use rusqlite::{params, Connection};
use std::path::Path;
use std::sync::Mutex;

pub struct DbState {
    pub conn: Mutex<Connection>,
}

impl DbState {
    pub fn new(conn: Connection) -> Self {
        Self {
            conn: Mutex::new(conn),
        }
    }
}

pub fn init_database(db_path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open SQLite DB: {}", e))?;

    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS command_history (
            id TEXT PRIMARY KEY,
            raw_command TEXT NOT NULL,
            normalized_command TEXT NOT NULL,
            detected_language TEXT NOT NULL,
            intent TEXT NOT NULL,
            entities_json TEXT NOT NULL,
            source TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS applications (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            aliases TEXT NOT NULL,
            executable TEXT NOT NULL,
            path TEXT,
            category TEXT NOT NULL,
            is_allowed INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS workflows (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            is_starter INTEGER NOT NULL DEFAULT 0,
            last_run_at TEXT,
            last_run_status TEXT DEFAULT 'idle',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS workflow_steps (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            order_index INTEGER NOT NULL,
            title TEXT NOT NULL,
            intent TEXT NOT NULL,
            entities_json TEXT NOT NULL,
            timeout_ms INTEGER NOT NULL DEFAULT 15000,
            continue_on_error INTEGER NOT NULL DEFAULT 0,
            requires_confirmation INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS permissions (
            id TEXT PRIMARY KEY,
            intent TEXT UNIQUE NOT NULL,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            risk_level TEXT NOT NULL,
            policy TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS activity_logs (
            id TEXT PRIMARY KEY,
            raw_command TEXT NOT NULL,
            detected_language TEXT NOT NULL,
            intent TEXT NOT NULL,
            category TEXT NOT NULL,
            status TEXT NOT NULL,
            message TEXT NOT NULL,
            error_details TEXT,
            duration_ms INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS discovered_apps (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            display_name TEXT NOT NULL,
            executable_path TEXT NOT NULL,
            launch_method TEXT NOT NULL,
            arguments TEXT,
            publisher TEXT,
            source TEXT NOT NULL,
            aliases_json TEXT NOT NULL,
            is_installed INTEGER NOT NULL DEFAULT 1,
            is_allowed INTEGER NOT NULL DEFAULT 1,
            last_discovered_at TEXT NOT NULL
        );
        ",
    )
    .map_err(|e| format!("Schema migration failed: {}", e))?;

    seed_defaults(&conn)?;
    Ok(conn)
}

fn seed_defaults(conn: &Connection) -> Result<(), String> {
    let now = chrono::Utc::now().to_rfc3339();

    // Seed default settings if empty
    let settings_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if settings_count == 0 {
        let default_settings = serde_json::json!({
            "language": "auto",
            "voiceEnabled": true,
            "continuousVoiceMode": false,
            "ttsEnabled": true,
            "ttsRate": 1,
            "ttsVoice": "default",
            "microphoneDevice": "default",
            "pushToTalkKey": "Ctrl+Space",
            "wakeWordEnabled": false,
            "whisperModel": "ggml-base",
            "launchOnStartup": false,
            "theme": "dark",
            "notificationsEnabled": true,
            "telemetryEnabled": false,
            "defaultSearchEngine": "duckduckgo"
        });
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
            params!["app_settings", default_settings.to_string(), now],
        )
        .map_err(|e| e.to_string())?;
    }

    // Seed allowlisted applications if empty
    let app_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM applications", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if app_count == 0 {
        let apps = vec![
            ("chrome", "Google Chrome", r#"["chrome","google chrome","browser"]"#, "chrome.exe", "browser"),
            ("edge", "Microsoft Edge", r#"["edge","msedge","microsoft edge"]"#, "msedge.exe", "browser"),
            ("vscode", "Visual Studio Code", r#"["vscode","vs code","code","visual studio code"]"#, "code.exe", "development"),
            ("notepad", "Notepad", r#"["notepad","notes","text editor"]"#, "notepad.exe", "productivity"),
            ("calculator", "Calculator", r#"["calculator","calc"]"#, "calc.exe", "utilities"),
            ("explorer", "File Explorer", r#"["explorer","file explorer","files"]"#, "explorer.exe", "system"),
            ("terminal", "Windows Terminal", r#"["terminal","windows terminal","wt"]"#, "wt.exe", "development"),
            ("spotify", "Spotify", r#"["spotify","music"]"#, "spotify.exe", "media"),
            ("vlc", "VLC Media Player", r#"["vlc","media player"]"#, "vlc.exe", "media"),
        ];
        for (id, name, aliases, exe, cat) in apps {
            conn.execute(
                "INSERT INTO applications (id, name, aliases, executable, path, category, is_allowed) VALUES (?1, ?2, ?3, ?4, NULL, ?5, 1)",
                params![id, name, aliases, exe, cat],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    // Seed default permission rules if empty
    let perm_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM permissions", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if perm_count == 0 {
        let perms = vec![
            ("OPEN_APPLICATION", "applications", "Launch allowlisted desktop applications", "safe", "allow"),
            ("CLOSE_APPLICATION", "applications", "Close the active foreground window", "moderate", "allow"),
            ("SWITCH_WINDOW", "applications", "Bring an open window to the foreground", "safe", "allow"),
            ("OPEN_FOLDER", "files", "Open user folders in File Explorer", "safe", "allow"),
            ("CREATE_FOLDER", "files", "Create new folders in user directories", "safe", "allow"),
            ("SEARCH_FILES", "files", "Search files inside user directories", "safe", "allow"),
            ("RENAME_FILE", "files", "Rename existing files", "moderate", "confirm"),
            ("MOVE_FILE", "files", "Move files between folders", "moderate", "confirm"),
            ("COPY_FILE", "files", "Copy files between folders", "safe", "allow"),
            ("DELETE_FILE", "files", "Permanently delete a file or folder", "sensitive", "confirm"),
            ("OPEN_WEBSITE", "browser", "Open validated HTTP/HTTPS websites", "safe", "allow"),
            ("WEB_SEARCH", "browser", "Search the web using default search engine", "safe", "allow"),
            ("BROWSER_WORKFLOW", "browser", "Run Playwright browser automation workflow", "moderate", "allow"),
            ("VOLUME_UP", "system", "Increase system master volume", "safe", "allow"),
            ("VOLUME_DOWN", "system", "Decrease system master volume", "safe", "allow"),
            ("MUTE", "system", "Mute system audio output", "safe", "allow"),
            ("TAKE_SCREENSHOT", "system", "Capture desktop screenshot to Pictures", "safe", "allow"),
            ("LOCK_COMPUTER", "system", "Lock the Windows workstation", "moderate", "allow"),
            ("RUN_WORKFLOW", "workflows", "Execute a saved multi-step workflow", "moderate", "allow"),
        ];
        for (intent, cat, desc, risk, policy) in perms {
            conn.execute(
                "INSERT INTO permissions (id, intent, category, description, risk_level, policy, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![uuid::Uuid::new_v4().to_string(), intent, cat, desc, risk, policy, now],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    // Seed starter workflows if empty
    let wf_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM workflows", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if wf_count == 0 {
        let starters = vec![
            (
                "wf-start-work",
                "Start My Work",
                "Opens VS Code, Chrome, Documents folder, and project workspace.",
                "productivity",
                vec![
                    ("Open VS Code", "OPEN_APPLICATION", r#"{"application":"vscode"}"#, false),
                    ("Open Chrome", "OPEN_APPLICATION", r#"{"application":"chrome"}"#, false),
                    ("Open Documents", "OPEN_FOLDER", r#"{"folder":"Documents"}"#, false),
                ],
            ),
            (
                "wf-study-mode",
                "Study Mode",
                "Opens Documents, launches Calculator, and lowers volume to 30%.",
                "productivity",
                vec![
                    ("Set Volume to 30%", "VOLUME_SET", r#"{"level":"30"}"#, false),
                    ("Open Documents", "OPEN_FOLDER", r#"{"folder":"Documents"}"#, false),
                    ("Open Calculator", "OPEN_APPLICATION", r#"{"application":"calculator"}"#, false),
                ],
            ),
            (
                "wf-coding-mode",
                "Coding Mode",
                "Launches Windows Terminal and VS Code for development.",
                "development",
                vec![
                    ("Open Windows Terminal", "OPEN_APPLICATION", r#"{"application":"terminal"}"#, false),
                    ("Open VS Code", "OPEN_APPLICATION", r#"{"application":"vscode"}"#, false),
                ],
            ),
            (
                "wf-meeting-mode",
                "Meeting Mode",
                "Sets volume to 70% and opens browser for video calls.",
                "communication",
                vec![
                    ("Unmute Audio", "UNMUTE", r#"{}"#, false),
                    ("Set Volume to 70%", "VOLUME_SET", r#"{"level":"70"}"#, false),
                    ("Open Edge", "OPEN_APPLICATION", r#"{"application":"edge"}"#, false),
                ],
            ),
            (
                "wf-presentation-mode",
                "Presentation Mode",
                "Mutes notifications sound and captures a clean desktop check.",
                "productivity",
                vec![
                    ("Mute System Audio", "MUTE", r#"{}"#, false),
                    ("Take Screenshot", "TAKE_SCREENSHOT", r#"{}"#, false),
                ],
            ),
            (
                "wf-shutdown-routine",
                "Shutdown Routine",
                "Saves a screenshot of workspace and locks the computer.",
                "system",
                vec![
                    ("Take Screenshot", "TAKE_SCREENSHOT", r#"{}"#, false),
                    ("Lock Computer", "LOCK_COMPUTER", r#"{}"#, true),
                ],
            ),
        ];

        for (id, name, desc, cat, steps) in starters {
            conn.execute(
                "INSERT INTO workflows (id, name, description, category, enabled, is_starter, last_run_status, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, 1, 'idle', ?5, ?5)",
                params![id, name, desc, cat, now],
            )
            .map_err(|e| e.to_string())?;

            for (idx, (title, intent, entities_json, req_confirm)) in steps.into_iter().enumerate() {
                conn.execute(
                    "INSERT INTO workflow_steps (id, workflow_id, order_index, title, intent, entities_json, timeout_ms, continue_on_error, requires_confirmation) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 15000, 0, ?7)",
                    params![
                        uuid::Uuid::new_v4().to_string(),
                        id,
                        idx as i64,
                        title,
                        intent,
                        entities_json,
                        if req_confirm { 1 } else { 0 }
                    ],
                )
                .map_err(|e| e.to_string())?;
            }
        }
    }

    Ok(())
}
