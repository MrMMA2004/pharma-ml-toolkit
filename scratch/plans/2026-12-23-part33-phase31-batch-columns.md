# part33 Phase 3.1 (VIZ-01) — the aligned batch column/matrix contract

**Goal:** imported datasets drive all six StatPlots kinds through ONE aligned
batch retrieval per lane — never columns assembled from separately truncated
500-row pulls without row identity.

**Architecture:** a new backend endpoint `POST /api/v1/datasets/{id}/columns/batch`
(bounded, aligned, null-masked, schema-typed) over the registered DatasetStore
frame; a typed frontend client lane `datasetsApi.columnsBatch()`; the
VisualizationPage bridge gains regression-pair and matrix-column pulls that ride
the aligned contract and disclose total/rendered/excluded rows. The
single-column bridge stays untouched for the one-dimensional kinds.

**Tech Stack:** FastAPI + Pydantic + pandas (backend), vitest + the typed
api client (frontend). English-only strings; i18n keys added to BOTH locales.

**Spec:** upload/MASTER_PROMPT part33.docx §3.1-§3.2 (Phase 3.1 / VIZ-01).

## Global Constraints

- Do not weaken the stat route's Pydantic bounds or scientific checks.
- Deterministic cap policy: default limit 1000, hard cap 2000 rows per batch
  request, 12 columns max, duplicates refused; `row_index` preserves original
  order; `truncated`/`n_rows`/`returned` expose exclusions (§17.3 honesty).
- The single-column bridge (500-cap) keeps its contract — backward compatible.
- TDD: every production change rides a watched RED first.

## Review Focus

- Ragged matrix risk: the aligned batch guarantees identical row sets per
  column — a pull with a null row must drop that row in EVERY selected column.
- Mixed-type columns: `kinds` classifies numeric/integer/boolean/string/
  datetime/other so the frontend selects numeric columns only for stat lanes.
- Truncated pulls keep pairing: both columns truncate on the SAME row_index.
- Unknown-column refusals name every unknown column at once (one round trip).
- col_labels for matrix lanes come from real dataset column names (≤200 cap).

## Task 1 — backend batch endpoint (RED → GREEN)

**Files:**
- Test: `pharma-ml-toolkit/tests/api/test_datasets_columns_batch.py`
- Modify: `pharma-ml-toolkit/src/pharmaml/api/routes/datasets.py`

**Interfaces (produced):**
- `POST /api/v1/datasets/{dataset_id}/columns/batch`
  body `{"columns": [str] 1..12, "limit": int 1..2000 default 1000}`
  → `{"dataset_id", "columns", "dtypes", "kinds", "n_rows", "returned",
     "truncated", "row_index", "values", "null_masks", "null_counts"}`
- Refusals: 404 unknown dataset; 422 duplicate columns; 422 count > 12;
  422 limit out of bounds; 404 unknown columns (all named).

- [ ] Step 1: write the failing suite; run; watch 404-vs-200 RED
- [ ] Step 2: implement `ColumnsBatchRequest` + handler + `_dtype_kind`
      helper; run; GREEN
- [ ] Step 3: regression guard — the single-column bridge suite stays green

## Task 2 — the six kinds from the Imported dataset path (RED → GREEN)

**Files:**
- Test: `pharma-ml-toolkit/tests/api/test_statplots_imported_dataset.py`

**Interfaces (consumed):** Task 1's endpoint + the existing stat route.

- [ ] Step 1: write the composed six-kind suite (register → batch → stat);
      watch RED on the missing endpoint, then GREEN after Task 1
- [ ] Step 2: the truncated-pull pairing clause (limit 4 keeps row identity)
- [ ] Step 3: the null-row exclusion clause (aligned masks → finite pairs)

## Task 3 — frontend client lane (RED → GREEN)

**Files:**
- Test: `pharma-ml-toolkit/frontend/src/services/datasets/__tests__/client.test.ts`
- Modify: `pharma-ml-toolkit/frontend/src/services/datasets/client.ts`

**Interfaces (produced):** `datasetsApi.columnsBatch(datasetId, columns,
limit?)` → `ColumnsBatch` (narrowed: unknown kind → "other"; limit clamped
1..2000 client-side; malformed payloads throw `parseColumnsBatch` errors).

- [ ] Step 1: RED — the missing-method failure watched
- [ ] Step 2: GREEN — types + parser + method; suite green

## Task 4 — the VisualizationPage bridge lanes (pair + matrix)

**Files:**
- Modify: `pharma-ml-toolkit/frontend/src/features/visualization/VisualizationPage.tsx`
- Modify: `pharma-ml-toolkit/frontend/src/services/i18n/en.ts` + `fa.ts`

- [ ] Step 1: aligned pair pull (batch [x, y] once → rows with any null
      excluded, count disclosed → xText/yText)
- [ ] Step 2: aligned matrix pull (batch 2..8 numeric columns once → matrix
      text + real column names as col_labels; exclusions disclosed)
- [ ] Step 3: i18n keys in BOTH locales; tsc 0; vitest suites green; the
      python drift guard (test_frontend_viz_stat_kinds.py) green
