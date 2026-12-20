# Phase 13 audit — scratch hygiene, documentation and skills (r733)

**Window:** 2026-12-21 (the part30 four-phase window, third phase)
**Tree:** origin/main `aed5336b` + this round's edits.
**Prior state:** part29 Phase I/J (r724) — the full machine-readable
inventory (`scratch/data/scratch_inventory_r724.json`, 2,231 files walked,
categories + references + duplicate groups) and the eight-pack skills index
(`skills/PHARMAML_SKILLS_INDEX.md`).

## 1. The live credential-ignore catch (the round's headline)

The Phase 13 walk itself caught a **r716-class coverage gap live**: the
recovered PAT's current home `scratch/.gh_cred` (the 93-byte token, 600-mode
file) was untracked-but-NOT-ignored — `.gitignore` covered the OLD names
(`scratch/.pat_credential`, `scratch/e2e311_token.txt`, `upload/GitHub_token.*`,
`.credentials/`) but not the current one. A single `git add -A` would have
swept the token into the index. Fixed this round:

* `.gitignore` gains the `scratch/.gh_cred` entry (verified: `git
  check-ignore scratch/.gh_cred` now answers; the file vanishes from `git
  status`).
* `tests/test_security_supply_chain.py::test_credentials_stay_quarantined_outside_the_tree`
  pins the coverage so the gap can never silently reopen (the suite green,
  8/8).

## 2. The delta walk (the current census vs the r724 inventory)

Re-walked from the live tree (never read from prior worklogs):

| Measure | r724 inventory | current (r733 walk) |
|---|---|---|
| files | 2,231 | 2,075 |
| added since r724 | — | 46 (the r727–r732 window evidence: the cron receipts for 2026-12-21 00:30/02:30, the venv-repair logs, the chunk-gate runner + receipts, the r728 action traces, the r724–r730 build-zip scripts, the part30 audit-era scripts) |
| removed since r724 | — | 202 (the r724 inventory's own confirmed-disposable disposal classes executed by the later rounds: the lint/gate logs of rounds r329–r466) |

No deletion was performed this round — the 202 removals are the PRIOR
hygiene passes' executions (each with its own round ledger); this round's
walk confirms the tree matches (513 tracked toolkit-scratch entries +
the root inventory's categories intact).

## 3. The skills audit

* `skills/pharmaml_skill_validator.py` — **8 packs valid** (frontmatter,
  sections, local references, URL links, the index agreement all green):
  pharmaml-design-themes, export-pipeline, hardware-telemetry, i18n-fa-rtl,
  ml-debugging, performance-profiling, scratch-hygiene,
  tauri-windows-debugging.
* The eight packs ride alongside the curated ECC skills per router lane
  (never duplicating `.agents/skills` content — the no-duplicate rule
  verified by the index's lane table).
* No new skill added this round: the four-phase window's workflows
  (Windows integration re-audit, contrast audit, copy-report lane,
  credential hygiene) are all covered by existing packs + the phase audit
  docs themselves — the "add a skill only for a repeatable uncovered
  workflow" rule holds.

## 4. Documentation

The phase's doc-sync items (FEATURES, RELEASE_READINESS, CHANGELOG, the web
pins) ride this window's ship phase per the standing measurement-last
discipline (the pins are trued to the live walk AFTER the full gate runs).
The two new audit docs (`WINDOWS_INTEGRATION_2026-12-21.md`,
`UX_THEMES_A11Y_2026-12-21.md`) land with this round; this audit doc closes
the third.

## 5. Verdict

The inventory delta is recorded (46/202), the credential-coverage gap was
caught and fixed live with a pinning test, the skills validate green, and no
unexplained deletion occurred (none was needed this round). The scratch
surface stays fully tracked and reference-checked.
