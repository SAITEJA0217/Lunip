$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$destDir = Join-Path $env:APPDATA "com.avesya.desktop\models\wakeword"
New-Item -ItemType Directory -Force -Path $destDir | Out-Null

Write-Host "Installing sherpa-onnx Hey Luni Wake-Word Engine into $destDir ..."

# 1. Download sherpa-onnx Windows x64 shared library (in-process C-API DLL, zero subprocess overhead)
$sharedUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.10.30/sherpa-onnx-v1.10.30-win-x64-shared.tar.bz2"
$sharedZip = Join-Path $env:TEMP "sherpa-onnx-win-x64-shared.tar.bz2"
if (-not (Test-Path (Join-Path $destDir "sherpa-onnx-c-api.dll"))) {
    Write-Host "Downloading sherpa-onnx v1.10.30 Windows x64 shared C-API..."
    Invoke-WebRequest -Uri $sharedUrl -OutFile $sharedZip
    $extractTmp = Join-Path $env:TEMP "sherpa_shared_extract"
    Remove-Item -Recurse -Force $extractTmp -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force -Path $extractTmp | Out-Null
    tar -xjf $sharedZip -C $extractTmp
    Get-ChildItem -Path $extractTmp -Recurse -Include "sherpa-onnx-c-api.dll", "onnxruntime*.dll", "sherpa-onnx-keyword-spotter.exe" | ForEach-Object {
        Copy-Item $_.FullName -Destination $destDir -Force
    }
    Remove-Item -Recurse -Force $extractTmp, $sharedZip -ErrorAction SilentlyContinue
}

# 2. Download sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01 (Apache-2.0, ~14 MB)
$modelUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2"
$modelArchive = Join-Path $env:TEMP "sherpa-kws-model.tar.bz2"
if (-not (Test-Path (Join-Path $destDir "tokens.txt"))) {
    Write-Host "Downloading Zipformer English KWS model..."
    Invoke-WebRequest -Uri $modelUrl -OutFile $modelArchive
    $modelTmp = Join-Path $env:TEMP "sherpa_kws_extract"
    Remove-Item -Recurse -Force $modelTmp -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force -Path $modelTmp | Out-Null
    tar -xjf $modelArchive -C $modelTmp
    Get-ChildItem -Path $modelTmp -Recurse -Include "*.onnx", "tokens.txt" | ForEach-Object {
        if ($_.Name -notlike "*fp16*" -and $_.Name -notlike "*int8*") {
            Copy-Item $_.FullName -Destination $destDir -Force
        }
    }
    if (-not (Get-ChildItem -Path $destDir -Filter "encoder*.onnx")) {
        Get-ChildItem -Path $modelTmp -Recurse -Filter "*.onnx" | ForEach-Object {
            Copy-Item $_.FullName -Destination $destDir -Force
        }
    }
    Remove-Item -Recurse -Force $modelTmp, $modelArchive -ErrorAction SilentlyContinue
}

# 3. Write verified Zipformer BPE tokens for "Hey Luni" and pronunciation variants
$kwContent = @"
▁HE Y ▁ LU N I @HEY_LUNI
▁HE Y ▁ LU NE @HEY_LUNI
▁HE Y ▁ LU N Y @HEY_LUNI
▁HE Y ▁ L U N I @HEY_LUNI
▁HE Y ▁LO O N I @HEY_LUNI
▁HE Y ▁LO O N Y @HEY_LUNI
▁HE Y ▁LO O NE @HEY_LUNI
▁HE Y ▁LO O N E @HEY_LUNI
▁HE Y ▁ LO O N Y @HEY_LUNI
▁HE Y ▁ LO O NE @HEY_LUNI
"@
[System.IO.File]::WriteAllText((Join-Path $destDir "keywords.txt"), $kwContent, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Done! Wake-word assets installed in $destDir"
Get-ChildItem $destDir | Select-Object Name, Length
