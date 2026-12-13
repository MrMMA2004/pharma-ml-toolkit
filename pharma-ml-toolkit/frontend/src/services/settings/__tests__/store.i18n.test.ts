import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SETTINGS_VALIDATION_RANGES,
  createSettingsStore,
  validateSettings,
} from "@/services/settings/store";
import {
  SETTINGS_ERROR_CODES,
  type AppSettings,
} from "@/services/settings/types";

/**
 * part27 Phase 6 (flight 1) — the language setting's store contract.
 *
 * The §10 rules this lane pins on top of the existing store suite:
 *  - `language` is a first-class validated setting (en | fa, nothing
 *    else ever applies);
 *  - the DOM locale protocol — documentElement.lang and .dir are
 *    written by the SAME applyToDocument pass that applies the theme
 *    class and the density attribute (fa-IR + rtl under Persian, en +
 *    ltr under English);
 *  - the additive-field migration: a blob persisted BEFORE the
 *    language field existed hydrates over the shipped defaults, so the
 *    user's theme/density choices survive the upgrade with language
 *    falling back to English — the §10 validated-on-read contract
 *    untouched (unknown keys and bad values still degrade whole);
 *  - reset-to-default returns the locale to English.
 */

const CLEAN: AppSettings = DEFAULT_SETTINGS;

describe("validateSettings — the language field", () => {
  it("accepts both locales", () => {
    expect(validateSettings({ ...CLEAN, language: "en" }).ok).toBe(true);
    expect(validateSettings({ ...CLEAN, language: "fa" }).ok).toBe(true);
  });

  it("rejects any other language value (no unsafe values, ever)", () => {
    for (const bad of ["de", "persian", "", "FA", 1, null]) {
      expect(validateSettings({ ...CLEAN, language: bad } as object).ok).toBe(false);
    }
  });

  it("rejects a missing language (the whole-object rule)", () => {
    const { language: _omitted, ...withoutLanguage } = CLEAN;
    void _omitted;
    expect(validateSettings(withoutLanguage).ok).toBe(false);
  });
});

describe("the settings store — the language lane + the DOM locale protocol", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("defaults to English (the shipped default) with an ltr document", () => {
    const store = createSettingsStore();
    expect(store.snapshot().language).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    store.dispose();
  });

  it("applies + persists Persian: fa-IR document language and rtl direction", () => {
    const store = createSettingsStore();
    const verdict = store.update({ language: "fa" });
    expect(verdict.ok).toBe(true);
    expect(store.snapshot().language).toBe("fa");
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
    const persisted = JSON.parse(
      window.localStorage.getItem(SETTINGS_STORAGE_KEY)!,
    );
    expect(persisted.language).toBe("fa");
    store.dispose();
  });

  it("switches back to English at runtime and the document follows", () => {
    const store = createSettingsStore();
    store.update({ language: "fa" });
    store.update({ language: "en" });
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    store.dispose();
  });

  it("survives a restart (a fresh store reads the persisted locale)", () => {
    const first = createSettingsStore();
    first.update({ language: "fa" });
    first.dispose();
    const second = createSettingsStore();
    expect(second.snapshot().language).toBe("fa");
    expect(document.documentElement.dir).toBe("rtl");
    second.dispose();
  });

  it("resets the locale to the English default on reset()", () => {
    const store = createSettingsStore();
    store.update({ language: "fa" });
    store.reset();
    expect(store.snapshot().language).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    store.dispose();
  });
});

describe("the additive-field hydration (blobs persisted before the language field)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("keeps the user's theme and defaults the locale to English", () => {
    // a v1 blob exactly as the pre-Phase-6 panel would have written it
    const legacyBlob = {
      schemaVersion: 1,
      theme: "dark",
      density: "compact",
      charts: { colorblindSafe: true, defaultExportFormat: "svg" },
      notifications: { jobCompletionToasts: false },
      execution: { defaultParallelism: 8 },
      resourceMonitor: { updateIntervalMs: 5000, visible: false },
    };
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(legacyBlob));

    const store = createSettingsStore();
    const snapshot = store.snapshot();
    // the missing additive field takes its default…
    expect(snapshot.language).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    // …and every pre-existing choice survives the upgrade
    expect(snapshot.theme).toBe("dark");
    expect(snapshot.density).toBe("compact");
    expect(snapshot.charts.colorblindSafe).toBe(true);
    expect(snapshot.charts.defaultExportFormat).toBe("svg");
    expect(snapshot.notifications.jobCompletionToasts).toBe(false);
    expect(snapshot.execution.defaultParallelism).toBe(8);
    expect(snapshot.resourceMonitor.updateIntervalMs).toBe(5000);
    expect(snapshot.resourceMonitor.visible).toBe(false);
    store.dispose();
  });

  it("still degrades WHOLE on unsafe values — hydration rescues nothing", () => {
    const unsafeBlob = {
      schemaVersion: 1,
      theme: "dark",
      apiToken: "should-not-exist",
    };
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(unsafeBlob));
    const store = createSettingsStore();
    const snapshot = store.snapshot();
    expect(snapshot).toEqual(DEFAULT_SETTINGS);
    expect(snapshot.theme).toBe(DEFAULT_SETTINGS.theme);
    store.dispose();
  });
});

// ---------------------------------------------------------------------------
// part27 Phase 6 flight 2 (the cut-off lane, completed) — the codes contract

describe("validateSettings — the machine codes (flight 2)", () => {
  it("carries codes parallel to errors by index on every rejection", () => {
    const verdict = validateSettings({ schemaVersion: 1, nonsense: true });
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.errors.length).toBe(verdict.codes.length);
    expect(verdict.codes).toContain("unknown-key");
    const whole = validateSettings("a string");
    expect(whole.ok).toBe(false);
    if (whole.ok) return;
    expect(whole.codes).toEqual(["root-object"]);
    expect(whole.errors).toEqual(["settings must be an object"]);
  });

  it("pushes only codes from the public vocabulary table", () => {
    const bad = {
      schemaVersion: 2,
      language: "fr",
      theme: "sepia",
      density: "cozy",
      charts: { colorblindSafe: "yes", defaultExportFormat: "pdf" },
      notifications: { jobCompletionToasts: 3 },
      execution: { defaultParallelism: 999 },
      resourceMonitor: { updateIntervalMs: 1, visible: "no" },
    };
    const verdict = validateSettings(bad);
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.errors.length).toBe(verdict.codes.length);
    for (const code of verdict.codes) {
      expect(SETTINGS_ERROR_CODES).toContain(code);
    }
    // the range codes ride the contract constants (never re-hard-coded)
    expect(SETTINGS_VALIDATION_RANGES.parallelism).toBe("-1..64");
    expect(SETTINGS_VALIDATION_RANGES.intervalMs).toBe("250..60000");
  });
});
