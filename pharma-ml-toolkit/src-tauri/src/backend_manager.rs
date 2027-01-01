//! The Python backend sidecar supervisor — part11 §14 (Phase Nine:
//! Local Backend Process Lifecycle) and §31.1 (the sidecar contract).
//!
//! The wire contract this module implements is NOT invented here: it
//! is the backend's own tested startup protocol
//! (`pharmaml.api.server`, pinned by `tests/api/test_backend_service.py`
//! — `TestStartupHandshake`):
//!
//! * the sidecar is spawned with NO arguments — the session token is
//!   generated inside the backend (`secrets.token_urlsafe(32)`), so
//!   no secret ever rides argv, the environment, or a log (§15);
//! * stdout carries exactly ONE machine-readable line:
//!   `PHARMAML-READY {"port":…,"token":…,"pid":…,"version":…}`;
//! * the backend binds loopback-only on a port-0 socket it owns
//!   itself (no check-then-bind race — §14.1);
//! * diagnostics go to stderr only — this supervisor pipes stderr
//!   through to the host's stderr, never mixing it with stdout;
//! * the backend's graceful shutdown publishes the shutdown envelope
//!   to connected WebSocket clients BEFORE the sockets close
//!   (`TestGracefulShutdownPush`); the host's `terminate` gives that
//!   path a bounded window, then forces termination as the
//!   documented fallback (§14.3's last step).
//!
//! Startup timeout, crash detection and a clear-termination policy
//! are the §14.2 requirements.  The AUTOMATIC restart policy stays
//! deliberately none — a silently respawning backend would hide real
//! failures, and §14.2's "clear startup error messages" wins over
//! silent retry.  part22 §7.3 (D-12) adds the one sanctioned restart
//! lane: USER-initiated only (the StartupGate Retry button → the
//! `backend_restart` IPC command), terminate-then-spawn under the
//! supervisor lock — at no instant do two sidecars live, and a
//! failed respawn leaves the slot empty for the next retry, never a
//! duplicate process.
//!
//! part22 §7.3 (D-11): on Windows the child is additionally assigned
//! to a kill-on-close Job Object — if the HOST itself crashes or is
//! force-terminated, the kernel takes the sidecar down when it reaps
//! the dying host's handles (see `mod job_object` below).
//!
//! part14 §3.3 hardening (the D-4/D-5 fixes):
//!
//! * a MALFORMED handshake line never reaches an error surface raw —
//!   the failure reason carries the serde error + the line's byte
//!   length only (the line may contain the session token, which must
//!   never leak into an exception, log, crash report, or UI message);
//! * the parsed handshake is field-validated before it reaches the
//!   endpoint bridge: a real bound port (never 0), the documented
//!   urlsafe token shape, a non-zero pid, and a numeric-semver
//!   version — every rejection redacted the same way.

use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::AppHandle;

/// The parsed `PHARMAML-READY` handshake line (§14.1's step 8).
#[derive(Clone, Debug, Deserialize)]
pub struct BackendReady {
    pub port: u16,
    pub token: String,
    pub pid: u32,
    pub version: String,
}

/// The endpoint + session token the frontend's typed REST/WS clients
/// consume (the `configureBackend` bridge — part11 §5.2).
#[derive(Clone, Debug, serde::Serialize)]
pub struct BackendEndpoint {
    /// e.g. `http://127.0.0.1:54127` — the handshake's actual port.
    pub base_url: String,
    /// The per-startup session token (memory-only; never persisted).
    pub token: String,
    /// The backend's reported version (displayed by the shell).
    pub version: String,
}

/// The supervised sidecar: the parsed endpoint + the live child.
pub struct BackendHandle {
    endpoint: BackendEndpoint,
    child: Mutex<Child>,
    /// D-11: the kill-on-close job owning the child (Windows only).
    /// The handle lives exactly as long as the child — dropped by
    /// `terminate` after the forced kill, or by the OS itself when
    /// the host dies (which IS the orphan-prevention signal).
    #[cfg(windows)]
    _job: Option<job_object::JobHandle>,
}

impl BackendHandle {
    /// The endpoint the one IPC command serves (commands.rs).
    pub fn endpoint(&self) -> BackendEndpoint {
        self.endpoint.clone()
    }
}

/// One supervised spawn attempt's outcome.
enum SpawnOutcome {
    Ready(Box<BackendHandle>),
    /// §14.2's startup timeout — a clear, bounded failure.
    TimedOut { reason: String },
    /// Spawn/handshake failure — a clear, immediate failure.
    Failed { reason: String },
}

/// The single machine-readable prefix the backend prints (§14.1).
const HANDSHAKE_PREFIX: &str = "PHARMAML-READY ";

/// part14 §3.3 (D-4) — the redacted parse-failure reason: the raw
/// handshake line NEVER appears (it may carry the session token);
/// only the serde error and the line's byte length do.
fn redacted_parse_failure(line_len: usize, error: serde_json::Error) -> String {
    format!(
        "the handshake line did not parse as the documented JSON \
         shape: {error} (a {line_len}-byte malformed line was received; \
         its raw contents are deliberately omitted — a session token \
         must never reach an error surface: part14 §3.3)"
    )
}

/// part14 §3.3 (D-5) — sanity-validate the parsed handshake before
/// its fields reach the endpoint bridge.  Every rejection is a
/// REDACTED, self-describing reason (never the raw line).
fn validate_handshake(ready: &BackendReady) -> Result<(), String> {
    // port: the backend binds port-0 itself and reports the ACTUAL
    // bound port — 0 means the report never happened.
    if ready.port == 0 {
        return Err(String::from(
            "the handshake reported port 0 — the backend must publish its \
             actually bound port, not the wildcard it requested",
        ));
    }
    // token: `secrets.token_urlsafe(32)` — 43 bytes of the urlsafe
    // alphabet [A-Za-z0-9_-].  Anything shorter, longer, or outside
    // that alphabet is not the documented token shape.
    let token = ready.token.as_str();
    let token_shape_ok = (16..=128).contains(&token.len())
        && token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    if !token_shape_ok {
        return Err(String::from(
            "the handshake token failed the documented shape check \
             (16..=128 bytes of the urlsafe alphabet) — the session token \
             is not presentable, refusing to bridge it",
        ));
    }
    // pid: 0 is not a real process on any supported host.
    if ready.pid == 0 {
        return Err(String::from(
            "the handshake reported pid 0 — not a real backend process",
        ));
    }
    // version: the backend prints `pharmaml.__version__` — a short
    // numeric-semver string (e.g. "1.2.240").
    let version = ready.version.as_str();
    if version.is_empty()
        || version.len() > 32
        || !version.starts_with(|c: char| c.is_ascii_digit())
    {
        return Err(String::from(
            "the handshake version failed the documented shape check \
             (a short numeric-semver string, e.g. 1.2.240) — refusing to \
             bridge it",
        ));
    }
    Ok(())
}

/// §14.2: a bounded startup timeout. The scientific stack imports
/// (torch/rdkit) can take tens of seconds cold — 180s is the honest
/// ceiling, surfaced as a clear error when exceeded.
const STARTUP_TIMEOUT: Duration = Duration::from_secs(180);

/// §14.3: the graceful-shutdown window before forced termination.
const GRACEFUL_WINDOW: Duration = Duration::from_secs(10);

/// Windows `CREATE_NO_WINDOW` — the console sidecar must never flash
/// a terminal window in the packaged desktop app.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// D-11 (part22 §7.3) — the orphaned-sidecar safety net.
///
/// The graceful-terminate path in `terminate` only runs on
/// `RunEvent::Exit` — a host CRASH or a force-kill of the host
/// process never reaches it, and before this module the sidecar
/// (plus its loopback port) survived the dead host as an orphan.
/// The Windows-prescribed fix is process supervision through a Job
/// Object carrying `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`: the kernel,
/// not the host, owns the kill order.  When the host dies for any
/// reason the OS closes every handle it held — including the job
/// handle — and that close IS the kill signal for every process in
/// the job (Microsoft Learn, "Job Objects": processes in a job with
/// this limit are terminated when the LAST job handle closes).
///
/// The host stays dependency-minimal (Cargo.toml's part11 §5.2 rule
/// — only the core crate): the four kernel32 entry points are
/// declared locally with their documented, ABI-stable signatures
/// instead of adding windows-sys as a new direct dependency.  The
/// struct below mirrors `JOBOBJECT_EXTENDED_LIMIT_INFORMATION`
/// field-for-field (`repr(C)`, fixed-width fields — the identical
/// layout MSVC produces; only `limit_flags` is ever set).
#[cfg(windows)]
mod job_object {
    use std::os::windows::io::{AsRawHandle, RawHandle};
    use std::process::Child;

    /// `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (winnt.h).
    const KILL_ON_JOB_CLOSE: u32 = 0x0000_2000;
    /// `JobObjectExtendedLimitInformation` (JOBOBJECTINFOCLASS).
    const EXTENDED_LIMIT_INFORMATION: i32 = 9;

    #[repr(C)]
    #[derive(Default)]
    struct IoCounters {
        read_operation_count: u64,
        write_operation_count: u64,
        other_operation_count: u64,
        read_transfer_count: u64,
        write_transfer_count: u64,
        other_transfer_count: u64,
    }

    #[repr(C)]
    #[derive(Default)]
    struct BasicLimitInformation {
        per_process_user_time_limit: i64,
        per_job_user_time_limit: i64,
        limit_flags: u32,
        minimum_working_set_size: usize,
        maximum_working_set_size: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    /// `IO_COUNTERS`-tail + the four SIZE_T memory fields — every
    /// field zeroed except `limit_flags` means "no limit" for each.
    #[repr(C)]
    #[derive(Default)]
    struct ExtendedLimitInformation {
        basic: BasicLimitInformation,
        io: IoCounters,
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateJobObjectW(
            attributes: *const core::ffi::c_void,
            name: *const u16,
        ) -> RawHandle;
        fn SetInformationJobObject(
            job: RawHandle,
            class: i32,
            info: *const core::ffi::c_void,
            len: u32,
        ) -> i32;
        fn AssignProcessToJobObject(job: RawHandle, process: RawHandle) -> i32;
        fn CloseHandle(handle: RawHandle) -> i32;
    }

    /// The owned job handle.  Dropping it closes the job — SAFE at
    /// every lifecycle point: while the child lives, the close is the
    /// kernel's kill order (the safety net firing); after the child
    /// died, the close is bookkeeping.
    pub(super) struct JobHandle(RawHandle);

    // SAFETY (r407, the runner-caught E0277): a Windows HANDLE is an
    // opaque kernel-object identifier, not a pointer into memory —
    // moving the value between threads cannot detach it from the
    // object it names (the kernel table is process-global).  Every
    // use of the handle is either inside `supervise` (before the
    // JobHandle value exists) or `Drop`'s `CloseHandle` — and the
    // JobHandle only ever lives inside `BackendHandle`, whose every
    // access goes through the `SharedBackend` mutex, so no aliased
    // use is possible.  `Send` + `Sync` are therefore sound here;
    // without them `Manager::manage`'s `Send + Sync + 'static` bound
    // (tauri 2.13) rejects the whole `SharedBackend` state.
    unsafe impl Send for JobHandle {}
    unsafe impl Sync for JobHandle {}

    /// Assign `child` to a fresh kill-on-close job.  Runs immediately
    /// after spawn, BEFORE the handshake wait — even a host crash
    /// during the 180s startup window cannot strand the sidecar.
    pub(super) fn supervise(child: &Child) -> Result<JobHandle, String> {
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return Err(format!(
                    "the kill-on-close job object did not create (kernel32: {})",
                    std::io::Error::last_os_error()
                ));
            }
            let mut info = ExtendedLimitInformation::default();
            info.basic.limit_flags = KILL_ON_JOB_CLOSE;
            if SetInformationJobObject(
                job,
                EXTENDED_LIMIT_INFORMATION,
                &info as *const ExtendedLimitInformation
                    as *const core::ffi::c_void,
                std::mem::size_of::<ExtendedLimitInformation>() as u32,
            ) == 0 {
                let error = std::io::Error::last_os_error();
                CloseHandle(job);
                return Err(format!(
                    "the job object rejected KILL_ON_JOB_CLOSE ({error})"
                ));
            }
            if AssignProcessToJobObject(job, child.as_raw_handle()) == 0 {
                let error = std::io::Error::last_os_error();
                CloseHandle(job);
                return Err(format!(
                    "the sidecar did not join the kill-on-close job ({error})"
                ));
            }
            Ok(JobHandle(job))
        }
    }

    impl Drop for JobHandle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CloseHandle(self.0) };
            }
        }
    }
}

/// Locate the frozen backend sidecar inside the packaged resources.
///
/// PyInstaller's onedir layout (pharmaml_backend.spec's `COLLECT`)
/// puts the executable at `<resources>/backend/pharmaml-backend/
/// pharmaml-backend.exe` with its `_internal` tree beside it — the
/// whole directory rides the installer through tauri.conf.json's
/// `bundle.resources`.
fn backend_exe(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|error| format!("the resource dir did not resolve: {error}"))?;
    let exe = resource_dir
        .join("backend")
        .join("pharmaml-backend")
        .join("pharmaml-backend.exe");
    if exe.is_file() {
        Ok(exe)
    } else {
        Err(format!(
            "the bundled backend sidecar is missing at {} — the installer's \
             resources/backend payload did not ship (part11_2 §5)",
            exe.display()
        ))
    }
}

/// Spawn the sidecar and wait for the handshake (§14.1's steps 6–10).
fn spawn_and_handshake(exe: &std::path::Path) -> SpawnOutcome {
    let mut command = Command::new(exe);
    // NO arguments: the session token is generated inside the backend
    // (never argv — §15).  stdout carries the handshake; stderr the
    // diagnostics — piped separately (§14.1's separation rule).
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            return SpawnOutcome::Failed {
                reason: format!("the backend sidecar did not spawn: {error}"),
            };
        }
    };

    // D-11: supervise the child from its first breath — the
    // kill-on-close job is assigned BEFORE the handshake wait so a
    // host crash during startup cannot strand the sidecar either.
    // An assignment failure is exotic (resource exhaustion; the
    // nested-job Windows 8+ path always succeeds) and the backend
    // itself works fine unsupervised, so the failure is a LOUD
    // stderr diagnostic — never a startup refusal (availability of
    // the scientific app wins; the warning is recorded honestly).
    #[cfg(windows)]
    let job = match job_object::supervise(&child) {
        Ok(job) => Some(job),
        Err(warning) => {
            eprintln!("[backend:supervisor] {warning}");
            None
        }
    };

    let stdout = child.stdout.take().expect("stdout is piped above");
    let stderr = child.stderr.take().expect("stderr is piped above");

    // stderr streams through to the host's stderr (diagnostics, never
    // parsed as machine-readable — §14.1).
    let stderr_pump = std::thread::spawn(move || {
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
            eprintln!("[backend] {line}");
        }
    });

    // The handshake read runs on its own thread so the timeout can be
    // enforced even when the backend produces no output at all (a
    // hung import must surface as TimedOut, not a frozen host).
    let (line_tx, line_rx) = mpsc::channel::<String>();
    let stdout_reader = std::thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            if line.starts_with(HANDSHAKE_PREFIX) {
                let _ = line_tx.send(line);
                return; // exactly one machine-readable line — done
            }
            // stdout noise before the handshake is logged, not parsed
            eprintln!("[backend:stdout] {line}");
        }
    });

    // r297: recv_timeout takes a Duration, not an Instant (the
    // authored-era file had never compiled anywhere -- the Blocker
    // Register's C-2, caught by the first real rustc pass, run
    // 44528322869's E0308).
    let ready_line = match line_rx.recv_timeout(STARTUP_TIMEOUT) {
        Ok(line) => line,
        Err(mpsc::RecvTimeoutError::Timeout) => {
            let _ = child.kill();
            let _ = child.wait();
            return SpawnOutcome::TimedOut {
                reason: String::from(
                    "no PHARMAML-READY line within the 180s startup window",
                ),
            };
        }
        Err(mpsc::RecvTimeoutError::Disconnected) => {
            // the reader ended without a handshake line — the backend
            // died during startup (§14.2's crash detection)
            let _ = stdout_reader.join();
            let _ = stderr_pump.join();
            let _ = child.wait();
            return SpawnOutcome::Failed {
                reason: String::from(
                    "the backend exited before printing its PHARMAML-READY \
                     handshake line — see the diagnostics above",
                ),
            };
        }
    };

    let payload = &ready_line[HANDSHAKE_PREFIX.len()..];
    let parsed: BackendReady = match serde_json::from_str(payload) {
        Ok(parsed) => parsed,
        Err(error) => {
            let _ = child.kill();
            let _ = child.wait();
            // D-4: the raw line (which may contain the session token)
            // never reaches the error surface — only the redacted form
            return SpawnOutcome::Failed {
                reason: redacted_parse_failure(ready_line.len(), error),
            };
        }
    };
    // D-5: field validation before the fields reach the endpoint
    // bridge (part14 §3.3) — the rejection is redacted the same way.
    if let Err(rejection) = validate_handshake(&parsed) {
        let _ = child.kill();
        let _ = child.wait();
        return SpawnOutcome::Failed { reason: rejection };
    }

    SpawnOutcome::Ready(Box::new(BackendHandle {
        endpoint: BackendEndpoint {
            base_url: format!("http://127.0.0.1:{}", parsed.port),
            token: parsed.token,
            version: parsed.version,
        },
        child: Mutex::new(child),
        #[cfg(windows)]
        _job: job,
    }))
}

/// The setup-time entry: spawn, handshake, surface failures loudly.
pub fn spawn_backend(app: &AppHandle) -> Result<BackendHandle, String> {
    let exe = backend_exe(app)?;
    match spawn_and_handshake(&exe) {
        SpawnOutcome::Ready(handle) => Ok(*handle),
        SpawnOutcome::TimedOut { reason } => Err(format!(
            "PharmaML Studio backend startup TIMED OUT: {reason}. The \
             application cannot start its local scientific backend — see \
             the diagnostics above (part11 §14.2)."
        )),
        SpawnOutcome::Failed { reason } => Err(format!(
            "PharmaML Studio backend FAILED during startup: {reason}. The \
             application cannot start its local scientific backend (part11 \
             §14.2)."
        )),
    }
}

/// The HTTP request bytes for the backend's token-guarded loopback
/// shutdown endpoint (`POST /api/v1/system/shutdown`,
/// `pharmaml/api/routes/system.py`).  A pure function so the shape is
/// unit-testable without a live socket; the session token rides the
/// same `X-Session-Token` header the WebView's own requests use (never
/// the URL, never a log).
fn shutdown_request_bytes(port: u16, token: &str) -> String {
    format!(
        "POST /api/v1/system/shutdown HTTP/1.1\r\n\
         Host: 127.0.0.1:{port}\r\n\
         X-Session-Token: {token}\r\n\
         Content-Length: 0\r\n\
         Connection: close\r\n\
         \r\n"
    )
}

/// Best-effort graceful stop request (r753): ask the sidecar to run its
/// envelope-first shutdown before the bounded wait begins.  Errors are
/// ignored on purpose — the wait-with-timeout plus forced-kill ladder
/// stays the documented fallback if the sidecar cannot answer.
fn request_graceful_shutdown(endpoint: &BackendEndpoint) {
    let port: u16 = match endpoint
        .base_url
        .strip_prefix("http://127.0.0.1:")
        .and_then(|rest| rest.parse::<u16>().ok())
    {
        Some(port) if port > 0 => port,
        _ => return,
    };
    let address = std::net::SocketAddr::from(([127, 0, 0, 1], port));
    let timeout = Duration::from_millis(1500);
    let Ok(mut stream) = std::net::TcpStream::connect_timeout(&address, timeout) else {
        return;
    };
    let _ = stream.set_write_timeout(Some(timeout));
    let _ = stream.set_read_timeout(Some(timeout));
    use std::io::{Read, Write};
    if stream
        .write_all(shutdown_request_bytes(port, &endpoint.token).as_bytes())
        .is_err()
    {
        return;
    }
    // Read the response head so the server's 202 flushes before we close.
    let mut response = [0u8; 64];
    let _ = stream.read(&mut response);
}

/// The shutdown path (§14.3): the backend's own graceful-shutdown
/// handling publishes the shutdown envelope to WebSocket clients
/// before exit (the tested backend contract).  r753: the host now ASKS
/// for that path through the sidecar's token-guarded loopback shutdown
/// endpoint before waiting — previously it only polled a sidecar that
/// was never told to stop, so every close burned the full window and
/// hard-killed a healthy backend.  The host still gives the graceful
/// path the bounded `GRACEFUL_WINDOW` via a wait-with-timeout, then
/// forces termination as the documented fallback.  On Windows the
/// dropped job handle is the second, kernel-level net (D-11).
pub fn terminate(handle: &BackendHandle) {
    request_graceful_shutdown(&handle.endpoint);
    if let Ok(mut child) = handle.child.lock() {
        // A bounded wait for a self-exiting child: poll try_wait for
        // the graceful window, then kill (§14.3's documented ladder).
        let deadline = Instant::now() + GRACEFUL_WINDOW;
        while let Ok(None) = child.try_wait() {
            if Instant::now() > deadline {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}

/// The shared supervisor state (lib.rs): `Some(handle)` from setup
/// until exit, swapped in place by the user-initiated restart.  The
/// `Option` is the honest lifecycle — a failed respawn leaves the
/// slot empty (surfaced by `backend_endpoint` as a clear error), and
/// the next retry spawns into it (never a duplicate).
pub type SharedBackend = Arc<Mutex<Option<BackendHandle>>>;

/// D-12 (part22 §7.3): the user-initiated controlled restart — the
/// StartupGate Retry button's respawn lane (`backend_restart` IPC).
///
/// Terminate-then-spawn UNDER the supervisor lock: at no instant do
/// two sidecars live, and a concurrent `backend_endpoint` call sees
/// either the old handle, a transient empty slot (a clear error), or
/// the fresh one — never a torn state.  Single attempt per call:
/// this function never loops and never auto-restarts (§14.2's
/// policy — a silently respawning backend hides real failures);
/// every restart traces to a user click.
pub fn restart(app: &AppHandle, shared: &SharedBackend) -> Result<BackendEndpoint, String> {
    let mut guard = shared.lock().map_err(|_| {
        String::from(
            "the backend supervisor lock is poisoned — the host state is \
             inconsistent; relaunch the application",
        )
    })?;
    if let Some(previous) = guard.take() {
        terminate(&previous);
    }
    let fresh = spawn_backend(app)?;
    let endpoint = fresh.endpoint();
    *guard = Some(fresh);
    Ok(endpoint)
}

#[cfg(test)]
mod tests {
    //! part14 §3.3 — the malformed-handshake regression tests (D-4's
    //! redaction + D-5's field validation).  Pure-function level: the
    //! spawn/handshake machinery needs a real sidecar binary; these
    //! pin exactly the policy the wire contract demands.

    use super::*;

    /// A well-formed handshake payload (the real wire shape).
    const VALID: &str = r#"{"port":43551,"token":"43-bytes-of-urlsafe-alphabet-Aa0-Zz9_","pid":1234,"version":"1.2.240"}"#;

    fn parsed(payload: &str) -> BackendReady {
        serde_json::from_str(payload).expect("the fixture must parse")
    }

    #[test]
    fn a_well_formed_handshake_validates() {
        assert!(validate_handshake(&parsed(VALID)).is_ok());
    }

    #[test]
    fn port_zero_is_rejected() {
        let mut ready = parsed(VALID);
        ready.port = 0;
        let reason = validate_handshake(&ready).unwrap_err();
        assert!(reason.contains("port 0"));
    }

    #[test]
    fn a_missing_token_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"","pid":1234,"version":"1.2.240"}"#,
        );
        let reason = validate_handshake(&ready).unwrap_err();
        assert!(reason.contains("token"));
    }

    #[test]
    fn a_short_token_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"abc","pid":1234,"version":"1.2.240"}"#,
        );
        assert!(validate_handshake(&ready).is_err());
    }

    #[test]
    fn a_token_outside_the_urlsafe_alphabet_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"bad token ! symbols here padding the length!!","pid":1234,"version":"1.2.240"}"#,
        );
        let reason = validate_handshake(&ready).unwrap_err();
        assert!(reason.contains("shape"));
    }

    #[test]
    fn a_too_long_token_is_rejected() {
        let long = "a";
        let ready = parsed(&format!(
            "{{\"port\":43551,\"token\":\"{}\",\"pid\":1234,\"version\":\"1.2.240\"}}",
            long.repeat(200)
        ));
        assert!(validate_handshake(&ready).is_err());
    }

    #[test]
    fn pid_zero_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"43-bytes-of-urlsafe-alphabet-Aa0-Zz9_","pid":0,"version":"1.2.240"}"#,
        );
        let reason = validate_handshake(&ready).unwrap_err();
        assert!(reason.contains("pid 0"));
    }

    #[test]
    fn an_empty_version_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"43-bytes-of-urlsafe-alphabet-Aa0-Zz9_","pid":1234,"version":""}"#,
        );
        assert!(validate_handshake(&ready).is_err());
    }

    #[test]
    fn a_non_numeric_version_is_rejected() {
        let ready = parsed(
            r#"{"port":43551,"token":"43-bytes-of-urlsafe-alphabet-Aa0-Zz9_","pid":1234,"version":"beta-release"}"#,
        );
        let reason = validate_handshake(&ready).unwrap_err();
        assert!(reason.contains("version"));
    }

    #[test]
    fn the_shutdown_request_targets_the_loopback_shutdown_endpoint() {
        let request = shutdown_request_bytes(43551, "tok-abc");
        assert!(request.starts_with(
            "POST /api/v1/system/shutdown HTTP/1.1\r\n"
        ));
        assert!(request.contains("Host: 127.0.0.1:43551\r\n"));
        assert!(request.contains("X-Session-Token: tok-abc\r\n"));
        assert!(request.ends_with("\r\n\r\n"));
        assert!(!request.contains("GET "));
    }

    #[test]
    fn the_parse_failure_reason_never_carries_the_raw_line_or_token() {
        // D-4: a malformed line that LOOKS like it carries a session
        // token — the redacted reason must not contain it (or any of
        // the raw payload), only the serde error + the byte length.
        let malformed =
            "PHARMAML-READY {\"port\":43551,\"token\":\"SECRET_TOKEN_VALUE_012345\"";
        let error = serde_json::from_str::<BackendReady>(malformed).unwrap_err();
        let reason = redacted_parse_failure(malformed.len(), error);
        assert!(!reason.contains("SECRET_TOKEN_VALUE_012345"));
        assert!(!reason.contains(malformed));
        assert!(reason.contains(&malformed.len().to_string()));
        assert!(reason.contains("deliberately omitted"));
    }
}
