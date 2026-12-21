#requires -Version 5.1
<#
.SYNOPSIS
Controlled check/update procedure for pinned upstream Skills.
.DESCRIPTION
Runs validation before and after. Default is local check only (no network).
Use -Fetch to verify the pinned upstream commit in a temp folder.
Use -Apply -UpstreamDir <path> to copy reviewed NEW skills only; existing
pinned trees are never overwritten automatically.
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("superpowers", "ecc")]
    [string]$Target,
    [switch]$Fetch,
    [switch]$Apply,
    [string]$UpstreamDir = "",
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot)
)
$ErrorActionPreference = "Stop"
$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) { $python = Get-Command python3 -ErrorAction SilentlyContinue }
if (-not $python) { throw "Python 3.10+ is required but was not found." }
$argsList = @("scripts/update_skills.py", $Target)
if ($Fetch) { $argsList += "--fetch" }
if ($Apply) {
    $argsList += "--apply"
    if ([string]::IsNullOrWhiteSpace($UpstreamDir)) {
        throw "-Apply requires -UpstreamDir with a reviewed checkout at the pinned commit."
    }
    $argsList += @("--upstream-dir", $UpstreamDir)
}
Push-Location $RepoRoot
try {
    & $python.Source @argsList
    if ($LASTEXITCODE -ne 0) { throw "Skills update check failed." }
}
finally { Pop-Location }
