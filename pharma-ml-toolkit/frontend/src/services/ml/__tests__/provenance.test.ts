import { beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock("@/services/api/client", () => ({
  api: {
    get: (path: string) => transport.get(path),
    post: (path: string, body: unknown) => transport.post(path, body),
  },
}));

import { mlProvenanceApi } from "@/services/ml/provenance";

const ARTIFACT = {
  artifact_id: "art-manifest-01",
  kind: "manifest",
  filename: "declared-experiment-manifest.json",
  content_type: "application/json; charset=utf-8",
  size_bytes: 320,
  sha256: "a".repeat(64),
  created_at: "2026-12-31T12:00:00Z",
  meta: { manifest_schema: "pharmaml-experiment-manifest/1" },
  provenance: { workflow: "ml" },
  download_url: "/api/v1/artifacts/art-manifest-01/download",
};

beforeEach(() => {
  transport.get.mockReset();
  transport.post.mockReset();
});

describe("ML provenance client", () => {
  it("reads and validates the runtime environment-card schema", async () => {
    transport.get.mockResolvedValue({
      schema: "pharmaml-environment-card/1",
      app_version: "1.2.314",
      python: { version: "3.12.10", implementation: "CPython" },
      platform: { system: "Windows", release: "11" },
      packages: { numpy: "2.3.0" },
      gpu: { available: null },
    });

    const answer = await mlProvenanceApi.environmentCard();

    expect(transport.get).toHaveBeenCalledWith(
      "/api/v1/ml/provenance/environment",
    );
    expect(answer.schema).toBe("pharmaml-environment-card/1");
    expect(answer["gpu"]).toEqual({ available: null });
  });

  it("refuses an unsupported environment-card schema", async () => {
    transport.get.mockResolvedValue({ schema: "unknown/99" });
    await expect(mlProvenanceApi.environmentCard()).rejects.toThrow(
      /unsupported environment-card schema/,
    );
  });

  it("creates an unsigned declared manifest over the registered dataset id", async () => {
    const manifest = {
      schema: "pharmaml-experiment-manifest/1",
      dataset: { name: "assay.csv", sha256: "b".repeat(64), size_bytes: 512 },
      parameters: { model: "ridge" },
      split_strategy: "scaffold-grouped",
      environment: { toolkit: "1.2.314" },
      notice: "User-declared metadata; not proof of a run.",
    };
    transport.post.mockResolvedValue({
      manifest,
      artifact: ARTIFACT,
      scientific_note: "This is an unsigned user declaration.",
    });

    const answer = await mlProvenanceApi.declaredManifest({
      dataset_id: "ds-1",
      split_strategy: "scaffold-grouped",
      parameters: { model: "ridge" },
    });

    expect(transport.post).toHaveBeenCalledWith(
      "/api/v1/ml/provenance/declared-manifest",
      {
        dataset_id: "ds-1",
        split_strategy: "scaffold-grouped",
        parameters: { model: "ridge" },
      },
    );
    expect(answer.manifest).toEqual(manifest);
    expect(answer.artifact.artifact_id).toBe("art-manifest-01");
    expect(answer.scientificNote).toContain("unsigned");
  });

  it("compares two JSON-only manifest objects and validates all flags", async () => {
    transport.post.mockResolvedValue({
      same_dataset_sha256: true,
      same_parameters: false,
      same_split_strategy: true,
      same_environment: true,
      notice: "Differences are descriptive.",
    });
    const first = { schema: "pharmaml-experiment-manifest/1", marker: "first" };
    const second = { schema: "pharmaml-experiment-manifest/1", marker: "second" };

    const answer = await mlProvenanceApi.compareManifests(first, second);

    expect(transport.post).toHaveBeenCalledWith(
      "/api/v1/ml/provenance/compare-manifests",
      { first, second },
    );
    expect(answer.same_parameters).toBe(false);
  });

  it("compares unsigned training records without a model-binary lane", async () => {
    transport.post.mockResolvedValue({
      same_dataset_sha256: true,
      same_input_processing: true,
      same_split: false,
      same_training: true,
      same_model_artifact_sha256: false,
      same_environment: true,
      source_status_after_run: { first: "unchanged", second: "changed" },
      held_out_metrics: { first: { rmse: 0.2 }, second: { rmse: 0.3 } },
      notice: "Unsigned records; matching metadata is not proof.",
    });

    const first = { schema: "pharmaml-cli-training-run/1", dataset: { sha256: "a" } };
    const second = { schema: "pharmaml-cli-training-run/1", dataset: { sha256: "b" } };
    const answer = await mlProvenanceApi.compareTrainingRecords(first, second);

    expect(transport.post).toHaveBeenCalledWith(
      "/api/v1/ml/provenance/compare-training-records",
      { first, second },
    );
    expect(answer.same_split).toBe(false);
    expect(answer["held_out_metrics"]).toBeDefined();
  });

  it("refuses an incomplete comparison response instead of inventing a match", async () => {
    transport.post.mockResolvedValue({
      same_dataset_sha256: true,
      notice: "incomplete",
    });
    await expect(
      mlProvenanceApi.compareManifests({}, {}),
    ).rejects.toThrow(/same_parameters flag/);
  });
});
