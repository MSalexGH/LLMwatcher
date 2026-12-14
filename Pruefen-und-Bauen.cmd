@echo off
title LLMwatcher pruefen und bauen
echo LLMwatcher: Pakete laden, Analyse, Tests, APK bauen. Das dauert einige Minuten ...
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0pruefen-und-bauen.ps1" %*
echo.
echo Protokoll: "%~dp0Ergebnisse\build-log.txt"
pause
