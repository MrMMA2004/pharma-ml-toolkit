"""``GET /api/v1/glossary`` — the INT-3 contextual-help lane.

The single source of truth is the existing ``pharmaml.studio.glossary``
engine (part6 §17 F, Phase 5): the ~45-entry ``GLOSSARY`` dict the Qt
Studio applies via ``apply_help``. The API layer PROJECTS it — never
re-declares a term — so the web frontend's tooltip layer (the
``HelpTerm`` popover) and the Qt tooltips can never drift apart: one
engine, two renderers, zero client-side re-declarations.

The row shape is exactly the roadmap's contract: ``{term, short,
long}`` — the slug (the stable key the UI asks for, never shown to the
user), the short display title, and the honest one-to-three-sentence
explanation with its unit/assumption. Read-only, no parameters, one
static GET the client caches per session.
"""

from __future__ import annotations

from fastapi import APIRouter

from pharmaml.studio.glossary import GLOSSARY

router = APIRouter(prefix="/glossary", tags=["glossary"])


@router.get("")
def glossary() -> dict:
    """The engine's own GLOSSARY, projected row-by-row.

    ``total`` is the engine's live length (never a hardcoded count);
    ``source`` names the engine module so a stale projection is
    discoverable; the rows keep the engine's insertion order (stable
    for a given version, grouped the way the glossary file groups
    them).
    """
    rows = [
        {"term": slug, "short": short, "long": explanation}
        for slug, (short, explanation) in GLOSSARY.items()
    ]
    return {
        "total": len(rows),
        "source": "pharmaml.studio.glossary.GLOSSARY",
        "terms": rows,
    }
