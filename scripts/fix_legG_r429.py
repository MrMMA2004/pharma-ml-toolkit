#!/usr/bin/env python3
"""r429: the leg-G run-as child harness fix (the TENTH find of the
uninstaller-matrix saga) + admin-side ACL diagnostics.

Ride 9 (47538229355) verdict, from the child-diagnosis belt:
  child-error=Access is denied / UnauthorizedAccessException at the child's
  wait-loop Test-Path on the fresh standard user's own install root.
Fix: the probes ride a Probe-Safe wrapper (denials recorded to the result
file instead of crashing the child), the root's owner+ACL are captured
after the install (splits product-defect from harness-timing), and the
PARENT failure path now icacls's the child's profile dir from the admin
context so the next ride's verdict is decidable either way.
"""
import os
from pathlib import Path

WF = Path("/home/z/my-project/.github/workflows/uninstaller-matrix.yml")
s = WF.read_text()
orig = s

# EDIT A: the Probe-Safe helper + the tenth-find comment, inside the child's try
a_old = """              try {
              $ErrorActionPreference = "Stop"
              $root = Join-Path $env:LOCALAPPDATA "PharmaML Studio\""""
a_new = """              try {
              $ErrorActionPreference = "Stop"
              # the r429 tenth find (ride 9's diagnosis-belt verdict): the wait-loop
              # Test-Path probes threw UnauthorizedAccessException ("Access is denied")
              # on the fresh standard user's own install root -- the probes now ride a
              # safe wrapper that records every denial to the result file instead of
              # crashing the child, and the root's owner + ACL are captured after the
              # install so the next ride can split product-defect (the installer's dir
              # ACL denies the installing user) from harness-timing (a transient
              # profile-service state on the fresh user).
              $script:deniedCount = 0
              function Probe-Safe([string]$p) {
                try { Test-Path -LiteralPath $p } catch {
                  $script:deniedCount = $script:deniedCount + 1
                  if ($script:deniedCount -le 3) { ("probe-denied=" + (Get-Date -Format o) + " path=" + $p + " err=" + $_.Exception.Message) | Add-Content $ResultPath }
                  $false
                }
              }
              $root = Join-Path $env:LOCALAPPDATA "PharmaML Studio\""""
assert a_old in s, "EDIT A anchor missing"
s = s.replace(a_old, a_new)

# EDIT B: the install wait loop + install check go through Probe-Safe; ACL capture after
b_old = """              $deadline = (Get-Date).AddSeconds(300)
              while (-not (Test-Path (Join-Path $root "pharmaml-studio.exe")) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 5 }
              if (-not (Test-Path (Join-Path $root "pharmaml-studio.exe"))) { "install=false" | Add-Content $ResultPath; exit 1 }
              New-Item -ItemType Directory -Force (Join-Path $root "files") | Out-Null"""
b_new = """              $deadline = (Get-Date).AddSeconds(300)
              while (-not (Probe-Safe (Join-Path $root "pharmaml-studio.exe")) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 5 }
              ("probe-denied-total=$script:deniedCount") | Add-Content $ResultPath
              if (-not (Probe-Safe (Join-Path $root "pharmaml-studio.exe"))) { "install=false" | Add-Content $ResultPath; exit 1 }
              try {
                $acl = Get-Acl -LiteralPath $root
                ("root-owner=" + $acl.Owner) | Add-Content $ResultPath
                ("root-acl=" + (($acl.Access | ForEach-Object { "$($_.IdentityReference):$($_.FileSystemRights)" }) -join "; ")) | Add-Content $ResultPath
              } catch { ("root-acl-error=" + $_.Exception.Message) | Add-Content $ResultPath }
              New-Item -ItemType Directory -Force (Join-Path $root "files") | Out-Null"""
assert b_old in s, "EDIT B anchor missing"
s = s.replace(b_old, b_new)

# EDIT C: the post-uninstall wait loop goes through Probe-Safe
c_old = """              while ((Test-Path (Join-Path $root "pharmaml-studio.exe")) -and ((Get-Date) -lt $deadline)) { Start-Sleep -Seconds 5 }"""
c_new = """              while ((Probe-Safe (Join-Path $root "pharmaml-studio.exe")) -and ((Get-Date) -lt $deadline)) { Start-Sleep -Seconds 5 }"""
assert c_old in s, "EDIT C anchor missing"
s = s.replace(c_old, c_new)

# EDIT D: the final verdict probes go through Probe-Safe
d_old = """              "owned-home-gone=$(Test-Path $root)" | Add-Content $ResultPath
              "pharmaml-home-gone=$(Test-Path (Join-Path $env:USERPROFILE '.pharmaml'))" | Add-Content $ResultPath"""
d_new = """              "owned-home-gone=$(Probe-Safe $root)" | Add-Content $ResultPath
              "pharmaml-home-gone=$(Probe-Safe (Join-Path $env:USERPROFILE '.pharmaml'))" | Add-Content $ResultPath"""
assert d_old in s, "EDIT D anchor missing"
s = s.replace(d_old, d_new)

# EDIT E: the parent failure path captures the child root's ACL from the admin context
e_old = """            if ($p.ExitCode -ne 0) { Write-Host "::error::leg G: the run-as leg failed ($($p.ExitCode))"; Get-Content $resultPath -ErrorAction SilentlyContinue | Write-Host; exit 1 }"""
e_new = """            if ($p.ExitCode -ne 0) {
              Write-Host "::error::leg G: the run-as leg failed ($($p.ExitCode))"; Get-Content $resultPath -ErrorAction SilentlyContinue | Write-Host
              # the r429 tenth find's admin-side leg: the parent (admin) reads the child's
              # install root ACL directly, so the product-vs-harness verdict does not
              # depend on the child surviving its own probes
              $childRoot = "C:\\Users\\$uniUser\\AppData\\Local\\PharmaML Studio"
              if (Test-Path $childRoot) { Write-Host "leg-G diag: the child root ACL from the admin context:"; icacls $childRoot | Out-String | Write-Host }
              else { Write-Host "leg-G diag: the child root does not exist from the admin context: $childRoot" }
              exit 1 }"""
assert e_old in s, "EDIT E anchor missing"
s = s.replace(e_old, e_new)

assert s != orig
fd = os.open(WF, os.O_WRONLY | os.O_TRUNC)
os.write(fd, s.encode())
os.fsync(fd)
os.close(fd)
os.fsync(os.open(WF.parent, os.O_RDONLY))
print("edits applied; bytes:", len(s))
