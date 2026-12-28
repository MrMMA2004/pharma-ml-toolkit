# Part 35 Workflow Follow-ups Implementation Plan

**Goal:** deliver the twelve ranked follow-ups on the workflow/scientific
surface with tests and honest limits.

**Architecture:** small engine helpers (assets, preflight) + route additions
(workflow assets/preflight/specs, ML multitask) + SQLite persistence for
workflow runs/specs + engine cache/telemetry/provenance + a shipped
multi-subject PK demo + a golden science corpus + a Vina acceptance lane.

**Tech Stack:** Python 3.10+ / FastAPI / SQLite / pandas / scikit-learn;
React+TypeScript client additions; GitHub Actions.

## Tasks (each ends with a focused test)

1. Workflow asset upload lane (`workflow/assets.py`, route, `asset:<id>` refs).
2. Workflow preflight (`workflow/preflight.py`, route).
3. Vina acceptance lane (`tools/vina_acceptance.py`, workflow yml, pins).
4. Persist workflow runs (`persistence.py` migration 5, route fallback).
5. Provenance: file digests, resolved Vina executable, library versions.
6. Multi-subject PK demo + NLME dose/weight covariates.
7. Node cache with `use_cache` run flag.
8. Multitask API route + typed client method.
9. Node telemetry (peak RSS, workload) + workload profiles.
10. Custom workflow spec save/list/get/delete (persistence + route).
11. Golden scientific regression corpus (`tests/test_golden_science.py`).
12. Frontend client methods + focused Vitest + typecheck; browser check
    if a browser is available (otherwise recorded as not run).
13. Docs (`REMAINING_GAPS.md`, capability matrix), contract/type regeneration,
    connection audit, commit and push.
