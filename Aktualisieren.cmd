@echo off
rem LLMwatcher: alle Quellen neu abrufen und web\data\watcher.json (+ App-Asset) neu erzeugen.
rem Rohdaten-Cache und optionaler AA-Schluessel liegen in %LOCALAPPDATA%\LLMwatcher (nicht in OneDrive).
cd /d "%~dp0"
node pipeline\build.mjs %*
if errorlevel 1 (echo Fehler beim Aktualisieren.& pause& exit /b 1)
node --test "pipeline/test/*.test.mjs"
pause

