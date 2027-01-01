---
name: pharmaml-scratch-hygiene
description: The PharmaML scratch/ hygiene lane — inventory before touching anything, the three-proof deletion chain (byte-identical twin + live-reference update + manifest record), quarantine trees preserved whole, and the canonical filing homes for new round artifacts.
---

# Skill: pharmaml-scratch-hygiene

Project-specific skill for the **`scratch/` evidence area** hygiene.
Written from the part28 SCRATCH_CLEANUP_AUDIT + the part29 Phase I
(r724) evidence
(`pharma-ml-toolkit/docs/audits/SCRATCH_INVENTORY.md`).

## Triggers

- Any cleanup, dedup, or "tidy up scratch" request.
- Preparing round evidence or filing new round artifacts.
- Disk-space pressure traced to scratch content.
- Deciding whether a scratch file can be deleted or must be kept.

## Non-triggers

- The release zip contents (scratch never ships — the zip is built
  from `pharma-ml-toolkit/`).
- Git history pruning (never rewritten; object storage is separate
  from the working tree size).

## Source inspection (read first, in order)

1. `scratch/README.md` — the taxonomy, filing rules, retention
   policy, CI hygiene rules (the Phase I policy doc).
2. `pharma-ml-toolkit/docs/audits/SCRATCH_INVENTORY.md` — the r724
   inventory + the consolidation precedent.
3. `scratch/data/scratch_inventory_r724.json` — the machine
   manifest (path/type/bytes/SHA-256/git blob/last-commit/category/
   references/duplicate-group per file).
4. `scratch/data/scratch_migration_manifest_r724.json` — the
   old→new migration ledger shape (what a record must contain).

## Step-by-step workflow

1. **Inventory first, always** — re-run
   `python3 scratch/scripts/scratch_inventory_r724.py` (read-only)
   on the live tree; stale inventories are not evidence.
2. **Classify before acting** — every file lands in a taxonomy
   category; `unknown` means PRESERVE (never delete).
3. **For any proposed deletion, run the three-proof chain**:
   (a) a byte-identical twin retained in-tree (SHA-256 re-verified
   at deletion time), (b) every live (non-worklog) reference updated
   or the file is reference-free, (c) the removal recorded in a
   migration manifest with old→new mapping + SHA + reason.
4. **Never touch the quarantines**: `scratch/quarantine_*` trees
   preserve rollback collisions whole — no pruning, no tidying.
5. **File new artifacts canonically** (scratch/README.md §2):
   scripts → `scratch/scripts/`, captured logs → `scratch/logs/`,
   probes → `scratch/probes/`, reports → `scratch/reports/`,
   working sets → a single classified round dir — never a folder
   per round.
6. **Secret-scan every newly staged scratch file** (the pre-commit
   pattern + exact-token-hash + substring scan) — a red scan blocks
   the round close; credential-shaped files (`*.keys`, token-like)
   are inspected before classification, and the PAT itself lives
   only at the untracked 600-mode `scratch/.pat_credential`.
7. **Record the round's scratch delta** honestly in the audit doc
   (what was added/removed/moved and why).

## Safety constraints

- Never delete an unknown/unclassified file.
- Never rewrite history or the historical worklog prose — the
  manifest bridges it.
- Never let scratch content ship in a release surface.
- Never move binaries to Releases off-tree without verified
  provenance and links.
- Distinguish the tracked-tree size from historical git object
  storage when reporting "size".

## Tests

- The inventory script itself (re-runnable, read-only).
- The consolidation executor pattern
  (`scratch/scripts/scratch_consolidate_r724.py`): pre-deletion hash
  verification + post-deletion dangling-reference sweep must both
  run clean for any batch.

## Deliverables

Updated inventory manifest, the migration manifest for any batch,
a dated addendum in `docs/audits/SCRATCH_INVENTORY.md`, and (when
policy changes) `scratch/README.md` updates.

## Links

- GitHub Actions (CI hygiene interplay):
  https://docs.github.com/actions
- Pull requests (the review path for large batches):
  https://docs.github.com/pull-requests

## Limitations

- The r723 quarantine tree classification (187 files) rides the
  next recovery audit — preserved whole until then.
- Historical round folders stay in place by policy (the reference
  web is the evidence web); physical relocation is an owner-level
  decision needing per-batch dry-runs.

## Escalation rules

- Bulk deletions beyond proven-identical twins need owner approval
  (retention is the default).
- If a scratch file is needed by a live workflow (a runner or doc),
  it belongs in `scripts/` or the doc tree instead — flag the
  promotion, don't leave it half-living in scratch.
