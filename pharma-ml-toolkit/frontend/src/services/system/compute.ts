/**
 * part26 R16 — the capability-aware compute-device DTOs.
 *
 * Field-for-field mirrors of the backend's `GET
 * /api/v1/system/compute-devices` answer (camelCase keys by that
 * lane's own contract): the measured per-family device options for DL
 * (torch), boosting (xgboost / lightgbm / catboost) and docking (the
 * repo's integrated engine set). Every value is the backend's own
 * runtime measurement — never a frontend assumption — and the honest
 * nulls (torch absent, no CUDA device, no GPU-capable engine) ride
 * through as exactly what they are.
 */

/** Thrown when a response cannot be narrowed to the wire DTO (§8.1). */
export class ApiSchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiSchemaError";
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function requireString(
  raw: Record<string, unknown>,
  field: string,
  what: string,
): string {
  const value = raw[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new ApiSchemaError(`${what}: field ${field} is malformed`);
  }
  return value;
}

function optionalString(
  raw: Record<string, unknown>,
  field: string,
  what: string,
): string | null {
  const value = raw[field];
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new ApiSchemaError(`${what}: field ${field} is malformed`);
  }
  return value;
}

function requireBoolean(
  raw: Record<string, unknown>,
  field: string,
  what: string,
): boolean {
  const value = raw[field];
  if (typeof value !== "boolean") {
    throw new ApiSchemaError(`${what}: field ${field} is not a boolean`);
  }
  return value;
}

function requireNumber(
  raw: Record<string, unknown>,
  field: string,
  what: string,
): number {
  const value = raw[field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ApiSchemaError(`${what}: field ${field} is not a number`);
  }
  return value;
}

function requireStringArray(
  raw: Record<string, unknown>,
  field: string,
  what: string,
): readonly string[] {
  const value = raw[field];
  if (!Array.isArray(value) || !value.every((x) => typeof x === "string")) {
    throw new ApiSchemaError(`${what}: field ${field} must be a string array`);
  }
  return value as readonly string[];
}

/** One CUDA device with its own allocation/kernel and precision probes. */
export interface DlDeviceEntry {
  readonly index: number;
  readonly name: string | null;
  readonly available: boolean;
  readonly errorCode: string | null;
  readonly reason: string;
  readonly computeCapability: string | null;
  readonly vramBytes: number | null;
  readonly freeVramBytes: number | null;
  readonly supportedPrecisions: readonly string[];
}

/** The DL family's measured device block (engine: torch). */
export interface DlComputeBlock {
  readonly family: "dl";
  readonly engine: string;
  readonly importable: boolean;
  readonly version: string | null;
  readonly cpuAvailable: boolean;
  readonly cudaAvailable: boolean;
  readonly cudaBuildVersion: string | null;
  readonly deviceCount: number;
  readonly devices: readonly DlDeviceEntry[];
  /** The honest selectable tokens — `cuda` appears ONLY when measured. */
  readonly deviceTokens: readonly string[];
  readonly autoResolvesTo: string | null;
  readonly reason: string;
  readonly probe: string;
}

/** The boosting row's own status vocabulary (the backend's honest set). */
export type BoostingGpuSupport =
  | "available"
  | "build-only"
  | "unavailable"
  | "probe-failed"
  | "absent";

/** One boosting engine's measured GPU report. */
export interface BoostingEngineRow {
  readonly name: string;
  readonly importable: boolean;
  readonly version: string | null;
  readonly gpuSupport: BoostingGpuSupport;
  readonly reason: string;
  readonly probe: string;
}

/** The boosting family's measured block. */
export interface BoostingComputeBlock {
  readonly family: "boosting";
  readonly gpuEnabled: boolean;
  readonly engines: readonly BoostingEngineRow[];
  readonly note: string;
}

/** One docking engine's measured row (the repo's integrated set). */
export interface DockingEngineRow {
  readonly name: string;
  readonly gpuCapable: boolean;
  readonly availableOnHost: boolean;
  readonly note: string;
}

/** The docking family's measured block. */
export interface DockingComputeBlock {
  readonly family: "docking";
  readonly gpuEnabled: boolean;
  readonly engines: readonly DockingEngineRow[];
  readonly gpuCapableEngines: readonly string[];
  readonly note: string;
}

/** `GET /api/v1/system/compute-devices` — the whole R16 answer. */
export interface ComputeDevicesReport {
  readonly backend: { readonly name: string; readonly version: string };
  readonly measuredAt: string;
  readonly computeDevices: {
    readonly dl: DlComputeBlock;
    readonly boosting: BoostingComputeBlock;
    readonly docking: DockingComputeBlock;
  };
  readonly scope: {
    readonly implemented: readonly string[];
    readonly notImplemented: readonly string[];
    readonly note: string;
  };
}

const BOOSTING_SUPPORT_VOCABULARY: readonly BoostingGpuSupport[] = [
  "available",
  "build-only",
  "unavailable",
  "probe-failed",
  "absent",
];

function parseDlBlock(raw: unknown, what: string): DlComputeBlock {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: dl block missing`);
  }
  const devicesRaw = raw["devices"];
  if (!Array.isArray(devicesRaw)) {
    throw new ApiSchemaError(`${what}: dl.devices must be an array`);
  }
  const devices: DlDeviceEntry[] = [];
  for (const entry of devicesRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(`${what}: a dl.devices entry is not an object`);
    }
    devices.push({
      index: requireNumber(entry, "index", `${what}: dl.devices entry`),
      name: optionalString(entry, "name", `${what}: dl.devices entry`),
      available: requireBoolean(entry, "available", `${what}: dl.devices entry`),
      errorCode: optionalString(entry, "errorCode", `${what}: dl.devices entry`),
      reason: requireString(entry, "reason", `${what}: dl.devices entry`),
      computeCapability: optionalString(entry, "computeCapability", `${what}: dl.devices entry`),
      vramBytes:
        entry["vramBytes"] === null
          ? null
          : requireNumber(entry, "vramBytes", `${what}: dl.devices entry`),
      freeVramBytes:
        entry["freeVramBytes"] === null
          ? null
          : requireNumber(entry, "freeVramBytes", `${what}: dl.devices entry`),
      supportedPrecisions: requireStringArray(
        entry,
        "supportedPrecisions",
        `${what}: dl.devices entry`,
      ),
    });
  }
  const deviceCount = requireNumber(raw, "deviceCount", what);
  if (!Number.isInteger(deviceCount) || deviceCount < 0 || deviceCount !== devices.length) {
    throw new ApiSchemaError(
      `${what}: dl.deviceCount must equal the non-negative device row count`,
    );
  }
  if (devices.some((device) => !Number.isInteger(device.index) || device.index < 0)) {
    throw new ApiSchemaError(`${what}: CUDA device indices must be non-negative integers`);
  }
  const cpuAvailable = requireBoolean(raw, "cpuAvailable", what);
  const cudaAvailable = requireBoolean(raw, "cudaAvailable", what);
  if (cudaAvailable !== devices.some((device) => device.available)) {
    throw new ApiSchemaError(
      `${what}: cudaAvailable must match the measured per-device results`,
    );
  }
  const expectedTokens: string[] = cpuAvailable ? ["auto", "cpu"] : [];
  for (const device of devices) {
    if (device.available) {
      expectedTokens.push(
        device.index === 0 ? "cuda" : `cuda:${device.index}`,
      );
    }
  }
  const deviceTokens = requireStringArray(raw, "deviceTokens", what);
  if (JSON.stringify(deviceTokens) !== JSON.stringify(expectedTokens)) {
    throw new ApiSchemaError(
      `${what}: deviceTokens do not match the measured CPU and CUDA devices`,
    );
  }
  const autoResolvesTo = optionalString(raw, "autoResolvesTo", what);
  const expectedAuto = expectedTokens.find((token) => token.startsWith("cuda"))
    ?? (cpuAvailable ? "cpu" : null);
  if (autoResolvesTo !== expectedAuto) {
    throw new ApiSchemaError(
      `${what}: autoResolvesTo does not match the first measured device`,
    );
  }
  return {
    family: "dl",
    engine: requireString(raw, "engine", what),
    importable: requireBoolean(raw, "importable", what),
    version: optionalString(raw, "version", what),
    cpuAvailable,
    cudaAvailable,
    cudaBuildVersion: optionalString(raw, "cudaBuildVersion", what),
    deviceCount,
    devices,
    deviceTokens,
    autoResolvesTo,
    reason: requireString(raw, "reason", what),
    probe: requireString(raw, "probe", what),
  };
}

function parseBoostingBlock(raw: unknown, what: string): BoostingComputeBlock {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: boosting block missing`);
  }
  const enginesRaw = raw["engines"];
  if (!Array.isArray(enginesRaw)) {
    throw new ApiSchemaError(`${what}: boosting.engines must be an array`);
  }
  const engines: BoostingEngineRow[] = [];
  for (const entry of enginesRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(
        `${what}: a boosting.engines entry is not an object`,
      );
    }
    const support = requireString(
      entry,
      "gpuSupport",
      `${what}: boosting.engines entry`,
    );
    if (
      !BOOSTING_SUPPORT_VOCABULARY.includes(support as BoostingGpuSupport)
    ) {
      throw new ApiSchemaError(
        `${what}: boosting gpuSupport ${JSON.stringify(support)} is outside ` +
          "the declared vocabulary",
      );
    }
    engines.push({
      name: requireString(entry, "name", `${what}: boosting.engines entry`),
      importable: requireBoolean(
        entry,
        "importable",
        `${what}: boosting.engines entry`,
      ),
      version: optionalString(entry, "version", `${what}: boosting.engines entry`),
      gpuSupport: support as BoostingGpuSupport,
      reason: requireString(entry, "reason", `${what}: boosting.engines entry`),
      probe: requireString(entry, "probe", `${what}: boosting.engines entry`),
    });
  }
  return {
    family: "boosting",
    gpuEnabled: requireBoolean(raw, "gpuEnabled", what),
    engines,
    note: requireString(raw, "note", what),
  };
}

function parseDockingBlock(raw: unknown, what: string): DockingComputeBlock {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: docking block missing`);
  }
  const enginesRaw = raw["engines"];
  if (!Array.isArray(enginesRaw)) {
    throw new ApiSchemaError(`${what}: docking.engines must be an array`);
  }
  const engines: DockingEngineRow[] = [];
  for (const entry of enginesRaw) {
    if (!isObject(entry)) {
      throw new ApiSchemaError(
        `${what}: a docking.engines entry is not an object`,
      );
    }
    engines.push({
      name: requireString(entry, "name", `${what}: docking.engines entry`),
      gpuCapable: requireBoolean(
        entry,
        "gpuCapable",
        `${what}: docking.engines entry`,
      ),
      availableOnHost: requireBoolean(
        entry,
        "availableOnHost",
        `${what}: docking.engines entry`,
      ),
      note: requireString(entry, "note", `${what}: docking.engines entry`),
    });
  }
  return {
    family: "docking",
    gpuEnabled: requireBoolean(raw, "gpuEnabled", what),
    engines,
    gpuCapableEngines: requireStringArray(raw, "gpuCapableEngines", what),
    note: requireString(raw, "note", what),
  };
}

/**
 * Validate an untrusted payload as a ComputeDevicesReport (§8.1: API
 * responses are validated where appropriate). The strictness is on the
 * required skeleton; the honest nulls ride through as null.
 */
export function parseComputeDevicesReport(
  raw: unknown,
  what: string,
): ComputeDevicesReport {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: expected an object`);
  }
  const backendRaw = raw["backend"];
  if (!isObject(backendRaw)) {
    throw new ApiSchemaError(`${what}: backend block missing`);
  }
  const familiesRaw = raw["computeDevices"];
  if (!isObject(familiesRaw)) {
    throw new ApiSchemaError(`${what}: computeDevices block missing`);
  }
  const scopeRaw = raw["scope"];
  if (!isObject(scopeRaw)) {
    throw new ApiSchemaError(`${what}: scope block missing`);
  }
  return {
    backend: {
      name: requireString(backendRaw, "name", `${what}: backend`),
      version: requireString(backendRaw, "version", `${what}: backend`),
    },
    measuredAt: requireString(raw, "measuredAt", what),
    computeDevices: {
      dl: parseDlBlock(familiesRaw["dl"], what),
      boosting: parseBoostingBlock(familiesRaw["boosting"], what),
      docking: parseDockingBlock(familiesRaw["docking"], what),
    },
    scope: {
      implemented: requireStringArray(scopeRaw, "implemented", `${what}: scope`),
      notImplemented: requireStringArray(
        scopeRaw,
        "notImplemented",
        `${what}: scope`,
      ),
      note: requireString(scopeRaw, "note", `${what}: scope`),
    },
  };
}

// ---------------------------------------------------------------------------
// the honest selectors/notes built FROM the measured report
// ---------------------------------------------------------------------------

/** One selectable device option — available only when measured so. */
export interface DeviceOption {
  readonly value: string;
  readonly label: string;
  readonly available: boolean;
  readonly reason: string | null;
}

/** The option list the capability-aware selector renders when the
 * report has NOT landed (pending or failed): only the tokens that are
 * safe without a measurement — `cuda` is never offered unverified. */
export function unmeasuredDlDeviceOptions(): DeviceOption[] {
  return [
    { value: "auto", label: "auto", available: true, reason: null },
    { value: "cpu", label: "cpu", available: true, reason: null },
  ];
}

/**
 * The DL selector's honest option list, built from the MEASURED
 * report: the tokens the backend offered, each labeled with its own
 * measured fact. A CUDA-less host yields exactly auto+cpu — no cuda
 * row at all, never a disabled pretender; a CUDA host gets the cuda
 * row carrying the device's own name.
 */
export function dlDeviceOptions(report: ComputeDevicesReport): DeviceOption[] {
  const dl = report.computeDevices.dl;
  if (!dl.importable) {
    // torch absent: no device claim — an empty list with the reason
    return [];
  }
  return dl.deviceTokens.map((token) => {
    if (token === "auto") {
      return {
        value: "auto",
        label:
          dl.autoResolvesTo?.startsWith("cuda")
            ? "auto (CUDA available)"
            : dl.deviceCount > 0
              ? "auto (CPU — CUDA runtime probe failed)"
              : "auto (CPU — no CUDA device visible)",
        available: true,
        reason: null,
      };
    }
    if (token === "cpu") {
      return { value: "cpu", label: "cpu", available: true, reason: null };
    }
    if (token === "cuda" || /^cuda:[1-9][0-9]*$/.test(token)) {
      const index = token === "cuda" ? 0 : Number(token.slice(5));
      const device = dl.devices.find((item) => item.index === index);
      return {
        value: token,
        label:
          device?.name
            ? `${token} — ${device.name}`
            : `${token} — device ${index}`,
        available: device?.available === true,
        reason: device?.reason ?? "the device has no passing runtime probe",
      };
    }
    // A future backend token is retained visibly but never inferred available.
    return {
      value: token,
      label: token,
      available: false,
      reason: "the frontend does not recognize this measured device token",
    };
  });
}

/**
 * The boosting form's read-only Compute note: the measured per-engine
 * verdicts, stated exactly — no GPU selector is offered for boosting
 * (the ML train route constructs these estimators CPU-first, so a
 * selector would offer a choice the route does not wire).
 */
export function boostingComputeNote(report: ComputeDevicesReport): string {
  const boosting = report.computeDevices.boosting;
  const perEngine = boosting.engines
    .map((engine) => `${engine.name}: ${engine.gpuSupport}`)
    .join(", ");
  if (boosting.gpuEnabled) {
    return (
      `Compute: GPU-capable boosting measured on this host (${perEngine}). ` +
      "The estimators still train CPU-first by default — a GPU device " +
      "parameter reaches them only through the model_params passthrough."
    );
  }
  return (
    `Compute: CPU — the measured capability report found no GPU-usable ` +
    `boosting engine on this host (${perEngine}). No GPU option is ` +
    "offered for boosting (the train route constructs these estimators " +
    "CPU-first), and none is faked."
  );
}

/**
 * The docking form's read-only Compute note: none of the integrated
 * engines has a GPU execution mode and AutoDock-GPU is not integrated
 * — stated exactly, never a fabricated GPU option.
 */
export function dockingComputeNote(report: ComputeDevicesReport): string {
  const docking = report.computeDevices.docking;
  const engines = docking.engines.map((engine) => engine.name).join(", ");
  if (docking.gpuCapableEngines.length > 0) {
    return (
      `Compute: GPU-capable docking engines measured (${docking.gpuCapableEngines.join(", ")}) ` +
      `over the integrated set (${engines}).`
    );
  }
  return (
    `Compute: CPU — none of the integrated docking engines (${engines}) ` +
    "has a GPU execution mode, and AutoDock-GPU is not integrated; no " +
    "GPU option exists for docking and none is offered. Per-engine host " +
    "availability is the engine catalog's own measurement above."
  );
}

// ---------------------------------------------------------------------------
// part27 Phase 8 (r604 — the thirty-rounds firing) — the central compute
// lane's live budget state: `GET /api/v1/system/compute-scheduler`.
// ---------------------------------------------------------------------------

/** One budget axis: the ceiling, what is in use, what remains. */
export interface BudgetBlock {
  readonly max: number;
  readonly inUse: number;
  readonly free: number;
}

/** One admission's telemetry row (requested vs admitted, the advisory). */
export interface SchedulerAdmission {
  readonly jobId: string;
  readonly requestedWorkers: number;
  readonly admittedWorkers: number;
  readonly nativeThreadsPerWorker: number;
  readonly totalNativeThreads: number;
  readonly ramEstimateBytes: number;
  readonly advisory: string | null;
  readonly admittedAt: string;
}

/** The enabled scheduler's whole live answer. */
export interface ComputeSchedulerState {
  readonly enabled: true;
  readonly measuredAt: string;
  readonly workerBudget: BudgetBlock;
  readonly nativeThreadBudget: BudgetBlock;
  readonly ramBudget: { readonly budgetBytes: number; readonly inUseBytes: number; readonly freeBytes: number };
  readonly liveJobs: readonly string[];
  readonly admissions: readonly SchedulerAdmission[];
}

/** The honest disabled answer (the standalone-library lane). */
export interface ComputeSchedulerDisabled {
  readonly enabled: false;
  readonly measuredAt: string;
  readonly note: string;
}

export type ComputeSchedulerAnswer =
  | ComputeSchedulerState
  | ComputeSchedulerDisabled;

function parseBudget(
  raw: Record<string, unknown>,
  maxField: "maxTotalWorkers" | "maxTotalThreads",
  what: string,
): BudgetBlock {
  return {
    max: requireNumber(raw, maxField, what),
    inUse: requireNumber(raw, "inUse", what),
    free: requireNumber(raw, "free", what),
  };
}

function parseAdmission(
  entry: Record<string, unknown>,
  what: string,
): SchedulerAdmission {
  return {
    jobId: requireString(entry, "jobId", what),
    requestedWorkers: requireNumber(entry, "requestedWorkers", what),
    admittedWorkers: requireNumber(entry, "admittedWorkers", what),
    nativeThreadsPerWorker: requireNumber(
      entry,
      "nativeThreadsPerWorker",
      what,
    ),
    totalNativeThreads: requireNumber(entry, "totalNativeThreads", what),
    ramEstimateBytes: requireNumber(entry, "ramEstimateBytes", what),
    advisory: optionalString(entry, "advisory", what),
    admittedAt: requireString(entry, "admittedAt", what),
  };
}

/**
 * Validate an untrusted payload as the scheduler's live answer (§8.1).
 * The disabled branch is a first-class answer — the standalone-library
 * backend honestly reports it, never a fabricated budget.
 */
export function parseComputeSchedulerAnswer(
  raw: unknown,
  what: string,
): ComputeSchedulerAnswer {
  if (!isObject(raw)) {
    throw new ApiSchemaError(`${what}: expected an object`);
  }
  const enabled = requireBoolean(raw, "enabled", what);
  const measuredAt = requireString(raw, "measuredAt", what);
  if (!enabled) {
    return {
      enabled: false,
      measuredAt,
      note: requireString(raw, "note", what),
    };
  }
  const workerRaw = raw["workerBudget"];
  const threadsRaw = raw["nativeThreadBudget"];
  const ramRaw = raw["ramBudget"];
  if (!isObject(workerRaw) || !isObject(threadsRaw) || !isObject(ramRaw)) {
    throw new ApiSchemaError(`${what}: a budget block missing`);
  }
  const admissionsRaw = raw["admissions"];
  if (!Array.isArray(admissionsRaw)) {
    throw new ApiSchemaError(`${what}: admissions must be an array`);
  }
  const admissions = admissionsRaw.map((entry) => {
    if (!isObject(entry)) {
      throw new ApiSchemaError(`${what}: an admission entry is not an object`);
    }
    return parseAdmission(entry, `${what}: admission`);
  });
  return {
    enabled: true,
    measuredAt,
    workerBudget: parseBudget(workerRaw, "maxTotalWorkers", `${what}: workerBudget`),
    nativeThreadBudget: parseBudget(
      threadsRaw,
      "maxTotalThreads",
      `${what}: nativeThreadBudget`,
    ),
    ramBudget: {
      budgetBytes: requireNumber(ramRaw, "budgetBytes", what),
      inUseBytes: requireNumber(ramRaw, "inUseBytes", what),
      freeBytes: requireNumber(ramRaw, "freeBytes", what),
    },
    liveJobs: requireStringArray(raw, "liveJobs", what),
    admissions,
  };
}
