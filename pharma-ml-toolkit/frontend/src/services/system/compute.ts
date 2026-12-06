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

/** One measured CUDA device (torch's own name, or the honest null). */
export interface DlDeviceEntry {
  readonly index: number;
  readonly name: string | null;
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
    });
  }
  return {
    family: "dl",
    engine: requireString(raw, "engine", what),
    importable: requireBoolean(raw, "importable", what),
    version: optionalString(raw, "version", what),
    cpuAvailable: requireBoolean(raw, "cpuAvailable", what),
    cudaAvailable: requireBoolean(raw, "cudaAvailable", what),
    cudaBuildVersion: optionalString(raw, "cudaBuildVersion", what),
    deviceCount: requireNumber(raw, "deviceCount", what),
    devices,
    deviceTokens: requireStringArray(raw, "deviceTokens", what),
    autoResolvesTo: optionalString(raw, "autoResolvesTo", what),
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
  const cudaNames = dl.devices
    .map((device) => device.name)
    .filter((name): name is string => name !== null);
  return dl.deviceTokens.map((token) => {
    if (token === "auto") {
      return {
        value: "auto",
        label:
          dl.autoResolvesTo === "cuda"
            ? "auto (CUDA available)"
            : "auto (CPU — no CUDA device visible)",
        available: true,
        reason: null,
      };
    }
    if (token === "cpu") {
      return { value: "cpu", label: "cpu", available: true, reason: null };
    }
    if (token === "cuda") {
      return {
        value: "cuda",
        label:
          cudaNames.length > 0 ? `cuda — ${cudaNames.join(", ")}` : "cuda",
        available: true,
        reason: null,
      };
    }
    // a token outside the known vocabulary still rides verbatim —
    // the report is the source of truth, never the frontend's guess
    return { value: token, label: token, available: true, reason: null };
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
