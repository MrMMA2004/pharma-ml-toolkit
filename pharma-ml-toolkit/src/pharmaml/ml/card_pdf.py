"""The shared card-PDF writer (the part35 follow-up lane).

Both card surfaces (``ml/dataset_card.py`` and ``ml/model_card.py``)
render their structured card through a markdown intermediate.  This
module adds the PDF variant of that render — one implementation, two
callers, mirroring the report lane's own honest rules:

* the bundled Vazirmatn faces (``viz/fonts/``, the OFL-licensed asset)
  carry BOTH the latin and the arabic/script coverage, so a dataset
  whose column names or target labels are Persian renders real
  glyphs — never the core-font ``latin-1`` ``?`` degradation;
* a missing uharfbuzz degrades exactly like the report lane
  (unshaped-but-real glyphs), a missing fpdf2 is the typed
  :class:`DependencyError` naming the renderer;
* every value comes from the card's own markdown — the writer adds
  nothing, imputes nothing, and rounds nothing.

The input is the card's own markdown (``dataset_card_markdown`` /
``model_card_markdown``); the output is the PDF bytes a route can
register as an ``application/pdf`` artifact.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any

__all__ = [
    "card_pdf_bytes",
]

_logger = logging.getLogger(__name__)

#: The bundled face pair (the report lane's own asset — reused, not
#: duplicated): regular for the body, bold for the heads.
_CARD_PDF_FONTS: dict[str, str] = {
    "": "Vazirmatn-Regular.ttf",
    "B": "Vazirmatn-Bold.ttf",
}

#: ``**bold**``, ``_italic_``/``*italic*`` markers, backtick code spans
#: and bracketed markdown links render as their plain text in the PDF
#: — the format is the artifact, not the typography.
_INLINE_MARKUP = re.compile(
    r"(\*\*|__)(.*?)\1"
    r"|\*([^*]+)\*"
    r"|(?<![\w\\])_([^_]+)_(?![\w])"
    r"|`([^`]+)`"
    r"|\[([^\]]+)\]\([^)]*\)"
)


def _plain_inline(text: str) -> str:
    def _keep(match: re.Match[str]) -> str:
        if match.group(2) is not None:  # **bold**
            return match.group(2)
        if match.group(3) is not None:  # *italic*
            return match.group(3)
        if match.group(4) is not None:  # _italic_
            return match.group(4)
        if match.group(5) is not None:  # `code`
            return match.group(5)
        return match.group(6)  # [label](href)

    return _INLINE_MARKUP.sub(_keep, text)


def _table_rows(lines: list[str], start: int) -> tuple[list[list[str]], int]:
    """Collect the contiguous pipe-table block starting at ``start``."""
    rows: list[list[str]] = []
    index = start
    while index < len(lines):
        line = lines[index].strip()
        if not (line.startswith("|") and line.endswith("|")):
            break
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if all(set(cell) <= {"-", ":", " "} and cell for cell in cells):
            index += 1
            continue
        rows.append([_plain_inline(cell) for cell in cells])
        index += 1
    return rows, index


def _setup_card_fonts(pdf: Any) -> None:
    """Register the bundled Vazirmatn pair + honest shaping.

    Mirrors ``viz/report.py``'s own ``_setup_arabic_pdf_fonts`` (the
    same ``viz/fonts/`` package-data, the same degradation contract);
    kept local so the card lane never imports the heavier report
    module for two font registrations.
    """
    from pharmaml.exceptions import DependencyError

    fonts_dir = Path(__file__).resolve().parents[1] / "viz" / "fonts"
    for style, filename in _CARD_PDF_FONTS.items():
        path = fonts_dir / filename
        if not path.is_file():
            raise DependencyError(
                f"the card PDF lane is missing the bundled font file "
                f"{filename!r} (expected at {path}) — reinstall the "
                "pharmaml package so src/pharmaml/viz/fonts ships intact"
            )
        pdf.add_font("Vazirmatn", style, path)
    try:
        pdf.set_text_shaping(True)
    except Exception as exc:  # noqa: BLE001 - fpdf raises FPDFException
        # when uharfbuzz is not importable — the honest fallback: unshaped
        # but real Vazirmatn glyphs, logged like the report lane's own
        _logger.debug("card PDF text shaping unavailable (%s)", exc)


def card_pdf_bytes(markdown: str, *, title: str | None = None) -> bytes:
    """Render one card markdown to PDF bytes.

    The markdown the cards already produce is the single source: the
    headings, the bullet lines, the blockquote note and every pipe
    table land in the document in reading order.  The ``title``
    overrides only the PDF metadata subject.
    """
    try:
        from fpdf import FPDF
    except ImportError as exc:  # pragma: no cover - the reports extra
        from pharmaml.exceptions import DependencyError

        raise DependencyError(
            "the card PDF format needs the fpdf2 renderer (the "
            "`reports` extra: `pip install fpdf2`)"
        ) from exc

    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.set_margins(14, 14, 14)
    _setup_card_fonts(pdf)
    pdf.set_title(title or "card")
    pdf.set_creator("pharmaml.ml.card_pdf")
    pdf.add_page()

    lines = markdown.splitlines()
    index = 0
    first_heading = True
    while index < len(lines):
        raw = lines[index].rstrip()
        stripped = raw.strip()
        if stripped == "":
            index += 1
            continue
        if stripped.startswith("|"):
            rows, index = _table_rows(lines, index)
            if not rows:
                continue
            pdf.set_font("Vazirmatn", "", 9.2)
            with pdf.table(
                line_height=5.2,
                padding=1.2,
            ) as table:
                for row in rows:
                    row_obj = table.row()
                    for cell in row:
                        row_obj.cell(cell)
            pdf.ln(2)
            continue
        if stripped.startswith("#"):
            level = len(stripped) - len(stripped.lstrip("#"))
            text = _plain_inline(stripped.lstrip("#").strip())
            size = {1: 15.5, 2: 12.5, 3: 11.0}.get(level, 11.0)
            style = "B" if level <= 2 else ""
            if first_heading and level == 1:
                pdf.set_x(pdf.l_margin)
                pdf.set_font("Vazirmatn", "B", size)
                pdf.multi_cell(0, 8, text)
                pdf.ln(1)
                first_heading = False
            else:
                pdf.set_x(pdf.l_margin)
                pdf.set_font("Vazirmatn", style, size)
                pdf.multi_cell(0, 6.4, text)
                pdf.ln(0.8)
            index += 1
            continue
        if stripped.startswith("> "):
            pdf.set_x(pdf.l_margin)
            pdf.set_font("Vazirmatn", "", 8.6)
            pdf.multi_cell(0, 4.6, _plain_inline(stripped[2:]))
            pdf.ln(0.8)
            index += 1
            continue
        if stripped.startswith("- "):
            pdf.set_x(pdf.l_margin)
            pdf.set_font("Vazirmatn", "", 9.4)
            pdf.multi_cell(0, 4.8, "• " + _plain_inline(stripped[2:]))
            index += 1
            continue
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Vazirmatn", "", 9.4)
        pdf.multi_cell(0, 4.8, _plain_inline(stripped))
        index += 1
    return bytes(pdf.output())
