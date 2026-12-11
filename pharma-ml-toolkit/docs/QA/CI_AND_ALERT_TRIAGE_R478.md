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

`tests/api/test_docking_import.py` reports 13 passed and 2 skipped. The
two skips are the receptor PDB lane:

```
SKIPPED: the pdb lane needs the pinned meeko extra
```

They are gated on the `docking` extra (`rdkit`, `meeko`, `gemmi` in
`pyproject.toml`), so the skip is honest. CI has a *Chemistry and
docking preparation* job, green on the failed run, which installs that
extra.

**Open item for the owner.** This checkout has no `.github/` directory:
`git ls-tree -r origin/main` lists no workflow file, so the pipeline
cannot be changed from this branch. If the *API surface (tests/api)*
job skips the same two tests, add `pip install -e ".[docking]"` there.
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
