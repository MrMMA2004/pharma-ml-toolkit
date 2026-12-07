"""The Application layer — use-case orchestration (part27 Phase 4).

This package owns **use cases**: the input → validate → orchestrate →
result flows that coordinate the domain engines without knowing about
HTTP, the FastAPI app, job managers or stores.  The API adapter layer
(``pharmaml.api``) calls into here; this layer never imports the API
layer (``tests/test_architecture_boundaries_r441.py`` enforces the
direction).  Scientific algorithms stay in the domain engines — this
layer only composes them.
"""

from pharmaml.application.descriptors import (
    ProgressReport,
    UseCaseCancelled,
    fingerprint_payload,
    frame_to_payload,
    generate_descriptors,
    generate_fingerprints,
    reject_accounting,
)

__all__ = [
    "ProgressReport",
    "UseCaseCancelled",
    "fingerprint_payload",
    "frame_to_payload",
    "generate_descriptors",
    "generate_fingerprints",
    "reject_accounting",
]
