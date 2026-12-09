# Which part should I change?

This repository holds three code surfaces plus shared automation. Pick the
row that matches your change before you read any code.

| I want to change… | Work in | Read first | Check with |
| :--- | :--- | :--- | :--- |
| A calculation, model, workflow step or the `pharmaml` command | `pharma-ml-toolkit/src/pharmaml/`, `pharma-ml-toolkit/tests/` | [`pharma-ml-toolkit/README.md`](../pharma-ml-toolkit/README.md), [research workflow guide](../pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md) | `python tools/ci_local.py lint types focused` from `pharma-ml-toolkit/` |
| An API route or its request/response shape | `pharma-ml-toolkit/src/pharmaml/api/`, `pharma-ml-toolkit/contracts/openapi.json` | [API and module index](../pharma-ml-toolkit/docs/INDEX.md) | `python tools/ci_local.py api` (regenerate the contract with `python tools/export_openapi.py`) |
| The Studio desktop screen | `pharma-ml-toolkit/frontend/`, `pharma-ml-toolkit/src-tauri/` | [`frontend/README.md`](../pharma-ml-toolkit/frontend/README.md) | `npm --prefix frontend run build`, `npm --prefix frontend test` |
| The download site, API reference or Playground | root `src/`, root `tests/` | [Contribution guide](../CONTRIBUTING.md#web-console-development) | `bun run lint`, `bun run build` |
| CI, packaging or release steps | `.github/workflows/`, `pharma-ml-toolkit/packaging/`, `pharma-ml-toolkit/tools/` | [Windows release workflow](../.github/workflows/windows-release.yml), this page's CI section in [README](../README.md#how-the-project-is-checked) | the matching workflow job |
| The landing page or citation metadata | `README.md`, `CITATION.cff`, `scripts/check_github_page.py` | [Contribution guide](../CONTRIBUTING.md#documentation-and-examples) | `python scripts/check_github_page.py` |

## Two rules that save time

1. **Do not mix the two applications.** A change to the root Next.js
   console never edits `pharma-ml-toolkit/`, and the reverse. The only
   shared files are the version carriers and the web statistics pins.
2. **Match the pins, not your environment.** `requirements.txt` and
   `packaging/windows/installer-requirements.txt` are the tested
   snapshots. `python tools/ci_local.py --install` builds the same stack
   CI uses; a newer wheel can fail here and pass in CI, or the reverse.

## Where the retired code lives

`pharma-ml-toolkit/legacy/` holds the retired PySide6 launcher and its
tests. It is archival. Do not add features there and do not present it as
the current desktop app.
