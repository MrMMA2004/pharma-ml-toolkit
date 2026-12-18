/**
 * The REAL save lane (part25 Phase 8) — click-to-file, never status
 * text.
 *
 * The contract the phase pins:
 *
 * 1. **fetch + verify first** — the artifact's registry view (the
 *    expected SHA-256) and the download (the bytes + the route's
 *    `X-Artifact-SHA256` promise + the local re-computation when the
 *    context is secure) are fetched and cross-checked; a **mismatch
 *    refuses the save** (`ArtifactDigestMismatchError` — no anchor
 *    click, no dialog, no bytes on disk). An insecure context (the
 *    local re-computation unavailable) proceeds with the route's
 *    promise only and says so honestly — `null` is never `true`.
 * 2. **a real file lands** — inside the Tauri host, the
 *    `save_artifact` IPC broker opens the NATIVE save dialog
 *    pre-filled with the sanitized filename and writes exactly the
 *    verified bytes (a cancelled dialog is an honest
 *    `{saved: false}`, not an error); in the browser, a Blob object
 *    URL drives a real `<a download>` anchor click.
 * 3. **hygiene** — the filename is sanitized client-side (path
 *    separators, control characters and quotes stripped; capped; a
 *    safe fallback), and the object URL is revoked on the next
 *    macrotask after the click (revoking in the same task can race
 *    the browser's download initiation on some engines).
 */

import { invoke } from "@tauri-apps/api/core";

import { isTauriRuntime } from "@/services/api/startup";
import {
  artifactsApi,
  type ArtifactDownload,
  type ArtifactView,
} from "@/services/artifacts/client";

/** The digest mismatch — the save was REFUSED (nothing landed). */
export class ArtifactDigestMismatchError extends Error {
  readonly expected: string;
  readonly actual: string | null;

  constructor(expected: string, actual: string | null) {
    super(
      "artifact digest mismatch — the downloaded bytes differ from the " +
        "registry's promise; the save was refused (nothing was written)",
    );
    this.name = "ArtifactDigestMismatchError";
    this.expected = expected;
    this.actual = actual;
  }
}

/** How the bytes reached the disk. */
export type SaveChannel = "browser-anchor" | "tauri-save-dialog";

/** The click-to-file result (what landed, where, verified how). */
export interface SavedArtifact {
  readonly saved: boolean;
  readonly channel: SaveChannel;
  readonly filename: string;
  /** The Tauri dialog's absolute path (the browser lane has none). */
  readonly path: string | null;
  readonly size_bytes: number;
  readonly sha256: string;
  readonly actual_sha256: string | null;
  /**
   * `true` = the local re-computation matched the route's promise;
   * `null` = the insecure-context half was unavailable (the route's
   * promise was still received); `false` never reaches here (a
   * mismatch throws before the save).
   */
  readonly digest_verified: boolean | null;
  /**
   * part27 Phase 16 (r682) — REQ-36's read-back verdict: `true` = the
   * Tauri broker re-read its own write and the byte count the OS
   * persisted equals `bytes_written`; `null` = the lane has no
   * read-back (the browser anchor + the cancelled dialog) — never
   * fabricated parity.
   */
  readonly read_back_verified: boolean | null;
  /** `true` when the Tauri dialog was cancelled (nothing landed). */
  readonly cancelled: boolean;
}

/** One registry row's identifying fields (the ArtifactView subset). */
export interface ArtifactIdentity {
  readonly artifact_id: string;
  readonly filename: string;
  readonly sha256: string;
}

/**
 * Reduce any caller-supplied filename to a portable single file name.
 *
 * Defense in depth behind the backend's own `safe_filename`: path
 * separators and parent hops are dropped (the name can never carry a
 * directory component), control characters and header-breaking
 * quotes are stripped, the length is capped, and an unusable result
 * falls back to `artifact-<id>` (extension preserved when it was the
 * only sane part).
 */
export function sanitizeArtifactFilename(
  filename: string,
  artifactId: string,
): string {
  // basename first (the Rust broker's own `rsplit` semantics): any
  // directory component a caller smuggles in is dropped whole, never
  // glued into the name
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const extensionMatch = /\.[A-Za-z0-9]{1,8}$/.exec(base);
  const extension = extensionMatch !== null ? extensionMatch[0] : "";
  const cleaned = base
     
    .replace(/[\u0000-\u001f\u007f"':<>|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, extension === "" ? 120 : 120 - extension.length)
    .trim();
  if (cleaned.length >= 3) {
    return extension !== "" && !cleaned.toLowerCase().endsWith(extension.toLowerCase())
      ? `${cleaned}${extension}`
      : cleaned;
  }
  return `artifact-${artifactId}${extension}`;
}

/** The transport outcome of writing verified bytes to disk. */
export interface SavedBlobOutcome {
  readonly saved: boolean;
  readonly channel: SaveChannel;
  /** The Tauri dialog's absolute path (the browser lane has none). */
  readonly path: string | null;
  /** `true` when the Tauri dialog was cancelled (nothing landed). */
  readonly cancelled: boolean;
  readonly read_back_verified: boolean | null;
}

/**
 * Write already-verified download bytes to disk.
 *
 * In the Tauri desktop host the `save_artifact` IPC broker opens the
 * native save dialog and writes the bytes. A browser has no IPC broker,
 * so a Blob object URL drives an `<a download>` click, revoked on the
 * next macrotask (a same-task revoke can race the browser's download
 * initiation and the click then does nothing).
 */
export async function saveDownloadedBlob(
  download: ArtifactDownload,
  filename: string,
): Promise<SavedBlobOutcome> {
  if (isTauriRuntime()) {
    const bytes = new Uint8Array(await download.blob.arrayBuffer());
    const outcome = await invoke<TauriSaveOutcome>("save_artifact", {
      filename,
      bytes: Array.from(bytes),
    });
    if (!outcome.saved) {
      return {
        saved: false,
        channel: "tauri-save-dialog",
        path: null,
        cancelled: true,
        read_back_verified: null,
      };
    }
    return {
      saved: true,
      channel: "tauri-save-dialog",
      path: outcome.path,
      cancelled: false,
      read_back_verified:
        outcome.read_back_bytes === null
          ? null
          : outcome.read_back_bytes === outcome.bytes_written
            ? true
            : false,
    };
  }
  const url = URL.createObjectURL(download.blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // revoke on the next macrotask: the same-task revoke can race the
    // browser's download initiation; a macrotask is the documented-
    // safe point, and the URL never leaks past this turn
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return {
    saved: true,
    channel: "browser-anchor",
    path: null,
    cancelled: false,
    read_back_verified: null,
  };
}

/** The Tauri broker's answer (`commands::save_artifact`). */
interface TauriSaveOutcome {
  readonly saved: boolean;
  readonly path: string | null;
  readonly bytes_written: number;
  /** part27 Phase 16 (r681) — REQ-36: the broker's own read-back byte
   * count (`None` on the cancelled dialog — the honest absence). */
  readonly read_back_bytes: number | null;
}

/**
 * Fetch, verify, and REALLY save one artifact.
 *
 * Throws `ArtifactDigestMismatchError` when the bytes fail the
 * digest check (nothing lands), and re-throws transport errors as-is
 * (a 404 between list and click, a dead backend, ...). A cancelled
 * Tauri dialog resolves `{saved: false, cancelled: true}`.
 */
export async function saveArtifact(
  artifact: ArtifactIdentity,
): Promise<SavedArtifact> {
  // 1. the registry's promise (the expected digest + filename)
  const view: ArtifactView = await artifactsApi.view(artifact.artifact_id);
  if (view.sha256 !== artifact.sha256) {
    // the list's row and the registry's row disagree — the artifact
    // was re-registered/evicted between listing and clicking
    throw new ArtifactDigestMismatchError(
      artifact.sha256,
      view.sha256,
    );
  }
  // 2. the bytes + the route's promise + the local re-computation
  const download = await artifactsApi.download(artifact.artifact_id);
  if (download.sha256 !== view.sha256) {
    throw new ArtifactDigestMismatchError(view.sha256, download.sha256);
  }
  if (download.digest_verified === false) {
    // the phase's mismatch-failure rule: NEVER save mismatched bytes
    throw new ArtifactDigestMismatchError(
      download.sha256,
      download.actual_sha256,
    );
  }
  const filename = sanitizeArtifactFilename(
    download.filename || view.filename,
    artifact.artifact_id,
  );
  const size = download.blob.size;
  // 3. the real save (the Tauri broker in the desktop host, a Blob
  // anchor click in the browser)
  const outcome = await saveDownloadedBlob(download, filename);
  return {
    saved: outcome.saved,
    channel: outcome.channel,
    filename,
    path: outcome.path,
    size_bytes: outcome.saved ? size : 0,
    sha256: download.sha256,
    actual_sha256: download.actual_sha256,
    digest_verified: download.digest_verified,
    read_back_verified: outcome.read_back_verified,
    cancelled: outcome.cancelled,
  };
}
