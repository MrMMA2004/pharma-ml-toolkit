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
* **Historical tooling**: `scratch/build_file_inventory_r396.py` (the
  pre-batch generator) and `scratch/prereset_315.py` mention the
  mirror as history — kept verbatim (they document how the artifacts
  they name were produced).

### §8.5 content-safety preflight (the no-unique-content proof)

`scratch/g5_preflight_r398.py` (kept, reproducible) hashed every
tracked file outside the mirror (3,567 corpus entries) and every one
of the 118 mirror files: **zero mirror-only content** — every mirror
file is sha256-identical to at least one canonical copy under
`extracted/` (118 tracked files) or `upload/extracted_*` (27 tracked
files), the owner's canonical homes (part22 §8.3: user data never
deleted). The removal therefore loses **zero bytes of unique
content**; it only consolidates the dev-time duplicate.

### Census delta (measurement-last, via `scratch/build_file_inventory_r398.py`)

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
backup (created by `scratch/prereset_315.py` to cover every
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
  `scratch/prereset_315.py` (the snapshot's creator),
  `pharma-ml-toolkit/CHANGELOG.md`, and the three QA docs trued in
  this round (this report, the gap report, the census).

### §8.5 safety preflight (the git-history recoverability proof)

`scratch/r399_preflight_batch2.py` (kept, reproducible) — the
batch-1 content-duplication argument does NOT apply here (the
snapshot is a point-in-time copy: 54 of its 95 files are still
byte-identical to live counterparts, 41 carry r315-era content with
no live copy). The safety argument is **git-history
recoverability**: every one of the 95 files is a tracked blob at the
pre-removal commit (index blob == HEAD blob == working tree, 0
mismatches on all three) — the removal loses zero bytes that are not
one `git checkout` away. The live tree it snapshotted is intact and
guarded (the subject-tree pin below).

### Census delta (measurement-last, via `scratch/build_file_inventory_r399.py`)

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

## Queued batches (the standing candidates, census-classed)

* **Batch 3 candidates — evidence screenshots** (8 groups, duplicate
  PNGs between `download/` round artifacts and `docs/` assets): keep
  the docs-referenced copies, retire the round-artifact duplicates
  — each retirement documented per §8.5.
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

— rounds 398-399 (batches 1-2); maintained alongside the part22
execution ledger (`docs/QA/COMPREHENSIVE_REPOSITORY_AUDIT.md` §5) and
the gap register (`docs/QA/FEATURE_GAP_AND_IMPROVEMENT_REPORT.md`
G-5).
