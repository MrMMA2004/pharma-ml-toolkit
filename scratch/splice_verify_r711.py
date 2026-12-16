#!/usr/bin/env python3
"""r711 — verify the standing credential against the upload/MASTER_PROMPT.pdf
two-line splice (76+17 = 93), the r710/r733 drill. Prints MATCH/DIFFER and
lengths only — the secret is never printed, logged, or echoed."""
import re
import subprocess
from pathlib import Path

PDF = Path("/home/z/my-project/upload/MASTER_PROMPT.pdf")
CRED = Path("/home/z/my-project/scratch/.pat_credential")
TOKTXT = Path("/home/z/my-project/upload/GitHub_token.txt")

txt = subprocess.run(["pdftotext", "-layout", str(PDF), "-"],
                     capture_output=True, text=True, check=True).stdout
lines = [ln.rstrip("\n") for ln in txt.splitlines()]

# find the two-line splice: a token-shaped line followed by a short token-shaped
# line whose concatenation is exactly 93 chars (the 76+17 shape)
splice = None
for i, a in enumerate(lines):
    a_t = a.strip()
    if not re.fullmatch(r"[A-Za-z0-9_\-]+", a_t) or len(a_t) < 60:
        continue
    for j in (i + 1, i + 2):
        if j >= len(lines):
            break
        b_t = lines[j].strip()
        if not re.fullmatch(r"[A-Za-z0-9_\-]+", b_t) or len(b_t) < 10:
            continue
        if len(a_t) + len(b_t) == 93:
            splice = a_t + b_t
            print(f"splice found: lines {i+1}+{j+1}, "
                  f"{len(a_t)}+{len(b_t)}=93 chars")
            break
    if splice:
        break

if not splice:
    print("NO 93-char two-line splice found in the PDF")
    raise SystemExit(1)

stored = CRED.read_text().strip()
toktxt = TOKTXT.read_text().strip()
print("stored credential len:", len(stored))
print("GitHub_token.txt len:", len(toktxt))
print("pdf splice == stored credential:", splice == stored)
print("pdf splice == GitHub_token.txt:", splice == toktxt)
ok = (splice == stored == toktxt)
print("SPLICE-VERIFY:", "MATCH" if ok else "DIFFER")
raise SystemExit(0 if ok else 1)
