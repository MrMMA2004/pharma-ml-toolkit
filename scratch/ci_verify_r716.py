#!/usr/bin/env python3
"""r716 — verify CI at the r715 terminal 559f61a9 (the never-predict rule:
the push's CI recorded at close, never predicted). Prints run id, status,
conclusion only. The token is read fresh from the 600-mode credential file
via urllib (never on a command line)."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()

def api(path):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, None

SHA = "559f61a9bd9baa1b1022d813a7fbe683649d3957"
rc, runs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha={SHA}&per_page=10")
print("runs query:", rc)
if runs:
    for run in runs.get("workflow_runs", []):
        print(f"  #{run['id']} {run['name']!r} event={run['event']} "
              f"status={run['status']} conclusion={run['conclusion']}")
else:
    print("  NO RUNS AT THIS SHA")

rc2, latest = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml/runs?branch=main&per_page=3")
print("ci.yml on main (context):", rc2)
if latest:
    for run in latest.get("workflow_runs", []):
        print(f"  ci.yml #{run['run_number']} @ {run['head_sha'][:8]} "
              f"status={run['status']} conclusion={run['conclusion']}")
