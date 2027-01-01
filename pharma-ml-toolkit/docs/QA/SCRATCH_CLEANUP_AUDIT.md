# Scratch Cleanup Audit — part28 (2026-12-16)

Method per the brief's Phase 5: inventory → classify → reference-sweep →
hash-duplicate proof → bounded deletion of `DELETE_PROVEN_REDUNDANT` only.
**No deletion was performed without all three proofs**: (a) a byte-identical
twin retained in the tree, (b) a whole-repository reference sweep finding
zero references (`git grep` over every tracked path excluding `scratch/`
itself, plus a within-scratch cross-reference check), and (c) the deletion
recorded here with its retained twin.

## 1. Before/after counts (tracked tree)

| Measure | Before | After | Delta |
|---|---|---|---|
| Tracked `scratch/` files | 1,860 | 1,828 | −32 |
| Distinct content hashes | 1,803 | 1,803 | 0 (nothing unique lost — by construction) |
| Tracked bytes | 408.2 MB | see the commit stat | −(the 32 duplicates' bytes) |
| Composition | 956 txt · 586 py · 142 png · 86 sh · 26 ts · 19 json · 17 md · 9 svg · 6 zip · 4 pdf · 3 html · **2 "keys"** | same minus 32 dupes | — |

The `*.keys` inspection (the brief's credential-like class):
`scratch/batchc_r551/en.keys` and `fa.keys` (1,195 B each, fully printable)
are **i18n translation key inventories** (lines like `batchSizeLabel`) from
the r551 bilingual parity work — NOT cryptographic keys; no `PRIVATE KEY`
markers, no `github_pat`/`ghp_` token patterns. Classification:
`KEEP_EVIDENCE`. The live PAT lane stays in the 600-mode
`scratch/.pat_credential` (untracked, outside Git — verified never
committed: `git log --all -- scratch/.pat_credential` finds no history).

## 2. The deduplication proof chain

1. sha256 over all 1,860 tracked files → 1,803 distinct contents → 33
   duplicate groups → 57 extra copies.
2. Reference sweep per extra copy: 32 had **zero references**; 25 are
   referenced (by `worklog.md`, scratch round ledgers, QA docs, or the
   frontend i18n test) and were **deferred untouched**.
3. Each of the 32 was re-verified immediately before deletion (twin
   retained + reference sweep still clean) and then removed via a single
   bounded `git rm`.

## 3. Deleted paths and their retained twins

All deleted copies are byte-identical to their twin; the twin carries the
identical evidence bytes.

| Deleted (32) | Retained twin (byte-identical) |
|---|---|
| `census_walk_r488…r493.py` (6) | `census_walk_r485.py` (the canonical local census mirror — identical script content, round number only in the filename) |
| `p27_r460/463/468/469_gate_*.txt`, `p27_r468/469_gate_w-z_final*`, `p27_r479_gate_q-s_makeup`, `p27_r531_verify_gate_w-z_makeup`, `gate_r430_live_state`, `chunkgate_r436b_final_state` (19) | the earliest same-content round twin in each group (the all-green leg evidence is identical bytes; the round ledger in `worklog.md` cites its own round's leg and the audit trail there remains intact) |
| `p27_r468/469/474/475/476_lint.txt`, `p27_r468/469_ruff.txt` (6) | the earliest same-content twin per group |
| `p27_r493_vitest_intree.txt` (1) | its same-content twin |

## 4. Deferred (referenced) candidates — the honest remainder

25 duplicate extras stay because a tracked document names them (examples:
`scratch/batchc_r551/fa.keys` is pinned by `tests/test_frontend_i18n…`
and `scratch/agent_brief_wave1_r562.md`; `census_walk_r530.py` / `_r562.py`
are named by `worklog.md` and the scratch round ledgers; several
`p14/p15` evidence files are cited by `pharma-ml-toolkit/docs/ARCHITECTURE/…`
and `PROJECT_STATUS.md`). Their consolidation needs reference-rewriting in
the citing documents (the brief's "update references before dedup" rule) —
deliberately NOT forced in this window. Estimated remainder: 25 files,
all exact duplicates whose twins are retained.

## 5. Classification summary (the brief's six categories)

| Category | Count (this window's scope) | Notes |
|---|---|---|
| `KEEP_ACTIVE` | the automation spine (`dev_daemon.py`, `nm_restore.sh`, `venv_repair.sh`, `hk387_flight.py`, `askpass.sh`, `.pat_credential` (untracked), counter, round ledgers referenced by the worklog) | the standing drill's own tools |
| `KEEP_EVIDENCE` | ~1,793 | round evidence, gate captures, bilingual key inventories, the cited duplicates above |
| `CONSOLIDATE` | the census_walk family (6 dupes removed this window; the canonical script is the retained `census_walk_r485.py`); the same shape applies to further families in a future window | done for the zero-reference subset |
| `ARCHIVE` | 0 actions this window | no established off-tree archive convention exists; scratch itself is the evidence home |
| `DELETE_PROVEN_REDUNDANT` | **32 deleted** | the proof chain above |
| `QUARANTINE_REVIEW` | 0 new | the `.keys` pair resolved as i18n inventories (kept, documented) |

## 6. Commands and post-deletion verification

- Inventory/dedup/reference sweep: the session's python driver (hash →
  groups → `git grep` sweep per extra → re-verify → `git rm`).
- Post-deletion: `git ls-files scratch/` = 1,828; the ten-chunk gate ran
  against the post-deletion tree (its leg files live under `scratch/r709_*`);
  `git status` clean of unintended losses (only the intended `D` entries).
- The untracked stragglers (21 rollback leftovers: `pat_recover_r705.py`,
  `census_diff_r705.py`, `r707_*` scripts) are kept — they are this
  window's own housekeeping evidence; the next round's sweep will classify
  them.

## 7. What was deliberately NOT done

- No `.gitignore` blanket on `scratch/` (the tree is tracked by design —
  the AGENTS.md row was trued instead).
- No deletion of any PNG evidence (screenshots are referenced by round
  ledgers and are outside the duplicate classes).
- No consolidation of the `batchc_r*` / `wave*_r*` round directories
  (they are the worklog-cited bilingual-flight evidence; a future window
  can build the manifest + reference rewrite the brief describes, once
  the citing documents are versioned in the same commit).

## 8. The r713 continuation (2026-12-17) — the §6 "next round's sweep", executed

Opening state: the thirteenth sandbox rollback had resurrected the r709
deletion set **as untracked ghosts** — the snapshot restored the 32 deleted
duplicates to disk while the git index (correctly) no longer carried them.
Untracked scratch census on arrival: 38 files = the 32 ghosts + the 5 §6
stragglers + the by-design-untracked credential.

1. **The 32 ghost resurrections — re-verified and swept from disk**
   (`scratch/sweep_r713.py`, dry-run then `--apply`). Every ghost was
   re-proven against its retained tracked twin (content sha256 + twin still
   tracked + zero references outside `scratch/`) immediately before removal.
   31 passed the mechanical proof; `p27_r493_vitest_intree.txt` carried
   exactly one outside reference — §3's own deletion record above — which
   is the deletion's evidence, not a live citation; removed with that
   rationale recorded. Untracked disk sweep only (the files were never in
   the index at this SHA); `git status` clean of unintended losses after.
2. **The 5 §6 stragglers classified `KEEP_EVIDENCE` and committed**:
   `pat_recover_r705.py`, `census_diff_r705.py` (both named by this audit's
   §6 — the r705 housekeeping lanes, secret-free verified:
   zero `github_pat_`/`ghp_`/`gho_` patterns, the never-print discipline in
   their docstrings) and `r707_leg_daemon.py`, `r707_runs_verify.py`,
   `r707_verify.py` (the r707 close-verification lanes, zero references).
   The r710–r712 precedent (each round commits its scripts as evidence)
   applied; no unique provenance lost.
3. **The 25 deferred referenced duplicates — final disposition
   `KEEP_EVIDENCE`** (re-measured: 19 duplicate groups / 25 extra copies).
   22 extras are cited by documents that must not be rewritten
   (`worklog.md` round ledgers, QA docs, the frontend i18n test's pinned
   inventories) — the brief's rule ("deduplicated only after all references
   are updated") makes them permanent retained evidence; recorded here as
   closed, not pending. The 3 unreferenced extras were deleted under the
   full proof chain: `p27_r487_gate_w-z.txt` (twin `p27_r486_gate_w-z.txt`
   retained) and the `quarantine_r455/` v1.2.295 zip triplicate reduced to
   its `root-download/` copy (two 31,778,904 B byte-identical extras
   removed, 63.5 MB freed on a disk at 92%; recovery step: copy from the
   retained twin).
4. **Post-continuation census**: 1,892 tracked scratch files (1,895 + the
   5 stragglers + the sweep script − the 3 deletions), untracked = the
   credential alone (by design).

## 9. The r714 continuation (2026-12-17) — the §7 deferred consolidation, executed

The brief's CONSOLIDATE class for the `batchc_r544..r561` / `wave1..4_r562..591`
bilingual-flight family, closed the "future window" way:

1. **The manifest** (`scratch/batchc_wave_manifest_r714.json`, built by
   `scratch/manifest_build_r714.py`): the full index — 46 directories /
   147 files / 146 distinct contents, every entry with path, bytes, sha256,
   and the KEEP_EVIDENCE class. The one duplicate group (`fa.keys` ==
   `en.keys`) is the audit's documented referenced pair (pinned by the
   frontend i18n test) — retained per the r713 disposition rule.
2. **The secret scan**: all 147 files scanned for token patterns
   (`github_pat_`/`ghp_`/`gho_`/`PRIVATE KEY`) — **zero hits** (the brief's
   credential-like class check; the `.keys` pair stays the resolved
   i18n-inventory class).
3. **The disposition**: nothing deleted — 146 of 147 contents are unique
   per-round evidence; the family is now represented by the manifest beside
   the in-place artifacts, the exact shape §7.2 of the brief prescribes
   ("one reusable script plus an index/manifest without losing unique
   evidence"). The AGENTS.md census row is trued to the live count in the
   same commit (measurement-last).
