/**
 * part27 Phase 6 (flight 1 — the locale foundation) — the locale
 * vocabulary.
 *
 * The phase's contract (part27 §4 REQ-11): English stays the default;
 * Persian is an explicitly selectable optional locale persisted in the
 * existing settings store. This type is the whole vocabulary for now —
 * exactly two locales, no more, no less: adding a locale means adding
 * a dictionary AND a settings-store validation entry, never a
 * scattered ad-hoc string.
 *
 * The vocabulary is deliberately a leaf module (no imports): the
 * settings schema types import `Locale` from here while the i18n
 * index imports the settings hook — the import graph stays acyclic
 * (settings/types -> i18n/types; i18n/index -> settings/hooks).
 */

/** The supported UI locales. English is the shipped default. */
export type Locale = "en" | "fa";

/** The BCP-47 document language for each locale (documentElement.lang). */
export const LOCALE_LANG: Readonly<Record<Locale, string>> = {
  en: "en",
  fa: "fa-IR",
};

/** The base writing direction for each locale (documentElement.dir). */
export const LOCALE_DIR: Readonly<Record<Locale, "ltr" | "rtl">> = {
  en: "ltr",
  fa: "rtl",
};

/** Every selectable locale — the settings-store validation table. */
export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "fa"];
