#requires -Version 5.1
<#
.SYNOPSIS
Controlled check/update procedure for pinned upstream Skills.
.DESCRIPTION
Runs validation before and after. Default is local check only (no network).
Use -Fetch to verify the pinned upstream commit in a temp folder.
Use -Apply with a reviewed checkout and commit metadata to REPLACE the pinned
tree, refresh its manifest, lock hashes, and provenance. On a failed
post-validation the previous files are restored.
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("superpowers", "ecc")]
    [string]$Target,
    [switch]$Fetch,
    [switch]$Apply,
    [string]$UpstreamDir = "",
    [string]$Ref = "",
    [string]$Version = "",
    [string]$CommitDate = "",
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
        throw "-Apply requires -UpstreamDir with a reviewed checkout at the new commit."
    }
    if ([string]::IsNullOrWhiteSpace($Ref)) {
        throw "-Apply requires -Ref with the reviewed full 40-character commit SHA."
    }
    $argsList += @("--upstream-dir", $UpstreamDir, "--ref", $Ref)
    if (-not [string]::IsNullOrWhiteSpace($Version)) { $argsList += @("--version", $Version) }
    if (-not [string]::IsNullOrWhiteSpace($CommitDate)) { $argsList += @("--commit-date", $CommitDate) }
}
Push-Location $RepoRoot
try {
    & $python.Source @argsList
    if ($LASTEXITCODE -ne 0) { throw "Skills update check failed." }
}
finally { Pop-Location }
