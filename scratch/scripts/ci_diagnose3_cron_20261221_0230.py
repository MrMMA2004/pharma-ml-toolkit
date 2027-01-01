#!/usr/bin/env python3
"""Fetch the tail of each failed job's log for run 50661312060 (bbb70e1f):
GitHub page / Generative SA / Studio frontend. Token in header only."""
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_opener = urllib.request.build_opener(NoRedirect)


def api_json(path):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": "hk", "Accept": "application/vnd.github+json"})
    with _opener.open(req, timeout=60) as r:
        import json
        return r.status, json.loads(r.read().decode())


def log_tail(job_id, n=40):
    req = urllib.request.Request(
        f"https://api.github.com/repos/MrMMA2004/pharma-ml-toolkit/actions/jobs/{job_id}/logs",
        headers={"Authorization": f"Bearer {token}", "User-Agent": "hk"})
    try:
        with _opener.open(req, timeout=120) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 307):
            loc = e.headers.get("Location")
            req2 = urllib.request.Request(loc, headers={"User-Agent": "hk"})
            with urllib.request.urlopen(req2, timeout=120) as r2:
                return r2.status, r2.read().decode("utf-8", "replace")
        return e.code, ""


rc, jobs = api_json("/repos/MrMMA2004/pharma-ml-toolkit/actions/runs/50661312060/jobs?per_page=30")
for j in jobs.get("jobs", []):
    if j["conclusion"] == "failure" and j["name"] != "Python 3.12":
        print(f"\n===== {j['name']} (job {j['id']}) =====")
        s, log = log_tail(j["id"])
        print(f"log -> {s} ({len(log)} bytes)")
        if log:
            # error context: last lines mentioning error/fail/assert plus 5 lines
            lines = log.splitlines()
            idxs = [i for i, ln in enumerate(lines) if "##[error]" in ln or "FAILED" in ln or "Error:" in ln]
            shown = set()
            for i in idxs[-8:]:
                for k in range(max(0, i - 2), min(len(lines), i + 4)):
                    shown.add(k)
            for k in sorted(shown):
                print(f"  {lines[k][:190]}")
