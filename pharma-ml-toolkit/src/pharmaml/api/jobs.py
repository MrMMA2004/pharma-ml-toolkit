"""Compatibility facade → :mod:`pharmaml.runtime.jobs` (part27
Phase 4, R461 — the infrastructure extraction: ``jobs``/``stores``
out of ``pharmaml.api``).

The Job Manager moved **verbatim** to the runtime layer (git history
preserved); every historical import of ``pharmaml.api.jobs`` keeps
working through this facade — including ``CancelledJob`` (never in
the module's ``__all__`` but imported by every route adapter and the
guard suite; the identity is checked by
``tests/test_architecture_boundaries_r441.py``).  New code imports
from :mod:`pharmaml.runtime.jobs` (or the
:mod:`pharmaml.runtime` package surface).
"""

from __future__ import annotations

from pharmaml.runtime.jobs import (
    CancelledJob,
    JobManager,
    JobRecord,
    JobState,
)

__all__ = [
    "CancelledJob",
    "JobManager",
    "JobRecord",
    "JobState",
]
