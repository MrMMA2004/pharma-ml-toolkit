"""Deterministic inventory of every Python module and package resource.

This module is shared by the PyInstaller spec and the source/install audit.
It deliberately scans the whole pharmaml package rather than a curated
feature subset, so adding a new backend file automatically joins the
frozen-module inventory on the next build.
"""
from __future__ import annotations

from pathlib import Path


def discover_backend_modules(package_root: Path) -> list[str]:
    """Return every importable Python module below src/pharmaml."""
    package_root = package_root.resolve()
    source_root = package_root.parent
    modules: set[str] = set()
    for path in sorted(package_root.rglob("*.py")):
        if "__pycache__" in path.parts:
            continue
        relative = path.relative_to(source_root).with_suffix("")
        parts = list(relative.parts)
        if parts[-1] == "__init__":
            parts.pop()
        if not parts:
            continue
        modules.add(".".join(parts))
    return sorted(modules)


def discover_backend_assets(package_root: Path) -> list[dict[str, str]]:
    """Return non-Python package files as importlib.resources locators."""
    package_root = package_root.resolve()
    source_root = package_root.parent
    assets: dict[tuple[str, str], dict[str, str]] = {}
    for path in sorted(package_root.rglob("*")):
        if not path.is_file() or path.suffix in {".py", ".pyc", ".pyo"}:
            continue
        package_dir = path.parent
        while package_dir != package_root and not (package_dir / "__init__.py").is_file():
            package_dir = package_dir.parent
        if not (package_dir / "__init__.py").is_file():
            package_dir = package_root
        package = ".".join(package_dir.relative_to(source_root).parts)
        relative = path.relative_to(package_dir).as_posix()
        assets[(package, relative)] = {"package": package, "path": relative}
    return [assets[key] for key in sorted(assets)]
