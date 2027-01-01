#!/usr/bin/env python3
"""r718 — fetch the failing CI jobs' logs for run 50193692748 (#808) and
print the error region. Token from the 600-mode credential file."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/.credentials/github_pat")
token = CRED.read_text().strip()
RUN = 50193692748

def api(path, raw=False):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        })
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            data = r.read()
            return r.status, (data if raw else json.loads(data.decode()))
    except urllib.error.HTTPError as e:
        return e.code, None

rc, jobs = api(f"/repos/MrMMA2004/pharma-ml-toolkit/actions/runs/{RUN}/jobs?per_page=50")
fail = [j for j in jobs.get("jobs", []) if j["conclusion"] == "failure"]
for job in fail:
    print(f"=== {job['name']} (id {job['id']}) ===")
    rc2, log = api(
        f"/repos/MrMMA2004/pharma-ml-toolkit/actions/jobs/{job['id']}/logs",
        raw=True)
    print(f"log fetch: {rc2}, bytes={len(log) if log else 0}")
    if log:
        text = log.decode("utf-8", "replace")
        lines = text.splitlines()
        # print lines around errors: grep for error markers
        keep = []
        for i, ln in enumerate(lines):
            if ("error" in ln.lower() and ("TS" in ln or "Error:" in ln or "error" in ln.lower())
                    or ln.startswith("##[error]")):
                keep.append((i, ln))
        for i, ln in keep[:40]:
            print(f"  L{i}: {ln[:300]}")
        print("  --- tail 15 ---")
        for ln in lines[-15:]:
            print(f"  {ln[:300]}")
