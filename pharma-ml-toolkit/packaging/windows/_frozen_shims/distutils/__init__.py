"""The frozen-bundle distutils shim (r785).

Python 3.12 removed the stdlib ``distutils``; mordred's descriptor
modules still import ``distutils.version.StrictVersion`` at module
level. The build environment resolves the name through setuptools'
meta-path hook (armed only after ``import setuptools``), which the
frozen sidecar never executes — so the backend freeze ships THIS
package under the ``distutils`` name instead (the spec adds
``packaging/windows/_frozen_shims`` to ``pathex`` and lists
``distutils`` in ``hiddenimports``; the analysis then collects OUR
files for that name, no setuptools internals involved).

The surface is deliberately minimal: only what the frozen third-party
stack actually imports. Anything else raises the honest ImportError.
"""
from __future__ import annotations

__all__ = ["version"]
