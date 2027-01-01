/**
 * part16 §8 — the system-resource service client.
 *
 * One operation, exactly the backend's §15 read-only surface:
 * `GET /api/v1/system/resources`. The panel integrates with the
 * EXISTING resource service and the JobManager queue depth through
 * this single typed call — §8's own rule ("integrate with the
 * backend job manager and existing resource services rather than
 * introducing a separate, inconsistent monitoring architecture")
 * means no parallel monitoring architecture is created here.
 */

import { api } from "@/services/api/client";
import { parseResourceSnapshot, type ResourceSnapshot } from "./types";
import {
  parseComputeDevicesReport,
  parseComputeSchedulerAnswer,
  type ComputeDevicesReport,
  type ComputeSchedulerAnswer,
} from "./compute";
import {
  parseCacheCleanupAnswer,
  parseDiagnosticsSnapshot,
  type CacheCleanupAnswer,
  type DiagnosticsSnapshot,
} from "./diagnostics";
import { parsePresetsView, type PresetsView } from "./presets";

export type {
  ResourceSnapshot,
  SystemBlock,
  ProcessBlock,
  JobsBlock,
  GpuBlock,
  ResourceMemoryBlock,
  ResourceSwapBlock,
  ResourceDiskBlock,
} from "./types";
export type {
  BoostingComputeBlock,
  BoostingEngineRow,
  BoostingGpuSupport,
  ComputeDevicesReport,
  DeviceOption,
  DlComputeBlock,
  DlDeviceEntry,
  DockingComputeBlock,
  DockingEngineRow,
} from "./compute";
export type {
  CacheCleanupAnswer,
  CrashBlock,
  CrashRow,
  DependencyRow,
  DiagnosticsDatabaseBlock,
  DiagnosticsDiskBlock,
  DiagnosticsScope,
  DiagnosticsSnapshot,
  DiagnosticsStorageBlock,
  LogHandlerRow,
  LogsBlock,
  RecoveryBlock,
  ScientificToolRow,
} from "./diagnostics";
export type {
  ExecutionPresetRow,
  PresetRecommendation,
  PresetSnapshot,
  PresetsView,
} from "./presets";

export const systemApi = {
  /** `GET /api/v1/system/resources` — the whole §15 snapshot. */
  async resources(): Promise<ResourceSnapshot> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/system/resources",
    );
    return parseResourceSnapshot(raw, "system resources");
  },

  /**
   * `GET /api/v1/system/diagnostics` — the §15.5 read-only
   * diagnostics answer (dependencies, scientific tools, storage,
   * crash, logs, recovery, scope).
   */
  async diagnostics(): Promise<DiagnosticsSnapshot> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/system/diagnostics",
    );
    return parseDiagnosticsSnapshot(raw, "system diagnostics");
  },

  /**
   * `POST /api/v1/system/cache/cleanup` — §15.5's safe cleanup: the
   * enumerated derived cache only, user data always preserved.
   */
  async cleanupCache(): Promise<CacheCleanupAnswer> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/system/cache/cleanup",
    );
    return parseCacheCleanupAnswer(raw, "cache cleanup");
  },

  /**
   * `GET /api/v1/system/presets` — INT-4: the execution-presets
   * table (the engine's own PRESETS, verbatim) + the recommendation
   * made against the live snapshot + the session echo.
   */
  async presets(): Promise<PresetsView> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/system/presets",
    );
    return parsePresetsView(raw, "system presets");
  },

  /**
   * `GET /api/v1/system/compute-devices` — part26 R16: the measured
   * per-family compute-device capability report (DL / boosting /
   * docking; camelCase keys). The single evidence lane every
   * capability-aware device control renders from — a GPU option
   * appears only where a runtime measurement says one runs.
   */
  async computeDevices(): Promise<ComputeDevicesReport> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/system/compute-devices",
    );
    return parseComputeDevicesReport(raw, "system compute-devices");
  },

  /**
   * `GET /api/v1/system/compute-scheduler` — part27 Phase 8 (r604):
   * the central compute lane's live budget state (the global
   * worker / native-thread / RAM budgets, the live jobs, and the
   * admission telemetry — every clamp advisory verbatim). The
   * disabled branch is a first-class honest answer, never an error.
   */
  async computeScheduler(): Promise<ComputeSchedulerAnswer> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/system/compute-scheduler",
    );
    return parseComputeSchedulerAnswer(raw, "system compute-scheduler");
  },
};
