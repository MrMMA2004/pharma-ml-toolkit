import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./dlStageNav";
import {
  parseComputeDevicesReport,
  type ComputeDevicesReport,
} from "@/services/system/compute";

/**
 * part26 R16 — the DL page's device-control wiring, end to end over the
 * real page mount:
 *
 *   the selector's option list comes from the MEASURED
 *   `/system/compute-devices` report (services mocked at the network
 *   boundary only — the real parsers, the real page state machine and
 *   the real DOM ride the lane): a CPU-only host renders auto+cpu and
 *   NO cuda row at all (never a fake GPU selector), a CUDA host renders
 *   the cuda row carrying the device's own measured name, a failed or
 *   pending report keeps the page honest (cuda is never offered
 *   unverified), and the picked token rides the train request's
 *   `hyperparams.device` verbatim.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));

vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/dl/client")>();
  // the REAL parsers ride the page under test; only the network
  // boundary is faked
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

// part26 R16 — the capability-report boundary: only the fetch is
// faked; the parse + the honest option-list builders stay real
const systemMocks = vi.hoisted(() => ({ computeDevices: vi.fn() }));
vi.mock("@/services/system/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/system/client")>();
  return {
    ...actual,
    systemApi: {
      ...actual.systemApi,
      computeDevices: systemMocks.computeDevices,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

const CATALOG = {
  networks: [
    {
      network: "deep_mlp",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { hidden_layers: [64, 32], lr: 0.01, epochs: 50 },
      train_url: "/api/v1/dl/train",
    },
  ],
  predict_url: "/api/v1/ml/predict",
  note: "predictions for a DL-trained model run through the single session prediction path",
  gnn: {
    convs: [],
    pools: [],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
};

const JOB = {
  job_id: "job-r16-device",
  operation: "dl.train",
  category: "deep-learning",
  state: "RUNNING",
  progress: 5,
  stage: "queued",
  error: null,
  created_at: "2026-12-06T00:00:00Z",
  configuration: {},
  result_ready: false,
};

/** The measured CPU-only answer (this sandbox host's own shape). */
function cpuOnlyReport(): ComputeDevicesReport {
  return parseComputeDevicesReport(
    {
      backend: { name: "pharmaml", version: "1.2.240" },
      measuredAt: "2026-12-06T04:44:38.969944+00:00",
      computeDevices: {
        dl: {
          family: "dl",
          engine: "torch",
          importable: true,
          version: "2.14.1+cpu",
          cpuAvailable: true,
          cudaAvailable: false,
          cudaBuildVersion: null,
          deviceCount: 0,
          devices: [],
          deviceTokens: ["auto", "cpu"],
          autoResolvesTo: "cpu",
          reason:
            "torch.cuda.is_available() is False on this host (torch " +
            "2.14.1+cpu; the build carries no CUDA runtime) — the cuda " +
            "token is NOT offered",
          probe: "torch.cuda.is_available()",
        },
        boosting: {
          family: "boosting",
          gpuEnabled: false,
          engines: [
            {
              name: "xgboost",
              importable: true,
              version: "2.1.3",
              gpuSupport: "build-only",
              reason: "the device='cuda' probe fit fell back to CPU",
              probe: "xgboost.build_info() + one XGBClassifier(device='cuda') fit",
            },
          ],
          note: "measured",
        },
        docking: {
          family: "docking",
          gpuEnabled: false,
          engines: [
            {
              name: "vina",
              gpuCapable: false,
              availableOnHost: true,
              note: "CPU docking engine — no GPU execution mode",
            },
          ],
          gpuCapableEngines: [],
          note: "measured",
        },
      },
      scope: {
        implemented: ["the DL family's measured device report"],
        notImplemented: ["a boosting/docking GPU device selector"],
        note: "Every claim is measured at runtime.",
      },
    },
    "compute",
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  dlMocks.networks.mockResolvedValue(CATALOG);
  datasetsMocks.list.mockResolvedValue({
    datasets: [
      {
        dataset_id: "ds-binary",
        name: "binary.csv",
        shape: [24, 3],
        target: "y",
        task: "classification",
        created_at: "2026-12-06T00:00:00Z",
      },
    ],
  });
  datasetsMocks.view.mockResolvedValue({
    dataset_id: "ds-binary",
    name: "binary.csv",
    source_filename: "binary.csv",
    size_bytes: 256,
    shape: [24, 3],
    columns: ["x1", "x2", "y"],
    target: "y",
    task: "classification",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: [0, 1],
    class_counts: { 0: 12, 1: 12 },
    dropped_columns: [],
    categorical_columns: [],
    summary: {},
    created_at: "2026-12-06T00:00:00Z",
  });
  dlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
  // the honest default: this host's own measured (CPU-only) report
  systemMocks.computeDevices.mockResolvedValue(cpuOnlyReport());
});

async function driveToConfigureTraining() {
  await renderAtStage("Select Dataset");
  const rows = await screen.findAllByText("binary.csv");
  await userEvent.click(rows[0]!);
  await gotoStage("Select Architecture");
  await waitFor(() => {
    expect(screen.getAllByText("deep_mlp").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getAllByText("deep_mlp")[0]!);
  await gotoStage("Configure Training");
}

async function openDeviceSelect(): Promise<HTMLSelectElement> {
  return (await screen.findByRole("combobox", {
    name: "device",
  })) as HTMLSelectElement;
}

function optionValues(select: HTMLSelectElement): string[] {
  return within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
}

describe("DLPage stage 6 — the capability-aware device selector (part26 R16)", () => {
  it("a CPU-only host renders auto+cpu only — no cuda row at all — and the picked token rides the request", async () => {
    await driveToConfigureTraining();

    const select = await openDeviceSelect();
    await waitFor(() => {
      // the report has landed: the honest measured labels ride
      expect(
        within(select).getByRole("option", {
          name: "auto (CPU — no CUDA device visible)",
        }),
      ).toBeInTheDocument();
    });
    expect(optionValues(select)).toEqual(["auto", "cpu"]);
    // no option whose own label IS the cuda token — never a fake GPU
    // selector (the auto row's honest "no CUDA device visible"
    // disclosure is not a cuda option)
    expect(
      within(select).queryAllByRole("option", { name: /^cuda\b/i }),
    ).toEqual([]);

    // the report's own measured reason rides as the note, verbatim
    expect(
      await screen.findByText(/torch\.cuda\.is_available\(\) is False/),
    ).toBeInTheDocument();

    // the picked token rides the train request's hyperparams.device
    await userEvent.selectOptions(select, "cpu");
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["device"]).toBe(
      "cpu",
    );
  });

  it("a CUDA host offers the cuda row carrying the device's own measured name, and the pick propagates", async () => {
    systemMocks.computeDevices.mockResolvedValue(
      parseComputeDevicesReport(
        {
          backend: { name: "pharmaml", version: "1.2.240" },
          measuredAt: "2026-12-06T04:44:38.969944+00:00",
          computeDevices: {
            dl: {
              family: "dl",
              engine: "torch",
              importable: true,
              version: "2.14.1+cu124",
              cpuAvailable: true,
              cudaAvailable: true,
              cudaBuildVersion: "12.4",
              deviceCount: 1,
              devices: [
                {
                  index: 0,
                  name: "NVIDIA GeForce RTX 4090",
                  available: true,
                  errorCode: null,
                  reason: "device 0 passed the real CUDA FP32 runtime probe",
                  computeCapability: "8.9",
                  vramBytes: 24553775104,
                  freeVramBytes: 20 * 1024 ** 3,
                  supportedPrecisions: ["float32", "float16", "bfloat16"],
                },
              ],
              deviceTokens: ["auto", "cpu", "cuda"],
              autoResolvesTo: "cuda",
              reason:
                "torch.cuda.is_available() is True — 1 CUDA device(s) " +
                "visible to torch (NVIDIA GeForce RTX 4090)",
              probe: "torch.cuda.is_available()",
            },
            boosting: {
              family: "boosting",
              gpuEnabled: true,
              engines: [
                {
                  name: "xgboost",
                  importable: true,
                  version: "2.1.3",
                  gpuSupport: "available",
                  reason: "the probe ran on the GPU",
                  probe: "one XGBClassifier(device='cuda') fit",
                },
              ],
              note: "measured",
            },
            docking: {
              family: "docking",
              gpuEnabled: false,
              engines: [
                {
                  name: "vina",
                  gpuCapable: false,
                  availableOnHost: true,
                  note: "CPU docking engine — no GPU execution mode",
                },
              ],
              gpuCapableEngines: [],
              note: "measured",
            },
          },
          scope: {
            implemented: ["the DL family's measured device report"],
            notImplemented: ["a boosting/docking GPU device selector"],
            note: "Every claim is measured at runtime.",
          },
        },
        "compute",
      ),
    );
    await driveToConfigureTraining();

    const select = await openDeviceSelect();
    await waitFor(() => {
      expect(
        within(select).getByRole("option", {
          name: "cuda — NVIDIA GeForce RTX 4090",
        }),
      ).toBeInTheDocument();
    });
    expect(optionValues(select)).toEqual(["auto", "cpu", "cuda"]);
    expect(
      within(select).getByRole("option", { name: "auto (CUDA available)" }),
    ).toBeInTheDocument();

    await userEvent.selectOptions(select, "cuda");
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["device"]).toBe(
      "cuda",
    );
  });

  it("a failed capability report keeps the page honest: auto+cpu only (cuda never unverified), the failure stated", async () => {
    systemMocks.computeDevices.mockRejectedValue(
      new Error("the report fetch failed"),
    );
    await driveToConfigureTraining();

    const select = await openDeviceSelect();
    await waitFor(() => {
      expect(
        screen.getByText(/Capability report unavailable/),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/the report fetch failed/)).toBeInTheDocument();
    expect(optionValues(select)).toEqual(["auto", "cpu"]);
    expect(
      within(select).queryAllByRole("option", { name: /^cuda\b/i }),
    ).toEqual([]);

    // the default token still rides the request honestly
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["device"]).toBe(
      "auto",
    );
  });

  it("while the report is pending the pending note rides and cuda is never offered; the measured list replaces it", async () => {
    let resolveReport:
      | ((report: ComputeDevicesReport) => void)
      | undefined;
    systemMocks.computeDevices.mockImplementation(
      () =>
        new Promise<ComputeDevicesReport>((resolve) => {
          resolveReport = resolve;
        }),
    );
    await driveToConfigureTraining();

    // the pending state: the unmeasured fallback (auto+cpu only) and
    // the honest "measuring" line — cuda is never offered unverified
    const select = await openDeviceSelect();
    expect(
      screen.getByText(/measuring the host's compute capability/),
    ).toBeInTheDocument();
    expect(optionValues(select)).toEqual(["auto", "cpu"]);

    // the measurement lands: the honest cuda row appears
    resolveReport?.(
      parseComputeDevicesReport(
        {
          backend: { name: "pharmaml", version: "1.2.240" },
          measuredAt: "2026-12-06T04:44:38.969944+00:00",
          computeDevices: {
            dl: {
              family: "dl",
              engine: "torch",
              importable: true,
              version: "2.14.1+cu124",
              cpuAvailable: true,
              cudaAvailable: true,
              cudaBuildVersion: "12.4",
              deviceCount: 1,
              devices: [
                {
                  index: 0,
                  name: "NVIDIA A100",
                  available: true,
                  errorCode: null,
                  reason: "device 0 passed the real CUDA FP32 runtime probe",
                  computeCapability: "8.0",
                  vramBytes: 40 * 1024 ** 3,
                  freeVramBytes: 30 * 1024 ** 3,
                  supportedPrecisions: ["float32", "float16", "bfloat16"],
                },
              ],
              deviceTokens: ["auto", "cpu", "cuda"],
              autoResolvesTo: "cuda",
              reason:
                "torch.cuda.is_available() is True — 1 CUDA device(s) " +
                "visible to torch (NVIDIA A100)",
              probe: "torch.cuda.is_available()",
            },
            boosting: {
              family: "boosting",
              gpuEnabled: false,
              engines: [],
              note: "measured",
            },
            docking: {
              family: "docking",
              gpuEnabled: false,
              engines: [],
              gpuCapableEngines: [],
              note: "measured",
            },
          },
          scope: {
            implemented: ["the DL family's measured device report"],
            notImplemented: ["a boosting/docking GPU device selector"],
            note: "Every claim is measured at runtime.",
          },
        },
        "compute",
      ),
    );
    const cudaOption = await within(select).findByRole("option", {
      name: "cuda — NVIDIA A100",
    });
    expect(cudaOption).toBeInTheDocument();
    await userEvent.selectOptions(select, "cuda");
    await gotoStage("Train");
    await userEvent.click(screen.getByText("Train the network"));
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    const call = dlMocks.train.mock.calls[0]?.[0] as Record<string, unknown>;
    expect((call["hyperparams"] as Record<string, unknown>)["device"]).toBe(
      "cuda",
    );
  });
});
