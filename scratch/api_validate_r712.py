#!/usr/bin/env python3
"""r712 — API-validate the stored credential without ever placing it on a
shell command line or printing it. Prints HTTP status + login + repo access
booleans only."""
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

rc, user = api("/user")
login = user.get("login") if user else None
print("GET /user ->", rc, "login:", login)

rc2, repo = api("/repos/MrMMA2004/pharma-ml-toolkit")
print("GET /repos/MrMMA2004/pharma-ml-toolkit ->", rc2,
      "full_name:", repo.get("full_name") if repo else None,
      "default_branch:", repo.get("default_branch") if repo else None)

rc3, ref = api("/repos/MrMMA2004/pharma-ml-toolkit/git/ref/heads/main")
sha = ref["object"]["sha"] if ref else None
print("GET main ref ->", rc3, "origin/main:", sha)

ok = rc == 200 and login == "MrMMA2004" and rc2 == 200 and rc3 == 200
print("API-VALIDATE:", "OK" if ok else "FAILED")
raise SystemExit(0 if ok else 1)
