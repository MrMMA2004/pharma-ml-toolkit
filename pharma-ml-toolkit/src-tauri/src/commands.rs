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


// Narrow, user-initiated Vina log-folder picker. No caller-supplied path
// or general filesystem access is exposed to the WebView.
const VINA_SCAN_MAX_DEPTH: usize = 12;
const VINA_SCAN_MAX_ENTRIES: usize = 10_000;
const VINA_SCAN_MAX_FILES: usize = 500;
const VINA_SCAN_MAX_FILE_BYTES: usize = 4 * 1024 * 1024;
const VINA_SCAN_MAX_TOTAL_BYTES: usize = 32 * 1024 * 1024;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VinaFolderLogFile {
    pub relative_path: String,
    pub byte_length: usize,
    pub content: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VinaFolderScanOutcome {
    pub selected: bool,
    pub root_label: Option<String>,
    pub scanned_entries: usize,
    pub log_count: usize,
    pub skipped_links: usize,
    pub total_bytes: usize,
    pub files: Vec<VinaFolderLogFile>,
}

fn is_link_or_reparse(metadata: &std::fs::Metadata) -> bool {
    if metadata.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // FILE_ATTRIBUTE_REPARSE_POINT also rejects junctions.
        return metadata.file_attributes() & 0x0000_0400 != 0;
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn read_vina_log_without_following_links(path: &std::path::Path) -> Result<Vec<u8>, String> {
    use std::io::Read;
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        // FILE_FLAG_OPEN_REPARSE_POINT prevents opening the reparse target.
        options.custom_flags(0x0020_0000);
    }
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(0x0002_0000); // O_NOFOLLOW
    }
    #[cfg(target_os = "macos")]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(0x0000_0100); // O_NOFOLLOW
    }
    let mut file = options.open(path)
        .map_err(|error| format!("opening a Vina log failed: {error}"))?;
    let metadata = file.metadata()
        .map_err(|error| format!("reading Vina log metadata failed: {error}"))?;
    if !metadata.is_file() || is_link_or_reparse(&metadata) {
        return Err("a selected Vina log is not a regular, non-reparse file".to_string());
    }
    if metadata.len() > VINA_SCAN_MAX_FILE_BYTES as u64 {
        return Err(format!("a Vina log exceeds the {} MiB per-file limit", VINA_SCAN_MAX_FILE_BYTES / (1024 * 1024)));
    }
    let mut bytes = Vec::with_capacity(metadata.len() as usize);
    file.take(VINA_SCAN_MAX_FILE_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("reading a Vina log failed: {error}"))?;
    if bytes.len() > VINA_SCAN_MAX_FILE_BYTES {
        return Err("a Vina log grew beyond the per-file size limit while being read".to_string());
    }
    Ok(bytes)
}

fn scan_vina_log_folder(selected_root: &std::path::Path) -> Result<VinaFolderScanOutcome, String> {
    use std::path::{Component, PathBuf};

    let root = selected_root.canonicalize()
        .map_err(|error| format!("the selected folder could not be resolved: {error}"))?;
    if !root.is_dir() {
        return Err("the selected Vina scan root is not a directory".to_string());
    }
    let root_label = root.file_name()
        .and_then(|value| value.to_str())
        .filter(|value| !value.is_empty())
        .unwrap_or("selected folder")
        .to_string();

    let mut pending: Vec<(PathBuf, usize)> = vec![(root.clone(), 0)];
    let mut files: Vec<VinaFolderLogFile> = Vec::new();
    let mut scanned_entries = 0usize;
    let mut skipped_links = 0usize;
    let mut total_bytes = 0usize;

    while let Some((directory, depth)) = pending.pop() {
        let read_dir = std::fs::read_dir(&directory)
            .map_err(|error| format!("cannot enumerate a folder inside the selected root: {error}"))?;
        let mut children = read_dir.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("a folder entry could not be read: {error}"))?;
        children.sort_by_key(|entry| entry.file_name());

        for entry in children {
            scanned_entries += 1;
            if scanned_entries > VINA_SCAN_MAX_ENTRIES {
                return Err(format!("the selected folder exceeds the {}-entry scan limit; choose a narrower folder", VINA_SCAN_MAX_ENTRIES));
            }
            let path = entry.path();
            let metadata = std::fs::symlink_metadata(&path)
                .map_err(|error| format!("cannot inspect a selected folder entry: {error}"))?;
            if is_link_or_reparse(&metadata) {
                skipped_links += 1;
                continue;
            }

            if metadata.is_dir() {
                if depth >= VINA_SCAN_MAX_DEPTH {
                    return Err(format!("the selected folder exceeds the maximum recursion depth of {}", VINA_SCAN_MAX_DEPTH));
                }
                let canonical = path.canonicalize()
                    .map_err(|error| format!("cannot resolve a subfolder inside the selected root: {error}"))?;
                if !canonical.starts_with(&root) {
                    return Err("a subfolder resolved outside the user-selected root".to_string());
                }
                pending.push((canonical, depth + 1));
                continue;
            }
            if !metadata.is_file() {
                continue;
            }
            let extension = path.extension()
                .and_then(|value| value.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if extension != "log" && extension != "txt" {
                continue;
            }

            let canonical = path.canonicalize()
                .map_err(|error| format!("cannot resolve a Vina log inside the selected root: {error}"))?;
            if !canonical.starts_with(&root) {
                return Err("a Vina log resolved outside the user-selected root".to_string());
            }
            if files.len() >= VINA_SCAN_MAX_FILES {
                return Err(format!("the selected folder contains more than {} Vina logs; choose a narrower folder", VINA_SCAN_MAX_FILES));
            }
            let relative = canonical.strip_prefix(&root)
                .map_err(|_| "a Vina log is outside the selected root".to_string())?;
            if relative.components().any(|component| !matches!(component, Component::Normal(_))) {
                return Err("a Vina log has an unsafe relative path".to_string());
            }
            let relative_path = relative.to_string_lossy().replace('\\', "/");
            let bytes = read_vina_log_without_following_links(&canonical)?;
            total_bytes = total_bytes.checked_add(bytes.len())
                .ok_or_else(|| "the Vina log byte count overflowed".to_string())?;
            if total_bytes > VINA_SCAN_MAX_TOTAL_BYTES {
                return Err(format!("Vina log contents exceed the {} MiB total transfer limit", VINA_SCAN_MAX_TOTAL_BYTES / (1024 * 1024)));
            }
            let content = String::from_utf8(bytes)
                .map_err(|_| format!("Vina log {relative_path:?} is not valid UTF-8 text"))?;
            files.push(VinaFolderLogFile {
                relative_path,
                byte_length: content.len(),
                content,
            });
        }
    }

    files.sort_by(|left, right| left.relative_path.cmp(&right.relative_path));
    Ok(VinaFolderScanOutcome {
        selected: true,
        root_label: Some(root_label),
        scanned_entries,
        log_count: files.len(),
        skipped_links,
        total_bytes,
        files,
    })
}

#[tauri::command]
pub async fn pick_vina_folder_logs() -> Result<VinaFolderScanOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let selected = rfd::FileDialog::new()
            .set_title("Select a folder containing AutoDock Vina logs")
            .pick_folder();
        let Some(root) = selected else {
            return Ok(VinaFolderScanOutcome {
                selected: false,
                root_label: None,
                scanned_entries: 0,
                log_count: 0,
                skipped_links: 0,
                total_bytes: 0,
                files: Vec::new(),
            });
        };
        scan_vina_log_folder(&root)
    })
    .await
    .map_err(|error| format!("the Vina folder scan task failed: {error}"))?
}

#[cfg(test)]
mod vina_folder_scan_tests {
    use super::scan_vina_log_folder;
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn recursively_scans_only_log_and_txt_files_with_relative_paths() {
        let nonce = SystemTime::now().duration_since(UNIX_EPOCH)
            .expect("system clock").as_nanos();
        let root = std::env::temp_dir().join(format!("pharmaml-vina-scan-{nonce}"));
        let nested = root.join("run-01").join("replicate-a");
        fs::create_dir_all(&nested).expect("create nested Vina folder");
        fs::write(nested.join("vina.log"), "REMARK VINA RESULT: -8.2 0 0\n")
            .expect("write Vina log");
        fs::write(root.join("notes.txt"), "scan note\n").expect("write text note");
        fs::write(root.join("receptor.pdbqt"), "ATOM\n").expect("write unrelated structure");

        let scanned = scan_vina_log_folder(&root).expect("scan selected Vina folder");
        assert_eq!(scanned.log_count, 2);
        assert_eq!(scanned.files[0].relative_path, "notes.txt");
        assert_eq!(scanned.files[1].relative_path, "run-01/replicate-a/vina.log");
        assert_eq!(scanned.files[1].content, "REMARK VINA RESULT: -8.2 0 0\n");
        assert!(scanned.files.iter().all(|file| !file.relative_path.starts_with('/')));
        fs::remove_dir_all(&root).expect("remove temporary Vina folder");
    }
}
