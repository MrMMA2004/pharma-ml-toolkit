/**
 * part27 Phase 6 (flight 1 — the locale foundation) — the i18n index.
 *
 * The house pattern, kept deliberately: NO new dependency, no
 * react-i18next, no Intl plumbing of our own — the locale lives in the
 * existing settings store (persisted, validated, migrated like every
 * other setting) and `useTranslation()` is a thin React binding over
 * `useSettings()`, exactly like `useSettings` itself binds the
 * framework-free store singleton. A locale switch re-renders every
 * consumer because it IS a settings change.
 *
 * The document-level effects (documentElement.lang / .dir) ride the
 * store's OWN applyToDocument pass — the same protocol that already
 * applies the theme class and the density attribute — so there is
 * exactly one place where the DOM locale is written.
 *
 * The dictionaries are statically imported (both locales together are
 * a few KB): the offline-first product never fetches translations,
 * and the tree-shaker keeps both because both are selectable at
 * runtime.
 */

import { useSettings } from "@/hooks/useSettings";

import { en } from "@/services/i18n/en";
import { fa } from "@/services/i18n/fa";
import type { Dictionary, WorkspaceStrings } from "@/services/i18n/en";
import type { Locale } from "@/services/i18n/types";
import type { WorkspaceId } from "@/app/workspaces";

export { en, fa };
export type { Dictionary };

/** Every locale's dictionary, keyed by the locale itself. */
export const DICTIONARIES: Readonly<Record<Locale, Dictionary>> = { en, fa };

/**
 * The per-workspace strings for a locale — the nav and the shell
 * consume this indexed by the stable workspace id.
 */
export function workspaceStrings(
  locale: Locale,
  id: WorkspaceId,
): WorkspaceStrings {
  return DICTIONARIES[locale].workspaces[id];
}

/** One-argument template fill: `fmt(" (memory: {0})", value)`. */
export function fmt(template: string, value: string): string {
  return template.replace("{0}", value);
}

/**
 * part27 Phase 6 (flight 2) — two-argument template fill:
 * `fmt2("go to {0} — {1}", workflow, section)`. Same discipline as
 * `fmt`: the placeholders are positional and the Persian templates
 * reorder freely around them ("رفتن به {0} — {1}").
 */
export function fmt2(template: string, first: string, second: string): string {
  return template.replace("{0}", first).replace("{1}", second);
}

/**
 * The translation binding: the live dictionary for the live locale.
 * Components read typed branches (`t.settings.language.title`), so a
 * missing key is a compile error, never a runtime blank.
 */
export function useTranslation(): { locale: Locale; t: Dictionary } {
  const settings = useSettings();
  const locale = settings.language;
  return { locale, t: DICTIONARIES[locale] };
}
