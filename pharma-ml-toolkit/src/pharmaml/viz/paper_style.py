"""Scoped paper plotting style for Matplotlib figures (part27 REQ-16).

The style file ``paper.mplstyle`` rides a Matplotlib style context, so
Matplotlib rc parameters are restored when the block exits.  Nothing
here touches Plotly, CSS, the frontend or any global application state.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from pharmaml.exceptions import DependencyError

__all__ = ["PAPER_STYLE_PATH", "paper_style"]

PAPER_STYLE_PATH = Path(__file__).with_name("paper.mplstyle")


@contextmanager
def paper_style() -> Iterator[None]:
    """Apply ``paper.mplstyle`` inside a scoped Matplotlib style context.

    Example
    -------
    >>> from pharmaml.viz.paper_style import paper_style
    >>> with paper_style():
    ...     pass
    """
    try:
        import matplotlib
        from matplotlib import rc_context
    except ImportError as exc:  # pragma: no cover - environment guard
        raise DependencyError(
            "matplotlib is not installed. From the toolkit package root "
            "run: python -m pip install -e '.[reports]'"
        ) from exc
    with rc_context(fname=str(PAPER_STYLE_PATH)):
        yield
    # rc_context restores the pre-context parameters on exit; matplotlib
    # stays imported, no global style is applied.
    assert matplotlib is not None
