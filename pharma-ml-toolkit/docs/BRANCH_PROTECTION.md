# Branch protection (required checks)

Recommended required status checks for `main`:

- `CI / Python 3.12` (and 3.10, 3.11)
- `CI / API surface (tests/api)`
- `CI / Studio frontend`
- `CI / Studio browser smoke`
- `CI / Wheel installs cleanly`
- `CI / Lint Python package` (part of python job)
- `CI / Type-check package` (part of python job)

Nightly and dependency-freshness are not required on PRs; they run on schedule
and on manual dispatch. They gate merges to release branches only.
