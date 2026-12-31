import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SimilarityBenchmarkPanel } from "@/features/datasets/SimilarityBenchmarkPanel";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const jobState = vi.hoisted(() => ({
  views: {} as Record<string, { view: Record<string, unknown> }>,
  cancel: vi.fn(),
}));

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.views[jobId] ?? null,
    cancel: jobState.cancel,
    refresh: vi.fn(),
  }),
}));

const chemistryMocks = vi.hoisted(() => ({ similarityBenchmark: vi.fn() }));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      ...actual.chemistryApi,
      similarityBenchmark: chemistryMocks.similarityBenchmark,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return { ...actual, jobsApi: { ...actual.jobsApi, result: jobsMocks.result } };
});

beforeEach(() => {
  jobState.views = {};
  jobState.cancel.mockReset().mockResolvedValue(undefined);
  chemistryMocks.similarityBenchmark.mockReset();
  jobsMocks.result.mockReset();
});

describe("SimilarityBenchmarkPanel", () => {
  it("runs a managed benchmark and forwards the backend metrics to the stage download surface", async () => {
    const onResult = vi.fn<(result: StageResultPayload | null) => void>();
    const jobId = "job-tanimoto-benchmark";
    chemistryMocks.similarityBenchmark.mockImplementation(async (options: { nMolecules: number; seed: number }) => {
      expect(options).toEqual({ nMolecules: 1024, seed: 42 });
      jobState.views[jobId] = {
        view: {
          state: "COMPLETED",
          result_ready: true,
          progress: 100,
          stage: "complete",
          error: null,
        },
      };
      return {
        job: { job_id: jobId },
        estimatedPeakMatrixBytes: 12_345_678,
        cancellationNote: "cooperative",
      };
    });
    jobsMocks.result.mockResolvedValue({
      job_id: jobId,
      result: {
        n_molecules: 1024,
        n_bits: 2048,
        density: 0.15,
        seed: 42,
        n_pairs: 1_048_576,
        elapsed_seconds: 0.125,
        pairs_per_second: 8_388_608,
        million_pairs_per_second: 8.388608,
        matrix_shape: [1024, 1024],
        matrix_dtype: "float64",
        diagonal_all_ones: true,
        diagonal_min: 1,
        diagonal_max: 1,
        off_diagonal_mean: 0.15,
        engine: "pharmaml.chem.similarity.tanimoto_matrix",
        timing_note: "Observation only.",
      },
    });

    render(<SimilarityBenchmarkPanel onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "Run Tanimoto benchmark" }));

    expect(await screen.findByText("8.389 M pairs/s")).toBeInTheDocument();
    expect(jobsMocks.result).toHaveBeenCalledWith(jobId);
    await waitFor(() => {
      expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({
        title: "Tanimoto performance benchmark",
        rows: expect.arrayContaining([
          expect.objectContaining({ metric: "molecules", value: 1024 }),
          expect.objectContaining({ metric: "million_pairs_per_second", value: 8.388608 }),
          expect.objectContaining({ metric: "estimated_peak_matrix_bytes", value: 12_345_678 }),
        ]),
      }));
    });
  });

  it("blocks molecule counts outside 64–4096 or not divisible by 64", () => {
    const onResult = vi.fn<(result: StageResultPayload | null) => void>();
    render(<SimilarityBenchmarkPanel onResult={onResult} />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Benchmark molecule count" }), {
      target: { value: "65" },
    });
    expect(screen.getByRole("button", { name: "Run Tanimoto benchmark" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("multiple of 64");
    expect(chemistryMocks.similarityBenchmark).not.toHaveBeenCalled();
  });

  it("uses the tracked cooperative cancellation action while the job is active", async () => {
    const onResult = vi.fn<(result: StageResultPayload | null) => void>();
    const jobId = "job-tanimoto-running";
    chemistryMocks.similarityBenchmark.mockImplementation(async () => {
      jobState.views[jobId] = {
        view: {
          state: "RUNNING",
          result_ready: false,
          progress: 40,
          stage: "matrix",
          error: null,
        },
      };
      return {
        job: { job_id: jobId },
        estimatedPeakMatrixBytes: 1000,
        cancellationNote: "cooperative",
      };
    });
    render(<SimilarityBenchmarkPanel onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "Run Tanimoto benchmark" }));
    await screen.findByRole("button", { name: "Cancel benchmark" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel benchmark" }));
    await waitFor(() => expect(jobState.cancel).toHaveBeenCalled());
  });
});
