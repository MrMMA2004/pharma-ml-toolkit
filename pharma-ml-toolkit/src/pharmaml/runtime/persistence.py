"""SQLite persistence for the local backend (part11 Phase Eleven).

The part10 stores were session-scoped by design — the Tauri host
re-uploaded everything after a restart.  part11 replaces that contract:

* SQLite is the persistent local application database (the Python
  backend owns it; the frontend never touches the file);
* large payloads (dataset source bytes, pickled models, artifact
  bytes) live in the backend-managed **file vault** — SQLite stores
  identifiers, paths, hashes and metadata (§16.2: no big BLOBs by
  default);
* the database lives in a writable user-data directory —
  ``%LOCALAPPDATA%\\PharmaML Studio`` on Windows, the XDG data home
  elsewhere — never inside the installation directory (§16.5);
* schema changes go through **versioned migrations**
  (``schema_migrations`` ledger, idempotent, transactional);
* connections are opened per operation with ``foreign_keys``,
  ``journal_mode=WAL`` and a busy timeout (§16.4's
  connection-per-worker *or* -per-operation strategy — no connection
  is ever shared across threads).

Activation contract (honest and test-friendly):

* ``create_app()`` without ``data_dir`` stays **ephemeral** — the
  documented library/test default, fresh per app, nothing written to
  the user's disk (the 178 existing api tests rely on it);
* ``create_app(data_dir=...)`` (or the ``PHARMAML_STUDIO_DATA``
  environment variable) turns persistence on at that directory —
  stores write through, ``create_app`` recovers the prior registry,
  jobs keep their history across restarts;
* the real host entry (``python -m pharmaml.api`` /
  :func:`pharmaml.api.server.serve`) always passes the platform
  user-data directory, so the *shipped application* is durable.
"""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import time
import uuid
from contextlib import suppress
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .stores import json_safe

if TYPE_CHECKING:  # pragma: no cover - annotation-only import
    import zipfile

__all__ = [
    "APP_DIR_NAME",
    "FileVault",
    "Persistence",
    "default_data_dir",
    "resolve_data_dir",
]

#: The per-application directory name under the platform data home.
APP_DIR_NAME = "PharmaML Studio"

#: SQLite pragras applied to EVERY connection (§16.4 safety rules).
_BUSY_TIMEOUT_MS = 5000

#: Migration 1 — the base registry schema (v1).
_V1_SCHEMA = [
    """
    CREATE TABLE datasets (
        dataset_id     TEXT PRIMARY KEY,
        name           TEXT NOT NULL,
        source_filename TEXT NOT NULL,
        size_bytes     INTEGER NOT NULL,
        sha256         TEXT NOT NULL,
        target         TEXT,
        task           TEXT,
        n_rows         INTEGER,
        n_columns      INTEGER,
        created_at     TEXT NOT NULL,
        storage_rel    TEXT
    )
    """,
    """
    CREATE TABLE trained_models (
        model_id       TEXT PRIMARY KEY,
        name           TEXT NOT NULL,
        task           TEXT NOT NULL,
        dataset_id     TEXT REFERENCES datasets(dataset_id) ON DELETE SET NULL,
        target         TEXT,
        features_json  TEXT NOT NULL DEFAULT '[]',
        n_train_rows   INTEGER,
        best_params_json TEXT NOT NULL DEFAULT '{}',
        cv_scores_json TEXT,
        cv_mean        REAL,
        cv_std         REAL,
        fit_seconds    REAL,
        created_at     TEXT NOT NULL,
        storage_rel    TEXT
    )
    """,
    """
    CREATE TABLE jobs (
        job_id         TEXT PRIMARY KEY,
        operation      TEXT NOT NULL,
        workspace      TEXT NOT NULL,
        state          TEXT NOT NULL,
        created_at     TEXT NOT NULL,
        started_at     TEXT,
        completed_at   TEXT,
        progress       INTEGER NOT NULL DEFAULT 0,
        error          TEXT,
        request_json   TEXT
    )
    """,
    """
    CREATE TABLE artifacts (
        artifact_id    TEXT PRIMARY KEY,
        kind           TEXT NOT NULL,
        filename       TEXT NOT NULL,
        content_type   TEXT NOT NULL,
        size_bytes     INTEGER NOT NULL,
        sha256         TEXT NOT NULL,
        created_at     TEXT NOT NULL,
        meta_json      TEXT,
        storage_rel    TEXT
    )
    """,
    """
    CREATE TABLE user_preferences (
        key            TEXT PRIMARY KEY,
        value_json     TEXT NOT NULL,
        updated_at     TEXT NOT NULL
    )
    """,
]

#: Migration 2 — the reporting indexes + the generative priors table
#: (added when the generative workspace gained durable priors).
_V2_SCHEMA = [
    "CREATE INDEX idx_datasets_created ON datasets (created_at)",
    "CREATE INDEX idx_trained_models_created ON trained_models (created_at)",
    "CREATE INDEX idx_jobs_created ON jobs (created_at)",
    "CREATE INDEX idx_artifacts_created ON artifacts (created_at)",
    """
    CREATE TABLE generative_priors (
        prior_id       TEXT PRIMARY KEY,
        name           TEXT NOT NULL,
        kind           TEXT NOT NULL DEFAULT 'smiles_rnn',
        params_json    TEXT NOT NULL DEFAULT '{}',
        n_train_smiles INTEGER,
        losses_json    TEXT NOT NULL DEFAULT '[]',
        corpus_source  TEXT,
        created_at     TEXT NOT NULL,
        storage_rel    TEXT
    )
    """,
]

#: Migration 3 — part16 §15.2 (Phase 12): the experiment-run lineage
#: table.  ``payload_json`` holds the full §15.2 record; the indexed
#: columns mirror the list-view projection for SQL-side filtering.
_V3_SCHEMA = [
    """
    CREATE TABLE experiment_runs (
        run_id         TEXT PRIMARY KEY,
        family         TEXT NOT NULL,
        status         TEXT NOT NULL,
        job_id         TEXT,
        mode           TEXT,
        dataset_id     TEXT,
        model_id       TEXT,
        model_name     TEXT,
        created_at     TEXT NOT NULL,
        completed_at   TEXT,
        payload_json   TEXT NOT NULL
    )
    """,
    "CREATE INDEX idx_experiment_runs_created ON experiment_runs (created_at)",
]

#: Migration 4 — part25 Phase 8/9: the artifact provenance block
#: (the workflow owner + the run/job/dataset/model references that
#: produced each artifact), the soft-delete markers for the Phase-9
#: lifecycle (``deleted_at`` on datasets + experiment_runs — the
#: trash/restore/purge lane), and the append-only audit trail
#: (every download, digest mismatch and lifecycle action).
_V4_SCHEMA = [
    """
    CREATE TABLE audit_events (
        event_id     TEXT PRIMARY KEY,
        event_type   TEXT NOT NULL,
        subject_type TEXT NOT NULL,
        subject_id   TEXT NOT NULL,
        actor        TEXT NOT NULL DEFAULT 'session',
        detail_json  TEXT,
        created_at   TEXT NOT NULL
    )
    """,
    "CREATE INDEX idx_audit_events_subject ON audit_events (subject_type, subject_id)",
    "ALTER TABLE datasets ADD COLUMN deleted_at TEXT",
    "ALTER TABLE experiment_runs ADD COLUMN deleted_at TEXT",
    "ALTER TABLE artifacts ADD COLUMN provenance_json TEXT",
]

#: The ordered, versioned migration ledger (§16.4).
MIGRATIONS: list[tuple[int, list[str]]] = [
    (1, _V1_SCHEMA),
    (2, _V2_SCHEMA),
    (3, _V3_SCHEMA),
    (4, _V4_SCHEMA),
    (
        5,
        [
            (
                "CREATE TABLE workflow_runs ("
                "run_id TEXT PRIMARY KEY, workflow_name TEXT NOT NULL, "
                "state TEXT NOT NULL, seed INTEGER NOT NULL, "
                "started_at TEXT NOT NULL, completed_at TEXT, "
                "payload_json TEXT NOT NULL)"
            ),
            (
                "CREATE INDEX idx_workflow_runs_started "
                "ON workflow_runs (started_at)"
            ),
            (
                "CREATE TABLE workflow_specs ("
                "spec_id TEXT PRIMARY KEY, name TEXT NOT NULL, "
                "description TEXT, payload_json TEXT NOT NULL, "
                "created_at TEXT NOT NULL)"
            ),
        ],
    ),
    (
        6,
        [
            (
                "CREATE TABLE active_learning_runs ("
                "run_id TEXT PRIMARY KEY, labeled_dataset_id TEXT NOT NULL, "
                "pool_dataset_id TEXT NOT NULL, feature_columns_json TEXT NOT NULL, "
                "target_column TEXT NOT NULL, smiles_column TEXT, id_column TEXT, "
                "strategy TEXT NOT NULL, n_query INTEGER NOT NULL, "
                "random_state INTEGER NOT NULL, exported_ids_json TEXT NOT NULL, "
                "imported_ids_json TEXT NOT NULL, "
                "retrained_import_count INTEGER NOT NULL, "
                "retrained_round INTEGER NOT NULL, created_at TEXT NOT NULL, "
                "storage_rel TEXT)"
            ),
            (
                "CREATE INDEX idx_active_learning_runs_created "
                "ON active_learning_runs (created_at)"
            ),
        ],
    ),
    (
        7,
        [
            """
            CREATE TABLE privacy_budgets (
                budget_id TEXT PRIMARY KEY,
                epsilon_limit REAL NOT NULL CHECK (epsilon_limit > 0),
                epsilon_spent REAL NOT NULL DEFAULT 0 CHECK (epsilon_spent >= 0),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """,
            """
            CREATE TABLE privacy_releases (
                release_id TEXT PRIMARY KEY,
                budget_id TEXT NOT NULL REFERENCES privacy_budgets(budget_id),
                idempotency_key TEXT NOT NULL,
                request_hash TEXT NOT NULL,
                dataset_sha256 TEXT NOT NULL,
                epsilon_cost REAL NOT NULL CHECK (epsilon_cost > 0),
                state TEXT NOT NULL CHECK (state IN ('RESERVED', 'COMMITTED', 'FAILED')),
                response_json TEXT,
                created_at TEXT NOT NULL,
                completed_at TEXT,
                error TEXT,
                UNIQUE (budget_id, idempotency_key)
            )
            """,
            "CREATE INDEX idx_privacy_releases_budget_created ON privacy_releases (budget_id, created_at)",
        ],
    ),

    (
        8,
        [
            """
            CREATE TABLE nested_validation_runs (
                run_id TEXT PRIMARY KEY,
                request_hash TEXT NOT NULL,
                dataset_id TEXT NOT NULL,
                dataset_sha256 TEXT NOT NULL,
                request_json TEXT NOT NULL,
                state TEXT NOT NULL CHECK (state IN ('QUEUED', 'RUNNING', 'CANCELLATION_REQUESTED', 'CANCELLED', 'FAILED', 'INTERRUPTED', 'COMPLETED')),
                total_folds INTEGER NOT NULL CHECK (total_folds >= 2),
                completed_folds INTEGER NOT NULL DEFAULT 0 CHECK (completed_folds >= 0),
                fold_results_json TEXT NOT NULL DEFAULT '[]',
                result_json TEXT,
                job_id TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                completed_at TEXT,
                error TEXT
            )
            """,
            "CREATE INDEX idx_nested_validation_state_updated ON nested_validation_runs (state, updated_at)",
        ],
    ),
]

#: The highest migration version known to this build.
SCHEMA_VERSION = MIGRATIONS[-1][0]


def default_data_dir() -> Path:
    """The writable platform user-data directory (§16.5).

    Windows: ``%LOCALAPPDATA%\\PharmaML Studio``; everywhere else the
    XDG data home (``$XDG_DATA_HOME`` or ``~/.local/share``).  The
    ``PHARMAML_STUDIO_DATA`` environment variable overrides both —
    tests and custom hosts use it.
    """
    override = os.environ.get("PHARMAML_STUDIO_DATA")
    if override:
        return Path(override).expanduser()
    if os.name == "nt":  # pragma: no cover - Windows host path
        base = os.environ.get("LOCALAPPDATA") or str(
            Path.home() / "AppData" / "Local"
        )
        return Path(base) / APP_DIR_NAME
    base = os.environ.get("XDG_DATA_HOME") or str(
        Path.home() / ".local" / "share"
    )
    return Path(base) / APP_DIR_NAME


def resolve_data_dir(data_dir: Any) -> Path | None:
    """Normalise a caller-supplied data dir (``None`` stays ``None``)."""
    if data_dir is None:
        return None
    return Path(data_dir).expanduser()


def _now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


class FileVault:
    """The backend-managed file store for large payloads (§16.2).

    Files are written under ``<root>/files/<category>/<uuid><ext>``
    atomically (temp file + ``os.replace``), referenced from SQLite
    by their **relative** path + sha256, and read back with explicit
    traversal protection (no ``..``, no absolute paths, resolved
    strictly inside the vault root).
    """

    def __init__(self, root: Path) -> None:
        self.root = root
        self._files_root = root / "files"
        self._files_root.mkdir(parents=True, exist_ok=True)

    # -- writes -------------------------------------------------------

    def save(self, category: str, data: bytes, ext: str = "") -> dict:
        """Store bytes; return ``storage_rel``/``sha256``/``size_bytes``."""
        if ext and not ext.startswith("."):
            ext = "." + ext
        category = _safe_segment(category)
        category_dir = self._files_root / category
        category_dir.mkdir(parents=True, exist_ok=True)
        rel = f"files/{category}/{uuid.uuid4().hex}{ext}"
        target = self.root / rel
        tmp = target.with_name(target.name + ".tmp")
        tmp.write_bytes(data)
        os.replace(tmp, target)
        return {
            "storage_rel": rel,
            "sha256": hashlib.sha256(data).hexdigest(),
            "size_bytes": len(data),
        }

    # -- reads --------------------------------------------------------

    def read(self, storage_rel: str | None) -> bytes:
        """Read a vault file back (traversal-checked)."""
        path = self._resolve(storage_rel)
        return path.read_bytes()

    def exists(self, storage_rel: str | None) -> bool:
        if not storage_rel:
            return False
        try:
            path = self._resolve(storage_rel)
        except ValueError:
            return False
        # the payload must actually BE on disk: the orphan sweep and
        # the recovery report both rely on this to detect vanished
        # files honestly (a resolvable-but-absent path is a missing
        # payload, not a present one)
        return path.is_file()

    # -- deletes ------------------------------------------------------

    def delete(self, storage_rel: str | None) -> None:
        if not storage_rel:
            return
        try:
            path = self._resolve(storage_rel)
        except ValueError:
            return
        path.unlink(missing_ok=True)

    # -- internals ----------------------------------------------------

    def _resolve(self, storage_rel: str | None) -> Path:
        if not storage_rel or not isinstance(storage_rel, str):
            raise ValueError("storage_rel is required")
        candidate = (self.root / storage_rel).resolve()
        vault_root = self._files_root.resolve()
        if vault_root not in candidate.parents:
            raise ValueError(f"path escapes the vault: {storage_rel!r}")
        return candidate


def _safe_segment(name: str) -> str:
    cleaned = "".join(
        c if c.isalnum() or c in "-_" else "_" for c in str(name)
    ).strip("_")
    return cleaned or "misc"


class Persistence:
    """The SQLite database + file vault pair (one per app instance).

    Every operation opens its own connection with the safety pragmas
    applied (foreign keys, WAL, busy timeout), commits and closes —
    the §16.4 connection-per-operation strategy: no connection is
    ever shared across the FastAPI event loop and the job threads.
    """

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.database_path = self.data_dir / "studio.db"
        self.vault = FileVault(self.data_dir)
        self.apply_migrations()

    # -- connection plumbing ------------------------------------------

    def connect(self) -> sqlite3.Connection:
        """Open a configured connection (caller commits/closes)."""
        conn = sqlite3.connect(str(self.database_path))
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute(f"PRAGMA busy_timeout = {_BUSY_TIMEOUT_MS}")
        conn.row_factory = sqlite3.Row
        return conn

    def _execute(
        self, sql: str, params: tuple | list = ()
    ) -> list[sqlite3.Row]:
        conn = self.connect()
        try:
            rows = conn.execute(sql, params).fetchall()
            conn.commit()
            return rows
        finally:
            conn.close()

    def _execute_write(
        self, sql: str, params: tuple | list = ()
    ) -> int:
        conn = self.connect()
        try:
            cur = conn.execute(sql, params)
            conn.commit()
            return cur.rowcount
        finally:
            conn.close()

    # -- migrations ----------------------------------------------------

    def apply_migrations(self) -> dict:
        """Apply pending migrations (idempotent, transactional)."""
        conn = self.connect()
        try:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS schema_migrations ("
                "version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)"
            )
            conn.commit()
            applied = {
                r["version"]
                for r in conn.execute(
                    "SELECT version FROM schema_migrations"
                ).fetchall()
            }
            for version, statements in MIGRATIONS:
                if version in applied:
                    continue
                conn.execute("BEGIN IMMEDIATE")
                try:
                    for statement in statements:
                        conn.execute(statement)
                    conn.execute(
                        "INSERT INTO schema_migrations VALUES (?, ?)",
                        (version, _now_iso()),
                    )
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
            applied_after = {
                r["version"]
                for r in conn.execute(
                    "SELECT version FROM schema_migrations"
                ).fetchall()
            }
            return {
                "schema_version": max(applied_after or {0}),
                "applied": sorted(
                    v for v in applied_after if v not in applied
                ),
            }
        finally:
            conn.close()

    def schema_version(self) -> int:
        rows = self._execute("SELECT MAX(version) AS v FROM schema_migrations")
        return int(rows[0]["v"] or 0)

    def integrity_check(self) -> str:
        rows = self._execute("PRAGMA integrity_check")
        return str(rows[0][0]) if rows else "unknown"

    # -- datasets ------------------------------------------------------

    def save_dataset(self, view: dict, source_bytes: bytes) -> dict:
        ref = self.vault.save("datasets", source_bytes, ".bin")
        self._execute_write(
            """
            INSERT OR REPLACE INTO datasets (
                dataset_id, name, source_filename, size_bytes, sha256,
                target, task, n_rows, n_columns, created_at, storage_rel,
                deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["dataset_id"],
                view["name"],
                view["source_filename"],
                int(view["size_bytes"]),
                ref["sha256"],
                view.get("target"),
                view.get("task"),
                int(view["shape"][0]) if view.get("shape") else None,
                int(view["shape"][1]) if view.get("shape") else None,
                view["created_at"],
                ref["storage_rel"],
                view.get("deleted_at"),
            ),
        )
        return ref

    def delete_dataset(self, dataset_id: str) -> None:
        rows = self._execute(
            "SELECT storage_rel FROM datasets WHERE dataset_id = ?",
            (dataset_id,),
        )
        self._execute_write(
            "DELETE FROM datasets WHERE dataset_id = ?", (dataset_id,)
        )
        for row in rows:
            self.vault.delete(row["storage_rel"])

    def load_dataset_source(self, dataset_id: str) -> bytes | None:
        rows = self._execute(
            "SELECT storage_rel FROM datasets WHERE dataset_id = ?",
            (dataset_id,),
        )
        if not rows or not rows[0]["storage_rel"]:
            return None
        return self.vault.read(rows[0]["storage_rel"])

    def set_dataset_deleted(
        self, dataset_id: str, deleted_at: str | None
    ) -> None:
        """Phase-9 lifecycle: mark/restore one dataset row (no vault IO)."""
        self._execute_write(
            "UPDATE datasets SET deleted_at = ? WHERE dataset_id = ?",
            (deleted_at, dataset_id),
        )

    def purge_dataset(self, dataset_id: str) -> None:
        """Phase-9 lifecycle: permanently remove row + source bytes."""
        self.delete_dataset(dataset_id)

    # -- trained models --------------------------------------------------

    def save_model(self, view: dict, payload: bytes) -> dict:
        ref = self.vault.save("models", payload, ".joblib")
        self._execute_write(
            """
            INSERT OR REPLACE INTO trained_models (
                model_id, name, task, dataset_id, target,
                features_json, n_train_rows, best_params_json,
                cv_scores_json, cv_mean, cv_std, fit_seconds,
                created_at, storage_rel
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["model_id"],
                view["name"],
                view["task"],
                view.get("dataset_id"),
                view.get("target"),
                json.dumps(json_safe(view.get("features") or [])),
                view.get("n_train_rows"),
                json.dumps(json_safe(view.get("best_params") or {})),
                json.dumps(json_safe(view.get("cv_scores") or None)),
                view.get("cv_mean"),
                view.get("cv_std"),
                view.get("fit_seconds"),
                view["created_at"],
                ref["storage_rel"],
            ),
        )
        return ref

    def delete_model(self, model_id: str) -> None:
        rows = self._execute(
            "SELECT storage_rel FROM trained_models WHERE model_id = ?",
            (model_id,),
        )
        self._execute_write(
            "DELETE FROM trained_models WHERE model_id = ?", (model_id,)
        )
        for row in rows:
            self.vault.delete(row["storage_rel"])

    def load_model_payload(self, model_id: str) -> bytes | None:
        rows = self._execute(
            "SELECT storage_rel FROM trained_models WHERE model_id = ?",
            (model_id,),
        )
        if not rows or not rows[0]["storage_rel"]:
            return None
        return self.vault.read(rows[0]["storage_rel"])

    # -- generative priors ------------------------------------------------

    def save_prior(self, view: dict, payload: bytes) -> dict:
        ref = self.vault.save("priors", payload, ".joblib")
        self._execute_write(
            """
            INSERT OR REPLACE INTO generative_priors (
                prior_id, name, kind, params_json, n_train_smiles,
                losses_json, corpus_source, created_at, storage_rel
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["prior_id"],
                view["name"],
                view.get("kind", "smiles_rnn"),
                json.dumps(json_safe(view.get("params") or {})),
                view.get("n_train_smiles"),
                json.dumps(json_safe(view.get("losses") or [])),
                # corpus_source is a dict ({"source": ..., "n": ...}) —
                # the TEXT column needs the JSON encoding, never the
                # raw dict (sqlite binds scalars only; the E2E caught
                # the ProgrammingError at exactly this parameter)
                json.dumps(json_safe(view.get("corpus_source") or {})),
                view["created_at"],
                ref["storage_rel"],
            ),
        )
        return ref

    def delete_prior(self, prior_id: str) -> None:
        rows = self._execute(
            "SELECT storage_rel FROM generative_priors WHERE prior_id = ?",
            (prior_id,),
        )
        self._execute_write(
            "DELETE FROM generative_priors WHERE prior_id = ?", (prior_id,)
        )
        for row in rows:
            self.vault.delete(row["storage_rel"])

    def load_prior_payload(self, prior_id: str) -> bytes | None:
        rows = self._execute(
            "SELECT storage_rel FROM generative_priors WHERE prior_id = ?",
            (prior_id,),
        )
        if not rows or not rows[0]["storage_rel"]:
            return None
        return self.vault.read(rows[0]["storage_rel"])

    # -- active learning runs -------------------------------------------

    def save_active_learning_run(self, view: dict, payload: bytes) -> dict:
        ref = self.vault.save("active_learning", payload, ".pkl")
        self._execute_write(
            """
            INSERT OR REPLACE INTO active_learning_runs (
                run_id, labeled_dataset_id, pool_dataset_id,
                feature_columns_json, target_column, smiles_column,
                id_column, strategy, n_query, random_state,
                exported_ids_json, imported_ids_json,
                retrained_import_count, retrained_round, created_at,
                storage_rel
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["run_id"],
                view["labeled_dataset_id"],
                view["pool_dataset_id"],
                json.dumps(json_safe(view.get("feature_columns") or [])),
                view["target_column"],
                view.get("smiles_column"),
                view.get("id_column"),
                view["settings"]["strategy"],
                int(view["settings"]["n_query"]),
                int(view["settings"]["random_state"]),
                json.dumps(json_safe(view.get("exported_ids") or [])),
                json.dumps(json_safe(view.get("imported_ids") or [])),
                int(view.get("retrained_import_count") or 0),
                int(view.get("retrained_round") or 0),
                view["created_at"],
                ref["storage_rel"],
            ),
        )
        return ref

    def delete_active_learning_run(self, run_id: str) -> None:
        rows = self._execute(
            "SELECT storage_rel FROM active_learning_runs WHERE run_id = ?",
            (run_id,),
        )
        self._execute_write(
            "DELETE FROM active_learning_runs WHERE run_id = ?", (run_id,)
        )
        for row in rows:
            self.vault.delete(row["storage_rel"])

    def load_active_learning_run_payload(self, run_id: str) -> bytes | None:
        rows = self._execute(
            "SELECT storage_rel FROM active_learning_runs WHERE run_id = ?",
            (run_id,),
        )
        if not rows or not rows[0]["storage_rel"]:
            return None
        return self.vault.read(rows[0]["storage_rel"])

    def list_active_learning_runs(self) -> list:
        return self._execute(
            "SELECT * FROM active_learning_runs ORDER BY created_at, run_id"
        )

    def update_active_learning_run(self, view: dict) -> None:
        self._execute_write(
            """
            UPDATE active_learning_runs SET
                imported_ids_json = ?,
                retrained_import_count = ?,
                retrained_round = ?
            WHERE run_id = ?
            """,
            (
                json.dumps(json_safe(view.get("imported_ids") or [])),
                int(view.get("retrained_import_count") or 0),
                int(view.get("retrained_round") or 0),
                view["run_id"],
            ),
        )

    # -- artifacts -------------------------------------------------------

    def save_artifact(self, view: dict, data: bytes) -> dict:
        suffix = Path(view.get("filename", "artifact")).suffix
        ref = self.vault.save("artifacts", data, suffix or ".bin")
        self._execute_write(
            """
            INSERT OR REPLACE INTO artifacts (
                artifact_id, kind, filename, content_type, size_bytes,
                sha256, created_at, meta_json, storage_rel, provenance_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["artifact_id"],
                view["kind"],
                view["filename"],
                view["content_type"],
                int(view["size_bytes"]),
                view["sha256"],
                view["created_at"],
                json.dumps(json_safe(view.get("meta") or {})),
                ref["storage_rel"],
                json.dumps(json_safe(view.get("provenance") or {})),
            ),
        )
        return ref

    def delete_artifact(self, artifact_id: str) -> None:
        rows = self._execute(
            "SELECT storage_rel FROM artifacts WHERE artifact_id = ?",
            (artifact_id,),
        )
        self._execute_write(
            "DELETE FROM artifacts WHERE artifact_id = ?", (artifact_id,)
        )
        for row in rows:
            self.vault.delete(row["storage_rel"])

    def load_artifact_data(self, artifact_id: str) -> bytes | None:
        rows = self._execute(
            "SELECT storage_rel FROM artifacts WHERE artifact_id = ?",
            (artifact_id,),
        )
        if not rows or not rows[0]["storage_rel"]:
            return None
        return self.vault.read(rows[0]["storage_rel"])

    # -- differential-privacy release ledger --------------------------------

    def reserve_privacy_release(
        self, *, budget_id: str, epsilon_limit: float, idempotency_key: str,
        request_hash: str, dataset_sha256: str, epsilon_cost: float,
    ) -> dict:
        """Atomically reserve a pure-DP release against a durable budget.

        A reservation is charged before noise generation and is never
        refunded. A committed idempotency replay returns the exact stored
        noisy response; a reserved/failed attempt cannot be re-executed.
        This conservative crash policy prevents a retry from producing a
        second independent release without another budget charge.
        """
        budget_id = str(budget_id).strip()
        idempotency_key = str(idempotency_key).strip()
        epsilon_limit = float(epsilon_limit)
        epsilon_cost = float(epsilon_cost)
        if not budget_id or not idempotency_key or not request_hash or not dataset_sha256:
            raise ValueError("budget_id, idempotency_key, request_hash and dataset_sha256 are required")
        if not (0.0 < epsilon_limit < float("inf")) or not (0.0 < epsilon_cost < float("inf")):
            raise ValueError("privacy epsilon limits and costs must be finite and positive")
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        conn = self.connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            budget = conn.execute(
                "SELECT epsilon_limit, epsilon_spent FROM privacy_budgets WHERE budget_id = ?",
                (budget_id,),
            ).fetchone()
            if budget is None:
                conn.execute(
                    "INSERT INTO privacy_budgets (budget_id, epsilon_limit, epsilon_spent, created_at, updated_at) VALUES (?, ?, 0, ?, ?)",
                    (budget_id, epsilon_limit, now, now),
                )
                spent = 0.0
            else:
                stored_limit = float(budget["epsilon_limit"])
                if abs(stored_limit - epsilon_limit) > 1e-12:
                    raise ValueError("epsilon_limit is immutable for an existing privacy budget_id")
                spent = float(budget["epsilon_spent"])
            existing = conn.execute(
                "SELECT release_id, request_hash, dataset_sha256, epsilon_cost, state, response_json FROM privacy_releases WHERE budget_id = ? AND idempotency_key = ?",
                (budget_id, idempotency_key),
            ).fetchone()
            if existing is not None:
                if (existing["request_hash"] != request_hash or
                        existing["dataset_sha256"] != dataset_sha256 or
                        abs(float(existing["epsilon_cost"]) - epsilon_cost) > 1e-12):
                    raise ValueError("idempotency_key was already used for a different privacy release")
                if existing["state"] == "COMMITTED" and existing["response_json"]:
                    response = json.loads(existing["response_json"])
                    conn.commit()
                    return {"replayed": True, "response": response}
                raise ValueError(
                    "this idempotent release is already reserved or failed; its privacy cost remains charged and it cannot be regenerated"
                )
            if spent + epsilon_cost > epsilon_limit + 1e-12:
                raise ValueError(
                    f"privacy budget exhausted: {spent:.8g} spent + {epsilon_cost:.8g} requested exceeds {epsilon_limit:.8g}"
                )
            release_id = uuid.uuid4().hex
            spent_after = spent + epsilon_cost
            conn.execute(
                "UPDATE privacy_budgets SET epsilon_spent = ?, updated_at = ? WHERE budget_id = ?",
                (spent_after, now, budget_id),
            )
            conn.execute(
                "INSERT INTO privacy_releases (release_id, budget_id, idempotency_key, request_hash, dataset_sha256, epsilon_cost, state, created_at) VALUES (?, ?, ?, ?, ?, ?, 'RESERVED', ?)",
                (release_id, budget_id, idempotency_key, request_hash, dataset_sha256, epsilon_cost, now),
            )
            conn.commit()
            return {
                "replayed": False,
                "release_id": release_id,
                "budget": {
                    "budget_id": budget_id,
                    "epsilon_limit": epsilon_limit,
                    "epsilon_spent": spent_after,
                    "epsilon_remaining": max(0.0, epsilon_limit - spent_after),
                },
            }
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def commit_privacy_release(self, release_id: str, response: dict) -> None:
        """Persist the exact released noisy response for idempotent replay."""
        conn = self.connect()
        try:
            cur = conn.execute(
                "UPDATE privacy_releases SET state = 'COMMITTED', response_json = ?, completed_at = ?, error = NULL WHERE release_id = ? AND state = 'RESERVED'",
                (json.dumps(json_safe(response), sort_keys=True), time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), str(release_id)),
            )
            if cur.rowcount != 1:
                raise ValueError("privacy release is missing or is no longer reservable")
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def fail_privacy_release(self, release_id: str, error: str) -> None:
        """Mark a failed reservation without refunding its privacy cost."""
        self._execute_write(
            "UPDATE privacy_releases SET state = 'FAILED', error = ?, completed_at = ? WHERE release_id = ? AND state = 'RESERVED'",
            (str(error)[:500], time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), str(release_id)),
        )

    def privacy_budget_status(self, budget_id: str) -> dict | None:
        """Return a durable budget summary and release audit metadata."""
        rows = self._execute(
            "SELECT budget_id, epsilon_limit, epsilon_spent, created_at, updated_at FROM privacy_budgets WHERE budget_id = ?",
            (str(budget_id),),
        )
        if not rows:
            return None
        row = rows[0]
        releases = self._execute(
            "SELECT release_id, idempotency_key, request_hash, dataset_sha256, epsilon_cost, state, created_at, completed_at, error FROM privacy_releases WHERE budget_id = ? ORDER BY created_at, release_id",
            (str(budget_id),),
        )
        limit = float(row["epsilon_limit"])
        spent = float(row["epsilon_spent"])
        return {
            "budget_id": row["budget_id"],
            "epsilon_limit": limit,
            "epsilon_spent": spent,
            "epsilon_remaining": max(0.0, limit - spent),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "releases": [dict(item) for item in releases],
        }


    # -- resumable nested-validation runs -----------------------------------

    def create_nested_validation_run(
        self, *, run_id: str, request_hash: str, dataset_id: str,
        dataset_sha256: str, request: dict, total_folds: int,
    ) -> None:
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        self._execute_write(
            "INSERT INTO nested_validation_runs (run_id, request_hash, dataset_id, dataset_sha256, request_json, state, total_folds, completed_folds, fold_results_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'QUEUED', ?, 0, '[]', ?, ?)",
            (str(run_id), str(request_hash), str(dataset_id), str(dataset_sha256), json.dumps(json_safe(request), sort_keys=True), int(total_folds), now, now),
        )

    def attach_nested_validation_job(self, run_id: str, job_id: str) -> None:
        self._execute_write(
            "UPDATE nested_validation_runs SET job_id = ?, updated_at = ? WHERE run_id = ?",
            (str(job_id), time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), str(run_id)),
        )

    def load_nested_validation_run(self, run_id: str) -> dict | None:
        rows = self._execute(
            "SELECT * FROM nested_validation_runs WHERE run_id = ?",
            (str(run_id),),
        )
        if not rows:
            return None
        row = rows[0]
        try:
            request = json.loads(row["request_json"])
            folds = json.loads(row["fold_results_json"] or "[]")
            result = json.loads(row["result_json"]) if row["result_json"] else None
        except (TypeError, ValueError):
            raise ValueError("persisted nested-validation checkpoint JSON is corrupt")
        return {
            "run_id": row["run_id"],
            "request_hash": row["request_hash"],
            "dataset_id": row["dataset_id"],
            "dataset_sha256": row["dataset_sha256"],
            "request": request,
            "state": row["state"],
            "total_folds": int(row["total_folds"]),
            "completed_folds": int(row["completed_folds"]),
            "folds": folds,
            "result": result,
            "job_id": row["job_id"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "completed_at": row["completed_at"],
            "error": row["error"],
        }

    def save_nested_validation_fold(
        self, run_id: str, fold_record: dict, completed_folds: int, total_folds: int,
    ) -> None:
        fold_number = int(fold_record.get("fold", 0))
        if fold_number != int(completed_folds) or not 1 <= fold_number <= int(total_folds):
            raise ValueError("nested-validation checkpoint fold index is invalid")
        conn = self.connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT completed_folds, fold_results_json, total_folds FROM nested_validation_runs WHERE run_id = ?",
                (str(run_id),),
            ).fetchone()
            if row is None:
                raise ValueError("unknown nested-validation run_id")
            if int(row["total_folds"]) != int(total_folds):
                raise ValueError("nested-validation total-fold contract changed")
            records = json.loads(row["fold_results_json"] or "[]")
            encoded = json.dumps(json_safe(fold_record), sort_keys=True)
            if fold_number <= len(records):
                if json.dumps(records[fold_number - 1], sort_keys=True) != encoded:
                    raise ValueError("nested-validation checkpoint conflicts with an existing fold")
                conn.commit()
                return
            if fold_number != len(records) + 1 or int(row["completed_folds"]) != len(records):
                raise ValueError("nested-validation folds must be committed sequentially")
            records.append(json_safe(fold_record))
            now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            conn.execute(
                "UPDATE nested_validation_runs SET fold_results_json = ?, completed_folds = ?, state = 'RUNNING', updated_at = ? WHERE run_id = ?",
                (json.dumps(records, sort_keys=True), fold_number, now, str(run_id)),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def update_nested_validation_state(
        self, run_id: str, state: str, *, job_id: str | None = None, error: str | None = None,
    ) -> None:
        allowed = {"QUEUED", "RUNNING", "CANCELLATION_REQUESTED", "CANCELLED", "FAILED", "INTERRUPTED", "COMPLETED"}
        if state not in allowed:
            raise ValueError(f"unsupported nested-validation state: {state}")
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        completed_at = now if state in {"CANCELLED", "FAILED", "COMPLETED", "INTERRUPTED"} else None
        self._execute_write(
            "UPDATE nested_validation_runs SET state = ?, job_id = COALESCE(?, job_id), error = ?, updated_at = ?, completed_at = COALESCE(?, completed_at) WHERE run_id = ?",
            (state, job_id, str(error)[:1000] if error else None, now, completed_at, str(run_id)),
        )

    def complete_nested_validation_run(self, run_id: str, result: dict) -> None:
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        count = self._execute_write(
            "UPDATE nested_validation_runs SET state = 'COMPLETED', result_json = ?, error = NULL, updated_at = ?, completed_at = ? WHERE run_id = ? AND completed_folds = total_folds",
            (json.dumps(json_safe(result), sort_keys=True), now, now, str(run_id)),
        )
        if count != 1:
            raise ValueError("nested-validation result cannot complete before every outer fold is checkpointed")

    def claim_nested_validation_resume(
        self, run_id: str, *, request_hash: str, dataset_sha256: str,
    ) -> dict:
        conn = self.connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT state, request_hash, dataset_sha256 FROM nested_validation_runs WHERE run_id = ?",
                (str(run_id),),
            ).fetchone()
            if row is None:
                raise ValueError("unknown nested-validation run_id")
            if row["request_hash"] != request_hash or row["dataset_sha256"] != dataset_sha256:
                raise ValueError("dataset content or validation configuration changed; this run cannot be resumed")
            if row["state"] not in {"CANCELLED", "FAILED", "INTERRUPTED"}:
                raise ValueError(f"nested-validation run is {row['state']} and is not resumable")
            now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            conn.execute(
                "UPDATE nested_validation_runs SET state = 'QUEUED', job_id = NULL, error = NULL, updated_at = ?, completed_at = NULL WHERE run_id = ?",
                (now, str(run_id)),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
        result = self.load_nested_validation_run(run_id)
        if result is None:
            raise ValueError("nested-validation run disappeared during resume")
        return result

    def list_nested_validation_runs(self, limit: int = 50) -> list[dict]:
        """List recent resumable/terminal runs without returning their payloads."""
        limit = max(1, min(100, int(limit)))
        rows = self._execute(
            "SELECT run_id, dataset_id, state, total_folds, "
            "completed_folds, created_at, updated_at, completed_at, error "
            "FROM nested_validation_runs ORDER BY created_at DESC, run_id DESC LIMIT ?",
            (limit,),
        )
        return [dict(row) for row in rows]

    def recover_interrupted_nested_validation_runs(self) -> int:
        """Mark jobs lost at process exit as resumable, retaining fold checkpoints."""
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        return self._execute_write(
            "UPDATE nested_validation_runs SET state = 'INTERRUPTED', error = 'Backend stopped before the managed run reached a terminal state.', updated_at = ?, completed_at = ? WHERE state IN ('QUEUED', 'RUNNING', 'CANCELLATION_REQUESTED')",
            (now, now),
        )

    # -- jobs --------------------------------------------------------------

    def record_job(self, view: dict) -> None:
        """Upsert one job row (called on every state transition)."""
        self._execute_write(
            """
            INSERT OR REPLACE INTO jobs (
                job_id, operation, workspace, state, created_at,
                started_at, completed_at, progress, error, request_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["job_id"],
                view["operation"],
                view["workspace"],
                view["state"],
                view["created_at"],
                view.get("started_at"),
                view.get("completed_at"),
                int(view.get("progress") or 0),
                view.get("error"),
                json.dumps(json_safe(view.get("configuration") or {})),
            ),
        )

    def prune_jobs(self, keep_last: int = 500) -> int:
        """Retention rule (§16.4): keep the newest ``keep_last`` rows."""
        return self._execute_write(
            """
            DELETE FROM jobs WHERE job_id NOT IN (
                SELECT job_id FROM jobs
                ORDER BY created_at DESC, job_id DESC
                LIMIT ?
            )
            """,
            (int(keep_last),),
        )

    def list_job_history(
        self, workspace: str | None = None, limit: int = 100
    ) -> list[dict]:
        sql = "SELECT * FROM jobs"
        params: list[Any] = []
        if workspace:
            sql += " WHERE workspace = ?"
            params.append(workspace)
        sql += " ORDER BY created_at DESC, job_id DESC LIMIT ?"
        params.append(int(limit))
        rows = self._execute(sql, params)
        return [dict(r) for r in rows]

    # -- experiment runs (part16 §15.2) ------------------------------------

    def record_run(self, view: dict) -> None:
        """Upsert one experiment-run row (payload = the full record)."""
        model_artifact = view.get("model_artifact") or {}
        self._execute_write(
            """
            INSERT OR REPLACE INTO experiment_runs (
                run_id, family, status, job_id, mode, dataset_id,
                model_id, model_name, created_at, completed_at,
                payload_json, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["run_id"],
                view["family"],
                view["status"],
                view.get("job_id"),
                view.get("mode"),
                view.get("dataset", {}).get("dataset_id"),
                model_artifact.get("model_id"),
                view.get("algorithm", {}).get("name"),
                view["created_at"],
                view.get("completed_at"),
                json.dumps(json_safe(view)),
                view.get("deleted_at"),
            ),
        )

    def set_run_deleted(self, run_id: str, deleted_at: str | None) -> None:
        """Phase-9 lifecycle: mark/restore one run row (payload intact)."""
        self._execute_write(
            "UPDATE experiment_runs SET deleted_at = ? WHERE run_id = ?",
            (deleted_at, run_id),
        )

    def purge_run(self, run_id: str) -> None:
        """Phase-9 lifecycle: permanently remove one run row."""
        self._execute_write(
            "DELETE FROM experiment_runs WHERE run_id = ?", (run_id,)
        )

    # -- audit events (part25 Phase 8/9) ----------------------------------

    def record_audit(self, view: dict) -> None:
        """Append one audit row (the append-only trail; no update lane)."""
        self._execute_write(
            """
            INSERT OR REPLACE INTO audit_events (
                event_id, event_type, subject_type, subject_id,
                actor, detail_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                view["event_id"],
                view["event_type"],
                view["subject_type"],
                view["subject_id"],
                view.get("actor", "session"),
                json.dumps(json_safe(view.get("detail") or {})),
                view["created_at"],
            ),
        )

    def list_audit_events(
        self,
        subject_type: str | None = None,
        subject_id: str | None = None,
        event_type: str | None = None,
        limit: int = 100,
    ) -> list[dict]:
        """The durable audit tail (newest first), for recovery merges."""
        clauses: list[str] = []
        params: list[object] = []
        if subject_type is not None:
            clauses.append("subject_type = ?")
            params.append(subject_type)
        if subject_id is not None:
            clauses.append("subject_id = ?")
            params.append(subject_id)
        if event_type is not None:
            clauses.append("event_type = ?")
            params.append(event_type)
        sql = "SELECT * FROM audit_events"
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY created_at DESC, event_id DESC LIMIT ?"
        params.append(max(0, int(limit)))
        rows = self._execute(sql, tuple(params))
        events: list[dict] = []
        for row in rows:
            events.append(
                {
                    "event_id": row["event_id"],
                    "event_type": row["event_type"],
                    "subject_type": row["subject_type"],
                    "subject_id": row["subject_id"],
                    "actor": row["actor"],
                    "detail": json.loads(row["detail_json"] or "{}"),
                    "created_at": row["created_at"],
                }
            )
        return events

    def list_runs(
        self,
        family: str | None = None,
        dataset_id: str | None = None,
        model_name: str | None = None,
        status: str | None = None,
        limit: int = 100,
    ) -> list[dict]:
        """The durable lineage query (the summary columns, newest first)."""
        sql = (
            "SELECT run_id, family, status, job_id, mode, dataset_id,"
            " model_id, model_name, created_at, completed_at"
            " FROM experiment_runs"
        )
        clauses: list[str] = []
        params: list[Any] = []
        if family is not None:
            clauses.append("family = ?")
            params.append(family)
        if dataset_id is not None:
            clauses.append("dataset_id = ?")
            params.append(dataset_id)
        if model_name is not None:
            clauses.append("model_name = ?")
            params.append(model_name)
        if status is not None:
            clauses.append("status = ?")
            params.append(status)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY created_at DESC, run_id DESC LIMIT ?"
        params.append(int(limit))
        return [dict(r) for r in self._execute(sql, params)]

    def load_run(self, run_id: str) -> dict | None:
        """The full §15.2 payload for one run."""
        rows = self._execute(
            "SELECT payload_json FROM experiment_runs WHERE run_id = ?",
            (run_id,),
        )
        if not rows:
            return None
        return json.loads(rows[0]["payload_json"])

    # -- preferences -----------------------------------------------------

    def set_preference(self, key: str, value: Any) -> None:
        self._execute_write(
            """
            INSERT OR REPLACE INTO user_preferences (key, value_json, updated_at)
            VALUES (?, ?, ?)
            """,
            (key, json.dumps(json_safe(value)), _now_iso()),
        )

    def get_preference(self, key: str, default: Any = None) -> Any:
        rows = self._execute(
            "SELECT value_json FROM user_preferences WHERE key = ?", (key,)
        )
        if not rows:
            return default
        return json.loads(rows[0]["value_json"])

    def list_preferences(self) -> list[dict]:
        rows = self._execute(
            "SELECT key, value_json, updated_at FROM user_preferences"
            " ORDER BY key"
        )
        return [
            {
                "key": r["key"],
                "value": json.loads(r["value_json"]),
                "updated_at": r["updated_at"],
            }
            for r in rows
        ]

    def delete_preference(self, key: str) -> bool:
        return self._execute_write(
            "DELETE FROM user_preferences WHERE key = ?", (key,)
        ) > 0

    # -- reporting / backup ----------------------------------------------

    def status(self) -> dict:
        counts: dict[str, int] = {}
        for table in (
            "datasets",
            "trained_models",
            "generative_priors",
            "jobs",
            "artifacts",
            "user_preferences",
        ):
            rows = self._execute(f"SELECT COUNT(*) AS n FROM {table}")
            counts[table] = int(rows[0]["n"])
        rows = self._execute("PRAGMA journal_mode")
        journal_mode = "unknown"
        if rows:
            mode_row = dict(rows[0])
            if "journal_mode" in mode_row:
                journal_mode = str(mode_row["journal_mode"]).lower()
        return {
            "persistent": True,
            "data_dir": str(self.data_dir),
            "database": "studio.db",
            "schema_version": self.schema_version(),
            "journal_mode": journal_mode,
            "integrity": self.integrity_check(),
            "tables": counts,
        }

    def backup_bytes(self) -> bytes:
        """A consistent snapshot of the database core (§16.4).

        Uses sqlite3's online backup API into a private temporary
        file — no locks held on the live WAL database beyond the copy,
        safe to call while jobs are writing.  (The file route, not
        :memory: serialize: a WAL source's backup image carries the
        WAL header flag, and an in-memory deserialize of such an
        image then fails to open its nonexistent sidecar — "unable
        to open database file".  The temp-file image is a plain
        journal-mode snapshot.)
        """
        import tempfile

        with tempfile.TemporaryDirectory(prefix="pharmaml-bkp-") as tmp:
            target = Path(tmp) / "backup.db"
            source = self.connect()
            try:
                dest = sqlite3.connect(str(target))
                try:
                    source.backup(dest)
                finally:
                    dest.close()
            finally:
                source.close()
            return target.read_bytes()

    # -- the backup bundle (DB + referenced vault payloads) ----------

    _BUNDLE_DB_NAME = "studio.db"
    _BUNDLE_FILES_PREFIX = "files/"
    # part34 Phase 6 (r765): archive safety bounds enforced BEFORE any
    # entry is read or written (the artifact-bundle import lane carries
    # the same class of guard).  A restore bundle is a local backup; a
    # crafted or corrupted archive must not be able to inflate without
    # limit or smuggle path shapes.
    _MAX_BUNDLE_ENTRIES = 1024
    _MAX_BUNDLE_ENTRY_BYTES = 512 * 1024 * 1024
    _MAX_BUNDLE_TOTAL_BYTES = 2 * 1024 * 1024 * 1024

    def _read_bundle_entry(
        self, zf: zipfile.ZipFile, name: str
    ) -> bytes:
        """Read one entry with a hard cap (defeats lying size headers)."""
        cap = min(
            int(self._MAX_BUNDLE_ENTRY_BYTES),
            int(self._MAX_BUNDLE_TOTAL_BYTES),
        )
        info = zf.getinfo(name)
        with zf.open(info) as stream:
            data = stream.read(cap + 1)
        if len(data) > cap:
            raise ValueError(
                f"bundle entry {name!r} exceeds the size limit of "
                f"{cap} bytes"
            )
        if len(data) != info.file_size:
            raise ValueError(
                f"bundle entry {name!r} size mismatch (declared "
                f"{info.file_size}, read {len(data)})"
            )
        return data

    def _referenced_storage_rels(self) -> list[str]:
        rels: list[str] = []
        for table, key in (
            ("datasets", "dataset_id"),
            ("trained_models", "model_id"),
            ("generative_priors", "prior_id"),
            ("artifacts", "artifact_id"),
        ):
            rows = self._execute(
                f"SELECT storage_rel FROM {table}"
                " WHERE storage_rel IS NOT NULL"
            )
            rels.extend(r["storage_rel"] for r in rows)
        return sorted(set(rels))

    def backup_bundle(self) -> bytes:
        """The full backup artifact: SQLite image + vault payloads.

        A zip container holding ``studio.db`` (the online-backup
        snapshot) plus every vault file referenced by a registry
        row, stored under its vault-relative path — so a restore
        brings back the *complete* registry (the DB-only snapshot
        would honestly degrade to rows whose payloads survived).
        """
        import io as _io
        import zipfile

        db_image = self.backup_bytes()
        buffer = _io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr(self._BUNDLE_DB_NAME, db_image)
            for rel in self._referenced_storage_rels():
                try:
                    payload = self.vault.read(rel)
                except ValueError:  # pragma: no cover - dropped rows
                    continue  # are pruned before this loop in practice
                zf.writestr(rel, payload)
        return buffer.getvalue()

    def _validate_bundle_db(self, zf: zipfile.ZipFile) -> bytes:
        """Read + integrity-validate the bundle's database image."""
        db_image = self._read_bundle_entry(zf, self._BUNDLE_DB_NAME)
        import tempfile

        with tempfile.TemporaryDirectory(prefix="pharmaml-rst-") as tmp:
            probe_path = Path(tmp) / "probe.db"
            probe_path.write_bytes(db_image)
            probe = sqlite3.connect(str(probe_path))
            try:
                try:
                    check = probe.execute(
                        "PRAGMA integrity_check"
                    ).fetchone()
                except sqlite3.DatabaseError:
                    # garbage bytes raise at execute time, not connect
                    # time — normalise to the documented ValueError so
                    # both direct callers and the REST surface (422)
                    # see one honest error type
                    raise ValueError(
                        "backup failed the integrity check"
                    )
                if not check or str(check[0]) != "ok":
                    raise ValueError(
                        "backup failed the integrity check"
                    )
                versions = [
                    r[0]
                    for r in probe.execute(
                        "SELECT version FROM schema_migrations"
                    ).fetchall()
                ]
                if not versions:
                    raise ValueError(
                        "backup has no schema_migrations ledger"
                    )
                if max(versions) > SCHEMA_VERSION:
                    raise ValueError(
                        f"backup schema v{max(versions)} is newer than"
                        f" this build's v{SCHEMA_VERSION}"
                    )
            finally:
                probe.close()
        return db_image

    def restore_bytes(self, data: bytes) -> dict:
        """Restore the database core from a validated image (internal).

        The image is validated (integrity + schema version <= the
        build's) on a temp-file probe, then swapped in with an atomic
        replace; stale WAL sidecars of the old database are removed
        with it (their frames must never touch the new file).  The
        live connection pool is per-operation so the swap needs no
        coordination.
        """
        db_image = data
        import tempfile

        with tempfile.TemporaryDirectory(prefix="pharmaml-rst-") as tmp:
            probe_path = Path(tmp) / "probe.db"
            probe_path.write_bytes(db_image)
            probe = sqlite3.connect(str(probe_path))
            try:
                try:
                    check = probe.execute(
                        "PRAGMA integrity_check"
                    ).fetchone()
                except sqlite3.DatabaseError:
                    raise ValueError(
                        "backup failed the integrity check"
                    )
                if not check or str(check[0]) != "ok":
                    raise ValueError("backup failed the integrity check")
                versions = [
                    r[0]
                    for r in probe.execute(
                        "SELECT version FROM schema_migrations"
                    ).fetchall()
                ]
                if not versions:
                    raise ValueError(
                        "backup has no schema_migrations ledger"
                    )
                if max(versions) > SCHEMA_VERSION:
                    raise ValueError(
                        f"backup schema v{max(versions)} is newer than"
                        f" this build's v{SCHEMA_VERSION}"
                    )
            finally:
                probe.close()
        swap_path = self.database_path.with_suffix(".db.restore.tmp")
        swap_path.write_bytes(db_image)
        os.replace(swap_path, self.database_path)
        # the old database's WAL sidecars die with it: their frames
        # must never be replayed onto the restored file
        for sidecar in ("-wal", "-shm"):
            sidecar_path = self.data_dir / (self.database_path.name + sidecar)
            sidecar_path.unlink(missing_ok=True)
        # re-run migrations (no-op at equal version, upgrades if older)
        self.apply_migrations()
        orphans = self._drop_orphaned_rows()
        return {
            "restored": True,
            "schema_version": self.schema_version(),
            "orphaned_rows_dropped": orphans,
        }

    def restore_bundle(self, data: bytes) -> dict:
        """Restore from a full backup bundle (DB + vault payloads).

        Validates the container's database image first, then (1)
        writes every bundled vault payload back under its
        vault-relative path (traversal-checked), (2) swaps the
        database in atomically, (3) re-runs migrations and the
        orphan sweep, and reports what was restored — the *complete*
        registry comes back, payloads included.
        """
        import io as _io
        import zipfile

        try:
            zf = zipfile.ZipFile(_io.BytesIO(data))
        except zipfile.BadZipFile as exc:
            raise ValueError(f"not a backup bundle: {exc}") from exc
        with zf:
            infos = zf.infolist()
            if len(infos) > self._MAX_BUNDLE_ENTRIES:
                raise ValueError(
                    f"backup bundle has {len(infos)} entries; the limit "
                    f"is {self._MAX_BUNDLE_ENTRIES}"
                )
            names = [info.filename for info in infos]
            if len(set(names)) != len(names):
                raise ValueError("backup bundle has duplicate entries")
            if self._BUNDLE_DB_NAME not in names:
                raise ValueError("backup bundle has no studio.db entry")
            declared_total = 0
            for info in infos:
                if info.file_size > self._MAX_BUNDLE_ENTRY_BYTES:
                    raise ValueError(
                        f"bundle entry {info.filename!r} declares "
                        f"{info.file_size} bytes; the per-entry limit is "
                        f"{self._MAX_BUNDLE_ENTRY_BYTES}"
                    )
                declared_total += info.file_size
            if declared_total > self._MAX_BUNDLE_TOTAL_BYTES:
                raise ValueError(
                    f"backup bundle declares {declared_total} "
                    f"uncompressed bytes; the total limit is "
                    f"{self._MAX_BUNDLE_TOTAL_BYTES}"
                )
            # safety: only the db entry and files/ payloads are legal
            for name in names:
                if name == self._BUNDLE_DB_NAME:
                    continue
                if not name.startswith(self._BUNDLE_FILES_PREFIX):
                    raise ValueError(f"unexpected bundle entry: {name!r}")
                if (
                    name.startswith("/")
                    or "\\" in name
                    or ":" in name
                    or ".." in name.split("/")
                ):
                    raise ValueError(f"unsafe bundle entry: {name!r}")
            db_image = self._validate_bundle_db(zf)
            payload_names = [
                n for n in names if n != self._BUNDLE_DB_NAME
            ]
            # 1) read every payload under the hard cap BEFORE writing
            #    anything: a bad later entry never leaves a half-restore
            files_root = self.vault._files_root.resolve()
            payloads: dict[str, bytes] = {}
            for name in payload_names:
                target = (self.vault.root / name).resolve()
                if files_root not in target.parents:
                    raise ValueError(f"unsafe bundle entry: {name!r}")
                payloads[name] = self._read_bundle_entry(zf, name)
            # 2) write the validated payloads (the orphan sweep runs
            #    after the swap and must find every referenced file)
            for name, payload in payloads.items():
                target = (self.vault.root / name).resolve()
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
        # 2) the atomic database swap (+ sidecar cleanup + migrations)
        result = self.restore_bytes(db_image)
        result["payloads_restored"] = len(payload_names)
        return result

    # -- workflow runs + saved workflow specs (part35 follow-ups) -------

    def save_workflow_run(self, payload: dict, keep_last: int = 200) -> None:
        """Persist one workflow run's public record (bounded ledger)."""
        run_id = str(payload.get("run_id", ""))
        if not run_id:
            raise ValueError("workflow run payload has no run_id")
        counts = payload.get("node_counts") or {}
        state = str(payload.get("state", ""))
        del counts, state  # columns come from the payload below
        self._execute_write(
            """
            INSERT OR REPLACE INTO workflow_runs (
                run_id, workflow_name, state, seed, started_at,
                completed_at, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                str(payload.get("workflow_name", "")),
                str(payload.get("state", "")),
                int(payload.get("seed", 0)),
                str(payload.get("started_at", "")),
                payload.get("completed_at"),
                json.dumps(payload, default=str),
            ),
        )
        keep = max(1, int(keep_last))
        evicted = self._execute(
            "SELECT payload_json FROM workflow_runs "
            "ORDER BY started_at DESC, run_id DESC LIMIT -1 OFFSET ?",
            (keep,),
        )
        for row in evicted:
            self._delete_workflow_raw_files(row["payload_json"])
        self._execute_write(
            "DELETE FROM workflow_runs WHERE run_id NOT IN ("
            "SELECT run_id FROM workflow_runs "
            "ORDER BY started_at DESC, run_id DESC LIMIT ?)",
            (keep,),
        )

    def _delete_workflow_raw_files(self, payload_json: str) -> None:
        """Delete the vault files of raw outputs for one evicted run."""
        try:
            payload = json.loads(payload_json)
        except (TypeError, ValueError):
            return
        nodes = payload.get("nodes") if isinstance(payload, dict) else None
        if not isinstance(nodes, list):
            return
        for node in nodes:
            artifacts = (
                node.get("artifacts") if isinstance(node, dict) else None
            )
            if not isinstance(artifacts, list):
                continue
            for artifact in artifacts:
                raw = (
                    artifact.get("raw")
                    if isinstance(artifact, dict) else None
                )
                rel = (
                    raw.get("storage_rel")
                    if isinstance(raw, dict) else None
                )
                if isinstance(rel, str) and rel:
                    with suppress(OSError):
                        self.vault.delete(rel)

    def load_workflow_run(self, run_id: str) -> dict | None:
        rows = self._execute(
            "SELECT payload_json FROM workflow_runs WHERE run_id = ?",
            (str(run_id),),
        )
        if not rows:
            return None
        try:
            return json.loads(rows[0]["payload_json"])
        except (TypeError, ValueError):
            return None

    def list_workflow_runs(self, limit: int = 100) -> list[dict]:
        rows = self._execute(
            "SELECT payload_json FROM workflow_runs "
            "ORDER BY started_at DESC, run_id DESC LIMIT ?",
            (max(1, int(limit)),),
        )
        out: list[dict] = []
        for row in rows:
            try:
                out.append(json.loads(row["payload_json"]))
            except (TypeError, ValueError):
                continue
        return out

    def save_workflow_spec(
        self, spec_id: str, name: str, description: str,
        payload: dict, created_at: str,
    ) -> None:
        self._execute_write(
            """
            INSERT OR REPLACE INTO workflow_specs (
                spec_id, name, description, payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?)
            """,
            (
                str(spec_id),
                str(name),
                str(description),
                json.dumps(payload, default=str),
                str(created_at),
            ),
        )

    def load_workflow_spec(self, spec_id: str) -> dict | None:
        rows = self._execute(
            "SELECT spec_id, name, description, payload_json, created_at "
            "FROM workflow_specs WHERE spec_id = ?",
            (str(spec_id),),
        )
        if not rows:
            return None
        row = rows[0]
        try:
            payload = json.loads(row["payload_json"])
        except (TypeError, ValueError):
            return None
        return {
            "spec_id": row["spec_id"],
            "name": row["name"],
            "description": row["description"] or "",
            "created_at": row["created_at"],
            "spec": payload,
        }

    def list_workflow_specs(self) -> list[dict]:
        rows = self._execute(
            "SELECT spec_id, name, description, payload_json, created_at "
            "FROM workflow_specs ORDER BY created_at DESC, spec_id DESC"
        )
        out: list[dict] = []
        for row in rows:
            spec = None
            try:
                raw = json.loads(row["payload_json"])
                if isinstance(raw, dict):
                    spec = {
                        "node_count": len(raw.get("nodes", []) or []),
                        "name": raw.get("name", ""),
                    }
            except (TypeError, ValueError):
                spec = None
            out.append({
                "spec_id": row["spec_id"],
                "name": row["name"],
                "description": row["description"] or "",
                "created_at": row["created_at"],
                "node_count": (spec or {}).get("node_count"),
            })
        return out

    def delete_workflow_spec(self, spec_id: str) -> bool:
        count = self._execute_write(
            "DELETE FROM workflow_specs WHERE spec_id = ?",
            (str(spec_id),),
        )
        return bool(count)

    def _drop_orphaned_rows(self) -> dict[str, int]:
        """Remove rows whose vault payloads are gone (honest repair)."""
        dropped: dict[str, int] = {}
        for table, key in (
            ("datasets", "dataset_id"),
            ("trained_models", "model_id"),
            ("generative_priors", "prior_id"),
            ("artifacts", "artifact_id"),
        ):
            rows = self._execute(
                f"SELECT {key}, storage_rel FROM {table}"
                " WHERE storage_rel IS NOT NULL"
            )
            missing = [
                r[key]
                for r in rows
                if not self.vault.exists(r["storage_rel"])
            ]
            for row_id in missing:
                self._execute_write(
                    f"DELETE FROM {table} WHERE {key} = ?", (row_id,)
                )
            if missing:
                dropped[table] = len(missing)
        return dropped


def recover_registry(
    persistence: Persistence,
    dataset_store: Any,
    model_store: Any,
    prior_store: Any,
    artifact_store: Any,
    run_store: Any | None = None,
) -> dict:
    """Rebuild the live stores from the persisted registry.

    Called by :func:`~pharmaml.api.create_app` when persistence is
    enabled — the part11 "preserve user data across restarts"
    contract.  Dataset frames are re-parsed from the vault's source
    bytes through the REAL loader; models/priors are unpickled;
    artifact bytes are read back.  Rows whose payloads fail to load
    (version drift, corruption) are dropped from both the DB and the
    live registry and *reported* — never silently skipped.  The
    part16 §15.2 lane adds the experiment-run recovery: the full
    §15.2 records rehydrate from ``payload_json`` (JSON only — no
    pickles, no estimators to rebuild).
    """
    import pickle
    import tempfile
    from pathlib import Path as _Path

    from pharmaml.data import load_dataset

    from .runs import ExperimentRunRecord
    from .stores import (
        ArtifactRecord,
        DatasetRecord,
        PriorRecord,
        TrainedModelRecord,
    )

    report: dict[str, Any] = {
        "datasets": 0,
        "models": 0,
        "priors": 0,
        "artifacts": 0,
        "runs": 0,
        "dropped": [],
    }

    # -- datasets: re-parse the source bytes with the REAL loader ---
    rows = persistence._execute(
        "SELECT * FROM datasets ORDER BY created_at, dataset_id"
    )
    for row in rows:
        try:
            raw = persistence.load_dataset_source(row["dataset_id"])
            if raw is None:
                raise ValueError("vault payload missing")
            suffix = _Path(row["source_filename"]).suffix or ".csv"
            with tempfile.TemporaryDirectory(prefix="pharmaml-rec-") as tmp:
                path = _Path(tmp) / f"recover{suffix}"
                path.write_bytes(raw)
                dataset = load_dataset(
                    path, target=row["target"], task=row["task"]
                )
            record = DatasetRecord(
                row["dataset_id"],
                dataset,
                row["name"],
                row["size_bytes"],
                row["source_filename"],
                sha256=row["sha256"],
            )
            record.created_at = row["created_at"]
            record.deleted_at = row["deleted_at"]
            dataset_store._items[row["dataset_id"]] = record
            report["datasets"] += 1
        except Exception as exc:  # noqa: BLE001 - honest degradation
            persistence.delete_dataset(row["dataset_id"])
            report["dropped"].append(
                {"table": "datasets", "id": row["dataset_id"],
                 "reason": f"{type(exc).__name__}: {exc}"}
            )

    # -- trained models: unpickle + rebuild the record -----------------
    rows = persistence._execute(
        "SELECT * FROM trained_models ORDER BY created_at, model_id"
    )
    for row in rows:
        try:
            payload = persistence.load_model_payload(row["model_id"])
            if payload is None:
                raise ValueError("vault payload missing")
            model = pickle.loads(payload)
            model_record = TrainedModelRecord(
                model_id=row["model_id"],
                model=model,
                name=row["name"],
                task=row["task"],
                dataset_id=row["dataset_id"],
                target=row["target"],
                features=json.loads(row["features_json"] or "[]"),
                n_train_rows=row["n_train_rows"] or 0,
                best_params=json.loads(row["best_params_json"] or "{}"),
                cv_scores=json.loads(row["cv_scores_json"] or "null"),
                cv_mean=row["cv_mean"],
                cv_std=row["cv_std"],
                fit_seconds=row["fit_seconds"] or 0.0,
            )
            model_record.created_at = row["created_at"]
            model_store._items[row["model_id"]] = model_record
            report["models"] += 1
        except Exception as exc:  # noqa: BLE001 - honest degradation
            persistence.delete_model(row["model_id"])
            report["dropped"].append(
                {"table": "trained_models", "id": row["model_id"],
                 "reason": f"{type(exc).__name__}: {exc}"}
            )

    # -- generative priors ------------------------------------------------
    rows = persistence._execute(
        "SELECT * FROM generative_priors ORDER BY created_at, prior_id"
    )
    for row in rows:
        try:
            payload = persistence.load_prior_payload(row["prior_id"])
            if payload is None:
                raise ValueError("vault payload missing")
            model = pickle.loads(payload)
            prior_record = PriorRecord(
                prior_id=row["prior_id"],
                model=model,
                name=row["name"],
                params=json.loads(row["params_json"] or "{}"),
                n_train_smiles=row["n_train_smiles"] or 0,
                losses=json.loads(row["losses_json"] or "[]"),
                corpus_source=row["corpus_source"] or "",
            )
            prior_record.created_at = row["created_at"]
            prior_store._items[row["prior_id"]] = prior_record
            report["priors"] += 1
        except Exception as exc:  # noqa: BLE001 - honest degradation
            persistence.delete_prior(row["prior_id"])
            report["dropped"].append(
                {"table": "generative_priors", "id": row["prior_id"],
                 "reason": f"{type(exc).__name__}: {exc}"}
            )

    # -- artifacts ----------------------------------------------------
    rows = persistence._execute(
        "SELECT * FROM artifacts ORDER BY created_at, artifact_id"
    )
    for row in rows:
        try:
            data = persistence.load_artifact_data(row["artifact_id"])
            if data is None:
                raise ValueError("vault payload missing")
            artifact_record = ArtifactRecord(
                artifact_id=row["artifact_id"],
                kind=row["kind"],
                filename=row["filename"],
                content_type=row["content_type"],
                data=data,
                meta=json.loads(row["meta_json"] or "{}"),
                provenance=json.loads(row["provenance_json"] or "{}") or None,
            )
            artifact_record.created_at = row["created_at"]
            artifact_store._items[row["artifact_id"]] = artifact_record
            report["artifacts"] += 1
        except Exception as exc:  # noqa: BLE001 - honest degradation
            persistence.delete_artifact(row["artifact_id"])
            report["dropped"].append(
                {"table": "artifacts", "id": row["artifact_id"],
                 "reason": f"{type(exc).__name__}: {exc}"}
            )

    # -- experiment runs (part16 §15.2): JSON rehydration, newest-first --
    if run_store is not None:
        rows = persistence._execute(
            "SELECT * FROM experiment_runs ORDER BY created_at, run_id"
        )
        for row in rows:
            try:
                payload = json.loads(row["payload_json"])
                run_record = ExperimentRunRecord.from_payload(payload)
                run_record.deleted_at = row["deleted_at"]
                run_store._items[row["run_id"]] = run_record
                report["runs"] += 1
            except Exception as exc:  # noqa: BLE001 - honest degradation
                persistence._execute_write(
                    "DELETE FROM experiment_runs WHERE run_id = ?",
                    (row["run_id"],),
                )
                report["dropped"].append(
                    {"table": "experiment_runs", "id": row["run_id"],
                     "reason": f"{type(exc).__name__}: {exc}"}
                )

    return report
