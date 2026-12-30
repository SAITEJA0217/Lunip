# AVESYA Architecture

## Overview

AVESYA uses a local-first desktop architecture powered by **Tauri 2**:

1. **Frontend (`apps/desktop/src/`)**: React 19, TypeScript, Tailwind CSS, and Framer Motion rendering the dark-first interface (`#10151F` Midnight Navy, `#35C8BE` Signal Teal, `#F5F7FA` Cloud White, `#8491A5` Slate Grey).
2. **Command Pipeline (`@avesya/core`)**:
   - Input (Text or local Whisper.cpp transcript)
   - Text Normalization & Speech-Mistake Correction
   - Language Detection (`en`, `te`, `te-en`)
   - Rule-Based Intent Recognition & Entity Extraction
   - Security & Permission Validation (Rust + SQLite)
   - Native Windows / Filesystem / Browser Execution
   - Local SQLite Activity Logging & Optional Windows SAPI TTS Response
3. **Rust Backend (`apps/desktop/src-tauri/src/`)**:
   - `windows/`: Native Win32 APIs (`LockWorkStation`, `GetSystemPowerStatus`, CoreAudio `IAudioEndpointVolume`, GDI screenshot capture, `EnumWindows` / `PostMessageW`).
   - `services/database.rs`: Bundled SQLite (`rusqlite`) with 7 tables (`settings`, `command_history`, `applications`, `workflows`, `workflow_steps`, `permissions`, `activity_logs`).
   - `services/filesystem.rs`: Validated user-directory file operations.
   - `services/voice.rs`: `cpal` 16kHz mono WAV capture + local `whisper-cli.exe` execution + Windows SAPI TTS.
   - `security/`: Path validation, URL scheme filtering, application allowlist, and intent permission enforcement.
