# Round 418 — part25 Phases 8 + 9 (two phases in one round): the per-workflow visualization + the real download lane, and the bulk deletion with dependency protection (1.2.285 → 1.2.286)

**R418 — the 211th recorded run (the interactive "Continue MASTER_PROMPT part25 (two phases in a row)" firing).**

## §0 The open (the standing checks, live GitHub API)

- No rollback this round: the tree clean at `86145fe1` == origin/main (the r417 close-out).
- CI at the r417 push `a2c383ff`: run **47077900531 completed success** + the Push-on-main lane **47077900306 completed success** + the close-out commit's own CI **47078833959 completed success** — the round fully closed.
- **The pen-test `47050352463` still in_progress = NOT TESTED** (the standing verdict; every completed predecessor cancelled). Rides.
- **NO release/tag** (the part25 rule; **v1.2.276 stands**); 1.2.286 is a dev-only carrier bump.

## §1 Phase 8 — per-workflow visualization + the real download (PASS)

### §1.1 The ownership architecture (the artifact registry's provenance block)

Every artifact now carries a structured **provenance block** (`ArtifactRecord.provenance`, migration v4's `provenance_json` column): the producing `workflow` family + the `run_id` / `job_id` / `dataset_id` / `model_id` references, normalized (falsy references dropped, unknown keys preserved under `context`). The registration sites tagged at the source:

| Surface | workflow tag | references carried |
|---|---|---|
| `ml.py` SHAP figures (`shap-*.png`) | `ml` | model_id + job_id |
| `ml_reports.py` PDF report (`*-report.pdf`) | `ml` (param; `dl` reuses the builder) | model_id + dataset_id |
| `applicability_domain.py` (AD plot, Williams plot) | `ml` | model_id + the lane context |
| `docking.py` (receptor/ligand PDBQT, import structures, figures) | `docking` | — |
| `md.py` (the analysis panels) | `md` | — |
| `database.py` (the backup bundle) | `database` | the lane context |
| the generic Image Lab (`visualization.py`) + the raw artifacts surface | **unowned** (`null`) | dataset_id where a registered dataset fed the figure |

### §1.2 The ownership filters + the cross-workflow rollup

- `GET /api/v1/artifacts?workflow=ml&run_id=…&dataset_id=…&model_id=…&job_id=…` — the workflow result cards' query (AND semantics).
- `GET /api/v1/artifacts?unowned=true` — the generic Visualization's surface (the Image Lab's own outputs only).
- `GET /api/v1/artifacts/workflow-summary` — the cross-workflow comparison: per family the count, per-kind counts, total bytes, newest timestamp; unowned rolls up under `null` (never a fabricated pseudo-family).

### §1.3 The workflow result cards (the producing calculation's own surface)

The shared `WorkflowArtifactsCard` (`frontend/src/components/artifacts/`) mounted in **six** workflow pages (ML, deep-learning, docking, PK/PD, generative, MD): every artifact the workflow produced, under the workflow itself, each row carrying the phase's full metadata contract — filename, kind, MIME, size, SHA-256, timestamp, and the run/job + dataset/model provenance line — with per-row metadata disclosure (the full digest, the suggested name, the meta block) and the REAL download button.

### §1.4 The generic Visualization (the ownership rule's other half)

The Stage-1 registry gallery now queries `unowned=true` (the Image Lab keeps only its own outputs); a new **Cross-workflow** stage renders the rollup (per family: count, kinds, bytes, newest) — the outputs this page does NOT own, compared across families. The stage numbering shifted (Cross-workflow = 7, Export = 8).

### §1.5 The REAL download lane (click-to-file, never status text)

`frontend/src/services/artifacts/download.ts` — `saveArtifact()`:

1. **fetch + verify first** — the registry view's SHA-256 (the expected digest), the download's `X-Artifact-SHA256` (the route's promise), and the local `crypto.subtle` re-computation are cross-checked; a mismatch at ANY layer throws `ArtifactDigestMismatchError` and **REFUSES the save** (no anchor, no dialog, no bytes on disk — the r417-era behavior of downloading mismatched bytes with a red status is retired). An insecure context (the local half unavailable) saves with the honest `null` note.
2. **a real file lands** — in the Tauri host, the new `save_artifact` IPC command (`src-tauri/src/commands.rs`, the `rfd` native save dialog on a `spawn_blocking` thread, the filename sanitized again host-side, a cancelled dialog = `{saved: false}`, never an error) writes exactly the verified bytes; in the browser, a Blob object URL drives a real `<a download>` anchor click.
3. **hygiene** — the client-side filename sanitize (basename semantics mirroring the Rust broker's `rsplit`, control characters/quotes stripped, capped at 120, the `artifact-<id>` fallback) and the object-URL revoke deferred to the next macrotask (never same-tick).

The capability posture is unchanged: the WebView gains NO filesystem or dialog capability (`capabilities/default.json` stays `core:default`); the one privileged hop is the user-initiated `save_artifact` command.

### §1.6 The audit trail

The append-only `AuditStore` (`api/audit.py`, migration v4's `audit_events` table, bounded in-memory ring of 500 + SQLite write-through + startup rehydration): every download writes `artifact.download` (the digest served, filename, kind, the provenance owner) at the moment the bytes leave the store; every lifecycle action (§2) writes per-ID rows. `GET /api/v1/audit?subject_type=&subject_id=&event_type=` is the read lane (newest first, filterable, bounded).

## §2 Phase 9 — the bulk deletion with dependency protection (PASS)

### §2.1 The lifecycle definition (every resource, before any cascade)

| Resource | Live | Soft delete (trash) | Restore | Permanent purge | The no-cascade rule |
|---|---|---|---|---|---|
| Dataset | the registry + every computation lane | `deleted_at` marker; invisible to `get` (no compute over trashed data); the vault copy kept | the marker cleared; references relink | row + the dataset's OWN source bytes (the vault copy) — two-step only | models, runs, artifacts and derived frames NEVER deleted by a dataset delete |
| Analysis result (experiment run) | the lineage table + detail | `deleted_at` marker; hidden from list/detail | the marker cleared | the run row only — two-step only | the model artifact, the job history and the dataset NEVER deleted by a run delete |
| Artifact | the registry + downloads | (the existing single-row evict lane, unchanged) | — | the evict (its own bytes only) | never cascades into a model/run/dataset |
| Trained model | the model registry | (the existing single-row evict lane, unchanged) | — | the evict (its own joblib bytes) | never deletes the dataset/artifacts it references |
| Job | the job history (the SQLite audit trail) | (its own cancel/retire states) | — | the history rows | never touched by any dataset/run delete |
| Source file | the dataset's vault copy | kept for the restore (the soft delete never touches it) | — | removed with the dataset's purge only | no other record's payload is ever removed |

### §2.2 The bulk API (validated, idempotent, per-ID outcomes)

- `POST /api/v1/datasets/bulk-delete` — `{dataset_ids (1–100), mode: soft|purge, confirm_purge}`: duplicates collapsed + reported; unknown IDs in the per-ID outcomes (`deleted` / `already_deleted` / `blocked` / `unknown`); the purge requires `confirm_purge=true` (the API's own second confirmation) **and** only ever removes TRASHED rows (a live row answers `blocked` — the two-step rule); the dependency preview (models / runs / artifacts / the source-file state) rides the answer.
- `POST /api/v1/datasets/bulk-restore` — the undo lane (idempotent: a live row answers `not_in_trash`).
- `GET /api/v1/datasets/trash` + `GET /api/v1/datasets/{id}/dependencies` — the trash view + the no-cascade preview (live OR trashed).
- The runs mirror: `POST /api/v1/runs/bulk-delete` + `bulk-restore` + `GET /api/v1/runs/trash` (the analysis results; the model-artifact reference survives every action).
- Every action audited per ID; the per-store lifecycle lock makes each batch atomic against other batches (the concurrency test: two parallel batches, both consistent).

### §2.3 The GUI

- The Datasets page: a checkbox column (the row-select and the bulk-select never collide — `stopPropagation`), the shared `BulkActionBar` (the live count, the filtered select-all, the confirm panel, the per-ID results summary), and the **Trash card** (the restorable rows + the restore/purge mode toggle; the purge carries the SECOND confirmation — the acknowledgement checkbox before the destructive button arms).
- The Experiment log (`RunLineage`): the same bar + the trash section for the analysis results.

## §3 The Tauri host

The third IPC command `save_artifact` (`rfd = "0.15"`, the sync dialog on `spawn_blocking` inside the async command — the window's event loop never stalls). The Windows CI lane compiles it (`cargo tauri build --target x86_64-pc-windows-msvc`); the sandbox has no cargo, so the command is verified by inspection + the frontend's invoke-contract tests (the bytes array, the filename, the cancel path, the mismatch-refused-before-dialog path).

## §4 The gates

- New backend: `tests/api/test_artifact_provenance.py` (**10**), `tests/api/test_bulk_lifecycle.py` (**17**), `tests/test_lifecycle_contract.py` (**14** bridge drift guards) = **41**.
- New vitest: `download.test.ts` (**13** — the anchor click, the deferred revoke, the three refusal layers, the insecure-context honesty, the Tauri broker + cancel + pre-dialog refusal), `WorkflowArtifactsCard.test.tsx` (**6**), `BulkActionBar.test.tsx` (**6**) = **25**.
- The neighbors: the artifacts/datasets/runs/persistence/report suites green at baseline (58 passed + 1 skip); the DatasetsPage/VisualizationPage/RunLineage suites green with the new surfaces (57).
- The full-gate verdicts ride the worklog's round-418 entry (the ten-chunk gate, the notebooks, the consolidated vitest, tsc/eslint/ruff/mypy, the contract pins).

## §5 Not done / honest ledger

- The PK/PD and generative workspaces register no server-side artifacts today (their charts are the Phase-7 client-side Plotly contract) — their cards show the honest empty state until a server artifact lane lands there.
- The single-row dataset Delete stays the §3.1 evict lane (its own two-step gate, pinned by the existing tests); the trash-first flow is the bulk lane's contract. The two semantics coexist, labeled.
- The audit trail is a bounded ring (500) in memory + SQLite in durable mode — an audit ring, not a legal-retention ledger.
- The Rust `save_artifact` command is inspection-verified only in this environment (no cargo in the sandbox); the Windows CI compile is the gate.
- The pen-test `47050352463` rides in progress = NOT TESTED.

## §6 The ship

The carrier bump **1.2.285 → 1.2.286** (the lockstep carriers); `scratch/shell/ship_r418.sh` sweeps the older zips, builds at the terminal tree, publishes five homes + the root dist-archive (six byte-identical) + the offsite. The shipped `pharma-ml-toolkit-v1.2.286.zip` = **30,984,603 B sha256 `e47138cdde511099…`**, six homes byte-identical + the offsite at 13 zips. **NO release/tag** (the part25 rule; **v1.2.276 stands**).
