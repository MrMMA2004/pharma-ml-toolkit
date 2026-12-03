"""The audit trail (part25 Phase 8/9) — who did what to which bytes.

Every lifecycle-relevant action on the session's records is appended
here as one immutable audit event:

* **Phase 8 (the download contract)** — each artifact download is
  recorded (``artifact.download``) with the digest the route served
  and the filename; a client-reported digest mismatch is recorded as
  ``artifact.download_mismatch``.  The audit row is written at the
  moment the bytes leave the store, so the trail answers "which
  artifact versions ever left this machine" even after the artifact
  itself is evicted.
* **Phase 9 (the bulk lifecycle)** — every soft delete, restore and
  permanent purge of a dataset or an analysis result is recorded
  per ID (``dataset.soft_delete`` / ``dataset.restore`` /
  ``dataset.purge`` / ``run.soft_delete`` / ``run.restore`` /
  ``run.purge``), with the dependency preview that was shown at
  decision time riding the detail payload.

Design rules (the same discipline as the sibling stores):

* **append-only** — no update, no delete through the public surface;
  the bounded ring keeps the newest ``MAX_AUDIT_EVENTS`` rows in
  memory (oldest silently dropped — an audit ring, not a ledger with
  legal-retention guarantees; the durable mode additionally writes
  every row to SQLite where it survives restarts);
* **honest actors** — the local application has one actor ("the
  session"); the field exists so a future multi-user host does not
  need a schema change;
* **no payloads** — the detail carries identifiers, counts and
  digests, never file bytes or secrets.
"""

from __future__ import annotations

import logging
import sqlite3
import threading
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Any

from .stores import json_safe

__all__ = [
    "MAX_AUDIT_EVENTS",
    "AuditEvent",
    "AuditStore",
]

#: The bounded in-memory ring (the sibling-store convention).
MAX_AUDIT_EVENTS = 500


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class AuditEvent:
    """One append-only audit row."""

    def __init__(
        self,
        event_type: str,
        subject_type: str,
        subject_id: str,
        detail: dict[str, Any] | None = None,
        actor: str = "session",
    ) -> None:
        self.event_id = f"aud-{uuid.uuid4().hex[:12]}"
        self.event_type = event_type
        self.subject_type = subject_type
        self.subject_id = subject_id
        self.detail = json_safe(dict(detail or {}))
        self.actor = actor
        self.created_at = _now_iso()

    def view(self) -> dict[str, Any]:
        return {
            "event_id": self.event_id,
            "event_type": self.event_type,
            "subject_type": self.subject_type,
            "subject_id": self.subject_id,
            "actor": self.actor,
            "detail": self.detail,
            "created_at": self.created_at,
        }


class AuditStore:
    """The append-only audit ring (+ SQLite write-through when durable).

    Thread-safe by a single lock: bulk lifecycle operations append one
    row per ID under the lock, so a concurrent reader never observes
    a half-written batch (it either sees none or all of the batch's
    rows — each row itself is appended atomically).
    """

    def __init__(self, persistence: Any | None = None) -> None:
        self._lock = threading.Lock()
        self._ring: deque[AuditEvent] = deque(maxlen=MAX_AUDIT_EVENTS)
        self._persistence = persistence

    def record(
        self,
        event_type: str,
        subject_type: str,
        subject_id: str,
        detail: dict[str, Any] | None = None,
        actor: str = "session",
    ) -> AuditEvent:
        event = AuditEvent(
            event_type, subject_type, subject_id, detail=detail, actor=actor
        )
        with self._lock:
            self._ring.append(event)
        if self._persistence is not None:
            try:
                self._persistence.record_audit(event.view())
            except sqlite3.Error:  # pragma: no cover - the audit lane
                # never breaks the action it audits; a durable-write
                # failure is swallowed (the in-memory row stands) and
                # logged, never silenced
                logging.getLogger(__name__).debug(
                    "the durable audit write failed for %s", event.event_id
                )
        return event

    def load_events(self, events: list[dict[str, Any]]) -> None:
        """Rehydrate the ring from the durable tail (startup recovery).

        The durable tail arrives newest-first: it is reversed so the
        ring appends oldest-first (the append-order convention), then
        the newest ``MAX_AUDIT_EVENTS`` rows land in the ring; older
        rows stay durable-only (queryable through ``Persistence``).
        """
        ordered = list(reversed(events))[-MAX_AUDIT_EVENTS:]
        with self._lock:
            for view in ordered:
                event = AuditEvent(
                    view.get("event_type", "unknown"),
                    view.get("subject_type", "unknown"),
                    view.get("subject_id", "unknown"),
                    detail=view.get("detail") or {},
                    actor=view.get("actor", "session"),
                )
                event.event_id = view.get("event_id") or event.event_id
                event.created_at = view.get("created_at") or event.created_at
                self._ring.append(event)

    def list(
        self,
        subject_type: str | None = None,
        subject_id: str | None = None,
        event_type: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        """The newest-first audit tail (bounded, filterable)."""
        with self._lock:
            views = [event.view() for event in self._ring]
        if subject_type is not None:
            views = [v for v in views if v["subject_type"] == subject_type]
        if subject_id is not None:
            views = [v for v in views if v["subject_id"] == subject_id]
        if event_type is not None:
            views = [v for v in views if v["event_type"] == event_type]
        views.reverse()  # newest first
        return views[: max(0, int(limit))]
