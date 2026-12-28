# BACKEND-TO-FRONTEND CONNECTION AUDIT — round 424 (the 217th recorded run)

Executed on the standing directive: *"thoroughly check the connection of
backend to frontend codes one by one (ignore previous reports and do the
entire check from the beginning)"*. Every row in this report is derived
from LIVE evidence produced by `tools/connection_audit.py` at HEAD
`a16872ba` — the real app assembled in-memory, the committed contract
compared byte-for-byte, every frontend call site parsed, each HTTP
operation checked individually. No earlier traceability document was
read or imported; this is the from-the-beginning check the directive
ordered.

## 1. Method

1. **Backend inventory (live)** — `pharmaml.api.create_app()` assembles the
   real router tree; the OpenAPI schema and the route table are read from
   the in-memory app (never from a stale copy). Every `APIRoute` yields
   method + path + operationId + the handler's source module and line.
2. **Contract parity** — `contracts/openapi.json` (the committed contract,
   drift-gated by `tests/api/test_contracts.py`) is compared for equality
   against the live schema.
3. **Frontend inventory** — every `.ts`/`.tsx` file under `frontend/src` is
   scanned for `api.get/post/put/delete/postForm/raw` call sites (quoted
   and template literals); each site records file, line, verb, the raw
   literal, its query-stripped `${…}`→`{p}` normalization, and the
   enclosing exported client function.
4. **Per-operation check (the one-by-one pass)** — for each of the
   284 live operations: the backend anchor, the frontend
   caller(s) (verb-matched, segment-normalized), the generated-type pin
   (`operations["<id>"]` + every referenced schema name present in
   `frontend/src/types/api.d.ts`), the Python drift-guard pin
   (`tests/test_frontend_*.py`), the API-test coverage (`tests/api/`),
   and the UI consumers (the reverse import map over `frontend/src`).
5. **Reverse orphan check** — every frontend call site must resolve to a
   live backend route (HTTP or the WebSocket lane). Unresolved sites are
   reported as orphans — a call to a route that does not exist would be a
   real defect, and is never laundered.

## 2. Headline verdict

| Lane | Count | Verdict |
| --- | ---: | --- |
| Live OpenAPI paths | 271 | measured |
| Live HTTP operations (method × path) | 284 | measured |
| Live schema components | 206 | measured |
| Frontend API call sites | 315 | parsed |
| Committed contract == live schema | NO — DRIFT | FAIL |
| Operations CONNECTED (caller + type pins) | 270 | see §3 |
| Operations BACKEND-ONLY (no frontend caller) | 14 | classified §5 |
| Operations with a CONTRACT-GAP | 0 | none |
| Frontend orphan call sites | 0 | none |
| WebSocket lanes | 1 | /api/v1/events |

## 3. The one-by-one connection table

Columns: **B** = backend anchor (module:line of the handler) · **F** =
frontend caller (client file:line → function) · **T** = generated-type pin
(operationId + every referenced schema in `api.d.ts`) · **G** = Python
drift-guard pin · **A** = API-test coverage · **U** = UI consumers (count
of feature/hook modules importing the client).

### `v1`

| # | Method | Path | B | F | T | G | A | U | Verdict |
| --:| --- | --- | --- | --- | :-: | :-: | :-: | --:| --- |
| 209 | GET | `/api/v1/admet/endpoints` | `src/pharmaml/api/routes/admet.py:98` | `services/ml/client.ts:3195 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 210 | POST | `/api/v1/admet/score` | `src/pharmaml/api/routes/admet.py:135` | `services/ml/client.ts:3210 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 32 | GET | `/api/v1/algorithms` | `src/pharmaml/api/routes/algorithms.py:43` | `services/ml/algorithmCatalog.ts:130 algorithmsApi()`<br>`services/ml/algorithmCatalog.ts:133 algorithmsApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 33 | GET | `/api/v1/algorithms/search` | `src/pharmaml/api/routes/algorithms.py:56` | `services/ml/algorithmCatalog.ts:176 algorithmsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 34 | GET | `/api/v1/algorithms/{name}` | `src/pharmaml/api/routes/algorithms.py:70` | `services/ml/algorithmCatalog.ts:168 algorithmsApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 9 | GET | `/api/v1/amr` | `src/pharmaml/api/routes/amr.py:311` | `services/amr/client.ts:967 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 22 | POST | `/api/v1/amr/antibiogram` | `src/pharmaml/api/routes/amr.py:691` | `services/amr/client.ts:1104 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 12 | GET | `/api/v1/amr/antibiotics` | `src/pharmaml/api/routes/amr.py:347` | `services/amr/client.ts:986 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 17 | POST | `/api/v1/amr/ast/interpret` | `src/pharmaml/api/routes/amr.py:468` | `services/amr/client.ts:1046 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 16 | GET | `/api/v1/amr/breakpoints/providers` | `src/pharmaml/api/routes/amr.py:454` | `services/amr/client.ts:1005 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 28 | POST | `/api/v1/amr/export/report` | `src/pharmaml/api/routes/amr.py:1024` | `services/amr/client.ts:1123 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 27 | POST | `/api/v1/amr/figures/{family}` | `src/pharmaml/api/routes/amr.py:959` | `services/amr/client.ts:1242 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 21 | GET | `/api/v1/amr/genomes/uploads` | `src/pharmaml/api/routes/amr.py:665` | `services/amr/client.ts:1215 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 19 | POST | `/api/v1/amr/genomics/import` | `src/pharmaml/api/routes/amr.py:573` | `services/amr/client.ts:1074 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 14 | GET | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:387` | `services/amr/client.ts:994 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 13 | POST | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:358` | `services/amr/client.ts:1013 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 15 | POST | `/api/v1/amr/isolates/demo-cohort` | `src/pharmaml/api/routes/amr.py:394` | `services/amr/client.ts:1026 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 20 | POST | `/api/v1/amr/isolates/{isolate_id}/genomes/upload` | `src/pharmaml/api/routes/amr.py:614` | `services/amr/client.ts:1204 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 25 | POST | `/api/v1/amr/ml/cohort` | `src/pharmaml/api/routes/amr.py:750` | `services/amr/client.ts:1155 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 24 | GET | `/api/v1/amr/ml/tasks` | `src/pharmaml/api/routes/amr.py:734` | `services/amr/client.ts:1143 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 26 | POST | `/api/v1/amr/ml/train` | `src/pharmaml/api/routes/amr.py:772` | `services/amr/client.ts:1167 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 10 | GET | `/api/v1/amr/organisms` | `src/pharmaml/api/routes/amr.py:321` | `services/amr/client.ts:970 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 11 | GET | `/api/v1/amr/organisms/{tax_id}` | `src/pharmaml/api/routes/amr.py:339` | `services/amr/client.ts:982 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 18 | POST | `/api/v1/amr/resistance/classify` | `src/pharmaml/api/routes/amr.py:540` | `services/amr/client.ts:1052 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 23 | POST | `/api/v1/amr/surveillance/import` | `src/pharmaml/api/routes/amr.py:717` | `services/amr/client.ts:1137 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 30 | POST | `/api/v1/amr/taxonomy/import` | `src/pharmaml/api/routes/amr.py:1120` | `services/amr/client.ts:1178 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 31 | GET | `/api/v1/amr/taxonomy/imports` | `src/pharmaml/api/routes/amr.py:1162` | `services/amr/client.ts:1186 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 29 | GET | `/api/v1/amr/workspace-audit` | `src/pharmaml/api/routes/amr.py:1106` | `services/amr/client.ts:1169 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 202 | POST | `/api/v1/applicability-domain/analyze` | `src/pharmaml/api/routes/applicability_domain.py:566` | `services/ml/client.ts:2946 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 200 | GET | `/api/v1/applicability-domain/catalog` | `src/pharmaml/api/routes/applicability_domain.py:370` | `services/ml/client.ts:3985 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 204 | POST | `/api/v1/applicability-domain/domain-box` | `src/pharmaml/api/routes/applicability_domain.py:876` | `services/ml/client.ts:3033 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 201 | POST | `/api/v1/applicability-domain/knn` | `src/pharmaml/api/routes/applicability_domain.py:426` | `services/ml/client.ts:3014 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 203 | POST | `/api/v1/applicability-domain/leverage-williams` | `src/pharmaml/api/routes/applicability_domain.py:773` | `services/ml/client.ts:2987 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 199 | POST | `/api/v1/applicability-domain/x-test` | `src/pharmaml/api/routes/applicability_domain.py:333` | `services/ml/client.ts:2904 mlApi()`<br>`services/ml/client.ts:2907 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 112 | GET | `/api/v1/artifacts` | `src/pharmaml/api/routes/artifacts.py:641` | `services/artifacts/client.ts:230 artifactsApi()` | ✓ | ✓ | ✓ | 44 | **CONNECTED** |
| 110 | POST | `/api/v1/artifacts/export-bundle` | `src/pharmaml/api/routes/artifacts.py:377` | `services/artifacts/client.ts:312 artifactsApi()` | ✓ | — | ✓ | 44 | **CONNECTED** |
| 107 | POST | `/api/v1/artifacts/figure` | `src/pharmaml/api/routes/artifacts.py:348` | `services/dl/client.ts:958 dlApi()`<br>`services/docking/client.ts:1195 dockingApi()`<br>`services/generative/client.ts:853 generativeApi()`<br>`services/generative/client.ts:906 generativeApi()`<br>`services/pkpd/client.ts:912 pkpdApi()`<br>`services/pkpd/client.ts:961 pkpdApi()` | ✓ | ✓ | ✓ | 32 | **CONNECTED** |
| 111 | POST | `/api/v1/artifacts/import-bundle` | `src/pharmaml/api/routes/artifacts.py:461` | `services/artifacts/client.ts:337 artifactsApi()` | ✓ | — | ✓ | 44 | **CONNECTED** |
| 109 | POST | `/api/v1/artifacts/model` | `src/pharmaml/api/routes/artifacts.py:366` | `services/dl/client.ts:985 dlApi()`<br>`services/ml/client.ts:2771 mlApi()`<br>`services/ml/client.ts:3543 mlApi()`<br>`services/ml/client.ts:3685 mlApi()` | ✓ | ✓ | ✓ | 61 | **CONNECTED** |
| 108 | POST | `/api/v1/artifacts/table` | `src/pharmaml/api/routes/artifacts.py:357` | `features/datasets/DatasetsPage.tsx:1906 DatasetsPage()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 113 | GET | `/api/v1/artifacts/workflow-summary` | `src/pharmaml/api/routes/artifacts.py:676` | `services/artifacts/client.ts:246 artifactsApi()` | ✓ | — | ✓ | 44 | **CONNECTED** |
| 116 | DELETE | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:785` | `services/artifacts/client.ts:285 artifactsApi()` | ✓ | ✓ | ✓ | 44 | **CONNECTED** |
| 114 | GET | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:688` | `services/artifacts/client.ts:277 artifactsApi()` | ✓ | ✓ | ✓ | 44 | **CONNECTED** |
| 115 | GET | `/api/v1/artifacts/{artifact_id}/download` | `src/pharmaml/api/routes/artifacts.py:712` | `services/artifacts/client.ts:358 artifactsApi()` | ✓ | ✓ | ✓ | 44 | **CONNECTED** |
| 284 | GET | `/api/v1/audit` | `src/pharmaml/api/routes/audit.py:25` | `services/audit/client.ts:112 auditApi()` *(indirect)*<br>`services/audit/client.ts:113 auditApi()` *(indirect)* | ✓ | — | ✓ | 2 | **CONNECTED** |
| 2 | GET | `/api/v1/capabilities` | `src/pharmaml/api/routes/capabilities.py:18` | `services/capabilities/client.ts:175 capabilities()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 3 | GET | `/api/v1/capabilities/{capability_id}` | `src/pharmaml/api/routes/capabilities.py:42` | `services/capabilities/client.ts:221 capability()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 35 | GET | `/api/v1/chemistry/descriptor-catalog` | `src/pharmaml/api/routes/chemistry.py:476` | `services/chemistry/client.ts:988 catalogApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 36 | POST | `/api/v1/chemistry/descriptor-estimate` | `src/pharmaml/api/routes/chemistry.py:491` | `services/chemistry/client.ts:996 catalogApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 37 | POST | `/api/v1/chemistry/descriptors` | `src/pharmaml/api/routes/chemistry.py:498` | `services/chemistry/client.ts:329 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 42 | POST | `/api/v1/chemistry/feature-frames/estimate` | `src/pharmaml/api/routes/chemistry.py:968` | `services/chemistry/client.ts:504 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 41 | POST | `/api/v1/chemistry/feature-frames/register` | `src/pharmaml/api/routes/chemistry.py:831` | `services/chemistry/client.ts:465 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 38 | POST | `/api/v1/chemistry/fingerprints` | `src/pharmaml/api/routes/chemistry.py:525` | `services/chemistry/client.ts:356 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 40 | POST | `/api/v1/chemistry/frames/register` | `src/pharmaml/api/routes/chemistry.py:620` | `services/chemistry/client.ts:424 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 44 | POST | `/api/v1/chemistry/sa-score` | `src/pharmaml/api/routes/chemistry.py:1079` | `services/chemistry/client.ts:1074 saScoreApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 45 | POST | `/api/v1/chemistry/sar/mmp` | `src/pharmaml/api/routes/chemistry.py:1188` | `services/chemistry/client.ts:550 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 46 | POST | `/api/v1/chemistry/sar/rgroups` | `src/pharmaml/api/routes/chemistry.py:1245` | `services/chemistry/client.ts:573 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 47 | POST | `/api/v1/chemistry/scaffold-network` | `src/pharmaml/api/routes/chemistry.py:1318` | `services/chemistry/client.ts:594 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 48 | POST | `/api/v1/chemistry/similarity/scan` | `src/pharmaml/api/routes/chemistry.py:1435` | `services/chemistry/client.ts:630 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 39 | POST | `/api/v1/chemistry/standardize` | `src/pharmaml/api/routes/chemistry.py:558` | `services/chemistry/client.ts:386 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 43 | POST | `/api/v1/chemistry/structure/svg` | `src/pharmaml/api/routes/chemistry.py:1027` | `services/chemistry/client.ts:527 chemistryApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 78 | GET | `/api/v1/cleaning` | `src/pharmaml/api/routes/cleaning.py:147` | `services/ml/dataCleaning.ts:282 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 80 | POST | `/api/v1/cleaning/apply` | `src/pharmaml/api/routes/cleaning.py:166` | `services/ml/dataCleaning.ts:328 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 82 | GET | `/api/v1/cleaning/derived` | `src/pharmaml/api/routes/cleaning.py:211` | `services/ml/dataCleaning.ts:358 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 79 | POST | `/api/v1/cleaning/preview` | `src/pharmaml/api/routes/cleaning.py:153` | `services/ml/dataCleaning.ts:310 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 81 | POST | `/api/v1/cleaning/undo` | `src/pharmaml/api/routes/cleaning.py:198` | `services/ml/dataCleaning.ts:349 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 258 | GET | `/api/v1/database` | `src/pharmaml/api/routes/database.py:71` | `services/database/client.ts:217 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 264 | POST | `/api/v1/database/backup` | `src/pharmaml/api/routes/database.py:155` | `services/database/client.ts:234 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 259 | GET | `/api/v1/database/jobs` | `src/pharmaml/api/routes/database.py:90` | `services/database/client.ts:223 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 260 | GET | `/api/v1/database/preferences` | `src/pharmaml/api/routes/database.py:104` | `services/database/client.ts:260 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 263 | DELETE | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:144` | `services/database/client.ts:304 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 261 | GET | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:110` | `services/database/client.ts:272 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 262 | PUT | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:127` | `services/database/client.ts:284 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 265 | POST | `/api/v1/database/restore` | `src/pharmaml/api/routes/database.py:180` | `services/database/client.ts:247 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 50 | GET | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:588` | `services/datasets/client.ts:442 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 49 | POST | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:523` | `services/datasets/client.ts:424 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 52 | POST | `/api/v1/datasets/bulk-delete` | `src/pharmaml/api/routes/datasets.py:672` | `services/datasets/client.ts:580 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 54 | POST | `/api/v1/datasets/bulk-preview` | `src/pharmaml/api/routes/datasets.py:776` | `services/datasets/client.ts:612 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 53 | POST | `/api/v1/datasets/bulk-restore` | `src/pharmaml/api/routes/datasets.py:732` | `services/datasets/client.ts:595 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 71 | POST | `/api/v1/datasets/card` | `src/pharmaml/api/routes/datasets.py:1585` | — | ✗ | — | ✓ | — | **BACKEND-ONLY** |
| 70 | POST | `/api/v1/datasets/dataset-card` | `src/pharmaml/api/routes/datasets.py:1585` | — | ✗ | — | — | — | **BACKEND-ONLY** |
| 51 | GET | `/api/v1/datasets/trash` | `src/pharmaml/api/routes/datasets.py:664` | `services/datasets/client.ts:552 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 61 | DELETE | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:1194` | `services/datasets/client.ts:545 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 55 | GET | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:870` | `services/datasets/client.ts:456 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 69 | GET | `/api/v1/datasets/{dataset_id}/card` | `src/pharmaml/api/routes/datasets.py:1569` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 67 | POST | `/api/v1/datasets/{dataset_id}/card` | `src/pharmaml/api/routes/datasets.py:1558` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 58 | GET | `/api/v1/datasets/{dataset_id}/column/{column}` | `src/pharmaml/api/routes/datasets.py:922` | `services/datasets/client.ts:487 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 60 | POST | `/api/v1/datasets/{dataset_id}/columns` | `src/pharmaml/api/routes/datasets.py:1111` | `services/datasets/client.ts:532 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 59 | POST | `/api/v1/datasets/{dataset_id}/columns/batch` | `src/pharmaml/api/routes/datasets.py:1003` | `services/datasets/client.ts:509 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 68 | GET | `/api/v1/datasets/{dataset_id}/dataset-card` | `src/pharmaml/api/routes/datasets.py:1569` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 66 | POST | `/api/v1/datasets/{dataset_id}/dataset-card` | `src/pharmaml/api/routes/datasets.py:1558` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 56 | GET | `/api/v1/datasets/{dataset_id}/dependencies` | `src/pharmaml/api/routes/datasets.py:879` | `services/datasets/client.ts:564 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 65 | POST | `/api/v1/datasets/{dataset_id}/endpoint` | `src/pharmaml/api/routes/datasets.py:1400` | `services/datasets/client.ts:666 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 57 | GET | `/api/v1/datasets/{dataset_id}/preview` | `src/pharmaml/api/routes/datasets.py:896` | `services/datasets/client.ts:468 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 62 | POST | `/api/v1/datasets/{dataset_id}/profile` | `src/pharmaml/api/routes/datasets.py:1202` | `services/datasets/client.ts:624 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 63 | POST | `/api/v1/datasets/{dataset_id}/quality` | `src/pharmaml/api/routes/datasets.py:1223` | `services/quality/client.ts:50 qualityApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 64 | POST | `/api/v1/datasets/{dataset_id}/split` | `src/pharmaml/api/routes/datasets.py:1262` | `services/datasets/client.ts:636 datasetsApi()` | ✓ | ✓ | ✓ | 104 | **CONNECTED** |
| 72 | GET | `/api/v1/distributions` | `src/pharmaml/api/routes/distributions.py:98` | `services/ml/distributions.ts:152 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 77 | POST | `/api/v1/distributions/diagnostics` | `src/pharmaml/api/routes/distributions.py:137` | `services/ml/distributions.ts:270 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 73 | POST | `/api/v1/distributions/evaluate` | `src/pharmaml/api/routes/distributions.py:104` | `services/ml/distributions.ts:188 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 74 | POST | `/api/v1/distributions/quantiles` | `src/pharmaml/api/routes/distributions.py:113` | `services/ml/distributions.ts:212 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 75 | POST | `/api/v1/distributions/sample` | `src/pharmaml/api/routes/distributions.py:119` | `services/ml/distributions.ts:229 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 76 | POST | `/api/v1/distributions/summary` | `src/pharmaml/api/routes/distributions.py:131` | `services/ml/distributions.ts:248 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 124 | POST | `/api/v1/dl/autoencoder-encode` | `src/pharmaml/api/routes/dl.py:1058` | `services/dl/client.ts:1131 dlApi()`<br>`services/dl/client.ts:2389 parseAutoencoderTrainResult()` *(indirect)* | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 123 | POST | `/api/v1/dl/autoencoder-train` | `src/pharmaml/api/routes/dl.py:1009` | `services/dl/client.ts:1097 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 122 | POST | `/api/v1/dl/cnn-predict` | `src/pharmaml/api/routes/dl.py:919` | `services/dl/client.ts:1067 dlApi()`<br>`services/i18n/en.ts:1638 en()` *(indirect)*<br>`services/i18n/fa.ts:1380 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 121 | POST | `/api/v1/dl/cnn-train` | `src/pharmaml/api/routes/dl.py:829` | `services/dl/client.ts:1034 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 126 | POST | `/api/v1/dl/efficiency` | `src/pharmaml/api/routes/dl.py:1368` | `services/dl/client.ts:829 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 125 | POST | `/api/v1/dl/gnn-explain` | `src/pharmaml/api/routes/dl.py:1167` | `services/dl/client.ts:806 dlApi()`<br>`services/i18n/en.ts:1577 en()` *(indirect)*<br>`services/i18n/fa.ts:1319 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 120 | POST | `/api/v1/dl/gnn-predict` | `src/pharmaml/api/routes/dl.py:716` | `services/dl/client.ts:778 dlApi()`<br>`services/i18n/en.ts:1567 en()` *(indirect)*<br>`services/i18n/fa.ts:1309 <module>()` *(indirect)* | ✓ | — | ✓ | 13 | **CONNECTED** |
| 119 | POST | `/api/v1/dl/gnn-train` | `src/pharmaml/api/routes/dl.py:634` | `services/dl/client.ts:748 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 128 | POST | `/api/v1/dl/mpnn-predict` | `src/pharmaml/api/routes/dl.py:1800` | `services/dl/client.ts:891 dlApi()`<br>`services/i18n/en.ts:1608 en()` *(indirect)*<br>`services/i18n/fa.ts:1350 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 127 | POST | `/api/v1/dl/mpnn-train` | `src/pharmaml/api/routes/dl.py:1663` | `services/dl/client.ts:863 dlApi()`<br>`services/i18n/en.ts:1598 en()` *(indirect)*<br>`services/i18n/fa.ts:1340 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 117 | GET | `/api/v1/dl/networks` | `src/pharmaml/api/routes/dl.py:336` | `services/dl/client.ts:650 dlApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 118 | POST | `/api/v1/dl/train` | `src/pharmaml/api/routes/dl.py:401` | `services/dl/client.ts:697 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 162 | POST | `/api/v1/docking/campaign` | `src/pharmaml/api/routes/docking.py:1507` | `services/docking/client.ts:1113 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 163 | GET | `/api/v1/docking/campaign/{campaign_id}/census` | `src/pharmaml/api/routes/docking.py:1659` | `services/docking/client.ts:1138 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 157 | POST | `/api/v1/docking/contacts` | `src/pharmaml/api/routes/docking.py:860` | `services/docking/client.ts:980 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 161 | POST | `/api/v1/docking/dock` | `src/pharmaml/api/routes/docking.py:1347` | `services/docking/client.ts:1038 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 149 | POST | `/api/v1/docking/dockstring/objective` | `src/pharmaml/api/routes/docking.py:417` | `services/docking/client.ts:777 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 147 | GET | `/api/v1/docking/dockstring/targets` | `src/pharmaml/api/routes/docking.py:391` | `services/docking/client.ts:735 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 148 | GET | `/api/v1/docking/dockstring/targets/{name}` | `src/pharmaml/api/routes/docking.py:400` | `services/docking/client.ts:758 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 146 | GET | `/api/v1/docking/engines` | `src/pharmaml/api/routes/docking.py:379` | `services/docking/client.ts:727 dockingApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 159 | POST | `/api/v1/docking/figures/{family}` | `src/pharmaml/api/routes/docking.py:1131` | `services/docking/client.ts:1256 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 160 | POST | `/api/v1/docking/grid-site/preview` | `src/pharmaml/api/routes/docking.py:1200` | `services/docking/client.ts:1078 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 152 | POST | `/api/v1/docking/import` | `src/pharmaml/api/routes/docking.py:611` | `services/docking/client.ts:876 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 151 | POST | `/api/v1/docking/ligand/pdbqt` | `src/pharmaml/api/routes/docking.py:519` | `services/docking/client.ts:839 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 154 | POST | `/api/v1/docking/parse/dlg` | `src/pharmaml/api/routes/docking.py:798` | `services/docking/client.ts:909 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 153 | POST | `/api/v1/docking/parse/vina` | `src/pharmaml/api/routes/docking.py:778` | `services/docking/client.ts:893 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 158 | POST | `/api/v1/docking/pose-rmsd` | `src/pharmaml/api/routes/docking.py:916` | `services/docking/client.ts:998 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 150 | POST | `/api/v1/docking/receptor/prepare` | `src/pharmaml/api/routes/docking.py:423` | `services/docking/client.ts:812 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 155 | POST | `/api/v1/docking/scoring/consensus` | `src/pharmaml/api/routes/docking.py:821` | `services/docking/client.ts:928 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 156 | POST | `/api/v1/docking/scoring/ligand-efficiency` | `src/pharmaml/api/routes/docking.py:848` | `services/docking/client.ts:957 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 216 | POST | `/api/v1/drugresponse/analyze` | `src/pharmaml/api/routes/drugresponse.py:318` | `services/ml/client.ts:3355 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 215 | GET | `/api/v1/drugresponse/registry` | `src/pharmaml/api/routes/drugresponse.py:177` | `services/ml/client.ts:3335 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 212 | POST | `/api/v1/dta/features` | `src/pharmaml/api/routes/dta.py:214` | `services/ml/client.ts:3283 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 211 | GET | `/api/v1/dta/registry` | `src/pharmaml/api/routes/dta.py:121` | `services/ml/client.ts:3251 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 142 | POST | `/api/v1/generative/diffusion/sample` | `src/pharmaml/api/routes/generative.py:968` | `services/generative/client.ts:1053 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 141 | POST | `/api/v1/generative/diffusion/train` | `src/pharmaml/api/routes/generative.py:918` | `services/generative/client.ts:1025 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 145 | POST | `/api/v1/generative/figure` | `src/pharmaml/api/routes/generative.py:1407` | `services/generative/client.ts:755 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 140 | POST | `/api/v1/generative/gan/sample` | `src/pharmaml/api/routes/generative.py:836` | `services/generative/client.ts:996 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 139 | POST | `/api/v1/generative/gan/train` | `src/pharmaml/api/routes/generative.py:785` | `services/generative/client.ts:972 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 144 | POST | `/api/v1/generative/mcts-optimize` | `src/pharmaml/api/routes/generative.py:1258` | `services/generative/client.ts:791 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 138 | POST | `/api/v1/generative/metrics` | `src/pharmaml/api/routes/generative.py:687` | `services/generative/client.ts:536 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 132 | GET | `/api/v1/generative/objectives` | `src/pharmaml/api/routes/generative.py:238` | `services/generative/client.ts:548 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 137 | POST | `/api/v1/generative/optimize` | `src/pharmaml/api/routes/generative.py:515` | `services/generative/client.ts:671 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 133 | GET | `/api/v1/generative/priors` | `src/pharmaml/api/routes/generative.py:243` | `services/generative/client.ts:564 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 134 | GET | `/api/v1/generative/priors/{prior_id}` | `src/pharmaml/api/routes/generative.py:248` | `services/generative/client.ts:578 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 143 | POST | `/api/v1/generative/rl-optimize` | `src/pharmaml/api/routes/generative.py:1075` | `services/generative/client.ts:716 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 136 | POST | `/api/v1/generative/rnn/sample` | `src/pharmaml/api/routes/generative.py:406` | `services/generative/client.ts:635 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 135 | POST | `/api/v1/generative/rnn/train` | `src/pharmaml/api/routes/generative.py:340` | `services/generative/client.ts:608 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 4 | GET | `/api/v1/glossary` | `src/pharmaml/api/routes/glossary.py:26` | `services/glossary/client.ts:104 glossary()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 1 | GET | `/api/v1/health` | `src/pharmaml/api/routes/health.py:19` | `services/api/startup.ts:245 wireAndVerify()`<br>`services/api/startup.ts:323 checkBackendRestarted()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 5 | GET | `/api/v1/jobs` | `src/pharmaml/api/routes/jobs.py:30` | `services/jobs/client.ts:28 jobsApi()` *(indirect)*<br>`services/jobs/client.ts:29 jobsApi()` *(indirect)* | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 6 | GET | `/api/v1/jobs/{job_id}` | `src/pharmaml/api/routes/jobs.py:35` | `services/jobs/client.ts:42 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 8 | POST | `/api/v1/jobs/{job_id}/cancel` | `src/pharmaml/api/routes/jobs.py:62` | `services/jobs/client.ts:62 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 7 | GET | `/api/v1/jobs/{job_id}/result` | `src/pharmaml/api/routes/jobs.py:45` | `services/jobs/client.ts:51 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 180 | POST | `/api/v1/md/analyze` | `src/pharmaml/api/routes/md.py:702` | `services/md/client.ts:758 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 178 | GET | `/api/v1/md/catalog` | `src/pharmaml/api/routes/md.py:363` | `services/md/client.ts:664 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 189 | POST | `/api/v1/md/correlation` | `src/pharmaml/api/routes/md.py:1571` | `services/md/client.ts:635 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 183 | POST | `/api/v1/md/cv` | `src/pharmaml/api/routes/md.py:1025` | `services/md/client.ts:969 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 185 | POST | `/api/v1/md/enm` | `src/pharmaml/api/routes/md.py:1175` | `services/md/client.ts:793 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 181 | POST | `/api/v1/md/hbond` | `src/pharmaml/api/routes/md.py:746` | `services/md/client.ts:862 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 188 | POST | `/api/v1/md/load` | `src/pharmaml/api/routes/md.py:1394` | `services/md/client.ts:719 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 186 | POST | `/api/v1/md/pca` | `src/pharmaml/api/routes/md.py:1197` | `services/md/client.ts:812 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 182 | POST | `/api/v1/md/plif` | `src/pharmaml/api/routes/md.py:911` | `services/md/client.ts:907 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 187 | POST | `/api/v1/md/study` | `src/pharmaml/api/routes/md.py:1314` | `services/md/client.ts:1015 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 179 | POST | `/api/v1/md/synthetic` | `src/pharmaml/api/routes/md.py:554` | `services/md/client.ts:689 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 184 | POST | `/api/v1/md/xvg` | `src/pharmaml/api/routes/md.py:1147` | `services/md/client.ts:775 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 97 | POST | `/api/v1/ml/active-learning/import-labels` | `src/pharmaml/api/routes/ml.py:2100` | `services/ml/client.ts:4036 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 96 | POST | `/api/v1/ml/active-learning/query` | `src/pharmaml/api/routes/ml.py:1983` | `services/ml/client.ts:4012 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 98 | POST | `/api/v1/ml/active-learning/retrain` | `src/pharmaml/api/routes/ml.py:2197` | `services/ml/client.ts:4055 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 101 | POST | `/api/v1/ml/card` | `src/pharmaml/api/routes/ml.py:2715` | — | ✗ | — | ✓ | — | **BACKEND-ONLY** |
| 93 | POST | `/api/v1/ml/drift` | `src/pharmaml/api/routes/ml.py:1383` | `services/ml/client.ts:3062 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 92 | POST | `/api/v1/ml/explain` | `src/pharmaml/api/routes/ml.py:1275` | `services/ml/client.ts:2860 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 94 | POST | `/api/v1/ml/feature-selection` | `src/pharmaml/api/routes/ml.py:1508` | `services/ml/client.ts:3956 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 95 | POST | `/api/v1/ml/figure` | `src/pharmaml/api/routes/ml.py:1919` | `services/ml/client.ts:2877 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 102 | POST | `/api/v1/ml/model-card` | `src/pharmaml/api/routes/ml.py:2715` | — | ✗ | — | ✓ | — | **BACKEND-ONLY** |
| 85 | GET | `/api/v1/ml/models` | `src/pharmaml/api/routes/ml.py:241` | `services/ml/client.ts:2695 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 100 | POST | `/api/v1/ml/multitask/train` | `src/pharmaml/api/routes/ml.py:2510` | `services/ml/client.ts:3906 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 90 | POST | `/api/v1/ml/predict` | `src/pharmaml/api/routes/ml.py:993` | `services/i18n/en.ts:1165 en()` *(indirect)*<br>`services/i18n/en.ts:1567 en()` *(indirect)*<br>`services/i18n/en.ts:1608 en()` *(indirect)*<br>`services/i18n/en.ts:1638 en()` *(indirect)*<br>`services/i18n/en.ts:1667 en()` *(indirect)*<br>`services/i18n/fa.ts:1030 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1309 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1350 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1380 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1409 <module>()` *(indirect)*<br>`services/ml/client.ts:2838 mlApi()` | ✓ | ✓ | ✓ | 56 | **CONNECTED** |
| 91 | POST | `/api/v1/ml/report` | `src/pharmaml/api/routes/ml.py:1113` | `services/ml/client.ts:3925 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 89 | POST | `/api/v1/ml/train` | `src/pharmaml/api/routes/ml.py:769` | `services/ml/client.ts:2811 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 86 | GET | `/api/v1/ml/trained` | `src/pharmaml/api/routes/ml.py:270` | `services/ml/client.ts:2711 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 88 | DELETE | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:286` | `services/ml/client.ts:2740 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 87 | GET | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:278` | `services/ml/client.ts:2725 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 106 | GET | `/api/v1/ml/trained/{model_id}/card` | `src/pharmaml/api/routes/ml.py:2733` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 104 | POST | `/api/v1/ml/trained/{model_id}/card` | `src/pharmaml/api/routes/ml.py:2721` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 105 | GET | `/api/v1/ml/trained/{model_id}/model-card` | `src/pharmaml/api/routes/ml.py:2733` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 103 | POST | `/api/v1/ml/trained/{model_id}/model-card` | `src/pharmaml/api/routes/ml.py:2721` | — | ✗ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 99 | POST | `/api/v1/ml/transfer/evaluate` | `src/pharmaml/api/routes/ml.py:2284` | `services/ml/client.ts:4089 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 205 | GET | `/api/v1/model-evaluation/catalog` | `src/pharmaml/api/routes/model_evaluation.py:123` | `services/ml/client.ts:9741 modelEvaluationApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 207 | POST | `/api/v1/model-evaluation/conformal-classification` | `src/pharmaml/api/routes/model_evaluation.py:332` | `services/ml/client.ts:9777 modelEvaluationApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 206 | POST | `/api/v1/model-evaluation/conformal-regression` | `src/pharmaml/api/routes/model_evaluation.py:239` | `services/ml/client.ts:9753 modelEvaluationApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 208 | POST | `/api/v1/model-evaluation/coverage-diagnostics` | `src/pharmaml/api/routes/model_evaluation.py:419` | `services/ml/client.ts:9800 modelEvaluationApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 219 | GET | `/api/v1/mpo/registry` | `src/pharmaml/api/routes/mpo.py:86` | `services/ml/client.ts:3219 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 220 | POST | `/api/v1/mpo/score` | `src/pharmaml/api/routes/mpo.py:117` | `services/ml/client.ts:3235 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 222 | POST | `/api/v1/multiobjective/optimize` | `src/pharmaml/api/routes/multiobjective.py:398` | `services/ml/client.ts:3445 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 221 | GET | `/api/v1/multiobjective/registry` | `src/pharmaml/api/routes/multiobjective.py:220` | `services/ml/client.ts:3420 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 226 | GET | `/api/v1/multiresponse/models` | `src/pharmaml/api/routes/multiresponse.py:398` | `services/ml/client.ts:3527 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 225 | POST | `/api/v1/multiresponse/predict` | `src/pharmaml/api/routes/multiresponse.py:369` | `services/ml/client.ts:3508 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 223 | GET | `/api/v1/multiresponse/registry` | `src/pharmaml/api/routes/multiresponse.py:187` | `services/ml/client.ts:3466 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 224 | POST | `/api/v1/multiresponse/train` | `src/pharmaml/api/routes/multiresponse.py:207` | `services/ml/client.ts:3490 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 218 | POST | `/api/v1/pharmacogenomics/analyze` | `src/pharmaml/api/routes/pharmacogenomics.py:303` | `services/ml/client.ts:3398 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 217 | GET | `/api/v1/pharmacogenomics/registry` | `src/pharmaml/api/routes/pharmacogenomics.py:147` | `services/ml/client.ts:3373 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 168 | POST | `/api/v1/pkpd/bateman` | `src/pharmaml/api/routes/pkpd.py:295` | `services/pkpd/client.ts:670 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 164 | GET | `/api/v1/pkpd/catalog` | `src/pharmaml/api/routes/pkpd.py:209` | `services/pkpd/client.ts:600 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 172 | POST | `/api/v1/pkpd/ddi` | `src/pharmaml/api/routes/pkpd.py:562` | `services/pkpd/client.ts:841 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 167 | POST | `/api/v1/pkpd/iv-bolus` | `src/pharmaml/api/routes/pkpd.py:276` | `services/pkpd/client.ts:655 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 165 | POST | `/api/v1/pkpd/nca` | `src/pharmaml/api/routes/pkpd.py:234` | `services/pkpd/client.ts:618 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 177 | POST | `/api/v1/pkpd/nlme/diagnostics` | `src/pharmaml/api/routes/pkpd.py:1267` | `services/pkpd/client.ts:2178 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 176 | POST | `/api/v1/pkpd/nlme/fit` | `src/pharmaml/api/routes/pkpd.py:1203` | `services/pkpd/client.ts:2134 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 171 | POST | `/api/v1/pkpd/ode` | `src/pharmaml/api/routes/pkpd.py:408` | `services/pkpd/client.ts:728 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 170 | POST | `/api/v1/pkpd/pbpk` | `src/pharmaml/api/routes/pkpd.py:335` | `services/pkpd/client.ts:755 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 174 | POST | `/api/v1/pkpd/pd` | `src/pharmaml/api/routes/pkpd.py:918` | `services/pkpd/client.ts:775 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 175 | POST | `/api/v1/pkpd/population` | `src/pharmaml/api/routes/pkpd.py:1005` | `services/pkpd/client.ts:806 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 173 | POST | `/api/v1/pkpd/sensitivity` | `src/pharmaml/api/routes/pkpd.py:795` | `services/pkpd/client.ts:867 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 166 | POST | `/api/v1/pkpd/steady-state` | `src/pharmaml/api/routes/pkpd.py:264` | `services/pkpd/client.ts:641 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 169 | POST | `/api/v1/pkpd/superposition` | `src/pharmaml/api/routes/pkpd.py:311` | `services/pkpd/client.ts:693 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 241 | POST | `/api/v1/reinforce/evaluate` | `src/pharmaml/api/routes/reinforce.py:235` | `services/ml/unsupervised.ts:618 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 239 | GET | `/api/v1/reinforce/methods` | `src/pharmaml/api/routes/reinforce.py:154` | `services/ml/unsupervised.ts:583 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 240 | POST | `/api/v1/reinforce/train` | `src/pharmaml/api/routes/reinforce.py:214` | `services/ml/unsupervised.ts:604 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 213 | GET | `/api/v1/repurposing/registry` | `src/pharmaml/api/routes/repurposing.py:128` | `services/ml/client.ts:3299 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 214 | POST | `/api/v1/repurposing/screen` | `src/pharmaml/api/routes/repurposing.py:238` | `services/ml/client.ts:3318 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 231 | POST | `/api/v1/rsm/contour` | `src/pharmaml/api/routes/rsm.py:525` | `services/ml/client.ts:3634 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 228 | POST | `/api/v1/rsm/design` | `src/pharmaml/api/routes/rsm.py:280` | `services/ml/client.ts:3581 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 229 | POST | `/api/v1/rsm/fit` | `src/pharmaml/api/routes/rsm.py:308` | `services/ml/client.ts:3603 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 233 | GET | `/api/v1/rsm/models` | `src/pharmaml/api/routes/rsm.py:576` | `services/ml/client.ts:3664 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 232 | POST | `/api/v1/rsm/optimize` | `src/pharmaml/api/routes/rsm.py:549` | `services/ml/client.ts:3652 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 230 | POST | `/api/v1/rsm/predict` | `src/pharmaml/api/routes/rsm.py:503` | `services/ml/client.ts:3618 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 227 | GET | `/api/v1/rsm/registry` | `src/pharmaml/api/routes/rsm.py:267` | `services/ml/client.ts:3565 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 277 | GET | `/api/v1/runs` | `src/pharmaml/api/routes/runs.py:41` | `services/runs/client.ts:212 runsApi()` *(indirect)*<br>`services/runs/client.ts:212 runsApi()` *(indirect)* | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 279 | POST | `/api/v1/runs/bulk-delete` | `src/pharmaml/api/routes/runs.py:140` | `services/runs/client.ts:255 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 280 | POST | `/api/v1/runs/bulk-restore` | `src/pharmaml/api/routes/runs.py:191` | `services/runs/client.ts:264 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 283 | POST | `/api/v1/runs/compare` | `src/pharmaml/api/routes/runs.py:253` | `services/runs/client.ts:292 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 278 | GET | `/api/v1/runs/trash` | `src/pharmaml/api/routes/runs.py:132` | `services/runs/client.ts:235 runsApi()` | ✓ | — | — | 2 | **CONNECTED** |
| 281 | GET | `/api/v1/runs/{run_id}` | `src/pharmaml/api/routes/runs.py:221` | `services/runs/client.ts:225 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 282 | GET | `/api/v1/runs/{run_id}/environment-card` | `src/pharmaml/api/routes/runs.py:231` | `services/runs/client.ts:278 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 274 | GET | `/api/v1/samples` | `src/pharmaml/api/routes/samples.py:779` | `services/samples/client.ts:121 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 276 | POST | `/api/v1/samples/{sample_id}/load` | `src/pharmaml/api/routes/samples.py:848` | `services/samples/client.ts:133 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 275 | GET | `/api/v1/samples/{sample_id}/preview` | `src/pharmaml/api/routes/samples.py:807` | `services/samples/client.ts:126 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 83 | GET | `/api/v1/sampling` | `src/pharmaml/api/routes/sampling.py:84` | `services/ml/dataCleaning.ts:384 samplingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 84 | POST | `/api/v1/sampling/draw` | `src/pharmaml/api/routes/sampling.py:90` | `services/ml/dataCleaning.ts:426 samplingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 130 | POST | `/api/v1/semi-supervised/evaluate` | `src/pharmaml/api/routes/semi_supervised.py:316` | `services/ml/client.ts:3132 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 131 | POST | `/api/v1/semi-supervised/regression/train` | `src/pharmaml/api/routes/semi_supervised.py:453` | `services/ml/client.ts:3174 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 129 | POST | `/api/v1/semi-supervised/train` | `src/pharmaml/api/routes/semi_supervised.py:205` | `services/ml/client.ts:3094 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 269 | POST | `/api/v1/system/cache/cleanup` | `src/pharmaml/api/routes/system.py:923` | `services/system/client.ts:98 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 270 | GET | `/api/v1/system/compute-devices` | `src/pharmaml/api/routes/system.py:1515` | `services/system/client.ts:124 systemApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 271 | GET | `/api/v1/system/compute-scheduler` | `src/pharmaml/api/routes/system.py:1535` | `services/system/client.ts:138 systemApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 267 | GET | `/api/v1/system/diagnostics` | `src/pharmaml/api/routes/system.py:838` | `services/system/client.ts:87 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 273 | GET | `/api/v1/system/preflight` | `src/pharmaml/api/routes/system.py:1638` | `services/api/startup.ts:296 fetchPreflight()` | ✓ | — | — | 6 | **CONNECTED** |
| 268 | GET | `/api/v1/system/presets` | `src/pharmaml/api/routes/system.py:868` | `services/system/client.ts:110 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 266 | GET | `/api/v1/system/resources` | `src/pharmaml/api/routes/system.py:382` | `services/system/client.ts:75 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 272 | POST | `/api/v1/system/shutdown` | `src/pharmaml/api/routes/system.py:1600` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 236 | POST | `/api/v1/unsupervised/anomaly` | `src/pharmaml/api/routes/unsupervised.py:499` | `services/ml/unsupervised.ts:532 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 235 | POST | `/api/v1/unsupervised/cluster` | `src/pharmaml/api/routes/unsupervised.py:452` | `services/ml/unsupervised.ts:518 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 238 | POST | `/api/v1/unsupervised/figure` | `src/pharmaml/api/routes/unsupervised.py:631` | `services/ml/unsupervised.ts:568 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 234 | GET | `/api/v1/unsupervised/methods` | `src/pharmaml/api/routes/unsupervised.py:380` | `services/ml/unsupervised.ts:497 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 237 | POST | `/api/v1/unsupervised/pca` | `src/pharmaml/api/routes/unsupervised.py:573` | `services/ml/unsupervised.ts:550 unsupervisedApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 190 | GET | `/api/v1/visualization/catalog` | `src/pharmaml/api/routes/visualization.py:261` | `services/visualization/client.ts:487 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 192 | POST | `/api/v1/visualization/chem` | `src/pharmaml/api/routes/visualization.py:597` | `services/visualization/client.ts:553 vizApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 193 | POST | `/api/v1/visualization/concentration-profile` | `src/pharmaml/api/routes/visualization.py:744` | `services/visualization/client.ts:576 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 194 | POST | `/api/v1/visualization/dose-accumulation` | `src/pharmaml/api/routes/visualization.py:770` | `services/visualization/client.ts:603 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 196 | POST | `/api/v1/visualization/interactive` | `src/pharmaml/api/routes/visualization.py:940` | `services/visualization/client.ts:665 vizApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 195 | POST | `/api/v1/visualization/md-series` | `src/pharmaml/api/routes/visualization.py:809` | `services/md/client.ts:1045 mdApi()`<br>`services/visualization/client.ts:629 vizApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 198 | POST | `/api/v1/visualization/report` | `src/pharmaml/api/routes/visualization.py:1240` | `services/visualization/client.ts:731 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 191 | POST | `/api/v1/visualization/stat` | `src/pharmaml/api/routes/visualization.py:427` | `features/datasets/DatasetsPage.tsx:1728 DatasetsPage()`<br>`services/visualization/client.ts:522 vizApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 197 | POST | `/api/v1/visualization/table` | `src/pharmaml/api/routes/visualization.py:1101` | `features/datasets/DatasetsPage.tsx:1459 DatasetsPage()`<br>`features/dl/DLPage.tsx:1980 DLPage()`<br>`features/ml/MLPage.tsx:3500 MLPage()`<br>`services/docking/client.ts:1289 dockingApi()`<br>`services/generative/client.ts:939 generativeApi()`<br>`services/md/client.ts:1078 mdApi()`<br>`services/pkpd/client.ts:998 pkpdApi()`<br>`services/visualization/client.ts:698 vizApi()` | ✓ | ✓ | ✓ | 40 | **CONNECTED** |
| 246 | POST | `/api/v1/workflow/assets` | `src/pharmaml/api/routes/workflow.py:381` | `services/ml/client.ts:3853 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 256 | POST | `/api/v1/workflow/compare` | `src/pharmaml/api/routes/workflow.py:815` | `services/ml/client.ts:3820 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 245 | POST | `/api/v1/workflow/preflight` | `src/pharmaml/api/routes/workflow.py:367` | `services/ml/client.ts:3837 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 251 | POST | `/api/v1/workflow/run` | `src/pharmaml/api/routes/workflow.py:508` | `services/ml/client.ts:3752 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 252 | POST | `/api/v1/workflow/run-batch` | `src/pharmaml/api/routes/workflow.py:613` | `services/ml/client.ts:3766 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 253 | GET | `/api/v1/workflow/runs` | `src/pharmaml/api/routes/workflow.py:747` | `services/ml/client.ts:3779 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 254 | GET | `/api/v1/workflow/runs/{run_id}` | `src/pharmaml/api/routes/workflow.py:783` | `services/ml/client.ts:3793 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 255 | GET | `/api/v1/workflow/runs/{run_id}/inspect` | `src/pharmaml/api/routes/workflow.py:797` | `services/ml/client.ts:3806 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 257 | POST | `/api/v1/workflow/runs/{run_id}/replay` | `src/pharmaml/api/routes/workflow.py:840` | — | ✗ | — | ✓ | — | **BACKEND-ONLY** |
| 248 | GET | `/api/v1/workflow/specs` | `src/pharmaml/api/routes/workflow.py:461` | `services/ml/client.ts:3876 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 247 | POST | `/api/v1/workflow/specs` | `src/pharmaml/api/routes/workflow.py:417` | `services/ml/client.ts:3868 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 250 | DELETE | `/api/v1/workflow/specs/{spec_id}` | `src/pharmaml/api/routes/workflow.py:494` | `services/ml/client.ts:3888 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 249 | GET | `/api/v1/workflow/specs/{spec_id}` | `src/pharmaml/api/routes/workflow.py:480` | `services/ml/client.ts:3881 mlApi()` | ✓ | ✓ | ✓ | 53 | **CONNECTED** |
| 242 | GET | `/api/v1/workflow/steps` | `src/pharmaml/api/routes/workflow.py:289` | `services/ml/client.ts:3704 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 243 | GET | `/api/v1/workflow/templates` | `src/pharmaml/api/routes/workflow.py:341` | `services/ml/client.ts:3717 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |
| 244 | POST | `/api/v1/workflow/validate` | `src/pharmaml/api/routes/workflow.py:348` | `services/ml/client.ts:3732 mlApi()` | ✓ | — | ✓ | 53 | **CONNECTED** |

## 4. BACKEND-ONLY lanes (no frontend REST caller — classified)

These lanes ship in the backend contract (schema + api tests)
without a SPA call site. Every one is classified below with its
reason — recorded honestly, never laundered as "connected". A
lane missing from the classification table renders as
**UNCLASSIFIED** (the check gate fails on it).

| Method | Path | Backend anchor | Why it has no SPA caller |
| --- | --- | --- | --- |
| POST | `/api/v1/datasets/{dataset_id}/dataset-card` | `src/pharmaml/api/routes/datasets.py:1558` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/datasets/{dataset_id}/card` | `src/pharmaml/api/routes/datasets.py:1558` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| GET | `/api/v1/datasets/{dataset_id}/dataset-card` | `src/pharmaml/api/routes/datasets.py:1569` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| GET | `/api/v1/datasets/{dataset_id}/card` | `src/pharmaml/api/routes/datasets.py:1569` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/datasets/dataset-card` | `src/pharmaml/api/routes/datasets.py:1585` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/datasets/card` | `src/pharmaml/api/routes/datasets.py:1585` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/ml/card` | `src/pharmaml/api/routes/ml.py:2715` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/ml/model-card` | `src/pharmaml/api/routes/ml.py:2715` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/ml/trained/{model_id}/model-card` | `src/pharmaml/api/routes/ml.py:2721` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/ml/trained/{model_id}/card` | `src/pharmaml/api/routes/ml.py:2721` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| GET | `/api/v1/ml/trained/{model_id}/model-card` | `src/pharmaml/api/routes/ml.py:2733` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| GET | `/api/v1/ml/trained/{model_id}/card` | `src/pharmaml/api/routes/ml.py:2733` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/workflow/runs/{run_id}/replay` | `src/pharmaml/api/routes/workflow.py:840` | **UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS** |
| POST | `/api/v1/system/shutdown` | `src/pharmaml/api/routes/system.py:1600` | desktop-host lifecycle: the Tauri sidecar supervisor requests the graceful backend stop on app close/restart (src-tauri/src/backend_manager.rs); not a SPA workflow action |

## 5. CONTRACT-GAP lanes

None — every operation with a frontend caller carries its
generated-type pins (operationId + schemas in `api.d.ts`).

## 6. Frontend orphan call sites

None — every parsed frontend API call resolves to a live backend
route (HTTP or WebSocket).

## 7. UI consumer map (the clients and their importers)

| Client module | Importing feature/hook modules |
| --- | --- |
| `services/ml/client.ts` | `components/evaluation/CalibrationChart.tsx`, `components/evaluation/ClassMetricsTable.tsx`, `components/evaluation/ConfusionChart.tsx`, `components/evaluation/EvalRowInspector.tsx`, `components/evaluation/EvaluationCharts.tsx`, `components/evaluation/ParityChart.tsx`, `components/evaluation/PrCurveChart.tsx`, `components/evaluation/QqPlotChart.tsx`, `components/evaluation/ResidualHistogramChart.tsx`, `components/evaluation/RocCurveChart.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/evaluation/__tests__/EvaluationCharts.test.tsx`, `components/evaluation/exportRows.ts`, `components/explainability/ShapResultViews.tsx`, `components/registry/ModelRegistry.tsx`, `components/registry/__tests__/ModelRegistry.i18n.test.tsx`, `components/registry/__tests__/ModelRegistry.report.test.tsx`, `components/registry/__tests__/ModelRegistry.test.tsx`, `features/datasets/ActiveLearningPanel.tsx`, `features/datasets/MultitaskPanel.tsx`, `features/datasets/TransferPanel.tsx`, `features/dl/DLPage.tsx`, `features/ml/AdCatalogLane.tsx`, `features/ml/AdmetProfileLane.tsx`, `features/ml/AlgorithmHyperparametersLane.tsx`, `features/ml/CompareApplicabilityLane.tsx`, `features/ml/DrugResponseLane.tsx`, `features/ml/DtaLane.tsx`, `features/ml/ExperimentalDesignExportLane.tsx`, `features/ml/ExplainabilityMultiresponseLane.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/MLPageHelperViews.tsx`, `features/ml/MultiobjectiveLane.tsx`, `features/ml/PharmacogenomicsLane.tsx`, `features/ml/RepurposingLane.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/ml/TrainEvaluateLane.tsx`, `features/ml/WorkflowSemiSupervisedLane.tsx`, `features/ml/__tests__/MLAdMethodCatalog.i18n.test.tsx`, `features/ml/__tests__/MLExplainability.i18n.test.tsx`, `features/ml/__tests__/MLFeatureSelection.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `features/ml/mlPageParsers.ts`, `features/ml/mlPageStageResult.ts`, `services/dl/client.ts`, `services/ml/__tests__/ad-distance-box.test.ts`, `services/ml/__tests__/drift.test.ts`, `services/ml/__tests__/model-evaluation.test.ts`, `services/ml/__tests__/registry.test.ts`, `services/ml/__tests__/train-split.test.ts`, `services/ml/__tests__/workflow-inspect-compare.test.ts` |
| `services/ml/algorithmCatalog.ts` | `features/ml/AlgorithmCatalogLane.tsx`, `features/ml/__tests__/AlgorithmCatalogLane.test.tsx`, `features/ml/__tests__/MLAlgorithmCatalog.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/amr/client.ts` | `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/AmrEpidemiologyLane.i18n.test.tsx`, `features/bacteriology/__tests__/AmrGenomics.i18n.test.tsx`, `features/bacteriology/__tests__/AmrIsolatesLane.i18n.test.tsx`, `features/bacteriology/__tests__/AmrMl.i18n.test.tsx`, `features/bacteriology/__tests__/AmrOrganisms.i18n.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.backendLanes.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.genomeUpload.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.workspaceAudit.test.tsx` |
| `services/artifacts/client.ts` | `components/artifacts/WorkflowArtifactsCard.tsx`, `components/charts/FigureFamilyLane.tsx`, `components/registry/ModelRegistry.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `components/workflow/__tests__/StageVisualizationDownload.serializers.test.tsx`, `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/AmrGenomics.i18n.test.tsx`, `features/bacteriology/__tests__/AmrMl.i18n.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsExport.i18n.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionPage.test.tsx`, `features/introduction/__tests__/IntroductionTail.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/ml/TrainEvaluateLane.tsx`, `features/ml/mlPageStageResult.ts`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/InteractiveFigureLane.test.tsx`, `features/visualization/__tests__/StageDExplanationsAndWidth.test.tsx`, `features/visualization/__tests__/StatMatrixKinds.test.tsx`, `features/visualization/__tests__/VisualizationPage.comparison.test.tsx`, `features/visualization/__tests__/VisualizationPage.test.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `features/visualization/__tests__/VizInspect.i18n.test.tsx`, `services/amr/client.ts`, `services/artifacts/__tests__/download.bin-defect.test.ts`, `services/artifacts/__tests__/download.test.ts`, `services/artifacts/download.ts`, `services/database/client.ts`, `services/dl/client.ts`, `services/docking/client.ts`, `services/generative/client.ts`, `services/md/client.ts`, `services/ml/client.ts`, `services/ml/unsupervised.ts`, `services/pkpd/client.ts`, `services/visualization/client.ts` |
| `services/dl/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/docking/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/generative/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/pkpd/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `features/datasets/DatasetsPage.tsx` | `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx` |
| `services/audit/client.ts` | `components/system/AuditTrailCard.tsx`, `services/audit/__tests__/audit-client.test.ts` |
| `services/capabilities/client.ts` | `components/system/CapabilityCensusCard.tsx`, `services/capabilities/__tests__/capabilities-client.test.ts` |
| `services/chemistry/client.ts` | `components/evaluation/EvalRowInspector.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/DescriptorCatalogPanel.tsx`, `features/datasets/SarPanel.tsx`, `features/datasets/ScaffoldNetworkPanel.tsx`, `features/datasets/SimilarityPanel.tsx`, `features/datasets/__tests__/DatasetsDescriptorGeneration.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `services/chemistry/__tests__/sa-score-client.test.ts` |
| `services/ml/dataCleaning.ts` | `features/ml/CleaningSamplingLane.tsx`, `features/ml/__tests__/CleaningSamplingLane.test.tsx`, `features/ml/__tests__/MLCleaningSampling.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/database/client.ts` | `components/system/DatabasePreferences.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionTail.i18n.test.tsx` |
| `services/datasets/client.ts` | `features/datasets/ActiveLearningPanel.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/MultitaskPanel.tsx`, `features/datasets/TransferPanel.tsx`, `features/datasets/__tests__/ActiveLearningPanel.test.tsx`, `features/datasets/__tests__/DatasetsClean.i18n.test.tsx`, `features/datasets/__tests__/DatasetsDescriptorGeneration.i18n.test.tsx`, `features/datasets/__tests__/DatasetsExport.i18n.test.tsx`, `features/datasets/__tests__/DatasetsFeatureSelection.i18n.test.tsx`, `features/datasets/__tests__/DatasetsImport.i18n.test.tsx`, `features/datasets/__tests__/DatasetsInspect.i18n.test.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/DatasetsSplitLeakageAudit.i18n.test.tsx`, `features/datasets/__tests__/DatasetsTail.i18n.test.tsx`, `features/datasets/__tests__/DatasetsValidate.i18n.test.tsx`, `features/datasets/__tests__/DatasetsVisualize.i18n.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/__tests__/DLArchitecture.i18n.test.tsx`, `features/dl/__tests__/DLAutoencoder.i18n.test.tsx`, `features/dl/__tests__/DLConfigureModel.i18n.test.tsx`, `features/dl/__tests__/DLConfigureTraining.i18n.test.tsx`, `features/dl/__tests__/DLEvaluate.i18n.test.tsx`, `features/dl/__tests__/DLExplainMolecularCnnAeAria.i18n.test.tsx`, `features/dl/__tests__/DLExportEfficiencyGnnAria.i18n.test.tsx`, `features/dl/__tests__/DLExportOneClick.test.tsx`, `features/dl/__tests__/DLGnn.i18n.test.tsx`, `features/dl/__tests__/DLMonitor.i18n.test.tsx`, `features/dl/__tests__/DLMpnn.i18n.test.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/DLPreprocess.i18n.test.tsx`, `features/dl/__tests__/DLSaveCheckpoint.i18n.test.tsx`, `features/dl/__tests__/DLSelectDataset.i18n.test.tsx`, `features/dl/__tests__/DLSequence.i18n.test.tsx`, `features/dl/__tests__/DLTrain.i18n.test.tsx`, `features/dl/__tests__/DLTransformerTuneAria.i18n.test.tsx`, `features/dl/__tests__/DLValidate.i18n.test.tsx`, `features/dl/__tests__/DLVisualize.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativePagePlumbing.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/ml/DatasetSelectionLane.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/PreprocessSplitLane.tsx`, `features/ml/TrainEvaluateLane.tsx`, `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdSpaceRequestLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/FeatureSelectionLane.test.tsx`, `features/ml/__tests__/MLAdmet.i18n.test.tsx`, `features/ml/__tests__/MLAdmetDtaAria.i18n.test.tsx`, `features/ml/__tests__/MLAlgorithm.i18n.test.tsx`, `features/ml/__tests__/MLApplicabilityDomain.i18n.test.tsx`, `features/ml/__tests__/MLApplicabilityDomainAria.i18n.test.tsx`, `features/ml/__tests__/MLCompare.i18n.test.tsx`, `features/ml/__tests__/MLConformalAria.i18n.test.tsx`, `features/ml/__tests__/MLDrugResponse.i18n.test.tsx`, `features/ml/__tests__/MLDta.i18n.test.tsx`, `features/ml/__tests__/MLEvaluate.i18n.test.tsx`, `features/ml/__tests__/MLEvaluateCapabilityGate.test.tsx`, `features/ml/__tests__/MLExperimentalDesign.i18n.test.tsx`, `features/ml/__tests__/MLExperimentalDesignAria.i18n.test.tsx`, `features/ml/__tests__/MLExplainability.i18n.test.tsx`, `features/ml/__tests__/MLExport.i18n.test.tsx`, `features/ml/__tests__/MLFeatureSelection.i18n.test.tsx`, `features/ml/__tests__/MLHyperparameters.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx`, `features/ml/__tests__/MLMultiobjective.i18n.test.tsx`, `features/ml/__tests__/MLMultiobjectiveAria.i18n.test.tsx`, `features/ml/__tests__/MLMultiresponse.i18n.test.tsx`, `features/ml/__tests__/MLMultiresponseAria.i18n.test.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/MLPharmacogenomics.i18n.test.tsx`, `features/ml/__tests__/MLRepurposing.i18n.test.tsx`, `features/ml/__tests__/MLResidualAria.i18n.test.tsx`, `features/ml/__tests__/MLSelectDataset.i18n.test.tsx`, `features/ml/__tests__/MLSemiSupervised.i18n.test.tsx`, `features/ml/__tests__/MLSemiSupervisedRegressionAria.i18n.test.tsx`, `features/ml/__tests__/MLSplitCV.i18n.test.tsx`, `features/ml/__tests__/MLTargetFeatures.i18n.test.tsx`, `features/ml/__tests__/MLTrain.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervised.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervisedAria.i18n.test.tsx`, `features/ml/__tests__/MLWorkflowBuilder.i18n.test.tsx`, `features/ml/__tests__/MLWorkflowBuilderAria.i18n.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `features/ml/__tests__/SemiSupervisedRegressionLane.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/DatasetBridgeLane.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/DatasetColumnBridge.test.tsx`, `features/visualization/__tests__/StatDatasetLane.test.tsx`, `features/visualization/__tests__/VizVariables.i18n.test.tsx`, `services/datasets/__tests__/client.test.ts`, `services/ml/client.ts` |
| `services/quality/client.ts` | `components/quality/DataQualityCard.tsx`, `services/quality/__tests__/types.test.ts` |
| `services/ml/distributions.ts` | `features/ml/DistributionsLane.tsx`, `features/ml/__tests__/DistributionsLane.test.tsx`, `features/ml/__tests__/MLDistributions.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/i18n/en.ts` | `app/StartupGate.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/i18n/fa.ts`, `services/i18n/index.ts` |
| `services/i18n/fa.ts` | `app/StartupGate.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/i18n/fa.ts`, `services/i18n/index.ts` |
| `services/glossary/client.ts` | `components/help/HelpTerm.tsx`, `services/glossary/__tests__/glossary-client.test.ts` |
| `services/api/startup.ts` | `app/StartupGate.tsx`, `app/__tests__/App.test.tsx`, `app/__tests__/StartupGate.test.tsx`, `components/settings/SettingsPanel.tsx`, `services/api/__tests__/startup.test.ts`, `services/artifacts/download.ts` |
| `services/jobs/client.ts` | `components/system/JobCenterCard.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPageHelperViews.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `hooks/useJobTracking.ts`, `services/jobs/tracker.ts` |
| `services/md/client.ts` | `features/md/MDPage.tsx`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts` |
| `services/ml/unsupervised.ts` | `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/MLReinforcement.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervised.i18n.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx` |
| `services/runs/client.ts` | `components/runs/RunLineage.tsx`, `services/runs/__tests__/client.test.ts` |
| `services/samples/client.ts` | `components/demo/DemoDataSection.tsx`, `components/demo/__tests__/DemoDataSection.i18n.test.tsx`, `components/demo/__tests__/DemoDataSection.test.tsx` |
| `services/system/client.ts` | `components/settings/SettingsPanel.tsx`, `components/system/DiagnosticsCard.tsx`, `components/system/ResourceMonitor.tsx`, `components/system/__tests__/DiagnosticsCard.i18n.test.tsx`, `components/system/__tests__/DiagnosticsCard.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/ml/MLPage.tsx`, `services/system/__tests__/client.test.ts`, `services/system/__tests__/diagnostics.test.ts` |
| `services/visualization/client.ts` | `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/visualization/__tests__/client.test.ts` |
| `features/dl/DLPage.tsx` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/dlStageNav.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/mlStageNav.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts`, `services/visualization/__tests__/client.test.ts` |
| `features/ml/MLPage.tsx` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/dlStageNav.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/mlStageNav.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts`, `services/visualization/__tests__/client.test.ts` |

## 8. Reproduction

```bash
cd pharma-ml-toolkit
python tools/connection_audit.py --report   # regenerate this file
python tools/connection_audit.py --check    # CI-style gate (exit 1 on red lanes)
```

Generated at HEAD `a16872ba` — round 424 (the 217th recorded run).
