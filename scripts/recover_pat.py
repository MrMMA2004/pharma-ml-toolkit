#!/usr/bin/env python3
"""Recover the 93-char GitHub fine-grained PAT from upload/ (PDF two-line splice).

The token is written only to a 600-mode credential file; nothing is printed
except the source file, length and a sha256 prefix.
"""
import glob
import hashlib
import os
import re
import subprocess
import sys

UPLOAD = "/home/z/my-project/upload"
CRED_DIR = os.path.expanduser("~/.pharmaml")
CRED_FILE = os.path.join(CRED_DIR, "gh-pat")
TOKEN_RE = re.compile(r"^[A-Za-z0-9_]{82}$")
PREFIX = "github_pat_"
LEN = len(PREFIX) + 82  # 93


def extract_text(path: str) -> str:
    if path.lower().endswith(".pdf"):
        try:
            out = subprocess.run(
                ["pdftotext", "-layout", path, "-"],
                capture_output=True, text=True, timeout=180,
            )
            if out.returncode == 0 and out.stdout.strip():
                return out.stdout
        except Exception:
            pass
        try:
            from pypdf import PdfReader

            return "\n".join((p.extract_text() or "") for p in PdfReader(path).pages)
        except Exception:
            return ""
    try:
        with open(path, "r", errors="ignore") as fh:
            return fh.read()
    except Exception:
        return ""


def harvest(text: str, source: str, found: dict) -> None:
    lines = [ln.rstrip() for ln in text.splitlines()]
    # single line
    for ln in lines:
        idx = ln.find(PREFIX)
        if idx >= 0:
            cand = ln[idx : idx + LEN]
            if len(cand) == LEN and TOKEN_RE.match(cand[len(PREFIX):]):
                found.setdefault(cand, source)
    # two-line splice
    for i in range(len(lines) - 1):
        for a, b in ((lines[i], lines[i + 1]), (lines[i].strip(), lines[i + 1].strip())):
            s = a + b
            idx = s.find(PREFIX)
            if idx < 0:
                continue
            cand = s[idx : idx + LEN]
            if len(cand) == LEN and TOKEN_RE.match(cand[len(PREFIX):]):
                found.setdefault(cand, source + " (splice)")


def main() -> int:
    found: dict = {}
    for path in sorted(glob.glob(os.path.join(UPLOAD, "*"))):
        if not os.path.isfile(path):
            continue
        harvest(extract_text(path), os.path.basename(path), found)

    existing = None
    if os.path.exists(CRED_FILE):
        with open(CRED_FILE, encoding="utf-8") as fh:
            existing = fh.read().strip()

    os.makedirs(CRED_DIR, mode=0o700, exist_ok=True)
    os.chmod(CRED_DIR, 0o700)

    if not found:
        if existing:
            print(f"no new PAT found in upload/; keeping existing credential ({len(existing)} chars)")
            return 0
        print("no 93-char PAT recovered from upload/")
        return 1

    print(f"candidates recovered: {len(found)}")
    for tok, source in found.items():
        os.chmod(CRED_FILE, 0o600) if False else None
        with open(CRED_FILE, "w", encoding="utf-8") as fh:
            fh.write(tok + "\n")
        os.chmod(CRED_FILE, 0o600)
        digest = hashlib.sha256(tok.encode()).hexdigest()[:12]
        print(f"stored from: {source}  len={len(tok)}  sha256[:12]={digest}")
        if existing:
            print("same as stored credential" if tok == existing else "DIFFERS from previously stored credential")
        return 0  # first candidate wins
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
