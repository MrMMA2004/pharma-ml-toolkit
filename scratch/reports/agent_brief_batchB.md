# BATCH B BRIEF — r537-r543, the Datasets page's seven stage lanes (the thirty-rounds firing r532-561 continuing)

You are ONE sequential authoring agent in the r537-r543 series (the seven
Datasets stage lanes). You own the tree EXCLUSIVELY during your turn — every
file is yours to edit directly (no staging): you insert your dictionary
branch, wire your stage region, append your guards, and VERIFY GREEN before
finishing. The next agent starts only after you.

## Context

PharmaML Studio frontend at `/home/z/my-project/pharma-ml-toolkit/frontend`
(React + Vite + TS + vitest + @testing-library). part27 Phase 6: each
workflow stage's chrome (titles, descriptions, labels, buttons, busy
labels, table headers, empty states, notes, {0}-slot templates) rides a
live dictionary branch; machine VALUES (numbers, column names from the
backend, algorithm names, API routes, backend error strings, MEASURED
reports, request vocabulary) stay machine. English default; Persian a real
translation (ZWNJ + ezafe idioms, machine tokens Latin inside the prose).

Dictionaries: `frontend/src/services/i18n/en.ts` (insert your branch as the
LAST branch, immediately before the file's unique `} as const;` line — keep
a blank line before your JSDoc) and `frontend/src/services/i18n/fa.ts`
(insert immediately before the file's final unique `};` line — verify with
grep `^};$` that exactly one exists). `fa: Dictionary` — the key inventory
MUST mirror en exactly or tsc fails. Runtime hook `useTranslation()` and
`fmtN("{0} … {1}", a, b)` in `frontend/src/services/i18n/index.ts`.

The page: `frontend/src/features/datasets/DatasetsPage.tsx` (3,767 lines,
one file for all stages). The shell chrome (title/purpose/stage nav) is
ALREADY localized by the WorkflowShell through pageChromeFor/
stageVocabularyFor — you only ride the stage BODY chrome (the JSX region of
YOUR stage) plus any stage-local helper components it owns. The page already
carries the `datasetsImport` + `datasetsInspect` branches — read how they
bind (`const strings = t.datasetsImport;` at line ~345/~554) as your ride
precedent. Your stage's JSX region is given in your task prompt. Edit ONLY
inside your stage's region (plus the dictionaries + the guard file + your
twin). Do not reformat or disturb other regions.

## Study precedents first

- DatasetsPage.tsx's Import/Inspect consumption (lines ~277-460, ~553-700):
  the binding + lookup ride style for THIS page.
- `en.ts` branch `datasetsImport` (~line 908) + `fa.ts` counterpart: the
  branch granularity + the JSDoc flight-comment voice for this page.
- `tests/test_frontend_i18n.py` — the `datasetsImport` guard trio (search
  `test_the_datasets_import_`): the exact guard shape for this page. The
  constants `_read`, `_ts_branch`, `SRC`, `I18N`, `FRONTEND`,
  `DATASETS_PAGE` already exist — reuse them, never redefine. Your guard
  function names MUST NOT already exist (grep first).
- A recent stage-body twin for structure:
  `frontend/src/features/datasets/__tests__/` — list it and read the most
  recent `*.i18n.test.tsx` there (the r489/r490 twins) for the stage-nav
  helper (`gotoStage`/`renderAtStage` from `./dsStageNav` if present) and
  the mock discipline.

## Your deliverables (all direct edits, then verify)

1. **The ride** — in your stage's JSX region: bind
   `const <yourVar> = t.<branch>;` near the region's top (or at the stage
   component's top if the stage has its own function component) and swap
   every chrome literal for a lookup; dynamic slots via `fmtN`. Machine
   values UNCHANGED. Behavior/structure unchanged.
2. **The en branch** — insert before `} as const;` (en.ts): JSDoc flight
   comment (naming YOUR round r5XX + the lane) + `  <branch>: { … },` with
   English values byte-identical to the pre-flight literals (JSX entities
   normalized to the rendered character).
3. **The fa branch** — insert before the final `};` (fa.ts): JSDoc twin
   comment + the real Persian translation, key inventory identical.
4. **The guards** — append to `tests/test_frontend_i18n.py`:
   `test_the_<slug>_lane_consumes_the_dictionary` (src pins via
   DATASETS_PAGE: `t.<branch>` + your var + re-frozen-literal refusals +
   lookup render-site pins + machine-value pins),
   `test_the_<slug>_branch_is_bilingual` (key-inventory parity + English
   frozen anchors exact + Persian real-translation pins + every fa value
   carries Arabic-script characters), `test_the_<slug>_ride_is_pinned` (the
   twin read as existence proof + the pin list with en./fa. lookups and
   one Persian anchor). No name collisions.
5. **The twin** — write
   `frontend/src/features/datasets/__tests__/<Name>.i18n.test.tsx`
   (~300-450 lines): renders the DatasetsPage at YOUR stage (the stage-nav
   helper if one exists, else render + click-drive the stage nav), services
   mocked at the network boundary only; asserts the en chrome from the
   dictionary, the runtime Persian switch, the machine VALUES, and your
   stage's own interactions (a click drive, busy label, empty state as the
   stage supports).

## Verify green BEFORE finishing (this order)

1. `cd /home/z/my-project/pharma-ml-toolkit/frontend && ./node_modules/.bin/tsc --noEmit` — rc=0.
2. `./node_modules/.bin/vitest run src/features/datasets/__tests__/<YourTwin>.i18n.test.tsx` — all green.
3. `cd /home/z/my-project/pharma-ml-toolkit && /home/z/.venv/bin/python -m pytest tests/test_frontend_i18n.py -k "<your slug>" -q` — the three guards green.
4. Re-run the two NEIGHBOR guard sets to prove no cross-lane breakage:
   `-k "datasets_import or datasets_inspect"` — green.
If a verification fails, repair YOUR OWN lane (truing pins, twin asserts)
until green — never weaken a refusal pin to make one pass; if a refusal is
wrong (the literal legitimately still lives in another stage region), scope
the refusal to your region's lines instead of deleting it (e.g. assert the
literal is absent from the slice of src between your region's start/end
line anchors — the r498 lookup-truing class).

## HARD RULES

- Edit ONLY: your stage region in DatasetsPage.tsx, en.ts, fa.ts,
  tests/test_frontend_i18n.py (append at end), your twin file. Nothing else.
- NEVER touch .credentials/ or upload/ secrets; never read or print them.
  Do not touch git.
- No emojis. No placeholder/TODO text. Real Persian (ZWNJ correct); machine
  tokens Latin.
- If your stage region turns out already localized (an existing
  `t.<branch>` binding in it), STOP and report instead of editing.

## REPORT

Concisely: branch name + key count; frozen-literal count; the stage region
line range you edited; the four verification results (tsc/twin/guards/
neighbors); judgment calls (keys kept machine, interactions the twin
drives); any risk for the later full-battery run.
