# ROUND 414 RESULTS — MASTER_PROMPT part25 Phase 4 (RDKit SA Score packaging) + the rollback recovery

Created round 414 (the 207th recorded run). The round opened on a
**sandbox rollback** (the repo layer wiped to the round-186 commit with
no remote and no credential file, the venv without rdkit, the root
`dist-archive/` home and the offsite gone) — recovered first, then
part25 **Phase 4 (items 25–29: the official `fpscores.pkl.gz` in
source, PyInstaller and the installed Tauri sidecar)** executed.
Statuses use part25 §18's vocabulary.

## 0. The rollback recovery (the standing flow)

| Step | Evidence |
| --- | --- |
| PAT | re-spliced from `upload/MASTER_PROMPT.pdf` (93 chars, masked output only), API-validated, stored 600-mode + the 700-mode askpass shim (`scratch/scripts/pat_recover_r414.py`) |
| Remote | `origin` re-added (`https://github.com/MrMMA2004/pharma-ml-toolkit.git`, token never in the URL); fetch landed the 1.17 GB pack |
| Sync | local HEAD (round 186) is an ancestor of `origin/main`; a mixed reset showed the working tree **byte-identical** to `origin/main` (`5fbaa19c`, the r413 fix-2 housekeeping pass the 04:30 cron had already pushed in its own session) — zero modified/deleted tracked files |
| Homes | root `dist-archive/pharma-ml-toolkit-v1.2.281.zip` restored (sha `11b30471…` = the other four homes); the offsite rebuilt from the git-tracked + surviving zips (10 versions — the 44-zip history was wiped, honestly recorded) |
| Ghosts | the round-186-era untracked files moved to `/tmp/rollback-aside-r414` (the stale `.github/`, `playground.py`, its test, six evidence pngs); a too-broad png sweep was reverted from the index before anything was committed |
| venv | `scratch/shell/venv_repair.sh` foreground: rdkit 2026.09.1 / torch 2.14.1+cpu / numpy 1.26.4 / PySide6 6.8.3 / pyinstaller 6.22.3 / pharmaml 1.2.281 → re-installed at 1.2.282 after the bump |
| Dev server | `scratch/scripts/dev_daemon.py` (GET / 200); restarted once after the root `bun install` that restored the reaper-lost `zustand` |

## 1. Phase 4 deliverables (items 25–29)

| Item | Deliverable | Verdict |
| --- | --- | --- |
| 25 — the data file, provenance + SHA-256 | `pharmaml/chem/sa_score_data.py`: `KNOWN_FSCORES` pins the official bytes (`10dcef9340c8…`, 3,848,394 B, observed in the rdkit 2026.9.1 PyPI wheel); `FSCORES_PROVENANCE` carries the upstream path, the Ertl & Schuffenhauer citation, the Contrib authors (Peter Ertl, Greg Landrum) and the license (BSD-3-Clause, RDKit `license.txt`); `fpscores_provenance()` surfaces the live resolution (path, source, size, sha256, verified, matched pin) | PASS |
| 26 — never unpickle untrusted input | `load_fragment_table` is the SINGLE unpickle site: the digest is checked FIRST (`_require_verified`); a modified file raises `DependencyError` naming the digest it saw — pinned by a test that monkeypatches `pickle.load` to explode (it never runs); no complexity-only or any other silent fallback exists anywhere on the path | PASS |
| 27 — runtime path, source / frozen / installed | `locate_fpscores` resolves relative to `rdkit.__file__`'s parent (identical in a source checkout, a PyInstaller onedir — where the rdkit package lands under the bundle's private tree — and the installed Tauri sidecar); an explicit `PHARMAML_SA_FSCORES` override is digest-verified exactly like the wheel's copy; a test pins that the resolver source contains no `_internal` token and that a rdkit tree under ANY parent directory name resolves | PASS |
| 28 — the build fails loudly | both specs (`packaging/windows/pharmaml.spec`, `pharmaml_backend.spec`) call `build_guard()` BEFORE building their datas list and consume its row (`rdkit/Contrib/SA_Score`); the guard raises `SystemExit("BUILD FAILED…")` when the file is absent or is not the official bytes; `packaging_validation.py --static` grew four checks (both specs guard + collect; the pin table mirrors the source; the guard passes here) and `--dist` one (the file at `_internal/rdkit/Contrib/SA_Score/` with the pinned sha+size) — **31/31 static** | PASS |
| 29 — reference molecules, batch, invalid SMILES, missing dependency | `POST /api/v1/chemistry/sa-score` (aspirin 1.580 / ethanol 1.980 / caffeine 2.298, batch order + canonical SMILES, invalid rows accounted with `score: null`, the §24.4 filter's kept AND rejected indices, statistics over the valid subset, method/direction/limitations, provenance); missing or untrusted database = typed 422 (never a number); `verify_sidecar.py` gained leg 2b — the SAME route on the frozen / INSTALLED sidecar (reference values ±0.01, `n_invalid == 1`, `provenance.located.verified is True`, 422 = FAIL); the Studio doctor gained `check_sa_score_data` (OK verified / WARN absent in source / FAIL absent-frozen or modified); the Tauri frontend client gained `saScoreApi` | PASS (source + Linux frozen-equivalent) / **NOT TESTED** (installed Windows app — rides the Windows CI lanes) |

## 2. The frozen-bundle proof on this host (`tools/freeze_sa_score_probe.py --all`)

A REAL PyInstaller onedir built on this Linux sandbox from the specs'
own guarded row (the Windows specs' exact `build_guard()` output as the
datas list), the driver run from inside the bundle with cwd=/ and a
scrubbed environment:

| Check | Result |
| --- | --- |
| the file landed | `<bundle>/_internal/rdkit/Contrib/SA_Score/fpscores.pkl.gz` (present) |
| the resolver found it from the frozen rdkit package directory | `rdkit_dir` inside the bundle; `located.path` = the landed file |
| digest verified before the unpickle | `verified: true`, `source: rdkit-wheel`, sha `10dcef9340c8…` |
| reference values from the frozen binary | aspirin 1.58 / ethanol 1.98 / caffeine 2.298; invalid accounted (1), scored 3 |
| verdict | **PASS 7/7** — evidence `packaging/windows/evidence/freeze-sa-score-r414.json` (pinned by a test) |

The probe spec excludes torch/boosters/Qt/mordred/etc. because the SA
path touches none of them at runtime (measured: the heavy-module
footprint of `sa_score("CCO")` after import is empty); the Windows specs
never exclude them — the sidecar needs the full stack.

## 3. Round gates

| Gate | Result |
| --- | --- |
| New tests | data module 16 + API 17 + packaging chain 11 = **44 backend**, plus **3 vitest** (`sa-score-client.test.ts`) — all green |
| Contract | regenerated **194 paths / 148 schemas** (`+1` the sa-score POST, `+1` the `SAScoreRequest` DTO); the four count-pin files trued (193→194, 147→148) with provenance notes; the chemistry REST-surface pin extended; drift guards green |
| Ten-chunk gate | chunks a-c, d-e, f-g, h-l, m-o, p, q-s, t-v, w-z + api: green after two environmental repairs — the worklog/counter ledger test (red until this round's docs landed) and eight `test_web_parity` bun-probe tests (red on the reaper-lost root `zustand`; green after `bun install`) |
| Frontend | tsc 0; vitest **814/814 over 121 files** (811/120 at r413 + the client suite) |
| Types/lint | ruff green; mypy clean on the three changed source modules |
| Static packaging validation | **31/31** (27 + the four SA Score checks) |
| Twelve-carrier bump | 1.2.281 → **1.2.282** (the comma tuple, its structural comment and the two string fields included) |
| Pen-test `46921860735` | verdict re-checked via the GitHub API at round close — see §5 |
| Release/tag | **NONE** — the part25 rule; v1.2.276 stands |

## 4. Honest ledger

- The Windows installer / installed-Tauri acceptance (reference
  molecules, batch, invalid SMILES, missing dependency ON the installed
  app) is **NOT TESTED on this sandbox** — the lane is wired
  (`verify_sidecar.py` leg 2b runs in both `windows-release.yml` step
  13 against the frozen sidecar and `windows-install-smoke.yml` step 7
  against the INSTALLED sidecar) and will produce its verdict on the
  next authorized Windows build.
- The offsite home holds 10 zips, not the pre-rollback 44: the history
  is not reconstructible from git (only the shipped versions are
  tracked); the current version is byte-identical across all homes.
- `rdkit-pypi`'s dist-info `LICENSE.md` is the wheel builder's own MIT
  file; the database's license is RDKit's BSD-3-Clause `license.txt`
  (the METADATA `License:` field agrees) — the provenance record names
  the latter.

## 5. The CI / pen-test verdicts at round close (live GitHub API)

| Run | Verdict |
| --- | --- |
| CI + Push-on-main at the round's base `5fbaa19c` (r413 fix-2) | **completed success** |
| Pen-test `46921860735` | `in_progress`, conclusion `null` (last updated 2026-12-02T16:03:24Z, head `345e82db`) — **NOT TESTED**; rides |
| This round's push | the CI verdict lands on the push-trigger run after the push; the counter records it next round |

## Resume map (next round, part25 Phase 5)

Phase 5 — Meeko receptor recovery: wire `allow_bad_res` from the UI
through the API / `prepare_protein` / campaign preparation as an opt-in
checkbox OFF by default (chain/altloc/hetero policy preserved), record
every removed residue id + atom count in the report/UI, warn and ask
for confirmation near the binding site, never overwrite the original
PDB (a separate cleaned artifact with provenance), and test
A:972, A:973, A:976, A:992, A:1014 + edge cases. The pen-test verdict
rides again.

— recorded round 414, the 207th run, at the 1.2.282 tree

## Addendum — the ship (the measurement-last record lives in the root worklog)

The twelve-carrier bump 1.2.281 → 1.2.282, the notebooks re-executed at
1.2.282 (8/8 in 225 s, 7 stripped twins, the variants guard green), then
`scratch/shell/ship_r414.sh`: every older zip swept from the five tracked
homes, `tools/build_zip.py` at the terminal tree, published to
`download/`, root `dist-archive/`, `pharma-ml-toolkit/download/`,
`pharma-ml-toolkit/dist-archive/`, `upload/` and the offsite, sha256 +
size verified byte-identical across all six. Because this addendum and
the QA/evidence docs ride inside the zip, the FIRST build (30,838,714 B
`aac6448e…`) was superseded by a rebuild at the true terminal tree
(the r413 same-version re-ship rule); the final bytes are recorded in
the root `worklog.md` Round 414 entry and the counter note — the one
place a change to them does not change them.

The web pins (`src/lib/toolkit-stats.ts`) were re-trued measurement-last
at this terminal: the walk replica (`scratch/scripts/walk_replica_r399.py`) for
files/lines, `pytest --collect-only tests tests/api` + the doctest
collection for the backend count, vitest for the component count (the
r410 pins had never been re-trued for r413 — this round carries both
deltas).
