#!/usr/bin/env python
"""Build ``examples/samples_manifest.json`` — the part23 §1.1 manifest.

The directive: "Include a manifest of shipped sample files with: Sample
ID, Relative path, File type, Size, SHA-256, Intended workflow."  This
tool walks the samples route's own curated catalog (the single source
of truth — the manifest never re-declares a file the catalog doesn't)
and records every entry's reality: the file's actual size and sha256,
its curated type and workflows.

The manifest ships in the frozen bundle (the spec's ``datas``) and the
catalog route validates the installed files against it at first access
— a corrupted or incomplete install becomes a per-file diagnostic
instead of a silently empty demo-data panel.

Run from the toolkit root:

    python tools/build_samples_manifest.py

Idempotent: re-running after a catalog or file change rewrites the
manifest to the current reality (the catalog guard in
``tests/api/test_samples_packaging.py`` fails red on drift, so a
changed sample file can never ride a release with a stale manifest).
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLKIT / "src"))

from pharmaml.api.routes.samples import _CATALOG, _samples_root  # noqa: E402


def build() -> dict:
    root = _samples_root()
    entries = []
    for entry in _CATALOG:
        path = root / str(entry["filename"])
        if not path.is_file():
            raise SystemExit(
                f"catalog entry {entry['id']!r} names a missing file: {path}"
            )
        data = path.read_bytes()
        entries.append({
            "sample_id": str(entry["id"]),
            "relative_path": str(entry["filename"]),
            "file_type": str(entry["file_type"]),
            "kind": str(entry["kind"]),
            "size_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "workflows": [str(w) for w in entry["workflows"]],
        })
    entries.sort(key=lambda e: e["sample_id"])
    return {
        "schema": "pharmaml-samples-manifest/1",
        "entries": entries,
        "note": (
            "Built by tools/build_samples_manifest.py from the samples "
            "route's curated catalog over examples/data. The catalog "
            "route validates every installed file against this "
            "manifest at first access (part23 §1.1)."
        ),
    }


def main() -> int:
    manifest = build()
    target = TOOLKIT / "examples" / "samples_manifest.json"
    target.write_text(
        json.dumps(manifest, indent=2, sort_keys=False) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {target} ({len(manifest['entries'])} entries)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
