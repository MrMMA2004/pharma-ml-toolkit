import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ArtifactDigestMismatchError,
  sanitizeArtifactFilename,
  saveArtifact,
  saveDownloadedBlob,
} from "@/services/artifacts/download";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * part25 Phase 8 — the REAL save lane (click-to-file, never status
 * text): the digest verification, the mismatch REFUSAL (no anchor, no
 * bytes on disk), the filename sanitize, the object-URL revoke, and
 * the Tauri save-dialog broker path.
 */

const ARTIFACT = {
  artifact_id: "art-abc123",
  kind: "figure",
  filename: "probe.png",
  content_type: "image/png",
  size_bytes: 11,
  sha256: "a".repeat(64),
  created_at: "2026-12-05T00:00:00Z",
  meta: {},
  provenance: { workflow: "ml" },
  download_url: "/api/v1/artifacts/art-abc123/download",
} as const;

function view(overrides: Partial<ArtifactView> = {}): ArtifactView {
  return { ...ARTIFACT, ...overrides };
}

function downloadBody(overrides: Record<string, unknown> = {}) {
  return {
    // part30 Phase 5 — the bytes carry the REAL PNG signature (the
    // format contract: signature-less bytes now refuse the save)
    blob: new Blob([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      new Uint8Array([104, 101, 108, 108, 111]),
    ], {
      type: "image/png",
    }),
    filename: "probe.png",
    sha256: ARTIFACT.sha256,
    actual_sha256: ARTIFACT.sha256,
    digest_verified: true,
    ...overrides,
  };
}

const apiMock = vi.hoisted(() => ({
  view: vi.fn(),
  download: vi.fn(),
  list: vi.fn(),
  workflowSummary: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/artifacts/client")
  >();
  return { ...actual, artifactsApi: apiMock };
});

// the Tauri IPC bridge (the save_artifact broker) — hoisted: vi.mock
// must live at the module's top level
const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}));

describe("sanitizeArtifactFilename", () => {
  it("strips path separators and parent hops", () => {
    expect(sanitizeArtifactFilename("../../etc/passwd.png", "x1")).toBe(
      "passwd.png",
    );
    expect(sanitizeArtifactFilename("a\\b\\c.csv", "x2")).toBe("c.csv");
  });

  it("strips control characters and quotes", () => {
    const cleaned = sanitizeArtifactFilename('na"me\r\nHeader.png', "x3");
    expect(cleaned).not.toContain('"');
    expect(cleaned).not.toContain("\r");
    expect(cleaned).not.toContain("\n");
  });

  it("falls back to the artifact id when nothing sane remains", () => {
    expect(sanitizeArtifactFilename("//../..", "art-9")).toMatch(
      /^artifact-art-9/,
    );
  });

  it("caps absurdly long names", () => {
    const long = "x".repeat(300) + ".csv";
    expect(sanitizeArtifactFilename(long, "x4").length).toBeLessThanOrEqual(
      120,
    );
  });

  it("keeps the browser filename ASCII-portable (non-ASCII becomes _)", () => {
    // Chrome falls back to "download" when the download attribute
    // carries non-ASCII characters
    expect(
      sanitizeArtifactFilename("Demo — QSAR classification set-card.md", "x5"),
    ).toBe("Demo _ QSAR classification set-card.md");
    expect(sanitizeArtifactFilename("café.csv", "x6")).toBe("caf_.csv");
  });
});

describe("saveArtifact (the browser lane)", () => {
  let clickSpy: ReturnType<typeof vi.fn>;
  let createdAnchor: HTMLAnchorElement | null;
  let revokeSpy: ReturnType<typeof vi.fn>;
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    createdAnchor = null;
    clickSpy = vi.fn();
    revokeSpy = vi.fn();
    createObjectUrlSpy = vi.fn(() => "blob:probe-url");
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(
      (tagName: string) => {
        const element = originalCreate(tagName);
        if (tagName === "a") {
          createdAnchor = element as HTMLAnchorElement;
          element.click = clickSpy as unknown as () => void;
        }
        return element;
      },
    );
    vi.stubGlobal("URL", {
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeSpy,
    });
    apiMock.view.mockReset().mockResolvedValue(view());
    apiMock.download.mockReset().mockResolvedValue(downloadBody());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fetches, verifies, and clicks a REAL anchor with the sanitized name", async () => {
    const result = await saveArtifact({
      artifact_id: ARTIFACT.artifact_id,
      filename: ARTIFACT.filename,
      sha256: ARTIFACT.sha256,
    });
    expect(apiMock.view).toHaveBeenCalledWith(ARTIFACT.artifact_id);
    expect(apiMock.download).toHaveBeenCalledWith(ARTIFACT.artifact_id);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(createdAnchor?.download).toBe("probe.png");
    expect(result.saved).toBe(true);
    expect(result.channel).toBe("browser-anchor");
    expect(result.filename).toBe("probe.png");
    expect(result.digest_verified).toBe(true);
    expect(result.cancelled).toBe(false);
  });

  it("revokes the object URL on the NEXT macrotask (never same-tick)", async () => {
    await saveArtifact({
      artifact_id: ARTIFACT.artifact_id,
      filename: ARTIFACT.filename,
      sha256: ARTIFACT.sha256,
    });
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    // not revoked in the same tick
    expect(revokeSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    expect(revokeSpy).toHaveBeenCalledWith("blob:probe-url");
    expect(revokeSpy).toHaveBeenCalledTimes(1);
  });

  it("REFUSES the save on a digest mismatch (no anchor click, no URL)", async () => {
    apiMock.download.mockResolvedValue(
      downloadBody({
        actual_sha256: "b".repeat(64),
        digest_verified: false,
      }),
    );
    await expect(
      saveArtifact({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      }),
    ).rejects.toBeInstanceOf(ArtifactDigestMismatchError);
    expect(clickSpy).not.toHaveBeenCalled();
    expect(createObjectUrlSpy).not.toHaveBeenCalled();
  });

  it("refuses when the registry view and the list row disagree (a re-registered id)", async () => {
    apiMock.view.mockResolvedValue(view({ sha256: "c".repeat(64) }));
    await expect(
      saveArtifact({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      }),
    ).rejects.toBeInstanceOf(ArtifactDigestMismatchError);
    expect(apiMock.download).not.toHaveBeenCalled();
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("refuses when the route's promise differs from the registry's", async () => {
    apiMock.download.mockResolvedValue(
      downloadBody({ sha256: "d".repeat(64) }),
    );
    await expect(
      saveArtifact({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      }),
    ).rejects.toBeInstanceOf(ArtifactDigestMismatchError);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("saves honestly when the local re-computation is unavailable (insecure context)", async () => {
    apiMock.download.mockResolvedValue(
      downloadBody({ actual_sha256: null, digest_verified: null }),
    );
    const result = await saveArtifact({
      artifact_id: ARTIFACT.artifact_id,
      filename: ARTIFACT.filename,
      sha256: ARTIFACT.sha256,
    });
    expect(result.saved).toBe(true);
    expect(result.digest_verified).toBeNull();
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});

describe("saveDownloadedBlob (the shared delivery lane)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiMock.view.mockReset().mockResolvedValue(view());
    apiMock.download.mockReset().mockResolvedValue(downloadBody());
    invokeMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"];
  });

  it("browser lane clicks an anchor and revokes on the next macrotask", async () => {
    const clickSpy = vi.fn();
    const revokeSpy = vi.fn();
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName: string) => {
      const element = originalCreate(tagName);
      if (tagName === "a") {
        element.click = clickSpy as unknown as () => void;
      }
      return element;
    });
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:shared-url"),
      revokeObjectURL: revokeSpy,
    });
    const result = await saveDownloadedBlob(
      {
        blob: downloadBody().blob,
        filename: "probe.png",
        sha256: ARTIFACT.sha256,
        actual_sha256: ARTIFACT.sha256,
        digest_verified: true,
      },
      "probe.png",
    );
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10);
    expect(revokeSpy).toHaveBeenCalledWith("blob:shared-url");
    expect(result).toMatchObject({
      saved: true,
      channel: "browser-anchor",
      cancelled: false,
    });
  });

  it("Tauri lane brokers through save_artifact, never a blob anchor", async () => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {},
      configurable: true,
    });
    invokeMock.mockResolvedValue({
      saved: true,
      path: "C:\\\\Users\\\\lab\\\\Downloads\\\\probe.png",
      bytes_written: 13,
      read_back_bytes: 13,
    });
    const result = await saveDownloadedBlob(
      {
        blob: downloadBody().blob,
        filename: "probe.png",
        sha256: ARTIFACT.sha256,
        actual_sha256: ARTIFACT.sha256,
        digest_verified: true,
      },
      "probe.png",
    );
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith("save_artifact", {
      filename: "probe.png",
      bytes: [137, 80, 78, 71, 13, 10, 26, 10, 104, 101, 108, 108, 111],
      extension: "png",
    });
    expect(result).toMatchObject({
      saved: true,
      channel: "tauri-save-dialog",
      cancelled: false,
      read_back_verified: true,
    });
  });
});

describe("saveArtifact (the Tauri lane)", () => {
  beforeEach(() => {
    // the Tauri runtime marker (startup.ts's probe reads it)
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {},
      configurable: true,
    });
    apiMock.view.mockReset().mockResolvedValue(view());
    apiMock.download.mockReset().mockResolvedValue(downloadBody());
    invokeMock.mockReset();
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)["__TAURI_INTERNALS__"];
  });

  it("brokers through the native save dialog with the verified bytes", async () => {
    invokeMock.mockResolvedValue({
      saved: true,
      path: "C:\\Users\\lab\\Downloads\\probe.png",
      bytes_written: 13,
    });
    const result = await saveArtifact({
      artifact_id: ARTIFACT.artifact_id,
      filename: ARTIFACT.filename,
      sha256: ARTIFACT.sha256,
    });
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith("save_artifact", {
      filename: "probe.png",
      bytes: [137, 80, 78, 71, 13, 10, 26, 10, 104, 101, 108, 108, 111],
      extension: "png",
    });
    expect(result.saved).toBe(true);
    expect(result.channel).toBe("tauri-save-dialog");
    expect(result.path).toBe("C:\\Users\\lab\\Downloads\\probe.png");
  });

  it("a cancelled dialog is an honest no-op, never an error", async () => {
    invokeMock.mockResolvedValue({
      saved: false,
      path: null,
      bytes_written: 0,
    });
    const result = await saveArtifact({
      artifact_id: ARTIFACT.artifact_id,
      filename: ARTIFACT.filename,
      sha256: ARTIFACT.sha256,
    });
    expect(result.saved).toBe(false);
    expect(result.cancelled).toBe(true);
  });

  it("still refuses a mismatch BEFORE the dialog opens", async () => {
    apiMock.download.mockResolvedValue(
      downloadBody({ digest_verified: false, actual_sha256: "e".repeat(64) }),
    );
    await expect(
      saveArtifact({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      }),
    ).rejects.toBeInstanceOf(ArtifactDigestMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });
});
