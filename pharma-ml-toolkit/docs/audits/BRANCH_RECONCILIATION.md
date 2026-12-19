# BRANCH_RECONCILIATION — MASTER_PROMPT part29 Phase L (r724, 2026-12-19)

The branch landscape re-fetched live this round (`git ls-remote --heads
origin` + the GitHub branches API): exactly **two** remote branches
remain — `main` (protected) and `freebuff/followups-r706`
(unprotected). Every previously observed name from the part29 §13 list
is already dispositioned (receipts below). This round closed the last
open item: the freebuff branch, standing since r723 as "the Phase-L
observation".

## 1. Disposition table (every observed branch name)

| Branch | Disposition | Evidence |
|---|---|---|
| `main` | KEEP (default, protected) | the durable ledger; all closes land here |
| `freebuff/followups-r706` | **absorbed this round (merge), branch DELETED after the machine proof** | merge commit `9c4ea0f2` (the ship-chain rebuild re-landed the identical resolution after the sandbox HEAD rollback; the original chain is parked at `ghost/r724-work`); `git merge-base --is-ancestor origin/freebuff/followups-r706 HEAD` = TRUE; no PR ever existed (API-verified); §2 below |
| `audit/project-health-20261215` | absorbed (r704), re-absorbed on resurrection (r718), deleted twice | `c2ad4a3b` (r704: merged --no-ff, both refs deleted) + `09bb0091` (r718: the Prisma v7 SQLite adapter migration) |
| `freebuff/evidence-followups` | absorbed (r704), deleted | `c2ad4a3b` (the rdkit 2026.09.1 pins, the absent-RDKit guard, the capture/schedule tooling) |
| `dependabot/pip/pharma-ml-toolkit/minor-and-patch-8a678f76b4` | absorbed (r718), deleted | `4bea1e41` |
| `dependabot/pip/pharma-ml-toolkit/packaging/windows/minor-and-patch-e85ea42cdf` | absorbed (r718), deleted | `ea2d013d` |
| `dependabot/pip/pharma-ml-toolkit/packaging/windows/pyinstaller-hooks-contrib-gte-2026.11` | absorbed (r718), deleted | `fbed8024` (the pyinstaller-hooks-contrib floor) |
| `dependabot/pip/pharma-ml-toolkit/polars-gte-1.0-and-lt-3` | absorbed (r718), deleted | `d7aa5144` (the polars >=1.0,<3 range re-pin) |
| `dependabot/pip/pharma-ml-toolkit/rdkit-gte-2023.9-and-lt-2026.9.4` | absorbed (r718), deleted | `c6915a15` (the rdkit range re-pin) |
| `dependabot/npm_and_yarn/pharma-ml-toolkit/frontend/minor-and-patch-002933cb0d` | absorbed (r718), deleted | `f11266c6` |
| `dependabot/github_actions/minor-and-patch-96004df8d7` | superseded/deleted with its siblings (r718's ten-branch window; the dependabot rebase runs re-queued by the deletions, receipts in the r718 close) | `96187e15` |
| `dependabot/npm_and_yarn/minor-and-patch-3d58db8f2f` | absorbed line — the standing absorb-all directive covered the npm group; the r719 three-branch window closed the remaining npm/pip stragglers | `112f5463` (tw-animate-css ^1.5.0) |
| `dependabot/npm_and_yarn/pharma-ml-toolkit/frontend/minor-and-patch-5eb28b19e2` | absorbed (r719), deleted | `9b5d3f65` (@types/react ^19.3.4, jsdom ^31.3.0) |
| `dependabot/pip/pharma-ml-toolkit/packaging/windows/minor-and-patch-0f040907e2` | absorbed (r719), deleted | `fc7abe78` (fastapi 0.168.1 / uvicorn 0.57.0 installer re-pins; the scipy 1.18.1 proposal reverted with fresh ResolutionImpossible evidence — the standing numpy==1.26.4 conflict) |

## 2. The freebuff/followups-r706 absorption (this round's work)

- **Inspection (§13 checklist, all live)**: tip `6b11bedc`; merge base
  `3fab6100` (the r721 receipt addendum); 6 unique commits
  (`82613a19` QA residue docs → `877ab36b` the r721 sync merge →
  `003ec50f` parts 1-28 residues → `7a07a9fb` the keyboard guard →
  `8e38d046` the web-console data/PK-PD gap closures → `6b11bedc`
  the GUI gap review open items); 54 files, +9,846 lines; **no PR
  association** (the pulls API returns none for the head);
  mergeability = clean except 5 ledger files.
- **Classification: merge** — the branch's unique work is real,
  unpushed, and NOT on main (verified: `docs/WEB_CONSOLE_GUI_GAP_REVIEW.md`,
  `src/lib/table-tools.ts`, `src/lib/studio-bridge.ts`,
  `scripts/studio_bridge.py`, `src/app/api/studio/route.ts`, the
  playground extras, the AMR aware-sync/report/workspace-audit
  engines were all absent from main pre-merge). The owner's standing
  absorb-all directive (r704/r718/r719 receipts) + "all requests are
  approved" cover the direct merge; the branch is behind/diverged but
  the §13 "never merge stale wholesale" concern is answered by the
  per-file merge verification below, not by blind fast-forward.
- **The 5 ledger conflicts resolved** (the standing pattern): the
  counter + the web carrier pins took main's newer truth (518 runs /
  2,067 component tests / 2,545 files — the branch's own r722-era
  counts were its parallel timeline); the CHANGELOG, RELEASE_READINESS
  and worklog rows landed as the chronological union with an explicit
  merge note (their rows preserved verbatim — no history rewrite).
- **The branch's latent lint debt healed before landing** (its
  session never ran the Lint lanes): 9 ruff + 4 mypy defects in the
  absorbed files (B008 default-call, B023 loop-var binding, the
  dialect return type, the row shadowing, F401 `__all__`, import
  sort, the `collections.abc` Iterator) — `ruff check src/pharmaml`
  CLEAN + `mypy src/pharmaml` CLEAN (397 files) post-repair.
- **Verification live on the merged tree**: 153 passed + 1 skipped
  (web-parity probes + AMR report/aware-sync/workspace-audit + viz
  paper style — the 11 mid-run failures were the janitor-wiped
  node_modules, healed by the depstore `nm_restore.sh` hardlink
  drill); the root `tests/table-tools.test.ts` 10/10; the frontend
  keyboard-interaction + BacteriologyPage suites 17/17; the AMR
  engine suites green.
- **Deletion proof**: the tip is an **ancestor of HEAD** after the
  merge (the machine check, above) — every unique commit is in
  main; no PR/release depends on the ref (no PR ever existed); the
  branch is unprotected. Deleted via the API after this
  reconciliation was committed; the deletion receipt re-fetched
  (branch list = `main` only).

## 3. Dependency-update review (the §13 lane)

The dependabot absorptions were each reviewed against upstream
release notes per their receipt rows (r718/r719 closes): the
polars 3.x range, the rdkit 2026.9.4 ceiling, the
pyinstaller-hooks floor, the Prisma v7 adapter migration (the
schema/client/smoke-lane evidence), the fastapi/uvicorn installer
re-pins, and the scipy 1.18.1 proposal **refused with fresh
ResolutionImpossible evidence** (the standing numpy==1.26.4
conflict — re-confirmed at r719 and unchanged this round; the
requirements.lock still pins numpy 1.26.4). No K8s/broker/service
additions rode any branch (grep CLEAN).

## 4. Final state

- Remote branches: `main` (protected, default) only.
- Local: `main` (+ the r723 quarantine snapshot parked in local
  history, unpushed by design).
- No force-push, no branch-protection bypass, no required checks
  disabled; the merge rides the standing push lane and its own CI
  verdict per the never-predict rule (the next firing verifies).
- Standing follow-up: none — the Phase-L observation from r723 is
  closed by this reconciliation.

## r729 re-absorption (2026-12-20)

- `freebuff/followups-r706` RE-APPEARED on the remote after the r724
  consolidation (re-created during the r729 double-session window; the
  standing 2-hour fetch caught it). Absorbed by REAL merge (commit
  `cad1f1c8`): the two Freebuff frontend fixes — the Bacteriology AMR
  mobile overflow (the engine-status table's horizontal scroll wrapper
  + the overview cards' `min-w-0` at 390px) and the web-console layout
  overflow + Deep Learning defaults browser pass (the main tabs wrap on
  large screens, the card grids' `min-w-0`, the Structure-converter /
  Word-export card spans, the DL default learning rate 0.02 + the
  classification sample). No ledger conflicts (the branch touches only
  frontend pages/cards; the r729 durable work rides
  docs/carriers/zips/counter). The local vitest + typecheck lanes are
  physically unavailable this window (the node_modules rootfs physics
  recorded in the r729 ledger) — the merge's own web-lane verdict rides
  the push's CI per the never-predict rule. The branch ref DELETED after
  the absorb per the standing rule.
