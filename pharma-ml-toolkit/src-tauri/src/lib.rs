//! The PharmaML Studio Tauri 2 host (part11 Phase Four / §5.2).
//!
//! Responsibilities — exactly the §5.2 "Tauri 2 desktop host" list
//! and nothing else:
//!
//! * the desktop window + the offline WebView2 frontend load
//!   (frontendDist — the Vite-built static assets; no dev server,
//!   no remote URL in production);
//! * the Python backend sidecar lifecycle (`backend_manager.rs`:
//!   spawn -> PHARMAML-READY handshake -> supervision -> graceful
//!   termination);
//! * the three protected IPC bridges (`commands::backend_endpoint` +
//!   the user-initiated `commands::backend_restart` — part22's
//!   D-12 lane + the user-initiated `commands::save_artifact` —
//!   part25 Phase 8's one-file save broker) that hand the WebView
//!   the loopback endpoint, the session token, and the verified
//!   download lane;
//! * no scientific domain logic (§3: Python stays the science; Rust
//!   stays the host).

mod backend_manager;
mod commands;
mod security;

use std::sync::{Arc, Mutex};

use tauri::{AppHandle, RunEvent, Manager};

/// Locate, spawn, handshake and loopback-check the sidecar.  Kept as a
/// named helper so the startup failure dialog below catches every
/// failure mode (missing resource, spawn error, timeout, malformed
/// handshake, non-loopback endpoint) in one place.
fn start_backend(handle: &AppHandle) -> Result<backend_manager::BackendHandle, String> {
    let backend = backend_manager::spawn_backend(handle)?;
    // §15: the loopback assertion — the endpoint handed to the WebView
    // is 127.0.0.1-only or the host refuses to start.
    security::assert_loopback(&backend.endpoint())?;
    Ok(backend)
}

/// r753: the release build is `windows_subsystem = "windows"` — it has
/// no console, so a bare `Err` from setup exits silently and the user
/// only sees the window vanish.  Show the startup diagnostic in a
/// native error dialog before exiting, exactly as the frontend's
/// StartupGate does for post-startup failures.
fn report_startup_failure(error: &str) {
    eprintln!("[PharmaML Studio] startup failed: {error}");
    rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Error)
        .set_title("PharmaML Studio did not start")
        .set_description(error)
        .set_buttons(rfd::MessageButtons::Ok)
        .show();
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // §14.1's steps 4–10: locate the sidecar, spawn it, parse
            // the handshake — a startup failure is a LOUD setup error
            // with the full diagnostic in the message (§14.2: clear
            // startup error messages; the app exits rather than
            // showing a dead window with a silently-missing backend).
            let handle = app.handle().clone();
            let backend = match start_backend(&handle) {
                Ok(backend) => backend,
                Err(error) => {
                    report_startup_failure(&error);
                    return Err(error.into());
                }
            };

            app.manage(Arc::new(Mutex::new(Some(backend)))
                as backend_manager::SharedBackend);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::backend_endpoint,
            commands::backend_restart,
            commands::save_artifact,
            commands::pick_vina_folder_logs
        ])
        .build(tauri::generate_context!())
        .expect("the Tauri context builds (tauri.conf.json is validated by the workflow's schema step)")
        .run(|app, event| {
            // §14.3: on app exit the sidecar terminates through the
            // graceful window + forced fallback — never orphaned.
            // (And on a host CRASH the D-11 kill-on-close job owns
            // the kill: the kernel reaps the dying host's handles,
            // and the job close terminates the sidecar.)
            if let RunEvent::Exit = event {
                if let Some(shared) = app.try_state::<backend_manager::SharedBackend>() {
                    if let Ok(mut guard) = shared.lock() {
                        if let Some(backend) = guard.take() {
                            backend_manager::terminate(&backend);
                        }
                    }
                }
            }
        });
}
