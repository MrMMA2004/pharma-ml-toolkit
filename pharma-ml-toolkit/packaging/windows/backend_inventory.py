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


def discover_studio_bundle_assets(toolkit_root: Path) -> list[dict[str, str | int]]:
    """Inventory non-package files explicitly shipped by the Windows sidecar spec.

    These resources sit outside src/pharmaml and are therefore not visible
    to discover_backend_assets: bundled docking engines, the complete
    demo-data tree and its integrity manifest, plus LICENSE and VERSION.
    Each entry describes its source-relative path and its exact destination
    below PyInstaller's sys._MEIPASS.
    """
    import hashlib

    toolkit_root = toolkit_root.resolve()
    roots = (
        (toolkit_root / "engines", "pharmaml/engines"),
        (toolkit_root / "examples" / "data", "examples/data"),
    )
    standalone = (
        ("examples/samples_manifest.json", "examples/samples_manifest.json"),
        ("LICENSE", "LICENSE"),
        ("VERSION", "VERSION"),
    )
    candidates: list[tuple[Path, str]] = []

    for source_root, target_root in roots:
        if not source_root.is_dir():
            raise FileNotFoundError(f"required Studio bundle directory is missing: {source_root}")
        for path in sorted(source_root.rglob("*")):
            if path.is_symlink():
                raise ValueError(f"symlink is not allowed in Studio bundle assets: {path}")
            if not path.is_file():
                continue
            relative = path.relative_to(source_root).as_posix()
            candidates.append((path, f"{target_root}/{relative}"))

    for source_relative, target_relative in standalone:
        source_path = toolkit_root / source_relative
        if source_path.is_symlink():
            raise ValueError(f"symlink is not allowed in Studio bundle asset: {source_path}")
        if not source_path.is_file():
            raise FileNotFoundError(f"required Studio bundle file is missing: {source_path}")
        candidates.append((source_path, target_relative))

    assets: list[dict[str, str | int]] = []
    for path, target_path in sorted(candidates, key=lambda item: item[1]):
        raw_hash = hashlib.sha256()
        size = 0
        with path.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                size += len(block)
                raw_hash.update(block)
        assets.append(
            {
                "source_path": path.relative_to(toolkit_root).as_posix(),
                "target_path": target_path,
                "bytes": size,
                "sha256": raw_hash.hexdigest(),
            }
        )
    return assets
