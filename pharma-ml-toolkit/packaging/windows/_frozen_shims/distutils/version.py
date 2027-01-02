"""The frozen-bundle ``distutils.version`` shim (r785).

Only what mordred's descriptor modules import: ``StrictVersion`` (and
the ``LooseVersion`` loose spelling some optional import lanes probe
for). The comparisons ride the parsed version tuple; no distutils
history is re-implemented beyond that.
"""
from __future__ import annotations

import re

__all__ = ["StrictVersion", "LooseVersion"]


class StrictVersion:
    """The ``major[.minor[.patch]]`` spelling mordred's gates ride."""

    def __init__(self, version: str) -> None:
        if not isinstance(version, str):
            raise TypeError(f"StrictVersion expects a string, got {type(version).__name__}")
        self.version = version.strip()
        match = re.match(r"^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[ab](\d+))?$", self.version)
        if match is None:
            raise ValueError(f"invalid strict version: {self.version!r}")
        self._tuple = (
            int(match.group(1)),
            int(match.group(2)) if match.group(2) is not None else 0,
            int(match.group(3)) if match.group(3) is not None else 0,
        )

    def _cmp(self, other: "StrictVersion") -> int:
        if not isinstance(other, StrictVersion):
            other = StrictVersion(str(other))
        return (self._tuple > other._tuple) - (self._tuple < other._tuple)

    def __lt__(self, other) -> bool:
        return self._cmp(other) < 0

    def __le__(self, other) -> bool:
        return self._cmp(other) <= 0

    def __gt__(self, other) -> bool:
        return self._cmp(other) > 0

    def __ge__(self, other) -> bool:
        return self._cmp(other) >= 0

    def __eq__(self, other) -> bool:
        return self._cmp(other) == 0

    def __ne__(self, other) -> bool:
        return self._cmp(other) != 0

    def __hash__(self) -> int:
        return hash(self._tuple)

    def __repr__(self) -> str:
        return f"StrictVersion('{self.version}')"

    def __str__(self) -> str:
        return self.version


class LooseVersion:
    """The loose spelling: digit runs compare numerically, the rest literally."""

    def __init__(self, version: str) -> None:
        if not isinstance(version, str):
            raise TypeError(f"LooseVersion expects a string, got {type(version).__name__}")
        self.version = version.strip()
        self._parts: list = []
        for token in re.split(r"(\d+)", self.version):
            if token == "":
                continue
            self._parts.append(int(token) if token.isdigit() else token)

    def _cmp(self, other) -> int:
        if not isinstance(other, LooseVersion):
            other = LooseVersion(str(other))
        a, b = list(self._parts), list(other._parts)
        length = max(len(a), len(b))
        a += [0] * (length - len(a))
        b += [0] * (length - len(b))
        for x, y in zip(a, b):
            if x == y:
                continue
            if isinstance(x, int) and isinstance(y, str):
                return -1
            if isinstance(x, str) and isinstance(y, int):
                return 1
            return (x > y) - (x < y)
        return 0

    def __lt__(self, other) -> bool:
        return self._cmp(other) < 0

    def __le__(self, other) -> bool:
        return self._cmp(other) <= 0

    def __gt__(self, other) -> bool:
        return self._cmp(other) > 0

    def __ge__(self, other) -> bool:
        return self._cmp(other) >= 0

    def __eq__(self, other) -> bool:
        return self._cmp(other) == 0

    def __ne__(self, other) -> bool:
        return self._cmp(other) != 0

    def __repr__(self) -> str:
        return f"LooseVersion('{self.version}')"

    def __str__(self) -> str:
        return self.version
