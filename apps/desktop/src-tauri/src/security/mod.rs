use rusqlite::Connection;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AllowedApp {
    pub id: String,
    pub name: String,
    pub aliases: Vec<String>,
    pub executable: String,
    pub path: Option<String>,
    pub category: String,
    pub is_allowed: bool,
}

/// Validates that a user-supplied file or folder path is safe to access.
/// Rejects null bytes, UNC network paths, and critical Windows system directories.
pub fn validate_safe_path(raw: &str) -> Result<PathBuf, String> {
    if raw.contains('\0') {
        return Err("Invalid path: contains null byte.".to_string());
    }
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Invalid path: empty path.".to_string());
    }
    if trimmed.starts_with("\\\\") || trimmed.starts_with("//") {
        return Err("Network UNC paths are blocked for security.".to_string());
    }

    let expanded = expand_known_folder(trimmed);
    let path = Path::new(&expanded);

    // Reject parent traversal components
    for comp in path.components() {
        if matches!(comp, Component::ParentDir) {
            return Err("Path traversal ('..') is not permitted.".to_string());
        }
    }

    let normalized = expanded.to_lowercase().replace('/', "\\");
    let blocked_prefixes = [
        "c:\\windows",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\programdata",
        "c:\\$recycle.bin",
    ];
    for prefix in blocked_prefixes {
        if normalized.starts_with(prefix) {
            return Err(format!(
                "Access to protected system directory '{}' is restricted.",
                prefix
            ));
        }
    }

    Ok(path.to_path_buf())
}

/// Expands friendly folder names (Downloads, Documents, Desktop, Pictures, Music, Videos)
pub fn expand_known_folder(name: &str) -> String {
    let lower = name.trim().to_lowercase();
    match lower.as_str() {
        "downloads" | "download" => dirs::download_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "documents" | "docs" | "my documents" => dirs::document_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "desktop" => dirs::desktop_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "pictures" | "photos" => dirs::picture_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "music" => dirs::audio_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "videos" => dirs::video_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        "home" | "user" | "profile" => dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("C:\\Users"))
            .to_string_lossy()
            .to_string(),
        _ => {
            // If it's a relative name without drive letter, anchor inside Desktop or Documents?
            // Keep as-is if absolute, otherwise anchor in Documents
            let p = Path::new(name.trim());
            if p.is_absolute() {
                name.trim().to_string()
            } else {
                dirs::document_dir()
                    .unwrap_or_else(|| PathBuf::from("."))
                    .join(name.trim())
                    .to_string_lossy()
                    .to_string()
            }
        }
    }
}

/// Validates that a URL uses only http:// or https://
pub fn validate_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("URL cannot be empty.".to_string());
    }
    let lower = trimmed.to_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("file:")
        || lower.starts_with("vbscript:")
    {
        return Err("Unsupported or unsafe URL scheme.".to_string());
    }
    if lower.starts_with("http://") || lower.starts_with("https://") {
        Ok(trimmed.to_string())
    } else if trimmed.contains('.') && !trimmed.contains(' ') {
        Ok(format!("https://{}", trimmed))
    } else {
        Err(format!("Invalid URL '{}'.", trimmed))
    }
}

/// Looks up an application in the SQLite allowlist by name or alias.
pub fn find_allowed_app(conn: &Connection, query: &str) -> Result<AllowedApp, String> {
    let q = query.trim().to_lowercase();
    let mut stmt = conn
        .prepare("SELECT id, name, aliases, executable, path, category, is_allowed FROM applications")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let aliases_json: String = row.get(2)?;
            let aliases: Vec<String> = serde_json::from_str(&aliases_json).unwrap_or_default();
            Ok(AllowedApp {
                id: row.get(0)?,
                name: row.get(1)?,
                aliases,
                executable: row.get(3)?,
                path: row.get(4)?,
                category: row.get(5)?,
                is_allowed: row.get::<_, i64>(6)? != 0,
            })
        })
        .map_err(|e| e.to_string())?;

    for app_res in rows {
        let app = app_res.map_err(|e| e.to_string())?;
        let name_match = app.name.to_lowercase() == q;
        let alias_match = app.aliases.iter().any(|a| a.to_lowercase() == q);
        if name_match || alias_match {
            if !app.is_allowed {
                return Err(format!(
                    "Application '{}' is blocked by the application allowlist.",
                    app.name
                ));
            }
            return Ok(app);
        }
    }

    Err(format!(
        "Application '{}' is not in the LUNIP allowed applications registry.",
        query
    ))
}

/// Checks the permission policy for a given intent.
/// Returns "allow", "confirm", or "restrict".
pub fn check_intent_permission(conn: &Connection, intent: &str) -> Result<String, String> {
    let res: Result<String, _> = conn.query_row(
        "SELECT policy FROM permissions WHERE intent = ?1",
        [intent],
        |row| row.get(0),
    );
    match res {
        Ok(policy) => Ok(policy),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok("allow".to_string()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unsafe_paths() {
        assert!(validate_safe_path("..\\..\\Windows\\System32").is_err());
        assert!(validate_safe_path("\\\\server\\share\\file").is_err());
        assert!(validate_safe_path("C:\\Windows\\System32\\cmd.exe").is_err());
        assert!(validate_safe_path("C:\\Program Files\\Test").is_err());
        assert!(validate_safe_path("").is_err());
    }

    #[test]
    fn accepts_known_user_folders() {
        assert!(validate_safe_path("Downloads").is_ok());
        assert!(validate_safe_path("Documents").is_ok());
    }

    #[test]
    fn validates_urls_strictly() {
        assert!(validate_url("javascript:alert(1)").is_err());
        assert!(validate_url("file:///C:/Windows").is_err());
        assert_eq!(validate_url("github.com").unwrap(), "https://github.com");
        assert_eq!(
            validate_url("https://duckduckgo.com").unwrap(),
            "https://duckduckgo.com"
        );
    }
}
