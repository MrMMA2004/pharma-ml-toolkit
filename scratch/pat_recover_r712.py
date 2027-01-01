#!/usr/bin/env python3
"""r712 — recover the PAT from the upload/MASTER_PROMPT.pdf two-line splice
(76+17 = 93), cross-check against upload/GitHub_token.txt (the r705 standing
lane), store it in the 600-mode scratch/.pat_credential. Prints lengths and
MATCH/DIFFER only — the secret is never printed, logged, or echoed."""
import re
import subprocess
from pathlib import Path

PDF = Path("/home/z/my-project/upload/MASTER_PROMPT.pdf")
CRED = Path("/home/z/my-project/scratch/.pat_credential")
TOKTXT = Path("/home/z/my-project/upload/GitHub_token.txt")

txt = subprocess.run(["pdftotext", "-layout", str(PDF), "-"],
                     capture_output=True, text=True, check=True).stdout
lines = [ln.rstrip("\n") for ln in txt.splitlines()]

splice = None
splice_at = None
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
            splice_at = (i + 1, j + 1, len(a_t), len(b_t))
            break
    if splice:
        break

if not splice:
    print("NO 93-char two-line splice found in the PDF")
    raise SystemExit(1)

print(f"splice found: pdf lines {splice_at[0]}+{splice_at[1]}, "
      f"{splice_at[2]}+{splice_at[3]}=93 chars")
toktxt = TOKTXT.read_text().strip()
print("pdf splice len:", len(splice))
print("GitHub_token.txt len:", len(toktxt))
print("pdf splice == GitHub_token.txt:", splice == toktxt)
if splice != toktxt:
    print("SPLICE-VERIFY: DIFFER — not storing")
    raise SystemExit(1)

CRED.write_text(splice + "\n")
CRED.chmod(0o600)
st = CRED.stat()
print(f"stored -> scratch/.pat_credential (mode {oct(st.st_mode & 0o777)}, "
      f"{len(splice)} chars)")
print("SPLICE-VERIFY: MATCH")
