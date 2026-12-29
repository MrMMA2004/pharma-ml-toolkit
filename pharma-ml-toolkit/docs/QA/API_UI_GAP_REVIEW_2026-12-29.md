# API–UI Coverage Review — 2026-12-29

## Scope and evidence

This review classifies the 17 operations reported as lacking a detected
frontend caller by the Windows GUI-installability audit artifact from CI run
`52522525140` (baseline HEAD `1d23c6e71abac10eee77676efe5f4e36d18e14e3`).
That artifact reported 273/290 OpenAPI operations with a detected caller.
The count is a **static literal-call census**, not proof that 17 scientific
capabilities are missing from the product.

A false negative was identified: `HelpTerm` calls the glossary service using
a line break between `api` and `.get`; the audit scanner required the
characters to be adjacent. The scanner now permits whitespace around the dot,
and a regression test pins detection of `GET /api/v1/glossary`. A fresh
Windows/source audit is still required to publish a new verified numerator.
Do not treat 273/290 as the post-fix count.

## Classification of the 17 baseline findings

| # | Operation | Classification | Decision / next action |
|---:|---|---|---|
| 1 | `HEAD /api/v1/artifacts/{artifact_id}/download` | Protocol operation | No GUI control. HTTP HEAD is a metadata/availability probe; the existing artifact download UI uses GET. |
| 2 | `POST /api/v1/datasets/card` | Compatibility alias | Keep. Shares the dataset-card handler with the canonical card routes; no duplicate UI required. |
| 3 | `POST /api/v1/datasets/dataset-card` | Compatibility alias | Keep. Same handler as #2. |
| 4 | `GET /api/v1/datasets/{dataset_id}/card` | Compatibility alias | Keep. Same dataset-card body and output as the POST variant. |
| 5 | `POST /api/v1/datasets/{dataset_id}/card` | Compatibility alias | Keep. Same dataset-card handler. |
| 6 | `GET /api/v1/datasets/{dataset_id}/dataset-card` | Compatibility alias | Keep. Legacy spelling; no independent scientific action. |
| 7 | `POST /api/v1/datasets/{dataset_id}/dataset-card` | Compatibility alias | Keep. Legacy spelling; no independent scientific action. |
| 8 | `GET /api/v1/glossary` | Audit false negative | Already consumed by `components/help/HelpTerm.tsx` through `services/glossary/client.ts`. Fixed the audit regex and added a multiline-call regression test. |
| 9 | `POST /api/v1/ml/card` | Compatibility alias | Keep. Shares the model-card handler with `/ml/model-card`. |
| 10 | `POST /api/v1/ml/model-card` | Canonical/alias family | Keep. Same model-card operation family; a future explicit model-card UX should call one canonical route only. |
| 11 | `POST /api/v1/ml/multitask/analyze` | Genuine GUI opportunity (P2) | No direct Studio caller found. The API is a distinct multitask analysis path, not the existing multi-response regression lane. Keep API-only until a dedicated UI can state the task-matrix, missing-label and output semantics accurately. |
| 12 | `GET /api/v1/ml/trained/{model_id}/card` | Compatibility alias | Keep. Shares the trained-model card renderer. |
| 13 | `POST /api/v1/ml/trained/{model_id}/card` | Compatibility alias | Keep. Shares the trained-model card renderer. |
| 14 | `GET /api/v1/ml/trained/{model_id}/model-card` | Compatibility alias | Keep. Legacy/canonical spelling for the same GET handler. |
| 15 | `POST /api/v1/ml/trained/{model_id}/model-card` | Compatibility alias | Keep. Legacy/canonical spelling for the same POST handler. |
| 16 | `POST /api/v1/system/shutdown` | Host lifecycle / internal | No direct GUI route. Shutdown is owned by the desktop host/supervisor lifecycle; exposing it as an ordinary workspace action risks terminating the app/backend unexpectedly. |
| 17 | `POST /api/v1/workflow/runs/{run_id}/replay` | Genuine GUI opportunity (P2) | No direct Studio caller found. A Run Lineage replay affordance is a reasonable future enhancement, but it must show the source run, resolved inputs and immutable-vs-new artifacts before explicit confirmation. It must not silently overwrite datasets or artifacts. |

## Result

- **One scanner false negative** (glossary) has been corrected in
  `tools/backend_gui_installability_audit.py`, with a regression test in
  `tests/test_backend_gui_installability.py`.
- **Twelve route declarations in the table are compatibility aliases; two more
  are protocol/host-lifecycle operations**, not eleven missing GUI features.
- **Two operations are genuine follow-up product opportunities**:
  multitask analysis and workflow-run replay (both P2; neither is silently
  claimed as implemented).
- The remaining entries are intentional non-GUI or compatibility surfaces.

The alias classification is based on the actual route decorators and shared
handler functions in `routes/datasets.py` and `routes/ml.py`; the lifecycle
classification is based on `routes/system.py`; the replay opportunity is
registered in `routes/workflow.py`. The glossary false-negative correction
is source-level verified, but a fresh complete CI run is still needed to
confirm the post-fix operation census. No routes were removed merely to
improve the coverage ratio.


## Addendum — nested validation route added after the baseline

The 290-operation denominator and 17-item gap table above describe the source snapshot used for this review. The later Windows Studio parity pass added `POST /api/v1/ml/nested-validation` and a matching typed frontend client/lane. This route is therefore outside the original 290-operation census. Re-run `tools/backend_gui_installability_audit.py` on the updated branch before publishing a refreshed API/UI coverage denominator; do not reuse 290 as the current count.
