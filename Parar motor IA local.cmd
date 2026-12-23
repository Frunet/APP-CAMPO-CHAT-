@echo off
powershell.exe -NoProfile -File "%~dp0web\piloto-ia.ps1" -Parar
if errorlevel 1 pause
