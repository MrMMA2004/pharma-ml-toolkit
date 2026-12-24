# Branch protection (required checks)

The canonical required-check list lives in the repository-root
[`docs/CI_REQUIRED_CHECKS.md`](../../docs/CI_REQUIRED_CHECKS.md).  An earlier
copy in this file listed a different set; branch-protection settings need an
authenticated API read (unauthenticated read is `401`), so the owner should
confirm the list in GitHub settings.  The matching local command set is in
[`docs/REPRODUCIBLE_GATES.md`](../../docs/REPRODUCIBLE_GATES.md).

Lint and type-check are steps inside the `Python *` jobs, so the job check
covers them.  A failure in any step of a job turns that job's check red.

Nightly and dependency-freshness are not required on PRs.  They run on a
schedule and on manual dispatch, and they gate merges to release branches.

## Reading a red run

The log of a job is at:

```
https://api.github.com/repos/<owner>/<repo>/actions/jobs/<job_id>/logs
```

That address answers `302` to a signed storage URL that rejects an
`Authorization` header.  Follow the redirect first, then fetch the signed
URL without the header:

```bash
url=$(curl -s -o /dev/null -w '%{redirect_url}' \
  -H "Authorization: Bearer $GH_TOKEN" \
  "https://api.github.com/repos/OWNER/REPO/actions/jobs/JOB_ID/logs")
curl -s "$url" > job.log
```

Use a token from the environment.  Never write it into a file, a command
line or a commit.

## Running a lane by hand

Workflows with `workflow_dispatch` can be started from the API:

```bash
curl -s -X POST -H "Authorization: Bearer $GH_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/OWNER/REPO/actions/workflows/nightly.yml/dispatches" \
  -d '{"ref":"BRANCH_NAME"}'
```

## Local copy of the CI environment

`tools/setup_ci_env.sh` builds the same stack as the `api` job.  A version
difference between that job and a laptop changes the OpenAPI schema and the
drift gate result, so use the script before you trust a local pass.
