/**
 * part16 §10 — the Phase-7 settings schema.
 *
 * The single typed shape every settings consumer reads. The §10
 * inventory this lane persists:
 *
 * * theme — light / dark / system (the persistent theme preference);
 * * density — the interface-density scale;
 * * charts — the colorblind-safe palette switch + the default chart
 *   export format (the plotly modebar camera honors it);
 * * notifications — the job-completion toast toggle (a REAL consumer:
 *   the shell's toast watcher);
 * * execution — the scientific execution default (the ML form's
 *   n_jobs prefill; the -1..64 passthrough contract of the r344
 *   Phase-2 fix, default 1 conservative);
 * * resourceMonitor — the Phase-8 floating monitor's preferences
 *   (roadmap #5 — validated + persisted here, consumed when that
 *   lane ships).
 *
 * §10's no-unsafe-values rule: the schema carries NO secrets, no
 * URLs, no tokens — validation rejects unknown keys outright.
 */

/**
 * part27 Phase 6 (flight 1) — the interface locale. English is the
 * shipped default; Persian is the explicitly selectable optional
 * locale (REQ-11). The vocabulary lives in services/i18n/types (the
 * leaf module — this file imports the type, the i18n index imports
 * the settings hook; the graph stays acyclic).
 */
import type { Locale } from "@/services/i18n/types";
import type { ThemeFamilyId } from "@/services/design/themeRegistry";

/** The §10 theme vocabulary. `system` follows `prefers-color-scheme`. */
export type ThemeSetting = "light" | "dark" | "system";

/**
 * part29 Phase D — the theme-family axis. The registry's closed
 * vocabulary is the canvas's own three directions; only mineral is
 * a full application theme, so the shipped default (and the only
 * selectable value today) is `"mineral"`. The field is additive
 * (the part27 Phase-6 `language` precedent): a v1 blob without it
 * hydrates over the defaults, and an unknown/removed family value
 * degrades to mineral alone in the store's hydration lane — never
 * taking the user's other settings down with it.
 */
export type ThemeFamilySetting = ThemeFamilyId;

/** The interface-density scale (the root font-size lane). */
export type DensitySetting = "comfortable" | "compact";

/** The chart export formats plotly's modebar camera supports. */
export type ChartExportFormat = "png" | "svg";

/** The persisted settings object. `schemaVersion` gates migrations. */
export interface AppSettings {
  readonly schemaVersion: 1;
  readonly language: Locale;
  readonly theme: ThemeSetting;
  /** part29 Phase D — the theme family (the registry's vocabulary). */
  readonly themeFamily: ThemeFamilySetting;
  readonly density: DensitySetting;
  readonly charts: {
    readonly colorblindSafe: boolean;
    readonly defaultExportFormat: ChartExportFormat;
  };
  readonly notifications: {
    readonly jobCompletionToasts: boolean;
  };
  readonly execution: {
    readonly defaultParallelism: number;
  };
  readonly resourceMonitor: {
    readonly updateIntervalMs: number;
    readonly visible: boolean;
    /**
     * part27 Phase 17 (r657) — the user's OWN warning thresholds (null =
     * off, the default): never a hardware/vendor claim, clearly labeled
     * as user-set in the panel.
     */
    readonly cpuThresholdPercent: number | null;
    readonly memoryThresholdPercent: number | null;
  };
}

/** The shipped defaults — conservative, honest, offline-first. */
export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: 1,
  language: "en",
  theme: "system",
  themeFamily: "mineral",
  density: "comfortable",
  charts: {
    colorblindSafe: false,
    defaultExportFormat: "png",
  },
  notifications: {
    jobCompletionToasts: true,
  },
  execution: {
    defaultParallelism: 1,
  },
  resourceMonitor: {
    updateIntervalMs: 2_000,
    visible: true,
    cpuThresholdPercent: null,
    memoryThresholdPercent: null,
  },
};

/**
 * A partial update — one honest surface for the panel: any subset of
 * the leaf values. `update()` validates the MERGED whole before
 * anything applies (§10 validate-before-apply).
 */
export interface SettingsPatch {
  readonly language?: Locale;
  readonly theme?: ThemeSetting;
  readonly themeFamily?: ThemeFamilySetting;
  readonly density?: DensitySetting;
  readonly charts?: { readonly colorblindSafe?: boolean; readonly defaultExportFormat?: ChartExportFormat };
  readonly notifications?: { readonly jobCompletionToasts?: boolean };
  readonly execution?: { readonly defaultParallelism?: number };
  readonly resourceMonitor?: {
    readonly updateIntervalMs?: number;
    readonly visible?: boolean;
    readonly cpuThresholdPercent?: number | null;
    readonly memoryThresholdPercent?: number | null;
  };
}

/**
 * part27 Phase 6 (flight 2 — the cut-off lane, completed) — the
 * stable machine codes behind the validation errors, parallel to the
 * English machine strings by index. The panel maps a code onto the
 * live locale's message; an unknown code falls back to the English
 * string, so a NEW validation rule can never render a blank. The
 * codes are part of the public contract now: renaming one is a
 * breaking change to the panel's dictionary.
 */
export const SETTINGS_ERROR_CODES = [
  "root-object",
  "unknown-key",
  "schema-version",
  "language-enum",
  "theme-enum",
  "theme-family-enum",
  "density-enum",
  "group-object",
  "unknown-group-key",
  "charts-colorblindSafe-type",
  "charts-format-enum",
  "notifications-toasts-type",
  "parallelism-range",
  "interval-range",
  "monitor-visible-type",
  "monitor-threshold-range",
] as const;

export type SettingsErrorCode = (typeof SETTINGS_ERROR_CODES)[number];
