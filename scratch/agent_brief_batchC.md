# BATCH C BRIEF — r544-r561, the six pages' bodies (the thirty-rounds firing r532-561 continuing)

You are ONE of six PARALLEL authoring agents in a wave (each on a DIFFERENT
page — you own your page's stage region exclusively). The firing is closing
part27 Phase 6's page-body long tail across the six remaining workflow pages:
Docking, Molecular Dynamics, Generative, PK/PD, Bacteriology & AMR,
Visualization — three lanes per page, one wave per lane index.

## Context

PharmaML Studio frontend at `/home/z/my-project/pharma-ml-toolkit/frontend`
(React + Vite + TS + vitest + @testing-library). Phase 6: each workflow
stage's chrome (titles, descriptions, labels, buttons, busy labels, table
headers, empty states, notes, {0}-slot templates) rides a live dictionary
branch; machine VALUES (numbers, engine names, column names from the
backend, API routes, backend error strings, MEASURED reports, request
vocabulary) stay machine. English default; Persian a real translation (ZWNJ
+ ezafe idioms; machine tokens Latin inside the Persian prose).

Dictionaries: `frontend/src/services/i18n/en.ts` + `fa.ts` — you do NOT edit
them directly (six parallel agents share them): you stage your branch for
the main session's merge. The runtime hook `useTranslation()` and
`fmtN("{0} … {1}", a, b)` live in `frontend/src/services/i18n/index.ts`.

## Study the precedents first (read these)

1. Your page's own existing twin discipline: list your page's `__tests__/`
   dir; read the most recent `*.i18n.test.tsx` twin IF one exists for your
   page (otherwise the freshest cross-page exemplar:
   `frontend/src/features/datasets/__tests__/DatasetsSplitLeakageAudit.i18n.test.tsx`
   — the r541 twin — plus its stage-nav helper pattern). For pages with a
   `*StageNav.tsx` helper (e.g. `dockStageNav.tsx`), ride it.
2. `frontend/src/services/i18n/en.ts` branch `datasetsSplitLeakageAudit`
   (grep the name; read the JSDoc + keys) and its fa.ts counterpart: the
   branch shape + flight-comment voice.
3. `tests/test_frontend_i18n.py` — the guard trio
   `test_the_datasets_split_leakage_audit_*` (search; read all three) and
   `test_the_datasets_visualize_*`: the exact guard shape. The helpers
   `_read`, `_ts_branch`, `SRC`, `I18N`, `FRONTEND` exist — reuse, never
   redefine; define YOUR page's path constant fresh in your staged guards
   (e.g. `DOCKING_PAGE = SRC / "features" / "docking" / "DockingPage.tsx"`),
   and a region-slice helper for region-scoped refusals when a phrase could
   legitimately live in another stage's region of your page.

## Your four deliverables

1. **The ride** — edit ONLY your stage's region in your page file: bind
   `const <yourVar> = t.<branch>;` at the region/component top and swap
   every chrome literal for a lookup; dynamic slots via `fmtN`. Machine
   values UNCHANGED; behavior/structure unchanged; do not disturb other
   regions of the page.
2. **The twin** — write
   `frontend/src/features/<yourpage>/__tests__/<Name>.i18n.test.tsx`
   (~350-550 lines): render the page at YOUR stage (the stage-nav helper
   if present, else drive the stage nav); services mocked at the network
   boundary only; assert the en chrome from the dictionary (frozen
   anchors), the runtime Persian switch, the machine VALUES verbatim, and
   your stage's own interactions (a click drive, busy label, empty state,
   request-payload pins as the stage supports). JSDoc header names YOUR
   round + lane + branch.
3. **Staged en branch** — `/home/z/my-project/scratch/batchc_r5XX/en_branch.txt`:
   JSDoc flight comment + `  <branch>: { … },` — English values
   byte-identical to the pre-flight literals (JSX entities normalized to
   the rendered characters).
4. **Staged fa branch + guards** — same dir: `fa_branch.txt` (same key
   inventory, real Persian) and `guards.py` — the three guard functions
   (consumes / branch_is_bilingual / ride_is_pinned) in PURE appendable
   form: no imports, no sys.path bootstrap, no `from __future__` — just
   your page-constant definition (and a region-slice helper if needed) +
   the three functions, using the main file's existing helpers. Grep
   tests/test_frontend_i18n.py first — none of your three function names
   may exist.

## Sanity before finishing

- `python3 -c "import ast; ast.parse(open('/home/z/my-project/scratch/batchc_r5XX/guards.py').read())"` green.
- en/fa inventories key-for-key identical; every lookup key you ride exists
  in the branch.
- Every re-frozen-literal refusal grep-confirmed GONE from your page's
  region (region-scoped when a neighbor stage could carry the phrase).

## HARD RULES

- Edit ONLY: your page's stage region, your twin file, your three staging
  files. NEVER touch en.ts / fa.ts / tests/test_frontend_i18n.py / other
  pages / git / .credentials/ / upload/ (never read or print secrets).
- Do NOT run vitest/tsc/bun (your branch is not merged yet — the main
  session verifies after the wave merges).
- No emojis; no placeholders/TODO; real Persian; machine tokens Latin.
- STOP-AND-REPORT (no edits) if your stage region is already ridden (an
  existing `t.<branch>` binding or lookup in it) — a concurrent session
  may have landed your lane.

## REPORT

Branch name + key count; frozen-literal count; the region line-range you
edited; the four file paths authored; judgment calls (keys kept machine,
interactions the twin drives, region-slice scoping); risks for the
post-merge tsc/vitest.
