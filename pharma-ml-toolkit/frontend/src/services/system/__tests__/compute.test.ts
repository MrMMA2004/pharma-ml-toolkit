/**
 * part26 R16 — the compute-device service's own contract.
 *
 * `GET /api/v1/system/compute-devices` narrowed through the house
 * parse pattern: the full measured shape field-for-field (a CPU-only
 * host — the honest empty), a CUDA host (the cuda token offered with
 * the device's own name), the torch-absent shape (no claim at all),
 * and the ApiSchemaError verdict for malformed payloads. The honest
 * selector/note builders are pinned: a CPU-only host yields NO cuda
 * option — never a fake GPU selector — and the boosting/docking notes
 * state exactly what the host measured.
 */
import { describe, expect, it } from "vitest";

import {
  ApiSchemaError,
  boostingComputeNote,
  dlDeviceOptions,
  dockingComputeNote,
  parseComputeDevicesReport,
  parseComputeSchedulerAnswer,
  unmeasuredDlDeviceOptions,
} from "@/services/system/compute";

function cpuOnlyPayload(): Record<string, unknown> {
  return {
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
        probe: "torch.tensor([1,2]) + torch.tensor([1,1]) / torch.cuda.is_available()",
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
          {
            name: "lightgbm",
            importable: true,
            version: "4.5.0",
            gpuSupport: "build-only",
            reason: "no OpenCL device answered",
            probe: "one lightgbm.train(device_type='gpu') fit",
          },
          {
            name: "catboost",
            importable: true,
            version: "1.2.8",
            gpuSupport: "unavailable",
            reason: "get_gpu_device_count() returned 0",
            probe: "catboost.utils.get_gpu_device_count()",
          },
        ],
        note: "Every row is a runtime measurement on this host.",
      },
      docking: {
        family: "docking",
        gpuEnabled: false,
        engines: [
          {
            name: "vina",
            gpuCapable: false,
            availableOnHost: false,
            note: "CPU docking engine — no GPU execution mode",
          },
          {
            name: "autogrid4",
            gpuCapable: false,
            availableOnHost: false,
            note: "CPU docking engine — no GPU execution mode",
          },
          {
            name: "autodock4",
            gpuCapable: false,
            availableOnHost: false,
            note: "CPU docking engine — no GPU execution mode",
          },
        ],
        gpuCapableEngines: [],
        note:
          "None of this toolkit's integrated docking engines has a GPU " +
          "execution mode, and AutoDock-GPU is NOT integrated.",
      },
    },
    scope: {
      implemented: ["the DL family's measured device report"],
      notImplemented: ["a boosting/docking GPU device selector"],
      note: "Every claim in this answer is measured at runtime.",
    },
  };
}

function cudaHostPayload(): Record<string, unknown> {
  const payload = cpuOnlyPayload();
  const compute = payload["computeDevices"] as Record<string, unknown>;
  compute["dl"] = {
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
    reason: "torch.cuda.is_available() is True — 1 CUDA device(s) visible",
    probe: "torch.cuda.is_available() / torch.cuda.device_count()",
  };
  (compute["boosting"] as Record<string, unknown>)["gpuEnabled"] = true;
  const engines = (compute["boosting"] as Record<string, unknown>)[
    "engines"
  ] as Record<string, unknown>[];
  engines[0]!["gpuSupport"] = "available";
  return payload;
}

function torchAbsentPayload(): Record<string, unknown> {
  const payload = cpuOnlyPayload();
  const compute = payload["computeDevices"] as Record<string, unknown>;
  compute["dl"] = {
    family: "dl",
    engine: "torch",
    importable: false,
    version: null,
    cpuAvailable: false,
    cudaAvailable: false,
    cudaBuildVersion: null,
    deviceCount: 0,
    devices: [],
    deviceTokens: [],
    autoResolvesTo: null,
    reason: "torch is not importable (ModuleNotFoundError) — no DL device claim is made",
    probe: "import torch",
  };
  return payload;
}

describe("parseComputeDevicesReport", () => {
  it("narrows the full CPU-only answer (the honest empty)", () => {
    const report = parseComputeDevicesReport(cpuOnlyPayload(), "compute");
    expect(report.backend.name).toBe("pharmaml");
    expect(report.measuredAt).toBe("2026-12-06T04:44:38.969944+00:00");
    const dl = report.computeDevices.dl;
    expect(dl.importable).toBe(true);
    expect(dl.cudaAvailable).toBe(false);
    expect(dl.deviceTokens).toEqual(["auto", "cpu"]);
    expect(dl.autoResolvesTo).toBe("cpu");
    expect(dl.version).toBe("2.14.1+cpu");
    expect(dl.cudaBuildVersion).toBeNull();
    const boosting = report.computeDevices.boosting;
    expect(boosting.gpuEnabled).toBe(false);
    expect(boosting.engines.map((e) => e.name)).toEqual([
      "xgboost",
      "lightgbm",
      "catboost",
    ]);
    expect(boosting.engines[0]!.gpuSupport).toBe("build-only");
    const docking = report.computeDevices.docking;
    expect(docking.gpuCapableEngines).toEqual([]);
    expect(docking.engines.every((e) => e.gpuCapable === false)).toBe(true);
    expect(report.scope.notImplemented.length).toBeGreaterThan(0);
  });

  it("narrows the CUDA-host answer (the measured cuda token)", () => {
    const report = parseComputeDevicesReport(cudaHostPayload(), "compute");
    const dl = report.computeDevices.dl;
    expect(dl.cudaAvailable).toBe(true);
    expect(dl.deviceCount).toBe(1);
    expect(dl.devices[0]!.name).toBe("NVIDIA GeForce RTX 4090");
    expect(dl.deviceTokens).toEqual(["auto", "cpu", "cuda"]);
    expect(report.computeDevices.boosting.gpuEnabled).toBe(true);
  });

  it("narrows the torch-absent answer (no claim at all)", () => {
    const report = parseComputeDevicesReport(torchAbsentPayload(), "compute");
    const dl = report.computeDevices.dl;
    expect(dl.importable).toBe(false);
    expect(dl.deviceTokens).toEqual([]);
    expect(dl.autoResolvesTo).toBeNull();
  });

  it("rejects a malformed payload with the schema error", () => {
    expect(() =>
      parseComputeDevicesReport({ nope: true }, "compute"),
    ).toThrow(ApiSchemaError);
    const missingDl = cpuOnlyPayload();
    delete (missingDl["computeDevices"] as Record<string, unknown>)["dl"];
    expect(() =>
      parseComputeDevicesReport(missingDl, "compute"),
    ).toThrow(/dl block missing/);
    const badStatus = cpuOnlyPayload();
    const compute = badStatus["computeDevices"] as Record<string, unknown>;
    const engines = (compute["boosting"] as Record<string, unknown>)[
      "engines"
    ] as Record<string, unknown>[];
    engines[0]!["gpuSupport"] = "definitely-real-gpu";
    expect(() => parseComputeDevicesReport(badStatus, "compute")).toThrow(
      /outside the declared vocabulary/,
    );
    const badBool = cpuOnlyPayload();
    const computeBool = badBool["computeDevices"] as Record<string, unknown>;
    (computeBool["docking"] as Record<string, unknown>)["gpuEnabled"] = "yes";
    expect(() => parseComputeDevicesReport(badBool, "compute")).toThrow(
      /is not a boolean/,
    );
  });
});

describe("dlDeviceOptions — the honest option list", () => {
  it("a CPU-only host yields auto+cpu and NO cuda row at all", () => {
    const report = parseComputeDevicesReport(cpuOnlyPayload(), "compute");
    const options = dlDeviceOptions(report);
    expect(options.map((o) => o.value)).toEqual(["auto", "cpu"]);
    expect(options.every((o) => o.available)).toBe(true);
    // the honest labels ride the spec's own examples
    expect(options[0]!.label).toBe("auto (CPU — no CUDA device visible)");
    expect(options[1]!.label).toBe("cpu");
  });

  it("a CUDA host yields the cuda row carrying the device's own name", () => {
    const report = parseComputeDevicesReport(cudaHostPayload(), "compute");
    const options = dlDeviceOptions(report);
    expect(options.map((o) => o.value)).toEqual(["auto", "cpu", "cuda"]);
    expect(options[0]!.label).toBe("auto (CUDA available)");
    expect(options[2]!.label).toBe("cuda — NVIDIA GeForce RTX 4090");
  });

  it("offers only individually probed devices and labels their CUDA indices", () => {
    const payload = cudaHostPayload();
    const dl = (payload["computeDevices"] as Record<string, unknown>)["dl"] as Record<string, unknown>;
    dl["devices"] = [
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
      {
        index: 1,
        name: "NVIDIA T4",
        available: true,
        errorCode: null,
        reason: "device 1 passed the real CUDA FP32 runtime probe",
        computeCapability: "7.5",
        vramBytes: 16 * 1024 ** 3,
        freeVramBytes: 12 * 1024 ** 3,
        supportedPrecisions: ["float32", "float16"],
      },
      {
        index: 2,
        name: "Unusable CUDA device",
        available: false,
        errorCode: "cuda-execution-failed",
        reason: "device 2 failed its CUDA FP32 probe",
        computeCapability: null,
        vramBytes: null,
        freeVramBytes: null,
        supportedPrecisions: [],
      },
    ];
    dl["deviceCount"] = 3;
    dl["deviceTokens"] = ["auto", "cpu", "cuda", "cuda:1"];
    dl["autoResolvesTo"] = "cuda";
    const report = parseComputeDevicesReport(payload, "compute");
    const options = dlDeviceOptions(report);
    expect(options.map((o) => o.value)).toEqual(["auto", "cpu", "cuda", "cuda:1"]);
    expect(options[2]!.label).toBe("cuda — NVIDIA A100");
    expect(options[3]!.label).toBe("cuda:1 — NVIDIA T4");
    expect(options[3]!.available).toBe(true);
    expect(options.some((o) => o.value === "cuda:2")).toBe(false);
  });

  it("a torch-absent host yields no options (no claim is made)", () => {
    const report = parseComputeDevicesReport(torchAbsentPayload(), "compute");
    expect(dlDeviceOptions(report)).toEqual([]);
  });

  it("the unmeasured fallback never offers cuda unverified", () => {
    const options = unmeasuredDlDeviceOptions();
    expect(options.map((o) => o.value)).toEqual(["auto", "cpu"]);
    expect(options.some((o) => o.value === "cuda")).toBe(false);
  });
});

describe("the read-only Compute notes (boosting / docking)", () => {
  it("the boosting note states the measured no-GPU verdict exactly", () => {
    const report = parseComputeDevicesReport(cpuOnlyPayload(), "compute");
    const note = boostingComputeNote(report);
    expect(note).toContain("Compute: CPU");
    expect(note).toContain("no GPU-usable boosting engine");
    expect(note).toContain("xgboost: build-only");
    expect(note).toContain("lightgbm: build-only");
    expect(note).toContain("catboost: unavailable");
    expect(note).toContain("No GPU option is offered for boosting");
  });

  it("the boosting note on a GPU host stays honest about the wiring", () => {
    const report = parseComputeDevicesReport(cudaHostPayload(), "compute");
    const note = boostingComputeNote(report);
    expect(note).toContain("GPU-capable boosting measured");
    expect(note).toContain("xgboost: available");
    expect(note).toContain("CPU-first");
  });

  it("the docking note names the integrated set and the absent GPU mode", () => {
    const report = parseComputeDevicesReport(cpuOnlyPayload(), "compute");
    const note = dockingComputeNote(report);
    expect(note).toContain("Compute: CPU");
    expect(note).toContain("vina, autogrid4, autodock4");
    expect(note).toContain("AutoDock-GPU is not integrated");
    expect(note).toContain("no GPU option exists for docking");
  });
});

// ---------------------------------------------------------------------------
// part27 Phase 8 (r605 — the thirty-rounds firing) — the central compute
// lane's live-budget answer parser

describe("the compute-scheduler answer parser (r604/r605)", () => {
  const enabledPayload = () => ({
    enabled: true,
    measuredAt: "2026-12-15T12:00:00+00:00",
    workerBudget: { maxTotalWorkers: 7, inUse: 3, free: 4 },
    nativeThreadBudget: { maxTotalThreads: 8, inUse: 6, free: 2 },
    ramBudget: { budgetBytes: 1_600_000_000, inUseBytes: 600_000_000, freeBytes: 1_000_000_000 },
    liveJobs: ["job-a", "job-b"],
    admissions: [
      {
        jobId: "job-a",
        requestedWorkers: 4,
        admittedWorkers: 3,
        nativeThreadsPerWorker: 2,
        totalNativeThreads: 6,
        ramEstimateBytes: 600_000_000,
        advisory: "worker budget clamp: requested 4, the remaining global budget admits 3",
        admittedAt: "2026-12-15T11:59:00+00:00",
      },
    ],
  });

  it("the enabled answer parses field-for-field (the budgets, the jobs, the advisory)", () => {
    const answer = parseComputeSchedulerAnswer(enabledPayload(), "sched");
    if (!answer.enabled) throw new Error("expected enabled");
    expect(answer.workerBudget).toEqual({ max: 7, inUse: 3, free: 4 });
    expect(answer.nativeThreadBudget).toEqual({ max: 8, inUse: 6, free: 2 });
    expect(answer.ramBudget.budgetBytes).toBe(1_600_000_000);
    expect(answer.ramBudget.inUseBytes).toBe(600_000_000);
    expect(answer.liveJobs).toEqual(["job-a", "job-b"]);
    expect(answer.admissions).toHaveLength(1);
    expect(answer.admissions[0]!.admittedWorkers).toBe(3);
    expect(answer.admissions[0]!.advisory).toContain("worker budget clamp");
  });

  it("the disabled branch is a first-class honest answer, never an error", () => {
    const answer = parseComputeSchedulerAnswer(
      {
        enabled: false,
        measuredAt: "2026-12-15T12:00:00+00:00",
        note: "The central ComputeScheduler is not wired on this backend instance",
      },
      "sched",
    );
    expect(answer.enabled).toBe(false);
    if (answer.enabled) throw new Error("unreachable");
    expect(answer.note).toContain("not wired");
  });

  it("a malformed budget block throws the schema error (§8.1)", () => {
    const bad = { ...enabledPayload(), workerBudget: { inUse: 3 } };
    expect(() => parseComputeSchedulerAnswer(bad, "sched")).toThrow(
      ApiSchemaError,
    );
  });

  it("a non-boolean enabled field throws (never guessed)", () => {
    const bad = { ...enabledPayload(), enabled: "yes" };
    expect(() => parseComputeSchedulerAnswer(bad, "sched")).toThrow(
      ApiSchemaError,
    );
  });
});
