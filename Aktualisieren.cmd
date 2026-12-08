@echo off
rem LLM Radar: alle Quellen neu abrufen und web\data\radar.json (+ App-Asset) neu erzeugen.
rem Rohdaten-Cache und optionaler AA-Schluessel liegen in %LOCALAPPDATA%\LLMRadar (nicht in OneDrive).
cd /d "%~dp0"
node pipeline\build.mjs %*
if errorlevel 1 (echo Fehler beim Aktualisieren.& pause& exit /b 1)
node --test pipeline/test/pipeline.test.mjs pipeline/test/daten.test.mjs
pause
