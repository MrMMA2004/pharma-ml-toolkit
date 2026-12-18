# DOCKING COMPLETION BRIEF — r545/r546: the twins' verification + the guards for the concurrently-landed Docking lanes

You are ONE of TWO parallel completion agents. A concurrent authoring session
has landed four complete Docking lanes (dictionary branch + page ride + a
vitest twin each): dockingLigands, dockingReceptor (the twin is named
DockingReceptorGrid.i18n.test.tsx), dockingEngineDock, dockingResultsExport.
The twins carry KNOWN tsc defects (unverified authoring); the Python guards
are entirely missing. Your job: repair + verify the twins green, and author
the three Python guards per lane.

## Your lane assignments

- Agent A (r545): `dockingLigands` + `dockingReceptor`
- Agent B (r546): `dockingEngineDock` + `dockingResultsExport`

## Steps per lane

1. READ the landed substrate: the branch in
   `frontend/src/services/i18n/en.ts` + `fa.ts` (grep `^  <branch>: {`),
   the ride lookups in `frontend/src/features/docking/DockingPage.tsx`
   (grep the lane var: `ligandStrings` / `receptorStrings` /
   `engineDockStrings` / `resultsExportStrings` — the bindings sit near
   the component top ~line 1102-1106), and the whole twin file.
2. REPAIR the twin's tsc defects (known: `DockingEngineDock.i18n.test.tsx`
   line ~246 TS2532 Object possibly undefined; `DockingReceptorGrid.i18n.
   test.tsx` line ~3 TS6133 unused gotoStage import + line ~496 TS7053
   implicit-any indexing of the dictionary branch type — fix by casting or
   keyof-guarded lookup). Keep every assertion's INTENT; repair only the
   typing/access bugs and any wrong query forms (the established repair
   classes today: `toHaveValue(null)` for empty number inputs, regex
   label queries when the hint rides inside the <label>, the
   `(?!:)` lookahead to exclude the suggested-values chevron button whose
   aria-label reads "<label>: show suggested values", `await`ed
   render-stage helpers, and <pre> multi-line config asserts through
   `.split("\\n").join(" ")`).
3. RUN the twin green:
   `cd /home/z/my-project/pharma-ml-toolkit/frontend && ./node_modules/.bin/vitest run <twin path>`
   (both of your two twins) AND `./node_modules/.bin/tsc --noEmit` rc=0 for
   the WHOLE tree. Repair until both stand.
4. AUTHOR the three guards per lane, staged at
   `/home/z/my-project/scratch/dockcomp_r5XX/guards.py` (create the dir;
   ONE staging file per agent carrying both lanes' six functions in order):
   - reuse the main file's helpers (`_read`, `_ts_branch`, `SRC`, `I18N`,
     `FRONTEND`, `DOCKING_PAGE` — DOCKING_PAGE already exists; never
     redefine it);
   - guard names: `test_the_docking_ligands_{lane_consumes_the_dictionary,
     branch_is_bilingual, ride_is_pinned}` etc. per your slug
     (docking_ligands / docking_receptor / docking_engine_dock /
     docking_results_export) — grep tests/test_frontend_i18n.py first,
     none may exist;
   - the trio shape: copy the just-landed
     `test_the_docking_binding_site_grid_*` trio (search it in
     tests/test_frontend_i18n.py — the r544 guards): consumes (binding +
     lane var + render-site pins + re-frozen-literal refusals scoped to the
     lane's stage region when a neighbor stage could carry the phrase),
     bilingual (key parity + exact LIVE en anchors + Latin-token-in-fa
     pins + every fa value Arabic-script), ride_is_pinned (the twin
     existence proof + ~12-18 pins that are PRESENT in the twin).
5. SANITY: `python3 -c "import ast; ast.parse(open('<staging>').read())"`.

## HARD RULES

- You may edit ONLY the two twin files assigned to you. NEVER touch
  DockingPage.tsx, en.ts, fa.ts, tests/test_frontend_i18n.py, other twins,
  git, .credentials/, upload/.
- No emojis; no placeholders; pins from the LIVE dictionaries only.
- If a twin turns out GREEN already, just author the guards.
- If a lane's RIDE itself is defective (a genuinely wrong/broken
  localization), keep the assertion out, REPORT it precisely.

## REPORT

Per lane: branch + key count; twin's tsc repairs (the exact defects fixed);
the twin's green count; the guards' staged path; judgment calls; defects.
