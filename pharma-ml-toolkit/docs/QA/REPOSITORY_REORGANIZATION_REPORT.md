# REPOSITORY_REORGANIZATION_REPORT — part22 Phase 5 / Stage D (§8)

Created round 398 (the 191st recorded run — the MASTER_PROMPT part22
continuation, the G-5 consolidation round). This is the running batch
record for part22 §8 ("Systematic Organization of the Entire GitHub
Repository"): every removal, move, rename, or archive lands here as a
numbered batch with its §8.4 preflight evidence, its §8.5 safety
argument, and the gate re-runs that followed it. The classification
layer that authorizes these batches is
`docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md` (the §8.1 per-file
census; regenerated per batch); the navigation layer is
`docs/ARCHITECTURE/REPOSITORY_STRUCTURE.md` (r395).

Standing rules (part22 §8.3/§8.4/§8.5, restated as the batch contract):

1. No file is removed on filename similarity or duplication alone —
   every removal documents why it is safe (references swept, content
   provenance preserved).
2. User data is never deleted. The owner's uploaded research material
   (`upload/`, `extracted/`) is canonical and permanent; only dev-time
   mirror copies of it may be consolidated.
3. Every batch is shipped-surface-aware: changes under the
   zip-excluded/walk-excluded layers (`scratch/`, `download/`,
   `dist-archive/`) are proven neutral to the release zips and the web
   tree walk before they land.
4. The affected gates re-run in the SAME round as the batch, and the
   results ride the round's worklog entry.
5. Nothing is destroyed: git history preserves every removed blob
   verbatim; each batch records its pre-removal commit for a one-command
   lossless restore.

## Batch 1 (round 398) — the G-5 owner-research mirror removal

**Scope**: the tracked dev-time extraction mirror
`scratch/ml-codes-extract/` — **118 files, 16,012 lines** removed
(`git rm -r -- scratch/ml-codes-extract`), a pure removal (no moves,
no renames).

**Pre-removal commit** (lossless restore point):
`ecf6df5d84f017d27c6c076852f1fe07a32695c8` —
`git checkout ecf6df5d -- scratch/ml-codes-extract` restores the
entire mirror byte-for-byte if ever needed.

### §8.4 reference sweep (the dependency-aware preflight)

* **Imports**: zero Python/TS/Rust imports reference the mirror (the
  owner's research scripts are standalone exploratory material, not
  package sources; the toolkit imports from `src/pharmaml/` only).
* **Tests**: zero test files reference it (root-wide sweep:
  `grep -rln "ml-codes-extract"` over the tracked tree).
* **CI**: zero workflow references (`.github/workflows/*` clean).
* **Build inputs**: the release zip builder
  (`tools/build_zip.py` `EXCLUDE_DIRS`) excludes `scratch/` at any
  depth — the mirror never shipped in any release zip.
* **Web tree walk**: `src/lib/toolkit-fs.ts` walks only
  `pharma-ml-toolkit/` and excludes `scratch/*` + `*/scratch/*` — the
  mirror never appeared in the explorer or the shipped-file pins.
* **Documentation**: the references are historical records, all
  preserved and trued in this round: the r396 inventory census
  (regenerated post-batch), the gap report G-5 row (trued to
  PARTIALLY ADDRESSED), this report, and the CHANGELOG entry.
* **Historical tooling**: `scratch/scripts/build_file_inventory_r396.py` (the
  pre-batch generator) and `scratch/scripts/prereset_315.py` mention the
  mirror as history — kept verbatim (they document how the artifacts
  they name were produced).

### §8.5 content-safety preflight (the no-unique-content proof)

`scratch/scripts/g5_preflight_r398.py` (kept, reproducible) hashed every
tracked file outside the mirror (3,567 corpus entries) and every one
of the 118 mirror files: **zero mirror-only content** — every mirror
file is sha256-identical to at least one canonical copy under
`extracted/` (118 tracked files) or `upload/extracted_*` (27 tracked
files), the owner's canonical homes (part22 §8.3: user data never
deleted). The removal therefore loses **zero bytes of unique
content**; it only consolidates the dev-time duplicate.

### Census delta (measurement-last, via `scratch/scripts/build_file_inventory_r398.py`)

* Tracked files: 3,685 → **3,567 post-batch** (−118; the r397 round
  had added +11 over the r396 census's 3,674). The round's final
  commit tree measures **3,573** (3,567 + the batch's companion
  files: this report, the two hygiene pins, the four r398 runner
  scripts, and the v1.2.269 zip churn −4/+4 across the four builder
  homes — all ride the same commit).
* Reviewable duplicate groups: 179 → **91** (−88 groups fully
  dissolved; 16 groups remain as canonical owner-material internal
  dups between `extracted/` and `upload/` — user data, kept and
  documented).
* The "owner-research mirror" class row now carries the RESOLVED
  disposition; the class reappearing with mirror paths would mean the
  batch was reverted — the hygiene pin (below) turns red first.

### Shipped-surface neutrality (proof)

* Release zips: `scratch/` is builder-excluded — the v1.2.269 zip's
  composition is unchanged by the removal itself (this round's other
  content — the report, the pins, the carriers — does ride the zip,
  per the standing tree-changed ship ritual).
* Web console: the tree walk excludes root `scratch/` entirely
  (it walks only `pharma-ml-toolkit/`), so the explorer, the
  file-count pin, and the zip-size API are untouched by the removal.

### Regression pin

`tests/test_repository_hygiene.py` (this round) — two
`checkout_only` guards:

1. `test_owner_research_mirror_stays_removed` —
   `git ls-files scratch/ml-codes-extract` must stay empty (a
   resurrection — the sandbox-recycle ghost class is real, r397
   recorded 26 untracked ghosts — or an accidental re-add turns the
   suite red before it rides a push).
2. `test_owner_research_canonical_homes_intact` — the owner's
   canonical homes must keep their tracked material (`extracted/`
   and the `upload/extracted_*` trees non-empty): the mirror removal
   must never be confused with touching the user data itself.

### Gate re-runs (the batch's own verification, this round)

Recorded in the worklog R398 entry: the ten-chunk pytest gate, the
collection count, ruff, mypy, the carrier guards, the vitest/tsc
frontend lanes, the notebook battery, the root web lint — all green
post-batch at the final fixed point.

## Batch 2 (round 399) — the superseded WIP snapshot removal

**Scope**: the tracked `scratch/r315-wip/` WIP snapshot — **95 files,
94,546 lines** removed (`git rm -r -- scratch/r315-wip`), a pure
removal (no moves, no renames). The snapshot was the r315 pre-reset
backup (created by `scratch/scripts/prereset_315.py` to cover every
differing + new WIP file before that round's rollback recovery);
the live tree has since evolved through 84 rounds and is the
canonical state.

**Pre-removal commit** (lossless restore point):
`ed6b3bbdc3f52a148b54f39aabfbbb1915532b7a` —
`git checkout ed6b3bbd -- scratch/r315-wip` restores the entire
snapshot byte-for-byte if ever needed.

### §8.4 reference sweep (the dependency-aware preflight)

* **Imports**: zero Python/TS/Rust imports reference the snapshot
  (it is a point-in-time copy of toolkit source, never a package
  path; the live toolkit imports from `src/pharmaml/` only).
* **Tests / CI / build inputs**: zero references (root-wide sweep;
  `.github/workflows/*` clean; the release zip builder's
  `EXCLUDE_DIRS` excludes `scratch/` at any depth — the snapshot
  never shipped in any release zip).
* **Web tree walk**: `src/lib/toolkit-fs.ts` walks only
  `pharma-ml-toolkit/` and excludes `scratch/*` + `*/scratch/*` —
  the snapshot never appeared in the explorer or the shipped-file
  pins.
* **The six homes that DO mention it are historical/documentary and
  preserved verbatim**: `worklog.md`,
  `scratch/scripts/prereset_315.py` (the snapshot's creator),
  `pharma-ml-toolkit/CHANGELOG.md`, and the three QA docs trued in
  this round (this report, the gap report, the census).

### §8.5 safety preflight (the git-history recoverability proof)

`scratch/scripts/r399_preflight_batch2.py` (kept, reproducible) — the
batch-1 content-duplication argument does NOT apply here (the
snapshot is a point-in-time copy: 54 of its 95 files are still
byte-identical to live counterparts, 41 carry r315-era content with
no live copy). The safety argument is **git-history
recoverability**: every one of the 95 files is a tracked blob at the
pre-removal commit (index blob == HEAD blob == working tree, 0
mismatches on all three) — the removal loses zero bytes that are not
one `git checkout` away. The live tree it snapshotted is intact and
guarded (the subject-tree pin below).

### Census delta (measurement-last, via `scratch/scripts/build_file_inventory_r399.py`)

* Tracked files: 3,576 (the r398 terminal tree; its narrative's
  "3,573" omitted the round's three verify screenshots from the
  companion math — corrected here) → **3,481 post-batch** (−95). The
  round's final commit tree measures 3,481 + the round's companion
  files (the preflight + census-generator scripts, the three web
  verify screenshots).
* Reviewable duplicate groups: 91 → **50** (−41 dissolved by the
  snapshot removal; the "other" class 60 → 19; the snapshot class's
  residual 1 group is an internal live-tree duplication,
  dispositioned case-by-case).

### Shipped-surface neutrality (proof)

* Release zips: `scratch/` is builder-excluded — the v1.2.270 zip's
  composition is unchanged by the removal itself (this round's other
  content — the report, the pins, the carriers — does ride the zip,
  per the standing tree-changed ship ritual).
* Web console: the tree walk excludes root `scratch/` entirely
  (it walks only `pharma-ml-toolkit/`), so the explorer, the
  file-count pin, and the zip-size API are untouched by the removal.

### Regression pin (this round)

`tests/test_repository_hygiene.py` — two new `checkout_only` guards
(this round; 4 total with batch 1's):

3. `test_wip_snapshot_stays_removed` —
   `git ls-files scratch/r315-wip` must stay empty (a resurrection
   — the sandbox-recycle ghost class — or a reverted batch turns the
   suite red before it rides a push).
4. `test_wip_snapshot_subject_tree_intact` — the live toolkit the
   snapshot copied must keep its material (`src/pharmaml` ≥ 310
   tracked sources, `examples/` ≥ 60 files, the `VERSION` carrier
   present and non-empty): the snapshot retirement must never be
   confused with touching the live tree.

### Gate re-runs (the batch's own verification, this round)

Recorded in the worklog R399 entry: the ten-chunk pytest gate, the
collection count, ruff, mypy, the carrier guards, the vitest/tsc
frontend lanes, the notebook battery, the root web lint — all green
post-batch at the final fixed point.

## Batch 3 (round 400) — the evidence-screenshot consolidation

The queued batch executed exactly as the r398/r399 map classed it:
the 8-group `round evidence screenshots copied between evidence
homes/docs assets` duplicate class (the r399 census; enumerated live
this round by re-running the class rule over the tracked tree — 16
files), resolved by keeping exactly ONE canonical copy per group and
retiring the byte-identical round-artifact twin.

### The 8 groups and their dispositions (§8.5 evidence)

| # | sha256 (16) | Retired (round artifact) | Kept (canonical) | Keep-side rationale |
| --- | --- | --- | --- | --- |
| 1 | `0bec8c8f…` | `download/pg121-web-ml.png` | `pharma-ml-toolkit/download/pg121-web-ml.png` | the sibling pg-evidence home (pg131/137/138/145 all live in the toolkit download/; both copies added in the same commit `bdc74ce8`; the r129 tree snapshot records the toolkit path) |
| 2 | `19f0eb1d…` | `download/playground-r84-rescore-mobile.png` | `download/playground-r84-final-mobile.png` | the round's terminal-state shot over the intermediate rescore evidence (identical bytes) |
| 3 | `54700eb2…` | `download/home-r84-verify-download.png` | `download/home-r83-download.png` | the r84 "verify" shot re-captured the identical r83 state; the r83 original carries the worklog reference |
| 4 | `560cf805…` | `pharma-ml-toolkit/download/pg131-web-session-report-toggles-all-on.png` | `pharma-ml-toolkit/download/pg131-web-session-report-toggles.png` | base name over the variant label (identical bytes, no references to either) |
| 5 | `57948081…` | `download/home-r76-download.png` | `download/home-r76.png` | base name (both worklog-referenced historically; identical bytes) |
| 6 | `7f9d0762…` | `docs/gui/screenshots/r314-pins-mobile.png` + `r316-…` + `r317-…` (3 files) | `docs/gui/screenshots/r318-pins-mobile.png` | four byte-identical docs copies of one pins state; the terminal round's shot kept — each retired copy remains inside its round's shipped zip (v1.2.238-240) and pinned by its round's build_zip must-carry manifest |
| 7 | `c4359ae7…` | `download/home-r84-verify-mobile.png` | `download/home-r83-mobile.png` | same class as group 3 (the mobile shot) |
| 8 | `dcac2c19…` | `download/home-r249.png` | `pharma-ml-toolkit/docs/assets/web-console-v1.2.161.png` | the textbook case: the docs asset is the canonical copy (referenced by `docs/PART5_BASELINE_V1.2.172.json`; rides the release zips) — the download/ shot is the round artifact it was promoted from |

### §8.4 reference sweep (pre-removal, all 16 candidate names)

* Current zip builders (r399/r395/r387/r385): **zero** must-carry
  references to any candidate.
* `pharma-ml-toolkit/tests/` + root `tests/` + `.github/` workflows:
  **zero** references.
* Docs markdown: **zero** references (the only doc hits are the
  census itself and the historical `PART5_BASELINE` json, which
  references the KEPT docs asset).
* Historical mentions (the round worklog prose, the r316/r317/r318
  build scripts' must-carry manifests, the r129 tree snapshot, the
  v1.2.238-240 zips' contents) are historical evidence of past
  states, not live dependencies — every retired file remains a
  tracked blob in git history.
* Owner material untouched: the `upload/` screenshot pair
  (`Screenshot 2026-10-20 190358.png` ↔ `pasted_image_…png`, group
  `75c10631…`) is OWNER user data in the upload/ home — explicitly
  out of scope for any retirement (part22 §8.3).

### Preflight + regression pins

* `scratch/scripts/r400_preflight_batch3.py` — every one of the 10 retired
  files verified (a) sha256-identical to its keep-side twin, (b)
  tracked, (c) a tracked blob at the pre-removal commit
  `62bd6136` (the r399-addendum terminal) — byte-for-byte
  restorable via `git checkout 62bd6136 -- <path>`.
* `tests/test_repository_hygiene.py` extended to 6 guards: the
  batch-3 pair pins BOTH directions (the retired twins stay removed
  — the sandbox-recycle resurrection class; the canonical copies
  stay tracked — the batch must never over-reach into the surviving
  evidence).

### Census regenerated (measurement-last)

`scratch/scripts/build_file_inventory_r400.py` → `REPOSITORY_FILE_INVENTORY.md`
(re-run at the r400 terminal): **3,459 tracked files, 47 duplicate
groups = 5 intentional + 42 reviewable** — the screenshot class at
**0 groups** (resolved; 8 groups retired). The r399 census figures
reconciled in the same measurement: the true r399-terminal tree was
3,462 tracked files (the close-out's "3,481" was a mid-round index
reading carrying 19 transient entries — the same class the r399
addendum's CORRECTION 1 trued for the shipped-file count). The
terminal arithmetic: 3,462 − 10 retired twins + 2 new batch-3 pins
+ 5 round-tooling scripts staged after the first census run = 3,459
exactly. The intentional-group count 13 → 6 → 5 has the
same root: the r399 mid-round reading included the ship-in-flight
zip homes; the terminal tree carries 5 (3 notebook-twin + 2
engine-binary — the release-zip group became a tracked singleton
under the one-zip-per-home retention).

### Shipped-surface neutrality (proof)

* Release zips: the retired files — 6 root-download shots + the 1
  toolkit-download `pg131 … all-on` twin (all excluded by the
  builder's `download/*` + `*/download/*` exclusions) and the 3
  docs-tree shots (`r314/r316/r317-pins-mobile.png`, which DO ride
  the zip) — the 3 docs-tree removals change the zip composition
  (36,180 B fewer); the ship ritual carries it
  with the v1.2.271 version bump per the standing tree-changed
  policy.
* Web console: the tree walk covers `pharma-ml-toolkit/` only (the
  walk excludes caches/artifacts — NOT the toolkit's `download/`); of
  the 10 retirees, 6 live under root `download/` (never walked) and 4
  inside the toolkit subtree (the 3 docs screenshots + the 1
  toolkit-download `pg131 … all-on` twin) — the walk-visible delta is
  **−4 files** (the file-count pin trues measurement-last with the
  ship; `git ls-files pharma-ml-toolkit` = 2,011 at the batch-3
  terminal, git-reconcilable).

## Queued batches (the standing candidates, census-classed)

* ~~**Batch 3 — evidence screenshots**~~ **RESOLVED (round 400)**:
  the 8-group class consolidated (10 byte-identical round-artifact
  twins retired, one canonical copy per group; the batch record
  above).
* **Batch 4 candidates — owner reference PDFs** (2 groups, root
  copies vs `upload/` originals): the root copies serve README /
  registry links — only retire if the links are re-pointed in the
  same batch.
* **Residual scratch content** (post batch 2): the remaining tracked
  `scratch/` material (the round runner scripts, the registry
  artifacts, the `r337-wip` pair, the pg51 evidence set) is
  classed "review — future batch candidates" in the census; each
  gets its own evidence row before any action.
* The "other" 19-group class: case-by-case, each with its own
  evidence row before any action.

— rounds 398-400 (batches 1-3); maintained alongside the part22
execution ledger (`docs/QA/COMPREHENSIVE_REPOSITORY_AUDIT.md` §5) and
the gap register (`docs/QA/FEATURE_GAP_AND_IMPROVEMENT_REPORT.md`
G-5).

## Batch 4 (round 406) — the Stage E ECC import (additions only, no moves)

Old path: none (new dedicated locations). New paths: `skills/ecc/`
(663 tracked files: 328 verbatim upstream skills + MANIFEST.json +
LICENSE + README.md), `.agents/skills/` (27 files: the 26 curated
routing copies), `AGENTS.md`, `scripts/skill_router.py`,
`scripts/build_ecc_manifest.py`, `pharma-ml-toolkit/tests/
test_ecc_manifest.py` + `test_skill_routing.py`. Reason: part23 §8/§9
(the ECC import + the skill-routing layer). Reference updates: none
required (no existing file referenced the new paths; the new docs/tests
carry their own references). Import updates: none (no application code
imports the skill layers — agent-facing only). Test changes: the two
new suites (+15 tests). Link checks: the census + doc-consistency gates
green at the terminal tree. Provenance preserved: upstream content
verbatim, hash-pinned to the manifest; the 11 upstream-internal
duplicate groups intentionally preserved (§8.1 upstream-preservation
rule — consolidation would break manifest parity).
