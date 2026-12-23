@echo off
powershell.exe -NoProfile -File "%~dp0web\piloto-ia.ps1" -SoloMotor
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "https://frunet.github.io/APP-CAMPO-CHAT-/#/ia"
