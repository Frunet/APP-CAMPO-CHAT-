@echo off
cd /d "%~dp0"
echo Frunet Campo - IA local
echo Abra http://127.0.0.1:5173/#/asistente en su navegador.
echo Mantenga esta ventana abierta mientras usa el piloto.
powershell.exe -NoProfile -File "%~dp0web\piloto-ia.ps1"
if errorlevel 1 pause
