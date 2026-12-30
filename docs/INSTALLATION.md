# Installation & Build Guide

## Prerequisites (Windows 10 / 11)
- **Node.js** 20+ and **pnpm** 9+
- **Rust** (`rustup` stable-x86_64-pc-windows-msvc)
- **Visual Studio 2022 Build Tools** (Desktop development with C++)
- **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11)

## Development Setup
```powershell
pnpm install
pnpm test
pnpm --filter @avesya/desktop tauri dev
```

## Offline Speech Model Setup (Optional for Voice Input)
Run the local model setup script to download open-source Whisper.cpp models (MIT License):
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-models.ps1 -Model ggml-base
```
Place `whisper-cli.exe` from the official `whisper.cpp` Windows release into `data/models/`.

## Production Build & Windows Installer
```powershell
pnpm --filter @avesya/desktop tauri build
```
Installers are generated in `apps/desktop/src-tauri/target/release/bundle/` (`.exe` NSIS and `.msi`).
To uninstall, use **Windows Settings → Apps → Installed apps → AVESYA → Uninstall**.
