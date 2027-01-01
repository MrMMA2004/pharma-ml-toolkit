# WAVE 1 BRIEF — r562-r576, the aria-label long tail (the thirty-rounds firing r562-r591 opening)

You are ONE of THREE PARALLEL authoring agents in this wave (each on a
DIFFERENT page file — you own your page exclusively). The firing closes
part27 Phase 6's honest-ledger long tail: the page-local ARIA-LABEL
chrome (plus the small placeholder/title residuals) that stayed
hard-coded English after the page bodies closed bilingual in r532-r561.

## Context

PharmaML Studio frontend at `/home/z/my-project/pharma-ml-toolkit/frontend`
(React + Vite + TS + vitest + @testing-library). Phase 6: every visible
chrome string rides the live dictionary; machine VALUES (numbers, engine
names, column names from the backend, API routes, backend error strings,
enum vocabulary, file formats, units) stay machine. English default;
Persian a real translation (ZWNJ + ezafe idioms where natural; machine
tokens Latin inside the Persian prose; no emojis anywhere).

Dictionaries: `frontend/src/services/i18n/en.ts` + `fa.ts` — you do NOT
edit them directly (three parallel agents share them): you stage your
KEY-APPENDS for the main session's splice. The runtime hook
`useTranslation()` and `fmtN("{0} … {1}", a, b)` live in
`frontend/src/services/i18n/index.ts`. The page you own ALREADY binds
its stage regions to existing branches (e.g. `const adStrings =
t.mlApplicabilityDomain;`) — your rounds EXTEND those branches with the
aria keys and swap the page's hard-coded aria-label/placeholder/title
literals for lookups.

## The aria-key conventions (follow the existing branch voice)

- New keys are `camelCase` ending in `Aria` (or `AriaTemplate` when the
  value carries `{0}` slots), `Placeholder` for placeholders, `Title`
  for titles. English values BYTE-IDENTICAL to the page's pre-flight
  literals (JSX entities normalized to the rendered characters).
- Persian values: real translations; a machine token inside the Persian
  prose (x_train, kNN, SMILES, DTA, MCTS, GA, transformer, d_model,
  argmax, conformal, RSM, SELFIES, marker-native, workflow spec ids)
  stays Latin.
- An aria label that NAMES a machine value verbatim (e.g.
  `aria-label="the kNN metric"`) translates the PROSE part ("the …
  metric") and keeps the machine token Latin: `متریک kNN`.
- Placeholder examples that are PURE VALUES (e.g. `placeholder="C2"`,
  `placeholder="ethanol"`, `placeholder="A"`, `placeholder="argmax"`,
  `placeholder="marker-native"`) are MACHINE — leave them in the page
  untouched, never stage a key for them, and say so in your report.
  A placeholder that is prose (an instruction, a description) rides
  the dictionary.
- `title=` props on the page's root `<WorkflowShell …>` (title/purpose)
  are shell fallbacks already overridden by the `pageChrome` branch —
  machine by design, leave untouched.

## Study the precedents first (read these)

1. Your page's stage twin(s) under `frontend/src/features/<page>/__tests__/`
   — read the most recent `*.i18n.test.tsx` for your stage regions (the
   full service-mock graph + the stage-nav drive pattern via
   `mlStageNav.tsx` / the page's own helper).
2. The branch you are extending in `frontend/src/services/i18n/en.ts`
   (grep the branch name; read its keys + JSDoc) and its fa.ts
   counterpart — the key-naming voice and the Persian register.
3. `pharma-ml-toolkit/tests/test_frontend_i18n.py` — one guard trio,
   e.g. `test_the_ml_ad_method_catalog_*` (the exact guard shape; the
   helpers `_read`, `_ts_branch`, `SRC`, `I18N`, `FRONTEND` exist —
   reuse, never redefine; your guard functions' names must not already
   exist — grep first).
4. `scratch/reports/agent_brief_batchC.md` — the prior firing's brief (the
   staging + reporting conventions you follow here).

## Your four deliverables per lane

1. **The ride** — edit ONLY your lane's stage region in YOUR page file:
   swap every hard-coded aria-label/placeholder/title literal in the
   lane's region for a lookup on the region's already-bound strings
   variable (`{adStrings.knnTrainMatrixAria}` etc.); dynamic slots via
   `fmtN`. Machine values UNCHANGED; behavior/structure unchanged; do
   not disturb other regions of the page. If the region's strings
   variable is bound inside a nested component, bind it there (the
   component's own `const { t } = useTranslation();` if present, else
   add the hook call).
2. **The twin** — `frontend/src/features/<page>/__tests__/<Stage>Aria.i18n.test.tsx`
   (~150-350 lines per lane — these are SMALL lanes): render the page at
   YOUR stage (the stage-nav helper), services mocked at the network
   boundary only (copy the mock graph from the existing stage twin),
   assert: the aria labels come from the dictionary (query by role +
   the accessible name in en), the runtime Persian switch
   (`getSettingsStore().update({ language: "fa" })` then assert the
   Persian aria names), and the machine VALUES verbatim where the lane
   shows them. JSDoc header names YOUR round + lane + branch + the
   aria-key list.
3. **Staged en keys** — `scratch/wave1_rNNN/en_keys.txt`: appendable
   per-branch blocks:
   `# branch: <name>` then the raw key lines (`    key: "value",`) —
   the main session splices them inside that branch in en.ts.
4. **Staged fa keys + guards** — same dir: `fa_keys.txt` (same key
   inventory, real Persian) and `guards.py` — the three guard functions
   (consumes / branch_is_bilingual / ride_is_pinned) in PURE appendable
   form: no imports, no sys.path bootstrap, no `from __future__` —
   just your page-constant definition (if not already defined — grep
   first) + the three functions using the main file's existing helpers.
   Grep `tests/test_frontend_i18n.py` first — none of your three
   function names may exist.

## Sanity before finishing

- `python3 -c "import ast; ast.parse(open('.../guards.py').read())"` green.
- en/fa inventories key-for-key identical; every lookup key you ride
  exists in the staged keys.
- Every re-frozen-literal refusal grep-confirmed GONE from your page's
  region (region-scoped when a neighbor stage could carry the phrase —
  define a region-slice helper when needed).

## HARD RULES

- Edit ONLY: your page file (your lanes' regions), your twin files,
  your staging dir files. NEVER touch en.ts / fa.ts /
  tests/test_frontend_i18n.py / other pages / git / .credentials/ /
  upload/ (never read or print secrets).
- Do NOT run vitest/tsc/bun (your keys are not spliced yet — the main
  session verifies after the wave merges).
- No emojis; no placeholders/TODO; real Persian; machine tokens Latin.

## REPORT (per lane)

Round + branch + new key count; the literals you bound (count); the
machine-judgment calls (placeholders/titles kept machine and why); the
region line-ranges you edited; the four file paths authored; risks for
the post-splice tsc/vitest.
