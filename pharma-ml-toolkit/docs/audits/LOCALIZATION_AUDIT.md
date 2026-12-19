# LOCALIZATION_AUDIT.md — PharmaML Studio master-prompt part29, Phase F

- **Timestamp (audit-freeze):** 2026-12-18 23:55 UTC (2026-12-19 03:25 Asia/Tehran).
- **Auditing session:** the 518th recorded run (r723), the four-phase window (D+F+G+H).
- **Baseline:** `ad795340` (the r723 sync disposition atop `0fb84eac`). VERSION `1.2.296`.
- **Method:** machine audit over the live sources (the JSX-literal scan below), the
  vitest parity gates, and the shipped-dictionary extraction — per §0: no fabricated
  completeness claims; the Persian-speaking-reviewer acceptance is honestly
  NOT AVAILABLE in this environment (recorded as the standing boundary).

## 1. The completeness gates (what "complete" is enforced to mean)

The per-locale completeness gate (`services/i18n/__tests__/locales.test.ts`) already
enforced: identical key-path sets in BOTH dictionaries (both directions), NO empty
string in either locale (a lazy translation cannot ship), the English dictionary
pinned byte-identical to the WORKSPACES registry, and the real-translation check
(fa ≠ en per workspace, with the PK/PD Latin exception).

**Added this round (the phase's own rules):**

- **The {N} interpolation parity gate** — every key's English and Persian values carry
  the IDENTICAL placeholder multiset (`{0}`, `{1}`, …). A template whose fa translation
  drops or duplicates a placeholder now fails CI before it can render a broken fill.
  Verified green over the whole dictionary (both directions) — the shipped dictionary
  was already placeholder-consistent; the gate now holds the line.
- **The terminology glossary + allowlist** (`services/i18n/terminology.ts`, NEW): 25
  rows — the phase's own seven-term allowlist (SMILES, QSAR, ROC-AUC, SHAP, CPU, GPU,
  API) plus the domain families (AST, MIC, MDR/XDR/PDR, AWaRe, EUCAST/CLSI/FDA, InChI,
  Morgan/RDKit descriptors, Plotly, PK/PD) all **stays-Latin** with context + notes,
  and 10 rows with **approved Persian equivalents** (مجموعه‌داده, فضای کاری, آموزش,
  اعتبارسنجی, پیش‌بینی, برون‌بری, تنظیمات, توصیف‌گرها, کارها …) — every equivalent
  extracted from the shipped `fa.ts` (the twin test re-verifies containment against the
  live dictionary: a glossary row whose Persian form never shipped is an invented term
  and the test refuses it).

## 2. The raw-literal audit (the whole rendered surface, machine-scanned)

A full JSX-text scan over the 24 feature/component surfaces (excluding tests): **141
raw English literals across 20 files**. The classification per the phase's own rules:

| Class | Definition | Count | Disposition |
| --- | --- | --- | --- |
| **A — Latin by rule** | scientific identifiers, method names, metric axis labels (SMILES, Morgan (RDKit), Mean Shift, macro avg, train/val loss, ks p, ROC-AUC…) | ~85 | Correct per the allowlist — chart axis labels and method names stay Latin so numbers stay cross-checkable; the terminology table documents the rule per term |
| **B — developer diagnostics** | API routes (POST /api/v1/…, GET /api/v1/jobs), request-failure prefixes, machine fragments | ~25 | Phase G's lane (developer diagnostics → copyable report / honest raw surfacing), NOT translation surfaces — recorded in the Phase G audit |
| **C — user-facing prose untranslated** | the getting-started cards, quick-action buttons, section titles | ~31 | **The REAL Phase F violations — see §3** |

## 3. What this round fixed (the highest-visibility Class C violations)

**The Bacteriology OverviewStage's three guidance cards** — the first thing a Persian
user sees on the AMR workspace, previously raw English (the r589 comment itself had
recorded the lane as untranslated: "the three guidance cards keep their page-local
chrome — a neighboring lane"). Closed this round: the new `bactGettingStarted`
dictionary branch (9 keys, EN+FA) carries the three cards' titles, descriptions and
action labels; the OverviewStage renders through `t.bactGettingStarted`; the Persian
is a real translation with the machine tokens kept Latin (WHO BPPL, AWaRe, SYNTHETIC,
AST, EUCAST, CLSI, NO_BREAKPOINT — the mixed-script rule the glossary now documents).
The Python twin guard pins the branch bilingual + the six raw literals gone.

**Why the remaining Class C items (PKPD's concentration-series quick actions, the
Generative corpus cards, the DL training summary labels, the Introduction prose
blocks, the RunLineage headers, the Visualization source/paste-lane captions) were
NOT bulk-fixed this round:** each is its own lane — the same per-surface dictionary
work the part27 flights did one workflow page at a time (the worklog's flight
history is the precedent: one page's chrome per flight, each with its own i18n
branch + twin guards). Folding ~31 more strings across 6 more pages into the same
round as four phases would batch unreviewable translation changes — the exact
"small reviewable commits" rule §0.4 forbids. **They are recorded here as the
standing Phase F queue**, prioritized: (1) PKPD concentration-series cards, (2) the
Generative corpus cards, (3) the DL training-summary labels, (4) RunLineage's
headers, (5) the Visualization source captions, (6) the Introduction prose blocks.

## 4. The RTL / bidi state (verified, with the honest gaps)

Verified standing (the part27 flights' work, re-confirmed by the twin guards this
round): `lang=fa` + `dir=rtl` written in exactly one place (the store's
`applyToDocument`); logical CSS properties (`text-end`, `ms-*`/`me-*`) in the shell
chrome so RTL mirrors instead of clipping; the stage/workflow vocabulary resolves
the live locale with the registry fallback (never a blank); scientific tokens stay
Latin inline (the bidi algorithm handles the embedding; the shipped prose is
written to avoid ambiguous number/unit sequences).

**Gaps recorded honestly:** explicit bidi-isolation spans (`dir="auto"` /
`unicode-bidi: isolate`) are NOT yet applied to the machine-string surfaces (SMILES
render cells, file names, job ids) — today they render acceptably through the
default bidi algorithm, but long SMILES strings inside RTL prose can flip
parentheses. The application is a mechanical follow-up lane riding the same
component sweep as the Phase F queue; charts/plot mirroring is NOT done (per the
phase: plots are never mirrored — the scientific meaning stands; only the chrome
around them mirrors). The **Persian-speaking reviewer acceptance** is not available
in this environment — the same standing owner-lane boundary as the Windows GUI
acceptance; this audit states it rather than predicting it.
