/**
 * DS-1 — the split response parser's narrowing lane.
 *
 * The page tests mock `datasetsApi.split` at the module boundary, so
 * the parser itself is pinned here: the strategy/census fields narrow
 * honestly (unknown literals fall to null, malformed census entries
 * degrade per-side, shared_groups filters to strings) and the legacy
 * answer (no strategy, no census) still parses.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { datasetsApi } from "@/services/datasets/client";
import { api } from "@/services/api/client";

vi.mock("@/services/api/client", () => ({
  api: { get: vi.fn(), post: vi.fn(), del: vi.fn() },
}));

const post = vi.mocked(api.post);

const SIDES = {
  train: {
    rows: 96,
    columns: ["smiles", "y"],
    preview: {
      columns: ["smiles", "y"],
      dtypes: {},
      n_rows: 96,
      returned: 3,
      rows: [["CCO", 1]],
    },
  },
  test: {
    rows: 32,
    columns: ["smiles", "y"],
    preview: {
      columns: ["smiles", "y"],
      dtypes: {},
      n_rows: 32,
      returned: 3,
      rows: [["CCC", 0]],
    },
  },
};

/** the full SplitRequest the generated type requires */
const REQ = {
  test_size: 0.2,
  stratify: true,
  random_state: 42,
  mode: "sync" as const,
};

beforeEach(() => {
  post.mockReset();
});

describe("parseSplitResponse — the DS-1 strategy fields", () => {
  it("narrows the scaffold answer: strategy, smiles_column, census, verdict", async () => {
    post.mockResolvedValueOnce({
      target: "y",
      stratified: false,
      random_state: 42,
      strategy: "scaffold",
      smiles_column: "smiles",
      group_column: null,
      group_census: {
        train: { n_groups: 5, top_groups: [["c1ccccc1", 40]] },
        test: { n_groups: 2, top_groups: [["", 8]] },
        shared_groups: [],
      },
      sides: SIDES,
      n_rows: 128,
    });
    const r = await datasetsApi.split("ds-1", REQ);
    expect(r.strategy).toBe("scaffold");
    expect(r.smiles_column).toBe("smiles");
    expect(r.group_census).not.toBeNull();
    const train = r.group_census?.sides.train;
    expect(train).toBeDefined();
    expect(train?.n_groups).toBe(5);
    expect(train?.top_groups[0]).toEqual(["c1ccccc1", 40]);
    expect(r.group_census?.shared_groups).toEqual([]);
    expect(r.sides.train?.rows).toBe(96);
  });

  it("an unknown strategy literal degrades to null — never a fabricated one", async () => {
    post.mockResolvedValueOnce({
      target: null,
      stratified: true,
      random_state: 7,
      strategy: "definitely-not-a-strategy",
      smiles_column: null,
      group_column: null,
      group_census: null,
      sides: SIDES,
      n_rows: 128,
    });
    const r = await datasetsApi.split("ds-1", REQ);
    expect(r.strategy).toBeNull();
    expect(r.group_census).toBeNull();
  });

  it("the legacy answer (no strategy, no census) parses unchanged", async () => {
    post.mockResolvedValueOnce({
      target: "y",
      stratified: true,
      random_state: 42,
      strategy: null,
      smiles_column: null,
      group_column: null,
      group_census: null,
      sides: SIDES,
      n_rows: 128,
    });
    const r = await datasetsApi.split("ds-1", REQ);
    expect(r.strategy).toBeNull();
    expect(r.group_census).toBeNull();
    expect(r.stratified).toBe(true);
  });

  it("a malformed census degrades honestly: non-string shared entries dropped, odd sides skipped", async () => {
    post.mockResolvedValueOnce({
      target: null,
      stratified: false,
      random_state: 1,
      strategy: "group",
      smiles_column: null,
      group_column: "batch",
      group_census: {
        train: { n_groups: 3, top_groups: [["b1", 9], [7, "x"], ["b2", 4]] },
        "not-an-object": 12,
        shared_groups: ["b1", 42, null],
      },
      sides: SIDES,
      n_rows: 128,
    });
    const r = await datasetsApi.split("ds-1", REQ);
    const train = r.group_census?.sides.train;
    expect(train).toBeDefined();
    expect(train?.n_groups).toBe(3);
    // malformed top-group entries degrade to ("", 0) — never thrown
    const top = train?.top_groups ?? [];
    expect(top).toHaveLength(3);
    expect(top[1]).toEqual(["", 0]);
    expect(top[2]).toEqual(["b2", 4]);
    expect(r.group_census?.shared_groups).toEqual(["b1"]);
  });
});

// ---------------------------------------------------------------------------
// part33 Phase 3.1 (VIZ-01) — the aligned batch column/matrix lane.
//
// The page tests mock `datasetsApi.columnsBatch` at the module boundary,
// so the parser and the request shape are pinned here: ONE bounded POST
// carrying the ordered columns, the aligned answer narrowed honestly
// (row_index preserved, unknown kinds degrade to "other", non-numeric
// cells degrade to null per the mask), the limit clamped into
// [1, 2000] client-side, and a broken aligned answer (no row_index /
// no values) throwing instead of fabricating row identity.
// ---------------------------------------------------------------------------

/** the backend's batch answer for a truncated 2-column aligned pull */
const BATCH = {
  dataset_id: "ds-9",
  columns: ["MW", "logP"],
  dtypes: { MW: "float64", logP: "float64" },
  kinds: { MW: "numeric", logP: "numeric" },
  n_rows: 6,
  returned: 4,
  truncated: true,
  row_index: [0, 1, 2, 3],
  values: {
    MW: [312.4, 289.7, 341.2, 266.3],
    logP: [2.1, 1.55, 3.02, 0.87],
  },
  null_masks: {
    MW: [false, false, false, false],
    logP: [false, false, false, false],
  },
  null_counts: { MW: 0, logP: 0 },
};

const BATCH_PATH = "/api/v1/datasets/ds-9/columns/batch";

describe("columnsBatch — the aligned batch contract (part33 Phase 3.1)", () => {
  it("posts one bounded aligned pull and narrows the answer", async () => {
    post.mockResolvedValueOnce(BATCH);
    const r = await datasetsApi.columnsBatch("ds-9", ["MW", "logP"], 1000);
    expect(post).toHaveBeenCalledWith(BATCH_PATH, {
      columns: ["MW", "logP"],
      limit: 1000,
    });
    expect(r.dataset_id).toBe("ds-9");
    expect(r.columns).toEqual(["MW", "logP"]);
    expect(r.n_rows).toBe(6);
    expect(r.returned).toBe(4);
    expect(r.truncated).toBe(true);
    expect(r.row_index).toEqual([0, 1, 2, 3]);
    expect(r.values.MW?.[0]).toBe(312.4);
    expect(r.dtypes.MW).toBe("float64");
    expect(r.kinds.logP).toBe("numeric");
    expect(r.null_masks.logP?.[2]).toBe(false);
    expect(r.null_counts.logP).toBe(0);
  });

  it("clamps the limit into [1, 2000] before the request", async () => {
    post.mockResolvedValueOnce(BATCH);
    await datasetsApi.columnsBatch("ds-9", ["MW"], 5000);
    expect(post).toHaveBeenLastCalledWith(BATCH_PATH, {
      columns: ["MW"],
      limit: 2000,
    });
    post.mockResolvedValueOnce(BATCH);
    await datasetsApi.columnsBatch("ds-9", ["MW"], 0);
    expect(post).toHaveBeenLastCalledWith(BATCH_PATH, {
      columns: ["MW"],
      limit: 1,
    });
    post.mockResolvedValueOnce(BATCH);
    await datasetsApi.columnsBatch("ds-9", ["MW"]);
    expect(post).toHaveBeenLastCalledWith(BATCH_PATH, {
      columns: ["MW"],
      limit: 1000,
    });
  });

  it("an unknown kind literal degrades to other — never a fabricated one", async () => {
    post.mockResolvedValueOnce({ ...BATCH, kinds: { MW: "quantum" } });
    const r = await datasetsApi.columnsBatch("ds-9", ["MW"]);
    expect(r.kinds.MW).toBe("other");
  });

  it("non-numeric cells degrade to null, string cells ride through", async () => {
    post.mockResolvedValueOnce({
      ...BATCH,
      columns: ["MW", "name"],
      values: { MW: ["oops", 2, null, 4], name: ["a", "b", "c", "d"] },
    });
    const r = await datasetsApi.columnsBatch("ds-9", ["MW", "name"]);
    expect(r.values.MW?.[0]).toBe("oops");
    expect(r.values.MW?.[2]).toBeNull();
    expect(r.values.name?.[3]).toBe("d");
  });

  it("a malformed aligned answer (no row_index) throws honestly", async () => {
    post.mockResolvedValueOnce({ dataset_id: "ds-9", values: { MW: [1] } });
    await expect(datasetsApi.columnsBatch("ds-9", ["MW"])).rejects.toThrow(
      /columns batch/,
    );
  });

  it("a malformed aligned answer (no values) throws honestly", async () => {
    post.mockResolvedValueOnce({ dataset_id: "ds-9", row_index: [0] });
    await expect(datasetsApi.columnsBatch("ds-9", ["MW"])).rejects.toThrow(
      /columns batch/,
    );
  });
});

describe("datasetsApi.datasetCard — the part35 card-export lane", () => {
  const get = vi.mocked(api.get);
  const ARTIFACT = {
    artifact_id: "art-card-1",
    kind: "dataset_card",
    filename: "data-card.md",
    content_type: "text/markdown; charset=utf-8",
    size_bytes: 321,
    sha256: "abc",
    created_at: "2026-12-28T00:00:00+00:00",
    meta: { dataset_id: "ds-9", fmt: "md" },
    provenance: { workflow: "datasets", dataset_id: "ds-9" },
    download_url: "/api/v1/artifacts/art-card-1/download",
  };

  it("requests the canonical GET route with fmt and parses the artifact", async () => {
    get.mockReset();
    get.mockResolvedValueOnce({
      fmt: "md",
      markdown: "# Dataset card",
      html: "",
      artifact: ARTIFACT,
    });
    const card = await datasetsApi.datasetCard("ds-9", "md");
    expect(get).toHaveBeenCalledWith(
      "/api/v1/datasets/ds-9/dataset-card?fmt=md",
    );
    expect(card.markdown).toBe("# Dataset card");
    expect(card.artifact.artifact_id).toBe("art-card-1");
  });

  it("throws honestly when the artifact is missing", async () => {
    get.mockReset();
    get.mockResolvedValueOnce({ fmt: "md", markdown: "x", html: "", artifact: null });
    await expect(datasetsApi.datasetCard("ds-9")).rejects.toThrow(
      /dataset card ds-9/,
    );
  });
});
