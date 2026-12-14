# LLMwatcher - alles pruefen und die APK bauen (15.10.2026).
# Start am einfachsten per Doppelklick auf "Pruefen-und-Bauen.cmd".
# Nutzt das vorhandene build-android.ps1 (Werkzeuge unter
# %LOCALAPPDATA%\AndroidAppTools) und schreibt ein Protokoll nach
# Ergebnisse\build-log.txt.
#
# Ablauf: 1 Pakete laden (Internet) - 2 Code-Analyse - 3 automatische Tests
#         - 4 APK bauen und nach Ergebnisse\LLMwatcher-<Version>-android.apk kopieren.
# Bei einem Fehler wird abgebrochen; die Meldung steht im Protokoll.
#
# Standard: kleine ARM64-APK. -Universal baut zusaetzlich fuer ARMv7/x86_64.
# -OhneTests ueberspringt Schritt 3 (nur fuer schnelle Probebauten).
param([switch]$OhneTests, [switch]$Universal)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$build = Join-Path $root 'build-android.ps1'
$log = Join-Path $root 'Ergebnisse\build-log.txt'
Start-Transcript -Path $log -Force | Out-Null
$ok = $false
try {
    $line = Select-String -LiteralPath (Join-Path $root 'app-src\pubspec.yaml') -Pattern '^version: ([0-9.]+)\+(\d+)'
    if (!$line) { throw 'Version fehlt in app-src\pubspec.yaml.' }
    $version = $line.Matches[0].Groups[1].Value
    $versionCode = $line.Matches[0].Groups[2].Value
    Write-Host "LLMwatcher $version - $(Get-Date -Format 'dd.MM.yyyy HH:mm')"

    Write-Host '=== Schritt 1/4: Pakete laden ==='
    & $build -Mode PubGet | Out-Host
    Write-Host '=== Schritt 2/4: Code-Analyse ==='
    & $build -Mode Analyze | Out-Host
    if ($OhneTests) {
        Write-Host '=== Schritt 3/4: Tests UEBERSPRUNGEN (-OhneTests) ==='
    } else {
        Write-Host '=== Schritt 3/4: Automatische Tests ==='
        & $build -Mode Test | Out-Host
    }
    Write-Host '=== Schritt 4/4: APK bauen ==='
    # Kleinerer Dart-Code: Symbolnamen entfernen (--obfuscate) und die Debug-Symbole
    # ausserhalb der APK ablegen; sie liegen unter Ergebnisse\Symbole (nicht in Git)
    # und werden nur gebraucht, um Absturzprotokolle zu entschluesseln.
    $symbols = Join-Path $root "Ergebnisse\Symbole\LLMwatcher-$version+$versionCode"
    New-Item -ItemType Directory -Force -Path $symbols | Out-Null
    $size = @('--obfuscate', "--split-debug-info=$symbols")
    if ($Universal) {
        & $build -Mode BuildRelease -FlutterArgs $size | Out-Host
    } else {
        & $build -Mode BuildRelease -FlutterArgs ($size + @(
            '--target-platform=android-arm64',
            '--android-project-arg=disable-abi-filtering=true',
            '--android-project-arg=llmwatcher.arm64Only=true'
        )) | Out-Host
    }

    $apk = Join-Path $root 'app-src\build\app\outputs\flutter-apk\app-release.apk'
    if (!(Test-Path -LiteralPath $apk)) { throw "APK nicht gefunden: $apk" }
    $tools = Join-Path $env:LOCALAPPDATA 'AndroidAppTools'
    $buildTools = Get-ChildItem (Join-Path $tools 'android-sdk\build-tools') -Directory |
        Sort-Object Name | Select-Object -Last 1
    if (!$buildTools) { throw 'Android Build-Tools fehlen.' }
    $badging = & (Join-Path $buildTools.FullName 'aapt2.exe') dump badging $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK-Metadaten konnten nicht gelesen werden.' }
    if (-not ($badging -match ("versionCode='{0}' versionName='{1}'" -f $versionCode, [regex]::Escape($version)))) {
        throw 'APK-Version entspricht nicht der angeforderten Version.'
    }
    if (!$Universal -and -not ($badging -match "^native-code: 'arm64-v8a'\s*$")) {
        throw 'APK enthaelt nicht ausschliesslich ARM64.'
    }
    $suffix = if ($Universal) { 'android' } else { 'android-arm64' }
    $target = Join-Path $root "Ergebnisse\LLMwatcher-$version-$suffix.apk"
    Copy-Item -LiteralPath $apk -Destination $target -Force
    $size = (Get-Item -LiteralPath $target).Length
    $hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
    Write-Host ''
    Write-Host "FERTIG: $target"
    Write-Host "Groesse: $size Bytes"
    Write-Host "SHA256: $hash"
    Write-Host 'Installation: APK aufs Handy kopieren und als Update ueber die bestehende App installieren (nicht deinstallieren).'
    $ok = $true
} catch {
    Write-Host ''
    Write-Host "FEHLER: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    Stop-Transcript | Out-Null
}
if ($ok) { exit 0 } else { exit 1 }
