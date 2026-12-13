"""The DOCK-3 receptor-format-lane drift guard (the roadmap's row 26).

The lane spans four sources that must never drift apart:

* the route -- ``routes/docking.py``'s ``ReceptorPrepareRequest.format``
  field (the ``Literal["pdbqt", "pdb"]`` toggle whose ``"pdb"`` lane
  writes the text as ``<stem>.pdb`` so the engine's own mode branch
  takes the Meeko pipeline);
* the engine -- ``docking/receptor.py``'s own suffix-keyed branch
  (``mode = "pdbqt" if .pdbqt else "meeko"``) + the ``ProteinReport``
  ``mode`` field that answers which branch ran;
* the client -- ``services/docking/client.ts``'s ``ReceptorPrepareOptions``
  carries the field and the request builder serializes it;
* the page -- ``features/docking/DockingPage.tsx``'s format select (the
  aria-labelled toggle) + the handler forwarding the live value.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "docking.py"
ENGINE = REPO / "src" / "pharmaml" / "docking" / "receptor.py"
CLIENT = REPO / "frontend" / "src" / "services" / "docking" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "docking" / "DockingPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_carries_and_forwards_the_field() -> None:
    """The format toggle rides the request model + the temp source."""
    src = ROUTE.read_text(encoding="utf-8")
    assert 'format: Literal["pdbqt", "pdb"] = "pdbqt"' in src, (
        "the ReceptorPrepareRequest lost its format toggle (or its default)"
    )
    # the caller's filename is reduced to one basename component first
    assert 'source_name = safe_path_component(req.filename, "receptor.pdbqt")' in src
    # the pdb lane derives the .pdb suffix from the filename's own stem
    assert 'stem = Path(source_name).stem or "receptor"' in src, (
        "the route lost the basename-only stem rewrite for the pdb lane"
    )
    assert 'source_name = f"{stem}.pdb"' in src
    # the artifact meta carries the lane (the report's own mode with it)
    assert '"format": req.format,' in src
    assert '"mode": report.mode,' in src


def test_the_engine_keeps_the_suffix_keyed_branch() -> None:
    """The engine's own mode branch + the report's mode field stay."""
    src = ENGINE.read_text(encoding="utf-8")
    assert 'mode = "pdbqt" if src.suffix.lower() == ".pdbqt" else "meeko"' in src, (
        "the engine's own suffix-keyed mode branch changed"
    )
    assert "    mode: str" in src, (
        "the ProteinReport lost its mode field (the UI's own signal)"
    )


def test_the_client_serializes_the_field() -> None:
    """The client's options + request builder carry the field."""
    src = CLIENT.read_text(encoding="utf-8")
    assert 'readonly format: "pdbqt" | "pdb";' in src, (
        "the ReceptorPrepareOptions lost its format field"
    )
    assert "format: options.format," in src, (
        "the request builder stopped serializing format"
    )


def test_the_page_carries_the_live_toggle() -> None:
    """The stage's format select + the handler's live forwarding stay."""
    page = PAGE.read_text(encoding="utf-8")
    assert 'const [receptorFormat, setReceptorFormat] = useState<"pdbqt" | "pdb">("pdbqt");' in page, (
        "the page lost its receptor-format state (or its passthrough default)"
    )
    # (the r544-547 lane moved the format select's aria label into the
    # dockingReceptor branch — the page consumes the lookup expression
    # and the frozen anchor lives in en.ts; the r498 truing class, the
    # intent unchanged)
    assert "aria-label={receptorStrings.receptorFormatAria}" in page, (
        "the prepare stage lost its accessible format select"
    )
    assert (
        'receptorFormatAria: "receptor format",'
        in (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts")
        .read_text(encoding="utf-8")
    )
    assert "format: receptorFormat," in page, (
        "the receptor request stopped carrying the live format"
    )
    assert 'setReceptorFormat(event.target.value as "pdbqt" | "pdb")' in page


def test_roadmap_row_twenty_six_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 389[^\n]*"
        r"Meeko[^\n]*",
        src,
    )
    assert match is not None, (
        "the DOCK-3 row's status was not trued to the r389 implementation"
    )
