"""Local-first observability for the loopback Studio backend (part34 Phase 6).

The runtime stays offline-first: this module adds NO telemetry export,
no external collector and no new dependency.  It provides the two local
pieces the diagnostics bundle needs and the Phase 6 audit found missing:

* a bounded, sanitized, in-memory **recent-log ring** attached to the
  ``pharmaml`` logger tree (WARNING and above), plus a small
  ``add_request`` lane for slow or failed HTTP requests — the ring is
  never persisted and is cleared when the process exits;
* **request correlation IDs**: :func:`new_request_id` mints the
  ``X-Request-ID`` value the FastAPI middleware in :mod:`pharmaml.api`
  stamps on every response and records for slow or failed requests.

Sanitization (:func:`redact_text`) is applied at the source: bearer and
token-shaped values, common secret key=value pairs, GitHub token shapes,
and user-home paths are replaced with fixed tokens, and every message is
length-capped.  Log files on disk are NOT streamed by this module — that
stays honestly queued scope in the diagnostics answers.
"""

from __future__ import annotations

import logging
import re
import threading
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Any

__all__ = [
    "RECENT_LOG_CAPACITY",
    "RecentLogRing",
    "install_recent_log_ring",
    "new_request_id",
    "recent_log_ring",
    "redact_text",
]

#: The bounded ring's maximum number of entries (oldest dropped first).
RECENT_LOG_CAPACITY = 200

#: The message length cap applied to every ring entry.
MAX_MESSAGE_CHARS = 400

#: (pattern, replacement) sanitizers applied in order by :func:`redact_text`.
_SANITIZERS: tuple[tuple[re.Pattern[str], str], ...] = (
    # Authorization: Bearer <token> / "Bearer <token>"
    (
        re.compile(r"(?i)\b(bearer\s+)[A-Za-z0-9._~+/=-]{8,}"),
        r"\1[redacted]",
    ),
    # key=value / key: value pairs for token-shaped secrets
    (
        re.compile(
            r"(?i)\b(x-session-token|session[_-]?token|authorization|"
            r"access[_-]?token|refresh[_-]?token|token|password|secret|"
            r"api[_-]?key)(\s*[=:]\s*)[^\s,;\"']+"
        ),
        r"\1\2[redacted]",
    ),
    # GitHub token shapes (fine-grained + classic prefixes)
    (
        re.compile(
            r"\b(?:github_pat_[A-Za-z0-9_]{10,}|gh[posu]_[A-Za-z0-9]{20,})\b"
        ),
        "[redacted]",
    ),
    # user-home paths (POSIX and Windows)
    (
        re.compile(
            r"(?:[A-Za-z]:\\Users\\[^\\\s\"']+|/(?:home|Users)/[^/\s\"']+)"
        ),
        "[home]",
    ),
)


def redact_text(text: str, limit: int = MAX_MESSAGE_CHARS) -> str:
    """Return *text* with secret shapes and home paths removed, capped.

    Whitespace is collapsed to single spaces, the sanitizers run in
    order, and the result is cut to *limit* characters (the cut is
    marked with ``...`` when it happens).
    """
    cleaned = " ".join(str(text).split())
    for pattern, replacement in _SANITIZERS:
        cleaned = pattern.sub(replacement, cleaned)
    if limit > 0 and len(cleaned) > limit:
        cleaned = cleaned[: max(0, limit - 3)].rstrip() + "..."
    return cleaned


def new_request_id() -> str:
    """Return a fresh correlation ID (16 hex characters)."""
    return uuid.uuid4().hex[:16]


class RecentLogRing(logging.Handler):
    """Bounded in-memory ring of sanitized log + request records.

    The handler itself takes WARNING and above from the ``pharmaml``
    logger tree; :meth:`add_request` is called directly by the HTTP
    middleware for slow or failed requests, so the ring stays small and
    useful without recording every poll.
    """

    def __init__(self, capacity: int = RECENT_LOG_CAPACITY) -> None:
        super().__init__(level=logging.WARNING)
        self._capacity = max(1, int(capacity))
        self._entries: deque[dict[str, Any]] = deque(maxlen=self._capacity)
        self._lock = threading.Lock()

    @property
    def capacity(self) -> int:
        return self._capacity

    def emit(self, record: logging.LogRecord) -> None:
        """Capture one log record; logging handlers must never raise."""
        try:
            entry: dict[str, Any] = {
                "ts": datetime.fromtimestamp(
                    record.created, tz=timezone.utc
                ).isoformat(),
                "source": "log",
                "level": record.levelname,
                "logger": record.name,
                "message": redact_text(record.getMessage()),
                "request_id": getattr(record, "request_id", None),
            }
            with self._lock:
                self._entries.append(entry)
        except Exception:  # noqa: BLE001 — a logging handler never raises
            self.handleError(record)

    def add_request(
        self,
        *,
        request_id: str,
        method: str,
        path: str,
        status: int,
        duration_ms: float,
    ) -> None:
        """Record one slow and/or failed HTTP request."""
        level = "WARNING" if status >= 400 else "INFO"
        entry: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "source": "request",
            "level": level,
            "logger": "pharmaml.api.request",
            "message": (
                f"{method} {redact_text(path, 160)} -> {status} "
                f"in {duration_ms:.0f} ms"
            ),
            "request_id": request_id,
            "status": int(status),
            "duration_ms": round(float(duration_ms), 1),
        }
        with self._lock:
            self._entries.append(entry)

    def recent(self) -> list[dict[str, Any]]:
        """The recorded entries, oldest first (a defensive copy)."""
        with self._lock:
            return [dict(entry) for entry in self._entries]

    def clear(self) -> None:
        """Drop every recorded entry (tests use this for isolation)."""
        with self._lock:
            self._entries.clear()


_RING = RecentLogRing()
_ATTACH_LOCK = threading.Lock()
_ATTACHED = False


def install_recent_log_ring() -> RecentLogRing:
    """Attach the process-wide ring to the ``pharmaml`` logger once."""
    global _ATTACHED
    with _ATTACH_LOCK:
        if not _ATTACHED:
            logging.getLogger("pharmaml").addHandler(_RING)
            _ATTACHED = True
    return _RING


def recent_log_ring() -> RecentLogRing:
    """The process-wide ring (installed lazily on first use)."""
    return install_recent_log_ring()
