#!/usr/bin/env python
"""r760 probe: dispatch the Windows Install Smoke on the published
v1.2.307 assets (workflow_dispatch; the token read in-memory from the
600-mode credential file -- never printed, never in argv/URL/logs)."""
from __future__ import annotations

import json
import sys
import urllib.request
import urllib.error
from pathlib import Path

REPO = "MrMMA2004/pharma-ml-toolkit"
CRED = Path("/home/z/my-project/scratch/.pat_credential")


def api(path: str, method: str = "GET", payload: dict | None = None) -> dict | str:
    tok = CRED.read_text(encoding="utf-8").strip()
    data = json.dumps(payload).encode("utf-8") if payload else None
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"token {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharmaml-r760-probe",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read().decode("utf-8", errors="replace")
            return body if (not body or body.strip() == "") else json.loads(body)
    except urllib.error.HTTPError as exc:
        return {"http_error": exc.code, "message": exc.read().decode("utf-8", "replace")[:300]}


def main() -> int:
    d = api(f"/repos/{REPO}/actions/workflows/windows-install-smoke.yml")
    if isinstance(d, dict) and "http_error" in d:
        print("workflow lookup:", d)
        return 1
    print("workflow:", d.get("name"), "| state:", d.get("state"), "| id:", d.get("id"))
    r = api(
        f"/repos/{REPO}/actions/workflows/windows-install-smoke.yml/dispatches",
        method="POST",
        payload={"ref": "main"},
    )
    print("dispatch:", r)
    if isinstance(r, dict) and "http_error" in r:
        return 1
    print("dispatch accepted (204 expected)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
