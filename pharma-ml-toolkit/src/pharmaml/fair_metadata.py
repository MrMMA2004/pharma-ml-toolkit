"""FAIR metadata shared by reproducibility exports.

Repository-level identifiers come from ``CITATION.cff``: the MIT license,
repository URL, citation title/authors, and keywords.  No DOI is assigned;
``persistent_identifier`` is honestly ``None`` with a note pointing to the
citation file and repository URL.  This block is descriptive metadata and
never changes data or execution behavior.
"""

from __future__ import annotations

from typing import Any

FAIR_METADATA_SCHEMA = "pharmaml-fair/1"
LICENSE = "MIT"
REPOSITORY = "https://github.com/MrMMA2004/pharma-ml-toolkit"
CITATION_FILE = "CITATION.cff"
CITATION_FORMAT = "Citation File Format 1.2.0"
TITLE = "PharmaML Toolkit: Offline-first pharmaceutical machine learning"
AUTHORS = ("PharmaML contributors",)
KEYWORDS = (
    "pharmaceutical-informatics",
    "cheminformatics",
    "QSAR",
    "pharmacokinetics",
    "pharmacodynamics",
    "molecular-docking",
    "explainable-ai",
    "machine-learning",
    "reproducible-research",
)

__all__ = [
    "AUTHORS",
    "CITATION_FILE",
    "CITATION_FORMAT",
    "FAIR_METADATA_SCHEMA",
    "KEYWORDS",
    "LICENSE",
    "REPOSITORY",
    "TITLE",
    "fair_metadata",
]


def fair_metadata() -> dict[str, Any]:
    """Return the descriptive FAIR metadata block for exported documents."""
    return {
        "schema": FAIR_METADATA_SCHEMA,
        "license": LICENSE,
        "repository": REPOSITORY,
        "citation": {
            "file": CITATION_FILE,
            "format": CITATION_FORMAT,
            "title": TITLE,
            "authors": list(AUTHORS),
        },
        "keywords": list(KEYWORDS),
        "persistent_identifier": None,
        "persistent_identifier_note": (
            "No DOI is assigned; cite CITATION.cff and the repository URL."
        ),
    }
