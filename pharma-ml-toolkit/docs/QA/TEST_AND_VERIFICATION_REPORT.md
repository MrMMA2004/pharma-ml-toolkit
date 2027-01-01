# TEST_AND_VERIFICATION_REPORT — part23 §9.3 (the verification-layer doc)

Created round 406 (the 199th recorded run — MASTER_PROMPT part23 Stage E,
the documentation-reconciliation round). This document carries the
CURRENT verification truth: the test lanes, their latest measurements,
and the standing gates. Stale counts from earlier rounds are not carried
forward; each measurement below is the live tree at the r406 terminal.

## The verification lanes and their current measurements

| Lane | Scope | Latest measurement (r406) |
| --- | --- | --- |
| Backend unit + integration suite | `pharma-ml-toolkit/tests/` (incl. `tests/api/`) | collected 8,075 tests over 305 files |
| Source doctests | `src/pharmaml` (`--doctest-modules`) | collected 931 doctests over 217 files |
| **Collection total (the ship pin)** | the two lanes above | **9,006 tests / 522 files** (r405: 8,991/520; Stage E added the ECC-manifest + skill-routing suites, +15/+2) |
| Frontend component lane | vitest over `frontend/src/**/__tests__` | 796 tests / 118 files green at r405 (Stage E added none — backend/docs round) |
| Frontend typecheck | `tsc --noEmit` | 0 errors |
| Whole-tree lint | `ruff check .` (toolkit) | green (after the recurring 0777-mode normalization) |
| Static typing | `mypy` over the package | clean (319 files at r405) |
| Root web lint | `eslint` (repo root) | 17 pre-existing `react-hooks/set-state-in-effect` findings dispositioned in DEFECT_REGISTER.md (NOT Stage-D/E regressions; the reaper-forced plugin re-resolution activated the newer rule) |
| The ten-chunk gate | the full backend suite in ten ordered chunks | green per-leg at r405 (v1.2.275); re-run at every ship |
| Scientific acceptance | the reference-value suites + the executed notebooks (re-executed per ship) | green at r405 (8 notebooks at 1.2.275) |
| Windows pipeline pins | `tests/test_windows_pipeline.py` (9 legs) | green (static pins; the live Windows legs ride Stage F) |
| Packaging validation | `packaging_validation.py --static` (27 legs) | green |
| Contract drift | openapi.json + generated api.d.ts vs the live routes | guarded (drift gates + the release runner) |
| ECC import integrity | `tests/test_ecc_manifest.py` (9 legs) | **green (NEW, Stage E)** — every manifest hash matches disk, no silent omissions, license pinned, curated copies hash-identical, no symlinks |
| Skill routing | `tests/test_skill_routing.py` (6 legs) | **green (NEW, Stage E)** — all lanes select the expected skills, every routed SKILL.md exists, the CLI end-to-end + `--list` work |
| Documentation consistency | `tests/test_documentation_consistency.py` | green (version carriers + the deliverable-set existence) |

## The standing gates (what a ship must pass)

1. The ten-chunk gate, green per-leg (the honest full-suite run).
2. ruff whole-tree + mypy + the collection pin measured at the terminal
   tree (tests + api + doctests).
3. vitest + tsc at the frontend; the root lint with its dispositions
   recorded.
4. The guard set: version-carriers lockstep (12 carriers), windows
   pipeline, documentation consistency, leakage, frontend foundation,
   the checkpoint ledger + notebook freshness/variants legs.
5. The Stage E guards (from this round): the ECC manifest integrity and
   the skill-routing suites.
6. The zip ritual: build clean (0 real leaks, 0 composition violations)
   and ship six-home byte-identical; the offsite archive refreshed.

## Honest BLOCKED set (unchanged, environment-limited)

- The Windows-only acceptance legs (frozen sidecar, EXE/MSI inspection,
  clean-machine install) — no Windows runner in this sandbox; they ride
  Stage F with the exact missing evidence named.
- The GPU-hardware legs — no NVIDIA hardware on this host; the honest
  telemetry-unavailable lane is what the tests pin.
