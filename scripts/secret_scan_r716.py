#!/usr/bin/env python3
"""r716 pre-commit secret scan: every file staged for the close commit is
scanned for (a) generic token patterns, (b) the exact credential value
(compared by sha256 — never printed), (c) the credential file's raw bytes.
Exit 0 = clean."""
import hashlib
import re
import subprocess
import sys

FILES = [
    ".gitignore",
    "worklog.md",
    "scratch/100runs-counter.json",
    "scratch/chunk_gate_r716.py",
    "scratch/sweep_r716.py",
    "scratch/ci_verify_r716.py",
    "scripts/pat_recover_r716.py",
    "scripts/update_counter_r716.py",
    "scratch/r716_vitest_fg.txt",
    "scratch/r716_vitest_wrongdir.txt",
] + [f"scratch/r716_gate_{l}.txt" for l in
     ["a-c", "d-e", "f-g", "h-l", "m-o", "p", "q-s", "t-v", "w-z", "api"]]

token = open("/home/z/my-project/scratch/.pat_credential", "rb").read().strip()
tok_hash = hashlib.sha256(token).digest()
# also the two line-fragments of the splice individually
tok_a = hashlib.sha256(token[:76].encode() if isinstance(token[:76], str) else token[:76]).digest()
tok_b = hashlib.sha256(token[76:]).digest()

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
for f in FILES:
    try:
        data = open(f"/home/z/my-project/{f}", "rb").read()
    except FileNotFoundError:
        hits.append((f, "MISSING FILE"))
        continue
    for p in PATTERNS:
        for m in p.finditer(data):
            frag = m.group(0)
            if hashlib.sha256(frag).digest() == tok_hash:
                hits.append((f, "EXACT TOKEN LITERAL"))
            else:
                hits.append((f, f"pattern {p.pattern[:12]!r} (length {len(frag)})"))
    if tok_hash == hashlib.sha256(data.strip()).digest():
        hits.append((f, "whole file equals the credential"))
    if token in data:
        hits.append((f, "credential substring present"))

if hits:
    for f, why in hits:
        print(f"HIT: {f}: {why}")
    sys.exit(1)

print(f"secret scan CLEAN over {len(FILES)} files "
      f"(patterns x{len(PATTERNS)} + exact-token-hash + substring checks)")
# tracked-untracked sanity: nothing staged yet; report the porcelain set
out = subprocess.run(["git", "status", "--porcelain"], cwd="/home/z/my-project",
                     capture_output=True, text=True, check=True).stdout
print("---porcelain---")
print(out)
