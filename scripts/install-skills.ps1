#requires -Version 5.1
<#
.SYNOPSIS
Idempotent project-local PharmaML Skills installation and validation.
.DESCRIPTION
Runs the local Python adapter sync (writes .claude/skills real-file copies),
then validates the Skills ecosystem. Does not modify global agent installs.
#>
param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [switch]$SkipValidation
)
$ErrorActionPreference = "Stop"
$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) { $python = Get-Command python3 -ErrorAction SilentlyContinue }
if (-not $python) { throw "Python 3.10+ is required but was not found." }
Push-Location $RepoRoot
try {
    & $python.Source "scripts/install_skills.py"
    if ($LASTEXITCODE -ne 0) { throw "Skill adapter sync failed." }
    if (-not $SkipValidation) {
        & $python.Source "scripts/validate-skills.py"
        if ($LASTEXITCODE -ne 0) { throw "Skills validation failed." }
    }
    Write-Host "PharmaML Skills installation complete."
}
finally { Pop-Location }
