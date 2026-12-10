# DATA_FLOW — part25 §6 Phase 1 item 6 (the end-to-end lane doc)

Created round 412 (the 205th recorded run — MASTER_PROMPT part25 Phase 1,
the architecture round). This document traces the complete runtime data
flow — **UI → typed client → FastAPI schema/route → domain service →
JobManager → result/artifact → visualization/export** — with live-verified
file:line evidence at HEAD `b55e57ba` (2026-12-02). It is the lane-level
companion of `BACKEND_FRONTEND_ARCHITECTURE.md` (the layer doc, r406) and
`docs/QA/BACKEND_FRONTEND_TRACEABILITY.md` (the per-capability route
matrix, r406). Line numbers are a dated snapshot: they were verified this
round and will drift with edits — the *structure* is the contract.

## 0. The canonical flow (one diagram, then the evidence)

```
 UI component ──click──▶ service fn (typed client, X-Session-Token)
      │                        │  POST /api/v1/<lane>  (Pydantic schema)
      │                        ▼
      │              FastAPI route (validation, store wiring)
      │                        │  manager.submit(operation, workspace, body)
      │                        ▼
      │              JobManager (queue → RUNNING → COMPLETED/FAILED/
      │                        │  CANCELLED; EventBus publishes each
      │                        │  transition; SQLite history upsert)
      │                        ▼
      │              job body ──▶ domain service (pharmaml/<domain>/ —
      │                        │   the science; no HTTP, no GUI)
      │                        ▼
      │              result + run record + artifacts (SHA-256 registered)
      │                        │
      ◀── WS overlay + REST poll ─┘        GET /api/v1/jobs/{id}/result
      │
      ▼
 result card (parsers narrow the DTO) ──▶ chart/table/summary
      │
      ▼
 export: GET /api/v1/artifacts/{id}/download ──▶ bytes + promised
      X-Artifact-SHA256 ──▶ local SHA-256 recompute ──▶ verified
      browser save (object URL → anchor → revoke)
```

## 1. Lane A — ML training (the canonical expensive-job lane)

| Stage | Evidence (verified r412) |
| --- | --- |
| UI | `frontend/src/features/ml/MLPage.tsx:4636-4649` (the Train button), handler `handleTrain` at `MLPage.tsx:2040-2113`; the workspace is registered as `machine-learning` in `frontend/src/app/workspaces.ts:57-62` |
| Typed client | `frontend/src/services/ml/client.ts:2356-2395` — `mlApi.train` builds a `TrainRequest` typed from the generated contract (`client.ts:180-182` imports `components["schemas"]` from `src/types/api.d.ts`) and POSTs `/api/v1/ml/train`; sync answers return `{mode:"sync", model, split}` (`2387-2392`), job answers `{mode:"job", job}` (`2394`) |
| Transport + auth | `frontend/src/services/api/client.ts:47-71` — `request()` attaches the memory-only `X-Session-Token` (`:57`) and JSON content type; `requestForm()` (`:79-100`) and `rawRequest()` (`:108-127`) are the multipart and binary twins. The token/base URL exist only after the startup handshake (`services/api/startup.ts:11-14,103` — Tauri IPC `backend_endpoint`) |
| Route | `src/pharmaml/api/routes/ml.py:682-745` — `train_model_route`: dataset-store lookup (404 on unknown), task defaulting, up-front model-registry validation (unknown model = client error, not an async failure), then `manager.submit("ml.train", "ml", _train_body, …)` (`:712`); the configuration echo (dataset/model/task/tune/cv/n_jobs/preprocess/random_state/split) rides the job record |
| JobManager | `src/pharmaml/runtime/jobs.py:115` — `JobManager.submit` (`:161`): `job-<uuid12>` id, cooperative-cancel detection by signature, persistence upsert, `JOB_QUEUED` publish, ThreadPoolExecutor worker, expensive-job semaphore (default 2), cancel-before-start check, RUNNING transition + `JOB_STARTED`, result → COMPLETED, `CancelledJob` → CANCELLED — every transition persisted and published |
| Job body | `src/pharmaml/api/routes/ml.py:486-680` — `_train_body`: optional ML-3 split carve through the shared `pharmaml.ml.splits` engine (the held-out side carved BEFORE the fit), then the REAL `pharmaml.ml.training.train_model` call (imported at `ml.py:92`), model-store registration, and the §15.2 run record at BOTH exits (`_record_run`, `ml.py:436`) — completed and failed/cancelled configs are equally traceable |
| Domain service | `src/pharmaml/ml/training.py` (`train_model`) + `ml/splits.py`, `ml/models.py`, `ml/provenance.py` (`environment_snapshot`) — pure Python science, no HTTP/GUI imports |
| Progress | dual lane: WS events `frontend/src/services/websocket/client.ts:214-222` (`/api/v1/events?token=…` — query param because browsers cannot set WS headers) + REST reconciliation `frontend/src/services/jobs/tracker.ts` (polls `GET /api/v1/jobs/{id}` every 1500 ms, `:55-58,305-323`; WS overlay applies `job.progress`/`training.progress`/`job.completed`, `:61-111`; reconnect forces a resync). Backend pair: `src/pharmaml/api/routes/jobs.py` (poll) + `routes/events.py:39` (the typed WebSocket channel) over `runtime/events.py` (EventBus) |
| React binding | `frontend/src/hooks/useJobTracking.ts:73-122` — `useJob(jobId)` via `useSyncExternalStore`; `JobRunCard` (`MLPage.tsx:985-1048`) renders state/progress/stage/cancel |
| Result | on `COMPLETED && result_ready` the card fetches `GET /api/v1/jobs/{id}/result` (`services/jobs/client.ts:50-58`; 409 until COMPLETED), `parseTrainResult` (`services/ml/client.ts:3909`) narrows the DTO, `TrainedModelCard` (`MLPage.tsx:9485+`, mounted `:4658`) renders it |
| Export | `artifactsApi.download` (`frontend/src/services/artifacts/client.ts:174-200`) → `GET /api/v1/artifacts/{id}/download`; the backend promises the digest in `X-Artifact-SHA256` + ETag (`src/pharmaml/api/routes/artifacts.py:326-327`); the client recomputes SHA-256 over the received bytes via `crypto.subtle` (`client.ts:126-134,187-196`) and only then triggers the browser save (object URL → anchor → revoke, e.g. `MLPage.tsx:3998-4020`). `digest_verified: null` honestly reports an insecure context |

## 2. Lane B — dataset upload (the multipart ingress lane)

| Stage | Evidence (verified r412) |
| --- | --- |
| UI | `frontend/src/features/datasets/DatasetsPage.tsx:1594-1599` (file input), Upload button `:1619-1622`, handler `handleUpload` `:773-794` |
| Typed client | `frontend/src/services/datasets/client.ts:203-228` — `datasetsApi.upload` builds `FormData` (file/target/task/mode) and POSTs via `api.postForm("/api/v1/datasets")`; the multipart boundary is owned by the browser (`services/api/client.ts:73-79`) |
| Route | `src/pharmaml/api/routes/datasets.py:504-505` — `POST /api/v1/datasets` (`upload_dataset`, router prefix at `:43`) |
| Content validation | the route validates by content/size/archive rules (the upload-security lane; see `docs/security/` and `docs/QA/SECURITY_AUDIT.md`) — extensions are never trusted |
| Job + result | same JobManager lane as Lane A; the completed relay refreshes the registry and auto-selects the new dataset (`DatasetsPage.tsx:796-807`), progress via the same `JobRunCard` (`:1636-1640`) |

## 3. Lane C — visualization/export (the figure lane)

| Stage | Evidence (verified r412) |
| --- | --- |
| Route | `src/pharmaml/api/routes/visualization.py` imports the figure kernel from the domain (`pharmaml.viz.export.export_figure` at `:74`, `viz.chem_plots`/`viz.interactive`/`viz.md_plots` at `:68-81`) — the route orchestrates, the `pharmaml/viz/` package draws |
| Placement rule | context-specific figures render under the workflow that produced them (the workflow result cards); the generic Visualization workspace keeps only standalone/cross-workflow comparisons (part25 §7.4 Placement) |
| Integrity | every downloadable figure is an artifact record with filename/mime/size/SHA-256/timestamp — the same digest-promised download lane as Lane A |

## 4. Phase 1 items 7–10 — the verified verdicts

- **Item 7 (science in `pharmaml/<domain>/`, thin routes, no duplicated
  transformations)**: VERIFIED with one honest caveat. All scientific
  algorithms live in the domain packages (`pharmaml/ml/`, `chem/`,
  `docking/`, `pkpd/`, `md/`, `viz/`, `data/`, `amr/` — verified imports
  across the route layer, e.g. `routes/ml.py:73-95`). Routes own
  validation, store wiring, and *orchestration bodies* (`_train_body`
  et al.) — the route modules are large files, but the science is
  imported, never re-implemented; no frontend transformation duplicates
  backend math (the frontend narrows DTOs with throwing parsers — it
  never re-derives scientific values; the rule is pinned by
  `BACKEND_FRONTEND_ARCHITECTURE.md` boundary 2).
- **Item 8 (API/OpenAPI ↔ TypeScript client drift)**: the guards exist
  and are GREEN at HEAD — `tests/api/test_contracts.py` (committed
  `contracts/openapi.json` == live schema; served `/api/openapi.json` ==
  committed) and `tests/test_frontend_foundation.py` (the generated
  `src/types/api.d.ts` freshness + schema-coverage pins; regenerate via
  `npm run generate:types`). r412 run: **14/14 dots to [100%], rc=0**
  (the `-q` count line absent in the captured log — the dot record and
  rc honestly quoted, the r411 doctest precedent).
- **Item 9 (file moves need ADR + sweep + parity test)**: no file move
  occurred this round — nothing to ADR. The policy stands for future
  moves; `docs/ARCHITECTURE/AMR_WORKSPACE_ADR.md` is the in-repo
  precedent.
- **Item 10 (Next.js console ≠ PharmaML Studio)**: VERIFIED unchanged —
  the root Next.js app reads only the documented version/stat carriers;
  no toolkit import (boundary 3 of the layer doc; AGENTS.md scopes).
- **Known gap recorded (not a Phase 1 deliverable)**: `JobTracker` and
  `artifactsApi.download` have no direct vitest unit files (covered
  indirectly via page/component tests and the Python-side
  `tests/test_frontend_services.py` pins) — a candidate hardening lane
  for a later round.

— recorded round 412, the 205th run, at HEAD `b55e57ba` (part25 Phase 1)
