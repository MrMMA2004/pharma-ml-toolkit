# BACKEND–FRONTEND TRACEABILITY — MASTER_PROMPT part20 deliverable B (round 370)

The standing per-operation matrix is ROUND368_API_TRACEABILITY_MATRIX.md
(148 rows, r368 phase3: runtime app re-derived live via
`create_app().openapi()` and byte-compared to contracts/openapi.json).
This document is the part20 §15-B deliverable: the operation census
re-derived, the consumer classification revalidated against live code
(this round), the nine-workspace control-to-route coverage statement, and
the honest corrections to the r368 matrix discovered this round.

> **Supersession notice (2026-12-29):** Sections 1–3 below are the
> round-370 / r368 historical baseline, not the current Studio census. The
> current installed-Windows audit observed 290 OpenAPI operations and ten
> Studio workspaces; its dated operation-by-operation classification is
> maintained in [API_UI_GAP_REVIEW_2026-12-29.md](API_UI_GAP_REVIEW_2026-12-29.md).
> That review also corrects the glossary scanner's multiline-call false
> negative and classifies the old Conformal UI gap as already closed by the
> shared ConformalEvaluationLane. The post-scanner-fix 290-operation count
> still needs a fresh full CI audit before a new numerator is published.

## 1. Operation census (re-derived this round) — HISTORICAL BASELINE, SUPERSEDED

* `contracts/openapi.json`: **142 paths / 149 operations** — 54 GET,
  89 POST, 4 DELETE, 1 PUT, **1 HEAD** (`HEAD /api/v1/artifacts/{artifact_id}/download`,
  `routes/artifacts.py:328`). The r368 matrix's "148" counts every
  operation except the HEAD leg — the correction is D-14 (P3, doc-only):
  the census is 149 with HEAD included.
* Runtime == contract: carried from the r368 phase3 byte-level
  reconciliation (`create_app().openapi()` == contracts/openapi.json after
  normalization; `api.d.ts` regenerates byte-identically via
  openapi-typescript 7.13.0); no drift either way.
* 148 unique operationIds + the HEAD leg; 32 route files under
  `src/pharmaml/api/routes/` mounted at `/api/v1`.

## 2. Consumer classification — current review supersedes the old matrix

The historical r368 ten-route list below is not a current list of missing
Studio capabilities. In particular, Conformal Regression, Conformal
Classification and Coverage Diagnostics are now consumed through the shared
`ConformalEvaluationLane` in ML Explainability and DL Evaluate. The current
2026-12-29 API/UI census must be read from
[API_UI_GAP_REVIEW_2026-12-29.md](API_UI_GAP_REVIEW_2026-12-29.md), which
classifies the 17 baseline static-scanner findings into:
- 12 compatibility-alias route declarations (not independent UI features);
- 1 HTTP HEAD protocol operation and 1 host-lifecycle shutdown operation;
- 1 glossary false-negative (already consumed by HelpTerm; scanner fixed);
- 2 genuine P2 UI opportunities (multitask analysis and explicit workflow replay).

Do not revive the r368 claim that Conformal routes lack a GUI. Also do not
interpret the static caller scanner as proof of end-to-end scientific
functionality: runtime workflow tests and installed-MSI evidence remain
separate acceptance gates.

## 3. Historical nine-workspace coverage statement — superseded by the ten-workspace Studio

| Workspace | Page | Verified wiring (controls → routes) | Placeholder/dead controls found |
| --- | --- | --- | --- |
| Introduction | features/introduction | info panels + system health via system service | none |
| Datasets | features/datasets | import/preview/validate/preprocess; chemistry lanes (pull-column/descriptors/fingerprints with in-flight busy guards — the r368 F-1 fix) | none |
| Machine Learning | features/ml | registry/train/predict/inference; AD analyze + leverage-williams; dta/drugresponse/pharmacogenomics/reinforce/RSM/multiresponse/unsupervised/semi-supervised lanes | none |
| Deep Learning | features/dl | catalog/train (6 tabular families incl. transformer/cnn-predict lane)/predict/evaluation | none |
| Generative AI | features/generative | generate/validate/SA; priors list (create/read wired; priorView service-only as D-13) | none |
| Molecular Docking | features/docking | receptor/ligand prep; engine census; campaign lanes | none |
| PK/PD | features/pkpd | catalog/NCA/parameter lanes + plots | none |
| Molecular Dynamics Analysis | features/md | catalog + analysis lanes | none |
| Visualization | features/visualization | stat figures, exports digest-verified | none |

Production frontend greps (this round): zero TODO/FIXME/not-implemented/
coming-soon/alert()/confirm() in `frontend/src` production files; every
"placeholder" hit is an HTML input attribute; every "stub" hit is test-only.
The r368 phase4 conclusion ("no fake progress, no hardcoded results, no
placeholder buttons anywhere") re-verified.

## 4. Contract hygiene (part20 §4.2)

* OpenAPI == runtime (byte-level, r368 phase3; HEAD leg counted this round).
* api.d.ts is generated (`bun run generate:types`), never hand-edited; no
  manual type patching to conceal mismatch exists (verified by the
  regeneration identity).
* Auth/session: `X-Session-Token` header on REST (client.ts:57/87/115);
  WS token-as-query is the documented browser limitation (loopback-only
  mitigates; r339 D-6/D-8 origin + policy-close lanes ride the backend and
  client).

## 5. Known gaps + recommendations (honest register)

1. **Conformal GUI coverage gap (P2, OPEN)** — the conformal family
   (regression/classification/coverage-diagnostics) is backend-complete
   (tests/api/test_model_evaluation.py, 23 conformal refs) with zero runtime
   GUI consumer. Recommendation: a Model Evaluation stage in the Machine
   Learning workspace (the established lane pattern: typed service method →
   form + progress + results card) — deferred as a feature increment, never
   silently claimed as covered.
2. **D-13 dead service methods** — documented above; revisit only if the
   corresponding GUI lanes are built (they become the consumers).
3. **D-14 census corrections** — this document carries the corrected counts
   (149 ops incl. HEAD / 10 API-only routes); the ROUND368 matrix stays as
   the historical 148-row artifact with its own conventions.
