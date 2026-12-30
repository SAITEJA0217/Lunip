# AVESYA Security & Privacy

1. **Zero Cloud Dependency**: No cloud LLMs, no external telemetry, and no audio uploads.
2. **No Arbitrary Shell Execution**: Commands map strictly to typed intents (`IntentName`). Unknown inputs are rejected without executing any shell command.
3. **Application Allowlist**: Only applications registered and enabled in the local `applications` table can be launched.
4. **Path Validation**: `security::validate_safe_path` blocks null bytes, UNC network paths (`\\`), parent directory traversal (`..`), and writes/deletes in protected Windows system directories (`C:\Windows`, `C:\Program Files`, `C:\ProgramData`).
5. **Confirmation Gates**: Destructive actions (`DELETE_FILE`, `RENAME_FILE`, `MOVE_FILE`) require explicit user confirmation via one-time tokens.
6. **URL Validation**: Only `http://` and `https://` URLs are permitted; `javascript:`, `data:`, `file:`, and `vbscript:` are blocked.
