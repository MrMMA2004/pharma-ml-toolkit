# DATASETS COMPLETION BRIEF — the twins + guards for the concurrently-landed Datasets lanes (r538-r543)

You are ONE of SIX parallel completion agents. A concurrent authoring session
has ALREADY landed your lane's dictionary branch + page ride (verified
compiling). Your job is ONLY the missing verification layer: the vitest twin
and the three Python guards. Do NOT edit the page, the dictionaries, or any
existing test — the landed ride is the substrate you verify, not modify.

## The lane map (each agent owns exactly one)

| agent | round | branch | stage id | twin file |
|---|---|---|---|---|
| A | r538 | datasetsClean | clean | DatasetsClean.i18n.test.tsx |
| B | r539 | datasetsFeatureSelection | clean (the loader-policy fold) | DatasetsFeatureSelection.i18n.test.tsx |
| C | r540 | datasetsDescriptorGeneration | descriptor-generation | DatasetsDescriptorGeneration.i18n.test.tsx |
| D | r541 | datasetsSplitLeakageAudit | split-leakage-audit | DatasetsSplitLeakageAudit.i18n.test.tsx |
| E | r542 | datasetsVisualize | visualize | DatasetsVisualize.i18n.test.tsx |
| F | r543 | datasetsExport | export | DatasetsExport.i18n.test.tsx |

(Your task prompt names your row.)

## Steps

1. READ the landed substrate:
   - your branch in `frontend/src/services/i18n/en.ts` and `fa.ts`
     (grep `^  <branch>: {` for the line; read through the closing `  },`)
   - the ride: the region in
     `frontend/src/features/datasets/DatasetsPage.tsx` where
     `t.<branch>` lookups live (grep `t.<branch>` / the branch's var —
     the binding sits near the page top ~line 561+; the lookups live in
     the stage region; for r540 also read
     `frontend/src/features/datasets/DescriptorCatalogPanel.tsx`).
   - the freshest twin exemplar:
     `frontend/src/features/datasets/__tests__/DatasetsValidate.i18n.test.tsx`
     (the r537 twin — the exact structure: dsStageNav's
     `renderAtStage`/`gotoStage`, the mock discipline, the fa
     `stageVocabulary` drive, the frozen-anchor + machine-value asserts).
   - the guard exemplar: tests/test_frontend_i18n.py's
     `test_the_datasets_validate_*` trio (search the names; read all
     three). Constants `_read`, `_ts_branch`, `SRC`, `I18N`,
     `FRONTEND`, `DATASETS_PAGE` exist — reuse, never redefine.

2. AUTHOR the twin (your exclusive file):
   `frontend/src/features/datasets/__tests__/<YourTwin>.i18n.test.tsx`
   (~300-450 lines, the DatasetsValidate structure). JSDoc header names
   YOUR round (r5XX, the thirty-rounds firing continuing) + the lane +
   branch and states the honest provenance: the branch + ride were
   landed by the concurrent authoring session; this twin is the lane's
   verification. Drive: the stage render via dsStageNav, a service-mocked
   interaction the stage supports (a click, busy label, empty state, a
   request-payload pin), the runtime Persian switch (fa values with
   machine tokens Latin), machine VALUES verbatim, data guards (key
   parity between en/fa, frozen anchors from the LIVE en branch, every
   fa value Arabic-script). Mock ONLY at the network/service boundary.

3. RUN your twin green:
   `cd /home/z/my-project/pharma-ml-toolkit/frontend && ./node_modules/.bin/vitest run src/features/datasets/__tests__/<YourTwin>.i18n.test.tsx`
   Repair YOUR TWIN (assertions only — never the page/dictionaries) until
   green. If an assertion cannot be made true because the LANDED RIDE
   itself is defective (a genuinely missing localization or a broken
   behavior), keep the failing assertion OUT of the twin, and REPORT the
   defect precisely instead (the main session decides the repair).

4. AUTHOR the three guards to staging:
   `/home/z/my-project/scratch/completion_r5XX/guards.py` (create the dir):
   `test_the_<slug>_lane_consumes_the_dictionary` — src =
   _read(DATASETS_PAGE) (+ for r540 also a
   DESCRIPTOR_CATALOG_PANEL = SRC / "features" / "datasets" /
   "DescriptorCatalogPanel.tsx" constant and its own _read): assert the
   branch binding `t.<branch>` in src, the lane var, the lookup
   render-site pins (one per key of the branch), the machine-value pins,
   and the re-frozen-literal refusals ONLY for literals you can confirm
   moved (grep the page: a refusal must fail if the literal returns —
   scope refusals to the stage region slice when the same phrase could
   legitimately live in another stage's region).
   `test_the_<slug>_branch_is_bilingual` — _ts_branch both
   dictionaries; sorted key inventory equal + the count; two-three exact
   English frozen-anchor asserts (the LIVE en values, exact string
   equality); the machine-token-Latin pins inside the LIVE fa; every fa
   value carries Arabic-script characters.
   `test_the_<slug>_ride_is_pinned` — the twin read (existence proof) +
   a pin list of ~10-15 strings actually present in your twin (en./fa.
   lookups, one Persian anchor, machine names).
   Grep tests/test_frontend_i18n.py FIRST — none of your three function
   names may already exist.

5. SANITY: `python3 -c "import ast; ast.parse(open('/home/z/my-project/scratch/completion_r5XX/guards.py').read())"` green.

## HARD RULES

- Write ONLY: your twin file + your staging guards.py. NOTHING else.
- NEVER edit DatasetsPage.tsx, DescriptorCatalogPanel.tsx, en.ts, fa.ts,
  tests/test_frontend_i18n.py, or any pre-existing test. If you believe
  a pre-existing test is now stale because of the landed ride, REPORT it
  (the main session trues it) — do not edit it yourself.
- No emojis. No placeholders. Real Persian pins only from the LIVE fa.
- Never touch .credentials/ or upload/ (never read/print secrets); no git.

## REPORT

Branch + key count; the twin's test count + the run result (green?);
the guards' staged path + function names; judgment calls; any LANDED-RIDE
DEFECTS found (precise, with line numbers) or stale pre-existing tests.
