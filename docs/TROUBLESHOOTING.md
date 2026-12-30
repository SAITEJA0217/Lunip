# Troubleshooting

- **`linker 'link.exe' not found` during Rust build**: Run from a Visual Studio 2022 Developer Command Prompt (`VsDevCmd.bat -arch=amd64`), or ensure C++ Build Tools are installed.
- **Voice transcription says `whisper-cli.exe not found`**: Download `whisper-cli.exe` from `whisper.cpp` releases and place it in `data/models/`, then run `scripts/setup-models.ps1`.
- **Application not launching**: Verify the app is installed in its standard Windows location and enabled in the SQLite `applications` allowlist.
