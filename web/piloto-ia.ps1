# Iniciar desde PowerShell. No añade tareas al inicio de Windows.
param([switch]$SoloMotor,[switch]$Parar)
$ErrorActionPreference = 'Stop'
$base = Join-Path $env:LOCALAPPDATA 'FrunetIA'
$ollama = Join-Path $base 'ollama.exe'
$env:OLLAMA_HOST = '127.0.0.1:11543'
$env:OLLAMA_MODELS = Join-Path $base 'modelos'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_KEEP_ALIVE = '90s'
$env:OLLAMA_ORIGINS = 'http://127.0.0.1:5173'
$pidFile = Join-Path $base 'servidor.pid'
$pidPuente = Join-Path $base 'puente.pid'
$puente = Join-Path $PSScriptRoot 'puente-ia.mjs'
if ($Parar) {
  if(Test-Path $pidPuente){
    $proceso = Get-CimInstance Win32_Process -Filter ("ProcessId=" + [int](Get-Content $pidPuente))
    if ($proceso -and $proceso.Name -eq 'node.exe' -and $proceso.CommandLine.Contains($puente)) {Stop-Process -Id $proceso.ProcessId}
  }
  if(Test-Path $pidFile){
    $motor = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
    if($motor -and $motor.Path -eq $ollama){Stop-Process -Id $motor.Id}
  }
  return
}
if (!(Test-Path $ollama)) {throw 'No se encuentra el motor portátil de Frunet IA.'}
try {
  Invoke-RestMethod 'http://127.0.0.1:11543/api/version' -TimeoutSec 2 | Out-Null
} catch {
  $motor=Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $base 'motor.log')
  Set-Content -LiteralPath $pidFile -Value $motor.Id
  Start-Sleep -Seconds 3
  Invoke-RestMethod 'http://127.0.0.1:11543/api/version' -TimeoutSec 5
}
$cabeceras = @{Origin='https://frunet.github.io'}
$estado = 'http://127.0.0.1:11544/api/tags'
try {
  Invoke-RestMethod $estado -Headers $cabeceras -TimeoutSec 3 | Out-Null
} catch {
  $proceso = Start-Process -FilePath 'node.exe' -ArgumentList ('"'+$puente+'"') -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $base 'puente.log')
  Set-Content -LiteralPath $pidPuente -Value $proceso.Id
  Start-Sleep -Seconds 2
  Invoke-RestMethod $estado -Headers $cabeceras -TimeoutSec 5 | Out-Null
}
if (!$SoloMotor) {
  try {
    npm.cmd --prefix $PSScriptRoot run dev -- --host 127.0.0.1 --port 5173 --strictPort
  } finally {
    if ($motor -and !$motor.HasExited) { & $PSCommandPath -Parar }
  }
}
