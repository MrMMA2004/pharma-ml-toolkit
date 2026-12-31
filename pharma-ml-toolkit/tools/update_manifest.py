#!/usr/bin/env python3
"""Generate the auto-update channel's version manifest (latest.json).

r782 — brainstorm item 6's backend half. The Studio's opt-in update
check (``frontend/src/services/updateCheck.ts``) fetches exactly one
document: the ``latest.json`` release asset this tool emits. It reads
the release VERSION and a SHA256SUMS.txt-format digest list (the same
list the Windows release lane already uploads with every release) and
writes the manifest:

    {
      "schema": "pharmaml-update-manifest/1",
      "version": "1.2.314",
      "channel": "stable",
      "released": "2026-12-30",
      "notes_url": ".../releases/tag/v1.2.314",
      "downloads": {
        "windows_exe":  {"url": ..., "sha256": ..., "size_bytes": ...},
        "windows_msi":  {"url": ..., "sha256": ..., "size_bytes": ...},
        "source_zip":   {"url": ..., "sha256": ..., "size_bytes": ...}
      }
    }

The digests are READ from the sums file (never recomputed here — the
release lane already measured them on the artifacts it uploaded), and
sizes come from the same file's optional third column or from a
``--sizes`` JSON mapping; when neither is present the size fields stay
zero and the frontend renders without the byte count.

Usage (the release lane runs this after the assets land):

    python tools/update_manifest.py \\
        --sums build/SHA256SUMS.txt --out build/latest.json

Exit status: 0 with a valid manifest, 1 when a required installer
digest is missing or the version is not a dotted-number string.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
SCHEMA = "pharmaml-update-manifest/1"
RELEASES_BASE = f"https://github.com/{REPO}/releases"

ASSET_ROLES: dict[str, re.Pattern[str]] = {
    "windows_exe": re.compile(r"PharmaML_Studio_Setup_v[\d.]+\.exe$", re.IGNORECASE),
    "windows_msi": re.compile(r"PharmaML_Studio_v[\d.]+\.msi$", re.IGNORECASE),
    "source_zip": re.compile(r"pharma-ml-toolkit-v[\d.]+\.zip$", re.IGNORECASE),
}

VERSION_RE = re.compile(r"^\d+(?:\.\d+)*$")

SumsEntry = dict[str, object]


def parse_sums(path: Path) -> list[SumsEntry]:
    """Parse a SHA256SUMS.txt line into {sha256, name, size}.

    The Windows release lane's own format is ``<sha256>  <name>`` with
    two spaces; an optional third numeric column carries the size in
    bytes. Blank lines and comments are ignored.
    """
    entries: list[SumsEntry] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        if len(parts) < 2 or not re.fullmatch(r"[0-9a-fA-F]{64}", parts[0]):
            raise ValueError(f"malformed sums line: {raw!r}")
        name = parts[1].lstrip("*")
        size = int(parts[2]) if len(parts) >= 3 and parts[2].isdigit() else 0
        entries.append({"sha256": parts[0].lower(), "name": name, "size": size})
    return entries


def build_manifest(
    version: str,
    entries: list[SumsEntry],
    released: str | None,
    channel: str,
    sizes: dict[str, int] | None = None,
) -> dict[str, object]:
    if not VERSION_RE.match(version):
        raise ValueError(f"version is not a dotted-number string: {version!r}")
    tag = f"v{version}"
    manifest: dict[str, object] = {
        "schema": SCHEMA,
        "version": version,
        "channel": channel,
        "released": released,
        "notes_url": f"{RELEASES_BASE}/tag/{tag}",
        "downloads": {},
    }
    downloads: dict[str, dict[str, object]] = {}
    for role, pattern in ASSET_ROLES.items():
        for entry in entries:
            if not pattern.search(str(entry["name"])):
                continue
            size = int(entry.get("size") or 0)
            if sizes and str(entry["name"]) in sizes:
                size = int(sizes[str(entry["name"])])
            downloads[role] = {
                "url": f"{RELEASES_BASE}/download/{tag}/{entry['name']}",
                "sha256": entry["sha256"],
                "size_bytes": size,
            }
            break
    for required in ("windows_exe", "windows_msi"):
        if required not in downloads:
            raise ValueError(
                f"the sums list carries no {required} artifact; a manifest "
                "without the installers would make the channel useless"
            )
    manifest["downloads"] = downloads
    return manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sums", type=Path, required=True,
                        help="SHA256SUMS.txt-format digest list of the release assets")
    parser.add_argument("--out", type=Path, default=None,
                        help="output path (default: alongside the sums file)")
    parser.add_argument("--version", default=None,
                        help="the release version (default: the VERSION file)")
    parser.add_argument("--version-file", type=Path, default=Path("VERSION"))
    parser.add_argument("--released", default=None,
                        help="the release date (YYYY-MM-DD)")
    parser.add_argument("--channel", default="stable")
    parser.add_argument("--sizes", type=Path, default=None,
                        help="optional JSON mapping asset name to byte size")
    args = parser.parse_args(argv)

    version = args.version or args.version_file.read_text(encoding="utf-8").strip()
    sizes = None
    if args.sizes and args.sizes.is_file():
        sizes = {str(k): int(v) for k, v in json.loads(args.sizes.read_text(encoding="utf-8")).items()}
    try:
        entries = parse_sums(args.sums)
        manifest = build_manifest(version, entries, args.released, args.channel, sizes)
    except (ValueError, OSError) as exc:
        print(f"::error::{exc}", file=sys.stderr)
        return 1

    out = args.out or args.sums.parent / "latest.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    roles = ", ".join(sorted((manifest["downloads"] or {}).keys()))
    print(f"wrote {out} (version {version}; downloads: {roles})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
