# BACKEND-TO-FRONTEND CONNECTION AUDIT — round 425 (the 218th recorded run)

Executed on the standing directive: *"thoroughly check the connection of
backend to frontend codes one by one (ignore previous reports and do the
entire check from the beginning)"*. Every row in this report is derived
from LIVE evidence produced by `tools/connection_audit.py` at HEAD
`da722922` — the real app assembled in-memory, the committed contract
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
   230 live operations: the backend anchor, the frontend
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
| Live OpenAPI paths | 223 | measured |
| Live HTTP operations (method × path) | 230 | measured |
| Live schema components | 167 | measured |
| Frontend API call sites | 249 | parsed |
| Committed contract == live schema | YES | VERIFIED |
| Operations CONNECTED (caller + type pins) | 217 | see §3 |
| Operations BACKEND-ONLY (no frontend caller) | 13 | classified §5 |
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
| 172 | GET | `/api/v1/admet/endpoints` | `src/pharmaml/api/routes/admet.py:98` | `services/ml/client.ts:2667 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 173 | POST | `/api/v1/admet/score` | `src/pharmaml/api/routes/admet.py:135` | `services/ml/client.ts:2682 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 29 | GET | `/api/v1/algorithms` | `src/pharmaml/api/routes/algorithms.py:43` | `services/ml/algorithmCatalog.ts:130 algorithmsApi()`<br>`services/ml/algorithmCatalog.ts:133 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 30 | GET | `/api/v1/algorithms/search` | `src/pharmaml/api/routes/algorithms.py:56` | `services/ml/algorithmCatalog.ts:176 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 31 | GET | `/api/v1/algorithms/{name}` | `src/pharmaml/api/routes/algorithms.py:70` | `services/ml/algorithmCatalog.ts:168 algorithmsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 9 | GET | `/api/v1/amr` | `src/pharmaml/api/routes/amr.py:230` | `services/amr/client.ts:617 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 20 | POST | `/api/v1/amr/antibiogram` | `src/pharmaml/api/routes/amr.py:530` | `services/amr/client.ts:737 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 12 | GET | `/api/v1/amr/antibiotics` | `src/pharmaml/api/routes/amr.py:266` | `services/amr/client.ts:628 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 17 | POST | `/api/v1/amr/ast/interpret` | `src/pharmaml/api/routes/amr.py:387` | `services/amr/client.ts:679 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 16 | GET | `/api/v1/amr/breakpoints/providers` | `src/pharmaml/api/routes/amr.py:373` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 25 | POST | `/api/v1/amr/export/report` | `src/pharmaml/api/routes/amr.py:649` | `services/amr/client.ts:748 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 19 | POST | `/api/v1/amr/genomics/import` | `src/pharmaml/api/routes/amr.py:492` | `services/amr/client.ts:707 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 14 | GET | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:306` | `services/amr/client.ts:636 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 13 | POST | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:277` | `services/amr/client.ts:646 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 15 | POST | `/api/v1/amr/isolates/demo-cohort` | `src/pharmaml/api/routes/amr.py:313` | `services/amr/client.ts:659 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 23 | POST | `/api/v1/amr/ml/cohort` | `src/pharmaml/api/routes/amr.py:589` | `services/amr/client.ts:763 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 22 | GET | `/api/v1/amr/ml/tasks` | `src/pharmaml/api/routes/amr.py:573` | `services/amr/client.ts:751 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 24 | POST | `/api/v1/amr/ml/train` | `src/pharmaml/api/routes/amr.py:611` | `services/amr/client.ts:775 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 10 | GET | `/api/v1/amr/organisms` | `src/pharmaml/api/routes/amr.py:240` | `services/amr/client.ts:620 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 11 | GET | `/api/v1/amr/organisms/{tax_id}` | `src/pharmaml/api/routes/amr.py:258` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 18 | POST | `/api/v1/amr/resistance/classify` | `src/pharmaml/api/routes/amr.py:459` | `services/amr/client.ts:685 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 21 | POST | `/api/v1/amr/surveillance/import` | `src/pharmaml/api/routes/amr.py:556` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 27 | POST | `/api/v1/amr/taxonomy/import` | `src/pharmaml/api/routes/amr.py:724` | `services/amr/client.ts:786 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 28 | GET | `/api/v1/amr/taxonomy/imports` | `src/pharmaml/api/routes/amr.py:766` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 26 | GET | `/api/v1/amr/workspace-audit` | `src/pharmaml/api/routes/amr.py:710` | `services/amr/client.ts:777 amrApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 165 | POST | `/api/v1/applicability-domain/analyze` | `src/pharmaml/api/routes/applicability_domain.py:277` | `services/ml/client.ts:2464 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 163 | GET | `/api/v1/applicability-domain/catalog` | `src/pharmaml/api/routes/applicability_domain.py:110` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 167 | POST | `/api/v1/applicability-domain/domain-box` | `src/pharmaml/api/routes/applicability_domain.py:508` | `services/ml/client.ts:2541 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 164 | POST | `/api/v1/applicability-domain/knn` | `src/pharmaml/api/routes/applicability_domain.py:164` | `services/ml/client.ts:2522 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 166 | POST | `/api/v1/applicability-domain/leverage-williams` | `src/pharmaml/api/routes/applicability_domain.py:434` | `services/ml/client.ts:2495 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 79 | GET | `/api/v1/artifacts` | `src/pharmaml/api/routes/artifacts.py:360` | `services/artifacts/client.ts:204 artifactsApi()` | ✓ | ✓ | ✓ | 26 | **CONNECTED** |
| 76 | POST | `/api/v1/artifacts/figure` | `src/pharmaml/api/routes/artifacts.py:331` | `services/dl/client.ts:952 dlApi()`<br>`services/docking/client.ts:1134 dockingApi()`<br>`services/generative/client.ts:814 generativeApi()`<br>`services/generative/client.ts:863 generativeApi()`<br>`services/pkpd/client.ts:906 pkpdApi()`<br>`services/pkpd/client.ts:951 pkpdApi()` | ✓ | — | ✓ | 18 | **CONNECTED** |
| 78 | POST | `/api/v1/artifacts/model` | `src/pharmaml/api/routes/artifacts.py:349` | `services/dl/client.ts:979 dlApi()`<br>`services/ml/client.ts:2343 mlApi()`<br>`services/ml/client.ts:2990 mlApi()`<br>`services/ml/client.ts:3132 mlApi()` | ✓ | — | ✓ | 29 | **CONNECTED** |
| 77 | POST | `/api/v1/artifacts/table` | `src/pharmaml/api/routes/artifacts.py:340` | `features/datasets/DatasetsPage.tsx:1615 DatasetsPage()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 80 | GET | `/api/v1/artifacts/workflow-summary` | `src/pharmaml/api/routes/artifacts.py:395` | `services/artifacts/client.ts:220 artifactsApi()` | ✓ | — | ✓ | 26 | **CONNECTED** |
| 83 | DELETE | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:477` | `services/artifacts/client.ts:259 artifactsApi()` | ✓ | ✓ | ✓ | 26 | **CONNECTED** |
| 81 | GET | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:407` | `services/artifacts/client.ts:251 artifactsApi()` | ✓ | ✓ | ✓ | 26 | **CONNECTED** |
| 82 | GET | `/api/v1/artifacts/{artifact_id}/download` | `src/pharmaml/api/routes/artifacts.py:431` | `services/artifacts/client.ts:278 artifactsApi()` | ✓ | ✓ | ✓ | 26 | **CONNECTED** |
| 230 | GET | `/api/v1/audit` | `src/pharmaml/api/routes/audit.py:25` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 2 | GET | `/api/v1/capabilities` | `src/pharmaml/api/routes/capabilities.py:18` | `services/capabilities/client.ts:165 capabilities()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 3 | GET | `/api/v1/capabilities/{capability_id}` | `src/pharmaml/api/routes/capabilities.py:42` | — | ✓ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 32 | GET | `/api/v1/chemistry/descriptor-catalog` | `src/pharmaml/api/routes/chemistry.py:644` | `services/chemistry/client.ts:610 catalogApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 33 | POST | `/api/v1/chemistry/descriptor-estimate` | `src/pharmaml/api/routes/chemistry.py:659` | `services/chemistry/client.ts:618 catalogApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 34 | POST | `/api/v1/chemistry/descriptors` | `src/pharmaml/api/routes/chemistry.py:666` | `services/chemistry/client.ts:223 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 35 | POST | `/api/v1/chemistry/fingerprints` | `src/pharmaml/api/routes/chemistry.py:693` | `services/chemistry/client.ts:250 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 37 | POST | `/api/v1/chemistry/frames/register` | `src/pharmaml/api/routes/chemistry.py:788` | `services/chemistry/client.ts:318 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 38 | POST | `/api/v1/chemistry/sa-score` | `src/pharmaml/api/routes/chemistry.py:929` | `services/chemistry/client.ts:696 saScoreApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 36 | POST | `/api/v1/chemistry/standardize` | `src/pharmaml/api/routes/chemistry.py:726` | `services/chemistry/client.ts:280 chemistryApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 59 | GET | `/api/v1/cleaning` | `src/pharmaml/api/routes/cleaning.py:147` | `services/ml/dataCleaning.ts:282 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 61 | POST | `/api/v1/cleaning/apply` | `src/pharmaml/api/routes/cleaning.py:166` | `services/ml/dataCleaning.ts:328 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 63 | GET | `/api/v1/cleaning/derived` | `src/pharmaml/api/routes/cleaning.py:211` | `services/ml/dataCleaning.ts:358 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 60 | POST | `/api/v1/cleaning/preview` | `src/pharmaml/api/routes/cleaning.py:153` | `services/ml/dataCleaning.ts:310 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 62 | POST | `/api/v1/cleaning/undo` | `src/pharmaml/api/routes/cleaning.py:198` | `services/ml/dataCleaning.ts:349 cleaningApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 208 | GET | `/api/v1/database` | `src/pharmaml/api/routes/database.py:71` | `services/database/client.ts:209 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 214 | POST | `/api/v1/database/backup` | `src/pharmaml/api/routes/database.py:150` | `services/database/client.ts:226 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 209 | GET | `/api/v1/database/jobs` | `src/pharmaml/api/routes/database.py:90` | `services/database/client.ts:215 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 210 | GET | `/api/v1/database/preferences` | `src/pharmaml/api/routes/database.py:104` | `services/database/client.ts:252 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 213 | DELETE | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:140` | `services/database/client.ts:282 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 211 | GET | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:110` | — | ✓ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 212 | PUT | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:123` | `services/database/client.ts:262 databaseApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 215 | POST | `/api/v1/database/restore` | `src/pharmaml/api/routes/database.py:172` | `services/database/client.ts:239 databaseApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 40 | GET | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:574` | `services/datasets/client.ts:300 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 39 | POST | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:509` | `services/datasets/client.ts:282 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 42 | POST | `/api/v1/datasets/bulk-delete` | `src/pharmaml/api/routes/datasets.py:658` | `services/datasets/client.ts:388 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 43 | POST | `/api/v1/datasets/bulk-restore` | `src/pharmaml/api/routes/datasets.py:718` | `services/datasets/client.ts:403 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 41 | GET | `/api/v1/datasets/trash` | `src/pharmaml/api/routes/datasets.py:650` | `services/datasets/client.ts:360 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 48 | DELETE | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:843` | `services/datasets/client.ts:353 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 44 | GET | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:750` | `services/datasets/client.ts:314 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 47 | GET | `/api/v1/datasets/{dataset_id}/column/{column}` | `src/pharmaml/api/routes/datasets.py:802` | `services/datasets/client.ts:345 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 45 | GET | `/api/v1/datasets/{dataset_id}/dependencies` | `src/pharmaml/api/routes/datasets.py:759` | `services/datasets/client.ts:372 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 52 | POST | `/api/v1/datasets/{dataset_id}/endpoint` | `src/pharmaml/api/routes/datasets.py:1046` | `services/datasets/client.ts:457 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 46 | GET | `/api/v1/datasets/{dataset_id}/preview` | `src/pharmaml/api/routes/datasets.py:776` | `services/datasets/client.ts:326 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 49 | POST | `/api/v1/datasets/{dataset_id}/profile` | `src/pharmaml/api/routes/datasets.py:851` | `services/datasets/client.ts:415 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 50 | POST | `/api/v1/datasets/{dataset_id}/quality` | `src/pharmaml/api/routes/datasets.py:872` | `services/quality/client.ts:50 qualityApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 51 | POST | `/api/v1/datasets/{dataset_id}/split` | `src/pharmaml/api/routes/datasets.py:911` | `services/datasets/client.ts:427 datasetsApi()` | ✓ | ✓ | ✓ | 21 | **CONNECTED** |
| 53 | GET | `/api/v1/distributions` | `src/pharmaml/api/routes/distributions.py:98` | `services/ml/distributions.ts:152 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 58 | POST | `/api/v1/distributions/diagnostics` | `src/pharmaml/api/routes/distributions.py:137` | `services/ml/distributions.ts:270 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 54 | POST | `/api/v1/distributions/evaluate` | `src/pharmaml/api/routes/distributions.py:104` | `services/ml/distributions.ts:188 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 55 | POST | `/api/v1/distributions/quantiles` | `src/pharmaml/api/routes/distributions.py:113` | `services/ml/distributions.ts:212 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 56 | POST | `/api/v1/distributions/sample` | `src/pharmaml/api/routes/distributions.py:119` | `services/ml/distributions.ts:229 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 57 | POST | `/api/v1/distributions/summary` | `src/pharmaml/api/routes/distributions.py:131` | `services/ml/distributions.ts:248 distributionsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 91 | POST | `/api/v1/dl/autoencoder-encode` | `src/pharmaml/api/routes/dl.py:1376` | `services/dl/client.ts:1125 dlApi()`<br>`services/dl/client.ts:2381 parseAutoencoderTrainResult()` *(indirect)* | ✓ | — | ✓ | 8 | **CONNECTED** |
| 90 | POST | `/api/v1/dl/autoencoder-train` | `src/pharmaml/api/routes/dl.py:1327` | `services/dl/client.ts:1091 dlApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 89 | POST | `/api/v1/dl/cnn-predict` | `src/pharmaml/api/routes/dl.py:1220` | `features/dl/DLPage.tsx:4513 DLPage()` *(indirect)*<br>`services/dl/client.ts:1061 dlApi()` | ✓ | — | ✓ | 17 | **CONNECTED** |
| 88 | POST | `/api/v1/dl/cnn-train` | `src/pharmaml/api/routes/dl.py:1130` | `services/dl/client.ts:1028 dlApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 93 | POST | `/api/v1/dl/efficiency` | `src/pharmaml/api/routes/dl.py:1686` | `services/dl/client.ts:827 dlApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 92 | POST | `/api/v1/dl/gnn-explain` | `src/pharmaml/api/routes/dl.py:1485` | `features/dl/DLPage.tsx:3885 DLPage()` *(indirect)*<br>`services/dl/client.ts:804 dlApi()` | ✓ | ✓ | ✓ | 17 | **CONNECTED** |
| 87 | POST | `/api/v1/dl/gnn-predict` | `src/pharmaml/api/routes/dl.py:991` | `features/dl/DLPage.tsx:3790 DLPage()` *(indirect)*<br>`services/dl/client.ts:776 dlApi()` | ✓ | — | ✓ | 17 | **CONNECTED** |
| 86 | POST | `/api/v1/dl/gnn-train` | `src/pharmaml/api/routes/dl.py:909` | `services/dl/client.ts:746 dlApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 95 | POST | `/api/v1/dl/mpnn-predict` | `src/pharmaml/api/routes/dl.py:2292` | `features/dl/DLPage.tsx:4220 DLPage()` *(indirect)*<br>`services/dl/client.ts:889 dlApi()` | ✓ | ✓ | ✓ | 17 | **CONNECTED** |
| 94 | POST | `/api/v1/dl/mpnn-train` | `src/pharmaml/api/routes/dl.py:2155` | `features/dl/DLPage.tsx:4056 DLPage()` *(indirect)*<br>`services/dl/client.ts:861 dlApi()` | ✓ | ✓ | ✓ | 17 | **CONNECTED** |
| 84 | GET | `/api/v1/dl/networks` | `src/pharmaml/api/routes/dl.py:411` | `services/dl/client.ts:648 dlApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 85 | POST | `/api/v1/dl/train` | `src/pharmaml/api/routes/dl.py:539` | `services/dl/client.ts:695 dlApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 127 | POST | `/api/v1/docking/campaign` | `src/pharmaml/api/routes/docking.py:1488` | `services/docking/client.ts:1056 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 128 | GET | `/api/v1/docking/campaign/{campaign_id}/census` | `src/pharmaml/api/routes/docking.py:1708` | `services/docking/client.ts:1081 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 122 | POST | `/api/v1/docking/contacts` | `src/pharmaml/api/routes/docking.py:921` | `services/docking/client.ts:923 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 126 | POST | `/api/v1/docking/dock` | `src/pharmaml/api/routes/docking.py:1328` | `services/docking/client.ts:981 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 114 | POST | `/api/v1/docking/dockstring/objective` | `src/pharmaml/api/routes/docking.py:398` | `services/docking/client.ts:720 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 112 | GET | `/api/v1/docking/dockstring/targets` | `src/pharmaml/api/routes/docking.py:372` | `services/docking/client.ts:678 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 113 | GET | `/api/v1/docking/dockstring/targets/{name}` | `src/pharmaml/api/routes/docking.py:381` | `services/docking/client.ts:701 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 111 | GET | `/api/v1/docking/engines` | `src/pharmaml/api/routes/docking.py:360` | `services/docking/client.ts:670 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 124 | POST | `/api/v1/docking/figures/{family}` | `src/pharmaml/api/routes/docking.py:1107` | `services/docking/client.ts:1186 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 125 | POST | `/api/v1/docking/grid-site/preview` | `src/pharmaml/api/routes/docking.py:1151` | `services/docking/client.ts:1021 dockingApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 117 | POST | `/api/v1/docking/import` | `src/pharmaml/api/routes/docking.py:679` | `services/docking/client.ts:819 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 116 | POST | `/api/v1/docking/ligand/pdbqt` | `src/pharmaml/api/routes/docking.py:501` | `services/docking/client.ts:782 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 119 | POST | `/api/v1/docking/parse/dlg` | `src/pharmaml/api/routes/docking.py:859` | `services/docking/client.ts:852 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 118 | POST | `/api/v1/docking/parse/vina` | `src/pharmaml/api/routes/docking.py:839` | `services/docking/client.ts:836 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 123 | POST | `/api/v1/docking/pose-rmsd` | `src/pharmaml/api/routes/docking.py:958` | `services/docking/client.ts:941 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 115 | POST | `/api/v1/docking/receptor/prepare` | `src/pharmaml/api/routes/docking.py:404` | `services/docking/client.ts:755 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 120 | POST | `/api/v1/docking/scoring/consensus` | `src/pharmaml/api/routes/docking.py:882` | `services/docking/client.ts:871 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 121 | POST | `/api/v1/docking/scoring/ligand-efficiency` | `src/pharmaml/api/routes/docking.py:909` | `services/docking/client.ts:900 dockingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 179 | POST | `/api/v1/drugresponse/analyze` | `src/pharmaml/api/routes/drugresponse.py:318` | `services/ml/client.ts:2802 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 178 | GET | `/api/v1/drugresponse/registry` | `src/pharmaml/api/routes/drugresponse.py:177` | `services/ml/client.ts:2782 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 175 | POST | `/api/v1/dta/features` | `src/pharmaml/api/routes/dta.py:214` | `services/ml/client.ts:2730 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 174 | GET | `/api/v1/dta/registry` | `src/pharmaml/api/routes/dta.py:121` | `services/ml/client.ts:2698 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 108 | POST | `/api/v1/generative/diffusion/sample` | `src/pharmaml/api/routes/generative.py:1167` | `services/generative/client.ts:1004 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 107 | POST | `/api/v1/generative/diffusion/train` | `src/pharmaml/api/routes/generative.py:1117` | `services/generative/client.ts:976 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 106 | POST | `/api/v1/generative/gan/sample` | `src/pharmaml/api/routes/generative.py:1015` | `services/generative/client.ts:947 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 105 | POST | `/api/v1/generative/gan/train` | `src/pharmaml/api/routes/generative.py:964` | `services/generative/client.ts:923 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 110 | POST | `/api/v1/generative/mcts-optimize` | `src/pharmaml/api/routes/generative.py:1618` | `services/generative/client.ts:757 generativeApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 104 | POST | `/api/v1/generative/metrics` | `src/pharmaml/api/routes/generative.py:844` | `services/generative/client.ts:534 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 98 | GET | `/api/v1/generative/objectives` | `src/pharmaml/api/routes/generative.py:359` | `services/generative/client.ts:546 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 103 | POST | `/api/v1/generative/optimize` | `src/pharmaml/api/routes/generative.py:672` | `services/generative/client.ts:669 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 99 | GET | `/api/v1/generative/priors` | `src/pharmaml/api/routes/generative.py:364` | `services/generative/client.ts:562 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 100 | GET | `/api/v1/generative/priors/{prior_id}` | `src/pharmaml/api/routes/generative.py:369` | `services/generative/client.ts:576 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 109 | POST | `/api/v1/generative/rl-optimize` | `src/pharmaml/api/routes/generative.py:1355` | `services/generative/client.ts:714 generativeApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 102 | POST | `/api/v1/generative/rnn/sample` | `src/pharmaml/api/routes/generative.py:548` | `services/generative/client.ts:633 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 101 | POST | `/api/v1/generative/rnn/train` | `src/pharmaml/api/routes/generative.py:482` | `services/generative/client.ts:606 generativeApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 4 | GET | `/api/v1/glossary` | `src/pharmaml/api/routes/glossary.py:26` | `services/glossary/client.ts:104 glossary()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 1 | GET | `/api/v1/health` | `src/pharmaml/api/routes/health.py:19` | `services/api/startup.ts:224 wireAndVerify()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 5 | GET | `/api/v1/jobs` | `src/pharmaml/api/routes/jobs.py:30` | `services/jobs/client.ts:28 jobsApi()` *(indirect)*<br>`services/jobs/client.ts:29 jobsApi()` *(indirect)* | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 6 | GET | `/api/v1/jobs/{job_id}` | `src/pharmaml/api/routes/jobs.py:35` | `services/jobs/client.ts:42 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 8 | POST | `/api/v1/jobs/{job_id}/cancel` | `src/pharmaml/api/routes/jobs.py:62` | `services/jobs/client.ts:62 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 7 | GET | `/api/v1/jobs/{job_id}/result` | `src/pharmaml/api/routes/jobs.py:45` | `services/jobs/client.ts:51 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 145 | POST | `/api/v1/md/analyze` | `src/pharmaml/api/routes/md.py:701` | `services/md/client.ts:681 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 143 | GET | `/api/v1/md/catalog` | `src/pharmaml/api/routes/md.py:362` | `services/md/client.ts:587 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 148 | POST | `/api/v1/md/cv` | `src/pharmaml/api/routes/md.py:1024` | `services/md/client.ts:892 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 150 | POST | `/api/v1/md/enm` | `src/pharmaml/api/routes/md.py:1174` | `services/md/client.ts:716 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 146 | POST | `/api/v1/md/hbond` | `src/pharmaml/api/routes/md.py:745` | `services/md/client.ts:785 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 153 | POST | `/api/v1/md/load` | `src/pharmaml/api/routes/md.py:1388` | `services/md/client.ts:642 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 151 | POST | `/api/v1/md/pca` | `src/pharmaml/api/routes/md.py:1196` | `services/md/client.ts:735 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 147 | POST | `/api/v1/md/plif` | `src/pharmaml/api/routes/md.py:910` | `services/md/client.ts:830 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 152 | POST | `/api/v1/md/study` | `src/pharmaml/api/routes/md.py:1307` | `services/md/client.ts:938 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 144 | POST | `/api/v1/md/synthetic` | `src/pharmaml/api/routes/md.py:553` | `services/md/client.ts:612 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 149 | POST | `/api/v1/md/xvg` | `src/pharmaml/api/routes/md.py:1146` | `services/md/client.ts:698 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 74 | POST | `/api/v1/ml/drift` | `src/pharmaml/api/routes/ml.py:1251` | `services/ml/client.ts:2570 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 73 | POST | `/api/v1/ml/explain` | `src/pharmaml/api/routes/ml.py:1143` | `services/ml/client.ts:2432 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 75 | POST | `/api/v1/ml/feature-selection` | `src/pharmaml/api/routes/ml.py:1376` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 66 | GET | `/api/v1/ml/models` | `src/pharmaml/api/routes/ml.py:239` | `services/ml/client.ts:2267 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 71 | POST | `/api/v1/ml/predict` | `src/pharmaml/api/routes/ml.py:881` | `features/dl/DLPage.tsx:2222 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:3791 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4221 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4514 DLPage()` *(indirect)*<br>`features/dl/DLPage.tsx:4754 DLPage()` *(indirect)*<br>`services/ml/client.ts:2410 mlApi()` | ✓ | — | ✓ | 31 | **CONNECTED** |
| 72 | POST | `/api/v1/ml/report` | `src/pharmaml/api/routes/ml.py:981` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 70 | POST | `/api/v1/ml/train` | `src/pharmaml/api/routes/ml.py:701` | `services/ml/client.ts:2383 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 67 | GET | `/api/v1/ml/trained` | `src/pharmaml/api/routes/ml.py:250` | `services/ml/client.ts:2283 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 69 | DELETE | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:263` | `services/ml/client.ts:2312 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 68 | GET | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:255` | `services/ml/client.ts:2297 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 168 | GET | `/api/v1/model-evaluation/catalog` | `src/pharmaml/api/routes/model_evaluation.py:122` | `services/ml/client.ts:7771 modelEvaluationApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 170 | POST | `/api/v1/model-evaluation/conformal-classification` | `src/pharmaml/api/routes/model_evaluation.py:349` | `services/ml/client.ts:7807 modelEvaluationApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 169 | POST | `/api/v1/model-evaluation/conformal-regression` | `src/pharmaml/api/routes/model_evaluation.py:256` | `services/ml/client.ts:7783 modelEvaluationApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 171 | POST | `/api/v1/model-evaluation/coverage-diagnostics` | `src/pharmaml/api/routes/model_evaluation.py:436` | `services/ml/client.ts:7830 modelEvaluationApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 183 | POST | `/api/v1/multiobjective/optimize` | `src/pharmaml/api/routes/multiobjective.py:398` | `services/ml/client.ts:2892 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 182 | GET | `/api/v1/multiobjective/registry` | `src/pharmaml/api/routes/multiobjective.py:220` | `services/ml/client.ts:2867 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 187 | GET | `/api/v1/multiresponse/models` | `src/pharmaml/api/routes/multiresponse.py:401` | `services/ml/client.ts:2974 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 186 | POST | `/api/v1/multiresponse/predict` | `src/pharmaml/api/routes/multiresponse.py:372` | `services/ml/client.ts:2955 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 184 | GET | `/api/v1/multiresponse/registry` | `src/pharmaml/api/routes/multiresponse.py:190` | `services/ml/client.ts:2913 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 185 | POST | `/api/v1/multiresponse/train` | `src/pharmaml/api/routes/multiresponse.py:210` | `services/ml/client.ts:2937 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 181 | POST | `/api/v1/pharmacogenomics/analyze` | `src/pharmaml/api/routes/pharmacogenomics.py:303` | `services/ml/client.ts:2845 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 180 | GET | `/api/v1/pharmacogenomics/registry` | `src/pharmaml/api/routes/pharmacogenomics.py:147` | `services/ml/client.ts:2820 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 133 | POST | `/api/v1/pkpd/bateman` | `src/pharmaml/api/routes/pkpd.py:295` | `services/pkpd/client.ts:668 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 129 | GET | `/api/v1/pkpd/catalog` | `src/pharmaml/api/routes/pkpd.py:209` | `services/pkpd/client.ts:598 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 137 | POST | `/api/v1/pkpd/ddi` | `src/pharmaml/api/routes/pkpd.py:562` | `services/pkpd/client.ts:839 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 132 | POST | `/api/v1/pkpd/iv-bolus` | `src/pharmaml/api/routes/pkpd.py:276` | `services/pkpd/client.ts:653 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 130 | POST | `/api/v1/pkpd/nca` | `src/pharmaml/api/routes/pkpd.py:234` | `services/pkpd/client.ts:616 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 142 | POST | `/api/v1/pkpd/nlme/diagnostics` | `src/pharmaml/api/routes/pkpd.py:1267` | `services/pkpd/client.ts:2162 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 141 | POST | `/api/v1/pkpd/nlme/fit` | `src/pharmaml/api/routes/pkpd.py:1203` | `services/pkpd/client.ts:2118 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 136 | POST | `/api/v1/pkpd/ode` | `src/pharmaml/api/routes/pkpd.py:408` | `services/pkpd/client.ts:726 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 135 | POST | `/api/v1/pkpd/pbpk` | `src/pharmaml/api/routes/pkpd.py:335` | `services/pkpd/client.ts:753 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 139 | POST | `/api/v1/pkpd/pd` | `src/pharmaml/api/routes/pkpd.py:918` | `services/pkpd/client.ts:773 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 140 | POST | `/api/v1/pkpd/population` | `src/pharmaml/api/routes/pkpd.py:1005` | `services/pkpd/client.ts:804 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 138 | POST | `/api/v1/pkpd/sensitivity` | `src/pharmaml/api/routes/pkpd.py:795` | `services/pkpd/client.ts:865 pkpdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 131 | POST | `/api/v1/pkpd/steady-state` | `src/pharmaml/api/routes/pkpd.py:264` | `services/pkpd/client.ts:639 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 134 | POST | `/api/v1/pkpd/superposition` | `src/pharmaml/api/routes/pkpd.py:311` | `services/pkpd/client.ts:691 pkpdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 201 | POST | `/api/v1/reinforce/evaluate` | `src/pharmaml/api/routes/reinforce.py:233` | `services/ml/unsupervised.ts:598 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 199 | GET | `/api/v1/reinforce/methods` | `src/pharmaml/api/routes/reinforce.py:152` | `services/ml/unsupervised.ts:563 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 200 | POST | `/api/v1/reinforce/train` | `src/pharmaml/api/routes/reinforce.py:212` | `services/ml/unsupervised.ts:584 reinforceApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 176 | GET | `/api/v1/repurposing/registry` | `src/pharmaml/api/routes/repurposing.py:128` | `services/ml/client.ts:2746 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 177 | POST | `/api/v1/repurposing/screen` | `src/pharmaml/api/routes/repurposing.py:238` | `services/ml/client.ts:2765 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 192 | POST | `/api/v1/rsm/contour` | `src/pharmaml/api/routes/rsm.py:528` | `services/ml/client.ts:3081 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 189 | POST | `/api/v1/rsm/design` | `src/pharmaml/api/routes/rsm.py:283` | `services/ml/client.ts:3028 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 190 | POST | `/api/v1/rsm/fit` | `src/pharmaml/api/routes/rsm.py:311` | `services/ml/client.ts:3050 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 194 | GET | `/api/v1/rsm/models` | `src/pharmaml/api/routes/rsm.py:579` | `services/ml/client.ts:3111 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 193 | POST | `/api/v1/rsm/optimize` | `src/pharmaml/api/routes/rsm.py:552` | `services/ml/client.ts:3099 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 191 | POST | `/api/v1/rsm/predict` | `src/pharmaml/api/routes/rsm.py:506` | `services/ml/client.ts:3065 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 188 | GET | `/api/v1/rsm/registry` | `src/pharmaml/api/routes/rsm.py:270` | `services/ml/client.ts:3012 mlApi()` | ✓ | ✓ | ✓ | 22 | **CONNECTED** |
| 223 | GET | `/api/v1/runs` | `src/pharmaml/api/routes/runs.py:41` | `services/runs/client.ts:76 runsApi()` *(indirect)*<br>`services/runs/client.ts:76 runsApi()` *(indirect)* | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 225 | POST | `/api/v1/runs/bulk-delete` | `src/pharmaml/api/routes/runs.py:140` | `services/runs/client.ts:119 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 226 | POST | `/api/v1/runs/bulk-restore` | `src/pharmaml/api/routes/runs.py:191` | `services/runs/client.ts:128 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 229 | POST | `/api/v1/runs/compare` | `src/pharmaml/api/routes/runs.py:253` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 224 | GET | `/api/v1/runs/trash` | `src/pharmaml/api/routes/runs.py:132` | `services/runs/client.ts:99 runsApi()` | ✓ | — | — | 2 | **CONNECTED** |
| 227 | GET | `/api/v1/runs/{run_id}` | `src/pharmaml/api/routes/runs.py:221` | `services/runs/client.ts:89 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 228 | GET | `/api/v1/runs/{run_id}/environment-card` | `src/pharmaml/api/routes/runs.py:231` | — | ✓ | ✓ | ✓ | — | **BACKEND-ONLY** |
| 220 | GET | `/api/v1/samples` | `src/pharmaml/api/routes/samples.py:658` | `services/samples/client.ts:121 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 222 | POST | `/api/v1/samples/{sample_id}/load` | `src/pharmaml/api/routes/samples.py:727` | `services/samples/client.ts:133 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 221 | GET | `/api/v1/samples/{sample_id}/preview` | `src/pharmaml/api/routes/samples.py:686` | `services/samples/client.ts:126 samplesApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 64 | GET | `/api/v1/sampling` | `src/pharmaml/api/routes/sampling.py:84` | `services/ml/dataCleaning.ts:384 samplingApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 65 | POST | `/api/v1/sampling/draw` | `src/pharmaml/api/routes/sampling.py:90` | `services/ml/dataCleaning.ts:426 samplingApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 97 | POST | `/api/v1/semi-supervised/evaluate` | `src/pharmaml/api/routes/semi_supervised.py:303` | `services/ml/client.ts:2640 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 96 | POST | `/api/v1/semi-supervised/train` | `src/pharmaml/api/routes/semi_supervised.py:192` | `services/ml/client.ts:2602 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 219 | POST | `/api/v1/system/cache/cleanup` | `src/pharmaml/api/routes/system.py:778` | `services/system/client.ts:81 systemApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 217 | GET | `/api/v1/system/diagnostics` | `src/pharmaml/api/routes/system.py:704` | `services/system/client.ts:70 systemApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 218 | GET | `/api/v1/system/presets` | `src/pharmaml/api/routes/system.py:723` | `services/system/client.ts:93 systemApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 216 | GET | `/api/v1/system/resources` | `src/pharmaml/api/routes/system.py:337` | `services/system/client.ts:58 systemApi()` | ✓ | ✓ | ✓ | 7 | **CONNECTED** |
| 197 | POST | `/api/v1/unsupervised/anomaly` | `src/pharmaml/api/routes/unsupervised.py:498` | `services/ml/unsupervised.ts:531 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 196 | POST | `/api/v1/unsupervised/cluster` | `src/pharmaml/api/routes/unsupervised.py:451` | `services/ml/unsupervised.ts:517 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 195 | GET | `/api/v1/unsupervised/methods` | `src/pharmaml/api/routes/unsupervised.py:379` | `services/ml/unsupervised.ts:496 unsupervisedApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 198 | POST | `/api/v1/unsupervised/pca` | `src/pharmaml/api/routes/unsupervised.py:572` | `services/ml/unsupervised.ts:549 unsupervisedApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 154 | GET | `/api/v1/visualization/catalog` | `src/pharmaml/api/routes/visualization.py:265` | `services/visualization/client.ts:479 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 156 | POST | `/api/v1/visualization/chem` | `src/pharmaml/api/routes/visualization.py:483` | `services/visualization/client.ts:545 vizApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 157 | POST | `/api/v1/visualization/concentration-profile` | `src/pharmaml/api/routes/visualization.py:630` | `services/visualization/client.ts:568 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 158 | POST | `/api/v1/visualization/dose-accumulation` | `src/pharmaml/api/routes/visualization.py:656` | `services/visualization/client.ts:595 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 160 | POST | `/api/v1/visualization/interactive` | `src/pharmaml/api/routes/visualization.py:825` | `services/visualization/client.ts:657 vizApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 159 | POST | `/api/v1/visualization/md-series` | `src/pharmaml/api/routes/visualization.py:695` | `services/md/client.ts:968 mdApi()`<br>`services/visualization/client.ts:621 vizApi()` | ✓ | — | ✓ | 7 | **CONNECTED** |
| 162 | POST | `/api/v1/visualization/report` | `src/pharmaml/api/routes/visualization.py:1124` | `services/visualization/client.ts:717 vizApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 155 | POST | `/api/v1/visualization/stat` | `src/pharmaml/api/routes/visualization.py:322` | `features/datasets/DatasetsPage.tsx:1431 DatasetsPage()`<br>`services/visualization/client.ts:514 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 161 | POST | `/api/v1/visualization/table` | `src/pharmaml/api/routes/visualization.py:986` | `features/datasets/DatasetsPage.tsx:1224 DatasetsPage()`<br>`features/dl/DLPage.tsx:1599 DLPage()`<br>`features/ml/MLPage.tsx:4097 MLPage()`<br>`services/docking/client.ts:1213 dockingApi()`<br>`services/generative/client.ts:890 generativeApi()`<br>`services/md/client.ts:995 mdApi()`<br>`services/pkpd/client.ts:982 pkpdApi()`<br>`services/visualization/client.ts:684 vizApi()` | ✓ | — | ✓ | 44 | **CONNECTED** |
| 205 | POST | `/api/v1/workflow/run` | `src/pharmaml/api/routes/workflow.py:246` | `services/ml/client.ts:3199 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 206 | GET | `/api/v1/workflow/runs` | `src/pharmaml/api/routes/workflow.py:345` | `services/ml/client.ts:3212 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 207 | GET | `/api/v1/workflow/runs/{run_id}` | `src/pharmaml/api/routes/workflow.py:358` | — | ✓ | — | ✓ | — | **BACKEND-ONLY** |
| 202 | GET | `/api/v1/workflow/steps` | `src/pharmaml/api/routes/workflow.py:171` | `services/ml/client.ts:3151 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 203 | GET | `/api/v1/workflow/templates` | `src/pharmaml/api/routes/workflow.py:223` | `services/ml/client.ts:3164 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |
| 204 | POST | `/api/v1/workflow/validate` | `src/pharmaml/api/routes/workflow.py:230` | `services/ml/client.ts:3179 mlApi()` | ✓ | — | ✓ | 22 | **CONNECTED** |

## 4. BACKEND-ONLY lanes (no frontend REST caller — classified)

These lanes ship in the backend contract (schema + api tests)
without a SPA call site. Every one is classified below with its
reason — recorded honestly, never laundered as "connected". A
lane missing from the classification table renders as
**UNCLASSIFIED** (the check gate fails on it).

| Method | Path | Backend anchor | Why it has no SPA caller |
| --- | --- | --- | --- |
| GET | `/api/v1/capabilities/{capability_id}` | `src/pharmaml/api/routes/capabilities.py:42` | single-capability detail lane — the census card consumes the LIST lane (/api/v1/capabilities) and renders rows inline; no per-capability detail view exists yet |
| GET | `/api/v1/amr/organisms/{tax_id}` | `src/pharmaml/api/routes/amr.py:258` | single-organism detail lane — the Bacteriology page filters the organism LIST client-side (the list lane carries the full rows) |
| GET | `/api/v1/amr/breakpoints/providers` | `src/pharmaml/api/routes/amr.py:373` | the versioned breakpoint-provider registry — consumed by the api suite (tests/api/test_amr.py) and cited in the amr client's docstring; no dedicated UI card (the provider versions ride each breakpoint row's provenance instead) |
| POST | `/api/v1/amr/surveillance/import` | `src/pharmaml/api/routes/amr.py:556` | the GLASS/WHO surveillance-data import lane — implemented + api-tested backend-side; the UI import card was never built (the part24 honest queue; no fabricated frontend claim) |
| GET | `/api/v1/amr/taxonomy/imports` | `src/pharmaml/api/routes/amr.py:766` | the taxonomy-import session-history lane — the backend + api tests shipped in r423; the SPA client lane was NOT shipped (this audit's finding: the r423 'three new client lanes' phrasing overcounted — workspace-audit + taxonomy/import are called, the history GET is not) |
| POST | `/api/v1/ml/report` | `src/pharmaml/api/routes/ml.py:981` | the ML report-generation lane (PDF/DOCX artifact pipeline) — api-tested; the reports surface through the artifacts + runs lanes rather than a direct SPA call |
| POST | `/api/v1/ml/feature-selection` | `src/pharmaml/api/routes/ml.py:1376` | the leakage-safe Top-K feature-selection lane (part25 Phase 3) — api-tested; the ML page's featurization cards ride the dataset frames-register lane instead; no direct SPA call yet |
| GET | `/api/v1/applicability-domain/catalog` | `src/pharmaml/api/routes/applicability_domain.py:110` | the AD-method catalog lane — api-tested; the ML page's AD cards hardcode their method pickers against the four analyze lanes (analyze/leverage-williams/knn/domain-box are all called) |
| GET | `/api/v1/workflow/runs/{run_id}` | `src/pharmaml/api/routes/workflow.py:358` | the single-workflow-run detail lane — the workflow history card consumes the LIST lane (/api/v1/workflow/runs) which carries the full records; no per-run drill-down view exists |
| GET | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:110` | the single-preference read lane — the preferences card consumes the LIST lane and the PUT/DELETE lanes (both called); reads go through the list, so the per-key GET rides unused |
| GET | `/api/v1/runs/{run_id}/environment-card` | `src/pharmaml/api/routes/runs.py:231` | the run environment-card lane (part24 G-9) — the card data rides the full run record (GET /api/v1/runs/{run_id}, called) in the lineage drill-down; the standalone card endpoint has no SPA consumer |
| POST | `/api/v1/runs/compare` | `src/pharmaml/api/routes/runs.py:253` | the run-comparison lane (part24 G-7) — api-tested; the comparison UI renders from the run records the lineage view already holds; no direct SPA call |
| GET | `/api/v1/audit` | `src/pharmaml/api/routes/audit.py:25` | the audit-trail read lane — consumed by the api suite and the audit report tooling; no SPA audit browser exists (single-user local product: the audit ledger is a compliance surface, not a workflow UI) |

## 5. CONTRACT-GAP lanes

None — every operation with a frontend caller carries its
generated-type pins (operationId + schemas in `api.d.ts`).

## 6. Frontend orphan call sites

None — every parsed frontend API call resolves to a live backend
route (HTTP or WebSocket).

## 7. UI consumer map (the clients and their importers)

| Client module | Importing feature/hook modules |
| --- | --- |
| `services/ml/client.ts` | `components/evaluation/CalibrationChart.tsx`, `components/evaluation/ClassMetricsTable.tsx`, `components/evaluation/ConfusionChart.tsx`, `components/evaluation/EvalRowInspector.tsx`, `components/evaluation/EvaluationCharts.tsx`, `components/evaluation/ParityChart.tsx`, `components/evaluation/PrCurveChart.tsx`, `components/evaluation/QqPlotChart.tsx`, `components/evaluation/ResidualHistogramChart.tsx`, `components/evaluation/RocCurveChart.tsx`, `components/evaluation/__tests__/EvaluationCharts.test.tsx`, `components/evaluation/exportRows.ts`, `components/registry/ModelRegistry.tsx`, `components/registry/__tests__/ModelRegistry.test.tsx`, `features/dl/DLPage.tsx`, `features/ml/MLPage.tsx`, `services/dl/client.ts`, `services/ml/__tests__/ad-distance-box.test.ts`, `services/ml/__tests__/drift.test.ts`, `services/ml/__tests__/model-evaluation.test.ts`, `services/ml/__tests__/registry.test.ts`, `services/ml/__tests__/train-split.test.ts` |
| `services/ml/algorithmCatalog.ts` | `features/ml/AlgorithmCatalogLane.tsx`, `features/ml/__tests__/AlgorithmCatalogLane.test.tsx` |
| `services/amr/client.ts` | `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/BacteriologyPage.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.workspaceAudit.test.tsx` |
| `services/artifacts/client.ts` | `components/artifacts/WorkflowArtifactsCard.tsx`, `components/registry/ModelRegistry.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionPage.test.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/InteractiveFigureLane.test.tsx`, `features/visualization/__tests__/StageDExplanationsAndWidth.test.tsx`, `features/visualization/__tests__/StatMatrixKinds.test.tsx`, `features/visualization/__tests__/VisualizationPage.test.tsx`, `services/artifacts/__tests__/download.test.ts`, `services/artifacts/download.ts`, `services/database/client.ts`, `services/dl/client.ts`, `services/docking/client.ts`, `services/generative/client.ts`, `services/md/client.ts`, `services/ml/client.ts`, `services/pkpd/client.ts`, `services/visualization/client.ts` |
| `services/dl/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/docking/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/generative/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/pkpd/client.ts` | `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `features/datasets/DatasetsPage.tsx` | `app/App.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx` |
| `services/capabilities/client.ts` | `components/system/CapabilityCensusCard.tsx`, `services/capabilities/__tests__/capabilities-client.test.ts` |
| `services/chemistry/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/datasets/DescriptorCatalogPanel.tsx`, `features/generative/GenerativePage.tsx`, `services/chemistry/__tests__/sa-score-client.test.ts` |
| `services/ml/dataCleaning.ts` | `features/ml/CleaningSamplingLane.tsx`, `features/ml/__tests__/CleaningSamplingLane.test.tsx` |
| `services/database/client.ts` | `components/system/DatabasePreferences.tsx`, `features/introduction/IntroductionPage.tsx` |
| `services/datasets/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/DLPage.tsx`, `features/generative/GenerativePage.tsx`, `features/ml/MLPage.tsx`, `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/DatasetBridgeLane.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/DatasetColumnBridge.test.tsx`, `services/datasets/__tests__/client.test.ts`, `services/ml/client.ts` |
| `services/quality/client.ts` | `components/quality/DataQualityCard.tsx`, `services/quality/__tests__/types.test.ts` |
| `services/ml/distributions.ts` | `features/ml/DistributionsLane.tsx`, `features/ml/__tests__/DistributionsLane.test.tsx` |
| `features/dl/DLPage.tsx` | `app/App.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/__tests__/CnnAutoencoderLane.test.tsx`, `features/dl/__tests__/EfficiencyLane.test.tsx`, `features/dl/__tests__/EvaluateStageCharts.test.tsx`, `features/dl/__tests__/GnnExplainLane.test.tsx`, `features/dl/__tests__/GnnLane.test.tsx`, `features/dl/__tests__/MpnnLane.test.tsx`, `features/dl/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/TuneLane.test.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts` |
| `services/glossary/client.ts` | `components/help/HelpTerm.tsx`, `services/glossary/__tests__/glossary-client.test.ts` |
| `services/api/startup.ts` | `app/StartupGate.tsx`, `app/__tests__/App.test.tsx`, `app/__tests__/StartupGate.test.tsx`, `components/settings/SettingsPanel.tsx`, `services/api/__tests__/startup.test.ts`, `services/artifacts/download.ts` |
| `services/jobs/client.ts` | `components/system/JobCenterCard.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `hooks/useJobTracking.ts`, `services/jobs/tracker.ts` |
| `services/md/client.ts` | `features/md/MDPage.tsx`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts` |
| `services/ml/unsupervised.ts` | `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx` |
| `services/runs/client.ts` | `components/runs/RunLineage.tsx`, `services/runs/__tests__/client.test.ts` |
| `services/samples/client.ts` | `components/demo/DemoDataSection.tsx`, `components/demo/__tests__/DemoDataSection.test.tsx` |
| `services/system/client.ts` | `components/settings/SettingsPanel.tsx`, `components/system/DiagnosticsCard.tsx`, `components/system/ResourceMonitor.tsx`, `components/system/__tests__/DiagnosticsCard.test.tsx`, `features/dl/DLPage.tsx`, `services/system/__tests__/client.test.ts`, `services/system/__tests__/diagnostics.test.ts` |
| `services/visualization/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/generative/GenerativePage.tsx`, `features/visualization/VisualizationPage.tsx` |
| `features/ml/MLPage.tsx` | `app/App.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/CnnAutoencoderLane.test.tsx`, `features/dl/__tests__/EfficiencyLane.test.tsx`, `features/dl/__tests__/EvaluateStageCharts.test.tsx`, `features/dl/__tests__/GnnExplainLane.test.tsx`, `features/dl/__tests__/GnnLane.test.tsx`, `features/dl/__tests__/MpnnLane.test.tsx`, `features/dl/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/__tests__/TuneLane.test.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/AdmetLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/DrugResponseLane.test.tsx`, `features/ml/__tests__/DtaLane.test.tsx`, `features/ml/__tests__/MultiobjectiveLane.test.tsx`, `features/ml/__tests__/MultiresponseLane.test.tsx`, `features/ml/__tests__/PharmacogenomicsLane.test.tsx`, `features/ml/__tests__/RepurposingLane.test.tsx`, `features/ml/__tests__/RsmLane.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/WorkflowBuilderLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/visualization/VisualizationPage.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |

## 8. Reproduction

```bash
cd pharma-ml-toolkit
python tools/connection_audit.py --report   # regenerate this file
python tools/connection_audit.py --check    # CI-style gate (exit 1 on red lanes)
```

Generated at HEAD `da722922` — round 425 (the 218th recorded run).
