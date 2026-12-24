# BACKEND-TO-FRONTEND CONNECTION AUDIT — round 424 (the 217th recorded run)

Executed on the standing directive: *"thoroughly check the connection of
backend to frontend codes one by one (ignore previous reports and do the
entire check from the beginning)"*. Every row in this report is derived
from LIVE evidence produced by `tools/connection_audit.py` at HEAD
`2000dd57` — the real app assembled in-memory, the committed contract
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
   244 live operations: the backend anchor, the frontend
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
| Live OpenAPI paths | 237 | measured |
| Live HTTP operations (method × path) | 244 | measured |
| Live schema components | 179 | measured |
| Frontend API call sites | 289 | parsed |
| Committed contract == live schema | YES | VERIFIED |
| Operations CONNECTED (caller + type pins) | 243 | see §3 |
| Operations BACKEND-ONLY (no frontend caller) | 0 | classified §5 |
| Operations with a CONTRACT-GAP | 1 | FAIL — see §6 |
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
| 183 | GET | `/api/v1/admet/endpoints` | `src/pharmaml/api/routes/admet.py:98` | `services/ml/client.ts:2978 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 184 | POST | `/api/v1/admet/score` | `src/pharmaml/api/routes/admet.py:135` | `services/ml/client.ts:2993 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 32 | GET | `/api/v1/algorithms` | `src/pharmaml/api/routes/algorithms.py:43` | `services/ml/algorithmCatalog.ts:130 algorithmsApi()`<br>`services/ml/algorithmCatalog.ts:133 algorithmsApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 33 | GET | `/api/v1/algorithms/search` | `src/pharmaml/api/routes/algorithms.py:56` | `services/ml/algorithmCatalog.ts:176 algorithmsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 34 | GET | `/api/v1/algorithms/{name}` | `src/pharmaml/api/routes/algorithms.py:70` | `services/ml/algorithmCatalog.ts:168 algorithmsApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 9 | GET | `/api/v1/amr` | `src/pharmaml/api/routes/amr.py:309` | `services/amr/client.ts:967 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 22 | POST | `/api/v1/amr/antibiogram` | `src/pharmaml/api/routes/amr.py:689` | `services/amr/client.ts:1104 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 12 | GET | `/api/v1/amr/antibiotics` | `src/pharmaml/api/routes/amr.py:345` | `services/amr/client.ts:986 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 17 | POST | `/api/v1/amr/ast/interpret` | `src/pharmaml/api/routes/amr.py:466` | `services/amr/client.ts:1046 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 16 | GET | `/api/v1/amr/breakpoints/providers` | `src/pharmaml/api/routes/amr.py:452` | `services/amr/client.ts:1005 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 28 | POST | `/api/v1/amr/export/report` | `src/pharmaml/api/routes/amr.py:1026` | `services/amr/client.ts:1123 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 27 | POST | `/api/v1/amr/figures/{family}` | `src/pharmaml/api/routes/amr.py:961` | `services/amr/client.ts:1242 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 21 | GET | `/api/v1/amr/genomes/uploads` | `src/pharmaml/api/routes/amr.py:663` | `services/amr/client.ts:1215 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 19 | POST | `/api/v1/amr/genomics/import` | `src/pharmaml/api/routes/amr.py:571` | `services/amr/client.ts:1074 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 14 | GET | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:385` | `services/amr/client.ts:994 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 13 | POST | `/api/v1/amr/isolates` | `src/pharmaml/api/routes/amr.py:356` | `services/amr/client.ts:1013 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 15 | POST | `/api/v1/amr/isolates/demo-cohort` | `src/pharmaml/api/routes/amr.py:392` | `services/amr/client.ts:1026 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 20 | POST | `/api/v1/amr/isolates/{isolate_id}/genomes/upload` | `src/pharmaml/api/routes/amr.py:612` | `services/amr/client.ts:1204 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 25 | POST | `/api/v1/amr/ml/cohort` | `src/pharmaml/api/routes/amr.py:748` | `services/amr/client.ts:1155 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 24 | GET | `/api/v1/amr/ml/tasks` | `src/pharmaml/api/routes/amr.py:732` | `services/amr/client.ts:1143 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 26 | POST | `/api/v1/amr/ml/train` | `src/pharmaml/api/routes/amr.py:770` | `services/amr/client.ts:1167 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 10 | GET | `/api/v1/amr/organisms` | `src/pharmaml/api/routes/amr.py:319` | `services/amr/client.ts:970 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 11 | GET | `/api/v1/amr/organisms/{tax_id}` | `src/pharmaml/api/routes/amr.py:337` | `services/amr/client.ts:982 amrApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 18 | POST | `/api/v1/amr/resistance/classify` | `src/pharmaml/api/routes/amr.py:538` | `services/amr/client.ts:1052 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 23 | POST | `/api/v1/amr/surveillance/import` | `src/pharmaml/api/routes/amr.py:715` | `services/amr/client.ts:1137 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 30 | POST | `/api/v1/amr/taxonomy/import` | `src/pharmaml/api/routes/amr.py:1122` | `services/amr/client.ts:1178 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 31 | GET | `/api/v1/amr/taxonomy/imports` | `src/pharmaml/api/routes/amr.py:1164` | `services/amr/client.ts:1186 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 29 | GET | `/api/v1/amr/workspace-audit` | `src/pharmaml/api/routes/amr.py:1108` | `services/amr/client.ts:1169 amrApi()` | ✓ | — | ✓ | 11 | **CONNECTED** |
| 176 | POST | `/api/v1/applicability-domain/analyze` | `src/pharmaml/api/routes/applicability_domain.py:557` | `services/ml/client.ts:2729 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 174 | GET | `/api/v1/applicability-domain/catalog` | `src/pharmaml/api/routes/applicability_domain.py:361` | `services/ml/client.ts:3616 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 178 | POST | `/api/v1/applicability-domain/domain-box` | `src/pharmaml/api/routes/applicability_domain.py:867` | `services/ml/client.ts:2816 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 175 | POST | `/api/v1/applicability-domain/knn` | `src/pharmaml/api/routes/applicability_domain.py:417` | `services/ml/client.ts:2797 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 177 | POST | `/api/v1/applicability-domain/leverage-williams` | `src/pharmaml/api/routes/applicability_domain.py:764` | `services/ml/client.ts:2770 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 173 | POST | `/api/v1/applicability-domain/x-test` | `src/pharmaml/api/routes/applicability_domain.py:324` | `services/ml/client.ts:2687 mlApi()`<br>`services/ml/client.ts:2690 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 88 | GET | `/api/v1/artifacts` | `src/pharmaml/api/routes/artifacts.py:370` | `services/artifacts/client.ts:208 artifactsApi()` | ✓ | ✓ | ✓ | 40 | **CONNECTED** |
| 85 | POST | `/api/v1/artifacts/figure` | `src/pharmaml/api/routes/artifacts.py:341` | `services/dl/client.ts:956 dlApi()`<br>`services/docking/client.ts:1195 dockingApi()`<br>`services/generative/client.ts:821 generativeApi()`<br>`services/generative/client.ts:874 generativeApi()`<br>`services/pkpd/client.ts:912 pkpdApi()`<br>`services/pkpd/client.ts:961 pkpdApi()` | ✓ | ✓ | ✓ | 32 | **CONNECTED** |
| 87 | POST | `/api/v1/artifacts/model` | `src/pharmaml/api/routes/artifacts.py:359` | `services/dl/client.ts:983 dlApi()`<br>`services/ml/client.ts:2568 mlApi()`<br>`services/ml/client.ts:3301 mlApi()`<br>`services/ml/client.ts:3443 mlApi()` | ✓ | ✓ | ✓ | 42 | **CONNECTED** |
| 86 | POST | `/api/v1/artifacts/table` | `src/pharmaml/api/routes/artifacts.py:350` | `features/datasets/DatasetsPage.tsx:1900 DatasetsPage()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 89 | GET | `/api/v1/artifacts/workflow-summary` | `src/pharmaml/api/routes/artifacts.py:405` | `services/artifacts/client.ts:224 artifactsApi()` | ✓ | — | ✓ | 40 | **CONNECTED** |
| 92 | DELETE | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:487` | `services/artifacts/client.ts:263 artifactsApi()` | ✓ | ✓ | ✓ | 40 | **CONNECTED** |
| 90 | GET | `/api/v1/artifacts/{artifact_id}` | `src/pharmaml/api/routes/artifacts.py:417` | `services/artifacts/client.ts:255 artifactsApi()` | ✓ | ✓ | ✓ | 40 | **CONNECTED** |
| 91 | GET | `/api/v1/artifacts/{artifact_id}/download` | `src/pharmaml/api/routes/artifacts.py:441` | `services/artifacts/client.ts:282 artifactsApi()` | ✓ | ✓ | ✓ | 40 | **CONNECTED** |
| 244 | GET | `/api/v1/audit` | `src/pharmaml/api/routes/audit.py:25` | `services/audit/client.ts:112 auditApi()` *(indirect)*<br>`services/audit/client.ts:113 auditApi()` *(indirect)* | ✓ | — | ✓ | 2 | **CONNECTED** |
| 2 | GET | `/api/v1/capabilities` | `src/pharmaml/api/routes/capabilities.py:18` | `services/capabilities/client.ts:175 capabilities()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 3 | GET | `/api/v1/capabilities/{capability_id}` | `src/pharmaml/api/routes/capabilities.py:42` | `services/capabilities/client.ts:221 capability()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 35 | GET | `/api/v1/chemistry/descriptor-catalog` | `src/pharmaml/api/routes/chemistry.py:476` | `services/chemistry/client.ts:880 catalogApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 36 | POST | `/api/v1/chemistry/descriptor-estimate` | `src/pharmaml/api/routes/chemistry.py:491` | `services/chemistry/client.ts:888 catalogApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 37 | POST | `/api/v1/chemistry/descriptors` | `src/pharmaml/api/routes/chemistry.py:498` | `services/chemistry/client.ts:324 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 42 | POST | `/api/v1/chemistry/feature-frames/estimate` | `src/pharmaml/api/routes/chemistry.py:968` | `services/chemistry/client.ts:499 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 41 | POST | `/api/v1/chemistry/feature-frames/register` | `src/pharmaml/api/routes/chemistry.py:831` | `services/chemistry/client.ts:460 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 38 | POST | `/api/v1/chemistry/fingerprints` | `src/pharmaml/api/routes/chemistry.py:525` | `services/chemistry/client.ts:351 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 40 | POST | `/api/v1/chemistry/frames/register` | `src/pharmaml/api/routes/chemistry.py:620` | `services/chemistry/client.ts:419 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 44 | POST | `/api/v1/chemistry/sa-score` | `src/pharmaml/api/routes/chemistry.py:1079` | `services/chemistry/client.ts:966 saScoreApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 39 | POST | `/api/v1/chemistry/standardize` | `src/pharmaml/api/routes/chemistry.py:558` | `services/chemistry/client.ts:381 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 43 | POST | `/api/v1/chemistry/structure/svg` | `src/pharmaml/api/routes/chemistry.py:1027` | `services/chemistry/client.ts:522 chemistryApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 68 | GET | `/api/v1/cleaning` | `src/pharmaml/api/routes/cleaning.py:147` | `services/ml/dataCleaning.ts:282 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 70 | POST | `/api/v1/cleaning/apply` | `src/pharmaml/api/routes/cleaning.py:166` | `services/ml/dataCleaning.ts:328 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 72 | GET | `/api/v1/cleaning/derived` | `src/pharmaml/api/routes/cleaning.py:211` | `services/ml/dataCleaning.ts:358 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 69 | POST | `/api/v1/cleaning/preview` | `src/pharmaml/api/routes/cleaning.py:153` | `services/ml/dataCleaning.ts:310 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 71 | POST | `/api/v1/cleaning/undo` | `src/pharmaml/api/routes/cleaning.py:198` | `services/ml/dataCleaning.ts:349 cleaningApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 219 | GET | `/api/v1/database` | `src/pharmaml/api/routes/database.py:71` | `services/database/client.ts:217 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 225 | POST | `/api/v1/database/backup` | `src/pharmaml/api/routes/database.py:155` | `services/database/client.ts:234 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 220 | GET | `/api/v1/database/jobs` | `src/pharmaml/api/routes/database.py:90` | `services/database/client.ts:223 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 221 | GET | `/api/v1/database/preferences` | `src/pharmaml/api/routes/database.py:104` | `services/database/client.ts:260 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 224 | DELETE | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:144` | `services/database/client.ts:304 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 222 | GET | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:110` | `services/database/client.ts:272 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 223 | PUT | `/api/v1/database/preferences/{key}` | `src/pharmaml/api/routes/database.py:127` | `services/database/client.ts:284 databaseApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 226 | POST | `/api/v1/database/restore` | `src/pharmaml/api/routes/database.py:180` | `services/database/client.ts:247 databaseApi()` | ✓ | — | ✓ | 3 | **CONNECTED** |
| 46 | GET | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:587` | `services/datasets/client.ts:442 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 45 | POST | `/api/v1/datasets` | `src/pharmaml/api/routes/datasets.py:522` | `services/datasets/client.ts:424 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 48 | POST | `/api/v1/datasets/bulk-delete` | `src/pharmaml/api/routes/datasets.py:671` | `services/datasets/client.ts:580 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 50 | POST | `/api/v1/datasets/bulk-preview` | `src/pharmaml/api/routes/datasets.py:775` | `services/datasets/client.ts:612 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 49 | POST | `/api/v1/datasets/bulk-restore` | `src/pharmaml/api/routes/datasets.py:731` | `services/datasets/client.ts:595 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 47 | GET | `/api/v1/datasets/trash` | `src/pharmaml/api/routes/datasets.py:663` | `services/datasets/client.ts:552 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 57 | DELETE | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:1193` | `services/datasets/client.ts:545 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 51 | GET | `/api/v1/datasets/{dataset_id}` | `src/pharmaml/api/routes/datasets.py:869` | `services/datasets/client.ts:456 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 54 | GET | `/api/v1/datasets/{dataset_id}/column/{column}` | `src/pharmaml/api/routes/datasets.py:921` | `services/datasets/client.ts:487 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 56 | POST | `/api/v1/datasets/{dataset_id}/columns` | `src/pharmaml/api/routes/datasets.py:1110` | `services/datasets/client.ts:532 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 55 | POST | `/api/v1/datasets/{dataset_id}/columns/batch` | `src/pharmaml/api/routes/datasets.py:1002` | `services/datasets/client.ts:509 datasetsApi()` | ✗ | ✓ | ✓ | 97 | **CONTRACT-GAP** |
| 52 | GET | `/api/v1/datasets/{dataset_id}/dependencies` | `src/pharmaml/api/routes/datasets.py:878` | `services/datasets/client.ts:564 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 61 | POST | `/api/v1/datasets/{dataset_id}/endpoint` | `src/pharmaml/api/routes/datasets.py:1399` | `services/datasets/client.ts:666 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 53 | GET | `/api/v1/datasets/{dataset_id}/preview` | `src/pharmaml/api/routes/datasets.py:895` | `services/datasets/client.ts:468 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 58 | POST | `/api/v1/datasets/{dataset_id}/profile` | `src/pharmaml/api/routes/datasets.py:1201` | `services/datasets/client.ts:624 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 59 | POST | `/api/v1/datasets/{dataset_id}/quality` | `src/pharmaml/api/routes/datasets.py:1222` | `services/quality/client.ts:50 qualityApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 60 | POST | `/api/v1/datasets/{dataset_id}/split` | `src/pharmaml/api/routes/datasets.py:1261` | `services/datasets/client.ts:636 datasetsApi()` | ✓ | ✓ | ✓ | 97 | **CONNECTED** |
| 62 | GET | `/api/v1/distributions` | `src/pharmaml/api/routes/distributions.py:98` | `services/ml/distributions.ts:152 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 67 | POST | `/api/v1/distributions/diagnostics` | `src/pharmaml/api/routes/distributions.py:137` | `services/ml/distributions.ts:270 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 63 | POST | `/api/v1/distributions/evaluate` | `src/pharmaml/api/routes/distributions.py:104` | `services/ml/distributions.ts:188 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 64 | POST | `/api/v1/distributions/quantiles` | `src/pharmaml/api/routes/distributions.py:113` | `services/ml/distributions.ts:212 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 65 | POST | `/api/v1/distributions/sample` | `src/pharmaml/api/routes/distributions.py:119` | `services/ml/distributions.ts:229 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 66 | POST | `/api/v1/distributions/summary` | `src/pharmaml/api/routes/distributions.py:131` | `services/ml/distributions.ts:248 distributionsApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 100 | POST | `/api/v1/dl/autoencoder-encode` | `src/pharmaml/api/routes/dl.py:1058` | `services/dl/client.ts:1129 dlApi()`<br>`services/dl/client.ts:2385 parseAutoencoderTrainResult()` *(indirect)* | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 99 | POST | `/api/v1/dl/autoencoder-train` | `src/pharmaml/api/routes/dl.py:1009` | `services/dl/client.ts:1095 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 98 | POST | `/api/v1/dl/cnn-predict` | `src/pharmaml/api/routes/dl.py:919` | `services/dl/client.ts:1065 dlApi()`<br>`services/i18n/en.ts:1631 en()` *(indirect)*<br>`services/i18n/fa.ts:1373 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 97 | POST | `/api/v1/dl/cnn-train` | `src/pharmaml/api/routes/dl.py:829` | `services/dl/client.ts:1032 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 102 | POST | `/api/v1/dl/efficiency` | `src/pharmaml/api/routes/dl.py:1368` | `services/dl/client.ts:827 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 101 | POST | `/api/v1/dl/gnn-explain` | `src/pharmaml/api/routes/dl.py:1167` | `services/dl/client.ts:804 dlApi()`<br>`services/i18n/en.ts:1570 en()` *(indirect)*<br>`services/i18n/fa.ts:1312 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 96 | POST | `/api/v1/dl/gnn-predict` | `src/pharmaml/api/routes/dl.py:716` | `services/dl/client.ts:776 dlApi()`<br>`services/i18n/en.ts:1560 en()` *(indirect)*<br>`services/i18n/fa.ts:1302 <module>()` *(indirect)* | ✓ | — | ✓ | 13 | **CONNECTED** |
| 95 | POST | `/api/v1/dl/gnn-train` | `src/pharmaml/api/routes/dl.py:634` | `services/dl/client.ts:746 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 104 | POST | `/api/v1/dl/mpnn-predict` | `src/pharmaml/api/routes/dl.py:1800` | `services/dl/client.ts:889 dlApi()`<br>`services/i18n/en.ts:1601 en()` *(indirect)*<br>`services/i18n/fa.ts:1343 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 103 | POST | `/api/v1/dl/mpnn-train` | `src/pharmaml/api/routes/dl.py:1663` | `services/dl/client.ts:861 dlApi()`<br>`services/i18n/en.ts:1591 en()` *(indirect)*<br>`services/i18n/fa.ts:1333 <module>()` *(indirect)* | ✓ | ✓ | ✓ | 13 | **CONNECTED** |
| 93 | GET | `/api/v1/dl/networks` | `src/pharmaml/api/routes/dl.py:336` | `services/dl/client.ts:648 dlApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 94 | POST | `/api/v1/dl/train` | `src/pharmaml/api/routes/dl.py:401` | `services/dl/client.ts:695 dlApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 137 | POST | `/api/v1/docking/campaign` | `src/pharmaml/api/routes/docking.py:1520` | `services/docking/client.ts:1113 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 138 | GET | `/api/v1/docking/campaign/{campaign_id}/census` | `src/pharmaml/api/routes/docking.py:1672` | `services/docking/client.ts:1138 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 132 | POST | `/api/v1/docking/contacts` | `src/pharmaml/api/routes/docking.py:868` | `services/docking/client.ts:980 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 136 | POST | `/api/v1/docking/dock` | `src/pharmaml/api/routes/docking.py:1360` | `services/docking/client.ts:1038 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 124 | POST | `/api/v1/docking/dockstring/objective` | `src/pharmaml/api/routes/docking.py:416` | `services/docking/client.ts:777 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 122 | GET | `/api/v1/docking/dockstring/targets` | `src/pharmaml/api/routes/docking.py:390` | `services/docking/client.ts:735 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 123 | GET | `/api/v1/docking/dockstring/targets/{name}` | `src/pharmaml/api/routes/docking.py:399` | `services/docking/client.ts:758 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 121 | GET | `/api/v1/docking/engines` | `src/pharmaml/api/routes/docking.py:378` | `services/docking/client.ts:727 dockingApi()` | ✓ | — | ✓ | 8 | **CONNECTED** |
| 134 | POST | `/api/v1/docking/figures/{family}` | `src/pharmaml/api/routes/docking.py:1144` | `services/docking/client.ts:1256 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 135 | POST | `/api/v1/docking/grid-site/preview` | `src/pharmaml/api/routes/docking.py:1213` | `services/docking/client.ts:1078 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 127 | POST | `/api/v1/docking/import` | `src/pharmaml/api/routes/docking.py:619` | `services/docking/client.ts:876 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 126 | POST | `/api/v1/docking/ligand/pdbqt` | `src/pharmaml/api/routes/docking.py:518` | `services/docking/client.ts:839 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 129 | POST | `/api/v1/docking/parse/dlg` | `src/pharmaml/api/routes/docking.py:806` | `services/docking/client.ts:909 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 128 | POST | `/api/v1/docking/parse/vina` | `src/pharmaml/api/routes/docking.py:786` | `services/docking/client.ts:893 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 133 | POST | `/api/v1/docking/pose-rmsd` | `src/pharmaml/api/routes/docking.py:924` | `services/docking/client.ts:998 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 125 | POST | `/api/v1/docking/receptor/prepare` | `src/pharmaml/api/routes/docking.py:422` | `services/docking/client.ts:812 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 130 | POST | `/api/v1/docking/scoring/consensus` | `src/pharmaml/api/routes/docking.py:829` | `services/docking/client.ts:928 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 131 | POST | `/api/v1/docking/scoring/ligand-efficiency` | `src/pharmaml/api/routes/docking.py:856` | `services/docking/client.ts:957 dockingApi()` | ✓ | ✓ | ✓ | 8 | **CONNECTED** |
| 190 | POST | `/api/v1/drugresponse/analyze` | `src/pharmaml/api/routes/drugresponse.py:318` | `services/ml/client.ts:3113 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 189 | GET | `/api/v1/drugresponse/registry` | `src/pharmaml/api/routes/drugresponse.py:177` | `services/ml/client.ts:3093 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 186 | POST | `/api/v1/dta/features` | `src/pharmaml/api/routes/dta.py:214` | `services/ml/client.ts:3041 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 185 | GET | `/api/v1/dta/registry` | `src/pharmaml/api/routes/dta.py:121` | `services/ml/client.ts:3009 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 118 | POST | `/api/v1/generative/diffusion/sample` | `src/pharmaml/api/routes/generative.py:968` | `services/generative/client.ts:1021 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 117 | POST | `/api/v1/generative/diffusion/train` | `src/pharmaml/api/routes/generative.py:918` | `services/generative/client.ts:993 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 116 | POST | `/api/v1/generative/gan/sample` | `src/pharmaml/api/routes/generative.py:836` | `services/generative/client.ts:964 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 115 | POST | `/api/v1/generative/gan/train` | `src/pharmaml/api/routes/generative.py:785` | `services/generative/client.ts:940 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 120 | POST | `/api/v1/generative/mcts-optimize` | `src/pharmaml/api/routes/generative.py:1258` | `services/generative/client.ts:759 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 114 | POST | `/api/v1/generative/metrics` | `src/pharmaml/api/routes/generative.py:687` | `services/generative/client.ts:536 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 108 | GET | `/api/v1/generative/objectives` | `src/pharmaml/api/routes/generative.py:238` | `services/generative/client.ts:548 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 113 | POST | `/api/v1/generative/optimize` | `src/pharmaml/api/routes/generative.py:515` | `services/generative/client.ts:671 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 109 | GET | `/api/v1/generative/priors` | `src/pharmaml/api/routes/generative.py:243` | `services/generative/client.ts:564 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 110 | GET | `/api/v1/generative/priors/{prior_id}` | `src/pharmaml/api/routes/generative.py:248` | `services/generative/client.ts:578 generativeApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 119 | POST | `/api/v1/generative/rl-optimize` | `src/pharmaml/api/routes/generative.py:1075` | `services/generative/client.ts:716 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 112 | POST | `/api/v1/generative/rnn/sample` | `src/pharmaml/api/routes/generative.py:406` | `services/generative/client.ts:635 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 111 | POST | `/api/v1/generative/rnn/train` | `src/pharmaml/api/routes/generative.py:340` | `services/generative/client.ts:608 generativeApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 4 | GET | `/api/v1/glossary` | `src/pharmaml/api/routes/glossary.py:26` | `services/glossary/client.ts:104 glossary()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 1 | GET | `/api/v1/health` | `src/pharmaml/api/routes/health.py:19` | `services/api/startup.ts:245 wireAndVerify()`<br>`services/api/startup.ts:323 checkBackendRestarted()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 5 | GET | `/api/v1/jobs` | `src/pharmaml/api/routes/jobs.py:30` | `services/jobs/client.ts:28 jobsApi()` *(indirect)*<br>`services/jobs/client.ts:29 jobsApi()` *(indirect)* | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 6 | GET | `/api/v1/jobs/{job_id}` | `src/pharmaml/api/routes/jobs.py:35` | `services/jobs/client.ts:42 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 8 | POST | `/api/v1/jobs/{job_id}/cancel` | `src/pharmaml/api/routes/jobs.py:62` | `services/jobs/client.ts:62 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 7 | GET | `/api/v1/jobs/{job_id}/result` | `src/pharmaml/api/routes/jobs.py:45` | `services/jobs/client.ts:51 jobsApi()` | ✓ | ✓ | ✓ | 11 | **CONNECTED** |
| 155 | POST | `/api/v1/md/analyze` | `src/pharmaml/api/routes/md.py:701` | `services/md/client.ts:715 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 153 | GET | `/api/v1/md/catalog` | `src/pharmaml/api/routes/md.py:362` | `services/md/client.ts:621 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 158 | POST | `/api/v1/md/cv` | `src/pharmaml/api/routes/md.py:1024` | `services/md/client.ts:926 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 160 | POST | `/api/v1/md/enm` | `src/pharmaml/api/routes/md.py:1174` | `services/md/client.ts:750 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 156 | POST | `/api/v1/md/hbond` | `src/pharmaml/api/routes/md.py:745` | `services/md/client.ts:819 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 163 | POST | `/api/v1/md/load` | `src/pharmaml/api/routes/md.py:1407` | `services/md/client.ts:676 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 161 | POST | `/api/v1/md/pca` | `src/pharmaml/api/routes/md.py:1196` | `services/md/client.ts:769 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 157 | POST | `/api/v1/md/plif` | `src/pharmaml/api/routes/md.py:910` | `services/md/client.ts:864 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 162 | POST | `/api/v1/md/study` | `src/pharmaml/api/routes/md.py:1313` | `services/md/client.ts:972 mdApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 154 | POST | `/api/v1/md/synthetic` | `src/pharmaml/api/routes/md.py:553` | `services/md/client.ts:646 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 159 | POST | `/api/v1/md/xvg` | `src/pharmaml/api/routes/md.py:1146` | `services/md/client.ts:732 mdApi()` | ✓ | ✓ | ✓ | 4 | **CONNECTED** |
| 83 | POST | `/api/v1/ml/drift` | `src/pharmaml/api/routes/ml.py:1381` | `services/ml/client.ts:2845 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 82 | POST | `/api/v1/ml/explain` | `src/pharmaml/api/routes/ml.py:1273` | `services/ml/client.ts:2657 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 84 | POST | `/api/v1/ml/feature-selection` | `src/pharmaml/api/routes/ml.py:1506` | `services/ml/client.ts:3587 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 75 | GET | `/api/v1/ml/models` | `src/pharmaml/api/routes/ml.py:240` | `services/ml/client.ts:2492 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 80 | POST | `/api/v1/ml/predict` | `src/pharmaml/api/routes/ml.py:991` | `services/i18n/en.ts:1158 en()` *(indirect)*<br>`services/i18n/en.ts:1560 en()` *(indirect)*<br>`services/i18n/en.ts:1601 en()` *(indirect)*<br>`services/i18n/en.ts:1631 en()` *(indirect)*<br>`services/i18n/en.ts:1660 en()` *(indirect)*<br>`services/i18n/fa.ts:1023 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1302 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1343 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1373 <module>()` *(indirect)*<br>`services/i18n/fa.ts:1402 <module>()` *(indirect)*<br>`services/ml/client.ts:2635 mlApi()` | ✓ | ✓ | ✓ | 37 | **CONNECTED** |
| 81 | POST | `/api/v1/ml/report` | `src/pharmaml/api/routes/ml.py:1111` | `services/ml/client.ts:3556 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 79 | POST | `/api/v1/ml/train` | `src/pharmaml/api/routes/ml.py:767` | `services/ml/client.ts:2608 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 76 | GET | `/api/v1/ml/trained` | `src/pharmaml/api/routes/ml.py:269` | `services/ml/client.ts:2508 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 78 | DELETE | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:285` | `services/ml/client.ts:2537 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 77 | GET | `/api/v1/ml/trained/{model_id}` | `src/pharmaml/api/routes/ml.py:277` | `services/ml/client.ts:2522 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 179 | GET | `/api/v1/model-evaluation/catalog` | `src/pharmaml/api/routes/model_evaluation.py:123` | `services/ml/client.ts:8512 modelEvaluationApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 181 | POST | `/api/v1/model-evaluation/conformal-classification` | `src/pharmaml/api/routes/model_evaluation.py:332` | `services/ml/client.ts:8548 modelEvaluationApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 180 | POST | `/api/v1/model-evaluation/conformal-regression` | `src/pharmaml/api/routes/model_evaluation.py:239` | `services/ml/client.ts:8524 modelEvaluationApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 182 | POST | `/api/v1/model-evaluation/coverage-diagnostics` | `src/pharmaml/api/routes/model_evaluation.py:419` | `services/ml/client.ts:8571 modelEvaluationApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 194 | POST | `/api/v1/multiobjective/optimize` | `src/pharmaml/api/routes/multiobjective.py:398` | `services/ml/client.ts:3203 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 193 | GET | `/api/v1/multiobjective/registry` | `src/pharmaml/api/routes/multiobjective.py:220` | `services/ml/client.ts:3178 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 198 | GET | `/api/v1/multiresponse/models` | `src/pharmaml/api/routes/multiresponse.py:398` | `services/ml/client.ts:3285 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 197 | POST | `/api/v1/multiresponse/predict` | `src/pharmaml/api/routes/multiresponse.py:369` | `services/ml/client.ts:3266 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 195 | GET | `/api/v1/multiresponse/registry` | `src/pharmaml/api/routes/multiresponse.py:187` | `services/ml/client.ts:3224 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 196 | POST | `/api/v1/multiresponse/train` | `src/pharmaml/api/routes/multiresponse.py:207` | `services/ml/client.ts:3248 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 192 | POST | `/api/v1/pharmacogenomics/analyze` | `src/pharmaml/api/routes/pharmacogenomics.py:303` | `services/ml/client.ts:3156 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 191 | GET | `/api/v1/pharmacogenomics/registry` | `src/pharmaml/api/routes/pharmacogenomics.py:147` | `services/ml/client.ts:3131 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 143 | POST | `/api/v1/pkpd/bateman` | `src/pharmaml/api/routes/pkpd.py:295` | `services/pkpd/client.ts:670 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 139 | GET | `/api/v1/pkpd/catalog` | `src/pharmaml/api/routes/pkpd.py:209` | `services/pkpd/client.ts:600 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 147 | POST | `/api/v1/pkpd/ddi` | `src/pharmaml/api/routes/pkpd.py:562` | `services/pkpd/client.ts:841 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 142 | POST | `/api/v1/pkpd/iv-bolus` | `src/pharmaml/api/routes/pkpd.py:276` | `services/pkpd/client.ts:655 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 140 | POST | `/api/v1/pkpd/nca` | `src/pharmaml/api/routes/pkpd.py:234` | `services/pkpd/client.ts:618 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 152 | POST | `/api/v1/pkpd/nlme/diagnostics` | `src/pharmaml/api/routes/pkpd.py:1267` | `services/pkpd/client.ts:2178 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 151 | POST | `/api/v1/pkpd/nlme/fit` | `src/pharmaml/api/routes/pkpd.py:1203` | `services/pkpd/client.ts:2134 pkpdNlmeApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 146 | POST | `/api/v1/pkpd/ode` | `src/pharmaml/api/routes/pkpd.py:408` | `services/pkpd/client.ts:728 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 145 | POST | `/api/v1/pkpd/pbpk` | `src/pharmaml/api/routes/pkpd.py:335` | `services/pkpd/client.ts:755 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 149 | POST | `/api/v1/pkpd/pd` | `src/pharmaml/api/routes/pkpd.py:918` | `services/pkpd/client.ts:775 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 150 | POST | `/api/v1/pkpd/population` | `src/pharmaml/api/routes/pkpd.py:1005` | `services/pkpd/client.ts:806 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 148 | POST | `/api/v1/pkpd/sensitivity` | `src/pharmaml/api/routes/pkpd.py:795` | `services/pkpd/client.ts:867 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 141 | POST | `/api/v1/pkpd/steady-state` | `src/pharmaml/api/routes/pkpd.py:264` | `services/pkpd/client.ts:641 pkpdApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 144 | POST | `/api/v1/pkpd/superposition` | `src/pharmaml/api/routes/pkpd.py:311` | `services/pkpd/client.ts:693 pkpdApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 212 | POST | `/api/v1/reinforce/evaluate` | `src/pharmaml/api/routes/reinforce.py:235` | `services/ml/unsupervised.ts:598 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 210 | GET | `/api/v1/reinforce/methods` | `src/pharmaml/api/routes/reinforce.py:154` | `services/ml/unsupervised.ts:563 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 211 | POST | `/api/v1/reinforce/train` | `src/pharmaml/api/routes/reinforce.py:214` | `services/ml/unsupervised.ts:584 reinforceApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 187 | GET | `/api/v1/repurposing/registry` | `src/pharmaml/api/routes/repurposing.py:128` | `services/ml/client.ts:3057 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 188 | POST | `/api/v1/repurposing/screen` | `src/pharmaml/api/routes/repurposing.py:238` | `services/ml/client.ts:3076 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 203 | POST | `/api/v1/rsm/contour` | `src/pharmaml/api/routes/rsm.py:525` | `services/ml/client.ts:3392 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 200 | POST | `/api/v1/rsm/design` | `src/pharmaml/api/routes/rsm.py:280` | `services/ml/client.ts:3339 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 201 | POST | `/api/v1/rsm/fit` | `src/pharmaml/api/routes/rsm.py:308` | `services/ml/client.ts:3361 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 205 | GET | `/api/v1/rsm/models` | `src/pharmaml/api/routes/rsm.py:576` | `services/ml/client.ts:3422 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 204 | POST | `/api/v1/rsm/optimize` | `src/pharmaml/api/routes/rsm.py:549` | `services/ml/client.ts:3410 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 202 | POST | `/api/v1/rsm/predict` | `src/pharmaml/api/routes/rsm.py:503` | `services/ml/client.ts:3376 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 199 | GET | `/api/v1/rsm/registry` | `src/pharmaml/api/routes/rsm.py:267` | `services/ml/client.ts:3323 mlApi()` | ✓ | ✓ | ✓ | 34 | **CONNECTED** |
| 237 | GET | `/api/v1/runs` | `src/pharmaml/api/routes/runs.py:41` | `services/runs/client.ts:212 runsApi()` *(indirect)*<br>`services/runs/client.ts:212 runsApi()` *(indirect)* | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 239 | POST | `/api/v1/runs/bulk-delete` | `src/pharmaml/api/routes/runs.py:140` | `services/runs/client.ts:255 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 240 | POST | `/api/v1/runs/bulk-restore` | `src/pharmaml/api/routes/runs.py:191` | `services/runs/client.ts:264 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 243 | POST | `/api/v1/runs/compare` | `src/pharmaml/api/routes/runs.py:253` | `services/runs/client.ts:292 runsApi()` | ✓ | — | ✓ | 2 | **CONNECTED** |
| 238 | GET | `/api/v1/runs/trash` | `src/pharmaml/api/routes/runs.py:132` | `services/runs/client.ts:235 runsApi()` | ✓ | — | — | 2 | **CONNECTED** |
| 241 | GET | `/api/v1/runs/{run_id}` | `src/pharmaml/api/routes/runs.py:221` | `services/runs/client.ts:225 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 242 | GET | `/api/v1/runs/{run_id}/environment-card` | `src/pharmaml/api/routes/runs.py:231` | `services/runs/client.ts:278 runsApi()` | ✓ | ✓ | ✓ | 2 | **CONNECTED** |
| 234 | GET | `/api/v1/samples` | `src/pharmaml/api/routes/samples.py:737` | `services/samples/client.ts:121 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 236 | POST | `/api/v1/samples/{sample_id}/load` | `src/pharmaml/api/routes/samples.py:806` | `services/samples/client.ts:133 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 235 | GET | `/api/v1/samples/{sample_id}/preview` | `src/pharmaml/api/routes/samples.py:765` | `services/samples/client.ts:126 samplesApi()` | ✓ | ✓ | ✓ | 3 | **CONNECTED** |
| 73 | GET | `/api/v1/sampling` | `src/pharmaml/api/routes/sampling.py:84` | `services/ml/dataCleaning.ts:384 samplingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 74 | POST | `/api/v1/sampling/draw` | `src/pharmaml/api/routes/sampling.py:90` | `services/ml/dataCleaning.ts:426 samplingApi()` | ✓ | — | ✓ | 4 | **CONNECTED** |
| 106 | POST | `/api/v1/semi-supervised/evaluate` | `src/pharmaml/api/routes/semi_supervised.py:316` | `services/ml/client.ts:2915 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 107 | POST | `/api/v1/semi-supervised/regression/train` | `src/pharmaml/api/routes/semi_supervised.py:453` | `services/ml/client.ts:2957 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 105 | POST | `/api/v1/semi-supervised/train` | `src/pharmaml/api/routes/semi_supervised.py:205` | `services/ml/client.ts:2877 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 230 | POST | `/api/v1/system/cache/cleanup` | `src/pharmaml/api/routes/system.py:820` | `services/system/client.ts:98 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 231 | GET | `/api/v1/system/compute-devices` | `src/pharmaml/api/routes/system.py:1412` | `services/system/client.ts:124 systemApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 232 | GET | `/api/v1/system/compute-scheduler` | `src/pharmaml/api/routes/system.py:1432` | `services/system/client.ts:138 systemApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 228 | GET | `/api/v1/system/diagnostics` | `src/pharmaml/api/routes/system.py:746` | `services/system/client.ts:87 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 233 | GET | `/api/v1/system/preflight` | `src/pharmaml/api/routes/system.py:1497` | `services/api/startup.ts:296 fetchPreflight()` | ✓ | — | — | 6 | **CONNECTED** |
| 229 | GET | `/api/v1/system/presets` | `src/pharmaml/api/routes/system.py:765` | `services/system/client.ts:110 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 227 | GET | `/api/v1/system/resources` | `src/pharmaml/api/routes/system.py:379` | `services/system/client.ts:75 systemApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 208 | POST | `/api/v1/unsupervised/anomaly` | `src/pharmaml/api/routes/unsupervised.py:498` | `services/ml/unsupervised.ts:531 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 207 | POST | `/api/v1/unsupervised/cluster` | `src/pharmaml/api/routes/unsupervised.py:451` | `services/ml/unsupervised.ts:517 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 206 | GET | `/api/v1/unsupervised/methods` | `src/pharmaml/api/routes/unsupervised.py:379` | `services/ml/unsupervised.ts:496 unsupervisedApi()` | ✓ | — | ✓ | 5 | **CONNECTED** |
| 209 | POST | `/api/v1/unsupervised/pca` | `src/pharmaml/api/routes/unsupervised.py:572` | `services/ml/unsupervised.ts:549 unsupervisedApi()` | ✓ | ✓ | ✓ | 5 | **CONNECTED** |
| 164 | GET | `/api/v1/visualization/catalog` | `src/pharmaml/api/routes/visualization.py:267` | `services/visualization/client.ts:487 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 166 | POST | `/api/v1/visualization/chem` | `src/pharmaml/api/routes/visualization.py:594` | `services/visualization/client.ts:553 vizApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 167 | POST | `/api/v1/visualization/concentration-profile` | `src/pharmaml/api/routes/visualization.py:741` | `services/visualization/client.ts:576 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 168 | POST | `/api/v1/visualization/dose-accumulation` | `src/pharmaml/api/routes/visualization.py:767` | `services/visualization/client.ts:603 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 170 | POST | `/api/v1/visualization/interactive` | `src/pharmaml/api/routes/visualization.py:937` | `services/visualization/client.ts:665 vizApi()` | ✓ | ✓ | ✓ | 6 | **CONNECTED** |
| 169 | POST | `/api/v1/visualization/md-series` | `src/pharmaml/api/routes/visualization.py:806` | `services/md/client.ts:1002 mdApi()`<br>`services/visualization/client.ts:629 vizApi()` | ✓ | — | ✓ | 10 | **CONNECTED** |
| 172 | POST | `/api/v1/visualization/report` | `src/pharmaml/api/routes/visualization.py:1237` | `services/visualization/client.ts:731 vizApi()` | ✓ | — | ✓ | 6 | **CONNECTED** |
| 165 | POST | `/api/v1/visualization/stat` | `src/pharmaml/api/routes/visualization.py:433` | `features/datasets/DatasetsPage.tsx:1722 DatasetsPage()`<br>`services/visualization/client.ts:522 vizApi()` | ✓ | ✓ | ✓ | 10 | **CONNECTED** |
| 171 | POST | `/api/v1/visualization/table` | `src/pharmaml/api/routes/visualization.py:1098` | `features/datasets/DatasetsPage.tsx:1453 DatasetsPage()`<br>`features/dl/DLPage.tsx:1979 DLPage()`<br>`features/ml/MLPage.tsx:4876 MLPage()`<br>`services/docking/client.ts:1289 dockingApi()`<br>`services/generative/client.ts:907 generativeApi()`<br>`services/md/client.ts:1035 mdApi()`<br>`services/pkpd/client.ts:998 pkpdApi()`<br>`services/visualization/client.ts:698 vizApi()` | ✓ | ✓ | ✓ | 41 | **CONNECTED** |
| 216 | POST | `/api/v1/workflow/run` | `src/pharmaml/api/routes/workflow.py:246` | `services/ml/client.ts:3510 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 217 | GET | `/api/v1/workflow/runs` | `src/pharmaml/api/routes/workflow.py:345` | `services/ml/client.ts:3523 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 218 | GET | `/api/v1/workflow/runs/{run_id}` | `src/pharmaml/api/routes/workflow.py:358` | `services/ml/client.ts:3537 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 213 | GET | `/api/v1/workflow/steps` | `src/pharmaml/api/routes/workflow.py:171` | `services/ml/client.ts:3462 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 214 | GET | `/api/v1/workflow/templates` | `src/pharmaml/api/routes/workflow.py:223` | `services/ml/client.ts:3475 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |
| 215 | POST | `/api/v1/workflow/validate` | `src/pharmaml/api/routes/workflow.py:230` | `services/ml/client.ts:3490 mlApi()` | ✓ | — | ✓ | 34 | **CONNECTED** |

## 4. BACKEND-ONLY lanes (no frontend REST caller — classified)

None — every live HTTP operation has a frontend caller.

## 5. CONTRACT-GAP lanes

- `POST /api/v1/datasets/{dataset_id}/columns/batch` op_pin=False schema_pin=False

## 6. Frontend orphan call sites

None — every parsed frontend API call resolves to a live backend
route (HTTP or WebSocket).

## 7. UI consumer map (the clients and their importers)

| Client module | Importing feature/hook modules |
| --- | --- |
| `services/ml/client.ts` | `components/evaluation/CalibrationChart.tsx`, `components/evaluation/ClassMetricsTable.tsx`, `components/evaluation/ConfusionChart.tsx`, `components/evaluation/EvalRowInspector.tsx`, `components/evaluation/EvaluationCharts.tsx`, `components/evaluation/ParityChart.tsx`, `components/evaluation/PrCurveChart.tsx`, `components/evaluation/QqPlotChart.tsx`, `components/evaluation/ResidualHistogramChart.tsx`, `components/evaluation/RocCurveChart.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/evaluation/__tests__/EvaluationCharts.test.tsx`, `components/evaluation/exportRows.ts`, `components/explainability/ShapResultViews.tsx`, `components/registry/ModelRegistry.tsx`, `components/registry/__tests__/ModelRegistry.i18n.test.tsx`, `components/registry/__tests__/ModelRegistry.report.test.tsx`, `components/registry/__tests__/ModelRegistry.test.tsx`, `features/dl/DLPage.tsx`, `features/ml/AdCatalogLane.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/ml/__tests__/MLAdMethodCatalog.i18n.test.tsx`, `features/ml/__tests__/MLExplainability.i18n.test.tsx`, `features/ml/__tests__/MLFeatureSelection.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `services/dl/client.ts`, `services/ml/__tests__/ad-distance-box.test.ts`, `services/ml/__tests__/drift.test.ts`, `services/ml/__tests__/model-evaluation.test.ts`, `services/ml/__tests__/registry.test.ts`, `services/ml/__tests__/train-split.test.ts` |
| `services/ml/algorithmCatalog.ts` | `features/ml/AlgorithmCatalogLane.tsx`, `features/ml/__tests__/AlgorithmCatalogLane.test.tsx`, `features/ml/__tests__/MLAlgorithmCatalog.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/amr/client.ts` | `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/AmrEpidemiologyLane.i18n.test.tsx`, `features/bacteriology/__tests__/AmrGenomics.i18n.test.tsx`, `features/bacteriology/__tests__/AmrIsolatesLane.i18n.test.tsx`, `features/bacteriology/__tests__/AmrMl.i18n.test.tsx`, `features/bacteriology/__tests__/AmrOrganisms.i18n.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.backendLanes.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.genomeUpload.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.workspaceAudit.test.tsx` |
| `services/artifacts/client.ts` | `components/artifacts/WorkflowArtifactsCard.tsx`, `components/registry/ModelRegistry.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `components/workflow/__tests__/StageVisualizationDownload.serializers.test.tsx`, `features/bacteriology/BacteriologyPage.tsx`, `features/bacteriology/__tests__/AmrGenomics.i18n.test.tsx`, `features/bacteriology/__tests__/AmrMl.i18n.test.tsx`, `features/bacteriology/__tests__/BacteriologyPage.figures.test.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsExport.i18n.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionPage.test.tsx`, `features/introduction/__tests__/IntroductionTail.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/ml/ResultExplainabilityLane.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/InteractiveFigureLane.test.tsx`, `features/visualization/__tests__/StageDExplanationsAndWidth.test.tsx`, `features/visualization/__tests__/StatMatrixKinds.test.tsx`, `features/visualization/__tests__/VisualizationPage.comparison.test.tsx`, `features/visualization/__tests__/VisualizationPage.test.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `features/visualization/__tests__/VizInspect.i18n.test.tsx`, `services/amr/client.ts`, `services/artifacts/__tests__/download.bin-defect.test.ts`, `services/artifacts/__tests__/download.test.ts`, `services/artifacts/download.ts`, `services/database/client.ts`, `services/dl/client.ts`, `services/docking/client.ts`, `services/generative/client.ts`, `services/md/client.ts`, `services/ml/client.ts`, `services/pkpd/client.ts`, `services/visualization/client.ts` |
| `services/dl/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/docking/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/generative/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `services/pkpd/client.ts` | `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts` |
| `features/datasets/DatasetsPage.tsx` | `app/App.tsx`, `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx` |
| `services/audit/client.ts` | `components/system/AuditTrailCard.tsx`, `services/audit/__tests__/audit-client.test.ts` |
| `services/capabilities/client.ts` | `components/system/CapabilityCensusCard.tsx`, `services/capabilities/__tests__/capabilities-client.test.ts` |
| `services/chemistry/client.ts` | `components/evaluation/EvalRowInspector.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/DescriptorCatalogPanel.tsx`, `features/datasets/__tests__/DatasetsDescriptorGeneration.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `services/chemistry/__tests__/sa-score-client.test.ts` |
| `services/ml/dataCleaning.ts` | `features/ml/CleaningSamplingLane.tsx`, `features/ml/__tests__/CleaningSamplingLane.test.tsx`, `features/ml/__tests__/MLCleaningSampling.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/database/client.ts` | `components/system/DatabasePreferences.tsx`, `features/introduction/IntroductionPage.tsx`, `features/introduction/__tests__/IntroductionTail.i18n.test.tsx` |
| `services/datasets/client.ts` | `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsClean.i18n.test.tsx`, `features/datasets/__tests__/DatasetsDescriptorGeneration.i18n.test.tsx`, `features/datasets/__tests__/DatasetsExport.i18n.test.tsx`, `features/datasets/__tests__/DatasetsFeatureSelection.i18n.test.tsx`, `features/datasets/__tests__/DatasetsImport.i18n.test.tsx`, `features/datasets/__tests__/DatasetsInspect.i18n.test.tsx`, `features/datasets/__tests__/DatasetsPage.test.tsx`, `features/datasets/__tests__/DatasetsSplitLeakageAudit.i18n.test.tsx`, `features/datasets/__tests__/DatasetsTail.i18n.test.tsx`, `features/datasets/__tests__/DatasetsValidate.i18n.test.tsx`, `features/datasets/__tests__/DatasetsVisualize.i18n.test.tsx`, `features/datasets/__tests__/StageDSuggestedInputs.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/__tests__/DLArchitecture.i18n.test.tsx`, `features/dl/__tests__/DLAutoencoder.i18n.test.tsx`, `features/dl/__tests__/DLConfigureModel.i18n.test.tsx`, `features/dl/__tests__/DLConfigureTraining.i18n.test.tsx`, `features/dl/__tests__/DLEvaluate.i18n.test.tsx`, `features/dl/__tests__/DLExplainMolecularCnnAeAria.i18n.test.tsx`, `features/dl/__tests__/DLExportEfficiencyGnnAria.i18n.test.tsx`, `features/dl/__tests__/DLExportOneClick.test.tsx`, `features/dl/__tests__/DLGnn.i18n.test.tsx`, `features/dl/__tests__/DLMonitor.i18n.test.tsx`, `features/dl/__tests__/DLMpnn.i18n.test.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/DLPreprocess.i18n.test.tsx`, `features/dl/__tests__/DLSaveCheckpoint.i18n.test.tsx`, `features/dl/__tests__/DLSelectDataset.i18n.test.tsx`, `features/dl/__tests__/DLSequence.i18n.test.tsx`, `features/dl/__tests__/DLTrain.i18n.test.tsx`, `features/dl/__tests__/DLTransformerTuneAria.i18n.test.tsx`, `features/dl/__tests__/DLValidate.i18n.test.tsx`, `features/dl/__tests__/DLVisualize.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativePagePlumbing.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/ml/FeatureSelectionLane.tsx`, `features/ml/MLPage.tsx`, `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/AdDistanceBoxLane.test.tsx`, `features/ml/__tests__/AdSpaceRequestLane.test.tsx`, `features/ml/__tests__/AdWilliamsScatterLane.test.tsx`, `features/ml/__tests__/ConformalLane.test.tsx`, `features/ml/__tests__/DriftLane.test.tsx`, `features/ml/__tests__/FeatureSelectionLane.test.tsx`, `features/ml/__tests__/MLAdmet.i18n.test.tsx`, `features/ml/__tests__/MLAdmetDtaAria.i18n.test.tsx`, `features/ml/__tests__/MLAlgorithm.i18n.test.tsx`, `features/ml/__tests__/MLApplicabilityDomain.i18n.test.tsx`, `features/ml/__tests__/MLApplicabilityDomainAria.i18n.test.tsx`, `features/ml/__tests__/MLCompare.i18n.test.tsx`, `features/ml/__tests__/MLConformalAria.i18n.test.tsx`, `features/ml/__tests__/MLDrugResponse.i18n.test.tsx`, `features/ml/__tests__/MLDta.i18n.test.tsx`, `features/ml/__tests__/MLEvaluate.i18n.test.tsx`, `features/ml/__tests__/MLEvaluateCapabilityGate.test.tsx`, `features/ml/__tests__/MLExperimentalDesign.i18n.test.tsx`, `features/ml/__tests__/MLExperimentalDesignAria.i18n.test.tsx`, `features/ml/__tests__/MLExplainability.i18n.test.tsx`, `features/ml/__tests__/MLExport.i18n.test.tsx`, `features/ml/__tests__/MLFeatureSelection.i18n.test.tsx`, `features/ml/__tests__/MLHyperparameters.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx`, `features/ml/__tests__/MLMultiobjective.i18n.test.tsx`, `features/ml/__tests__/MLMultiobjectiveAria.i18n.test.tsx`, `features/ml/__tests__/MLMultiresponse.i18n.test.tsx`, `features/ml/__tests__/MLMultiresponseAria.i18n.test.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/MLPharmacogenomics.i18n.test.tsx`, `features/ml/__tests__/MLRepurposing.i18n.test.tsx`, `features/ml/__tests__/MLResidualAria.i18n.test.tsx`, `features/ml/__tests__/MLSelectDataset.i18n.test.tsx`, `features/ml/__tests__/MLSemiSupervised.i18n.test.tsx`, `features/ml/__tests__/MLSemiSupervisedRegressionAria.i18n.test.tsx`, `features/ml/__tests__/MLSplitCV.i18n.test.tsx`, `features/ml/__tests__/MLTargetFeatures.i18n.test.tsx`, `features/ml/__tests__/MLTrain.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervised.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervisedAria.i18n.test.tsx`, `features/ml/__tests__/MLWorkflowBuilder.i18n.test.tsx`, `features/ml/__tests__/MLWorkflowBuilderAria.i18n.test.tsx`, `features/ml/__tests__/ResultExplainabilityLane.test.tsx`, `features/ml/__tests__/SemiSupervisedRegressionLane.test.tsx`, `features/ml/__tests__/StageDSuggestedInputs.test.tsx`, `features/ml/__tests__/TrainSplitLane.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/DatasetBridgeLane.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/DatasetColumnBridge.test.tsx`, `features/visualization/__tests__/StatDatasetLane.test.tsx`, `features/visualization/__tests__/VizVariables.i18n.test.tsx`, `services/datasets/__tests__/client.test.ts`, `services/ml/client.ts` |
| `services/quality/client.ts` | `components/quality/DataQualityCard.tsx`, `services/quality/__tests__/types.test.ts` |
| `services/ml/distributions.ts` | `features/ml/DistributionsLane.tsx`, `features/ml/__tests__/DistributionsLane.test.tsx`, `features/ml/__tests__/MLDistributions.i18n.test.tsx`, `features/ml/__tests__/MLLanesTailsAria.i18n.test.tsx` |
| `services/i18n/en.ts` | `app/StartupGate.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/i18n/fa.ts`, `services/i18n/index.ts` |
| `services/i18n/fa.ts` | `app/StartupGate.tsx`, `components/evaluation/__tests__/ChartFamily.i18n.test.tsx`, `components/training/LossCurveChart.tsx`, `components/training/__tests__/LossCurveChart.test.tsx`, `features/dl/DLPage.tsx`, `features/dl/ResultExplainabilityLane.tsx`, `features/generative/GenerativePage.tsx`, `services/dl/__tests__/dl-efficiency.test.ts`, `services/dl/__tests__/dl-tune.test.ts`, `services/dl/__tests__/gnn-explain.test.ts`, `services/dl/__tests__/mpnn-client.test.ts`, `services/i18n/fa.ts`, `services/i18n/index.ts` |
| `services/glossary/client.ts` | `components/help/HelpTerm.tsx`, `services/glossary/__tests__/glossary-client.test.ts` |
| `services/api/startup.ts` | `app/StartupGate.tsx`, `app/__tests__/App.test.tsx`, `app/__tests__/StartupGate.test.tsx`, `components/settings/SettingsPanel.tsx`, `services/api/__tests__/startup.test.ts`, `services/artifacts/download.ts` |
| `services/jobs/client.ts` | `components/system/JobCenterCard.tsx`, `features/datasets/DatasetsPage.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/generative/GenerativePage.tsx`, `features/md/MDPage.tsx`, `features/ml/MLPage.tsx`, `features/pkpd/PKPDPage.tsx`, `features/visualization/VisualizationPage.tsx`, `hooks/useJobTracking.ts`, `services/jobs/tracker.ts` |
| `services/md/client.ts` | `features/md/MDPage.tsx`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts` |
| `services/ml/unsupervised.ts` | `features/ml/UnsupervisedLearningLane.tsx`, `features/ml/__tests__/MLReinforcement.i18n.test.tsx`, `features/ml/__tests__/MLUnsupervised.i18n.test.tsx`, `features/ml/__tests__/UnsupervisedMethodsLane.test.tsx`, `features/ml/__tests__/UnsupervisedReinforceLane.test.tsx` |
| `services/runs/client.ts` | `components/runs/RunLineage.tsx`, `services/runs/__tests__/client.test.ts` |
| `services/samples/client.ts` | `components/demo/DemoDataSection.tsx`, `components/demo/__tests__/DemoDataSection.i18n.test.tsx`, `components/demo/__tests__/DemoDataSection.test.tsx` |
| `services/system/client.ts` | `components/settings/SettingsPanel.tsx`, `components/system/DiagnosticsCard.tsx`, `components/system/ResourceMonitor.tsx`, `components/system/__tests__/DiagnosticsCard.i18n.test.tsx`, `components/system/__tests__/DiagnosticsCard.test.tsx`, `features/dl/DLPage.tsx`, `features/docking/DockingPage.tsx`, `features/ml/MLPage.tsx`, `services/system/__tests__/client.test.ts`, `services/system/__tests__/diagnostics.test.ts` |
| `services/visualization/client.ts` | `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/generative/GenerativePage.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/visualization/__tests__/client.test.ts` |
| `features/dl/DLPage.tsx` | `app/App.tsx`, `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/dlStageNav.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/mlStageNav.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts`, `services/visualization/__tests__/client.test.ts` |
| `features/ml/MLPage.tsx` | `app/App.tsx`, `components/docking/EngineDiagnosticsPanel.tsx`, `components/docking/__tests__/EngineDiagnosticsPanel.test.tsx`, `components/workflow/StageVisualizationDownload.tsx`, `features/datasets/DatasetsPage.tsx`, `features/datasets/__tests__/DatasetsPagePlumbing.test.tsx`, `features/datasets/__tests__/dsStageNav.tsx`, `features/dl/__tests__/DLPagePlumbing.test.tsx`, `features/dl/__tests__/dlStageNav.tsx`, `features/docking/DockingPage.tsx`, `features/docking/__tests__/DockingBindingSiteGrid.i18n.test.tsx`, `features/docking/__tests__/DockingReceptorGrid.i18n.test.tsx`, `features/generative/GenerativePage.tsx`, `features/generative/__tests__/GenerativeConstraints.i18n.test.tsx`, `features/generative/__tests__/GenerativeConstraintsAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerate.i18n.test.tsx`, `features/generative/__tests__/GenerativeGenerateAria.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidate.i18n.test.tsx`, `features/generative/__tests__/GenerativeValidateAria.i18n.test.tsx`, `features/md/MDPage.tsx`, `features/ml/__tests__/MLPagePlumbing.test.tsx`, `features/ml/__tests__/StageDParamsTables.test.tsx`, `features/ml/__tests__/mlStageNav.tsx`, `features/pkpd/PKPDPage.tsx`, `features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`, `features/pkpd/__tests__/PkpDiagnostics.i18n.test.tsx`, `features/pkpd/__tests__/PkpdDatasetsLabels.i18n.test.tsx`, `features/pkpd/__tests__/PkpdMdGenTails.i18n.test.tsx`, `features/visualization/VisualizationPage.tsx`, `features/visualization/__tests__/VizCompare.i18n.test.tsx`, `services/docking/__tests__/campaign-client.test.ts`, `services/docking/__tests__/gridSite.test.ts`, `services/docking/gridSite.ts`, `services/generative/__tests__/mcts-client.test.ts`, `services/generative/__tests__/rl-client.test.ts`, `services/md/__tests__/cv-client.test.ts`, `services/md/__tests__/hbond-client.test.ts`, `services/md/__tests__/plif-client.test.ts`, `services/pkpd/__tests__/ddi-client.test.ts`, `services/pkpd/__tests__/sensitivity-client.test.ts`, `services/visualization/__tests__/client.test.ts` |

## 8. Reproduction

```bash
cd pharma-ml-toolkit
python tools/connection_audit.py --report   # regenerate this file
python tools/connection_audit.py --check    # CI-style gate (exit 1 on red lanes)
```

Generated at HEAD `2000dd57` — round 424 (the 217th recorded run).
