# `scratch/` — organization, retention, and hygiene policy

Status: **active evidence area** — round evidence is part of this
repository's audit trail and is never deleted wholesale. This README is
the Phase I deliverable of MASTER_PROMPT part29 (round 724): it fixes the
category taxonomy, the canonical filing structure for **new** artifacts,
the retention rules, and the CI hygiene rules. The machine-readable
inventory is `scratch/data/scratch_inventory_r724.json` (every file:
path, type, bytes, SHA-256, git blob, last commit, category, references,
duplicate group) and the migration ledger is
`scratch/data/scratch_migration_manifest_r724.json`.

## 1. Category taxonomy (applies to every file here)

| Category | Meaning | Home |
|---|---|---|
| active-script | reusable automation (the standing drill's own tools) | `scripts/`, `shell/` |
| active-data | live counters/ledgers | `data/` |
| credential-material | PAT storage and recovery drills | `scratch/.pat_credential` (untracked, 600-mode) + `scripts/pat_recover_*.py` |
| ci-log | captured gate/lint/test lane output | `logs/` |
| gate-evidence-runner | the scripts that run gates per round | `scripts/chunk_gate_*`, `scripts/gate_*` |
| round-script | one-shot round helper scripts | `scripts/` (historical, keep) |
| investigation | probes and reproduction harnesses | `probes/` |
| round-experiment-evidence | per-round working dirs (`batchc_*`, `wave*`, `r###_*`, `staging_*`, `completion_*`, `dockcomp_*`) | in place (keep) |
| design-source / design-rendered-image | brand and design extraction material | `brand/`, `r405-svg/`, `github_links_registry/`, `images/` |
| generated-report | round reports and worklog entry copies | `reports/` |
| audit-evidence | registers and audit inputs | `blocker_register/`, `prompt_registry/` |
| quarantine-evidence | collision-audit quarantine trees | `quarantine_*` (preserve whole, never delete) |
| archive-binary | zip/whl/tar evidence blobs | in place (keep; see retention) |
| unknown-preserve | anything not yet classified | **preserve — never delete** |

## 2. Filing rules for new artifacts

1. **Do not create a folder per round.** New round scripts go to
   `scratch/scripts/`, new captured logs to `scratch/logs/`, new probes
   to `scratch/probes/`, new reports to `scratch/reports/`.
2. Round-named **content directories** (e.g. `wave1_r575/`) are only
   acceptable when the round produced a multi-file working set that
   belongs together; they must be classified in the inventory manifest.
3. No credential material may be committed: the PAT lives only at
   `scratch/.pat_credential` (untracked, mode 600) and
   `.credentials/github_pat` (untracked, mode 600). Recovery scripts
   read it from `upload/GitHub_token.txt` at runtime; tokens are never
   printed, logged, or placed in argv/URLs.
4. Nothing here ships in the release zip (the zip is built from the
   `pharma-ml-toolkit/` tree; scratch is dev-only evidence).

## 3. Retention policy

- **KEEP_EVIDENCE (default)** — round evidence is the audit trail for
  the 700+ recorded rounds; deletion requires the three-proof chain
  below. Historical round folders stay where they are: moving them
  would rewrite the reference web (`worklog.md` prose, QA docs, gate
  runners) for zero evidence value (the part29 §10 "adapt to evidence"
  rule — the existing tree already embodies the suggested taxonomy).
- **DELETE_PROVEN_REDUNDANT** — only with: (a) a byte-identical twin
  retained in-tree (SHA-256 re-verified at deletion time), (b) every
  live (non-worklog) reference updated or the file reference-free,
  and (c) the removal recorded in the migration manifest
  (`scratch/data/scratch_migration_manifest_*.json`) with old→new
  mapping, hash, and reason. Historical prose in `worklog.md` is
  never rewritten; the manifest bridges it.
- **QUARANTINE** — `quarantine_*` trees preserve rollback collisions
  whole; they are never pruned, only superseded by a newer audit's
  classification when the recovery is trued.
- **CREDENTIAL-LIKE FILES** — any new `*.keys`/token-shaped file is
  inspected before classification (`KEEP_EVIDENCE` only if proven
  non-secret, cf. the `batchc_r551/*.keys` i18n inventory precedent).
- Binaries are retained in-tree as evidence (the release-zip homes hold
  the shipped copies); nothing moves to GitHub Releases without
  verified provenance and links.

## 4. CI hygiene rules

- `scratch/` is excluded from shipped surfaces; CI never compiles or
  tests scratch directly, but gate runners that live in
  `scratch/scripts/` may be invoked by round workflows — keep them
  dependency-light (stdlib only unless a round explicitly imports more).
- New scratch scripts must be idempotent where feasible and must not
  write outside `scratch/`, `.credentials/`, or the documented ship
  homes without a dry-run mode.
- Secret scanning: every round's pre-commit secret scan covers newly
  staged scratch files (patterns + exact-token-hash + substring); the
  scan must stay green — a red scan blocks the round's close.
- The tracked-tree size is distinct from historical git object storage:
  the evidence backlog lives in git history even after consolidation.

## 5. Tooling

- Inventory: `python3 scratch/scripts/scratch_inventory_r724.py`
  (regenerates the full manifest; safe, read-only).
- Consolidation: `python3 scratch/scripts/scratch_consolidate_r724.py`
  (the three-proof batch executor used by the Phase I consolidation).
- Census carriers (files/lines/test counts) are measured
  measurement-last at each round close via `scratch/scripts/census_*.py`.

## 6. Current tree size (r724)

2,217 tracked files, ~351 MB on disk: largest shares are
`images/` (~182 MB), `quarantine_r455` (~121 MB, preserve-whole),
`logs/` (~11 MB), `quarantine_r723` (~16 MB, preserve-whole).
Historical git object storage is separate and larger (durable history).
