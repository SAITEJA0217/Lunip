use crate::windows::hidden_command;
use rusqlite::{params, Connection};
use std::collections::{HashMap, HashSet};
use std::path::Path;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredApp {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub executable_path: String,
    pub launch_method: String, // "exe" | "shortcut" | "uwp"
    pub arguments: Option<String>,
    pub publisher: Option<String>,
    pub source: String,
    pub aliases: Vec<String>,
    pub is_installed: bool,
    pub is_allowed: bool,
    pub last_discovered_at: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverySummary {
    pub total_count: usize,
    pub last_refreshed_at: Option<String>,
    pub by_source: HashMap<String, usize>,
    pub apps: Vec<DiscoveredApp>,
}

#[derive(Debug, serde::Deserialize)]
pub struct RawDiscoveredRow {
    display_name: String,
    executable_path: String,
    launch_method: String,
    arguments: Option<String>,
    publisher: Option<String>,
    source: String,
}

pub fn is_ignored_executable(path_or_name: &str) -> bool {
    let lower = path_or_name.to_lowercase();
    lower.contains("unins000")
        || lower.contains("uninstall")
        || lower.ends_with("setup.exe")
        || lower.ends_with("updater.exe")
        || lower.ends_with("crashreporter.exe")
        || lower.contains("\\windows\\installer\\")
}

pub fn generate_aliases(display_name: &str) -> Vec<String> {
    let lower = display_name.trim().to_lowercase();
    let mut aliases: HashSet<String> = HashSet::new();
    aliases.insert(lower.clone());

    if lower.contains("google chrome") || lower == "chrome" {
        aliases.extend(
            ["chrome", "google chrome", "browser", "google browser"]
                .into_iter()
                .map(String::from),
        );
    } else if lower.contains("visual studio code") || lower == "vs code" {
        aliases.extend(
            ["vscode", "vs code", "visual studio code", "code editor", "code"]
                .into_iter()
                .map(String::from),
        );
    } else if lower.contains("microsoft edge") || lower == "edge" {
        aliases.extend(["edge", "microsoft edge", "msedge"].into_iter().map(String::from));
    } else if lower.contains("notepad") && !lower.contains("++") {
        aliases.extend(["notepad", "windows notepad", "notes"].into_iter().map(String::from));
    } else if lower.contains("vlc") {
        aliases.extend(["vlc", "vlc media player", "media player"].into_iter().map(String::from));
    } else if lower.contains("windows terminal") {
        aliases.extend(["terminal", "windows terminal", "wt"].into_iter().map(String::from));
    } else if lower.contains("calculator") {
        aliases.extend(["calculator", "calc"].into_iter().map(String::from));
    }

    // Strip common vendor/version suffixes for natural matching
    let cleaned = lower
        .replace("(64-bit)", "")
        .replace("(x64)", "")
        .replace("microsoft ", "")
        .trim()
        .to_string();
    if !cleaned.is_empty() {
        aliases.insert(cleaned);
    }

    let mut vec: Vec<String> = aliases.into_iter().collect();
    vec.sort();
    vec
}

pub fn filter_valid_discovered_rows(rows: Vec<RawDiscoveredRow>, check_fs: bool) -> Vec<DiscoveredApp> {
    let now = chrono::Utc::now().to_rfc3339();
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut result: Vec<DiscoveredApp> = Vec::new();

    for row in rows {
        let name = row.display_name.trim().to_string();
        let target = row.executable_path.trim().to_string();
        if name.is_empty() || target.is_empty() {
            continue;
        }
        if is_ignored_executable(&name) || is_ignored_executable(&target) {
            continue;
        }
        if row.launch_method != "uwp" && check_fs {
            if !Path::new(&target).exists() {
                continue;
            }
        }

        let dedup_key = format!("{}::{}", name.to_lowercase(), target.to_lowercase());
        if !seen_keys.insert(dedup_key) {
            continue;
        }

        let aliases = generate_aliases(&name);
        result.push(DiscoveredApp {
            id: uuid::Uuid::new_v4().to_string(),
            name: name.clone(),
            display_name: name,
            executable_path: target,
            launch_method: row.launch_method,
            arguments: row.arguments.filter(|a| !a.trim().is_empty()),
            publisher: row.publisher.filter(|p| !p.trim().is_empty()),
            source: row.source,
            aliases,
            is_installed: true,
            is_allowed: true,
            last_discovered_at: now.clone(),
        });
    }

    result
}

fn scan_windows_applications() -> Result<Vec<DiscoveredApp>, String> {
    // Single hidden PowerShell discovery pass across Start Menu (.lnk),
    // HKCU/HKLM/WOW6432Node Uninstall registry, and UWP StartApps.
    let ps = r#"
$ErrorActionPreference = 'SilentlyContinue'
$items = New-Object System.Collections.Generic.List[object]
$shell = New-Object -ComObject WScript.Shell

function Add-Shortcuts([string]$dir, [string]$src) {
  if (-not (Test-Path $dir)) { return }
  Get-ChildItem -Path $dir -Filter '*.lnk' -Recurse | ForEach-Object {
    try {
      $sc = $shell.CreateShortcut($_.FullName)
      if ($sc.TargetPath -and $sc.TargetPath.ToLower().EndsWith('.exe')) {
        $items.Add([pscustomobject]@{
          display_name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
          executable_path = $sc.TargetPath
          launch_method = 'shortcut'
          arguments = $sc.Arguments
          publisher = $null
          source = $src
        })
      }
    } catch {}
  }
}

Add-Shortcuts "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" 'start_menu_user'
Add-Shortcuts "$env:ProgramData\Microsoft\Windows\Start Menu\Programs" 'start_menu_all'

$regRoots = @(
  @{ Path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'; Source = 'registry_hkcu' },
  @{ Path = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'; Source = 'registry_hklm' },
  @{ Path = 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'; Source = 'registry_wow64' }
)

foreach ($r in $regRoots) {
  Get-ItemProperty $r.Path | ForEach-Object {
    if ($_.DisplayName) {
      $exe = $null
      if ($_.DisplayIcon) {
        $cand = ($_.DisplayIcon -split ',')[0].Trim('"').Trim()
        if ($cand.ToLower().EndsWith('.exe') -and (Test-Path $cand)) { $exe = $cand }
      }
      if (-not $exe -and $_.InstallLocation -and (Test-Path $_.InstallLocation)) {
        $found = Get-ChildItem -Path $_.InstallLocation -Filter '*.exe' -Depth 1 | Select-Object -First 1
        if ($found) { $exe = $found.FullName }
      }
      if ($exe) {
        $items.Add([pscustomobject]@{
          display_name = [string]$_.DisplayName
          executable_path = $exe
          launch_method = 'exe'
          arguments = $null
          publisher = [string]$_.Publisher
          source = $r.Source
        })
      }
    }
  }
}

Get-StartApps | ForEach-Object {
  if ($_.Name -and $_.AppID -and $_.AppID -notmatch '\.exe$') {
    $items.Add([pscustomobject]@{
      display_name = [string]$_.Name
      executable_path = [string]$_.AppID
      launch_method = 'uwp'
      arguments = $null
      publisher = $null
      source = 'windows_apps'
    })
  }
}

$items | ConvertTo-Json -Depth 3 -Compress
"#;

    let out = hidden_command("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps])
        .output()
        .map_err(|e| format!("Failed to run application discovery: {}", e))?;

    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        eprintln!("AVESYA discovery stderr: {}", err.trim());
    }

    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let mut raw_rows: Vec<RawDiscoveredRow> = if stdout.is_empty() {
        Vec::new()
    } else if stdout.starts_with('[') {
        serde_json::from_str(&stdout).unwrap_or_default()
    } else {
        serde_json::from_str::<RawDiscoveredRow>(&stdout)
            .map(|r| vec![r])
            .unwrap_or_default()
    };

    // Include built-in Windows core executables
    let win_dir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".to_string());
    for (name, rel) in [
        ("Notepad", "System32\\notepad.exe"),
        ("Calculator", "System32\\calc.exe"),
        ("File Explorer", "explorer.exe"),
    ] {
        let full = format!("{}\\{}", win_dir, rel);
        raw_rows.push(RawDiscoveredRow {
            display_name: name.to_string(),
            executable_path: full,
            launch_method: "exe".to_string(),
            arguments: None,
            publisher: Some("Microsoft Corporation".to_string()),
            source: "system_builtin".to_string(),
        });
    }

    Ok(filter_valid_discovered_rows(raw_rows, true))
}

pub fn refresh_discovered_apps(conn: &Connection) -> Result<DiscoverySummary, String> {
    let apps = scan_windows_applications()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute("DELETE FROM discovered_apps", [])
        .map_err(|e| e.to_string())?;

    for app in &apps {
        let aliases_json = serde_json::to_string(&app.aliases).unwrap_or_else(|_| "[]".into());
        conn.execute(
            "INSERT INTO discovered_apps (id, name, display_name, executable_path, launch_method, arguments, publisher, source, aliases_json, is_installed, is_allowed, last_discovered_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, 1, ?10)",
            params![
                app.id,
                app.name,
                app.display_name,
                app.executable_path,
                app.launch_method,
                app.arguments,
                app.publisher,
                app.source,
                aliases_json,
                app.last_discovered_at
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    conn.execute(
        "INSERT INTO settings (key, value, updated_at) VALUES ('apps_last_refreshed_at', ?1, ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![now],
    )
    .map_err(|e| e.to_string())?;

    get_discovery_summary(conn)
}

pub fn get_discovery_summary(conn: &Connection) -> Result<DiscoverySummary, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, display_name, executable_path, launch_method, arguments, publisher, source, aliases_json, is_installed, is_allowed, last_discovered_at FROM discovered_apps ORDER BY display_name ASC")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let aliases_json: String = row.get(8)?;
            let aliases: Vec<String> = serde_json::from_str(&aliases_json).unwrap_or_default();
            Ok(DiscoveredApp {
                id: row.get(0)?,
                name: row.get(1)?,
                display_name: row.get(2)?,
                executable_path: row.get(3)?,
                launch_method: row.get(4)?,
                arguments: row.get(5)?,
                publisher: row.get(6)?,
                source: row.get(7)?,
                aliases,
                is_installed: row.get::<_, i64>(9)? != 0,
                is_allowed: row.get::<_, i64>(10)? != 0,
                last_discovered_at: row.get(11)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut apps = Vec::new();
    let mut by_source: HashMap<String, usize> = HashMap::new();
    for r in rows {
        let app = r.map_err(|e| e.to_string())?;
        *by_source.entry(app.source.clone()).or_insert(0) += 1;
        apps.push(app);
    }

    let last_refreshed_at: Option<String> = conn
        .query_row(
            "SELECT value FROM settings WHERE key = 'apps_last_refreshed_at'",
            [],
            |r| r.get(0),
        )
        .ok();

    Ok(DiscoverySummary {
        total_count: apps.len(),
        last_refreshed_at,
        by_source,
        apps,
    })
}

fn levenshtein_distance(a: &str, b: &str) -> usize {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let (m, n) = (a_chars.len(), b_chars.len());
    let mut dp = vec![vec![0usize; n + 1]; m + 1];
    for i in 0..=m {
        dp[i][0] = i;
    }
    for j in 0..=n {
        dp[0][j] = j;
    }
    for i in 1..=m {
        for j in 1..=n {
            let cost = if a_chars[i - 1] == b_chars[j - 1] { 0 } else { 1 };
            let mut val = (dp[i - 1][j] + 1)
                .min(dp[i][j - 1] + 1)
                .min(dp[i - 1][j - 1] + cost);
            if i > 1 && j > 1 && a_chars[i - 1] == b_chars[j - 2] && a_chars[i - 2] == b_chars[j - 1] {
                val = val.min(dp[i - 2][j - 2] + cost);
            }
            dp[i][j] = val;
        }
    }
    dp[m][n]
}

fn score_app_match(query: &str, app: &DiscoveredApp) -> f64 {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return 0.0;
    }
    let name_l = app.display_name.to_lowercase();
    if name_l == q || app.aliases.iter().any(|a| a == &q) {
        return 1.0;
    }
    if name_l.starts_with(&q) || app.aliases.iter().any(|a| a.starts_with(&q)) {
        return 0.88;
    }
    if name_l.contains(&q) || app.aliases.iter().any(|a| a.contains(&q)) {
        return 0.78;
    }
    let q_tokens: Vec<&str> = q.split_whitespace().collect();
    if !q_tokens.is_empty() && q_tokens.iter().all(|t| name_l.contains(t)) {
        return 0.75;
    }
    // Bounded Levenshtein fuzzy match for minor typos
    if q.len() >= 4 {
        let mut best_sim = 0.0_f64;
        for cand in std::iter::once(&name_l).chain(app.aliases.iter()) {
            let max_len = q.chars().count().max(cand.chars().count());
            if max_len > 0 && (q.chars().count() as isize - cand.chars().count() as isize).abs() <= 3 {
                let dist = levenshtein_distance(&q, cand);
                let sim = 1.0 - (dist as f64 / max_len as f64);
                if sim > best_sim {
                    best_sim = sim;
                }
            }
        }
        if best_sim >= 0.78 {
            return best_sim * 0.9;
        }
    }
    0.0
}

pub fn resolve_discovered_app(conn: &Connection, query: &str) -> Result<DiscoveredApp, String> {
    let summary = get_discovery_summary(conn)?;
    let mut scored: Vec<(f64, DiscoveredApp)> = summary
        .apps
        .into_iter()
        .filter(|a| a.is_allowed && a.is_installed)
        .map(|a| (score_app_match(query, &a), a))
        .filter(|(s, _)| *s >= 0.72)
        .collect();

    scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));

    if scored.is_empty() {
        return Err(format!(
            "Application '{}' was not found in the installed applications catalogue.",
            query
        ));
    }

    let top_score = scored[0].0;
    if top_score < 0.99 && scored.len() > 1 {
        let close: Vec<String> = scored
            .iter()
            .filter(|(s, _)| (top_score - *s) <= 0.06)
            .map(|(_, a)| a.display_name.clone())
            .take(4)
            .collect();
        // Deduplicate close display names
        let unique: HashSet<String> = close.iter().cloned().collect();
        if unique.len() > 1 {
            return Err(format!(
                "Multiple installed applications match '{}': {}. Please specify which one.",
                query,
                close.join(", ")
            ));
        }
    }

    Ok(scored.into_iter().next().unwrap().1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deduplicates_and_filters_uninstallers() {
        let rows = vec![
            RawDiscoveredRow {
                display_name: "Uninstall Chrome".into(),
                executable_path: "C:\\unins000.exe".into(),
                launch_method: "exe".into(),
                arguments: None,
                publisher: None,
                source: "registry_hklm".into(),
            },
            RawDiscoveredRow {
                display_name: "Google Chrome".into(),
                executable_path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe".into(),
                launch_method: "shortcut".into(),
                arguments: None,
                publisher: Some("Google LLC".into()),
                source: "start_menu_all".into(),
            },
            RawDiscoveredRow {
                display_name: "Google Chrome".into(),
                executable_path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe".into(),
                launch_method: "exe".into(),
                arguments: None,
                publisher: Some("Google LLC".into()),
                source: "registry_hklm".into(),
            },
        ];

        let filtered = filter_valid_discovered_rows(rows, false);
        assert_eq!(filtered.len(), 1);
        assert!(filtered[0].aliases.contains(&"browser".to_string()));
    }

    #[test]
    fn detects_ambiguous_app_names() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
             CREATE TABLE discovered_apps (id TEXT PRIMARY KEY, name TEXT NOT NULL, display_name TEXT NOT NULL, executable_path TEXT NOT NULL, launch_method TEXT NOT NULL, arguments TEXT, publisher TEXT, source TEXT NOT NULL, aliases_json TEXT NOT NULL, is_installed INTEGER NOT NULL, is_allowed INTEGER NOT NULL, last_discovered_at TEXT NOT NULL);",
        )
        .unwrap();
        for (id, name, exe) in [
            ("1", "Visual Studio Code", "C:\\code.exe"),
            ("2", "Visual Studio 2022", "C:\\devenv.exe"),
        ] {
            conn.execute(
                "INSERT INTO discovered_apps VALUES (?1, ?2, ?2, ?3, 'exe', NULL, NULL, 'registry_hklm', '[]', 1, 1, '2026-01-01')",
                params![id, name, exe],
            )
            .unwrap();
        }
        let err = resolve_discovered_app(&conn, "Visual Studio").unwrap_err();
        assert!(err.contains("Multiple installed applications match"));
    }

    #[test]
    fn fuzzy_matches_minor_typo() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
             CREATE TABLE discovered_apps (id TEXT PRIMARY KEY, name TEXT NOT NULL, display_name TEXT NOT NULL, executable_path TEXT NOT NULL, launch_method TEXT NOT NULL, arguments TEXT, publisher TEXT, source TEXT NOT NULL, aliases_json TEXT NOT NULL, is_installed INTEGER NOT NULL, is_allowed INTEGER NOT NULL, last_discovered_at TEXT NOT NULL);",
        )
        .unwrap();
        let aliases = serde_json::to_string(&generate_aliases("Google Chrome")).unwrap();
        conn.execute(
            "INSERT INTO discovered_apps VALUES ('1', 'Google Chrome', 'Google Chrome', 'C:\\chrome.exe', 'exe', NULL, NULL, 'registry_hklm', ?1, 1, 1, '2026-01-01')",
            params![aliases],
        )
        .unwrap();
        let app = resolve_discovered_app(&conn, "chorme").unwrap();
        assert_eq!(app.display_name, "Google Chrome");
    }
}
