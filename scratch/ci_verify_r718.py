#!/usr/bin/env python3
"""r718 — the deferred CI verification: the r717 push's own ci.yml #807
@ 5de26e15 was OBSERVED in-progress at the r717 close (the never-predict
rule — its verdict rides its own terminal, the next firing's verification).
This firing verifies it. The token is read fresh from the 600-mode
credential file via urllib (never on a command line, never printed)."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/.credentials/github_pat")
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

# 1) the deferred terminal: runs at the r717 push sha 5de26e15
rc, runs = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs?head_sha=5de26e15&per_page=10")
print("r717 push runs @5de26e15:", rc)
if runs:
    for run in runs.get("workflow_runs", []):
        print(f"  #{run['id']} {run['name']!r} event={run['event']} "
              f"status={run['status']} conclusion={run['conclusion']}")
else:
    print("  NO RUNS AT THIS SHA")

# 2) ci.yml on main context — where main stands now
rc2, latest = api("/repos/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml/runs?branch=main&per_page=3")
print("ci.yml on main (context):", rc2)
if latest:
    for run in latest.get("workflow_runs", []):
        print(f"  ci.yml #{run['run_number']} @ {run['head_sha'][:8]} "
              f"status={run['status']} conclusion={run['conclusion']}")
