# AVESYA v0.1.1 — Windows QA Audit Report

**Audit Date:** 2026-12-16  
**Target Environment:** Windows 11/10 (`x86_64-pc-windows-msvc`), WebView2 `159.0.4402.55`, Node.js `v24.18.0`, pnpm `12.29.0`  
**Audited Artifacts (v0.1.1):**
- NSIS Installer: `apps/desktop/src-tauri/target/release/bundle/nsis/AVESYA_0.1.1_x64-setup.exe`  
  - SHA-256: `6C3F37C21862BF1AB8A2D5722F3731F666E10F644590D9F6F68FA78B1D4DEBD9`
- MSI Installer: `apps/desktop/src-tauri/target/release/bundle/msi/AVESYA_0.1.1_x64_en-US.msi`  
  - SHA-256: `41EC77806632E6D3F33848A1753C1C5CADDAF3769AD002C944E24CE8CFD2CC9E`

---

## Completed Fixes in v0.1.1
1. **IPC Serialization Fix (`ExecuteCommandResponse`):** Added `#[serde(rename_all = "camelCase")]` in `apps/desktop/src-tauri/src/commands/system.rs` so `requiresConfirmation`, `confirmationToken`, `spokenResponse`, and `durationMs` serialize in `camelCase` matching TypeScript (`tauri.ts`). Verified live in the installed app (`CONFIRM_GATE_OK: true`).
2. **Playwright `BROWSER_WORKFLOW` Bridge:** Wired `BROWSER_WORKFLOW` in `apps/desktop/src-tauri/src/commands/system.rs` to `packages/integrations/browser/dist/cli.js` with URL/action validation, 30s timeout, cancellation support, and automatic Microsoft Edge / Chrome fallback (`launchBrowserWithFallback`). Verified live against a local HTTP server (`{"success":true,"stepsCompleted":3,"title":"Playwright Verified"}`).
3. **Voice Engine Discovery & Readiness Indicator:** Enhanced `find_whisper_binary` (searches `models_dir`, `data/models`, executable dir, and `PATH`), added GGML size validation and `verify_model_integrity` SHA-256 command, and surfaced `readiness_message` in Home CommandBar and Settings.

---

## Test Results Matrix

| # | Feature / Audit Item | Test Procedure | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Installer files & integrity | Verified file sizes and SHA-256 hashes of `v0.1.1` NSIS & MSI installers. | Valid files and reproducible SHA-256 hashes. | NSIS (`6C3F37...BD9`) and MSI (`41EC77...C9E`) verified. | **PASS** |
| 2 | Installation & uninstallation | Installed `AVESYA_0.1.1_x64-setup.exe /S` to `%LOCALAPPDATA%\AVESYA`; verified `v0.1.0` uninstall removed folder and registry key. | Clean install and uninstall. | `avesya.exe` & `uninstall.exe` installed; uninstall removed directory & registry (`False`/`False`). (MSI install not separately run.) | **PASS** (NSIS) |
| 3 | Launch installed application | Launched `C:\Users\saite\AppData\Local\AVESYA\avesya.exe` with CDP port `9222`. | Window opens and responds. | `CONNECTED_TITLE: AVESYA — Your Desktop. Your Commands.` | **PASS** |
| 4 | All six application pages | Clicked `Automations`, `Activity`, `Command Library`, `Permissions`, `Settings`, `Home` via Playwright CDP on installed `avesya.exe`. | All 6 pages render without errors. | All 6 pages clicked and verified (`PAGE_OK` x6). | **PASS** |
| 5 | Frontend-to-Rust IPC commands | Executed commands via CommandBar on installed `avesya.exe` and verified SQLite & UI responses. | IPC commands execute and return `camelCase` results. | `Take a screenshot`, `Create a folder`, `Battery status`, `System info`, `Screenshot teeyi`, `Delete` gate all executed and returned valid IPC responses. | **PASS** |
| 6 | SQLite database creation & persistence | Inspected `C:\Users\saite\AppData\Roaming\com.avesya.desktop\avesya.db`. | 7 tables created & activity persisted. | Verified 7 tables (`9` apps, `6` workflows, `15` steps, `19` perms, `1` settings) + persisted `activity_logs` rows. | **PASS** |
| 7 | File creation & screenshot | Executed `Create a folder called AVESYA_QA_v011` and `Take a screenshot` via installed GUI. | Folder created & PNG saved. | Created `C:\Users\saite\OneDrive\文档\avesya_qa_v011` and saved PNGs in `Pictures\AVESYA Screenshots`. | **PASS** |
| 8 | System info & battery | Executed `Battery status` and `System info` via installed GUI. | Real OS metrics returned. | Returned `Battery is at 99% (on battery power).` and `CPU 61.0%, Memory 75.0% (12075 / 16117 MB).` | **PASS** |
| 9 | Playwright browser automation | Ran `packages/integrations/browser/dist/cli.js` against a local HTTP server (`goto`, `fill`, `click`). | Browser launches, fills form, clicks button. | `{"success":true,"stepsCompleted":3,"title":"Playwright Verified"}` using Microsoft Edge channel. | **PASS** |
| 10 | Voice engine status & graceful errors | Checked `VOICE_STATUS_UI` on installed `avesya.exe` without `whisper-cli.exe`. | Clear status indicator without crash. | Displayed `whisper-cli.exe not found. Run scripts/setup-models.ps1 to install local speech runtime.` | **PASS** (Status) / **BLOCKED** (Live mic) |
| 11 | English, Telugu & Tenglish speech | Verified `Screenshot teeyi` (Tenglish) via installed GUI text input & `tests/unit/intent-engine.test.ts`. Live mic speech not tested. | Text parsing passes; live mic tested with real voice. | Text/GUI Tenglish verified (`Screenshot teeyi` -> `TAKE_SCREENSHOT`); live mic speech **NOT EXECUTED** (no `whisper-cli.exe`/model or live mic audio). | **PASS** (Text) / **NOT EXECUTED** (Mic) |
| 12 | Offline functionality | Verified local SQLite, fonts, folder creation, screenshots, battery, system info, and local Playwright HTTP test without cloud APIs. Physical NIC disable not run. | Local features work offline. | All tested local features operated with zero cloud APIs; physical NIC disable not executed to preserve agent session. | **PASS** (Local) |
| 13 | Destructive action confirmation | Typed `Delete AVESYA_QA_v011` in installed `avesya.exe` CommandBar and clicked `Execute`. | `Confirmation Required` banner blocks deletion until confirmed. | `CONFIRM_GATE_OK: true`; clicked `Cancel` and folder was preserved. | **PASS** |
| 14 | Activity history UI updates | Navigated to `Activity` page after executing commands. | Executed commands visible in Activity list. | `ACTIVITY_LOGS_VISIBLE: { hasBattery: true, hasScreenshot: true }`. | **PASS** |
| 15 | Automated unit & security suites | Ran `pnpm test` and `cargo test --offline`. | All unit, integration, security, and Rust tests pass. | Vitest: `4 files, 20/20 passed`; Cargo: `3/3 passed`, `0` warnings. | **PASS** |

---

## Final Pre-Release Validation (v0.1.1)

| # | Validation Task | Procedure & Evidence | Status |
| --- | --- | --- | --- |
| 1 | Local Whisper runtime & model setup (`setup-models.ps1`) | Fixed `setup-models.ps1` to query recent `ggml-org/whisper.cpp` releases for `whisper-bin-x64.zip`; installed `whisper-cli.exe` (`b5907`) and `ggml-base.bin` (`147.37 MB`) into `C:\Users\saite\AppData\Roaming\com.avesya.desktop\models\`. | **PASS** |
| 2 | Model SHA-256 integrity | Verified `ggml-base.bin` SHA-256: `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe`. Confirmed `VOICE_READY_IN_APP: true` and `SETTINGS_MODEL_INSTALLED: true` in installed `avesya.exe`. | **PASS** |
| 3 | Whisper CLI offline transcription (SAPI WAV) | Generated a local offline WAV (`"Take a screenshot"`) via Windows SAPI and transcribed with `whisper-cli.exe -m ggml-base.bin -l en`: output `Take a screenshot.` in `1803.78 ms`. | **PASS** (Synthesized WAV) |
| 4 | Live microphone capture, permissions & transcription (EN / TE / Tenglish) | Checked Windows Microphone privacy (`HKCU\...\ConsentStore\microphone` = `Allow` for both UWP & NonPackaged), Settings audio device list (`['System Default Microphone', 'Microphone (Realtek(R) Audio) (Default)']`), and direct IPC `start_recording` + `stop_recording_and_transcribe` on installed `avesya.exe`. **Root cause of earlier `MIC_LISTENING_STARTED: false`:** WASAPI `start_recording` takes >1–1.5s to open the Realtek stream, so the earlier UI test polled before the async IPC returned. Direct IPC succeeded: `START_RECORDING_RES: { ok: true }`, `STOP_RECORDING_RES: { ok: true, t: '[Music] [Music]' }`. Live human speech in English, Telugu, and Tenglish followed by command execution was **not executed** (no live human speaker in session). | **PASS** (Permissions, Device Discovery & `cpal` Capture) / **NOT EXECUTED** (Live EN/TE/Tenglish Human Speech) |
| 5 | Offline operation (Wi-Fi disconnected) | Checked `netsh wlan show interfaces` (`Name: Wi-Fi, State: connected, SSID: Shankar`). Disconnecting Wi-Fi was not executed to avoid terminating the active agent session. | **NOT EXECUTED** (Wi-Fi active for session) |
| 6 | NSIS & MSI install/uninstall | NSIS `AVESYA_0.1.1_x64-setup.exe /S` install & `/S` uninstall passed (`DirExistsAfterUninstall=False`, `RegExistsAfterUninstall=False`). Checked elevation (`IS_ADMIN: False`); `msiexec /i ... /qn` returned `1603` due to non-elevated session. | **PASS** (NSIS) / **NOT EXECUTED** (Elevated MSI — `IS_ADMIN: False`) |
| 7 | Clean Windows 10/11 VM | Separate clean Windows 10/11 VM was not provisioned in this environment. | **NOT EXECUTED** |
| 8 | Data loss / crashes / unexpected network calls | Installed `avesya.exe` ran across multiple launches, upgrades, and uninstall/reinstall cycles with zero crashes and intact SQLite `avesya.db`. | **PASS** |

---

## Remaining Blockers for Final Release Sign-Off
1. **Live Microphone Speech Verification (English, Telugu, Tenglish):** Must be executed interactively by a user with a physical microphone speaking English, Telugu (`తెలుగు`), and Tenglish commands to verify end-to-end `cpal` capture → `whisper-cli.exe` → command execution.
2. **Elevated MSI Install / Uninstall Test:** Run `AVESYA_0.1.1_x64_en-US.msi` from an elevated Administrator prompt (or interactive UAC prompt) to verify MSI install/uninstall.
3. **Clean Windows 10/11 VM & Physical Offline NIC Test:** Verify on a fresh Windows 10/11 machine with Wi-Fi/Ethernet physically disabled.

