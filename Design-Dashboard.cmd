@echo off
cd /d "%~dp0"
node pipeline\vorschau.mjs . 8766 design-dashboard.html --open
if errorlevel 1 pause
