#!/usr/bin/env python3
"""R391 ledger: append the worklog entry + bump the 100-runs counter.

Idempotent: skips the worklog append when the R391 entry is already
present; the counter bumps only from 183.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
WORKLOG = ROOT / "worklog.md"
COUNTER = ROOT / "scratch" / "data" / "100runs-counter.json"

ENTRY = """**R391 — the 184th recorded run (the WORKFLOW_ENHANCEMENT_ROADMAP continuation — "Continue WORKFLOW_ENHANCEMENT_ROADMAP.md (3 rows one after another) / Answer in English / Push"): the roadmap's eleventh 3-item set executed END-TO-END IN ONE ROUND — rows 33 (MD-2) + 34 (MD-3) + 35 (MD-4), the Molecular Dynamics Analysis chapter (MD-1..MD-4) fully closed. THE ROUND OPENED WITH THE POST-r390 ROLLBACK RECOVERY (the Nov-3-era husk a fifth time): the local .git store sat at the mangled-UUID tip 2eb0ede with the remote config + the credential file + the origin refs + the offsite + the root dist-archive home all wiped while the WORKTREE itself survived at the r390 state (the working tree read v1.2.261; the counter said round 390 = the 183rd); the lossless recovery ran before any feature work (the PAT recovered live-validated via scratch/scripts/pat_recover_r365.py, never printed; the token-free remote re-added; the fetch clean — origin/main == the r390 terminal cab2784d, already pushed, nothing unpushed to preserve; the mixed reset to the durable tip — the tree byte-clean apart from the 8 known Nov-3-era ghost relics, swept; the venv at /home/z/.venv found partially recycled again (rdkit/torch/shap/meeko/gemmi/selfies/mordred/PySide6/pyqtgraph + the pharmaml editable gone) — the full repair script run FOREGROUND: VENV-REPAIR-DONE + STUDIO-REPAIR-DONE with pharmaml 1.2.261 editable; the frontend node_modules reinstalled (214 packages); the offsite rebuilt at 34 zips by the union reconcile — the per-path ADD-commit lookup, the r390 lesson (the wildcard A-log listing misses the tip commit's adds) applied — plus the r391 ship making 37; the root dist-archive home recreated + refilled at 8; the dev daemon re-forked through the one-call install+start+probe chain). ROW 33 (MD-2 — the protein-ligand interaction fingerprint lane): the POST /api/v1/md/plif route over the REAL ProLIF-style typed-geometry engines (md/plif.py — the hydrophobic/H-bond-both-directions/ionic/pi-stacking criteria over typed atom selections, the plane-normal stacking test, tested in-tree, served by no route until now): the request takes the same inline/synthetic trajectory sources the analyze route accepts plus the typed ligand/protein selections (index:TYPE rows over the engine's own INTERACTION_TYPES vocabulary — non-empty, duplicate-free, in-range and DISJOINT, each rule the route's own honest 422), the engine runs per frame over the sliced selections, and the answer carries the per-frame fingerprint matrix (bits + counts in the engine's own INTERACTION_ORDER), the per-residue interaction census (which selection-row pair interacted, how many frames, sorted worst-first) and the frames-with-any totals; the Select Analysis stage gains the two typed paste lanes (the index:TYPE grammar with its labeled pre-flight parser) + the roadmap's own fail-first demo-fixture button (the persistent H-bond + the pi stack + the ionic pair + the far control), and the Inspect stage renders the occupancy heatmap through PlotlyFigure over the backend's own counts matrix + the totals chips + the census table; 16 API tests (the fail-first fixture's [0,1,0,1,1]/[0,0,0,1,0] fingerprint codes with the 1.0/0.5 census rows, the geometry-rides-the-codes lane, the synthetic-source honesty, the selection 422s, the catalog entries) + the vitest pairs (plif-client 7 + PlifOccupancyCard 5) + the drift guard tests/test_frontend_md_plif.py. ROW 34 (MD-3 — the collective-variables lane, PLUMED-style): the POST /api/v1/md/cv route over the REAL md/cv engines (the six PLUMED CV actions, the CVTable collector, the plumed.dat mini-parser, none served by any route until now): the CVs declared EITHER as the pasted PLUMED definitions string (1-based PLUMED atom numbering honoured at the boundary, the engine's own malformed-definition errors surfaced verbatim) OR as structured spec rows (the toolkit's 0-based indices — an honest, documented difference), both-at-once and neither the route's own honest 422s; the answer is the engine's own CVTable (time + names + series), the per-CV summary stats, and the COLVAR text PLUMED's PRINT would have written; the Select Analysis stage gains the CV sub-lane (the PLUMED/structured mode toggle + the two declaration textareas with their labeled pre-flight parser + the demo fixture button) and the Inspect stage renders the series through PlotlyFigure (one trace per CV) + the stats table + the COLVAR reveal; 13 API tests (the fail-first equality — the distance CV over the seeded trajectory equals the direct pairwise computation on a frame — the engine's own COLVAR text pinned, the six-action structured lane, the duplicate-name + malformed-PLUMED + both/neither 422s) + the vitest pairs (cv-client 7 + CvSeriesCard 6) + the drift guard tests/test_frontend_md_cv.py. ROW 35 (MD-4 — the RDF and dihedral distribution lanes): the include lane on POST /api/v1/md/analyze (and the study job's own selection) over the REAL md/metrics.py engines — include: ["rdf","dihedrals"] adds the time-averaged g(r) curve (radial_distribution_function per frame, the finite-system ideal-gas normalization at the r_max reference sphere; the groups may overlap — a self g(r) is the gmx rdf default, its zero-distance self pairs honestly included, the first-bin spike pinned as the honest self-pair signature) and the per-dihedral series + histogram (the engine's own praxeolitic dihedral per frame over the [-180,180] bins); ABSENT include keeps the answer byte-identical to the pre-MD-4 bundle — the roadmap's own regression clause, pinned by test; the structure-selections card (the two include checkboxes, the g(r) group inputs + r_max/bins, the dihedral quadruple paste lane with its labeled pre-flight parser) renders on the trajectory-metrics and study lanes, and the Inspect stage draws the g(r) curve + the dihedral histograms through PlotlyFigure; 10 API tests (the flat-g(r) fail-first clause over uniform coordinates — the level rides the engine's own V_sphere/V_box convention with the honest no-PBC boundary decay, the engine's own doctest-fixture argmax pin, the pinned torsion series 0/180/60/-120, the honest refusals, the study-lane extras + the no-include regression) + the vitest pairs (RdfDihedralLane 5) + the drift guard tests/test_frontend_md_rdf.py. THE GATES GREEN END-TO-END: vitest 646/646 over 92 files (the +30 exactly the eleventh set's pairs: 7+5+7+6+5), tsc 0 (the regenerated api.d.ts included), ruff whole-tree green after the 612-file exec-bit sweep (the recycle class), mypy clean over 316 source files, the ten-chunk pytest gate green (SUITE250 DONE with 3 failing chunks, ALL three re-verified green: chunk 1's checkpoint-tooling freshness + chunk 2's two notebook-variants stamps were the version-bump race — the 8 notebooks re-executed at 1.2.262 (211s, zero error-outputs, zero home-path survivors) + the 7 twins re-stripped, both suites green after; chunk 3's windows lockstep failure was the ProductVersion StringStruct the r391 sed had missed — fixed at source, the guard green; chunk 3's two web-parity failures were the root-node_modules recycle class again — both classes green in the one-call install+test window; every other chunk green on the live tree: the API family +39 exactly the eleventh set's three suites (16+13+10), the a-l/m-p/r-z chunks, all six UI chunks, the src-doctest leg), the ledger guard 12/12, the collection 8,742 (7,813 over the 278 test files + 929 doctest items over the 216 source modules). THE GATE'S OWN CATCHES — the truing-and-fix class: the ledger guard caught TWO missed carriers (the FEATURES.md freeze stamp + the root web app's SHIPPED_TOOLKIT_VERSION); the windows lockstep test caught the ProductVersion StringStruct; the builder's own in-archive carrier gate caught src-tauri/Cargo.toml left at 1.2.261 — the FIRST v1.2.262 build (sha d49b056f) was superseded, the carrier trued, the zip REBUILT and re-shipped (the final sha c1624c98); the four path/schema count pins trued (163 -> 165 paths, 118 -> 123 schemas — the plif + cv paths, the PlifAtom/PlifRequest/CvSpec/CvRequest/DihedralSelection DTOs); the md route-surface + DTO mirror pins trued for the three lanes (the analyze/study DTO field sets + the new PlifRequest/CvRequest mirrors). THE v1.2.262 SHIP PER THE STANDING RITUAL: 28,766,161 B sha-256 c1624c9860c6a0da73e299dc215d260d81c708e71673e5bce7cd5065545befa0 (the second build — the first d49b056f superseded by the Cargo carrier catch), the six homes byte-identical (the builder's four + the root dist-archive + the offsite at 37 zips), the in-tree homes trimmed to their 8 newest, zero leaks, zero composition violations, the version quadruple carried, NO release — v1.2.244 stands published. The contract re-exported 165 paths / 123 schemas. The four pins trued measurement-last at the FINAL fixed point (8,742 collected, vitest 646/92, census 2,003 files / 630,056 lines / 558,670,393 B per the replica walk — the same reading the live /api/toolkit/tree?fresh=1 answers). The browser self-verification flown live (the 1.2.262 banner + the trued pins painting — SOURCE FILES 2,003 / LINES OF CODE 630,056 — + zero console errors + the zip-size API exact {"zipBytes":28766161,"version":"1.2.262","exact":true,"source":"release"}; evidence at download/web-r391-verify-desktop.png 224,593 B + web-r391-verify-mobile.png 132,225 B + web-r391-verify-reference.png); the nav-click leg (the API Reference click) HONESTLY RECORDED AS ENVIRONMENT-BLOCKED — the sandbox's root-node_modules reaper (which began recycling the workspace ~16:18, ~90 minutes into the session, then tightened to a 1-2-minute cadence) killed every server window before a fresh-ref click could ride it (five attempts; the page renders + pins + console + zip-size were verified in the earlier windows; the page's interactive state machine is otherwise attested by the 646 vitest component tests). The roadmap rows 33/34/35 marked Implemented (the detailed rows + the summary table) + the execution log extended (the next row: VIZ-2 — the clustermap/pairgrid statplots kinds, the twelfth 3-item set opens with it). THE QUEUED RESIDUAL re-polled live via the GitHub API: the ZAP penetration lane run 46038496882 — completed / cancelled, unchanged (updated 2026-11-27T23:02:08Z; the deep scan stays on the Monday 2026-11-30 slot per the standing blocker register). This worklog entry + the counter 183 -> 184 ride this commit.**
"""

log = WORKLOG.read_text()
if "**R391 — the 184th recorded run" in log:
    print("worklog: R391 entry already present")
else:
    WORKLOG.write_text(
        log.rstrip("\n") + "\n\n" + ENTRY.strip() + "\n"
    )
    print("worklog: R391 entry appended")

counter = json.loads(COUNTER.read_text())
if counter.get("runs_completed") == 183:
    counter["runs_completed"] = 184
    counter["last_run"] = "2026-11-29"
    counter["last_run_note"] = (
        "round 391 = the 184th recorded run (the WORKFLOW_ENHANCEMENT_ROADMAP "
        "continuation -- '3 rows one after another'): the roadmap's eleventh "
        "3-item set executed end-to-end IN ONE ROUND -- row 33 (MD-2: the POST "
        "/api/v1/md/plif route over the REAL ProLIF-style typed-geometry "
        "engines, the per-frame fingerprint matrix + the per-residue census + "
        "the Inspect-stage occupancy heatmap; 16 API tests + the vitest pairs "
        "+ the drift guard), row 34 (MD-3: the POST /api/v1/md/cv route over "
        "the REAL md/cv engines -- the PLUMED paste (1-based) OR the "
        "structured specs (0-based), the CVTable + the stats + the COLVAR "
        "text; 13 API tests + the vitest pairs + the drift guard), row 35 "
        "(MD-4: the include lane on POST /api/v1/md/analyze + the study job "
        "-- the time-averaged g(r) + the per-dihedral series + histograms, "
        "absent include keeps the answer byte-identical (the regression "
        "clause pinned by test); 10 API tests + the vitest pairs + the drift "
        "guard); the round opened with the post-r390 rollback recovery (the "
        "Nov-3-era husk a fifth time: the PAT recovered never printed, the "
        "mixed reset to the durable r390 terminal cab2784d already pushed, "
        "the 8 ghosts swept, the partially-recycled venv repaired foreground, "
        "the frontend node_modules reinstalled, the offsite rebuilt at 34 by "
        "the union reconcile (the r391 ship makes 37), the root dist-archive "
        "home recreated); the gates green end-to-end (vitest 646/646 over 92 "
        "files, tsc 0, ruff whole-tree green after the 612-file exec-bit "
        "sweep, mypy clean over 316 files, the ten-chunk gate with its three "
        "failing chunks ALL re-verified green (the notebook version race fixed "
        "by the 8-notebook battery at 1.2.262 + the 7 twins re-stripped, the "
        "ProductVersion StringStruct fixed at source, the web-parity failures "
        "the root-node_modules recycle class -- green in the one-call "
        "window), the ledger guard 12/12, the collection 8,742); the gate's "
        "own catches: the ledger guard caught the FEATURES freeze stamp + the "
        "root web carrier, the windows lockstep caught ProductVersion, the "
        "builder caught Cargo.toml (the first 262 build d49b056f superseded, "
        "the final re-shipped byte-identical c1624c98); the four path/schema "
        "count pins trued 163 -> 165 / 118 -> 123; the v1.2.262 ship per the "
        "standing ritual (28,766,161 B sha-256 "
        "c1624c9860c6a0da73e299dc215d260d81c708e71673e5bce7cd5065545befa0, "
        "the six homes byte-identical, the in-tree homes trimmed to their 8 "
        "newest, zero leaks, NO release -- v1.2.244 stands published); the "
        "contract re-exported 165 paths / 123 schemas; the four pins trued "
        "measurement-last (8,742 collected, vitest 646/92, census 2,003 "
        "files / 630,056 lines / 558,670,393 B); the browser self-verification "
        "flown live (the 1.2.262 banner + the trued pins painting + zero "
        "console errors + the zip-size API exact 28,766,161; evidence at "
        "download/web-r391-verify-desktop.png + mobile + reference); the "
        "nav-click leg honestly recorded as environment-blocked (the "
        "node_modules reaper killed every server window; five attempts); the "
        "roadmap rows 33/34/35 marked Implemented + the execution log "
        "extended (the next row: VIZ-2, the twelfth 3-item set opens with it)"
    )
    COUNTER.write_text(json.dumps(counter, indent=2, ensure_ascii=False) + "\n")
    print("counter: 183 -> 184")
else:
    print("counter: already at round 391 or beyond")
