# Required checks on `main`

For the matching local command set and CI reproducibility rules, see
[`docs/REPRODUCIBLE_GATES.md`](REPRODUCIBLE_GATES.md).

`main` is protected. It refuses force-pushes and deletion. It also requires
these checks before a pull request can merge:

| Check | What it covers |
| --- | --- |
| `Python 3.10` | The core suite on the oldest supported Python |
| `Python 3.11` | The core suite on the middle Python |
| `Python 3.12` | The core suite on the CI Python |
| `API surface (tests/api)` | The HTTP API contract |
| `Web console` | The root Next.js app: lint, typecheck, SSR check, unit tests, build |
| `Studio frontend` | The React Studio: types, build, component tests |
| `Wheel installs cleanly` | The packaged wheel installs and runs |

## Why these and not all 21

The other jobs matter, but several are slow (Windows installers), depend on
external runners, or are marked non-gating (`Python 3.13 (experimental)`).
A required check that fails for reasons outside a change blocks everyone.
Add a job here only after it has been green for a month.

## Owner bypass

`enforce_admins` is off. The owner can push directly to `main` when a bot
or an outage blocks the queue. The checks still run on that push.

## When a job changes

A renamed job stops matching. Pull requests then wait forever for a check
that no longer exists. If you rename a required job, update the list in
branch protection in the same change. The settings are under
**Settings → Branches → `main` → Edit**.
