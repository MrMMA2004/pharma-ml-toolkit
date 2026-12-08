#!/usr/bin/env python3
"""Recover the 93-char PAT from upload/MASTER_PROMPT.pdf (two-line splice).

Safety: never prints the token or any fragment; writes directly to the
600-mode credential file and reports only shape diagnostics.
"""
import os
import re
import subprocess
import sys

PDF = "/home/z/my-project/upload/MASTER_PROMPT.pdf"
OUT = "/home/z/my-project/.credentials/github_pat"

txt = subprocess.run(
    ["pdftotext", "-layout", PDF, "-"], capture_output=True, text=True
).stdout

lines = [ln.rstrip("\n") for ln in txt.splitlines()]
TOKEN_RE = re.compile(r"^[A-Za-z0-9_]{40,}$")
CHARSET_RE = re.compile(r"^[A-Za-z0-9_]+$")

# Diagnostics only: index, length, 10-char shape prefix class
def shape(s: str) -> str:
    return re.sub(r"[A-Za-z]", "a", re.sub(r"[0-9]", "9", s))[:12]

print(f"candidate lines: {sum(1 for ln in lines if TOKEN_RE.match(ln.strip()))}")
for i, ln in enumerate(lines):
    s = ln.strip()
    if s.startswith("github_pat_"):
        print(f"  prefix line {i}: len={len(s)} shape={shape(s)}")

spliced = None
# Primary ritual shape: prefix line (github_pat_ + part1) + continuation line
# on the next 1-3 lines, total exactly 93, github_pat_ prefix, valid charset.
for i, ln in enumerate(lines):
    s1 = ln.strip()
    if not (s1.startswith("github_pat_") and CHARSET_RE.match(s1)):
        continue
    for off in range(1, 4):
        if i + off >= len(lines):
            break
        s2 = lines[i + off].strip()
        if not s2 or not CHARSET_RE.match(s2):
            continue
        joined = s1 + s2
        print(f"  try {i}+{i+off}: {len(s1)}+{len(s2)}={len(joined)}")
        if len(joined) == 93 and joined.startswith("github_pat_"):
            spliced = joined
            print(f"splice: lines {i}+{i+off} -> len={len(joined)} prefix-ok")
            break
    if spliced:
        break

if spliced is None:
    # fallback: a single 93-char line
    for s in (ln.strip() for ln in lines):
        if len(s) == 93 and s.startswith("github_pat_"):
            spliced = s
            print("single-line token found")
            break

if spliced is None:
    print("FAILED: no valid 93-char github_pat_ token found")
    sys.exit(1)

# Final validation: charset, length, underscore positions (github_pat_11 chars)
assert len(spliced) == 93
assert re.fullmatch(r"github_pat_[A-Za-z0-9_]{82}", spliced)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    f.write(spliced + "\n")
os.chmod(OUT, 0o600)

st = os.stat(OUT)
print(f"written: {OUT} mode={oct(st.st_mode & 0o777)} bytes={st.st_size} (incl. newline)")
print("OK")
