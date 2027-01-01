#!/usr/bin/env python3
"""r719 recovery: secret-scan the files captured by the local-only ghost
commit 35cbfd3e (the bare-UUID rollback auto-commit) before any reset/restore
disposition. Scans every ghost-added path for (a) generic token patterns,
(b) the exact credential value (compared by sha256 — never printed),
(c) the credential's raw bytes as a substring. Exit 0 = CLEAN."""
import hashlib
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
CRED = ROOT / ".credentials" / "github_pat"

token = CRED.read_bytes().strip()
tok_hash = hashlib.sha256(token).digest()

# the ghost set = files tracked in the ghost but not in origin/main
out = subprocess.run(
    ["git", "-c", "core.quotepath=false", "diff", "--name-status",
     "origin/main", "35cbfd3e"],
    cwd=ROOT, capture_output=True, text=True, check=True).stdout
files = [line.split("\t", 1)[1].strip().strip('"') for line in out.splitlines()
         if line.startswith("A")]

PATTERNS = [
    re.compile(rb"ghp_[A-Za-z0-9]{20,}"),
    re.compile(rb"github_pat_[A-Za-z0-9_]{20,}"),
    re.compile(rb"gho_[A-Za-z0-9]{20,}"),
    re.compile(rb"ghs_[A-Za-z0-9]{20,}"),
    re.compile(rb"ghu_[A-Za-z0-9]{20,}"),
    re.compile(rb"ghr_[A-Za-z0-9]{20,}"),
    re.compile(rb"x-access-token:[^\s\"']{10,}"),
    re.compile(rb"Authorization:\s*Bearer\s+[A-Za-z0-9_\-]{20,}"),
]

hits = []
scanned = 0
for rel in files:
    p = ROOT / rel
    if p.is_dir():
        continue
    try:
        data = p.read_bytes()
    except FileNotFoundError:
        hits.append((rel, "MISSING ON DISK"))
        continue
    scanned += 1
    for pat in PATTERNS:
        for m in pat.finditer(data):
            frag = m.group(0)
            if hashlib.sha256(frag).digest() == tok_hash:
                hits.append((rel, "EXACT TOKEN LITERAL"))
            else:
                hits.append((rel, f"pattern {pat.pattern[:12]!r} len={len(frag)}"))
    if tok_hash == hashlib.sha256(data.strip()).digest():
        hits.append((rel, "whole file equals the credential"))
    if token in data:
        hits.append((rel, "credential substring present"))

if hits:
    for rel, why in hits:
        print(f"HIT: {rel}: {why}")
    sys.exit(1)

print(f"secret scan CLEAN over {scanned}/{len(files)} ghost-blob files "
      f"(patterns x{len(PATTERNS)} + exact-token-hash + substring checks)")
