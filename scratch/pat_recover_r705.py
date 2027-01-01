#!/usr/bin/env python3
"""Recover the GitHub PAT from upload/GitHub_token.txt (the 93-char spliced token),
store it in a 600-mode credential file, and validate it against the GitHub API.
The token is NEVER printed, logged, or echoed. Only validation status is reported."""
import os
import sys
import json
import urllib.request

SRC = os.path.expanduser("~/my-project/upload/GitHub_token.txt")
DST = os.path.expanduser("~/my-project/scratch/.pat_credential")

def main():
    with open(SRC, "r", encoding="utf-8") as f:
        tok = f.read().strip()
    if not tok or len(tok) != 93:
        print(f"[pat] FAIL: source length {len(tok)} != 93")
        return 1
    # store 600-mode
    fd = os.open(DST, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(tok)
    os.chmod(DST, 0o600)
    print(f"[pat] stored in {DST} (mode 600, {len(tok)} chars, never printed)")
    # validate via API
    req = urllib.request.Request(
        "https://api.github.com/user",
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.load(r)
            print(f"[pat] API validate: 200 OK, login={body.get('login')}")
    except urllib.error.HTTPError as e:
        print(f"[pat] API validate FAILED: HTTP {e.code}")
        os.remove(DST)
        return 1
    except Exception as e:
        print(f"[pat] API validate FAILED: {type(e).__name__}")
        os.remove(DST)
        return 1
    # check repo access (collaborator-level check on the toolkit repo)
    req2 = urllib.request.Request(
        "https://api.github.com/repos/MrMMA2004/pharma-ml-toolkit",
        headers={
            "Authorization": f"Bearer {tok}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "pharma-ml-toolkit-housekeeping",
        },
    )
    try:
        with urllib.request.urlopen(req2, timeout=30) as r:
            body = json.load(r)
            print(f"[pat] repo access OK: {body.get('full_name')} (default branch: {body.get('default_branch')})")
    except Exception as e:
        print(f"[pat] repo access FAILED: {type(e).__name__}")
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
