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

/**
 * part27 Phase 6 (flight 4 — the page-registry stage vocabulary) —
 * the live locale's rendering for one stage of one workflow, keyed by
 * the STABLE ids (never the display strings). The dictionary branch's
 * English values are byte-identical to the pages' own STAGES
 * registries (the parity suite re-proves it), so the English path
 * renders exactly the registry literal — and this lookup is the ONE
 * boundary where dynamic ids cross into the typed dictionary: the
 * cast is documented here, everything around it stays typed.
 *
 * The lookup is deliberately defensive (the r459
 * registry-introduction rule): a synthetic workflow id or an unknown
 * stage id — an isolated unit context, a future stage before its
 * dictionary entry — returns null and the caller renders the
 * REGISTRY's own label/description, never a blank and never a
 * re-frozen literal.
 */
export function stageVocabularyFor(
  locale: Locale,
  workflowId: string,
  stageId: string,
): { label: string; description: string } | null {
  const branch = (DICTIONARIES[locale].stageVocabulary as Readonly<
    Record<string, Readonly<Record<string, { label: string; description: string } | undefined>> | undefined>
  >)[workflowId];
  const hit = branch?.[stageId];
  return hit ?? null;
}

/**
 * part27 Phase 6 (flight 5 — the definitions-registry introductions)
 * — the live locale's rendering for one workflow's ~five-line
 * introduction, keyed by the stable workspace id. The English values
 * are byte-identical to the definitions registry's arrays (the parity
 * twin re-proves it); the Persian carries exactly the same line count
 * (the tuple length is part of the compile-time Dictionary contract).
 * Same defensive rule as every registry lookup: a synthetic workflow
 * id returns null and the caller renders the REGISTRY's own lines,
 * never a blank.
 */
export function workflowIntroductionFor(
  locale: Locale,
  workflowId: string,
): readonly string[] | null {
  const branch = (DICTIONARIES[locale].workflowIntroductions as Readonly<
    Record<string, readonly string[] | undefined>
  >)[workflowId];
  return branch ?? null;
}

/**
 * part27 Phase 6 (flight 7 — the page chrome: the shell title/purpose
 * wiring + the boundary-notice lane) — the live locale's rendering for
 * one workflow's header chrome (the h1 title, the one-line purpose,
 * the optional boundary notice), keyed by the stable workspace id.
 * The English values are byte-identical to the pages' own
 * WorkflowShell prop literals (the parity twin re-proves it
 * source-level; the titles equal the workspace registry labels).
 * Same defensive rule as every registry lookup: a synthetic workflow
 * id returns null and the caller renders the PAGE's own props, never
 * a blank and never a re-frozen literal.
 */
export function pageChromeFor(
  locale: Locale,
  workflowId: string,
): { title: string; purpose: string; boundaryNotice: string } | null {
  const branch = (DICTIONARIES[locale].pageChrome as Readonly<
    Record<string, { title: string; purpose: string; boundaryNotice: string } | undefined>
  >)[workflowId];
  return branch ?? null;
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
 * part27 Phase 6 (flight 11 — the database-preferences lane) —
 * three-argument template fill:
 * `fmt3("now holds {1} (the list showed {2})", key, actual, listed)`.
 * Same discipline as `fmt`/`fmt2`: the placeholders are positional and
 * the Persian templates reorder freely around them.
 */
export function fmt3(
  template: string,
  first: string,
  second: string,
  third: string,
): string {
  return template
    .replace("{0}", first)
    .replace("{1}", second)
    .replace("{2}", third);
}

/**
 * part27 Phase 6 (flight 14 — the Datasets Inspect/registry lane) —
 * the N-argument template fill for the count-dense metadata lines
 * (the deletion gate's rows × columns · target · task · created · id
 * line, the selected card's profile line):
 * `fmtN("{0} rows × {1} columns · ...", values)`. Same discipline as
 * `fmt`/`fmt2`/`fmt3`: the placeholders are positional and the Persian
 * templates reorder freely around them. Every slot the English
 * template carries must render in BOTH locales (the flight-14 guards
 * pin the placeholder parity per template).
 */
export function fmtN(
  template: string,
  values: readonly string[],
): string {
  return values.reduce(
    (acc, value, index) => acc.replace(`{${index}}`, value),
    template,
  );
}

/**
 * part27 Phase 6 (flight 14 — the Inspect/registry lane) — the
 * counted-noun form for the registry's count phrases ("3 datasets",
 * "1 dataset"). English morphology appends the plural suffix to the
 * noun slot; the Persian numeral takes the singular noun (no plural
 * suffix after numbers). The MACHINE count itself never rides here —
 * it is always a separate template slot — only the noun's morphology
 * is locale-aware.
 */
export function countedNoun(
  locale: Locale,
  noun: string,
  count: number,
): string {
  return locale === "en" ? `${noun}${count === 1 ? "" : "s"}` : noun;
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
