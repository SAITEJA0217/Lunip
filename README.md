# LUNIP

**Your Voice. Your Intelligence. Your Control.**  
*LUNIP — Intelligent Desktop Agent • Intelligence, Within Reach.*  
*A product by InternLink*

- **L** — Learn
- **U** — Understand
- **N** — Navigate
- **I** — Interact
- **P** — Perform

LUNIP is an offline-first Windows 10/11 desktop AI assistant built with **Tauri 2**, **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Rust**, **SQLite**, and **Playwright**. It combines local wake-word detection, speech recognition, Windows desktop automation, and a 16-category natural-language router without requiring paid API keys or cloud LLMs.

---

## Features

- **Always-On `"Hey Luni"` Wake-Word (`v0.3.x`)**: In-process `sherpa-onnx` C-API streaming keyword spotter with CPAL 16 kHz mono audio capture, live RMS/peak telemetry, microphone device selection, mute/sleep handling, and collapsible Developer Diagnostics.
- **Continuous Voice Mode**: Energy-based VAD with silence segmentation, local `whisper-cli.exe` transcription, and automatic safe command execution.
- **Universal Intelligence & Question Answering (`v0.2.x`)**:
  - 16-category Question & Command Router (`GREETING`, `DATE_TIME`, `CALCULATION`, `GENERAL_KNOWLEDGE`, `EXPLANATION`, `TRANSLATION`, `TEXT_SUMMARIZATION`, `WEB_SEARCH`, `WEATHER`, `SYSTEM_INFORMATION`, `APPLICATION_COMMAND`, `FILE_OPERATION`, `AUTOMATION`, `REMINDER`, `FOLLOW_UP_QUESTION`, `UNKNOWN`).
  - Deterministic OS-clock Date/Time handler and safe Math/Unit/Equation evaluator.
  - Local Knowledge Base with conversational follow-up context.
  - Optional free Web Research (Wikipedia / DuckDuckGo) and live Weather (Open-Meteo) with source links.
  - Windows SAPI text-to-speech playback with Stop Speaking control.
- **Universal Windows Application Discovery**: Indexes Start Menu shortcuts (`.lnk`), `HKCU`/`HKLM`/`WOW6432Node` uninstall registries, and packaged/UWP apps into local SQLite with fuzzy/alias matching.
- **Compound Command Engine**: Parses multi-step natural-language commands (e.g., `"Open Chrome and search for AI news"`) and executes steps sequentially.
- **Browser Automation**: Local Playwright runner bridge for validated URLs and browser workflows.
- **Animated LUNI Companion & Floating Mode**: Interactive SVG/Framer Motion LUNI mascot with 9 agent states, cursor eye tracking, and compact always-on-top Floating Agent Mode.
- **Safety & Permissions**: Application allowlists, path validation, `allow` / `confirm` / `restrict` permission policies, and confirmation prompts for destructive operations.

---

## Supported Languages

- **English**
- **Telugu (తెలుగు)**
- **Tenglish** (Telugu + English mixed naturally)

*(Speech recognition quality depends on the installed local Whisper.cpp GGML model.)*

---

## Architecture

```text
Lunip/
├── apps/
│   └── desktop/            # Tauri 2 + React + Vite desktop app & Rust backend (src-tauri/)
├── packages/
│   ├── core/               # Intent engine, compound parser, question router, web research
│   ├── automation-engine/  # Sequential workflow executor
│   ├── voice-engine/       # Voice session helpers
│   ├── permissions/        # Permission policy & safety checks
│   ├── local-storage/      # SQLite schema & persistence helpers
│   ├── integrations/       # Browser (Playwright), filesystem, system, Windows integrations
│   └── shared/             # Shared TypeScript types & IPC contracts
├── scripts/                # Model & wake-word setup scripts (setup-models.ps1, setup-wakeword.ps1)
├── tests/                  # Unit, integration, security, and e2e tests (Vitest)
└── docs/                   # Architecture, QA reports, benchmarks, security & installation docs
```

---

## Technology Stack

- **Desktop Framework**: Tauri 2 (Rust)
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Framer Motion
- **Voice & Audio**: `sherpa-onnx` C-API (in-process KWS), `whisper.cpp` (`whisper-cli.exe`), `cpal` (Windows microphone capture), Windows SAPI (TTS)
- **Database**: SQLite (`rusqlite` / local storage)
- **Browser Automation**: Playwright
- **Testing**: Vitest, Cargo test

---

## Installation Instructions

### Option A: Windows Installer
Run the generated NSIS installer (`LUNIP_<version>_x64-setup.exe`) on Windows 10 or Windows 11.

### Option B: Local Speech & Wake-Word Models
1. **Whisper.cpp Speech Model** (for voice command transcription):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/setup-models.ps1 -Model ggml-base
   ```
   Place `whisper-cli.exe` from the official `whisper.cpp` Windows release in `data/models/` (or `%APPDATA%\com.avesya.desktop\models\`).
2. **Sherpa-ONNX Wake-Word Model** (for `"Hey Luni"` detection):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/setup-wakeword.ps1
   ```

---

## Development Setup

### Prerequisites (Windows 10 / 11)
- **Node.js** 20+ and **pnpm** 9+
- **Rust** (`rustup` `stable-x86_64-pc-windows-msvc`)
- **Visual Studio 2022 Build Tools** (Desktop development with C++)
- **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11)

### Run in Development Mode
```powershell
pnpm install
pnpm --filter @avesya/desktop tauri dev
```

---

## Build Instructions

### Frontend & Workspace Packages
```powershell
pnpm build
```

### Windows Production Installer (NSIS)
Run from a Visual Studio 2022 Developer Command Prompt (or with MSVC `cl.exe` in `PATH`):
```powershell
pnpm --filter @avesya/desktop tauri build --bundles nsis
```
The installer is output to `apps/desktop/src-tauri/target/release/bundle/nsis/`.

---

## Testing Instructions

```powershell
# TypeScript typecheck across workspace
pnpm typecheck

# Vitest unit, integration, and security suite
pnpm test

# Rust backend unit & diagnostic tests
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --offline
```

---

## Configuration & API Key Setup

- **No API keys are required.** LUNIP runs without OpenAI, Gemini, Claude, Ollama, or any paid cloud API.
- Optional online features (Web Research via Wikipedia/DuckDuckGo and Weather via Open-Meteo) use free public endpoints and require no user credentials.
- Settings, permissions, and discovered applications are stored locally in SQLite.

---

## Privacy & Security

- **Local-First Audio**: Wake-word detection (`sherpa-onnx`) and speech transcription (`whisper.cpp`) run locally on your PC; microphone audio is never uploaded to external servers.
- **No Arbitrary Shell Execution**: Voice transcripts are mapped strictly to recognized intents and allowlisted targets.
- **Destructive Action Confirmation**: File deletion, shutdown/lock, and restricted operations require explicit confirmation.
- **Zero Telemetry**: No analytics, accounts, or background tracking.

See [docs/SECURITY.md](docs/SECURITY.md) for more details.

---

## Roadmap

- Live physical microphone end-to-end tuning and noise-robustness testing across diverse hardware.
- Expanded Telugu and Tenglish intent/phrase coverage.
- Optional pluggable local LLM provider interface for offline open-ended reasoning.
- Additional multi-step desktop & browser workflow templates.

---

## License

Licensed under the [MIT License](LICENSE).
