import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiSchemaError,
  capabilitiesApi,
  parseCapabilityCensus,
} from "@/services/capabilities/client";
import { api } from "@/services/api/client";

/**
 * INT-1 (the roadmap's row 25) — the capability-census client's own
 * contract: the narrowed DTOs, the malformed-payload throws, and the
 * one read-only GET the card rides.
 */

vi.mock("@/services/api/client", () => ({
  api: { get: vi.fn() },
}));

const row = (overrides: Record<string, unknown> = {}) => ({
  capability_id: "ml.scaffold-split",
  name: "Scaffold-aware splitting",
  card: "machine-learning",
  workspace: "machine-learning",
  status: "integrated",
  tests: ["tests/test_frontend_ml_split.py"],
  optional_deps: [],
  ...overrides,
});

const PAYLOAD = {
  total: 2,
  by_card: { "machine-learning": 2 },
  by_status: { integrated: 1, cli: 1 },
  capabilities: [
    row(),
    row({
      capability_id: "md.plumed",
      name: "PLUMED CV parsing",
      card: "molecular-dynamics",
      workspace: "molecular-dynamics",
      status: "cli",
      tests: ["tests/test_md_cv.py", "tests/test_md_plumed.py"],
      optional_deps: ["mdanalysis", "plumed"],
    }),
  ],
};

describe("the capability-census client pair", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset();
  });

  it("narrows the wire DTO — the rows, the counts, the four-literal status", () => {
    const view = parseCapabilityCensus(PAYLOAD, "census");
    expect(view.total).toBe(2);
    expect(view.by_status).toEqual({ integrated: 1, cli: 1 });
    expect(view.by_card).toEqual({ "machine-learning": 2 });
    expect(view.capabilities).toHaveLength(2);
    const cliRow = view.capabilities.find((r) => r.status === "cli");
    expect(cliRow).toBeDefined();
    expect(cliRow?.tests).toEqual([
      "tests/test_md_cv.py",
      "tests/test_md_plumed.py",
    ]);
    expect(cliRow?.optional_deps).toEqual([
      "mdanalysis",
      "plumed",
    ]);
  });

  it("throws on a total that disagrees with the rows", () => {
    expect(() =>
      parseCapabilityCensus({ ...PAYLOAD, total: 3 }, "census"),
    ).toThrow(ApiSchemaError);
  });

  it("throws on a status outside the registry's own four literals", () => {
    expect(() =>
      parseCapabilityCensus(
        {
          ...PAYLOAD,
          capabilities: [
            row(),
            row({ capability_id: "ml.engine-only", status: "engine-only" }),
          ],
        },
        "census",
      ),
    ).toThrow(/four literals/);
  });

  it("throws on a duplicate capability_id", () => {
    expect(() =>
      parseCapabilityCensus(
        { ...PAYLOAD, capabilities: [row(), row()] },
        "census",
      ),
    ).toThrow(/duplicate capability_id/);
  });

  it("throws when capabilities is not an array or a count is not a count", () => {
    expect(() =>
      parseCapabilityCensus({ ...PAYLOAD, capabilities: "no" }, "census"),
    ).toThrow(/must be an array/);
    expect(() =>
      parseCapabilityCensus(
        { ...PAYLOAD, by_status: { integrated: "many" } },
        "census",
      ),
    ).toThrow(/non-negative integer/);
  });

  it("rides the one read-only GET the card needs", async () => {
    vi.mocked(api.get).mockResolvedValueOnce(PAYLOAD);
    const view = await capabilitiesApi.capabilities();
    expect(api.get).toHaveBeenCalledWith("/api/v1/capabilities");
    expect(view.total).toBe(2);
  });
});

describe("the capability DETAIL lane (the r426 connect-up)", () => {
  const DETAIL = {
    capability_id: "ml.scaffold-split",
    name: "Scaffold-aware splitting",
    backend_module: "pharmaml.ml.splits",
    frontend_module: null,
    public_api: ["scaffold_split", "ScaffoldSplitter"],
    card: "machine-learning",
    workspace: "machine-learning",
    status: "integrated",
    tests: ["tests/test_frontend_ml_split.py"],
    optional_deps: [],
    engines: ["scikit-learn"],
  };

  beforeEach(() => {
    vi.mocked(api.get).mockReset();
  });

  it("fetches one capability's FULL record at the encoded detail path", async () => {
    vi.mocked(api.get).mockResolvedValueOnce(DETAIL);
    const detail = await capabilitiesApi.capability("ml.scaffold-split");
    expect(api.get).toHaveBeenCalledWith("/api/v1/capabilities/ml.scaffold-split");
    // the fields the census projection omits are carried by the detail
    expect(detail.backend_module).toBe("pharmaml.ml.splits");
    expect(detail.public_api).toEqual(["scaffold_split", "ScaffoldSplitter"]);
    expect(detail.engines).toEqual(["scikit-learn"]);
    expect(detail.status).toBe("integrated");
  });

  it("encodes the capability_id like every house id", async () => {
    vi.mocked(api.get).mockResolvedValueOnce(DETAIL);
    await capabilitiesApi.capability("ml odd id");
    expect(api.get).toHaveBeenCalledWith(
      "/api/v1/capabilities/ml%20odd%20id",
    );
  });




  it("rejects malformed card/workspace metadata in a detail record", async () => {
    const malformed = { ...DETAIL, workspace: null };
    vi.mocked(api.get).mockResolvedValueOnce(malformed);
    await expect(capabilitiesApi.capability("ml.bench")).rejects.toThrow(
      /workspace is malformed/,
    );
  });

  it("accepts a frontend-only capability with an explicit UI source", async () => {
    const frontendOnly = {
      ...DETAIL,
      backend_module: null,
      frontend_module: "frontend/src/features/workflows/search.ts",
      public_api: ["searchWorkflows"],
    };
    vi.mocked(api.get).mockResolvedValueOnce(frontendOnly);
    const detail = await capabilitiesApi.capability("intro.search");
    expect(detail.backend_module).toBeNull();
    expect(detail.frontend_module).toBe("frontend/src/features/workflows/search.ts");
    expect(detail.public_api).toEqual(["searchWorkflows"]);
  });

  it("refuses the route's null body (an unknown id) as the typed refusal", async () => {
    vi.mocked(api.get).mockResolvedValueOnce(null);
    await expect(capabilitiesApi.capability("no.such")).rejects.toThrow(
      /returned no record/,
    );
  });

  it("refuses a drifted detail row (a missing backend_module)", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      ...DETAIL,
      backend_module: "",
    });
    await expect(capabilitiesApi.capability("ml.scaffold-split")).rejects.toThrow(
      ApiSchemaError,
    );
  });
});
