# Phase 11 audit — Windows desktop integration and installer (source-level re-verification)

**Window:** 2026-12-21 (the part30 four-phase window, this round's first phase)
**Directive boundary:** "don't release new exe and msi files" — no installer
builds, no tag dispatch, no exe/MSI ships this round. Everything below is
SOURCE-LEVEL verification plus the honest Windows-hardware boundary, per the
r730/r732 precedent class.
**Tree:** origin/main `aed5336b` (re-verified live this window: `git fetch`
+ ancestor proof + ff-reset; remote carries exactly one branch, `main` —
zero `arena/*` references to absorb).

## 1. The audit checklist vs the source

| Phase item | Source evidence (this window's live re-run) |
|---|---|
| Tauri capabilities/CSP | `src-tauri/capabilities/default.json` = `core:default` ONLY (no shell/FS/dialog passthrough); `tauri.conf.json` CSP: `default-src 'self'; connect-src ipc: http://ipc.localhost http://127.0.0.1:* ws://127.0.0.1:*; object-src 'none'; frame-ancestors 'none'`. Pinned by `tests/test_windows_pipeline.py::test_tauri_conf_ships_offline_webview2_and_the_loopback_csp` + `test_tauri_capability_is_least_privilege` (both green this window). |
| Origins | `security.rs::assert_loopback` refuses any non-127.0.0.1 handshake endpoint loudly at startup; backend side: `pharmaml/api/security.py` `TRUSTED_APP_ORIGINS` + loopback-only Host/Origin policy. Pinned by `tests/api/test_trusted_origins.py` (46-test set with `test_ws_origin.py` green this window, 4.88s). |
| Sidecar launch | `backend_manager.rs`: spawn with NO arguments (token generated inside the backend via `secrets.token_urlsafe(32)` — never argv/env), single `PHARMAML-READY {port,token,pid,version}` stdout line, field-validated + redacted parse failures (the session token never reaches an error surface), bounded startup timeout, stderr-only diagnostics. Pinned by `tests/api/test_backend_service.py` (green this window). |
| Session token | Memory-only in host (`TOKEN_HANDOFF_CONTRACT`); single handoff path handshake → Rust state → `backend_endpoint` IPC → frontend `configureBackend`. No argv, no env, no query string (REST), no persistence, no log. |
| Health probe | `src/pharmaml/api/routes/health.py` — `/api/v1/health` liveness + identity + dependency-chain validation; the frontend StartupGate's `wireAndVerify` consumes it. |
| WebSocket auth/lifecycle | `routes/events.py`: Origin/Referer gate BEFORE accept (present-but-untrusted → close 4403; browsers cannot omit/forge WS handshake Origin per RFC 6454/6455), then session-token gate (close 4401), heartbeat + graceful shutdown envelope (TestGracefulShutdownPush). |
| Filesystem scopes | WebView holds ZERO fs/dialog capability; the single privileged hop is `commands.rs::save_artifact` — the user-initiated one-file save broker with defense-in-depth bare-filename sanitize, extension filter validation (≤8 ASCII alphanumerics), `rfd` native dialog, write + REQ-36 read-back verification; cancelled dialog = honest `{saved:false}`. |
| Shutdown | `lib.rs` RunEvent::Exit → `terminate` (bounded graceful window → forced fallback); D-11 kill-on-close Job Object (Windows) owns the child when the host itself dies — no orphans. |

## 2. This window's live receipts

* `tests/api/test_backend_service.py` + `tests/test_uninstaller_policy.py` +
  `tests/test_startup_window_maximized.py` + `tests/test_windows_pipeline.py`
  — **68 passed in 8.14s** (the handshake wire contract, the uninstaller's
  user-data retention policy, the maximized window, the CSP/capability/Rust-host
  contract drift guards).
* `tests/api/test_ws_origin.py` + `tests/api/test_trusted_origins.py` —
  **46 passed in 4.88s** (the WS origin gate + the REST trusted-origin policy).
* `packaging/windows/packaging_validation.py --static` — **30/31 checks
  passed** (the one non-pass is the honest Linux-venv boundary: the
  Windows-only stack members `mordred/PySide6/pyqtgraph/qt-material/qdarkstyle/
  WMI/pywin32` are not importable in the Linux QA venv — by design; the
  Windows build host carries them from `installer-requirements.txt`).
* Uvicorn `access_log=False` in `api/server.py` re-verified — the WS token
  query parameter never lands in an access log line.
* User-data paths re-verified: `runtime/persistence.py` —
  `%LOCALAPPDATA%\PharmaML Studio` on Windows, XDG data home elsewhere;
  the uninstaller policy tests pin that user data survives upgrade/uninstall.

## 3. The honest no-Windows boundary (unchanged, per the directive)

The phase's own acceptance — "actual EXE and MSI pass clean Windows
acceptance; Linux CI alone is insufficient" — remains gated on real Windows
hardware this sandbox does not have. Under the no-installer directive:

* **No frozen sidecar smoke here** — `verify_sidecar.py` needs the Windows
  onedir; the CI `windows-*` lanes are the substitute (the workflow's
  documented order is pinned by `test_windows_release_workflow_walks_the_documented_order`).
* **No clean-install / first-launch / upgrade / repair / uninstall receipts** —
  the owner's physical checklist item, unchanged since r730/r732.
* **Defender/SmartScreen scan: INCONCLUSIVE** — no runner here; recorded as
  INCONCLUSIVE, never PASS, per the phase's own rule 7.
* The standing installers remain the **v1.2.298** release; v1.2.300 stays a
  source-only ship (the r732 precedent).

## 4. Verdict

Phase 11's source-level contract (capabilities, CSP, origins, sidecar
lifecycle, token custody, WS gates, fs scopes, shutdown, safe logs, user-data
retention policy, packaging static validation) is verified green on this
tree. The physical Windows acceptance remains honestly untested — the phase
stays open at the hardware boundary exactly as the directive demands it be
recorded, and no installer bytes were produced this round.
