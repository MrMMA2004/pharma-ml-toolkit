"""Compatibility facade → :mod:`pharmaml.runtime.events` (part27
Phase 4, R461 — the infrastructure extraction: ``jobs``/``stores``
out of ``pharmaml.api``, and this module with them).

The typed event envelopes and the per-session bus moved **verbatim**
to the runtime layer (git history preserved); every historical import
of ``pharmaml.api.events`` keeps working through this facade — the
re-exported objects are the runtime module's own (identity-checked
by ``tests/test_architecture_boundaries_r441.py``).  New code imports
from :mod:`pharmaml.runtime.events` (or the
:mod:`pharmaml.runtime` package surface).
"""

from __future__ import annotations

from pharmaml.runtime.events import (
    EventEnvelope,
    EventBus,
    EventType,
)

__all__ = [
    "EventBus",
    "EventEnvelope",
    "EventType",
]
