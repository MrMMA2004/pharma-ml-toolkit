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

/**
 * part30 Phase 5 — the format mismatch: the artifact's BYTES do not
 * carry their own format's signature (an `.xlsx` that is not the
 * OpenXML/ZIP container, a `.png` without the PNG magic, a `.json`
 * that does not parse, a text format that is not decodable text).
 * The save was REFUSED before any dialog opened — no bytes landed.
 */
export class ArtifactFormatMismatchError extends Error {
  readonly filename: string;
  readonly expected: string;

  constructor(filename: string, expected: string) {
    super(
      `artifact format mismatch — ${filename} must carry ${expected}; ` +
        "the save was refused (no dialog opened, nothing was written)",
    );
    this.name = "ArtifactFormatMismatchError";
    this.filename = filename;
    this.expected = expected;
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
/**
 * The inline-preview object-URL lane (r737 — the save-lane invariant's
 * other face): `URL.createObjectURL`/`URL.revokeObjectURL` may be
 * touched ONLY inside this service (the phase-15/16 architecture
 * invariant — one Blob owner, no ad-hoc anchors), so every component
 * that needs an inline image preview (the StageVisualizationDownload
 * figure previews) routes through this helper instead of calling the
 * URL factory itself. The revoke stays paired: the caller receives
 * the object URL AND the matching disposer so the URL never leaks
 * past the preview's lifetime.
 */
export function createPreviewObjectUrl(blob: Blob): {
  url: string;
  dispose: () => void;
} {
  const url = URL.createObjectURL(blob);
  return {
    url,
    dispose: () => URL.revokeObjectURL(url),
  };
}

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
    // Chrome ignores a `download` attribute name that carries non-ASCII
    // characters and falls back to "download" — keep the name portable
    .replace(/[^\x20-\x7e]/g, "_")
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
  /** The trusted, resolved filename that actually rode the save. */
  readonly filename: string;
  /** The Tauri dialog's absolute path (the browser lane has none). */
  readonly path: string | null;
  /** `true` when the Tauri dialog was cancelled (nothing landed). */
  readonly cancelled: boolean;
  readonly read_back_verified: boolean | null;
}

/**
 * The trusted name authority for a save (part30 Phase 5): the
 * registry VIEW's own `filename`/`artifact_id` pair — the
 * Content-Disposition header's name (when present) rides second and
 * a missing header NEVER fabricates a `` `.bin` `` fallback.
 */
export interface ArtifactNameSource {
  readonly filename: string | null;
  readonly artifact_id: string;
}

/**
 * Write already-verified download bytes to disk — the part30
 * Phase 5 artifact contract on every lane that saves bytes:
 *
 * * the trusted filename is resolved VIEW-FIRST (`source.filename`,
 *   else the header's name, else the sanitized `artifact-<id>`
 *   fallback) — a header-fabricated `` `${artifactId}.bin` `` can
 *   never shadow the registry view's backend-sanitized name;
 * * the bytes must carry their own format's signature
 *   (`verifyArtifactFormat`) before anything reaches a dialog or a
 *   disk — a mismatch refuses the save (no dialog, no bytes);
 * * inside the Tauri host the `save_artifact` IPC broker opens the
 *   NATIVE save dialog pre-filled with the trusted name AND the
 *   trusted extension (the format-specific filter); in the browser
 *   a Blob object URL drives an `<a download>` click, revoked on
 *   the next macrotask (a same-task revoke can race the browser's
 *   download initiation and the click then does nothing).
 */
export async function saveDownloadedBlob(
  download: ArtifactDownload,
  filename: string | null,
  source?: ArtifactNameSource,
): Promise<SavedBlobOutcome> {
  const trusted = sanitizeArtifactFilename(
    source?.filename || filename || "",
    source?.artifact_id ?? "download",
  );
  await verifyArtifactFormat(trusted, download.blob);
  if (isTauriRuntime()) {
    const bytes = new Uint8Array(await download.blob.arrayBuffer());
    // part30 Phase 5 — the TRUSTED extension rides the IPC so the
    // native dialog's filter honors the artifact's format
    const extension =
      /\.[A-Za-z0-9]{1,8}$/.exec(trusted)?.[0]?.slice(1).toLowerCase() ??
      null;
    const outcome = await invoke<TauriSaveOutcome>("save_artifact", {
      filename: trusted,
      bytes: Array.from(bytes),
      ...(extension !== null ? { extension } : {}),
    });
    if (!outcome.saved) {
      return {
        saved: false,
        channel: "tauri-save-dialog",
        filename: trusted,
        path: null,
        cancelled: true,
        read_back_verified: null,
      };
    }
    return {
      saved: true,
      channel: "tauri-save-dialog",
      filename: trusted,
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
    anchor.download = trusted;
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
    filename: trusted,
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
 * Save a locally-built blob (no server download, no digest to verify)
 * through the same single anchor lane every other save rides.
 *
 * part35 follow-up (r775 heal): the result panels' "keep the answer"
 * button (the JSON dump of an already-rendered result) must not
 * build its own `<a download>` anchor — this file is the one anchor
 * builder in the codebase (the phase 15/16 consistency gate), so the
 * local-blob lane lives here beside the verified-download lane. The
 * filename is sanitized with the same trusted-name contract; the
 * object URL is revoked on the next macrotask like every other lane.
 */
export function saveLocalBlob(filename: string, blob: Blob): void {
  const trusted = sanitizeArtifactFilename(
    filename,
    "local-result",
  );
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = trusted;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * Fetch, verify, and REALLY save one artifact.
 *
 * Throws `ArtifactDigestMismatchError` when the bytes fail the digest
 * check (nothing lands), `ArtifactFormatMismatchError` when the bytes
 * fail their own format's signature check (part30 Phase 5 — no
 * dialog, no bytes on disk), and re-throws transport errors as-is (a
 * 404 between list and click, a dead backend, ...). A cancelled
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
  // part30 Phase 5 — the registry VIEW's backend-sanitized filename is
  // the AUTHORITY; the Content-Disposition header's name only rides
  // when the view carries none (never in practice). The old order
  // (header first) let the download lane's header-fabricated
  // `` `${artifactId}.bin` `` shadow the view — the reported "Export
  // saves an unrelated .bin" defect. `saveDownloadedBlob` owns the
  // trusted-name resolution, the format-signature verification and
  // the extension-bearing IPC for every lane.
  const size = download.blob.size;
  // 3. the real save (the Tauri broker in the desktop host, a Blob
  // anchor click in the browser)
  const outcome = await saveDownloadedBlob(
    download,
    download.filename,
    view,
  );
  return {
    saved: outcome.saved,
    channel: outcome.channel,
    filename: outcome.filename,
    path: outcome.path,
    size_bytes: outcome.saved ? size : 0,
    sha256: download.sha256,
    actual_sha256: download.actual_sha256,
    digest_verified: download.digest_verified,
    read_back_verified: outcome.read_back_verified,
    cancelled: outcome.cancelled,
  };
}

/**
 * part30 Phase 5 — the artifact's bytes must carry their OWN format's
 * signature before anything reaches a save dialog or a disk.
 *
 * The format family is read from the (already-sanitized, view-first)
 * filename's extension; the backend registry guarantees the extension
 * and the MIME agree, so the bytes are the last unverified hop:
 *
 * * `xlsx`/`xlsm`/`docx` (OpenXML) and `zip` — the `PK\u0003\u0004`
 *   container signature;
 * * `png` — the 8-byte PNG magic;
 * * `pdf` — the `%PDF-` header;
 * * `json` — decodable text AND a successful `JSON.parse`;
 * * `csv`/`tsv`/`txt`/`md` — decodable UTF-8 text (binary bytes
 *   refuse — a spreadsheet's extension never whitewashes them);
 * * any other extension — no known signature contract, no check
 *   (an unknown format is never guessed).
 *
 * A mismatch throws `ArtifactFormatMismatchError` — refused BEFORE the
 * save (no dialog, no bytes on disk).
 */
async function verifyArtifactFormat(
  filename: string,
  blob: Blob,
): Promise<void> {
  const extension =
    (/\.[A-Za-z0-9]{1,8}$/.exec(filename)?.[0] ?? "")
      .toLowerCase()
      .slice(1);
  if (extension === "") {
    return;
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const isZip =
    bytes.length >= 4 &&
    bytes[0]! === 0x50 &&
    bytes[1]! === 0x4b &&
    bytes[2]! === 0x03 &&
    bytes[3]! === 0x04;
  const isPng =
    bytes.length >= 8 &&
    bytes[0]! === 0x89 &&
    bytes[1]! === 0x50 &&
    bytes[2]! === 0x4e &&
    bytes[3]! === 0x47 &&
    bytes[4]! === 0x0d &&
    bytes[5]! === 0x0a &&
    bytes[6]! === 0x1a &&
    bytes[7]! === 0x0a;
  const isPdf =
    bytes.length >= 5 &&
    bytes[0]! === 0x25 &&
    bytes[1]! === 0x50 &&
    bytes[2]! === 0x44 &&
    bytes[3]! === 0x46;
  const decodesAsText = (): boolean => {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return true;
    } catch {
      return false;
  }
  };
  switch (extension) {
    case "xlsx":
    case "xlsm":
    case "docx":
    case "zip":
      if (!isZip) {
        throw new ArtifactFormatMismatchError(
          filename,
          "the OpenXML/ZIP container signature (PK\\u0003\\u0004)",
        );
      }
      return;
    case "png":
      if (!isPng) {
        throw new ArtifactFormatMismatchError(
          filename,
          "the PNG signature (\\u2119NG magic bytes)",
        );
      }
      return;
    case "pdf":
      if (!isPdf) {
        throw new ArtifactFormatMismatchError(
          filename,
          "the PDF header (%PDF)",
        );
      }
      return;
    case "json": {
      if (!decodesAsText()) {
        throw new ArtifactFormatMismatchError(
          filename,
          "decodable UTF-8 JSON text",
        );
      }
      try {
        JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        throw new ArtifactFormatMismatchError(
          filename,
          "parseable JSON (JSON.parse)",
        );
      }
      return;
    }
    case "smi":
    case "smiles": {
      if (!decodesAsText()) {
        throw new ArtifactFormatMismatchError(
          filename,
          "decodable UTF-8 SMILES text",
        );
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (text.trim().length === 0) {
        throw new ArtifactFormatMismatchError(
          filename,
          "non-empty UTF-8 SMILES records",
        );
      }
      return;
    }
    case "sdf": {
      if (!decodesAsText()) {
        throw new ArtifactFormatMismatchError(
          filename,
          "decodable UTF-8 SDF records",
        );
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      const records = text.split("$".repeat(4));
      const completedRecords = records
        .slice(0, -1)
        .filter((record) => record.trim().length > 0);
      if (
        completedRecords.length === 0 ||
        completedRecords.some((record) => !record.includes("M  END"))
      ) {
        throw new ArtifactFormatMismatchError(
          filename,
          "complete MDL records ending in M  END and a four-dollar delimiter",
        );
      }
      return;
    }
    case "mol": {
      if (!decodesAsText()) {
        throw new ArtifactFormatMismatchError(
          filename,
          "decodable UTF-8 MDL molfile text",
        );
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (!text.includes("M  END")) {
        throw new ArtifactFormatMismatchError(
          filename,
          "an MDL molfile containing its M  END record terminator",
        );
      }
      return;
    }
    case "csv":
    case "tsv":
    case "txt":
    case "md":
      if (!decodesAsText()) {
        throw new ArtifactFormatMismatchError(
          filename,
          "decodable UTF-8 text (binary bytes refuse the save)",
        );
      }
      return;
    default:
      // no known signature contract for this extension — the format
      // is never guessed, the bytes are never whitewashed
      return;
  }
}
