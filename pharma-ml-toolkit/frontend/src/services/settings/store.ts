/**
 * part16 §10 — the Phase-7 settings store + persistence layer.
 *
 * The house pattern (part11 §8.2): a framework-free singleton the
 * React binding reads through `useSyncExternalStore` — no new
 * state-management dependency. The persistence layer is the WebView's
 * localStorage (works identically in the Vite dev lane and the
 * Tauri 2 host; the key is versioned so migrations stay explicit).
 *
 * The §10 contract enforced HERE, mechanically:
 *
 * * validate-before-apply — `update()` validates the merged WHOLE;
 *   an invalid candidate is rejected whole with its errors listed,
 *   and the snapshot, the document and the storage stay untouched;
 * * persisted settings are validated on read — corrupt or
 *   forward-schema junk degrades to the defaults, never a crash and
 *   never a partially-applied state;
 * * reset-to-default — one call, applied + persisted + notified;
 * * the DOM applications ride the SAME documentElement protocol the
 *   app already speaks: the `.dark` class (the Mineral tokens), the
 *   `data-density` attribute, and the `.charts-cvd` palette class
 *   (the PlotlyFigure theme observer re-draws live charts on class
 *   mutations — the palette flip re-themes every mounted chart).
 */

import {
  DEFAULT_SETTINGS,
  SETTINGS_ERROR_CODES,
  type AppSettings,
  type SettingsErrorCode,
  type SettingsPatch,
  type ThemeSetting,
} from "@/services/settings/types";
import {
  THEME_FAMILY_IDS,
  type ThemeFamilyId,
} from "@/services/design/themeRegistry";
import {
  LOCALE_DIR,
  LOCALE_LANG,
  SUPPORTED_LOCALES,
  type Locale,
} from "@/services/i18n/types";

export { DEFAULT_SETTINGS };
export type { AppSettings, SettingsPatch };

/**
 * The compile-time guard: every code the validator pushes must be in
 * the public vocabulary (a typo'd code fails the build, not the
 * panel).
 */
const _codeCoverage: readonly SettingsErrorCode[] = SETTINGS_ERROR_CODES;
void _codeCoverage;

/** The one localStorage key (schema-versioned). */
export const SETTINGS_STORAGE_KEY = "pharmaml.studio.settings.v1";

export type ValidationVerdict =
  | { readonly ok: true; readonly value: AppSettings }
  | {
      readonly ok: false;
      /** The English machine contract (the twins pin these phrases). */
      readonly errors: string[];
      /**
       * part27 Phase 6 flight 2 — the stable machine code per error,
       * parallel to `errors` by index. The panel maps a code onto the
       * live locale's message; an unknown code falls back to the
       * English string, so a NEW validation rule can never render a
       * blank. Codes are part of the public contract now: renaming
       * one is a breaking change to the panel's dictionary.
       */
      readonly codes: readonly string[];
    };

const THEMES: readonly ThemeSetting[] = ["light", "dark", "system"];
// part29 Phase D — the registry's closed family vocabulary (mineral /
// spectral / catalyst; the settings validate against the SAME list the
// panel renders, so a family the registry never knew is rejected here
// and falls to the default in the hydration lane).
const THEME_FAMILIES: readonly ThemeFamilyId[] = THEME_FAMILY_IDS;
const DENSITIES: readonly string[] = ["comfortable", "compact"];
const EXPORT_FORMATS: readonly string[] = ["png", "svg"];
const TOP_LEVEL_KEYS = [
  "schemaVersion",
  "language",
  "theme",
  "themeFamily",
  "density",
  "charts",
  "notifications",
  "execution",
  "resourceMonitor",
] as const;
const PARALLELISM_MIN = -1;
const PARALLELISM_MAX = 64;
const INTERVAL_MIN_MS = 250;
const INTERVAL_MAX_MS = 60_000;

/**
 * part27 Phase 6 (flight 2 — the cut-off lane, completed) — the two
 * dynamic validation ranges as contract constants: the panel's
 * localized range messages template them in (never re-hard-coded in
 * the dictionaries — one source per number).
 */
export const SETTINGS_VALIDATION_RANGES = {
  parallelism: `${PARALLELISM_MIN}..${PARALLELISM_MAX}`,
  intervalMs: `${INTERVAL_MIN_MS}..${INTERVAL_MAX_MS}`,
} as const;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

/**
 * Validate one settings candidate. Unknown keys are rejected (the
 * §10 no-unsafe-values rule — nothing unreviewed ever persists), and
 * every leaf is type- and range-checked.
 */
export function validateSettings(candidate: unknown): ValidationVerdict {
  const errors: string[] = [];
  const codes: SettingsErrorCode[] = [];
  const push = (code: SettingsErrorCode, message: string): void => {
    codes.push(code);
    errors.push(message);
  };
  if (!isPlainObject(candidate)) {
    return { ok: false, errors: ["settings must be an object"], codes: ["root-object"] };
  }
  for (const key of Object.keys(candidate)) {
    if (!(TOP_LEVEL_KEYS as readonly string[]).includes(key)) {
      push("unknown-key", `unknown setting "${key}" (rejected — no unsafe values)`);
    }
  }
  if (candidate["schemaVersion"] !== 1) {
    push("schema-version", "schemaVersion must be 1");
  }
  const language = candidate["language"];
  if (
    typeof language !== "string" ||
    !SUPPORTED_LOCALES.includes(language as Locale)
  ) {
    push("language-enum", 'language must be one of "en" | "fa"');
  }
  const theme = candidate["theme"];
  if (typeof theme !== "string" || !THEMES.includes(theme as ThemeSetting)) {
    push("theme-enum", 'theme must be one of "light" | "dark" | "system"');
  }
  // part29 Phase D — the family axis: the registry's own vocabulary
  // (unknown values fail HERE; the hydration lane below is what rescues
  // a REMOVED family from an older blob by dropping it pre-validation).
  const themeFamily = candidate["themeFamily"];
  if (
    typeof themeFamily !== "string" ||
    !THEME_FAMILIES.includes(themeFamily as ThemeFamilyId)
  ) {
    push(
      "theme-family-enum",
      'themeFamily must be one of "mineral" | "spectral" | "catalyst"',
    );
  }
  const density = candidate["density"];
  if (typeof density !== "string" || !DENSITIES.includes(density)) {
    push("density-enum", 'density must be "comfortable" | "compact"');
  }
  const group = (
    name: string,
    keys: readonly string[],
    check: (group: Record<string, unknown>) => void,
  ): void => {
    const raw = candidate[name];
    if (!isPlainObject(raw)) {
      push("group-object", `${name} must be an object`);
      return;
    }
    for (const key of Object.keys(raw)) {
      if (!keys.includes(key)) {
        push("unknown-group-key", `unknown setting "${name}.${key}"`);
      }
    }
    check(raw);
  };
  group("charts", ["colorblindSafe", "defaultExportFormat"], (charts) => {
    if (typeof charts["colorblindSafe"] !== "boolean") {
      push("charts-colorblindSafe-type", "charts.colorblindSafe must be a boolean");
    }
    const format = charts["defaultExportFormat"];
    if (typeof format !== "string" || !EXPORT_FORMATS.includes(format)) {
      push("charts-format-enum", 'charts.defaultExportFormat must be "png" | "svg"');
    }
  });
  group("notifications", ["jobCompletionToasts"], (notifications) => {
    if (typeof notifications["jobCompletionToasts"] !== "boolean") {
      push("notifications-toasts-type", "notifications.jobCompletionToasts must be a boolean");
    }
  });
  group("execution", ["defaultParallelism"], (execution) => {
    const parallelism = execution["defaultParallelism"];
    if (
      !isInteger(parallelism) ||
      parallelism < PARALLELISM_MIN ||
      parallelism > PARALLELISM_MAX
    ) {
      push(
        "parallelism-range",
        `execution.defaultParallelism must be an integer in ${PARALLELISM_MIN}..${PARALLELISM_MAX}`,
      );
    }
  });
  group(
    "resourceMonitor",
    ["updateIntervalMs", "visible", "cpuThresholdPercent", "memoryThresholdPercent"],
    (monitor) => {
    const interval = monitor["updateIntervalMs"];
    if (
      !isInteger(interval) ||
      interval < INTERVAL_MIN_MS ||
      interval > INTERVAL_MAX_MS
    ) {
      push(
        "interval-range",
        `resourceMonitor.updateIntervalMs must be an integer in ${INTERVAL_MIN_MS}..${INTERVAL_MAX_MS}`,
      );
    }
    if (typeof monitor["visible"] !== "boolean") {
      push("monitor-visible-type", "resourceMonitor.visible must be a boolean");
    }
    // part27 Phase 17 (r657): the thresholds are null-or-integer 1..100 —
    // null (off) is the shipped default, never a hardware claim
    for (const field of ["cpuThresholdPercent", "memoryThresholdPercent"] as const) {
      const value = monitor[field];
      if (value === null) {
        continue;
      }
      if (!isInteger(value) || value < 1 || value > 100) {
        push(
          "monitor-threshold-range",
          `resourceMonitor.${field} must be null or an integer in 1..100`,
        );
      }
    }
  });
  if (errors.length > 0) {
    return { ok: false, errors, codes };
  }
  return {
    ok: true,
    value: candidate as unknown as AppSettings,
  };
}

/**
 * part27 Phase 6 (flight 1) — the additive-field hydration: a blob
 * persisted BEFORE the language field existed hydrates over the
 * shipped defaults first, so the user's theme/density/toasts survive
 * the upgrade and only the missing field takes its default (English).
 * Hydration never rescues anything the validation would reject — an
 * unknown key or a bad value still degrades the whole blob to the
 * defaults (the §10 validated-on-read contract is untouched).
 *
 * part29 Phase D — ONE rescue, the family axis: an unknown/REMOVED
 * themeFamily value (a family some older build selected that a later
 * registry dropped) is DROPPED here so the rest of the blob survives
 * on the mineral default. The phase's own safe-fallback rule — a
 * removed family degrades to mineral ALONE, never taking the user's
 * theme/density/toasts down with it. Every other field still rides
 * the whole-blob validated-on-read discipline.
 */
function hydrate(raw: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(raw)) {
    const value = raw[key];
    if (isPlainObject(value) && isPlainObject(merged[key])) {
      merged[key] = { ...(merged[key] as Record<string, unknown>), ...value };
    } else {
      merged[key] = value;
    }
  }
  if (
    !("themeFamily" in raw) ||
    !THEME_FAMILIES.includes(raw["themeFamily"] as ThemeFamilyId)
  ) {
    merged["themeFamily"] = "mineral";
  }
  return merged;
}

/** Read the persisted settings — validated on read, null on anything invalid. */
function readPersisted(): AppSettings | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return null;
    }
    const verdict = validateSettings(hydrate(parsed));
    return verdict.ok ? verdict.value : null;
  } catch {
    // corrupt JSON, storage unavailable, private-mode refusals: the
    // settings degrade to the in-session defaults, never a crash
    return null;
  }
}

/** Persist — best-effort: a storage failure degrades to in-memory settings. */
function persist(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // quota or privacy mode: the app keeps running on the memory copy
  }
}

/** The effective theme under the `system` lane (no matchMedia -> light). */
function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function effectiveTheme(theme: ThemeSetting): "light" | "dark" {
  if (theme === "system") {
    return systemPrefersDark() ? "dark" : "light";
  }
  return theme;
}

/**
 * The settings store. `createSettingsStore()` builds an isolated
 * instance (the tests' lane); `getSettingsStore()` is the app's
 * singleton over the real localStorage.
 */
export class SettingsStore {
  private current: AppSettings;
  private readonly listeners = new Set<() => void>();
  private mediaListener: (() => void) | null = null;

  constructor() {
    this.current = readPersisted() ?? DEFAULT_SETTINGS;
    this.applyToDocument();
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      // the system lane: follow the OS while theme === "system"; an
      // explicit choice simply stops matching (the listener re-checks)
      const query = window.matchMedia("(prefers-color-scheme: dark)");
      const onchange = (): void => {
        if (this.current.theme === "system") {
          this.applyTheme();
        }
      };
      query.addEventListener?.("change", onchange);
      this.mediaListener = () => query.removeEventListener?.("change", onchange);
    }
  }

  /** The referentially-stable snapshot (useSyncExternalStore-ready). */
  snapshot(): AppSettings {
    return this.current;
  }

  /** Subscribe to settings changes. Returns the unsubscribe fn. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Update with a patch: the merged whole is validated FIRST; on any
   * error nothing changes (§10 validate-before-apply).
   */
  update(patch: SettingsPatch): ValidationVerdict {
    const merged: AppSettings = {
      ...this.current,
      ...(patch.language !== undefined ? { language: patch.language } : {}),
      ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
      ...(patch.themeFamily !== undefined ? { themeFamily: patch.themeFamily } : {}),
      ...(patch.density !== undefined ? { density: patch.density } : {}),
      charts: { ...this.current.charts, ...(patch.charts ?? {}) },
      notifications: { ...this.current.notifications, ...(patch.notifications ?? {}) },
      execution: { ...this.current.execution, ...(patch.execution ?? {}) },
      resourceMonitor: { ...this.current.resourceMonitor, ...(patch.resourceMonitor ?? {}) },
    };
    const verdict = validateSettings(merged);
    if (!verdict.ok) {
      return verdict;
    }
    this.current = verdict.value;
    this.commit();
    return verdict;
  }

  /** Reset every setting to the shipped defaults. */
  reset(): void {
    this.current = DEFAULT_SETTINGS;
    this.commit();
  }

  private commit(): void {
    persist(this.current);
    this.applyToDocument();
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** All the DOM applications (theme class, density, CVD palette, locale). */
  private applyToDocument(): void {
    this.applyTheme();
    document.documentElement.dataset.density = this.current.density;
    // part29 Phase D — the family's DOM protocol: the root attribute
    // the chart/dialog/popover surfaces can scope to (today exactly one
    // family paints tokens — mineral — so the attribute changes nothing
    // visually; it is the contract carrier for the registry's future
    // families, set in the SAME single place as the density lane).
    document.documentElement.dataset.themeFamily = this.current.themeFamily;
    document.documentElement.classList.toggle(
      "charts-cvd",
      this.current.charts.colorblindSafe,
    );
    // part27 Phase 6 — the document-level locale protocol: lang and
    // dir are written HERE (one place), exactly like the theme class
    // and the density attribute. RTL layout flows from
    // documentElement.dir through the CSS logical properties.
    document.documentElement.lang = LOCALE_LANG[this.current.language];
    document.documentElement.dir = LOCALE_DIR[this.current.language];
  }

  private applyTheme(): void {
    document.documentElement.classList.toggle(
      "dark",
      effectiveTheme(this.current.theme) === "dark",
    );
  }

  /** Tests only: detach the matchMedia listener. */
  dispose(): void {
    this.mediaListener?.();
    this.mediaListener = null;
    this.listeners.clear();
  }
}

/** The singleton (the app's store). */
let singleton: SettingsStore | null = null;

export function getSettingsStore(): SettingsStore {
  if (singleton === null) {
    singleton = new SettingsStore();
  }
  return singleton;
}

/** An isolated instance for tests (its own document applications). */
export function createSettingsStore(): SettingsStore {
  return new SettingsStore();
}
