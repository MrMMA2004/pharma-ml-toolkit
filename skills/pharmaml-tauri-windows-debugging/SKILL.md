---
name: pharmaml-tauri-windows-debugging
description: Debug the PharmaML Desktop Studio on Windows (Tauri 2 shell, Python sidecar, installer) — reproduce on the real surface, respect the unsigned-driver and no-force-push rules, and keep the Windows acceptance state honest.
---

# Skill: pharmaml-tauri-windows-debugging

Project-specific skill for the **Desktop Studio surface on Windows**
(the Tauri 2 shell bundling the Python sidecar and the Windows
installer). Written from the standing Windows acceptance lanes of
parts 1-29 (see `pharma-ml-toolkit/docs/RELEASE_READINESS.md`).

## Triggers

- Windows-specific defects: the sidecar fails to start on Windows,
  paths/encoding break, the window renders blank, the installer or
  smoke lane fails.
- The Windows Install Smoke CI lane reports a failure.
- Tauri capability/permission questions (shell, fs, dialog scopes).
- Planning work on the installer, packaging, or upgrade path.

## Non-triggers

- Pure web-console behavior reproducible in the browser (→ the react
  lane skills; `agent-browser` for E2E).
- CPU temperature telemetry (→ `pharmaml-hardware-telemetry`), though
  the desktop surface is its carrier.

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/src-tauri/` — the Tauri config, capabilities,
   and the sidecar wiring (capabilities are the permission surface —
   read them before touching any window/FS/dialog code).
2. `pharma-ml-toolkit/packaging/windows/` — the installer
   requirements and PyInstaller hooks (the packaged sidecar is NOT
   the venv sidecar — regressions here do not reproduce locally).
3. The Windows lanes in `.github/workflows/` (the install smoke +
   the windows pipeline) — read the failing lane's log before
   theorizing.
4. `pharma-ml-toolkit/docs/RELEASE_READINESS.md` — what Windows
   acceptance is already stated as outstanding (never re-claim it).

## Step-by-step workflow

1. **Fetch the failing lane's receipt first** (CI logs are the
   authoritative evidence; never diagnose from memory).
2. **Separate the surface**: reproduce in the web console → if the
   bug is web-only, fix it there; only desktop-shell/sidecar/
   installer defects ride this skill.
3. **Reproduce locally where possible** (the sidecar can run
   outside the shell); for shell-only behavior, use the smallest
   Tauri command/capability change that exhibits it.
4. **Pin with a failing test** (python-side: the pytest battery;
   shell-side: the smoke lane assertion), fix, re-run green.
5. **Record the acceptance state honestly**: if real Windows
   hardware is unavailable, the exact outstanding acceptance test
   is stated in the worklog/audit — no green claim without a live
   receipt.

## Safety constraints

- **Unsigned-driver rule**: LibreHardwareMonitor/OpenHardwareMonitor
  are excluded from the desktop build (their kernel drivers are
  unsigned); telemetry falls back to WMI/psutil — never bundle them.
- Never weaken Tauri capabilities to make a feature "work" — widen
  scopes only per documented need.
- Never force-push, bypass branch protection, or ship an installer
  without the smoke lane green.
- Preserve local-first/offline behavior and origin checks.

## Tests

- The Windows lanes of CI (install smoke + the pipeline) at the tip
  push.
- The packaged-sidecar tests in `pharma-ml-toolkit/packaging/` where
  applicable.
- The api/engine batteries when the defect touches the sidecar
  contract.

## Deliverables

Dated diagnosis note (worklog row + audit addendum where an audit
doc exists), the CI lane receipts (fetched, not predicted), the
outstanding-acceptance statement.

## Links

- Tauri 2: https://v2.tauri.app/
- Tauri capabilities:
  https://v2.tauri.app/security/capabilities/
- GitHub Actions:
  https://docs.github.com/actions
- Protected branches:
  https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches

## Limitations

- No Windows hardware in this sandbox: desktop GUI acceptance stays
  an explicitly-stated outstanding lane; CI lanes are the evidence
  substitute for installer behavior.
- The web console is the separately-maintained surface — a fix
  there does not auto-fix the desktop shell.

## Escalation rules

- If a required fix is blocked by branch protection or CI
  permissions, report the exact blocker — never weaken controls.
- Installer-breaking changes (PyInstaller hook version bumps,
  dependency major bumps) need the full windows battery + an owner
  note before merge.
