"""Compatibility facade → :mod:`pharmaml.runtime.persistence`
(part27 Phase 4, R461 — the infrastructure extraction:
``jobs``/``stores`` out of ``pharmaml.api``, and the durability
layer with them).

The SQLite + file-vault persistence moved **verbatim** to the
runtime layer (git history preserved); every historical import of
``pharmaml.api.persistence`` keeps working through this facade —
including the non-``__all__`` names consumers actually import
(``MIGRATIONS``, ``SCHEMA_VERSION``, ``recover_registry``;
identities checked by ``tests/test_architecture_boundaries_r441.py``).
New code imports from :mod:`pharmaml.runtime.persistence` (or the
:mod:`pharmaml.runtime` package surface).
"""

from __future__ import annotations

from pharmaml.runtime.persistence import (
    APP_DIR_NAME,
    MIGRATIONS,
    SCHEMA_VERSION,
    FileVault,
    Persistence,
    default_data_dir,
    recover_registry,
    resolve_data_dir,
)

__all__ = [
    "APP_DIR_NAME",
    "MIGRATIONS",
    "SCHEMA_VERSION",
    "FileVault",
    "Persistence",
    "default_data_dir",
    "recover_registry",
    "resolve_data_dir",
]
