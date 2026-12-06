# BACKEND-TO-FRONTEND CONNECTION AUDIT — round 424 (the 217th recorded run)

Executed on the standing directive: *"thoroughly check the connection of
backend to frontend codes one by one (ignore previous reports and do the
entire check from the beginning)"*. Every row in this report is derived
from LIVE evidence produced by `tools/connection_audit.py` at HEAD
`62c1f4c0` — the real app assembled in-memory, the committed contract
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
   236 live operations: the backend anchor, the frontend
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
| Live OpenAPI paths | 229 | measured |
| Live HTTP operations (method × path) | 236 | measured |
| Live schema components | 171 | measured |
| Frontend API call sites | 269 | parsed |
| Committed contract == live schema | YES | VERIFIED |
| Operations CONNECTED (caller + type pins) | 236 | see §3 |
| Operations BACKEND-ONLY (no frontend caller) | 0 | classified §5 |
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
| 177 | GET | `/api/v1/admet/endpoints` | `src/pharmaml/api/routes/admet.py:98` | `services/ml/client.ts:2823 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 178 | POST | `/api/v1/admet/score` | `src/pharmaml/api/routes/admet.py:135` | `services/ml/client.ts:2838 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 32 | GET | `/api/v1/algorithms` | `src/pharmaml/api/routes/algorithms.py:43` | `services/ml/algorithmCatalog.ts:130 algorithmsApi()`<br>`services/ml/algorithmCatalog.ts:133 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 33 | GET | `/api/v1/algorithms/search` | `src/pharmaml/api/routes/algorithms.py:56` | `services/ml/algorithmCatalog.ts:176 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 34 | GET | `/api/v1/algorithms/{name}` | `src/pharmaml/api/routes/algorithms.py:70` | `services/ml/algorithmCatalog.ts:168 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 9 | GET | `/api/v1/amr` | `src/pharmaml/api/routes/amr.py:308` | `services/amr/client.ts:952 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 22 | POST | `/api/v1/amr/antibiogram` | `src/pharmaml/api/routes/amr.py:688` | `services/amr/client.ts:1089 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 12 | GET | `/api/v1/amr/antibiotics` | `src/pharmaml/api/routes/amr.py:344` | `services/amr/client.ts:971 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 17 | POST | `/api/v1/amr/ast/interpret` | `src/pharmaml/api/routes/amr.py:465` | `services/amr/client.ts:1031 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 16 | GET | `/api/v1/amr/breakpoints/providers` | `src/pharmaml/api/routes/amr.py:451` | `services/amr/client.ts:990 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 28 | POST | `/api/v1/amr/export/report` | `src/pharmaml/api/routes/amr.py:1013` | `services/amr/client.ts:1100 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 27 | POST | `/api/v1/amr/figures/{family}` | `src/pharmaml/api/routes/amr.py:960` | `services/amr/client.ts:1215 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 21 | GET | `/api/v1/amr/genomes/uploads` | `src/pharmaml/api/routes/amr.py:662` | `services/amr/client.ts:1188 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 19 | POST | `/api/v1/amr/genomics/import` | `src/pharmaml/api/routes/amr.py:570` | `services/amr/client.ts:1059 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 14 | GET | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:384` | `services/amr/client.ts:979 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 13 | POST | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:355` | `services/amr/client.ts:998 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 15 | POST | `/api/v1/amr/isolates/demo-cohort` | `src/pharmaml/api/routes/amr.py:391` | `services/amr/client.ts:1011 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 20 | POST | `/api/v1/amr/isolates/{isolate_id}/genomes/upload` | `src/pharmaml/api/routes/amr.py:611` | `services/amr/client.ts:1177 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 25 | POST | `/api/v1/amr/ml/cohort` | `src/pharmaml/api/routes/amr.py:747` | `services/amr/client.ts:1128 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 24 | GET | `/api/v1/amr/ml/tasks` | `src/pharmaml/api/routes/amr.py:731` | `services/amr/client.ts:1116 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 26 | POST | `/api/v1/amr/ml/train` | `src/pharmaml/api/routes/amr.py:769` | `services/amr/client.ts:1140 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 10 | GET | `/api/v1/amr/organisms` | `src/pharmaml/api/routes/amr.py:318` | `services/amr/client.ts:955 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 11 | GET | `/api/v1/amr/organisms/{tax_id}` | `src/pharmaml/api/routes/amr.py:336` | `services/amr/client.ts:967 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 18 | POST | `/api/v1/amr/resistance/classify` | `src/pharmaml/api/routes/amr.py:537` | `services/amr/client.ts:1037 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 23 | POST | `/api/v1/amr/surveillance/import` | `src/pharmaml/api/routes/amr.py:714` | `services/amr/client.ts:1110 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 30 | POST | `/api/v1/amr/taxonomy/import` | `src/pharmaml/api/routes/amr.py:1088` | `services/amr/client.ts:1151 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 31 | GET | `/api/v1/amr/taxonomy/imports` | `src/pharmaml/api/routes/amr.py:1130` | `services/amr/client.ts:1159 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 29 | GET | `/api/v1/amr/workspace-audit` | `src/pharmaml/api/routes/amr.py:1074` | `services/amr/client.ts:1142 amrApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 170 | POST | `/api/v1/applicability-domain/analyze` | `src/pharmaml/api/routes/applicability_domain.py:277` | `services/ml/client.ts:2584 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 168 | GET | `/api/v1/applicability-domain/catalog` | `src/pharmaml/api/routes/applicability_domain.py:110` | `services/ml/client.ts:3461 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 172 | POST | `/api/v1/applicability-domain/domain-box` | `src/pharmaml/api/routes/applicability_domain.py:508` | `services/ml/client.ts:2661 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 169 | POST | `/api/v1/applicability-domain/knn` | `src/pharmaml/api/routes/applicability_domain.py:164` | `services/ml/client.ts:2642 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 171 | POST | `/api/v1/applicability-domain/leverage-williams` | `src/pharmaml/api/routes/applicability_domain.py:434` | `services/ml/client.ts:2615 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 83 | GET | `/api/v1/artifacts` | `src/pharmaml/api/routes/artifacts.py:360` | `services/artifacts/client.ts:204 artifactsApi()` | ✓ | ✓ | ✓ | 31 | **CONNECTED** |
| 80 | POST | `/api/v1/artifacts/figure` | `src/pharmaml/api/routes/artifacts.py:331` | `services/dl/client.ts:956 dlApi()`<br>`services/docking/client.ts:1147 dockingApi()`<br>`services/generative/client.ts:819 generativeApi()`<br>`services/generative/client.ts:872 generativeApi()`<br>`services/pkpd/client.ts:910 pkpdApi()`<br>`services/pkpd/client.ts:959 pkpdApi()` | ✓ | ✓ | ✓ | 19 | **CONNECTED** |
| 82 | POST | `/api/v1/artifacts/model` | `src/pharmaml/api/routes/artifacts.py:349` | `services/dl/client.ts:983 dlApi()`<br>`services/ml/client.ts:2463 mlApi()`<br>`services/ml/client.ts:3146 mlApi()`<br>`services/ml/client.ts:3288 mlApi()` | ✓ | — | ✓ | 36 | **CONNECTED** |
| 81 | POST | `/api/v1/artifacts/table` | `src/pharmaml/api/routes/artifacts.py:340` | `features/datasets/DatasetsPage.tsx:1655 DatasetsPage()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 84 | GET | `/api/v1/artifacts/workflow-summary` | `src/pharmaml/api/routes/artifacts.py:395` | `services/artifacts/client.ts:220 artifactsApi()` | ✓ | — | ✓ | 31 | **CONNECTED** |
| 87 | DELETE | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:477` | `services/artifacts/client.ts:259 artifactsApi()` | ✓ | ✓ | ✓ | 31 | **CONNECTED** |
| 85 | GET | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:407` | `services/artifacts/client.ts:251 artifactsApi()` | ✓ | ✓ | ✓ | 31 | **CONNECTED** |
| 86 | GET | `/api/v1/artifacts/{artifact_id}/download` | `src/pharmaml/api/routes/artifacts.py:431` | `services/artifacts/client.ts:278 artifactsApi()` | ✓ | ✓ | ✓ | 31 | **CONNECTED** |
| 236 | GET | `/api/v1/audit` | `src/pharmaml/api/routes/audit.py:25` | `services/audit/client.ts:112 auditApi()` *(indirect)*<br>`services/audit/client.ts:113 auditApi()` *(indirect)* | ✓ | — | ✓ | 2 | **CONNECTED** |
| 2 | GET | `/api/v1/capabilities` | `src/pharmaml/api/routes/capabilities.py:18` | `services/capabilities/client.ts:175 capabilities()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 3 | GET | `/api/v1/capabilities/{capability_id}` | `src/pharmaml/api/routes/capabilities.py:42` | `services/capabilities/client.ts:221 capability()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 35 | GET | `/api/v1/chemistry/descriptor-catalog` | `src/pharmaml/api/routes/chemistry.py:644` | `services/chemistry/client.ts:780 catalogApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 36 | POST | `/api/v1/chemistry/descriptor-estimate` | `src/pharmaml/api/routes/chemistry.py:659` | `services/chemistry/client.ts:788 catalogApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 37 | POST | `/api/v1/chemistry/descriptors` | `src/pharmaml/api/routes/chemistry.py:666` | `services/chemistry/client.ts:289 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 41 | POST | `/api/v1/chemistry/feature-frames/register` | `src/pharmaml/api/routes/chemistry.py:1087` | `services/chemistry/client.ts:425 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 38 | POST | `/api/v1/chemistry/fingerprints` | `src/pharmaml/api/routes/chemistry.py:693` | `services/chemistry/client.ts:316 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 40 | POST | `/api/v1/chemistry/frames/register` | `src/pharmaml/api/routes/chemistry.py:788` | `services/chemistry/client.ts:384 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 42 | POST | `/api/v1/chemistry/sa-score` | `src/pharmaml/api/routes/chemistry.py:1221` | `services/chemistry/client.ts:866 saScoreApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 39 | POST | `/api/v1/chemistry/standardize` | `src/pharmaml/api/routes/chemistry.py:726` | `services/chemistry/client.ts:346 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 63 | GET | `/api/v1/cleaning` | `src/pharmaml/api/routes/cleaning.py:147` | `services/ml/dataCleaning.ts:282 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 65 | POST | `/api/v1/cleaning/apply` | `src/pharmaml/api/routes/cleaning.py:166` | `services/ml/dataCleaning.ts:328 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 67 | GET | `/api/v1/cleaning/derived` | `src/pharmaml/api/routes/cleaning.py:211` | `services/ml/dataCleaning.ts:358 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 64 | POST | `/api/v1/cleaning/preview` | `src/pharmaml/api/routes/cleaning.py:153` | `services/ml/dataCleaning.ts:310 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 66 | POST | `/api/v1/cleaning/undo` | `src/pharmaml/api/routes/cleaning.py:198` | `services/ml/dataCleaning.ts:349 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 213 | GET | `/api/v1/database` | `src/pharmaml/api/routes/database.py:71` | `services/database/client.ts:217 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 219 | POST | `/api/v1/database/backup` | `src/pharmaml/api/routes/database.py:150` | `services/database/client.ts:234 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 214 | GET | `/api/v1/database/jobs` | `src/pharmaml/api/routes/database.py:90` | `services/database/client.ts:223 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 215 | GET | `/api/v1/database/preferences` | `src/pharmaml/api/routes/database.py:104` | `services/database/client.ts:260 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 218 | DELETE | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:140` | `services/database/client.ts:304 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 216 | GET | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:110` | `services/database/client.ts:272 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 217 | PUT | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:123` | `services/database/client.ts:284 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 220 | POST | `/api/v1/database/restore` | `src/pharmaml/api/routes/database.py:172` | `services/database/client.ts:247 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 44 | GET | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:574` | `services/datasets/client.ts:300 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 43 | POST | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:509` | `services/datasets/client.ts:282 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 46 | POST | `/api/v1/datasets/bulk-delete` | `src/pharmaml/api/routes/datasets.py:658` | `services/datasets/client.ts:388 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 47 | POST | `/api/v1/datasets/bulk-restore` | `src/pharmaml/api/routes/datasets.py:718` | `services/datasets/client.ts:403 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 45 | GET | `/api/v1/datasets/trash` | `src/pharmaml/api/routes/datasets.py:650` | `services/datasets/client.ts:360 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 52 | DELETE | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:843` | `services/datasets/client.ts:353 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 48 | GET | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:750` | `services/datasets/client.ts:314 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 51 | GET | `/api/v1/datasets/{dataset_id}/column/{column}` | `src/pharmaml/api/routes/datasets.py:802` | `services/datasets/client.ts:345 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 49 | GET | `/api/v1/datasets/{dataset_id}/dependencies` | `src/pharmaml/api/routes/datasets.py:759` | `services/datasets/client.ts:372 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 56 | POST | `/api/v1/datasets/{dataset_id}/endpoint` | `src/pharmaml/api/routes/datasets.py:1046` | `services/datasets/client.ts:457 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 50 | GET | `/api/v1/datasets/{dataset_id}/preview` | `src/pharmaml/api/routes/datasets.py:776` | `services/datasets/client.ts:326 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 53 | POST | `/api/v1/datasets/{dataset_id}/profile` | `src/pharmaml/api/routes/datasets.py:851` | `services/datasets/client.ts:415 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 54 | POST | `/api/v1/datasets/{dataset_id}/quality` | `src/pharmaml/api/routes/datasets.py:872` | `services/quality/client.ts:50 qualityApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 55 | POST | `/api/v1/datasets/{dataset_id}/split` | `src/pharmaml/api/routes/datasets.py:911` | `services/datasets/client.ts:427 datasetsApi()` | ✓ | ✓ | ✓ | 25 | **CONNECTED** |
| 57 | GET | `/api/v1/distributions` | `src/pharmaml/api/routes/distributions.py:98` | `services/ml/distributions.ts:152 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 62 | POST | `/api/v1/distributions/diagnostics` | `src/pharmaml/api/routes/distributions.py:137` | `services/ml/distributions.ts:270 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 58 | POST | `/api/v1/distributions/evaluate` | `src/pharmaml/api/routes/distributions.py:104` | `services/ml/distributions.ts:188 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 59 | POST | `/api/v1/distributions/quantiles` | `src/pharmaml/api/routes/distributions.py:113` | `services/ml/distributions.ts:212 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 60 | POST | `/api/v1/distributions/sample` | `src/pharmaml/api/routes/distributions.py:119` | `services/ml/distributions.ts:229 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 61 | POST | `/api/v1/distributions/summary` | `src/pharmaml/api/routes/distributions.py:131` | `services/ml/distributions.ts:248 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 95 | POST | `/api/v1/dl/autoencoder-encode` | `src/pharmaml/api/routes/dl.py:1376` | `services/dl/client.ts:1129 dlApi()`<br>`services/dl/client.ts:2385 parseAutoencoderTrainResult()` *(indirect)* | ✓ | — | ✓ | 9 | **CONNECTED** |
| 94 | POST | `/api/v1/dl/autoencoder-train` | `src/pharmaml/api/routes/dl.py:1327` | `services/dl/client.ts:1095 dlApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 93 | POST | `/api/v1/dl/cnn-predict` | `src/pharmaml/api/routes/dl.py:1220` | `features/dl/DLPage.tsx:4522 DLPage()` *(indirect)*<br>`services/dl/client.ts:1065 dlApi()` | ✓ | — | ✓ | 20 | **CONNECTED** |
| 92 | POST | `/api/v1/dl/cnn-train` | `src/pharmaml/api/routes/dl.py:1130` | `services/dl/client.ts:1032 dlApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 97 | POST | `/api/v1/dl/efficiency` | `src/pharmaml/api/routes/dl.py:1686` | `services/dl/client.ts:827 dlApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 96 | POST | `/api/v1/dl/gnn-explain` | `src/pharmaml/api/routes/dl.py:1485` | `features/dl/DLPage.tsx:3894 DLPage()` *(indirect)*<br>`services/dl/client.ts:804 dlApi()` | ✓ | ✓ | ✓ | 20 | **CONNECTED** |
| 91 | POST | `/api/v1/dl/gnn-predict` | `src/pharmaml/api/routes/dl.py:991` | `features/dl/DLPage.tsx:3799 DLPage()` *(indirect)*<br>`services/dl/client.ts:776 dlApi()` | ✓ | — | ✓ | 20 | **CONNECTED** |
| 90 | POST | `/api/v1/dl/gnn-train` | `src/pharmaml/api/routes/dl.py:909` | `services/dl/client.ts:746 dlApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 99 | POST | `/api/v1/dl/mpnn-predict` | `src/pharmaml/api/routes/dl.py:2292` | `features/dl/DLPage.tsx:4229 DLPage()` *(indirect)*<br>`services/dl/client.ts:889 dlApi()` | ✓ | ✓ | ✓ | 20 | **CONNECTED** |
| 98 | POST | `/api/v1/dl/mpnn-train` | `src/pharmaml/api/routes/dl.py:2155` | `features/dl/DLPage.tsx:4065 DLPage()` *(indirect)*<br>`services/dl/client.ts:861 dlApi()` | ✓ | ✓ | ✓ | 20 | **CONNECTED** |
| 88 | GET | `/api/v1/dl/networks` | `src/pharmaml/api/routes/dl.py:411` | `services/dl/client.ts:648 dlApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 89 | POST | `/api/v1/dl/train` | `src/pharmaml/api/routes/dl.py:539` | `services/dl/client.ts:695 dlApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 132 | POST | `/api/v1/docking/campaign` | `src/pharmaml/api/routes/docking.py:1575` | `services/docking/client.ts:1065 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 133 | GET | `/api/v1/docking/campaign/{campaign_id}/census` | `src/pharmaml/api/routes/docking.py:1795` | `services/docking/client.ts:1090 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 127 | POST | `/api/v1/docking/contacts` | `src/pharmaml/api/routes/docking.py:923` | `services/docking/client.ts:932 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 131 | POST | `/api/v1/docking/dock` | `src/pharmaml/api/routes/docking.py:1415` | `services/docking/client.ts:990 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 119 | POST | `/api/v1/docking/dockstring/objective` | `src/pharmaml/api/routes/docking.py:400` | `services/docking/client.ts:729 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 117 | GET | `/api/v1/docking/dockstring/targets` | `src/pharmaml/api/routes/docking.py:374` | `services/docking/client.ts:687 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 118 | GET | `/api/v1/docking/dockstring/targets/{name}` | `src/pharmaml/api/routes/docking.py:383` | `services/docking/client.ts:710 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 116 | GET | `/api/v1/docking/engines` | `src/pharmaml/api/routes/docking.py:362` | `services/docking/client.ts:679 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 129 | POST | `/api/v1/docking/figures/{family}` | `src/pharmaml/api/routes/docking.py:1175` | `services/docking/client.ts:1205 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 130 | POST | `/api/v1/docking/grid-site/preview` | `src/pharmaml/api/routes/docking.py:1238` | `services/docking/client.ts:1030 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 122 | POST | `/api/v1/docking/import` | `src/pharmaml/api/routes/docking.py:681` | `services/docking/client.ts:828 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 121 | POST | `/api/v1/docking/ligand/pdbqt` | `src/pharmaml/api/routes/docking.py:503` | `services/docking/client.ts:791 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 124 | POST | `/api/v1/docking/parse/dlg` | `src/pharmaml/api/routes/docking.py:861` | `services/docking/client.ts:861 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 123 | POST | `/api/v1/docking/parse/vina` | `src/pharmaml/api/routes/docking.py:841` | `services/docking/client.ts:845 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 128 | POST | `/api/v1/docking/pose-rmsd` | `src/pharmaml/api/routes/docking.py:960` | `services/docking/client.ts:950 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 120 | POST | `/api/v1/docking/receptor/prepare` | `src/pharmaml/api/routes/docking.py:406` | `services/docking/client.ts:764 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 125 | POST | `/api/v1/docking/scoring/consensus` | `src/pharmaml/api/routes/docking.py:884` | `services/docking/client.ts:880 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 126 | POST | `/api/v1/docking/scoring/ligand-efficiency` | `src/pharmaml/api/routes/docking.py:911` | `services/docking/client.ts:909 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 184 | POST | `/api/v1/drugresponse/analyze` | `src/pharmaml/api/routes/drugresponse.py:318` | `services/ml/client.ts:2958 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 183 | GET | `/api/v1/drugresponse/registry` | `src/pharmaml/api/routes/drugresponse.py:177` | `services/ml/client.ts:2938 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 180 | POST | `/api/v1/dta/features` | `src/pharmaml/api/routes/dta.py:214` | `services/ml/client.ts:2886 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 179 | GET | `/api/v1/dta/registry` | `src/pharmaml/api/routes/dta.py:121` | `services/ml/client.ts:2854 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 113 | POST | `/api/v1/generative/diffusion/sample` | `src/pharmaml/api/routes/generative.py:1167` | `services/generative/client.ts:1013 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 112 | POST | `/api/v1/generative/diffusion/train` | `src/pharmaml/api/routes/generative.py:1117` | `services/generative/client.ts:985 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 111 | POST | `/api/v1/generative/gan/sample` | `src/pharmaml/api/routes/generative.py:1015` | `services/generative/client.ts:956 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 110 | POST | `/api/v1/generative/gan/train` | `src/pharmaml/api/routes/generative.py:964` | `services/generative/client.ts:932 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 115 | POST | `/api/v1/generative/mcts-optimize` | `src/pharmaml/api/routes/generative.py:1618` | `services/generative/client.ts:757 generativeApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 109 | POST | `/api/v1/generative/metrics` | `src/pharmaml/api/routes/generative.py:844` | `services/generative/client.ts:534 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 103 | GET | `/api/v1/generative/objectives` | `src/pharmaml/api/routes/generative.py:359` | `services/generative/client.ts:546 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 108 | POST | `/api/v1/generative/optimize` | `src/pharmaml/api/routes/generative.py:672` | `services/generative/client.ts:669 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 104 | GET | `/api/v1/generative/priors` | `src/pharmaml/api/routes/generative.py:364` | `services/generative/client.ts:562 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 105 | GET | `/api/v1/generative/priors/{prior_id}` | `src/pharmaml/api/routes/generative.py:369` | `services/generative/client.ts:576 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 114 | POST | `/api/v1/generative/rl-optimize` | `src/pharmaml/api/routes/generative.py:1355` | `services/generative/client.ts:714 generativeApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 107 | POST | `/api/v1/generative/rnn/sample` | `src/pharmaml/api/routes/generative.py:548` | `services/generative/client.ts:633 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 106 | POST | `/api/v1/generative/rnn/train` | `src/pharmaml/api/routes/generative.py:482` | `services/generative/client.ts:606 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 4 | GET | `/api/v1/glossary` | `src/pharmaml/api/routes/glossary.py:26` | `services/glossary/client.ts:104 glossary()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 1 | GET | `/api/v1/health` | `src/pharmaml/api/routes/health.py:19` | `services/api/startup.ts:224 wireAndVerify()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 5 | GET | `/api/v1/jobs` | `src/pharmaml/api/routes/jobs.py:30` | `services/jobs/client.ts:28 jobsApi()` *(indirect)*<br>`services/jobs/client.ts:29 jobsApi()` *(indirect)* | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 6 | GET | `/api/v1/jobs/{job_id}` | `src/pharmaml/api/routes/jobs.py:35` | `services/jobs/client.ts:42 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 8 | POST | `/api/v1/jobs/{job_id}/cancel` | `src/pharmaml/api/routes/jobs.py:62` | `services/jobs/client.ts:62 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 7 | GET | `/api/v1/jobs/{job_id}/result` | `src/pharmaml/api/routes/jobs.py:45` | `services/jobs/client.ts:51 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 150 | POST | `/api/v1/md/analyze` | `src/pharmaml/api/routes/md.py:701` | `services/md/client.ts:681 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 148 | GET | `/api/v1/md/catalog` | `src/pharmaml/api/routes/md.py:362` | `services/md/client.ts:587 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 153 | POST | `/api/v1/md/cv` | `src/pharmaml/api/routes/md.py:1024` | `services/md/client.ts:892 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 155 | POST | `/api/v1/md/enm` | `src/pharmaml/api/routes/md.py:1174` | `services/md/client.ts:716 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 151 | POST | `/api/v1/md/hbond` | `src/pharmaml/api/routes/md.py:745` | `services/md/client.ts:785 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 158 | POST | `/api/v1/md/load` | `src/pharmaml/api/routes/md.py:1388` | `services/md/client.ts:642 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 156 | POST | `/api/v1/md/pca` | `src/pharmaml/api/routes/md.py:1196` | `services/md/client.ts:735 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 152 | POST | `/api/v1/md/plif` | `src/pharmaml/api/routes/md.py:910` | `services/md/client.ts:830 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 157 | POST | `/api/v1/md/study` | `src/pharmaml/api/routes/md.py:1307` | `services/md/client.ts:938 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 149 | POST | `/api/v1/md/synthetic` | `src/pharmaml/api/routes/md.py:553` | `services/md/client.ts:612 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 154 | POST | `/api/v1/md/xvg` | `src/pharmaml/api/routes/md.py:1146` | `services/md/client.ts:698 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 78 | POST | `/api/v1/ml/drift` | `src/pharmaml/api/routes/ml.py:1251` | `services/ml/client.ts:2690 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 77 | POST | `/api/v1/ml/explain` | `src/pharmaml/api/routes/ml.py:1143` | `services/ml/client.ts:2552 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 79 | POST | `/api/v1/ml/feature-selection` | `src/pharmaml/api/routes/ml.py:1376` | `services/ml/client.ts:3432 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 70 | GET | `/api/v1/ml/models` | `src/pharmaml/api/routes/ml.py:239` | `services/ml/client.ts:2387 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 75 | POST | `/api/v1/ml/predict` | `src/pharmaml/api/routes/ml.py:881` | `features/dl/DLPage.tsx:2229 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:3800 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4230 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4523 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4763 DLPage()` *(indirect)*<br>`services/ml/client.ts:2530 mlApi()` | ✓ | — | ✓ | 39 | **CONNECTED** |
| 76 | POST | `/api/v1/ml/report` | `src/pharmaml/api/routes/ml.py:981` | `services/ml/client.ts:3401 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 74 | POST | `/api/v1/ml/train` | `src/pharmaml/api/routes/ml.py:701` | `services/ml/client.ts:2503 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 71 | GET | `/api/v1/ml/trained` | `src/pharmaml/api/routes/ml.py:250` | `services/ml/client.ts:2403 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 73 | DELETE | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:263` | `services/ml/client.ts:2432 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 72 | GET | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:255` | `services/ml/client.ts:2417 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 173 | GET | `/api/v1/model-evaluation/catalog` | `src/pharmaml/api/routes/model_evaluation.py:122` | `services/ml/client.ts:8215 modelEvaluationApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 175 | POST | `/api/v1/model-evaluation/conformal-classification` | `src/pharmaml/api/routes/model_evaluation.py:349` | `services/ml/client.ts:8251 modelEvaluationApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 174 | POST | `/api/v1/model-evaluation/conformal-regression` | `src/pharmaml/api/routes/model_evaluation.py:256` | `services/ml/client.ts:8227 modelEvaluationApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 176 | POST | `/api/v1/model-evaluation/coverage-diagnostics` | `src/pharmaml/api/routes/model_evaluation.py:436` | `services/ml/client.ts:8274 modelEvaluationApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 188 | POST | `/api/v1/multiobjective/optimize` | `src/pharmaml/api/routes/multiobjective.py:398` | `services/ml/client.ts:3048 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 187 | GET | `/api/v1/multiobjective/registry` | `src/pharmaml/api/routes/multiobjective.py:220` | `services/ml/client.ts:3023 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 192 | GET | `/api/v1/multiresponse/models` | `src/pharmaml/api/routes/multiresponse.py:401` | `services/ml/client.ts:3130 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 191 | POST | `/api/v1/multiresponse/predict` | `src/pharmaml/api/routes/multiresponse.py:372` | `services/ml/client.ts:3111 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 189 | GET | `/api/v1/multiresponse/registry` | `src/pharmaml/api/routes/multiresponse.py:190` | `services/ml/client.ts:3069 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 190 | POST | `/api/v1/multiresponse/train` | `src/pharmaml/api/routes/multiresponse.py:210` | `services/ml/client.ts:3093 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 186 | POST | `/api/v1/pharmacogenomics/analyze` | `src/pharmaml/api/routes/pharmacogenomics.py:303` | `services/ml/client.ts:3001 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 185 | GET | `/api/v1/pharmacogenomics/registry` | `src/pharmaml/api/routes/pharmacogenomics.py:147` | `services/ml/client.ts:2976 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 138 | POST | `/api/v1/pkpd/bateman` | `src/pharmaml/api/routes/pkpd.py:295` | `services/pkpd/client.ts:668 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 134 | GET | `/api/v1/pkpd/catalog` | `src/pharmaml/api/routes/pkpd.py:209` | `services/pkpd/client.ts:598 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 142 | POST | `/api/v1/pkpd/ddi` | `src/pharmaml/api/routes/pkpd.py:562` | `services/pkpd/client.ts:839 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 137 | POST | `/api/v1/pkpd/iv-bolus` | `src/pharmaml/api/routes/pkpd.py:276` | `services/pkpd/client.ts:653 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 135 | POST | `/api/v1/pkpd/nca` | `src/pharmaml/api/routes/pkpd.py:234` | `services/pkpd/client.ts:616 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 147 | POST | `/api/v1/pkpd/nlme/diagnostics` | `src/pharmaml/api/routes/pkpd.py:1267` | `services/pkpd/client.ts:2170 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 146 | POST | `/api/v1/pkpd/nlme/fit` | `src/pharmaml/api/routes/pkpd.py:1203` | `services/pkpd/client.ts:2126 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 141 | POST | `/api/v1/pkpd/ode` | `src/pharmaml/api/routes/pkpd.py:408` | `services/pkpd/client.ts:726 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 140 | POST | `/api/v1/pkpd/pbpk` | `src/pharmaml/api/routes/pkpd.py:335` | `services/pkpd/client.ts:753 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 144 | POST | `/api/v1/pkpd/pd` | `src/pharmaml/api/routes/pkpd.py:918` | `services/pkpd/client.ts:773 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 145 | POST | `/api/v1/pkpd/population` | `src/pharmaml/api/routes/pkpd.py:1005` | `services/pkpd/client.ts:804 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 143 | POST | `/api/v1/pkpd/sensitivity` | `src/pharmaml/api/routes/pkpd.py:795` | `services/pkpd/client.ts:865 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 136 | POST | `/api/v1/pkpd/steady-state` | `src/pharmaml/api/routes/pkpd.py:264` | `services/pkpd/client.ts:639 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 139 | POST | `/api/v1/pkpd/superposition` | `src/pharmaml/api/routes/pkpd.py:311` | `services/pkpd/client.ts:691 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 206 | POST | `/api/v1/reinforce/evaluate` | `src/pharmaml/api/routes/reinforce.py:233` | `services/ml/unsupervised.ts:598 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 204 | GET | `/api/v1/reinforce/methods` | `src/pharmaml/api/routes/reinforce.py:152` | `services/ml/unsupervised.ts:563 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 205 | POST | `/api/v1/reinforce/train` | `src/pharmaml/api/routes/reinforce.py:212` | `services/ml/unsupervised.ts:584 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 181 | GET | `/api/v1/repurposing/registry` | `src/pharmaml/api/routes/repurposing.py:128` | `services/ml/client.ts:2902 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 182 | POST | `/api/v1/repurposing/screen` | `src/pharmaml/api/routes/repurposing.py:238` | `services/ml/client.ts:2921 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 197 | POST | `/api/v1/rsm/contour` | `src/pharmaml/api/routes/rsm.py:528` | `services/ml/client.ts:3237 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 194 | POST | `/api/v1/rsm/design` | `src/pharmaml/api/routes/rsm.py:283` | `services/ml/client.ts:3184 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 195 | POST | `/api/v1/rsm/fit` | `src/pharmaml/api/routes/rsm.py:311` | `services/ml/client.ts:3206 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 199 | GET | `/api/v1/rsm/models` | `src/pharmaml/api/routes/rsm.py:579` | `services/ml/client.ts:3267 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 198 | POST | `/api/v1/rsm/optimize` | `src/pharmaml/api/routes/rsm.py:552` | `services/ml/client.ts:3255 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 196 | POST | `/api/v1/rsm/predict` | `src/pharmaml/api/routes/rsm.py:506` | `services/ml/client.ts:3221 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 193 | GET | `/api/v1/rsm/registry` | `src/pharmaml/api/routes/rsm.py:270` | `services/ml/client.ts:3168 mlApi()` | ✓ | ✓ | ✓ | 28 | **CONNECTED** |
| 229 | GET | `/api/v1/runs` | `src/pharmaml/api/routes/runs.py:41` | `services/runs/client.ts:212 runsApi()` *(indirect)*<br>`services/runs/client.ts:212 runsApi()` *(indirect)* | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 231 | POST | `/api/v1/runs/bulk-delete` | `src/pharmaml/api/routes/runs.py:140` | `services/runs/client.ts:255 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 232 | POST | `/api/v1/runs/bulk-restore` | `src/pharmaml/api/routes/runs.py:191` | `services/runs/client.ts:264 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 235 | POST | `/api/v1/runs/compare` | `src/pharmaml/api/routes/runs.py:253` | `services/runs/client.ts:292 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 230 | GET | `/api/v1/runs/trash` | `src/pharmaml/api/routes/runs.py:132` | `services/runs/client.ts:235 runsApi()` | ✓ | — | — | 2 | **CONNECTED** |
| 233 | GET | `/api/v1/runs/{run_id}` | `src/pharmaml/api/routes/runs.py:221` | `services/runs/client.ts:225 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 234 | GET | `/api/v1/runs/{run_id}/environment-card` | `src/pharmaml/api/routes/runs.py:231` | `services/runs/client.ts:278 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 226 | GET | `/api/v1/samples` | `src/pharmaml/api/routes/samples.py:658` | `services/samples/client.ts:121 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 228 | POST | `/api/v1/samples/{sample_id}/load` | `src/pharmaml/api/routes/samples.py:727` | `services/samples/client.ts:133 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 227 | GET | `/api/v1/samples/{sample_id}/preview` | `src/pharmaml/api/routes/samples.py:686` | `services/samples/client.ts:126 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 68 | GET | `/api/v1/sampling` | `src/pharmaml/api/routes/sampling.py:84` | `services/ml/dataCleaning.ts:384 samplingApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 69 | POST | `/api/v1/sampling/draw` | `src/pharmaml/api/routes/sampling.py:90` | `services/ml/dataCleaning.ts:426 samplingApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 101 | POST | `/api/v1/semi-supervised/evaluate` | `src/pharmaml/api/routes/semi_supervised.py:316` | `services/ml/client.ts:2760 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 102 | POST | `/api/v1/semi-supervised/regression/train` | `src/pharmaml/api/routes/semi_supervised.py:453` | `services/ml/client.ts:2802 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 100 | POST | `/api/v1/semi-supervised/train` | `src/pharmaml/api/routes/semi_supervised.py:205` | `services/ml/client.ts:2722 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 224 | POST | `/api/v1/system/cache/cleanup` | `src/pharmaml/api/routes/system.py:783` | `services/system/client.ts:96 systemApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 225 | GET | `/api/v1/system/compute-devices` | `src/pharmaml/api/routes/system.py:1353` | `services/system/client.ts:122 systemApi()` | ✓ | — | ✓ | 9 | **CONNECTED** |
| 222 | GET | `/api/v1/system/diagnostics` | `src/pharmaml/api/routes/system.py:709` | `services/system/client.ts:85 systemApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 223 | GET | `/api/v1/system/presets` | `src/pharmaml/api/routes/system.py:728` | `services/system/client.ts:108 systemApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 221 | GET | `/api/v1/system/resources` | `src/pharmaml/api/routes/system.py:342` | `services/system/client.ts:73 systemApi()` | ✓ | ✓ | ✓ | 9 | **CONNECTED** |
| 202 | POST | `/api/v1/unsupervised/anomaly` | `src/pharmaml/api/routes/unsupervised.py:498` | `services/ml/unsupervised.ts:531 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 201 | POST | `/api/v1/unsupervised/cluster` | `src/pharmaml/api/routes/unsupervised.py:451` | `services/ml/unsupervised.ts:517 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 200 | GET | `/api/v1/unsupervised/methods` | `src/pharmaml/api/routes/unsupervised.py:379` | `services/ml/unsupervised.ts:496 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 203 | POST | `/api/v1/unsupervised/pca` | `src/pharmaml/api/routes/unsupervised.py:572` | `services/ml/unsupervised.ts:549 unsupervisedApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 159 | GET | `/api/v1/visualization/catalog` | `src/pharmaml/api/routes/visualization.py:265` | `services/visualization/client.ts:479 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 161 | POST | `/api/v1/visualization/chem` | `src/pharmaml/api/routes/visualization.py:483` | `services/visualization/client.ts:545 vizApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 162 | POST | `/api/v1/visualization/concentration-profile` | `src/pharmaml/api/routes/visualization.py:630` | `services/visualization/client.ts:568 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 163 | POST | `/api/v1/visualization/dose-accumulation` | `src/pharmaml/api/routes/visualization.py:656` | `services/visualization/client.ts:595 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 165 | POST | `/api/v1/visualization/interactive` | `src/pharmaml/api/routes/visualization.py:825` | `services/visualization/client.ts:657 vizApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 164 | POST | `/api/v1/visualization/md-series` | `src/pharmaml/api/routes/visualization.py:695` | `services/md/client.ts:968 mdApi()`<br>`services/visualization/client.ts:621 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 167 | POST | `/api/v1/visualization/report` | `src/pharmaml/api/routes/visualization.py:1124` | `services/visualization/client.ts:717 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 160 | POST | `/api/v1/visualization/stat` | `src/pharmaml/api/routes/visualization.py:322` | `features/datasets/DatasetsPage.tsx:1471 DatasetsPage()`<br>`services/visualization/client.ts:514 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 166 | POST | `/api/v1/visualization/table` | `src/pharmaml/api/routes/visualization.py:986` | `features/datasets/DatasetsPage.tsx:1236 DatasetsPage()`<br>`features/dl/DLPage.tsx:1606 DLPage()`<br>`features/ml/MLPage.tsx:4274 MLPage()`<br>`services/docking/client.ts:1232 dockingApi()`<br>`services/generative/client.ts:899 generativeApi()`<br>`services/md/client.ts:995 mdApi()`<br>`services/pkpd/client.ts:990 pkpdApi()`<br>`services/visualization/client.ts:684 vizApi()` | ✓ | — | ✓ | 48 | **CONNECTED** |
| 210 | POST | `/api/v1/workflow/run` | `src/pharmaml/api/routes/workflow.py:246` | `services/ml/client.ts:3355 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 211 | GET | `/api/v1/workflow/runs` | `src/pharmaml/api/routes/workflow.py:345` | `services/ml/client.ts:3368 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 212 | GET | `/api/v1/workflow/runs/{run_id}` | `src/pharmaml/api/routes/workflow.py:358` | `services/ml/client.ts:3382 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 207 | GET | `/api/v1/workflow/steps` | `src/pharmaml/api/routes/workflow.py:171` | `services/ml/client.ts:3307 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 208 | GET | `/api/v1/workflow/templates` | `src/pharmaml/api/routes/workflow.py:223` | `services/ml/client.ts:3320 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |
| 209 | POST | `/api/v1/workflow/validate` | `src/pharmaml/api/routes/workflow.py:230` | `services/ml/client.ts:3335 mlApi()` | ✓ | — | ✓ | 28 | **CONNECTED** |

## 4. BACKEND-ONLY lanes (no frontend REST caller — classified)

None — every live HTTP operation has a frontend caller.

## 5. CONTRACT-GAP lanes

None — every operation with a frontend caller carries its
generated-type pins (operationId + schemas in `api.d.ts`).

## 6. Frontend orphan call sites

None — every parsed frontend API call resolves to a live backend
route (HTTP or WebSocket).

## 7. UI consumer map (the clients and their importers)

| Client module | Importing feature/hook modules |
| --- | --- |
| `services/ml/client.ts` | `components/evaluation/CalibrationChart.tsx`, `components/evaluation/ClassMetricsTable.tsx`, `components/evaluation/ConfusionChart.tsx`, `components/evaluation/EvalRowInspector.tsx`, `components/evaluation/EvaluationCharts.tsx`, `components/evaluation/ParityChart.tsx`, `components/evaluation/PrCurveChart.tsx`, `components/evaluation/QqPlotChart.tsx`, `components/evaluation/ResidualHistogramChart.tsx`, `components/evaluation/RocCurveChart.tsx`, `components/evaluation/__tests__/EvaluationCharts.test.tsx`, `components/evaluation/exportRows.ts`, `components/explainability/ShapResultViews.tsx`, `components/registry/ModelRegistry.tsx`, `components/registry/__tests__/ModelRegistry.report.test.tsx`, `components/registry/__tests__/ModelRegistry.test.tsx`, `features/dl/DLPage.tsx`, `features/ml/AdCatalogLane.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `services/dl/client.ts`, `services/ml/__tests__/ad-distance-box.test.ts`, `services/ml/__tests__/drift.test.ts`, `services/ml/__tests__/model-evaluation.test.ts`, `services/ml/__tests__/registry.test.ts`, `services/ml/__tests__/train-split.test.ts` |
| `services/ml/algorithmCatalog.ts` | `features/ml/AlgorithmCatalogLane.tsx`, `features/ml/__tests__/AlgorithmCatalogLane.test.tsx` |
| `services/amr/client.ts` | `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/BacteriologyPage.backendLanes.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.genomeUpload.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.workspaceAudit.test.tsx` |
| `services/artifacts/client.ts` | `components/artifacts/WorkflowArtifactsCard.tsx`, `components/registry/ModelRegistry.tsx`, `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionPage.test.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/InteractiveFigureLane.test.tsx`, `features/visualization/__tests__/StageDExplanationsAndWidth.test.tsx`, `features/visualization/__tests__/StatMatrixKinds.test.tsx`, `features/visualization/__tests__/VisualizationPage.comparison.test.tsx`, `features/visualization/__tests__/VisualizationPage.test.tsx`, `services/amr/client.ts`, `services/artifacts/__tests__/download.test.ts`, `services/artifacts/download.ts`, `services/database/client.ts`, `services/dl/client.ts`, `services/docking/client.ts`, `services/generative/client.ts`, `services/md/client.ts`, `services/ml/client.ts`, `services/pkpd/client.ts`, `services/visualization/client.ts` |
| `services/dl/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/docking/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/generative/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/pkpd/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `features/datasets/DatasetsPage.tsx` | `app/App.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx` |
| `services/audit/client.ts` | `components/system/AuditTrailCard.tsx`, `services/audit/__tests__/audit-client.test.ts` |
| `services/capabilities/client.ts` | `components/system/CapabilityCensusCard.tsx`, `services/capabilities/__tests__/capabilities-client.test.ts` |
| `services/chemistry/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/datasets/DescriptorCatalogPanel.tsx`, `features/generative/GenerativePage.tsx`, `services/chemistry/__tests__/sa-score-client.test.ts` |
| `services/ml/dataCleaning.ts` | `features/ml/CleaningSamplingLane.tsx`, `features/ml/__tests__/CleaningSamplingLane.test.tsx` |
| `services/database/client.ts` | `components/system/DatabasePreferences.tsx`, `features/introduction/IntroductionPage.tsx` |
| `services/datasets/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/DLPage.tsx`, `features/generative/GenerativePage.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/FeatureSelectionLane.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `features/ml/__tests__/SemiSupervisedRegressionLane.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/DatasetBridgeLane.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/DatasetColumnBridge.test.tsx`, `services/datasets/__tests__/client.test.ts`, `services/ml/client.ts` |
| `services/quality/client.ts` | `components/quality/DataQualityCard.tsx`, `services/quality/__tests__/types.test.ts` |
| `services/ml/distributions.ts` | `features/ml/DistributionsLane.tsx`, `features/ml/__tests__/DistributionsLane.test.tsx` |
| `features/dl/DLPage.tsx` | `app/App.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/dl/__tests__/CnnAutoencoderLane.test.tsx`, `features/dl/__tests__/DeviceSelectorLane.test.tsx`, `features/dl/__tests__/EfficiencyLane.test.tsx`, `features/dl/__tests__/EvaluateStageCharts.test.tsx`, `features/dl/__tests__/GnnExplainLane.test.tsx`, `features/dl/__tests__/GnnLane.test.tsx`, `features/dl/__tests__/MpnnLane.test.tsx`, `features/dl/__tests__/ResultExplainabilityLane.test.tsx`, `features/dl/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/TuneLane.test.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts` |
| `services/glossary/client.ts` | `components/help/HelpTerm.tsx`, `services/glossary/__tests__/glossary-client.test.ts` |
| `services/api/startup.ts` | `app/StartupGate.tsx`, `app/__tests__/App.test.tsx`, `app/__tests__/StartupGate.test.tsx`, `components/settings/SettingsPanel.tsx`, `services/api/__tests__/startup.test.ts`, `services/artifacts/download.ts` |
| `services/jobs/client.ts` | `components/system/JobCenterCard.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `hooks/useJobTracking.ts`, `services/jobs/tracker.ts` |
| `services/md/client.ts` | `features/md/MDPage.tsx`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts` |
| `services/ml/unsupervised.ts` | `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx` |
| `services/runs/client.ts` | `components/runs/RunLineage.tsx`, `services/runs/__tests__/client.test.ts` |
| `services/samples/client.ts` | `components/demo/DemoDataSection.tsx`, `components/demo/__tests__/DemoDataSection.test.tsx` |
| `services/system/client.ts` | `components/settings/SettingsPanel.tsx`, `components/system/DiagnosticsCard.tsx`, `components/system/ResourceMonitor.tsx`, `components/system/__tests__/DiagnosticsCard.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/ml/MLPage.tsx`, `services/system/__tests__/client.test.ts`, `services/system/__tests__/diagnostics.test.ts` |
| `services/visualization/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/generative/GenerativePage.tsx`, `features/visualization/VisualizationPage.tsx` |
| `features/ml/MLPage.tsx` | `app/App.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/CnnAutoencoderLane.test.tsx`, `features/dl/__tests__/DeviceSelectorLane.test.tsx`, `features/dl/__tests__/EfficiencyLane.test.tsx`, `features/dl/__tests__/EvaluateStageCharts.test.tsx`, `features/dl/__tests__/GnnExplainLane.test.tsx`, `features/dl/__tests__/GnnLane.test.tsx`, `features/dl/__tests__/MpnnLane.test.tsx`, `features/dl/__tests__/ResultExplainabilityLane.test.tsx`, `features/dl/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/TuneLane.test.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/AdmetLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/DrugResponseLane.test.tsx`, `features/ml/__tests__/DtaLane.test.tsx`, `features/ml/__tests__/MultiobjectiveLane.test.tsx`, `features/ml/__tests__/MultiresponseLane.test.tsx`, `features/ml/__tests__/PharmacogenomicsLane.test.tsx`, `features/ml/__tests__/RepurposingLane.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `features/ml/__tests__/RsmLane.test.tsx`, `features/ml/__tests__/SemiSupervisedRegressionLane.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/WorkflowBuilderLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/visualization/VisualizationPage.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |

## 8. Reproduction

```bash
cd pharma-ml-toolkit
python tools/connection_audit.py --report   # regenerate this file
python tools/connection_audit.py --check    # CI-style gate (exit 1 on red lanes)
```

Generated at HEAD `62c1f4c0` — round 424 (the 217th recorded run).
