#!/usr/bin/env python3
"""Write the versioned source archive that the landing page requires.

The root page's checker requires `download/pharma-ml-toolkit-v<version>.zip`,
and the release workflow published only the sdist and the wheel. The archive
was therefore made by hand, and a fresh release could ship without it.

This script builds that archive from the tracked files, so the release lane
produces the same file name the page looks for::

    python tools/build_source_archive.py --out dist

The ZIP holds the tracked files only, under paths relative to the toolkit
root, which matches the checked-in `download/` archive layout. It skips the
archives themselves (`download/`, `dist-archive/`), so the archive never
contains a copy of itself, and it skips build output (`dist/`).
"""

from __future__ import annotations

import argparse
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_PREFIXES = ("download/", "dist-archive/", "dist/")


def tracked_files() -> list[str]:
    """Return the tracked paths under the toolkit root, minus the archives."""
    result = subprocess.run(
        ["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True
    )
    names = [name.decode("utf-8") for name in result.stdout.split(b"\0") if name]
    return [name for name in names if not name.startswith(SKIP_PREFIXES)]


def build(out_dir: Path) -> Path:
    """Write the archive for the version in VERSION and return its path."""
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    out_dir.mkdir(parents=True, exist_ok=True)
    archive_path = out_dir / f"pharma-ml-toolkit-v{version}.zip"
    names = tracked_files()
    if "VERSION" not in names:
        raise ValueError("the tracked file list has no VERSION; was this run outside the checkout?")
    with zipfile.ZipFile(archive_path, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in names:
            path = ROOT / name
            if not path.is_file():
                # A tracked file can be missing in a partial checkout; say so
                # instead of shipping an archive that looks complete.
                raise ValueError(f"tracked file is missing from the checkout: {name}")
            archive.write(path, name)
    print(f"wrote {archive_path} with {len(names)} tracked files (version {version})")
    return archive_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", default=str(ROOT / "dist"), help="output directory")
    args = parser.parse_args(argv)
    try:
        build(Path(args.out))
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"archive build failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
