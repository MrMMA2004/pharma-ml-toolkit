"""``/api/v1/audit`` — the append-only trail's read lane (part25
Phase 8/9).

Every download (``artifact.download``), every digest mismatch the
client reports (``artifact.download_mismatch``), and every lifecycle
action (``dataset.soft_delete`` / ``dataset.restore`` /
``dataset.purge_delete`` / the ``run.*`` mirrors) is queryable here
— filterable by subject and event type, newest first, bounded.

The route is read-only by construction: the AuditStore exposes no
update or delete lane, so neither does the API.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from ..audit import MAX_AUDIT_EVENTS

__all__ = ["router"]

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("")
def list_audit_events(
    request: Request,
    subject_type: str | None = None,
    subject_id: str | None = None,
    event_type: str | None = None,
    limit: int = 100,
) -> dict:
    """The audit tail (newest first), filterable, bounded."""
    if limit < 1 or limit > MAX_AUDIT_EVENTS:
        raise HTTPException(
            status_code=422,
            detail=f"limit must be between 1 and {MAX_AUDIT_EVENTS}",
        )
    store = request.app.state.audit_store
    events = store.list(
        subject_type=subject_type,
        subject_id=subject_id,
        event_type=event_type,
        limit=limit,
    )
    return {"events": events, "count": len(events)}
