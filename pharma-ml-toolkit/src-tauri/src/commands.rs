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
//! * `save_artifact` — part25 Phase 8's download broker: the
//!   USER-initiated save-to-disk for one verified artifact.  The
//!   WebView still holds no filesystem or dialog capability (the
//!   capability file stays `core:default`); this command is the
//!   single privileged hop — it opens the platform save dialog (the
//!   `rfd` crate, the same native dialog backend Tauri's own plugin
//!   uses), pre-filled with the sanitized filename, and writes
//!   exactly the bytes the frontend already digest-verified.  A
//!   cancelled dialog answers `{saved: false, path: null}` — never an
//!   error — and a write failure surfaces the OS error verbatim.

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

/// The `save_artifact` answer (part25 Phase 8): where the bytes
/// landed, or an honest `saved: false` for a cancelled dialog.
#[derive(serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub struct SaveArtifactOutcome {
    pub saved: bool,
    pub path: Option<String>,
    pub bytes_written: u64,
    /// part27 Phase 16 (r681) — REQ-36's read-back verification: the
    /// broker re-reads its own write from disk (`std::fs::read`) so
    /// the byte count the OS actually persisted is stated, never
    /// just assumed from the write's own success.  `None` when no
    /// write happened (the cancelled dialog) — never a fabricated
    /// parity.
    pub read_back_bytes: Option<u64>,
}

/// `invoke("save_artifact", { filename, bytes, extension })` — the
/// Phase-8 download broker, part30 Phase 5-trued.  `bytes` is the
/// artifact's byte array (the frontend fetched it through the
/// token-guarded download lane and verified the SHA-256 **and the
/// format signature** before invoking); `filename` is the sanitized
/// suggestion (the registry view's trusted name — never a
/// header-fabricated `.bin`); `extension` (optional, lowercase, the
/// frontend's trusted derivation) arms the native dialog's
/// format-specific file filter so a `csv` save offers `*.csv`, an
/// `xlsx` save offers `*.xlsx`.  The dialog + the one-file write run
/// on a blocking thread (`spawn_blocking` — the async command never
/// stalls the runtime or the window's event loop); a cancelled dialog
/// answers `{saved: false, path: null}`, never an error.
#[tauri::command]
pub async fn save_artifact(
    filename: String,
    bytes: Vec<u8>,
    extension: Option<String>,
) -> Result<SaveArtifactOutcome, String> {
    // defense in depth: the suggested name is a bare file name (no
    // path separators, no parent hops) even if a caller forgets the
    // client-side sanitize
    let suggestion: String = {
        let bare = filename
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or("artifact")
            .trim()
            .to_string();
        if bare.is_empty() { "artifact".to_string() } else { bare }
    };
    // defense in depth on the filter extension too: lowercase ascii
    // alphanumeric, at most 8 chars — a caller can never smuggle a
    // dialog filter glob or a separator through the trusted lane
    let filter_extension: Option<String> = extension
        .as_deref()
        .map(str::trim)
        .filter(|e| {
            !e.is_empty()
                && e.len() <= 8
                && e.chars().all(|c| c.is_ascii_alphanumeric())
        })
        .map(|e| e.to_ascii_lowercase());
    let prefill = suggestion.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new().set_file_name(&prefill);
        if let Some(ext) = filter_extension.as_deref() {
            // part30 Phase 5 — the native dialog's own format filter:
            // the trusted extension from the artifact's registry view
            // (the wrong-`.bin` class dies at the dialog itself — a
            // `csv` artifact can only be saved as `*.csv`)
            dialog = dialog.add_filter(&format!("{ext} file"), &[ext.to_string()]);
        }
        dialog.save_file()
    })
    .await
    .map_err(|err| format!("the save-dialog task failed: {err}"))?;
    let Some(path) = picked else {
        return Ok(SaveArtifactOutcome {
            saved: false,
            path: None,
            bytes_written: 0,
            // the honest absent answer rides the cancelled dialog too
            read_back_bytes: None,
        });
    };
    // rfd 0.15.4's sync `save_file()` returns `Option<PathBuf>` directly
    // (the FileHandle variant this call assumed never resolved on a
    // runner — the r418 code rode uncompiled until this release fire)
    std::fs::write(&path, &bytes)
        .map_err(|err| format!("writing {} failed: {err}", path.display()))?;
    // part27 Phase 16 (r681) — REQ-36: the post-write read-back
    // verification.  A "digest verified" message without a successful
    // destination write + read-back is insufficient per the phase's
    // own rule: the broker RE-READS the file it just wrote and states
    // the byte count the OS actually persisted (the frontend compares
    // it against `bytes_written`).  A failed read-back is an ERROR —
    // never a silently-claimed verified save.
    let read_back = std::fs::read(&path).map_err(|err| {
        format!(
            "the read-back verification of {} failed: {err}",
            path.display()
        )
    })?;
    Ok(SaveArtifactOutcome {
        saved: true,
        path: Some(path.display().to_string()),
        bytes_written: bytes.len() as u64,
        read_back_bytes: Some(read_back.len() as u64),
    })
}
