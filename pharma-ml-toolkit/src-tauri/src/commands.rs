//! The minimal IPC command surface (part11 §9.1: "Minimal IPC
//! commands" — the protected bridge set the frontend needs, and
//! nothing else: no filesystem passthrough, no shell, no scientific
//! operations — those ride the backend's own REST/WS surface — §9.2's
//! rule).  Two commands, both thin:
//!
//! * `backend_endpoint` — the §14.1 step-11 bridge: the frontend's
//!   typed clients (`configureBackend`) receive the loopback base URL
//!   and the per-startup session token.
//! * `backend_restart` — part22 §7.3's D-12 lane: the StartupGate
//!   Retry button's USER-initiated controlled restart.  After a
//!   post-startup backend crash the old endpoint is dead — re-acquiring
//!   it can never succeed; the restart respawns the sidecar through
//!   the same tested spawn+handshake path under the supervisor lock
//!   (terminate-then-spawn: no duplicate processes, no auto-restart
//!   loops, every restart traces to a user click).

use tauri::{AppHandle, State};

use crate::backend_manager::{restart, BackendEndpoint, SharedBackend};

/// `invoke("backend_endpoint")` — the §14.1 step-11 bridge.
#[tauri::command]
pub fn backend_endpoint(
    backend: State<'_, SharedBackend>,
) -> Result<BackendEndpoint, String> {
    let guard = backend.lock().map_err(|_| {
        String::from(
            "the backend supervisor lock is poisoned — the host state is \
             inconsistent; relaunch the application",
        )
    })?;
    guard.as_ref().map(|handle| handle.endpoint()).ok_or_else(|| {
        String::from(
            "no backend is supervised — a restart is in flight or the last \
             respawn failed; retry through backend_restart",
        )
    })
}

/// `invoke("backend_restart")` — the D-12 controlled restart: the
/// supervised sidecar is terminated (bounded graceful window, then the
/// documented forced fallback) and respawned through the same tested
/// spawn+handshake path; the fresh endpoint + session token return
/// exactly as `backend_endpoint` delivers them, so the frontend's
/// steps 10-12 (wire clients -> verify health -> open the event
/// stream) re-run against the live backend, never a stale endpoint.
#[tauri::command]
pub fn backend_restart(
    app: AppHandle,
    backend: State<'_, SharedBackend>,
) -> Result<BackendEndpoint, String> {
    restart(&app, &backend)
}
