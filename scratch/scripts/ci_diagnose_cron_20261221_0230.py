#!/usr/bin/env python3
"""Diagnose the CI failure on the recent tips: fetch the failed run's jobs
and the failed step names. Token in header only."""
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


RUN = 50661312060  # CI failure @ bbb70e1f (the newest completed failure)
rc, jobs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs/{RUN}/jobs?per_page=30")
print(f"jobs of run {RUN} -> {rc}")
if jobs:
    for j in jobs.get("jobs", []):
        mark = "FAIL" if j["conclusion"] not in ("success", "skipped", None) else j["conclusion"]
        print(f"  [{j['name'][:52]}] {j['status']} -> {j['conclusion']}")
        if j["conclusion"] not in ("success", "skipped", None):
            for s in j.get("steps", []):
                if s["conclusion"] not in ("success", "skipped", None):
                    print(f"      step FAIL: {s['name'][:70]}")
