---
name: pharmaml-design-themes
description: The PharmaML design-system theme lane — the typed theme registry derived field-by-field from the canvas extraction, mineral as the only selectable family (spectral/catalyst as evidence cards), and the additive themeFamily settings field with safe-fallback hydration.
---

# Skill: pharmaml-design-themes

Project-specific skill for the **design-system theme** lane. Written
from the r723 Phase-D evidence
(`pharma-ml-toolkit/docs/audits/DESIGN_THEMES.md`).

## Triggers

- Theme selection, persistence, or family-availability questions.
- Any change to the theme registry, the themeFamily settings field,
  or the theme picker panel.
- Design-token work derived from the Design System canvas source.
- Accessibility of theme contrast/state (aria-current on the picker
  cards).

## Non-triggers

- Persian/RTL copy on the theme panel (→ `pharmaml-i18n-fa-rtl` —
  though the family section ships EN+FA natively here).
- General chart styling beyond theme tokens.

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/DESIGN_THEMES.md` — the registry
   contract and the family evidence.
2. `pharma-ml-toolkit/frontend/src/services/design/themeRegistry.ts`
   — the typed registry (the derived field-by-field structure).
3. The settings store's `themeFamily` field (the additive v1-blob
   hydration fallback + the family enum validation) and the panel's
   family section (cards, swatches, EN+FA).
4. The Design System source of record (`upload/Design System.pdf`
   + the extracted tokens) — the registry is DERIVED from it, never
   authored freehand.

## Step-by-step workflow

1. **Read the registry before writing CSS**: every themeable value
   resolves through the typed registry; a value not in the registry
   is not themable by fiat.
2. **Family availability is evidence-based**: `mineral` is the only
   selectable family (the only full semantic token set); `spectral`
   and `catalyst` are documented evidence cards in the panel — never
   switches. Do not "complete" a partial family to make it selectable
   without the full token extraction + an owner decision.
3. **Settings hydration is additive**: the `themeFamily` field must
   hydrate safely from pre-existing v1 blobs (the safe fallback), so
   stored settings never break on upgrade.
4. **Persistence**: a selected family must persist and re-apply on
   reload (the settings-store family lanes).
5. **Accessibility**: the picker cards carry aria-current; contrast
   states hold at WCAG 2.2 levels across the family.
6. **Pin with tests**: the themeRegistry suite + the settings-store
   family lanes + the panel family drive (the r723 twin suites) are
   red-first for any drift.

## Safety constraints

- Never invent theme tokens not present in the extraction source.
- Never expose a partial family as selectable — evidence card only.
- Never break the v1-blob hydration path (backward compatibility).
- Preserve the theme-family-enum validation code EN+FA.

## Tests

- The themeRegistry suite (9 cases, the r723 twin).
- The settings-store family lanes + the panel family drive.
- The frontend battery (vitest) at large.

## Deliverables

Dated addendum in `docs/audits/DESIGN_THEMES.md`, the registry diff
if any, the receipts.

## Links

- WCAG 2.2:
  https://www.w3.org/TR/WCAG22/
- React (the panel layer):
  https://react.dev/learn/

## Limitations

- Spectral/catalyst stay non-selectable until their token sets are
  complete and the owner approves promotion — this is a documented
  evidence state, not a defect.
- Charts' theme propagation relies on the token layer; per-chart
  hard-coding is out of policy and must be routed back to tokens.

## Escalation rules

- Any new family or token-set promotion needs the owner's explicit
  approval plus the full extraction evidence (recorded in the audit
  doc) — never a silent registry edit.
