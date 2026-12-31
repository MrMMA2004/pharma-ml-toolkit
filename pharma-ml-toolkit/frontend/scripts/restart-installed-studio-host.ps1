param(
  [Parameter(Mandatory = $true)][ValidateRange(1, 2147483647)][int]$HostPid,
  [Parameter(Mandatory = $true)][ValidateScript({ Test-Path -LiteralPath $_ -PathType Leaf })][string]$HostExe,
  [Parameter(Mandatory = $true)][ValidateScript({ Test-Path -LiteralPath $_ -PathType Container })][string]$WorkingDirectory,
  [Parameter(Mandatory = $true)][ValidateRange(1, 65535)][int]$CdpPort,
  [Parameter(Mandatory = $true)][string]$HostPidFile,
  [ValidateRange(30, 300)][int]$TimeoutSeconds = 180
)

$ErrorActionPreference = "Stop"
if ([string]::IsNullOrWhiteSpace($env:PHARMAML_STUDIO_DATA) -or
    -not (Test-Path -LiteralPath $env:PHARMAML_STUDIO_DATA -PathType Container)) {
  throw "The existing PHARMAML_STUDIO_DATA directory is missing; process restart must not silently create a new empty database."
}
if ([string]::IsNullOrWhiteSpace($env:WEBVIEW2_USER_DATA_FOLDER) -or
    -not (Test-Path -LiteralPath $env:WEBVIEW2_USER_DATA_FOLDER -PathType Container)) {
  throw "The existing WebView2 user-data directory is missing; process restart must reuse the same profile."
}
if ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -notmatch [regex]::Escape("--remote-debugging-port=$CdpPort")) {
  throw "The restarted host must inherit the same WebView2 CDP port."
}
$dataDirectory = [System.IO.Path]::GetFullPath($env:PHARMAML_STUDIO_DATA)
$webviewDirectory = [System.IO.Path]::GetFullPath($env:WEBVIEW2_USER_DATA_FOLDER)
$env:PHARMAML_STUDIO_DATA = $dataDirectory
$env:WEBVIEW2_USER_DATA_FOLDER = $webviewDirectory

function Test-TcpListener {
  param([int]$Port)
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $pending = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    if (-not $pending.AsyncWaitHandle.WaitOne(500)) { return $false }
    $client.EndConnect($pending)
    return $true
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Test-WebViewEndpoint {
  param([int]$Port)
  try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/json/version" -TimeoutSec 3 -UseBasicParsing -ErrorAction Stop
    return ($response.StatusCode -eq 200)
  } catch {
    return $false
  }
}

$old = Get-Process -Id $HostPid -ErrorAction Stop
$exePath = (Resolve-Path -LiteralPath $HostExe).Path
$oldProcessInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $HostPid" -ErrorAction Stop
if (-not $oldProcessInfo.ExecutablePath -or
    [System.IO.Path]::GetFullPath($oldProcessInfo.ExecutablePath) -ine $exePath) {
  throw "Refusing to restart PID $HostPid because its executable path does not match the candidate host."
}
$oldSidecarIds = @(Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
$closeRequested = $old.CloseMainWindow()
if (-not $closeRequested) {
  throw "The installed host did not accept the graceful close request (PID $HostPid)."
}
if (-not $old.WaitForExit($TimeoutSeconds * 1000)) {
  throw "The installed host did not exit within $TimeoutSeconds seconds after CloseMainWindow()."
}

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
do {
  $remaining = @(Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue)
  $remainingOld = @($remaining | Where-Object { $oldSidecarIds -contains $_.Id })
  if ($remainingOld.Count -eq 0 -and $remaining.Count -eq 0) { break }
  Start-Sleep -Milliseconds 500
} while ((Get-Date) -lt $deadline)
if (@(Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue).Count -gt 0) {
  throw "The original backend sidecar did not exit with the installed host; restart was refused."
}

$deadline = (Get-Date).AddSeconds(30)
while ((Get-Date) -lt $deadline -and (Test-TcpListener -Port $CdpPort)) {
  Start-Sleep -Milliseconds 500
}
if (Test-TcpListener -Port $CdpPort) {
  throw "The old WebView2 CDP listener on port $CdpPort remained active after host shutdown."
}

$workingPath = (Resolve-Path -LiteralPath $WorkingDirectory).Path
$newHost = Start-Process -FilePath $exePath -WorkingDirectory $workingPath -PassThru
$pidDirectory = Split-Path -Parent $HostPidFile
if ($pidDirectory) { New-Item -ItemType Directory -Force $pidDirectory | Out-Null }
[ordered]@{
  old_host_pid = $HostPid
  new_host_pid = $newHost.Id
  started_at = (Get-Date -Format o)
} | ConvertTo-Json -Compress | Set-Content -LiteralPath $HostPidFile
if ($newHost.Id -eq $HostPid) {
  throw "The restarted host unexpectedly reused the old process id."
}

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$backendSeen = $false
$cdpSeen = $false
while ((Get-Date) -lt $deadline) {
  $newHost.Refresh()
  if ($newHost.HasExited) {
    throw "The restarted installed host exited during startup with code $($newHost.ExitCode)."
  }
  $backendSeen = @(Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue).Count -gt 0
  $cdpSeen = Test-WebViewEndpoint -Port $CdpPort
  if ($backendSeen -and $cdpSeen) { break }
  Start-Sleep -Seconds 2
}
$newHost.Refresh()
if ($newHost.HasExited) {
  throw "The restarted installed host exited before readiness verification."
}
if (-not $backendSeen) {
  throw "The restarted installed host did not spawn pharmaml-backend within $TimeoutSeconds seconds."
}
if (-not $cdpSeen) {
  throw "The restarted installed WebView2 host did not expose CDP port $CdpPort within $TimeoutSeconds seconds."
}

$result = [ordered]@{
  old_host_pid = $HostPid
  new_host_pid = $newHost.Id
  old_host_exit_code = $old.ExitCode
  old_sidecar_pids = @($oldSidecarIds)
  backend_seen_after_restart = $backendSeen
  webview2_cdp_ready = $cdpSeen
  cdp_port = $CdpPort
  restarted_at = (Get-Date -Format o)
  persistent_data_directory_reused = $true
  persistent_data_directory = $dataDirectory
  webview2_user_data_directory_reused = $true
  webview2_user_data_directory = $webviewDirectory
  working_directory = $workingPath
}
Write-Output ($result | ConvertTo-Json -Compress -Depth 5)
