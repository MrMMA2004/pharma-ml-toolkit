# SCRATCH_INVENTORY — MASTER_PROMPT part29 Phase I (r724, 2026-12-19)

Phase I executed on the live tree at `94e4ac14` (origin/main, the r723
close) with the r723 local quarantine snapshot present (untracked
history) — per the non-negotiable rules the tree itself was re-walked,
not read from prior worklogs.

## 1. Inventory (machine-readable, every file)

`scratch/data/scratch_inventory_r724.json` — 2,231 files walked
(2,228 tracked + 3 untracked: the 600-mode PAT credential, the
inventory engine itself, and the manifest it was writing). Every row
records: relative path, type, bytes, SHA-256 (credential material
redacted-by-policy — the PAT's digest is never emitted), git blob SHA,
last-commit ISO date, category, reference list (tracked-tree scan),
and duplicate-group id.

Generator: `scratch/scripts/scratch_inventory_r724.py` (read-only,
rerunnable).

### 1.1 Category census

| Category | Files | Bytes |
|---|---|---|
| ci-log | 976 | 9.6 MB |
| round-script | 273 | 1.5 MB |
| quarantine-evidence | 201 | 139.2 MB |
| round-experiment-evidence | 157 | 3.3 MB |
| gate-evidence-runner | 146 | 0.5 MB |
| design-rendered-image | 118 | 181.6 MB |
| active-script | 86 | 0.2 MB |
| release-tooling | 76 | 0.8 MB |
| investigation | 59 | 0.4 MB |
| design-source | 27 | 6.0 MB |
| credential-tooling | 18 | 0.1 MB |
| active-data | 18 | 1.0 MB |
| generated-report | 16 | 0.9 MB |
| ci-evidence-script | 15 | ~0 |
| audit-evidence | 11 | 0.6 MB |
| generated-report-image | 6 | 0.2 MB |
| unknown-preserve | 28 | 0.2 MB |

816 of 2,231 files are referenced by at least one tracked file outside
`scratch/` (the worklog round ledgers, QA docs, the file inventory doc,
and the round gate runners). 17 duplicate (same-SHA-256) groups
survive the part28 dedup.

## 2. The consolidation batch (small, verified, reference-updated)

The part28 SCRATCH_CLEANUP_AUDIT deferred 25 referenced duplicates;
this window completed the feasible class per the part29 §10 rule
("update references; verify hashes; mapping manifest"). 14
byte-identical twins were removed after the live-reference update,
each with its retained twin, hash, and reason recorded in
`scratch/data/scratch_migration_manifest_r724.json`:

- 8 `scratch/logs/*` twins whose only live reference was the
  REPOSITORY_FILE_INVENTORY keep-row + duplicate-group row (both
  updated this round; rows removed/merged in the same change);
- 3 gate-log twins with zero live references (worklog prose bridged by
  the manifest);
- 2 `census_walk_*.py` script copies (r497/r562 → the retained r530
  twin; the r562 report prose is bridged by the manifest);
- 1 `pat_recover_r562.py` (the r562 report itself documents it as "a
  copy of the r492 drill" — hash-verified here before removal).

Deliberately NOT touched:

- the `quarantine_*` trees (201 files, 139.2 MB) — preserve-whole
  collision-audit convention (groups 1-4 of the duplicate census:
  `playground.py`/`test_playground.py` triples and the r455 zip
  triple stay whole);
- `scratch/batchc_r551/en.keys` == `fa.keys` (byte-identical but
  semantically distinct i18n inventories, four live references each);
- the 209 loose root-level round files: 35 live-referenced by
  round gate runners and QA docs (moving them would rewrite the
  runner reference web for zero evidence value); the remaining
  historical loose files stay in place per the "adapt to evidence"
  rule — `scratch/README.md` §2 now fixes the canonical homes for
  all NEW filings.

## 3. Organization policy (delivered)

`scratch/README.md` — the taxonomy, the filing rules for new artifacts
(no per-round folders; canonical homes `scripts/`, `logs/`, `probes/`,
`reports/`, `data/`), the retention policy (three-proof deletion chain,
quarantine preserve-whole, credential rules), the CI hygiene rules
(scanned at every round close; dependency-light runners; scratch never
ships), and the current tree size distinguished from historical git
object storage.

## 4. Verification

- Pre-deletion: all 14 twin pairs re-hashed (SHA-256) and byte-identical
  — the part28 proof chain held.
- Post-deletion: `git grep` for every removed path over the live tree —
  zero dangling live references (only historical prose in `worklog.md`
  and `scratch/reports/worklog_entry_r562_591.md`, bridged by the
  manifest by design).
- REPOSITORY_FILE_INVENTORY.md updated in the same change:
  6 duplicate-group rows consolidated to their retained twin, 8
  keep-rows removed, dated addendum recorded.
- No unknown file was deleted; no history rewritten; no quarantine
  content touched.

## 5. Known limitations / follow-ups

- Physical relocation of historical round folders is intentionally NOT
  forced (reference-web preservation); if a future window wants the
  canonical folder set physically populated, it must proceed per the
  same batch rules (dry-run → reference update → hash verify → manifest).
- The unreferenced non-duplicate backlog (~1,400 files, mostly
  round-gate logs and one-shot scripts) is KEEP_EVIDENCE by policy;
  a future retention decision (e.g., aging out pre-r400 logs into an
  archive tag) is an owner decision, not taken here.
- The r723 quarantine tree (187 files) remains untracked-local until
  the next recovery audit classifies it; it is preserved whole.
