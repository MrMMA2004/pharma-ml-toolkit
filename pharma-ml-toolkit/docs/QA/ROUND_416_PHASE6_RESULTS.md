# Round 416 — part25 Phase 6 QA results (the automatic binding-site / grid-box lane)

**The 209th recorded run (the interactive "Continue MASTER_PROMPT part25" firing).**
Tree: post-rollback recovery + `ff7b0050` + this round's work; shipped as **v1.2.284**.

## §0 The rollback recovery (the honest table)

The sandbox rolled back again between rounds: the repo layer sat at the
round-186 `2eb0ede`, the remote and `.credentials/` were wiped, the
venv lost rdkit, the root `dist-archive/` and the offsite were cleared.
The r414 recovery ritual ran verbatim:

| Step | Verdict |
| --- | --- |
| PAT re-spliced from `upload/MASTER_PROMPT.pdf` (93-char, masked, 600-mode + askpass shim) | VALIDATED (login OK) |
| origin re-added (token never in the URL), fetch | OK — `origin/main = 5be7956d` (the r415 close-out) |
| `git reset origin/main` (mixed, index only) — the working tree byte-identity proof | **IDENTICAL** (only the expected untracked ship artifacts/evidence pngs remain) |
| Root `dist-archive/` rebuilt | 7 zips (105–283) |
| Offsite (`~/pharma-ml-toolkit-zips`) rebuilt | **10 zips** (85/103/105/106/227/279–283) — NOT the pre-rollback 12 (the two offsite-only history zips are gone; recorded honestly) |
| `scratch/shell/venv_repair.sh FOREGROUND` | rdkit 2026.9.1 / torch 2.14.1+cpu / pyinstaller 6.22.3 / pharmaml 1.2.283 editable — DONE |
| Rollback junk swept | the malformed nested `pharma-ml-toolkit/.github/workflows/ci.yml` (the known r302 removal, resurrected by the rollback) + the newline-named `dev.log (…)` artifact |
| Dev daemon (`scratch/scripts/dev_daemon.py`, double-fork) | up; `GET / 200` (one cache-persistence 500 on first boot — the stale `.next` cleared, clean 200 after) |

## §1 The r415 close-out verdicts (live GitHub API)

- The r415 repair push `4d0e8935` — CI run **46988836029 completed
  success** (recorded at r415; re-checked this round).
- The r415 round push `ff7b0050` — CI run **46997697008 completed
  success**; the riding Push-on-main lane **46997696060 completed
  success** (the last rider closed green).
- The r415 close-out commit `5be7956d` — CI **46998206994** + Push-on-main
  **46998204684** both **completed success**.
- **The pen-test ride turned again**: `46988803498` resolved
  **cancelled** (= no conclusions produced = **NOT TESTED**, the same
  verdict as its 8-day predecessor `46921860735`). The ride ended; a
  fresh dispatch fired at `5be7956d` = run **47050352463**, in progress
  at this writing — the standing verdict remains **NOT TESTED**.

## §2 Phase 6 (items: the master prompt's own list) — PASS

**The four valid auto sources** (`pharmaml/docking/grid_sites.py`, the
new engine module — 16 files / 10,152 L for the package now):

1. **`reference_ligand`** — the co-crystallised ligand's own parsed
   records (its experimental position is the strongest geometric
   evidence; chain label from the ligand's own records; confidence
   0.9, the documented evidence rank).
2. **`ligand_coordinates`** — raw `[x, y, z]` rows (a position known by
   other means); typed arity/finiteness refusals; confidence 0.85.
3. **`selected_residues`** — curated `<chain>:<number>` ids; unknown
   ids named in the refusal; a bare number matching several chains is
   a typed ambiguity refusal demanding the qualifier (never silently
   resolved); leading zeros normalize; confidence 0.75.
4. **`pocket_scan`** — the documented LIGSITE-style detector
   (Hendlich, Rippmann & Rarey, 1997): a `step` Å lattice; protein
   cells within approximate united-atom van der Waals radii
   (`ELEMENT_RADII`, Bondi-style, geometry-only — never energetics);
   a NON-protein cell is *buried* when protein lies within `reach` Å
   on BOTH sides along all 7 scan directions (3 Cartesian + 4 cubic
   diagonals; vectorised array shifts); 6-connected clustering
   (`scipy.ndimage.label`); ranked by buried-cell volume, ties by
   pocket id (deterministic); a 12M-cell lattice guard refuses with
   guidance rather than stalling. Confidence =
   `0.3 + 0.5·min(1, V/500 Å³)` — the formula rides every
   candidate's notes verbatim.

**The centroid rule**: `CENTROID_REFUSAL_NOTE` is pinned verbatim
(test-pinned), rides every API answer's `honesty_notes`, every pocket
candidate's notes, and the UI card; a `method: "protein_centroid"`
request is a schema 422; an inspect-source test forbids any module
function from averaging atom coordinates into a site. An empty scan
answers honestly (no candidates + the no-fallback note) — the flat
exposed sheet fixture proves it.

**The preview fields** (every candidate): center, size X/Y/Z, margin,
Å units, chain, input source, method, confidence, atom coverage
(receptor total / in-box / lining residues + capped ids), and — for
the scan — pocket id, buried cells, cavity volume, the detector
description, the confidence derivation, and the limits.

**The ambiguity + override rules**: the multi-pocket answer sets
`ambiguity: true` and the UI demands a pick (per-candidate Apply);
applying only fills the six manual inputs (the GridBoxViewer consumes
the same state — the 3D view can never drift from the request); the
manual inputs stay editable (the override preserved), and any manual
edit after an apply **downgrades the provenance** to the honest
`manual` label naming the abandoned source.

**The provenance on the docking run**: `DockRequest.grid_provenance`
(the new `GridProvenance` DTO: method/source/chain/confidence/
pocket_id/margin/receptor_atoms_in_box/note) rides the job
configuration (the run record) and the sync answer verbatim; absent =
null, never fabricated. The UI tracks it live (the readout under the
manual inputs): the manual default, the auto apply, the DOCKSTRING
pick, and the manual-edit downgrade are the four honest states.

**The API** (`POST /api/v1/docking/grid-site/preview`): the typed
`method_requires` 422s name what is missing per method; the engine's
own refusals (unknown residues, malformed coordinates, atomless
receptor, lattice guard, step bounds) surface as 422s; the response
carries `units: "angstrom"`, the receptor atom count, the padding,
the candidates, the ambiguity flag, and the honesty notes.

**The UI** (DockingPage stage 4): the "Auto grid — the four valid
sources" card — the accessible radiogroup picker (descriptions
verbatim from the pure lane), the per-method inputs (ligand text /
coordinates textarea with line-labeled parsing errors / residue ids),
the margin + the scan knobs (step, max pockets), the Preview button
(disabled-hint without a receptor), the candidate cards with every
preview field + the candidate's own notes (details disclosure), the
ambiguity banner, and the live provenance readout.

## §3 The gates

- **81 new backend tests**: `tests/test_grid_sites.py` (48: the pinned
  rules, the parse lanes, the box geometry, the four sources, the
  known-cavity shell fixture at the origin, the flat-sheet honest
  empty, determinism, the confidence formula, the lattice guard, the
  real 1CRN realism check) + `tests/api/test_docking_grid_site.py`
  (25: the four sources end to end, the honesty rules, the typed
  refusals, the provenance echo — sync + the job configuration, the
  environmental-boundary monkeypatch pattern) +
  `tests/test_frontend_docking_grid_site.py` (8: the quadruple drift
  guard — engine/route/contract/client/pure-lane/page).
- **20 new vitest** (`gridSite.test.ts`): the provenance builders (the
  manual default, the apply, the DOCKSTRING pick, the downgrade), the
  four-source list contract, and the two textarea parsers.
- Neighbors (docking prep + bad-res + receptor-format + import +
  campaign + spacing + the frontend mirrors) **161 rc=0**.
- Contract regenerated + re-exported: **195 paths / 151 schemas**
  (+`/docking/grid-site/preview`, +`GridSiteRequest` +`GridProvenance`;
  the four count-pin files trued with r416 provenance).
- tsc **0 errors**; ruff clean (the known pre-existing sandbox EXE002
  quartet untouched); mypy clean (grid_sites + routes/docking); the
  grid_sites doctests rc=0.
- Full vitest **839/839 over 123 files**.
- The ten-chunk gate + the notebook freshness gate: launched
  double-forked at close — verdicts in the addendum.

## §4 The honest ledger

- The r415 FEATURES docking row undercounted the package (12 files /
  8,266 L); re-measured honestly this round (16 files / 10,152 L, raw
  `wc -l` excluding `__init__.py` — the same convention as the chem
  row).
- The offsite is **10 zips**, not the pre-rollback 12 (two offsite-only
  history zips lost to the rollback; recorded, not fabricated).
- The pen-test `47050352463` rides in progress = **NOT TESTED**.
- The pocket detector is geometric: it sees enclosed cavities only,
  is blind to chemistry and shallow depressions, and says so in every
  candidate's notes; the confidence numbers are documented
  evidence-ranking heuristics, not validated probabilities.
- The import lane and the campaign lane do not carry the grid
  provenance (the spec's run-provenance rule is the dock run; the
  campaign's own grid record is the plan's).

## §5 The ship

The carrier bump **1.2.283 → 1.2.284** (the carriers: VERSION, pyproject,
`__init__.__version__`, Cargo.toml, tauri.conf.json, frontend
package.json, sbom.cdx.json, the root README badge + the source-version
statement, toolkit-version.ts, `frontend/src/lib/version.ts`
`APP_VERSION`, `packaging/windows/version_info.txt` (the filevers/
prodvers quadruples + the FileVersion/ProductVersion strings), the
FEATURES freeze stamp, the CHANGELOG entry) + `pip install -e .`
re-run. The carrier lockstep guard caught THREE misses in-round (the
version_info quadruple, the FEATURES freeze stamp, the frontend
APP_VERSION) — each trued and re-verified.

**The same-version re-ship discipline (four builds, each superseding
the last, honestly recorded):**

1. `10984e595e6c45e5…` 31,342,351 B — leaked two home paths in this
   QA doc (the scrub gate refused; the paths re-worded) AND carried
   the rollback zombie (below); superseded.
2. `8177408dd1dad231…` 30,903,208 B — the zombie swept, but the
   frontend APP_VERSION carrier (1.2.283 inside the zip's settings
   view) was caught after; superseded.
3. `8f0e16074c6d2fa9…` 30,903,208 B — the APP_VERSION trued, but the
   docs INDEX regeneration (the StructureAtom export fix) came after;
   superseded.
4. **`e96be5f0fddfc203…` 30,903,522 B — THE SHIPPED BUILD**: six homes
   byte-identical (download/, root dist-archive/, the toolkit's
   download/ + dist-archive/, upload/) + the offsite at 11 zips.

The web pins re-trued measurement-last (`src/lib/toolkit-stats.ts`):
tests 9,252 → **9,338** (8,401 tests+api collected live + 937
doctests); component 819 → **839**; files 2,121 → **2,129**; lines
662,769 → **665,231** (the final walk, post index-regen).

**The browser verification (agent-browser, the stable daemon after the
turbopack dev-cache crash-loop was repaired — `filesystemCache: false`
in next.config.ts, the recovery repair recorded in the config's own
comment): GET / 200; the title; the **1.2.284** stamp; the live
**2,129 files** + **665,220→665,231 lines** pins + the **839**
component pin; the zip-size API
`{"zipBytes":30903522,"version":"1.2.284","exact":true,"source":"release"}`
= the shipped bytes; 390×844 with scrollWidth 390 (no horizontal
scroll); the footer at the document end (footer top 740 < viewport 900
at the scrolled end); zero page errors; evidence screenshots
(`screenshots/r416-console.png`, `-mobile.png`, `-footer.png`).**

## §6 The gates' verdicts (the addendum — recorded after the close)

- **The notebook freshness gate: DONE rc=0** — the 8 notebooks
  re-executed at 1.2.284, the 7 twins stripped, the variants guard
  green.
- **The ten-chunk gate: every leg's failures repaired in-round and
  re-verified green** —
  - a-c rc=1 at gate time: the notebook-freshness test raced the
    concurrent notebook re-exec (the gate launched 07:04:51, the
    notebooks finished 07:11:37); re-run green in isolation;
  - d-e rc=1: the two carrier-lockstep misses (version_info
    quadruple + the FEATURES freeze stamp) + the docs-index symbol
    row — all fixed, re-verified;
  - f-g rc=1: the frontend APP_VERSION carrier — fixed, re-verified;
  - h-l rc=1: the leakage + legacy-retirement tests failing on the
    rollback zombie (below) — swept, re-verified;
  - q-s rc=1: the docs-index generator (the missing StructureAtom
    export) — the export added + the index regenerated, re-verified;
  - **p rc=-9**: a transient 1004s stall (SIGKILLed) under the
    concurrent resource pressure; re-run green in isolation
    (**369 passed in 83s**);
  - m-o, t-v, w-z, api: rc=0 at gate time.
  - The consolidated re-verification of every repaired file against
    the terminal tree: **92 passed**.

## §7 The rollback zombie (the honest find)

The rollback resurrected the r304-retired playground pair
(`playground.py` 30,047 L + `tests/test_playground.py`, 753 collected)
onto the disk as untracked files. The consequences, all caught and
closed in-round: the collection measured +753 (the reconciliation
proved it: 8,401 = r415's 8,320 + the 81 new, only AFTER the sweep);
the first ship carried the pair into the zip (0 playground entries in
the shipped build, verified); the leakage + legacy-retirement guards
went red on it. The pair is re-retired (deleted; the r304 declaration
stands).

**NO release/tag** (the part25 rule; **v1.2.276 stands**).
