#!/usr/bin/env python3
"""Fetch the failed Python 3.12 lint job log (no Accept override; urllib
follows the 302). Print only the failing lint lines. Token in header only."""
import json
import urllib.request
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
token = CRED.read_text().strip()
JOB = 156324506398


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # stop the follow; raise HTTPError with the 302


_opener = urllib.request.build_opener(NoRedirect)


def fetch(url):
    # First hop with auth; then follow the 302 WITHOUT the auth header
    # (GitHub logs redirect to an Azure blob whose signature breaks if
    # the Authorization header is forwarded).
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {token}",
        "User-Agent": "pharma-ml-toolkit-housekeeping",
    })
    try:
        with _opener.open(req, timeout=120) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 307):
            loc = e.headers.get("Location")
            print(f"  {e.code} -> {loc[:80]}...")
            req2 = urllib.request.Request(loc, headers={"User-Agent": "pharma-ml-toolkit-housekeeping"})
            with urllib.request.urlopen(req2, timeout=120) as r2:
                return r2.status, r2.read().decode("utf-8", "replace")
        body = e.read() or b""
        return e.code, body.decode("utf-8", "replace")[:200]


rc, log = fetch(f"https://api.github.com/repos/MrMMA2004/pharma-ml-toolkit/actions/jobs/{JOB}/logs")
print(f"log fetch -> {rc} ({len(log)} bytes)")
if log:
    lines = log.splitlines()
    # print the whole ruff block: from 'Run ruff check' to 'Found N error'
    start = None
    for i, ln in enumerate(lines):
        if "Run ruff check" in ln:
            start = i
        if start is not None and i >= start:
            print(f"  {ln[:200]}")
        if start is not None and "Found" in ln and "error" in ln:
            break
