# CI, alert and path-guard triage (r478)

Date: 2026-12-11. Branch: `docs/readme-stale-facts`.

This note records the follow-up work on the security review. It covers
one CI failure, the remaining code-scanning alerts, the chemistry test
lanes, the error mapping and the symlink limit.

## 1. The failed CI run on `main`

**What failed.** Run `48876489525`, commit `77daec0e` (21:10 UTC), two
jobs: *Studio browser smoke* and *Studio frontend*. Both stopped in
`npm --prefix frontend run build` (`tsc --noEmit && vite build`) with:

```
src/services/i18n/__tests__/locales.test.ts(74,26): error TS2532: Object is possibly 'undefined'.
src/services/i18n/__tests__/locales.test.ts(74,56): error TS2532: Object is possibly 'undefined'.
```

The cause is a dictionary lookup in the locale test that TypeScript
cannot prove is present. The test would need a guard (`?? ""`) or a
non-null assertion. The later round added the Persian locale, so the
same file changed shape.

**Why no fix is here.** `77daec0e` is not in the current history. The
`main` branch was rewritten after that run (a rebase), and the i18n
test file is not in the current tree. The newest CI run on `main`
(`b6a39591`, 22:53 UTC) is green. So the failure is stale: the code
that failed no longer exists.

**The cancelled runs.** Runs `7fb65804`, `8e231949`, `12149bd6` and
`e48ff422` were cancelled. Each one was followed by a newer push on
the same branch, so the concurrency rule cancelled it. This is normal,
not a fault.

**Rule for the next time.** Read the job log via
`GET /repos/{owner}/{repo}/actions/jobs/{job_id}/logs`. A failed run on
a rewritten branch is not a live defect: check
`git merge-base --is-ancestor <sha> HEAD` first.

## 2. The open code-scanning alerts

Seven alerts are open on `main`:

| rule | count | state |
| --- | --- | --- |
| `py/polynomial-redos` | 5 | capped in the security branch, not on `main` |
| `py/insecure-temporary-file` | 1 | `mkstemp` in the security branch, not on `main` |
| `py/clear-text-logging-sensitive-data` | 1 | redacted in the security branch, not on `main` |

The fixes are committed but the branch is not merged. Nothing is
dismissed, because the code on `main` really still has the pattern, and
a dismissal would be a false statement. The alerts close when `main` is
scanned after the security branch lands there.

## 3. The chemistry test lanes

`tests/api/test_docking_import.py` reported 13 passed and 2 skipped in
the first local venv, which had RDKit but no meeko. The two skips are the
receptor PDB lane:

```
SKIPPED: the pdb lane needs the pinned meeko extra
```

They are gated on the `docking` extra (`rdkit`, `meeko`, `gemmi` in
`pyproject.toml`), so the skip is honest. CI has a *Chemistry and
docking preparation* job, green on the failed run, which installs that
extra.

**Correction (r479).** The first version of this note said the
checkout has no `.github/` directory. That is wrong. The workflows
live at the repository root, not under `pharma-ml-toolkit/`:
`.github/workflows/` holds 9 files and `origin/main` tracks 14 files
there. The *API surface* job in `.github/workflows/ci.yml` already
installs `meeko==0.8.0` and `gemmi==0.7.5` under *Install the optional
lanes the API tests exercise*. So the two skips came from the local
test venv only, and no CI change is needed for that lane.
`scripts/dev-env.sh` builds the same environment locally.

## 4. The error mapping (422, never 500)

`create_app` already maps a typed backend error to an honest 422:

```python
app.add_exception_handler(DataValidationError, _typed_error)
app.add_exception_handler(ModelError, _typed_error)
app.add_exception_handler(DependencyError, _typed_error)
```

So a `DataValidationError` raised by `path_within` in a write lane
cannot become a bare 500. `tests/test_frontend_datasets_endpoint.py`
pins that behaviour, and the campaign refusal lanes pin it for the
docking write paths. No change was needed.

## 5. One rule for names that become files

The campaign lane used a regex in the route (`_SAFE_NAME`). The route
also checked the ligand names again, after the DTO had accepted them.
The rule now lives once, in `pharmaml.utils.io`:

* `SAFE_NAME_PATTERN` — the pattern string, for error messages;
* `is_safe_name(name)` — the check, which also refuses Windows device
  names (`CON`, `NUL`, `COM1` …), because the sanitiser would rename
  those to a *different* file.

`PdbqtLigand.name` and `CampaignRequest.campaign_id` validate through
it at parse time, so a new route gets the guard with the model. The
route keeps only the rules that need the whole request: uniqueness,
the 404 for an unknown campaign, and the engine pre-flight.

## 6. The symlink limit (TOCTOU)

`path_within` resolves the path at check time and requires containment.
A folder swapped for a symlink *between* the check and the write can
still escape. The docstring states this. Mitigation, if the threat
model ever includes other local users: write through a directory
handle (`os.open(dir, O_DIRECTORY)`) or open with `O_NOFOLLOW`. For a
single-user desktop app the current guard is enough, and this note is
the known limit.

## 7. Follow-ups (r479)

Items 2 to 8 of the ranked list, in order.

**2. The workflow location.** Corrected in section 3. The workflows
live at the repository root: `.github/workflows/` holds 9 files, and
`origin/main` tracks 14 files there. The earlier "no `.github/`" claim
came from looking under `pharma-ml-toolkit/` only.

**3. The chemistry skips are local.** The API job already installs
`meeko==0.8.0` and `gemmi==0.7.5`. In a fresh venv with
`rdkit==2026.9.1`, `meeko==0.8.0` and `gemmi==0.7.5`,
`tests/api/test_docking_import.py` reported **15 passed, 0 skipped**.
No CI change was needed for that lane.

**4. The two alerts outside the toolkit.**
- `scripts/verify_pat_288.py` is deleted. It was a developer script
  with hard-coded absolute home paths; it read a PDF and a credential
  file that held a GitHub token. It is not part of the product.
  **Owner action:** if that token was ever real, rotate it.
- `packaging_validation.py` now sends every PASS/FAIL label through
  `redact()`, which masks anything that matches `SECRET_PATTERNS`. The
  full label stays in `Report.failures` in memory; the log gets the
  masked text. Labels do carry file paths, so this is a real fix, not a
  dismissal.

**5. The caps have tests.** `tests/test_parser_line_caps.py` fails if
either cap is removed: the ODE model refuses an over-long line, and the
two docking parsers skip one. 4 passed.

**6. The stale release zips are gone.** `pharma-ml-toolkit-v1.2.209.zip`
and `pharma-ml-toolkit-v1.2.210.zip` sat in the toolkit root, outside
the ship homes, and v1.2.296 replaced them. The homes (`download/`,
`dist-archive/`, `upload/`) are unchanged, because the six-home ritual
is a deliberate process.

**7. The dataset upload lane is already safe.** The uploaded file name
never becomes a path: `_load_and_register` writes `upload<suffix>`
inside a `TemporaryDirectory`, the record id is a UUID, and the stored
name comes from `safe_filename`. No guard was added.

**8. A Windows runner now runs the guard tests.** The
`windows-engine-integration` job in `.github/workflows/ci.yml` runs
`pytest tests/test_io.py -k "SafePathComponent or IsSafeName"` on
`windows-latest`, so device names, trailing dots and NTFS streams are
checked on the target system. CI triggers on `main` push and pull
requests only, so the proof lands with the next `main` run (item 1).

Item 1, the merge to `main`, is still open. The 7 alerts close only
after that merge and a new scan.

**The catch from the first Windows dispatch.** The run failed in three
places, and none came from this round's edits: `ruff check src/pharmaml`
reported `RUF022` (`__all__` not sorted, `io.py`) and `I001` (the import
block in `routes/docking.py`), and
`test_original_docs_generator_matches_shipped_index` failed because the
new `io` symbols were not in `docs/INDEX.md`. All three came from the
earlier r478 commits and only show up when CI runs on the branch. Fixed
here: `ruff check` is clean, `tools/build_docs_index.py` regenerated
the index, and both portability tests pass locally.
