/**
 * part16 §15.3 (Phase 12) — the model-registry client operations'
 * own contract.
 *
 * The registry projection's three additions to the ML client (the
 * catalog's full listing, the evict lane, the export lane) narrowed
 * through the house parse pattern: the transport is mocked at the
 * module boundary only — the request shapes, the parse guards, and
 * the honest error verdicts for drifted payloads are the real ones.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.hoisted(() => vi.fn());
const postMock = vi.hoisted(() => vi.fn());
const deleteMock = vi.hoisted(() => vi.fn());
const postFormMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/api/client", () => ({
  api: {
    get: (path: string) => getMock(path),
    post: (path: string, body?: unknown) => postMock(path, body),
    delete: (path: string) => deleteMock(path),
    postForm: (path: string, form: FormData) => postFormMock(path, form),
  },
}));

import { mlApi } from "@/services/ml/client";

const CATALOG_ENTRY = {
  name: "logistic_regression",
  task: "classification",
  available: true,
  requires: null,
  notes: "the linear baseline",
  probability: "native",
};

const TRAINED_VIEW = {
  model_id: "mdl-4f0a9c21b7d3",
  name: "logistic_regression",
  task: "classification",
  dataset_id: "ds-20250601-0001",
  target: "activity",
  features: ["molwt", "logp"],
  n_train_rows: 96,
  best_params: { C: 0.5 },
  cv_scores: [0.91, 0.92],
  cv_mean: 0.915,
  cv_std: 0.01,
  fit_seconds: 0.21,
  created_at: "2025-06-01T10:00:03+00:00",
};

const ARTIFACT_VIEW = {
  artifact_id: "art-20250601-0001",
  kind: "model",
  filename: "logistic_regression-model.joblib",
  content_type: "application/octet-stream",
  size_bytes: 1837,
  sha256:
    "0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f",
  created_at: "2025-06-01T10:01:00+00:00",
  meta: { model_name: "logistic_regression", task: "classification" },
  provenance: {},
  download_url: "/api/v1/artifacts/art-20250601-0001/download",
};

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  deleteMock.mockReset();
  postFormMock.mockReset();
});

describe("mlApi.catalog — the §15.3 full listing (part16 Phase 12)", () => {
  it("omits the task parameter when the whole catalog is asked for", async () => {
    getMock.mockResolvedValue({ models: [CATALOG_ENTRY] });
    const answer = await mlApi.catalog(undefined, false);
    expect(answer.models).toHaveLength(1);
    expect(getMock).toHaveBeenCalledWith(
      "/api/v1/ml/models?only_available=false",
    );
  });

  it("keeps the task parameter on the filtered listing", async () => {
    getMock.mockResolvedValue({ models: [CATALOG_ENTRY] });
    await mlApi.catalog("classification", true);
    expect(getMock).toHaveBeenCalledWith(
      "/api/v1/ml/models?task=classification&only_available=true",
    );
  });

  it("narrows the entries — the seven catalog keys, the honest requires null, the r762 params default", async () => {
    getMock.mockResolvedValue({
      models: [
        // the r762 shape: the params block carries the registry's own
        // default search grid per parameter
        {
          ...CATALOG_ENTRY,
          params: { C: [0.01, 0.1, 1.0], penalty: ["l2", "l1"] },
        },
        // the pre-r762 shape: no params block at all — the entry keeps
        // working through the {} default, never a thrown schema guard
        {
          name: "xgboost",
          task: "both",
          available: false,
          requires: "xgboost",
          notes: "the boosted lane",
          probability: "native",
        },
      ],
    });
    const answer = await mlApi.catalog(undefined, false);
    expect(answer.models[0]).toEqual({
      ...CATALOG_ENTRY,
      params: { C: [0.01, 0.1, 1.0], penalty: ["l2", "l1"] },
    });
    // the entry without the block parses through the {} default
    expect(answer.models[1]?.params).toEqual({});
    expect(answer.models[1]?.available).toBe(false);
    expect(answer.models[1]?.requires).toBe("xgboost");
  });

  it("degrades a missing models array to the empty listing", async () => {
    getMock.mockResolvedValue({});
    const answer = await mlApi.catalog(undefined, false);
    expect(answer.models).toEqual([]);
  });
});

describe("mlApi.evictTrained — the registry's deletion lane (§15.3)", () => {
  it("targets the trained-model path and narrows the evict answer", async () => {
    deleteMock.mockResolvedValue({ evicted: TRAINED_VIEW.model_id, remaining: 2 });
    const answer = await mlApi.evictTrained(TRAINED_VIEW.model_id);
    expect(deleteMock).toHaveBeenCalledWith(
      `/api/v1/ml/trained/${TRAINED_VIEW.model_id}`,
    );
    expect(answer).toEqual({ evicted: TRAINED_VIEW.model_id, remaining: 2 });
  });

  it("URL-encodes the model id", async () => {
    deleteMock.mockResolvedValue({ evicted: "a b", remaining: 0 });
    await mlApi.evictTrained("a b");
    expect(deleteMock).toHaveBeenCalledWith("/api/v1/ml/trained/a%20b");
  });

  it("refuses a drifted evict answer (no silent undefined)", async () => {
    deleteMock.mockResolvedValue({ evicted: 7 });
    await expect(mlApi.evictTrained("mdl-x")).rejects.toThrow(
      /evicted field is not a string/,
    );
  });

  it("refuses an answer missing the remaining count", async () => {
    deleteMock.mockResolvedValue({ evicted: "mdl-x" });
    await expect(mlApi.evictTrained("mdl-x")).rejects.toThrow(
      /remaining field is not a number/,
    );
  });
});

describe("mlApi.exportTrained — the registry's export lane (§15.3)", () => {
  it("posts the model id to the artifacts route and narrows the artifact", async () => {
    postMock.mockResolvedValue({ artifact: ARTIFACT_VIEW });
    const artifact = await mlApi.exportTrained(TRAINED_VIEW.model_id);
    expect(postMock).toHaveBeenCalledWith("/api/v1/artifacts/model", {
      model_id: TRAINED_VIEW.model_id,
    });
    expect(artifact.artifact_id).toBe(ARTIFACT_VIEW.artifact_id);
    expect(artifact.kind).toBe("model");
    expect(artifact.filename.endsWith(".joblib")).toBe(true);
  });

  it("carries the optional filename through the request body", async () => {
    postMock.mockResolvedValue({ artifact: ARTIFACT_VIEW });
    await mlApi.exportTrained(TRAINED_VIEW.model_id, "baseline");
    expect(postMock).toHaveBeenCalledWith("/api/v1/artifacts/model", {
      model_id: TRAINED_VIEW.model_id,
      filename: "baseline",
    });
  });

  it("refuses a drifted export answer (the artifact block missing)", async () => {
    postMock.mockResolvedValue({});
    await expect(mlApi.exportTrained("mdl-x")).rejects.toThrow();
  });
});

describe("mlApi.importBundle — the r762 import lane", () => {
  const BUNDLE_FILE = new File([new Uint8Array([1, 2, 3])], "ridge.joblib", {
    type: "application/octet-stream",
  });

  /** The route's own answer shape (r762), verbatim. */
  const IMPORT_ANSWER = {
    imported: true,
    model: { ...TRAINED_VIEW, dataset_id: null, n_train_rows: 0 },
    bundle: {
      name: "ridge",
      task: "regression",
      features: ["molwt", "logp"],
      target: "y",
      best_params: { alpha: 1.0 },
      metrics: { rmse: 0.4 },
      pharmaml_version: "1.2.240",
      sklearn_version: "1.5.0",
      trained_at: "2026-12-01T00:00:00Z",
      feature_ranges: true,
      feature_distributions: false,
      size_bytes: 1837,
    },
    version_warning: null,
    remaining: 2,
  };

  it("posts the multipart file to the import route and narrows the answer", async () => {
    postFormMock.mockResolvedValue(IMPORT_ANSWER);
    const answer = await mlApi.importBundle(BUNDLE_FILE);
    expect(postFormMock).toHaveBeenCalledTimes(1);
    const [path, form] = postFormMock.mock.calls[0]! as [
      string,
      FormData,
    ];
    expect(path).toBe("/api/v1/ml/import");
    // the multipart lane: the browser owns the boundary — the file
    // rides the `file` field under its own name
    expect(form.get("file")).toBeInstanceOf(File);
    expect((form.get("file") as File).name).toBe("ridge.joblib");
    // the model view parses through the shared trained-model parser
    expect(answer.model.model_id).toBe(TRAINED_VIEW.model_id);
    expect(answer.model.dataset_id).toBeNull();
    // the bundle's provenance rides verbatim
    expect(answer.bundle.sklearn_version).toBe("1.5.0");
    expect(answer.bundle.feature_ranges).toBe(true);
    expect(answer.remaining).toBe(2);
    // the version warning stays the honest null
    expect(answer.version_warning).toBeNull();
  });

  it("preserves null dataset and target metadata for a portable imported model", async () => {
    postFormMock.mockResolvedValue({
      ...IMPORT_ANSWER,
      model: {
        ...IMPORT_ANSWER.model,
        dataset_id: null,
        target: null,
      },
    });
    const answer = await mlApi.importBundle(BUNDLE_FILE);
    expect(answer.model.dataset_id).toBeNull();
    expect(answer.model.target).toBeNull();
    expect(answer.model.features).toEqual(["molwt", "logp"]);
  });

  it("carries the version-skew warning through verbatim (never silently dropped)", async () => {
    postFormMock.mockResolvedValue({
      ...IMPORT_ANSWER,
      version_warning:
        "trained with sklearn 1.5.0, runtime is 1.4.2 — re-validate predictions before drawing conclusions",
    });
    const answer = await mlApi.importBundle(BUNDLE_FILE);
    expect(answer.version_warning).toContain("trained with sklearn 1.5.0");
  });

  it("refuses a drifted answer (the imported flag not true)", async () => {
    postFormMock.mockResolvedValue({ ...IMPORT_ANSWER, imported: false });
    await expect(mlApi.importBundle(BUNDLE_FILE)).rejects.toThrow();
  });

  it("refuses an answer missing the bundle block", async () => {
    postFormMock.mockResolvedValue({ imported: true, model: TRAINED_VIEW });
    await expect(mlApi.importBundle(BUNDLE_FILE)).rejects.toThrow();
  });
});
