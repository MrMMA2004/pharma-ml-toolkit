"""Property-based safety checks for export filenames and headers.

Random user-supplied names must reduce to a portable filename and can
never inject a line break or quote into ``Content-Disposition``.
"""

from __future__ import annotations

import re
from types import SimpleNamespace

import pytest

hypothesis = pytest.importorskip("hypothesis")
from hypothesis import given, settings
from hypothesis import strategies as st

from pharmaml.api.routes.artifacts import _download_headers
from pharmaml.utils.io import safe_filename

_ALLOWED = re.compile(r"^[A-Za-z0-9._-]+$")


@settings(max_examples=200, deadline=None)
@given(st.text(min_size=1, max_size=120))
def test_safe_filename_produces_only_portable_characters(name: str) -> None:
    cleaned = safe_filename(name)
    assert cleaned
    assert len(cleaned) <= 200
    assert _ALLOWED.match(cleaned), f"unsafe character survived: {cleaned!r}"
    assert cleaned == cleaned.strip()
    assert not cleaned.endswith(".")
    assert not cleaned.endswith(" ")


@settings(max_examples=200, deadline=None)
@given(st.text(max_size=120))
def test_download_headers_never_carry_control_characters(name: str) -> None:
    record = SimpleNamespace(
        filename=name,
        sha256="0" * 64,
        kind="figure",
    )
    headers = _download_headers(record)
    disposition = headers["Content-Disposition"]
    assert "\r" not in disposition
    assert "\n" not in disposition
    assert "\x00" not in disposition
    # the quoted filename carries no unescaped double quote
    quoted = disposition.split('filename="', 1)[1]
    assert '"' not in quoted[:-1]
