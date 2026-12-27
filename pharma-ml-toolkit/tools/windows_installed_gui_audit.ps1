[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][string]$MsiPath,
    [Parameter(Mandatory = $true)][string]$NsisPath,
    [Parameter(Mandatory = $true)][string]$EvidenceDirectory
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $EvidenceDirectory | Out-Null
$MsiPath = (Resolve-Path $MsiPath).Path
$NsisPath = (Resolve-Path $NsisPath).Path
$EvidenceDirectory = (Resolve-Path $EvidenceDirectory).Path

function Invoke-PythonCheck {
    param([string[]]$PythonArguments, [string]$Description)
    $output = & python @PythonArguments 2>&1
    $exitCode = $LASTEXITCODE
    foreach ($line in $output) { Write-Host $line }
    if ($exitCode -ne 0) {
        throw "$Description failed with exit code $exitCode"
    }
}

function Test-InstalledPackage {
    param([string]$Label, [string]$Root)
    if (-not (Test-Path $Root)) { throw "$Label install directory missing: $Root" }

    $sidecar = Get-ChildItem -LiteralPath $Root -Recurse -Filter "pharmaml-backend.exe" -File |
        Select-Object -First 1
    if (-not $sidecar) { throw "$Label installed tree lacks pharmaml-backend.exe" }
    $sidecarDir = $sidecar.DirectoryName

    Invoke-PythonCheck @(
        "tools/backend_gui_installability_audit.py",
        "--installed", $sidecarDir,
        "--report", (Join-Path $EvidenceDirectory ($Label + "-installed-modules.json"))
    ) "$Label full backend module/resource inventory"

    Invoke-PythonCheck @("packaging/windows/verify_sidecar.py", $sidecarDir) "$Label live sidecar contract"
    Invoke-PythonCheck @("packaging/windows/frozen_feature_probe.py", "--dist", $sidecarDir) "$Label frozen feature matrix"

    $sidecarExe = Join-Path $sidecarDir "pharmaml-backend.exe"
    Invoke-PythonCheck @(
        "tools/runtime_probe.py",
        "--fail-on-5xx",
        "--sidecar",
        $sidecarExe
    ) "$Label full OpenAPI runtime probe (all declared operations)"
    $runtimeReport = Join-Path (Get-Location) "scratch/runtime_probe_report.json"
    if (Test-Path $runtimeReport) {
        Copy-Item -LiteralPath $runtimeReport -Destination (Join-Path $EvidenceDirectory ($Label + "-runtime-probe.json")) -Force
    }

    $hostExe = Get-ChildItem -LiteralPath $Root -Recurse -Filter "*.exe" -File |
        Where-Object {
            $_.Name -ne "pharmaml-backend.exe" -and
            $_.VersionInfo.ProductVersion -like ($Version + "*")
        } | Select-Object -First 1
    if (-not $hostExe) { throw "$Label installed Tauri host executable was not found" }

    $oldPids = @(Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
    $studioProcess = Start-Process -FilePath $hostExe.FullName -WorkingDirectory $Root -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    $backend = $null
    while ((Get-Date) -lt $deadline) {
        $studioProcess.Refresh()
        if ($studioProcess.HasExited) { throw "$Label host exited before backend startup: $($studioProcess.ExitCode)" }
        $backend = Get-Process -Name "pharmaml-backend" -ErrorAction SilentlyContinue |
            Where-Object { $_.Id -notin $oldPids } | Select-Object -First 1
        if ($backend) { break }
        Start-Sleep -Seconds 2
    }
    if (-not $backend) {
        Stop-Process -Id $studioProcess.Id -Force -ErrorAction SilentlyContinue
        throw "$Label host did not spawn a new pharmaml-backend process"
    }

    Add-Content (Join-Path $EvidenceDirectory "installed-gui-lifecycle.txt") "$Label host=$($studioProcess.Id) sidecar=$($backend.Id) root=$Root"
    Write-Host "$Label installed GUI launched: host PID $($studioProcess.Id), backend PID $($backend.Id)"

    $closeRequested = $studioProcess.CloseMainWindow()
    $closedWithinWindow = $studioProcess.WaitForExit(45000)
    if (-not $closeRequested -or -not $closedWithinWindow) {
        Stop-Process -Id $studioProcess.Id -Force -ErrorAction SilentlyContinue
        Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
        throw "$Label GUI did not close gracefully within 45 seconds"
    }

    $closeDeadline = (Get-Date).AddSeconds(30)
    while ((Get-Process -Id $backend.Id -ErrorAction SilentlyContinue) -and (Get-Date) -lt $closeDeadline) {
        Start-Sleep -Seconds 1
    }
    if (Get-Process -Id $backend.Id -ErrorAction SilentlyContinue) {
        Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
        throw "$Label GUI left an orphaned backend process"
    }
    Write-Host "$Label backend inventory, live contract, feature matrix, host launch, and graceful shutdown passed"
    return $sidecarDir
}

# MSI install -> installed backend audit -> host launch/lifecycle -> uninstall.
$msiLog = Join-Path $EvidenceDirectory "msi-install.log"
& msiexec.exe /i $MsiPath /qn /norestart /l*v $msiLog
if ($LASTEXITCODE -notin @(0, 3010)) { throw "MSI installation failed: $LASTEXITCODE" }
$msiRoot = Join-Path $env:ProgramFiles "PharmaML Studio"
$deadline = (Get-Date).AddSeconds(120)
while (-not (Test-Path $msiRoot) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
$msiSidecar = Test-InstalledPackage -Label "msi" -Root $msiRoot
& msiexec.exe /x $MsiPath /qn /norestart
if ($LASTEXITCODE -notin @(0, 1605, 3010)) { throw "MSI uninstall failed: $LASTEXITCODE" }
$deadline = (Get-Date).AddSeconds(120)
while ((Test-Path $msiRoot) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
if (Test-Path $msiRoot) { throw "MSI uninstall left the application directory behind" }

# NSIS install -> installed backend audit -> host launch/lifecycle -> uninstall.
$nsisProcess = Start-Process -FilePath $NsisPath -ArgumentList "/S" -Wait -PassThru
if ($nsisProcess.ExitCode -ne 0) { throw "NSIS installation failed: $($nsisProcess.ExitCode)" }
$nsisRoots = @(
    (Join-Path $env:LOCALAPPDATA "Programs/PharmaML Studio"),
    (Join-Path $env:LOCALAPPDATA "PharmaML Studio")
)
$nsisRoot = $nsisRoots | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $nsisRoot) { throw "NSIS install root not found below LocalAppData" }
$nsisSidecar = Test-InstalledPackage -Label "nsis" -Root $nsisRoot
$uninstaller = Join-Path $nsisRoot "uninstall.exe"
if (-not (Test-Path $uninstaller)) { throw "NSIS uninstall.exe is missing" }
$uninstallProcess = Start-Process -FilePath $uninstaller -ArgumentList "/S" -Wait -PassThru
if ($uninstallProcess.ExitCode -ne 0) { throw "NSIS uninstall failed: $($uninstallProcess.ExitCode)" }
$deadline = (Get-Date).AddSeconds(120)
while ((Test-Path $nsisRoot) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
if (Test-Path $nsisRoot) { throw "NSIS uninstall left the application directory behind" }

@{
    version = $Version
    msi = $MsiPath
    nsis = $NsisPath
    msiSidecarDirectory = $msiSidecar
    nsisSidecarDirectory = $nsisSidecar
    msiInstalledAndUninstalled = $true
    nsisInstalledAndUninstalled = $true
    backendInventoryAndRuntimeChecksPassed = $true
    generatedAtUtc = [DateTime]::UtcNow.ToString("o")
} | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $EvidenceDirectory "installed-gui-audit-summary.json")

Write-Host "INSTALLED MSI + NSIS AUDIT PASSED: full backend inventory, package assets, sidecar live contract, feature matrix, GUI launch, sidecar spawn, graceful exit, and uninstall"
