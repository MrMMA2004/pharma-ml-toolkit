#!/usr/bin/env python
"""r759 probe: the Windows Release + CI lane verdicts on the v1.2.307 tag
(authenticated, the token read into memory at runtime from the 600-mode
credential file -- never printed, never in argv, never in a URL)."""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
CRED = Path("/home/z/my-project/scratch/.pat_credential")


def api(path: str) -> dict:
    tok = CRED.read_text(encoding="utf-8").strip()
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"token {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-r759-probe",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def main() -> int:
    rc = 0
    for wf in ("windows-release.yml", "ci.yml"):
        try:
            d = api(f"/repos/{REPO}/actions/workflows/{wf}/runs?per_page=4")
        except Exception as exc:
            print(f"{wf}: probe error {exc!r}")
            rc = 1
            continue
        print(f"== {wf} (total {d.get('total_count')}) ==")
        for run in d.get("workflow_runs", []):
            print(
                f"  {run['id']} | {run['head_sha'][:8]} | {run['status']} | "
                f"{run['conclusion']} | {run['created_at']} | {run['event']} | "
                f"{run['display_title'][:40]}"
            )
    rel = api(f"/repos/{REPO}/releases/tags/v1.2.307")
    names = [(a["name"], a["size"]) for a in rel.get("assets", [])]
    print("== release v1.2.307 assets ==")
    for name, size in names:
        print(f"  {name} {size} B")
    exe = [n for n, _ in names if n.endswith((".exe", ".msi"))]
    print(f"exe/msi present: {bool(exe)} -> {exe}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
