use crate::security::validate_safe_path;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::SystemTime;

#[derive(Debug, Clone, serde::Serialize)]
pub struct FileSearchItem {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified_at: String,
}

pub fn open_folder(folder_name: &str) -> Result<String, String> {
    let path = validate_safe_path(folder_name)?;
    if !path.exists() {
        return Err(format!("Folder '{}' does not exist.", path.display()));
    }
    Command::new("explorer.exe")
        .arg(&path)
        .spawn()
        .map_err(|e| format!("Failed to open folder '{}': {}", path.display(), e))?;
    Ok(format!("Opened folder '{}'.", path.display()))
}

pub fn create_folder(folder_name: &str) -> Result<String, String> {
    let path = validate_safe_path(folder_name)?;
    if path.exists() {
        return Err(format!("Folder '{}' already exists.", path.display()));
    }
    std::fs::create_dir_all(&path)
        .map_err(|e| format!("Failed to create folder '{}': {}", path.display(), e))?;
    Ok(format!("Created folder '{}'.", path.display()))
}

pub fn open_file(file_query: &str) -> Result<String, String> {
    let direct = validate_safe_path(file_query);
    if let Ok(p) = direct {
        if p.exists() && p.is_file() {
            Command::new("explorer.exe")
                .arg(&p)
                .spawn()
                .map_err(|e| format!("Failed to open file: {}", e))?;
            return Ok(format!("Opened '{}'.", p.display()));
        }
    }
    // Otherwise search user directories for best match
    let matches = search_files(file_query, 1)?;
    if let Some(first) = matches.first() {
        Command::new("explorer.exe")
            .arg(&first.path)
            .spawn()
            .map_err(|e| format!("Failed to open '{}': {}", first.path, e))?;
        Ok(format!("Opened '{}'.", first.path))
    } else {
        Err(format!("No file matching '{}' was found.", file_query))
    }
}

pub fn rename_file(source: &str, new_name: &str, allow_overwrite: bool) -> Result<String, String> {
    let src_path = validate_safe_path(source)?;
    if !src_path.exists() {
        return Err(format!("Source '{}' does not exist.", src_path.display()));
    }
    if new_name.contains('/') || new_name.contains('\\') || new_name.contains("..") {
        return Err("New file name must not contain path separators.".to_string());
    }
    let dest_path = src_path
        .parent()
        .ok_or_else(|| "Invalid parent directory.".to_string())?
        .join(new_name.trim());
    if dest_path.exists() && !allow_overwrite {
        return Err(format!(
            "Target '{}' already exists. Overwrite requires explicit confirmation.",
            dest_path.display()
        ));
    }
    std::fs::rename(&src_path, &dest_path)
        .map_err(|e| format!("Rename failed: {}", e))?;
    Ok(format!(
        "Renamed '{}' to '{}'.",
        src_path.display(),
        dest_path.display()
    ))
}

pub fn move_file(source: &str, destination: &str, allow_overwrite: bool) -> Result<String, String> {
    let src_path = validate_safe_path(source)?;
    let mut dest_path = validate_safe_path(destination)?;
    if !src_path.exists() {
        return Err(format!("Source '{}' does not exist.", src_path.display()));
    }
    if dest_path.is_dir() {
        if let Some(name) = src_path.file_name() {
            dest_path = dest_path.join(name);
        }
    }
    if dest_path.exists() && !allow_overwrite {
        return Err(format!(
            "Destination '{}' already exists. Overwrite requires explicit confirmation.",
            dest_path.display()
        ));
    }
    std::fs::rename(&src_path, &dest_path).map_err(|e| format!("Move failed: {}", e))?;
    Ok(format!(
        "Moved '{}' to '{}'.",
        src_path.display(),
        dest_path.display()
    ))
}

pub fn copy_file(source: &str, destination: &str, allow_overwrite: bool) -> Result<String, String> {
    let src_path = validate_safe_path(source)?;
    let mut dest_path = validate_safe_path(destination)?;
    if !src_path.exists() || !src_path.is_file() {
        return Err(format!("Source file '{}' does not exist.", src_path.display()));
    }
    if dest_path.is_dir() {
        if let Some(name) = src_path.file_name() {
            dest_path = dest_path.join(name);
        }
    }
    if dest_path.exists() && !allow_overwrite {
        return Err(format!(
            "Destination '{}' already exists. Overwrite requires explicit confirmation.",
            dest_path.display()
        ));
    }
    std::fs::copy(&src_path, &dest_path).map_err(|e| format!("Copy failed: {}", e))?;
    Ok(format!(
        "Copied '{}' to '{}'.",
        src_path.display(),
        dest_path.display()
    ))
}

pub fn delete_file_confirmed(target: &str) -> Result<String, String> {
    let path = validate_safe_path(target)?;
    if !path.exists() {
        return Err(format!("Target '{}' does not exist.", path.display()));
    }
    if path.is_dir() {
        std::fs::remove_dir_all(&path).map_err(|e| format!("Delete folder failed: {}", e))?;
    } else {
        std::fs::remove_file(&path).map_err(|e| format!("Delete file failed: {}", e))?;
    }
    Ok(format!("Deleted '{}'.", path.display()))
}

fn user_search_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(d) = dirs::desktop_dir() {
        roots.push(d);
    }
    if let Some(d) = dirs::document_dir() {
        roots.push(d);
    }
    if let Some(d) = dirs::download_dir() {
        roots.push(d);
    }
    roots
}

fn walk_limited(
    dir: &Path,
    depth: usize,
    max_depth: usize,
    max_results: usize,
    predicate: &dyn Fn(&Path) -> bool,
    results: &mut Vec<FileSearchItem>,
) {
    if depth > max_depth || results.len() >= max_results {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if results.len() >= max_results {
            break;
        }
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') || file_name == "node_modules" || file_name == "target" {
            continue;
        }
        if predicate(&path) {
            if let Ok(meta) = entry.metadata() {
                let modified_at = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
                    .map(|d| {
                        chrono::DateTime::<chrono::Utc>::from_timestamp(d.as_secs() as i64, 0)
                            .map(|dt| dt.to_rfc3339())
                            .unwrap_or_default()
                    })
                    .unwrap_or_default();
                results.push(FileSearchItem {
                    name: file_name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: meta.is_dir(),
                    size_bytes: meta.len(),
                    modified_at,
                });
            }
        }
        if path.is_dir() {
            walk_limited(&path, depth + 1, max_depth, max_results, predicate, results);
        }
    }
}

pub fn search_files(query: &str, max_results: usize) -> Result<Vec<FileSearchItem>, String> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Err("Search query cannot be empty.".to_string());
    }
    let mut results = Vec::new();
    for root in user_search_roots() {
        walk_limited(
            &root,
            0,
            4,
            max_results,
            &|p| {
                p.file_name()
                    .map(|n| n.to_string_lossy().to_lowercase().contains(&q))
                    .unwrap_or(false)
            },
            &mut results,
        );
    }
    Ok(results)
}

pub fn search_by_extension(ext: &str, max_results: usize) -> Result<Vec<FileSearchItem>, String> {
    let clean_ext = ext.trim().trim_start_matches('.').to_lowercase();
    if clean_ext.is_empty() {
        return Err("File extension cannot be empty.".to_string());
    }
    let mut results = Vec::new();
    for root in user_search_roots() {
        walk_limited(
            &root,
            0,
            4,
            max_results,
            &|p| {
                p.is_file()
                    && p.extension()
                        .map(|e| e.to_string_lossy().to_lowercase() == clean_ext)
                        .unwrap_or(false)
            },
            &mut results,
        );
    }
    Ok(results)
}

pub fn find_recent_files(max_results: usize) -> Result<Vec<FileSearchItem>, String> {
    let mut results = Vec::new();
    for root in user_search_roots() {
        walk_limited(&root, 0, 2, 60, &|p| p.is_file(), &mut results);
    }
    results.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    results.truncate(max_results);
    Ok(results)
}
