@echo off
rem Startet die Webseite lokal auf http://127.0.0.1:8765/ (nur dieser Rechner).
cd /d "%~dp0"
start "" http://127.0.0.1:8765/
node pipeline\vorschau.mjs web 8765
