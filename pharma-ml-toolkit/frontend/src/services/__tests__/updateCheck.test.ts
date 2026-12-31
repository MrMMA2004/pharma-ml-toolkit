import { describe, expect, it } from "vitest";

import {
  checkForUpdate,
  compareVersions,
  manifestDownloads,
  parseUpdateManifest,
  UPDATE_MANIFEST_URL,
} from "../updateCheck";

function manifest(overrides: Record<string, unknown> = {}) {
  return {
    schema: "pharmaml-update-manifest/1",
    version: "1.2.314",
    channel: "stable",
    released: "2026-12-30",
    notes_url: "https://github.com/MrMMA2004/pharma-ml-toolkit/releases/tag/v1.2.314",
    downloads: {
      windows_exe: {
        url: "https://example.invalid/Setup.exe",
        sha256: "a".repeat(64),
        size_bytes: 653772925,
      },
      windows_msi: {
        url: "https://example.invalid/Studio.msi",
        sha256: "b".repeat(64),
        size_bytes: 860570457,
      },
    },
    ...overrides,
  };
}

describe("compareVersions", () => {
  it("orders dotted numbers numerically, never lexically", () => {
    expect(compareVersions("1.2.9", "1.2.10")).toBeLessThan(0);
    expect(compareVersions("1.10.0", "1.9.99")).toBeGreaterThan(0);
    expect(compareVersions("1.2.314", "1.2.314")).toBe(0);
    expect(compareVersions("2.0.0", "1.999.999")).toBeGreaterThan(0);
  });

  it("pads missing segments with zero and ignores channel suffixes", () => {
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("1.2.314-rc1", "1.2.314")).toBe(0);
    expect(compareVersions("1.3", "1.2.314")).toBeGreaterThan(0);
  });

  it("refuses non-numeric segments instead of guessing", () => {
    expect(() => compareVersions("abc", "1.2.314")).toThrow(/dotted-number/);
  });
});

describe("parseUpdateManifest", () => {
  it("accepts the generator's document and normalizes optional fields", () => {
    const parsed = parseUpdateManifest(manifest());
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe("1.2.314");
    expect(parsed?.channel).toBe("stable");
    expect(parsed?.released).toBe("2026-12-30");
    expect(parsed?.downloads.windows_exe?.size_bytes).toBe(653772925);
  });

  it("defaults the channel and tolerates missing download rows", () => {
    const parsed = parseUpdateManifest({
      schema: "pharmaml-update-manifest/1",
      version: "1.2.315",
      downloads: {},
    });
    expect(parsed?.channel).toBe("stable");
    expect(parsed?.released).toBeNull();
  });

  it("rejects foreign schemas, non-objects and empty versions", () => {
    expect(parseUpdateManifest(null)).toBeNull();
    expect(parseUpdateManifest("nope")).toBeNull();
    expect(parseUpdateManifest({ schema: "other/1", version: "1" })).toBeNull();
    expect(
      parseUpdateManifest({ schema: "pharmaml-update-manifest/1", version: "  " }),
    ).toBeNull();
  });

  it("drops download rows that lack a url or digest instead of failing whole", () => {
    const parsed = parseUpdateManifest(
      manifest({
        downloads: {
          windows_exe: { sha256: "a".repeat(64), size_bytes: 5 },
          windows_msi: { url: "https://example.invalid/m.msi", sha256: "b".repeat(64) },
        },
      }),
    );
    expect(parsed?.downloads.windows_exe).toBeUndefined();
    expect(parsed?.downloads.windows_msi?.size_bytes).toBe(0);
  });
});

describe("manifestDownloads", () => {
  it("labels the rows in installer order with their sizes", () => {
    const rows = manifestDownloads(parseUpdateManifest(manifest())!);
    expect(rows.map((row) => row.label)).toEqual([
      "Windows installer (EXE)",
      "Windows installer (MSI)",
    ]);
    const exeRow = rows.find((row) => row.label === "Windows installer (EXE)");
    expect(exeRow?.sizeBytes).toBe(653772925);
    expect(exeRow?.sha256).toBe("a".repeat(64));
  });

  it("returns an empty list when no download rows are present", () => {
    const parsed = parseUpdateManifest({
      schema: "pharmaml-update-manifest/1",
      version: "1.2.315",
      downloads: {},
    });
    expect(manifestDownloads(parsed!)).toEqual([]);
  });
});

describe("checkForUpdate", () => {
  it("reports an update when the manifest version is newer", async () => {
    const result = await checkForUpdate(
      "1.2.313",
      async () => manifest({ version: "1.2.314" }),
    );
    expect(result.status).toBe("update-available");
    if (result.status === "update-available") {
      expect(result.currentVersion).toBe("1.2.313");
      expect(result.latestVersion).toBe("1.2.314");
      expect(result.downloads.length).toBe(2);
      expect(result.notesUrl).toContain("v1.2.314");
    }
  });

  it("reports up-to-date when the manifest matches or is older", async () => {
    const same = await checkForUpdate("1.2.314", async () => manifest());
    expect(same.status).toBe("up-to-date");
    const newer = await checkForUpdate(
      "1.2.315",
      async () => manifest({ version: "1.2.314" }),
    );
    expect(newer.status).toBe("up-to-date");
  });

  it("maps a fetch rejection to the honest unavailable state", async () => {
    const offline = await checkForUpdate("1.2.314", async () => {
      throw new Error("NetworkError when attempting to fetch resource.");
    });
    expect(offline.status).toBe("unavailable");
    if (offline.status === "unavailable") {
      expect(offline.reason).toContain("NetworkError");
    }
  });

  it("maps a foreign body and a malformed version to invalid, never to an update", async () => {
    const foreign = await checkForUpdate("1.2.314", async () => ({ no: "manifest" }));
    expect(foreign.status).toBe("invalid");
    const malformed = await checkForUpdate("1.2.314", async () =>
      manifest({ version: "not-a-number" }),
    );
    expect(malformed.status).toBe("invalid");
  });

  it("passes the manifest URL through to the injected fetcher", async () => {
    let seen = "";
    await checkForUpdate("1.2.314", async (url) => {
      seen = url;
      return manifest();
    });
    expect(seen).toBe(UPDATE_MANIFEST_URL);
  });
});
