"""Python-scalar conversion helpers for numpy-derived values.

The toolkit's scientific surfaces return numpy arrays and numpy scalars for
performance and array semantics. Callers that need *native* Python scalars
(for JSON serialization, doctests, or strict type checks) can run the result
through these helpers without giving up the array-returning contract of the
underlying functions.
"""

from __future__ import annotations

from typing import Any

import numpy as np


def to_python_scalar(value: Any) -> Any:
    """Convert a numpy scalar (or 0-d / single-element array) to a native
    Python scalar. Non-numpy values are returned unchanged.

    >>> to_python_scalar(np.float64(3.2))
    3.2
    >>> to_python_scalar(np.int64(2))
    2
    >>> to_python_scalar(np.True_)
    True
    >>> to_python_scalar(7)
    7
    """
    if isinstance(value, np.generic):
        return value.item()
    try:
        arr = np.asarray(value)
    except (TypeError, ValueError):
        return value
    if arr.ndim == 0:
        return arr.item()
    if arr.size == 1:
        return arr.reshape(()).item()
    return value


def to_python_list(value: Any) -> list[Any]:
    """Convert an array (or sequence) of numpy scalars to a list of native
    Python scalars. Nested arrays become nested lists.

    >>> to_python_list(np.array([3.0, 6.0]))
    [3.0, 6.0]
    >>> to_python_list(np.array([True, False]))
    [True, False]
    """
    return np.asarray(value).tolist()


__all__ = ["to_python_scalar", "to_python_list"]
