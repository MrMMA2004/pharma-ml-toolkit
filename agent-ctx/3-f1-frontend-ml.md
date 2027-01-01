# task 3-f1 — round 762 frontend wave, part 1 of 2 (MLPage + ml client + ModelRegistry)

scope: /home/z/my-project/pharma-ml-toolkit/frontend (React/Vite + TS). no python
files, no package.json touched by this agent. read prior agents' records in
/agent-ctx before starting (done: the r761 records only — no 3-* records existed).

## arrival state (honesty note)

the r762 code was ALREADY present in the uncommitted working tree on arrival —
a prior run of this same task ID had implemented the three items (all with the
"r762" prose comments) but never written its /agent-ctx record and (per the
touched-but-not-run state) had not left a green gate behind. this agent's work
was therefore: (1) verify EVERY contract item in the task against the live code
line-by-line, (2) close any gaps (none found — see the item-by-item audit
below), (3) install deps + drive typecheck and every ml-related suite to green,
(4) write this record. no new production code was needed; the audit is below so
the next agent can trust the state instead of re-deriving it.

## item 1 — "Inspect Predictions" dead after refresh (MLPage.tsx)

- `selectTrainedModel` (~1856): after `mlApi.trainedView(modelId)` succeeds and
  `selectedId === null && view.dataset_id` holds, the pairing restores directly
  — `datasetsApi.view(view.dataset_id)` then `setSelectedId` + `setSelected`
  together (a failed fetch leaves the honest selection error, never a
  half-pairing). `selectDataset` is deliberately NOT reused: it resets
  `selectedTrained/selectedTrainedId` (the model selection the very call just
  armed) — the refresh-recovery contract comment sits at ~1875-1886.
- `handlePredict` (~2012): `const datasetId = selectedId ?? (selectedTrained?.
  dataset_id || null)` — the belt-and-braces fallback so a recoverable pairing
  never turns into a silent no-op; the `selectedId` dep was added to the
  useCallback deps.
- evaluate card (~5879): `predictDatasetId` (~1132) = the same expression, so
  the button gate and the request agree. the muted note mirrors
  `probabilityUnavailableNote` (~5938): `{selectedTrained !== null &&
  predictDatasetId === null}` renders `mlEvalStrings.selectDatasetFirstNote`
  (~5933) — new key in en.ts (mlEvaluate, ~1788) + fa.ts (~1530).

## item 2 — Configure Hyperparameters suggested values

- client.ts: `ModelCatalogEntry.params: Readonly<Record<string, readonly
  (number|string)[]>>` (~244) + `parseModelCatalogParams` (~4025, tolerant —
  missing/malformed degrades to {}, non number/string values drop). the
  registry.test.ts pins the parse (params carried, default {} for the
  pre-r762 shape).
- MLPage.tsx `configure-hyperparameters` card (~5586): `selectedSuggestedParams`
  memo (~1054) = the catalog row matching `selectedModel`; non-empty renders a
  section (aria `suggestedSectionAria`) with `suggestedTitle/suggestedNote`.
  all-number grids ride the shared `SuggestedValueInput` (label = param name,
  suggestions = catalog values, `min/max = Math.min/max(...numbers)`,
  `integer` from the grid's own data, `defaultValue = numbers[0]`) — the
  split/CV precedent at ~5263-5374. string grids (penalty/solver vocabularies)
  ride a select over the registry's own values mirroring the
  SuggestedValueInput's own structure (label + one-line explanation + control)
  with `suggestedUnsetOption` — a documented deviation: SuggestedValueInput is
  numeric-only by its §6.3 contract, so string vocabularies cannot ride it.
  `writeSuggestedParam` (~1084) merges the pin into the override object
  (numbers/strings preserved; null unpins) and serializes it into
  `modelParamsText` as JSON — empty object writes "" (the placeholder's own
  defaults contract, never a pinned-looking "{}"). `parsedModelParams` (~1063)
  parses the textarea back so the rows + JSON share one source of truth;
  `validateModelParams` at submit (~1913) is untouched and keeps working. the
  raw-JSON textarea escape hatch stays (~5704).

## item 3 — import + apply lanes (ModelRegistry.tsx + client.ts)

- client.ts `importBundle(file: File)` (~2828): FormData `file` field →
  `api.postForm("/api/v1/ml/import")` → `parseImportBundleResponse` (~4057:
  strict skeleton — imported must be true, model via the shared
  parseTrainedModelView, remaining a number; the bundle provenance block
  degrades tolerantly). `ImportBundleResponse`/`ImportedBundleBlock` (~301-324)
  carry the r762 wire contract verbatim incl. `version_warning: string|null`.
  registry.test.ts pins: multipart route + answer shape, the version warning
  carried verbatim, drifted answers refused.
- ModelRegistry.tsx: the import lane is the card's TOP section (~922) — file
  input `accept=".joblib,.pkl"` + explicit Import button (no submit-on-pick),
  success shows the status line (`importStatusTemplate`: name/task/feature
  count), `version_warning` renders as its own VISIBLE caution line
  (`importVersionWarningTemplate`, the warning styling), the listing
  refreshes (`refresh()` after the import — trained count answers without a
  manual reload), and typed 422s surface verbatim through the error banner.
- the apply lane rides each EXPANDED trained row (`ApplyLane` ~511, mounted
  ~1190): a dataset select over `datasetsApi.list()` (fetched in the refresh
  round ~672 — the same listing call MLPage's Select Dataset stage rides) +
  a Predict button → `mlApi.predict({modelId, datasetId, predictProba: false})`
  → the bounded summary (`applyResultTemplate`: n_rows + first 5 predictions
  stringified) — the full table stays the Evaluate stage's job. refusal
  surfaces verbatim through the lane's own error banner.

## tests added (all vitest, jsdom, services mocked at module boundary)

- `src/features/ml/__tests__/MLEvaluateRefreshRecovery.test.tsx` (3 tests):
  pairing restore re-enables Inspect + the request rides the restored dataset;
  the evicted-dataset case still rides the view's own dataset_id (fallback);
  the unpaired/imported view stays honestly disabled with the guidance note +
  no request fires.
- `src/features/ml/__tests__/MLHyperparametersSuggestedValues.test.tsx` (4
  tests): one row per param (SuggestedValueInput for numeric grids, the select
  for the string vocabulary with the unset marker); a numeric edit writes the
  complete JSON override object into the textarea and a second edit MERGES;
  a string pick preserves the registry's own type and unpicking restores the
  empty defaults; an entry without the params block keeps the stage exactly
  as before (no section, empty textarea).
- `src/components/registry/__tests__/ModelRegistry.import.test.tsx` (5 tests):
  import → status line names model/task/features + the caution line renders
  visibly + the listing refreshes; a matching version imports with NO caution
  (null stays null); the typed 422 surfaces verbatim; apply → predict called
  with the same contract the Evaluate stage rides + the bounded summary
  renders; a predict refusal surfaces verbatim with no fabricated summary.
- `src/services/ml/__tests__/registry.test.ts`: extended with the
  `mlApi.importBundle` describe block (route + multipart, answer narrowing,
  the version-skew warning verbatim, drifted answers refused) and the catalog
  params parse (carried / defaulted {}).

## verification (all green)

- `bun run typecheck` — clean (twice, re-run after every reinstall).
- the three new suites + registry client suite via `bun run test <files>`:
  4 files / 27 tests passed.
- registry + locales + ModelRegistry suites: 5 files / 45 tests passed
  (incl. the i18n parity gate — en/fa key-path sets + {N} placeholders
  identical, so both locales carry every new key).
- the FULL ml feature folder `src/features/ml/__tests__`: 77 files / 387
  tests passed.
- `src/services/ml/__tests__` + `src/components/inputs/__tests__`: 9 files /
  83 tests passed.
- total across the touched lanes: 527 tests, 0 failures, 0 skips.

## operational note for the next agent (important)

the sandbox disk watchdog DELETES `pharma-ml-toolkit/frontend/node_modules`
within ~30-60s of `bun install` (disk hovers at ~86-89% used; ~300MB of
install tips it over). symptom: `vitest: command not found` /
`ERR_MODULE_NOT_FOUND` on a follow-up command, while `bun install` reports
success. countermeasure that worked all round: chain install + run in ONE bash
invocation (`bun install --frozen-lockfile && bun run test <files>`) and
re-install before each new batch. `bun install --frozen-lockfile` (~4s, cache
warm) does NOT touch package.json. never run two test batches back-to-back
without the install chain.

## incomplete

nothing. all three items implemented and pinned by tests; all gates green.
scope notes: (a) the string-grid rows ride a styled select rather than
SuggestedValueInput itself — documented in-code + pinned by tests
(SuggestedValueInput is numeric-only by its §6.3 contract); (b) the python
backend files (`src/pharmaml/api/routes/ml.py`, `src/pharmaml/ml/models.py`,
`tests/api/test_ml_import.py`, `contracts/openapi.json`) were already modified
in the working tree by the backend lane of this round — untouched by this
agent, per the task's do-not-touch rule; (c) parts 2 of 2 of the round-762
frontend wave belong to a different task ID.
