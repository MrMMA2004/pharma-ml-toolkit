import { describe, expect, it, vi } from "vitest";

import {
  ArtifactFormatMismatchError,
  saveArtifact,
} from "@/services/artifacts/download";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * part30 Phase 5 — the wrong `.bin` export defect class.
 *
 * The reported defect: "Export saves an unrelated `.bin`."
 *
 * The root cause this file pins red-first: the download lane's
 * `Content-Disposition` parse fabricated `` `${artifactId}.bin` ``
 * whenever the header was unreadable (the WebView's hidden-header
 * class), and `saveArtifact` let that fabricated name SHADOW the
 * registry view's own backend-sanitized filename — so the native
 * save dialog prefilled `art-xyz.bin` and the user saved an
 * unrelated `.bin`.
 *
 * The contract under test:
 *
 * * the registry VIEW's filename is the authority — the header's
 *   name only rides when the view carries none (never in practice);
 * * a missing Content-Disposition NEVER fabricates an extension;
 * * mismatched bytes/format REFUSES the save (no dialog, no bytes
 *   on disk): XLSX must carry the ZIP signature, PNG the PNG
 *   signature, text formats must decode as text, JSON must parse;
 * * the Tauri IPC carries the trusted extension so the native
 *   dialog's filter honors the format.
 */

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02,
]);
const PK_BYTES = new Uint8Array([
  0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00,
]);
const TEXT_BYTES = new Uint8Array([
  0x63, 0x6f, 0x6d, 0x70, 0x6f, 0x75, 0x6e, 0x64, 0x2c, 0x6c, 0x6f, 0x67,
]);
const JSON_BYTES = new TextEncoder().encode('{"rows": 1}');
const SMI_BYTES = new TextEncoder().encode("CCO ethanol\nCCN ethylamine\n");
const SDF_BYTES = new TextEncoder().encode(
  "ethanol\n  RDKit          3D\n\n" +
    "  3  2  0  0  0  0  0  0  0  0999 V2000\n" +
    "M  END\n" +
    "$".repeat(4) + "\n",
);

function view(overrides: Partial<ArtifactView> = {}): ArtifactView {
  return {
    artifact_id: "art-bin1",
    kind: "table",
    filename: "ml-predictions.csv",
    content_type: "text/csv; charset=utf-8",
    size_bytes: 12,
    sha256: "a".repeat(64),
    created_at: "2026-12-20T00:00:00Z",
    meta: {},
    provenance: { workflow: "ml" },
    download_url: "/api/v1/artifacts/art-bin1/download",
    ...overrides,
  };
}

function downloadAnswer(
  blob: Blob,
  filename: string | null,
  sha = "a".repeat(64),
) {
  return {
    blob,
    filename,
    sha256: sha,
    actual_sha256: sha,
    digest_verified: true,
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

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}));

vi.mock("@/services/api/startup", () => ({
  isTauriRuntime: () => true,
}));

async function arrange(
  viewOverride: Partial<ArtifactView>,
  blob: Blob,
  headerFilename: string | null,
) {
  apiMock.view.mockResolvedValue(view(viewOverride));
  apiMock.download.mockResolvedValue(downloadAnswer(blob, headerFilename));
  invokeMock.mockResolvedValue({
    saved: true,
    path: "C:/Users/lab/ml-predictions.csv",
    bytes_written: blob.size,
    read_back_bytes: blob.size,
  });
}

describe("the .bin defect class (part30 Phase 5)", () => {
  it("never fabricates .bin: a missing Content-Disposition rides the registry view's filename", async () => {
    await arrange({}, new Blob([TEXT_BYTES], { type: "text/csv" }), null);
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "ml-predictions.csv",
      sha256: "a".repeat(64),
    });
    expect(saved.filename).toBe("ml-predictions.csv");
    expect(saved.filename).not.toMatch(/\.bin$/);
    // the Tauri broker received the TRUSTED name, never art-bin1.bin
    expect(invokeMock).toHaveBeenCalled();
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["filename"]).toBe("ml-predictions.csv");
    expect(String(payload["filename"])).not.toContain("art-bin1");
  });

  it("the registry view's filename outranks a junk header name", async () => {
    // the header carries a smuggled .bin name; the view is the contract
    await arrange(
      {},
      new Blob([TEXT_BYTES], { type: "text/csv" }),
      "smuggled-name.bin",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "ml-predictions.csv",
      sha256: "a".repeat(64),
    });
    expect(saved.filename).toBe("ml-predictions.csv");
    expect(saved.filename).not.toMatch(/\.bin$/);
  });

  it("the Tauri IPC carries the trusted extension for the native dialog's filter", async () => {
    await arrange({}, new Blob([TEXT_BYTES], { type: "text/csv" }), null);
    await saveArtifact({
      artifact_id: "art-bin1",
      filename: "ml-predictions.csv",
      sha256: "a".repeat(64),
    });
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("csv");
  });

  it("refuses an xlsx artifact whose bytes are not the ZIP container", async () => {
    await arrange(
      {
        filename: "table.xlsx",
        content_type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      new Blob([TEXT_BYTES], { type: "application/octet-stream" }),
      "table.xlsx",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "table.xlsx",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    // refused BEFORE the save: no dialog, no bytes on disk
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("accepts an xlsx artifact whose bytes carry the PK signature", async () => {
    await arrange(
      {
        filename: "table.xlsx",
        content_type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        size_bytes: PK_BYTES.length,
      },
      new Blob([PK_BYTES], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "table.xlsx",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "table.xlsx",
      sha256: "a".repeat(64),
    });
    expect(saved.saved).toBe(true);
    expect(invokeMock).toHaveBeenCalled();
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("xlsx");
  });

  it("refuses a png artifact whose bytes lack the PNG signature", async () => {
    await arrange(
      {
        kind: "figure",
        filename: "probe.png",
        content_type: "image/png",
      },
      new Blob([TEXT_BYTES], { type: "image/png" }),
      "probe.png",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "probe.png",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("accepts a png artifact whose bytes carry the PNG signature", async () => {
    await arrange(
      {
        kind: "figure",
        filename: "probe.png",
        content_type: "image/png",
        size_bytes: PNG_BYTES.length,
      },
      new Blob([PNG_BYTES], { type: "image/png" }),
      "probe.png",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "probe.png",
      sha256: "a".repeat(64),
    });
    expect(saved.saved).toBe(true);
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("png");
  });

  it("refuses a csv artifact whose bytes are binary", async () => {
    await arrange(
      {},
      new Blob([PNG_BYTES], { type: "text/csv" }),
      "ml-predictions.csv",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "ml-predictions.csv",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("accepts a json artifact whose bytes parse", async () => {
    await arrange(
      {
        filename: "table.json",
        content_type: "application/json",
      },
      new Blob([JSON_BYTES], { type: "application/json" }),
      "table.json",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "table.json",
      sha256: "a".repeat(64),
    });
    expect(saved.saved).toBe(true);
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("json");
  });

  it("refuses a json artifact whose bytes do not parse", async () => {
    await arrange(
      {
        filename: "table.json",
        content_type: "application/json",
      },
      new Blob([TEXT_BYTES], { type: "application/json" }),
      "table.json",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "table.json",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
  });

  it("accepts a registered SMI file only when it is non-empty UTF-8 text", async () => {
    await arrange(
      {
        filename: "structures.smi",
        content_type: "chemical/x-daylight-smiles; charset=utf-8",
      },
      new Blob([SMI_BYTES], { type: "chemical/x-daylight-smiles" }),
      "structures.smi",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "structures.smi",
      sha256: "a".repeat(64),
    });
    expect(saved.saved).toBe(true);
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("smi");
  });

  it("refuses binary bytes disguised as an SMI file", async () => {
    await arrange(
      {
        filename: "structures.smi",
        content_type: "chemical/x-daylight-smiles; charset=utf-8",
      },
      new Blob([PNG_BYTES], { type: "chemical/x-daylight-smiles" }),
      "structures.smi",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "structures.smi",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("accepts an SDF only when every record has M END and a $$$$ delimiter", async () => {
    await arrange(
      {
        filename: "structures.sdf",
        content_type: "chemical/x-mdl-sdfile; charset=utf-8",
      },
      new Blob([SDF_BYTES], { type: "chemical/x-mdl-sdfile" }),
      "structures.sdf",
    );
    const saved = await saveArtifact({
      artifact_id: "art-bin1",
      filename: "structures.sdf",
      sha256: "a".repeat(64),
    });
    expect(saved.saved).toBe(true);
    const payload = invokeMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload["extension"]).toBe("sdf");
  });

  it("refuses an SDF without a complete MDL record delimiter", async () => {
    await arrange(
      {
        filename: "structures.sdf",
        content_type: "chemical/x-mdl-sdfile; charset=utf-8",
      },
      new Blob(["ethanol\nM  END\n"], { type: "chemical/x-mdl-sdfile" }),
      "structures.sdf",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "structures.sdf",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("refuses an SDF record without the MDL M END terminator", async () => {
    await arrange(
      {
        filename: "structures.sdf",
        content_type: "chemical/x-mdl-sdfile; charset=utf-8",
      },
      new Blob(["ethanol\n", "$".repeat(4), "\n"], { type: "chemical/x-mdl-sdfile" }),
      "structures.sdf",
    );
    await expect(
      saveArtifact({
        artifact_id: "art-bin1",
        filename: "structures.sdf",
        sha256: "a".repeat(64),
      }),
    ).rejects.toBeInstanceOf(ArtifactFormatMismatchError);
    expect(invokeMock).not.toHaveBeenCalled();
  });

});
