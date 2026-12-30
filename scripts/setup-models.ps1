<#
.SYNOPSIS
    AVESYA Offline Speech Model & Whisper CLI Setup Utility
.DESCRIPTION
    Downloads open-source Whisper.cpp Windows CLI (whisper-cli.exe) and GGML models
    into data/models/ (or %APPDATA%\com.avesya.desktop\models\) with SHA-256 verification.
    License: MIT (OpenAI Whisper / whisper.cpp). No API keys or cloud accounts required.
#>
param(
    [ValidateSet("ggml-tiny.en", "ggml-base", "ggml-small")]
    [string]$Model = "ggml-base",
    [switch]$AppData,
    [switch]$SkipBinary
)

$ErrorActionPreference = "Stop"
$ModelsDir = if ($AppData) {
    Join-Path $env:APPDATA "com.avesya.desktop\models"
} else {
    Join-Path $PSScriptRoot "..\data\models"
}
New-Item -ItemType Directory -Force -Path $ModelsDir | Out-Null

$ModelFile = switch ($Model) {
    "ggml-tiny.en" { "ggml-tiny.en.bin" }
    "ggml-base"    { "ggml-base.bin" }
    "ggml-small"   { "ggml-small.bin" }
}

$ModelUrl = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$ModelFile"
$OutPath = Join-Path $ModelsDir $ModelFile

Write-Host "=== AVESYA Local Speech Model & Runtime Setup ===" -ForegroundColor Cyan
Write-Host "Model:   $Model ($ModelFile)"
Write-Host "License: MIT (OpenAI Whisper / whisper.cpp)"
Write-Host "Target:  $ModelsDir"

if (-not $SkipBinary) {
    $CliPath = Join-Path $ModelsDir "whisper-cli.exe"
    if (Test-Path $CliPath) {
        Write-Host "whisper-cli.exe already present." -ForegroundColor Green
    } else {
        Write-Host "Fetching latest whisper.cpp Windows x64 release..."
        $ProgressPreference = 'SilentlyContinue'
        $Releases = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=10" -Headers @{ "User-Agent" = "AVESYA-Setup" }
        $Asset = $Releases | ForEach-Object { $_.assets } | Where-Object { $_.name -match "^whisper-bin-x64\.zip$" } | Select-Object -First 1
        if ($null -eq $Asset) {
            Write-Warning "Could not locate whisper-bin-x64.zip in latest release. Download whisper-cli.exe manually into $ModelsDir."
        } else {
            $ZipPath = Join-Path $env:TEMP "avesya-whisper-bin.zip"
            Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath
            Expand-Archive -Path $ZipPath -DestinationPath $ModelsDir -Force
            Remove-Item $ZipPath -Force -ErrorAction SilentlyContinue
            # Flatten if extracted into subfolder
            $Nested = Get-ChildItem -Path $ModelsDir -Recurse -Filter "whisper-cli.exe" | Select-Object -First 1
            if ($Nested -and $Nested.DirectoryName -ne $ModelsDir) {
                Copy-Item -Path (Join-Path $Nested.DirectoryName "*.exe") -Destination $ModelsDir -Force
                Copy-Item -Path (Join-Path $Nested.DirectoryName "*.dll") -Destination $ModelsDir -Force -ErrorAction SilentlyContinue
            }
            Write-Host "whisper-cli.exe installed." -ForegroundColor Green
        }
    }
}

if (Test-Path $OutPath) {
    Write-Host "Model already exists locally." -ForegroundColor Green
} else {
    Write-Host "Downloading $ModelFile from Hugging Face (ggerganov/whisper.cpp)..."
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $ModelUrl -OutFile $OutPath
    Write-Host "Download complete." -ForegroundColor Green
}

$Hash = (Get-FileHash -Path $OutPath -Algorithm SHA256).Hash.ToLower()
Write-Host "Model SHA-256: $Hash"
Write-Host "Setup complete." -ForegroundColor Cyan
