use crate::commands::system::execute_intent_internal;
use crate::security::check_intent_permission;
use crate::services::database::DbState;
use rusqlite::params;
use std::collections::HashMap;
use tauri::State;

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogDto {
    pub id: String,
    pub raw_command: String,
    pub detected_language: String,
    pub intent: String,
    pub category: String,
    pub status: String,
    pub message: String,
    pub error_details: Option<String>,
    pub duration_ms: i64,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowStepDto {
    pub id: String,
    pub order_index: i64,
    pub title: String,
    pub intent: String,
    pub entities: HashMap<String, String>,
    pub timeout_ms: i64,
    pub continue_on_error: bool,
    pub requires_confirmation: bool,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowDto {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub enabled: bool,
    pub is_starter: bool,
    pub steps: Vec<WorkflowStepDto>,
    pub created_at: String,
    pub updated_at: String,
    pub last_run_at: Option<String>,
    pub last_run_status: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PermissionDto {
    pub id: String,
    pub intent: String,
    pub category: String,
    pub description: String,
    pub risk_level: String,
    pub policy: String,
    pub updated_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationDto {
    pub id: String,
    pub name: String,
    pub aliases: Vec<String>,
    pub executable: String,
    pub path: Option<String>,
    pub category: String,
    pub is_allowed: bool,
}

#[tauri::command]
pub fn get_activity_logs(db: State<'_, DbState>, limit: Option<i64>) -> Result<Vec<ActivityLogDto>, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let lim = limit.unwrap_or(100);
    let mut stmt = conn
        .prepare("SELECT id, raw_command, detected_language, intent, category, status, message, error_details, duration_ms, source, created_at FROM activity_logs ORDER BY created_at DESC LIMIT ?1")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([lim], |row| {
            Ok(ActivityLogDto {
                id: row.get(0)?,
                raw_command: row.get(1)?,
                detected_language: row.get(2)?,
                intent: row.get(3)?,
                category: row.get(4)?,
                status: row.get(5)?,
                message: row.get(6)?,
                error_details: row.get(7)?,
                duration_ms: row.get(8)?,
                source: row.get(9)?,
                created_at: row.get(10)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn clear_activity_logs(db: State<'_, DbState>) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM activity_logs", [])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM command_history", [])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_workflows(db: State<'_, DbState>) -> Result<Vec<WorkflowDto>, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let mut wf_stmt = conn
        .prepare("SELECT id, name, description, category, enabled, is_starter, created_at, updated_at, last_run_at, last_run_status FROM workflows ORDER BY is_starter DESC, name ASC")
        .map_err(|e| e.to_string())?;
    let wf_rows = wf_stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, i64>(4)? != 0,
                row.get::<_, i64>(5)? != 0,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, Option<String>>(8)?,
                row.get::<_, Option<String>>(9)?.unwrap_or_else(|| "idle".into()),
            ))
        })
        .map_err(|e| e.to_string())?;

    let mut workflows = Vec::new();
    for wf in wf_rows {
        let (id, name, description, category, enabled, is_starter, created_at, updated_at, last_run_at, last_run_status) =
            wf.map_err(|e| e.to_string())?;

        let mut step_stmt = conn
            .prepare("SELECT id, order_index, title, intent, entities_json, timeout_ms, continue_on_error, requires_confirmation FROM workflow_steps WHERE workflow_id = ?1 ORDER BY order_index ASC")
            .map_err(|e| e.to_string())?;
        let step_rows = step_stmt
            .query_map([&id], |row| {
                let entities_json: String = row.get(4)?;
                let entities: HashMap<String, String> =
                    serde_json::from_str(&entities_json).unwrap_or_default();
                Ok(WorkflowStepDto {
                    id: row.get(0)?,
                    order_index: row.get(1)?,
                    title: row.get(2)?,
                    intent: row.get(3)?,
                    entities,
                    timeout_ms: row.get(5)?,
                    continue_on_error: row.get::<_, i64>(6)? != 0,
                    requires_confirmation: row.get::<_, i64>(7)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut steps = Vec::new();
        for s in step_rows {
            steps.push(s.map_err(|e| e.to_string())?);
        }

        workflows.push(WorkflowDto {
            id,
            name,
            description,
            category,
            enabled,
            is_starter,
            steps,
            created_at,
            updated_at,
            last_run_at,
            last_run_status,
        });
    }
    Ok(workflows)
}

#[tauri::command]
pub fn save_workflow(db: State<'_, DbState>, workflow: WorkflowDto) -> Result<WorkflowDto, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let now = chrono::Utc::now().to_rfc3339();
    let wf_id = if workflow.id.is_empty() {
        uuid::Uuid::new_v4().to_string()
    } else {
        workflow.id.clone()
    };

    conn.execute(
        "INSERT INTO workflows (id, name, description, category, enabled, is_starter, created_at, updated_at, last_run_status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, 'idle')
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, category = excluded.category, enabled = excluded.enabled, updated_at = excluded.updated_at",
        params![
            wf_id,
            workflow.name,
            workflow.description,
            workflow.category,
            if workflow.enabled { 1 } else { 0 },
            if workflow.is_starter { 1 } else { 0 },
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    conn.execute("DELETE FROM workflow_steps WHERE workflow_id = ?1", [&wf_id])
        .map_err(|e| e.to_string())?;

    for (idx, step) in workflow.steps.iter().enumerate() {
        let step_id = if step.id.is_empty() {
            uuid::Uuid::new_v4().to_string()
        } else {
            step.id.clone()
        };
        let entities_json = serde_json::to_string(&step.entities).unwrap_or_else(|_| "{}".into());
        conn.execute(
            "INSERT INTO workflow_steps (id, workflow_id, order_index, title, intent, entities_json, timeout_ms, continue_on_error, requires_confirmation) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                step_id,
                wf_id,
                idx as i64,
                step.title,
                step.intent,
                entities_json,
                step.timeout_ms,
                if step.continue_on_error { 1 } else { 0 },
                if step.requires_confirmation { 1 } else { 0 }
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    drop(conn);
    let all = get_workflows(db)?;
    all.into_iter()
        .find(|w| w.id == wf_id)
        .ok_or_else(|| "Saved workflow not found.".to_string())
}

#[tauri::command]
pub fn delete_workflow(db: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM workflows WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn toggle_workflow(db: State<'_, DbState>, id: String, enabled: bool) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE workflows SET enabled = ?1, updated_at = ?2 WHERE id = ?3",
        params![if enabled { 1 } else { 0 }, chrono::Utc::now().to_rfc3339(), id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowRunReport {
    pub workflow_id: String,
    pub workflow_name: String,
    pub status: String,
    pub completed_steps: usize,
    pub total_steps: usize,
    pub step_logs: Vec<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub fn run_workflow_steps(
    db: State<'_, DbState>,
    workflow_id: String,
    confirmed_sensitive: Option<bool>,
) -> Result<WorkflowRunReport, String> {
    let workflows = {
        let conn = db.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT id, name, enabled FROM workflows WHERE id = ?1")
            .map_err(|e| e.to_string())?;
        let (id, name, enabled): (String, String, i64) = stmt
            .query_row([&workflow_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(|_| "Workflow not found.".to_string())?;
        if enabled == 0 {
            return Err(format!("Workflow '{}' is currently disabled.", name));
        }
        let mut s_stmt = conn
            .prepare("SELECT id, order_index, title, intent, entities_json, timeout_ms, continue_on_error, requires_confirmation FROM workflow_steps WHERE workflow_id = ?1 ORDER BY order_index ASC")
            .map_err(|e| e.to_string())?;
        let rows = s_stmt
            .query_map([&id], |r| {
                let entities_json: String = r.get(4)?;
                let entities: HashMap<String, String> =
                    serde_json::from_str(&entities_json).unwrap_or_default();
                Ok(WorkflowStepDto {
                    id: r.get(0)?,
                    order_index: r.get(1)?,
                    title: r.get(2)?,
                    intent: r.get(3)?,
                    entities,
                    timeout_ms: r.get(5)?,
                    continue_on_error: r.get::<_, i64>(6)? != 0,
                    requires_confirmation: r.get::<_, i64>(7)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut steps = Vec::new();
        for r in rows {
            steps.push(r.map_err(|e| e.to_string())?);
        }
        (id, name, steps)
    };

    let (wf_id, wf_name, steps) = workflows;
    let total_steps = steps.len();
    let mut step_logs = Vec::new();
    let mut completed_steps = 0;

    for step in &steps {
        let policy = {
            let conn = db.conn.lock().map_err(|e| e.to_string())?;
            check_intent_permission(&conn, &step.intent).unwrap_or_else(|_| "allow".into())
        };
        if policy == "restrict" {
            let err = format!("Step '{}' blocked by permission policy ('{}').", step.title, step.intent);
            mark_workflow_run(&db, &wf_id, "failed");
            return Ok(WorkflowRunReport {
                workflow_id: wf_id,
                workflow_name: wf_name,
                status: "failed".to_string(),
                completed_steps,
                total_steps,
                step_logs,
                error: Some(err),
            });
        }
        if (step.requires_confirmation || policy == "confirm") && !confirmed_sensitive.unwrap_or(false) {
            let err = format!("Step '{}' requires user confirmation before running.", step.title);
            mark_workflow_run(&db, &wf_id, "failed");
            return Ok(WorkflowRunReport {
                workflow_id: wf_id,
                workflow_name: wf_name,
                status: "failed".to_string(),
                completed_steps,
                total_steps,
                step_logs,
                error: Some(err),
            });
        }

        match execute_intent_internal(&db, &step.intent, &step.entities, false) {
            Ok((msg, _)) => {
                completed_steps += 1;
                step_logs.push(format!("[OK] {}: {}", step.title, msg));
            }
            Err(err) => {
                step_logs.push(format!("[FAIL] {}: {}", step.title, err));
                if !step.continue_on_error {
                    mark_workflow_run(&db, &wf_id, "failed");
                    return Ok(WorkflowRunReport {
                        workflow_id: wf_id,
                        workflow_name: wf_name,
                        status: "failed".to_string(),
                        completed_steps,
                        total_steps,
                        step_logs,
                        error: Some(err),
                    });
                }
            }
        }
    }

    mark_workflow_run(&db, &wf_id, "success");
    if let Ok(conn) = db.conn.lock() {
        let _ = conn.execute(
            "INSERT INTO activity_logs (id, raw_command, detected_language, intent, category, status, message, error_details, duration_ms, source, created_at) VALUES (?1, ?2, 'en', 'RUN_WORKFLOW', 'workflows', 'success', ?3, NULL, 0, 'workflow', ?4)",
            params![
                uuid::Uuid::new_v4().to_string(),
                format!("Workflow: {}", wf_name),
                format!("Completed {}/{} steps.", completed_steps, total_steps),
                chrono::Utc::now().to_rfc3339()
            ],
        );
    }

    Ok(WorkflowRunReport {
        workflow_id: wf_id,
        workflow_name: wf_name,
        status: "success".to_string(),
        completed_steps,
        total_steps,
        step_logs,
        error: None,
    })
}

fn mark_workflow_run(db: &DbState, wf_id: &str, status: &str) {
    if let Ok(conn) = db.conn.lock() {
        let _ = conn.execute(
            "UPDATE workflows SET last_run_at = ?1, last_run_status = ?2 WHERE id = ?3",
            params![chrono::Utc::now().to_rfc3339(), status, wf_id],
        );
    }
}

#[tauri::command]
pub fn get_permissions(db: State<'_, DbState>) -> Result<Vec<PermissionDto>, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, intent, category, description, risk_level, policy, updated_at FROM permissions ORDER BY category ASC, intent ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(PermissionDto {
                id: row.get(0)?,
                intent: row.get(1)?,
                category: row.get(2)?,
                description: row.get(3)?,
                risk_level: row.get(4)?,
                policy: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn update_permission(db: State<'_, DbState>, intent: String, policy: String) -> Result<(), String> {
    if !matches!(policy.as_str(), "allow" | "confirm" | "restrict") {
        return Err("Invalid permission policy.".to_string());
    }
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE permissions SET policy = ?1, updated_at = ?2 WHERE intent = ?3",
        params![policy, chrono::Utc::now().to_rfc3339(), intent],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_settings(db: State<'_, DbState>) -> Result<serde_json::Value, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let json_str: String = conn
        .query_row(
            "SELECT value FROM settings WHERE key = 'app_settings'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&json_str).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_settings(db: State<'_, DbState>, settings: serde_json::Value) -> Result<(), String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO settings (key, value, updated_at) VALUES ('app_settings', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![settings.to_string(), chrono::Utc::now().to_rfc3339()],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_applications(db: State<'_, DbState>) -> Result<Vec<ApplicationDto>, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, aliases, executable, path, category, is_allowed FROM applications ORDER BY name ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let aliases_json: String = row.get(2)?;
            let aliases: Vec<String> = serde_json::from_str(&aliases_json).unwrap_or_default();
            Ok(ApplicationDto {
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
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn get_discovered_apps(
    db: State<'_, DbState>,
) -> Result<crate::services::discovery::DiscoverySummary, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let summary = crate::services::discovery::get_discovery_summary(&conn)?;
    if summary.total_count == 0 {
        return crate::services::discovery::refresh_discovered_apps(&conn);
    }
    Ok(summary)
}

#[tauri::command]
pub fn refresh_discovered_apps_cmd(
    db: State<'_, DbState>,
) -> Result<crate::services::discovery::DiscoverySummary, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    crate::services::discovery::refresh_discovered_apps(&conn)
}
