# DESIGN_THEMES.md — PharmaML Studio master-prompt part29, Phase D

- **Timestamp (audit-freeze):** 2026-12-18 23:30 UTC (2026-12-19 03:00 Asia/Tehran).
- **Auditing session:** the 518th recorded run (r723), the four-phase window
  (D + F + G + H per the owner's directive, executed in the standing §15 order).
- **Baseline:** `ad795340` (= the r723 sync disposition atop `0fb84eac`, the r722
  close = `origin/main`). VERSION `1.2.296`.
- **Method:** source-first (part29 §0 rules): the design sources inspected directly —
  `upload/Design System.pdf` (the 152 KB master prompt text), `upload/Design System.svg`
  (the 19,899,234 B vector canvas — the authoritative visual source per its own §3),
  and `upload/Design System part2.zip` (three outlined SVG exports, zero `<text>`
  elements — geometry-only, no readable token content). No invented theme names, no
  invented tokens; the extraction registry (`services/design/canvasTokens.ts`, part26
  R07) is the single source of truth and the new registry DERIVES from it.

## 1. The approved theme inventory (extracted, not invented)

| Direction | Card | State | Full semantic token set | Registry role |
| --- | --- | --- | --- | --- |
| **Mineral** | 01 / MINERAL | Selected · evidence before decoration | **YES** — the full light + dark semantic export (bg/text/border/action/focus/status, ~20 roles; painted by the app since part23 Stage D) | The selectable family (the only one), shipped default |
| **Spectral** | 02 / SPECTRAL | Alternative · analytical and editorial | NO — a direction card with three swatches (#F5F2EC paper, #F3F5F1 paper-alt, #5048A5 indigo) | Documented evidence — exposed, never a switch |
| **Catalyst** | 03 / CATALYST | Alternative · continuity with the existing identity | NO — a direction card with three swatches (#172F43 navy, #F3F5F1 ivory, #C6E84B lime) | Documented evidence — exposed, never a switch |

The scope decision is the phase's own rule applied: "Support approved theme family +
appearance (light/dark/system) + optional chart palette + density, **only if supported
by source design**" and "do not invent theme names" — the canvas gives Spectral and
Catalyst direction CARDS, not token sets, so shipping them as switchable application
themes would require inventing the ~20 semantic tokens each that the canvas never gave
them. The alternatives are EXPOSED (the phase's title) as documented cards with their
verbatim canvas evidence — the same standing rule the Introduction page's
`DesignDirectionsCard` already renders under (part26 R07).

## 2. The axes the settings model now carries

| Axis | Values | Persisted field | Notes |
| --- | --- | --- | --- |
| Theme family | `mineral` (default) / `spectral` / `catalyst` | `themeFamily` (NEW, additive) | Only mineral is selectable today; the field is the registry's closed vocabulary |
| Appearance | `light` / `dark` / `system` | `theme` (unchanged) | `system` follows `prefers-color-scheme` via the store's matchMedia listener |
| Chart palette | canvas paired (7, theme-aware) / classic Okabe-Ito (5, CVD) | `charts.colorblindSafe` (unchanged) | The two documented sets; the `.charts-cvd` class flips every mounted chart live |
| Density | `comfortable` / `compact` | `density` (unchanged) | The `data-density` root attribute |

The migration is the house additive-field precedent (part27 Phase 6's `language` lane):
a persisted v1 blob without `themeFamily` hydrates over the defaults (mineral); the
schema version stays 1 — no breaking migration owed. The safe-fallback rule is
enforced in the store's hydration lane: an unknown/REMOVED family value (a family some
older build selected that a later registry dropped) is DROPPED pre-validation so the
rest of the blob survives — the family degrades to mineral ALONE, never taking the
user's theme/density/toasts down with it. An unknown family in a direct `update()`
patch still fails validation whole (`theme-family-enum`, the 15th error code, EN+FA).

## 3. The registry + UI implementation

`services/design/themeRegistry.ts` (NEW): the typed registry — `THEME_FAMILIES`
derived field-by-field from `DESIGN_DIRECTIONS` (no hex/card/state/purpose re-typed,
so the settings surface can never drift from the canvas extraction),
`THEME_FAMILY_IDS` (the closed vocabulary the store validates against),
`isThemeFamilyId` / `resolveThemeFamily` (the safe-fallback contract),
`DEFAULT_THEME_FAMILY = "mineral"`, plus the `APPEARANCE_MODES` and `CHART_PALETTES`
vocabulary tables (the phase's family+appearance+palette+density model, complete).

`services/settings/types.ts` + `store.ts`: the additive `themeFamily` field, the
`theme-family-enum` validation code, the hydration safe-fallback lane, and the family's
DOM protocol — `documentElement.dataset.themeFamily` written in the SAME single
`applyToDocument()` pass as the density attribute (the contract carrier for the
registry's future families; today exactly one family paints tokens so the attribute
changes nothing visually).

`components/settings/SettingsPanel.tsx`: the new **Theme family** section — the three
registry cards with preview swatches (the canvas's own hexes), the verbatim card
name + state line + purpose paragraph, the ACTIVE marker (`aria-current`, the primary
border, the check icon) on mineral, and the honest documented-only note on the
alternatives. Keyboard accessibility: the section is presentational evidence (no
switch for a token-less family — a control that cannot act is worse than honest
documentation); the interactive axes remain the light/dark/system radios, the density
radios, and the chart-palette radios, all keyboard-reachable with the live-apply
contract (`update()` → `commit()` → the DOM class/attribute flips → the
PlotlyFigure observer re-draws mounted charts without reload). EN + FA strings added
to both dictionaries (`familyLegend`, `familyActiveAria`, `familySwatchesAria`,
`familyDocumentedOnly`, `familyNote` — the Persian a real translation with the
family brand names kept Latin per the terminology rule).

## 4. Verification (this environment's honest boundary)

Verified here (vitest + the Python twin guards, all green):

- `services/design/__tests__/themeRegistry.test.ts` (NEW, 9 tests): the three-family
  inventory in canvas order; the field-by-field derivation (no drift); mineral the
  only selectable; the fallback resolution for unknown/removed/malformed values; the
  appearance + palette vocabularies.
- `services/settings/__tests__/store.test.ts` (+4 lanes): the DOM family attribute;
  the unknown-family validation failure; the REMOVED-family hydration fallback
  (mineral alone, the other settings SURVIVE); the pre-Phase-D blob hydration + the
  family round-trip persistence.
- `components/settings/__tests__/SettingsPanel.test.tsx` (+1 lane): the three cards
  render with verbatim names, the active/selectable markers, the documented-only
  notes, and the root attribute.
- `tests/test_frontend_i18n.py` (+3 guard tests, the error inventory lists updated
  to the 15-code branch): the registry derivation, the schema/store family contract,
  the panel exposure, and the bilingual family chrome.
- `tsc --noEmit` clean; the full `test_frontend_i18n.py` (318 tests) and
  `test_phase17_consistency.py` suites green after the changes.

NOT verifiable in this environment (the standing honest boundary — no Windows
hardware/GUI): the Windows Desktop Studio acceptance for the panel's family cards
(the visual card layout, the swatch chips, the RTL rendering of the Persian family
note in the Tauri WebView) and the screenshot regression across major screens —
these remain the owner's physical-machine lane, the same outstanding acceptance
boundary `EXPORT_FAILURE_ANALYSIS.md` records for Phases B/C/E. The OS `system`
behavior is pinned by the store's existing matchMedia test (the listener contract
unchanged); persistence-after-restart is pinned by the store round-trip tests.
