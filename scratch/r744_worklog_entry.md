## r744 — the branch-absorption round: freebuff/part33-phase3-5 + dependabot/pypdf absorbed into main, both remote branches deleted, the part33 register rows closed by the merge, the Phase 6 Windows rebuild dispatched to CI

Directive (trace 1a2a2695d76d4cb1): "Absorb other branches into the main
branch then delete other branches / Then finish all the remaining parts of
MASTER_PROMPT part33 (all requests are approved)(commit and push to the main
branch) / Use GitHub actions if needed / Answer in English / Push".

**The absorption whole.** Both surviving remote branches were absorbed into
main by TRUE merges (never a rebase, never a squash — the histories stay
readable), then deleted from the remote:

* `freebuff/part33-phase3-5` (3 commits: the part33 Phases 3–5
  implementation + the validation finish + the scratch-mirror untrack) —
  merged as a1fcf1c7. This closes the register rows the r743 close-out left
  OPEN, from the branch's own verified implementation: **ML-01 Phase 4.1**
  the server-side x_test assembly lane (dataset-backed analyze/Williams, the
  1,433×1,000 shape ONE request, the AD assembly cancel/busy + the
  1000-feature UI test); **UX-01/02 Phase 5** the tab-anchored workspace
  section menu (WorkspaceNav popover anchored to the active tab, the H1
  in-page dropdown retired, the workspace-name overflow-x-auto strip replaced
  by wrapping reflow — no horizontal scroll arrows); **VIZ-01/3.3's dataset
  half** the six-kind Imported-dataset StatPlots lane with field-specific
  validation and the expandable raw diagnostics; plus the Phase 6.1 source
  audit recorded in `PART33_BACKEND_VISUALIZATION_AUDIT.md` and the REMAINING_GAPS
  register the branch's own close-out carried.
* `dependabot/pip/pharma-ml-toolkit/packaging/windows/pypdf-7.2.0` (the
  pypdf 6.21.4 → 7.2.0 bump) — merged as 9083e030 after the freebuff
  absorption (a clean single-file merge; test_requirements green after).

**The conflict resolution — both lanes kept, one surface.** The two sessions
had built overlapping-but-different batch-column contracts on the same files.
The merge keeps BOTH as separate honest endpoints instead of picking one:
`datasets.py` now carries the r742 `/columns/batch` aligned pull (12-column
cap, kinds/dtypes schema) AND the freebuff `/columns` ordered multi-column
lane (40-column cap, sampling disclosure); `openapi.json` regenerated 237
paths with both contracts; the frontend datasets client carries both
`columnsBatch()` and `columns()`; VisualizationPage keeps the r742 pair and
matrix bridges and gains the freebuff six-kind dataset lane, the duplicated
field-error state deduped by rename (`statDatasetFieldErrors`); the
test_campaign vina fixtures keep the genuine PDBQT HEAD versions; the
test_frontend_services route inventory pins both endpoints.

**The mid-window janitor rollback, weathered whole.** The standing janitor
class struck again mid-session — this time it reverted the whole `.git`
directory (the fetched origin refs, the reflog, the in-progress merge all
vanished; HEAD jumped back to the pre-fetch 2eb0ede) and reaped the frontend
package infra (node_modules, package.json) plus tracked build files. The
recovery: the hand-resolved files were backed up before the re-fetch, the
merge recomputed byte-identically from the same two parents, the 7 conflict
files restored from the backup, the frontend reinstalled, and every gate
re-run green. Nothing was re-authored; the resolutions rode the backup the
whole way.

**The gates at the merge commit.** test_frontend_services + test_campaign
green; tests/api/test_part33_phase3_4.py 9/9; frontend `tsc --noEmit` exit 0;
the merged feature battery green (WorkspaceNav.sectionMenu + WorkflowShell +
StatDatasetLane 39 tests; the ML AD lanes + the i18n guards 23 tests);
test_requirements green after the pypdf bump; the pre-existing pair of
environment-gated docking tests (RDKit/Meeko absent in this venv) verified
identically red on pure origin/main in a separate worktree — not a merge
regression.

**The honestly-remaining rows.** The Phase 6.2/6.5 clean Windows rebuild +
installed-GUI acceptance ride the CI Windows Release lane (workflow_dispatch
on the pushed main — this round's "Use GitHub actions if needed"); the Phase
3.4/3.5 exhaustive operation-by-operation export-format audit and the
installed-runtime evidence remain open exactly as REMAINING_GAPS.md records
them. No exe/MSI was produced in this sandbox; no release was cut here.

Counter 539 → 540.
