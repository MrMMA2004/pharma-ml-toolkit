#!/usr/bin/env python3
"""Housekeeping PAT restore: splice from PDF or reuse upload/GitHub_token.txt,
store ONLY in scratch/.pat_credential (mode 600), validate against GitHub API.
Never prints the token."""
import os
import stat
import sys
import json
import urllib.request

ROOT = os.path.expanduser("~/my-project")
CRED = os.path.join(ROOT, "scratch", ".pat_credential")
TOKEN_FILE = os.path.join(ROOT, "upload", "GitHub_token.txt")
PDF = os.path.join(ROOT, "upload", "MASTER_PROMPT.pdf")


def splice_from_pdf():
    """Two-line splice: the token is split across two text lines in the PDF."""
    try:
        import subprocess
        out = subprocess.run(["pdftotext", PDF, "-"], capture_output=True,
                             text=True, timeout=60)
        if out.returncode != 0:
            return None
        text = out.stdout
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        for i, ln in enumerate(lines):
            if (ln.startswith("ghp_") or ln.startswith("github_pat_")) and len(ln) < 93:
                if i + 1 < len(lines):
                    cand = ln + lines[i + 1]
                    if len(cand) == 93 and cand[4:].isalnum() is not False:
                        return cand
        for ln in lines:
            if len(ln) == 93 and (ln.startswith("ghp_") or ln.startswith("github_pat_")):
                return ln
    except Exception:
        return None
    return None


def main():
    token = None
    src = None
    # 1) try the existing token file (93 bytes, previously recovered)
    if os.path.exists(TOKEN_FILE):
        t = open(TOKEN_FILE).read().strip()
        if len(t) == 93 and (t.startswith("ghp_") or t.startswith("github_pat_")):
            token, src = t, "upload/GitHub_token.txt"
    # 2) fall back to the PDF splice
    if token is None:
        token = splice_from_pdf()
        src = "upload/MASTER_PROMPT.pdf splice"
    if token is None:
        print("PAT RECOVERY FAILED: no usable token")
        return 1
    # 3) validate against GitHub API (no token echo)
    req = urllib.request.Request(
        "https://api.github.com/user",
        headers={"Authorization": f"token {token}",
                 "User-Agent": "pharma-ml-hk"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            login = json.loads(r.read()).get("login")
    except Exception as e:
        print(f"TOKEN VALIDATION FAILED (src={src}): {type(e).__name__}")
        return 1
    # 4) write credential file, mode 600
    os.makedirs(os.path.dirname(CRED), exist_ok=True)
    with open(CRED, "w") as f:
        f.write(token + "\n")
    os.chmod(CRED, stat.S_IRUSR | stat.S_IWUSR)
    st = os.stat(CRED)
    print(f"PAT ok (src={src}, github login={login}), "
          f"cred file {CRED} mode={stat.filemode(st.st_mode)}")
    # hygiene: the upload copy must not stay world-writable
    if os.path.exists(TOKEN_FILE):
        os.chmod(TOKEN_FILE, stat.S_IRUSR | stat.S_IWUSR)
        print(f"tightened {TOKEN_FILE} to 600")
    return 0


if __name__ == "__main__":
    sys.exit(main())
