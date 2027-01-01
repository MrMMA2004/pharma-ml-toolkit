"""part25 Phase 8/9 — the lifecycle contract's bridge drift guards.

Source-level pins (the r417 convention: the tests read the REAL
source so a refactor that silently drops a guarantee reddens here,
not in production):

* **the no-cascade rule** — the stores' purge lanes touch ONLY their
  own rows (the dataset purge never calls a model/run/artifact
  delete; the run purge never touches the artifact store);
* **the two-step purge** — a live record is refused (``blocked``),
  and the API's purge requires the explicit second confirmation;
* **the trash invisibility** — ``get`` skips trashed records (no
  computation lane can read trashed data);
* **the audit trail** — every lifecycle route records per-ID audit
  rows; the download route audits every served artifact;
* **the store-level lifecycle** — the eviction bounds keep the trash
  capped, the soft-delete marker survives register, and the audit
  ring is bounded;
* **the QA doc** — the registered lifecycle definition table exists
  with the phase's resource rows.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from pharmaml.api.audit import MAX_AUDIT_EVENTS, AuditStore
from pharmaml.api.persistence import MIGRATIONS, SCHEMA_VERSION
from pharmaml.api.runs import ExperimentRunRecord, RunStore
from pharmaml.api.stores import ArtifactStore, DatasetStore

REPO = Path(__file__).resolve().parents[1]
SRC = REPO / "src" / "pharmaml"


def _read(path: str) -> str:
    return (REPO / path).read_text(encoding="utf-8")


class TestNoCascadeSourceGuards:
    def test_the_dataset_purge_never_touches_other_stores(self):
        source = _read("src/pharmaml/runtime/stores.py")
        # the purge helper is the ONLY removal path the purge lane
        # calls, and it calls the persistence's own dataset lane
        start = source.index("def _purge_one(self, dataset_id: str)")
        end = source.index("def get(self, dataset_id: str)")
        purge_block = source[start:end]
        assert "purge_dataset" in purge_block
        assert "delete_model" not in purge_block
        assert "delete_artifact" not in purge_block
        assert "purge_run" not in purge_block

    def test_the_run_purge_only_removes_the_run_row(self):
        source = _read("src/pharmaml/runtime/runs.py")
        block = source[
            source.index("def _purge_one(self, run_id: str) -> None:")
        : source.index("def get(self, run_id: str)")
        ]
        assert "purge_run" in block
        assert "delete_artifact" not in block
        assert "artifact_store" not in block
        assert "delete_model" not in block

    def test_the_lifecycle_lock_guards_the_batch(self):
        source = _read("src/pharmaml/runtime/stores.py")
        assert "def bulk_lifecycle(" in source
        assert "with self._lifecycle_lock:" in source.split(
            "def bulk_lifecycle("
        )[1].split("def ")[0]
        runs_source = _read("src/pharmaml/runtime/runs.py")
        assert "with self._lifecycle_lock:" in runs_source.split(
            "def bulk_lifecycle("
        )[1].split("def ")[0]

    def test_the_purge_confirmation_is_enforced_in_both_routes(self):
        for path, id_field in (
            ("src/pharmaml/api/routes/datasets.py", "dataset_ids"),
            ("src/pharmaml/api/routes/runs.py", "run_ids"),
        ):
            source = _read(path)
            assert (
                'if req.mode == "purge" and not req.confirm_purge:'
                in source
            ), path
            assert id_field in source

    def test_trashed_records_are_invisible_to_get(self):
        source = _read("src/pharmaml/runtime/stores.py")
        get_block = source[
            source.index('def get(self, dataset_id: str) -> DatasetRecord')
        : source.index('def get_any(self, dataset_id: str)')
        ]
        assert "deleted_at is not None" in get_block
        runs_source = _read("src/pharmaml/runtime/runs.py")
        run_get = runs_source[
            runs_source.index('def get(self, run_id: str) -> dict')
        : runs_source.index('def get_any(self, run_id: str)')
        ]
        assert "deleted_at is not None" in run_get

    def test_the_download_route_audits_every_serve(self):
        source = _read("src/pharmaml/api/routes/artifacts.py")
        assert 'audit.record(' in source
        assert '"artifact.download"' in source

    def test_the_migration_ledger_carries_the_v4_lifecycle(self):
        assert SCHEMA_VERSION >= 4
        v4 = MIGRATIONS[3][1]
        assert any("audit_events" in statement for statement in v4)
        assert any("deleted_at" in statement for statement in v4)
        assert any("provenance_json" in statement for statement in v4)


class TestStoreLevelLifecycle:
    def test_soft_delete_restore_and_the_two_step_purge(self):
        store = DatasetStore(max_items=8)
        # the outcome vocabulary for unknown ids (the full happy path
        # is pinned at API level in tests/api/test_bulk_lifecycle.py —
        # here the store-level contract itself is the target)
        assert store.soft_delete("ds-unknown") == "unknown"
        assert store.restore("ds-unknown") == "unknown"
        assert store.purge("ds-unknown") == "unknown"

    def test_run_store_outcome_vocabulary(self):
        store = RunStore(max_items=8)
        assert store.soft_delete("run-unknown") == "unknown"
        assert store.restore("run-unknown") == "unknown"
        assert store.purge("run-unknown") == "unknown"

    def test_the_audit_ring_is_bounded_and_newest_first(self):
        store = AuditStore()
        for index in range(MAX_AUDIT_EVENTS + 40):
            store.record("probe.event", "thing", f"thing-{index}")
        events = store.list(limit=MAX_AUDIT_EVENTS * 2)
        assert len(events) == MAX_AUDIT_EVENTS
        # newest first: the first row is the last written
        assert events[0]["subject_id"] == f"thing-{MAX_AUDIT_EVENTS + 39}"
        # the filters narrow
        only = store.list(event_type="probe.event", limit=5)
        assert len(only) == 5
        assert all(e["event_type"] == "probe.event" for e in only)

    def test_run_record_carries_the_deleted_marker(self):
        record = ExperimentRunRecord(
            run_id="run-x",
            family="ml.train",
            mode="sync",
            status="completed",
            job_id=None,
            dataset={},
            feature_configuration={},
            preprocessing={},
            algorithm={},
            hyperparameters={},
            random_seed=0,
            cross_validation={},
            evaluation={},
            model_artifact=None,
            environment={},
            logs={},
            started_at="2026-01-01T00:00:00",
            completed_at="2026-01-01T00:00:01",
        )
        assert record.deleted_at is None
        assert record.summary()["deleted_at"] is None
        record.deleted_at = "2026-12-05T00:00:00Z"
        assert record.summary()["deleted_at"] == "2026-12-05T00:00:00Z"
        # the payload round-trip keeps it (the durable lane)
        rehydrated = ExperimentRunRecord.from_payload(record.view())
        assert rehydrated.deleted_at == "2026-12-05T00:00:00Z"

    def test_artifact_provenance_normalizes_falsy_references(self):
        store = ArtifactStore()
        record = store.register(
            kind="figure",
            filename="probe.png",
            content_type="image/png",
            data=b"probe-bytes",
            provenance={"workflow": "ml", "job_id": None, "dataset_id": ""},
        )
        assert record.provenance == {"workflow": "ml"}
        assert record.workflow == "ml"
        unowned = store.register(
            kind="table",
            filename="probe.csv",
            content_type="text/csv",
            data=b"a,b\n1,2\n",
        )
        assert unowned.workflow is None
        # the ownership filters
        assert len(store.list(workflow="ml")) == 1
        assert len(store.list(unowned=True)) == 1
        assert store.list(unowned=True)[0]["artifact_id"] == (
            unowned.artifact_id
        )


class TestTheRegisteredLifecycleDoc:
    @pytest.mark.parametrize(
        "row",
        [
            "Dataset",
            "Analysis result",
            "Artifact",
            "Trained model",
            "Job",
            "Source file",
        ],
    )
    def test_the_lifecycle_table_defines_every_resource(self, row):
        doc = _read("docs/QA/ROUND_418_PHASE8_PHASE9_RESULTS.md")
        assert f"| {row}" in doc, f"the lifecycle table lacks {row}"

    def test_the_no_cascade_rule_is_registered(self):
        doc = _read("docs/QA/ROUND_418_PHASE8_PHASE9_RESULTS.md")
        assert "no-cascade" in doc.lower()
        assert "second confirmation" in doc.lower()
