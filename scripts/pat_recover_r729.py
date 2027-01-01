#!/usr/bin/env python3
"""r729 — recover the PAT from upload/GitHub_token.txt (the r705 standing
lane), validate the shape, cross-check against the MASTER_PROMPT PDF splice
when a PDF exists, and store it in the 600-mode scratch/.pat_credential.
Prints lengths and MATCH/DIFFER only — the secret is never printed."""
import re
import subprocess
from pathlib import Path

CRED = Path("/home/z/my-project/scratch/.pat_credential")
TOKTXT = Path("/home/z/my-project/upload/GitHub_token.txt")
PDF = Path("/home/z/my-project/upload/MASTER_PROMPT.pdf")

tok = TOKTXT.read_text().strip()
if not re.fullmatch(r"(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]+", tok):
    print("TOKEN-SHAPE: UNRECOGNIZED — not storing")
    raise SystemExit(1)
print("GitHub_token.txt len:", len(tok))

pdf_ok = None
if PDF.exists():
    txt = subprocess.run(["pdftotext", "-layout", str(PDF), "-"],
                         capture_output=True, text=True, check=True).stdout
    lines = [ln.rstrip("\n") for ln in txt.splitlines()]
    for i, a in enumerate(lines):
        a_t = a.strip()
        if not re.fullmatch(r"[A-Za-z0-9_\-]+", a_t) or len(a_t) < 60:
            continue
        for j in (i + 1, i + 2):
            if j >= len(lines):
                break
            b_t = lines[j].strip()
            if re.fullmatch(r"[A-Za-z0-9_\-]+", b_t) and len(a_t) + len(b_t) == 93:
                pdf_ok = (a_t + b_t) == tok
                print(f"pdf splice at lines {i+1}+{j+1}: "
                      f"{'MATCH' if pdf_ok else 'DIFFER'} vs token file")
                break
        if pdf_ok is not None:
            break
    if pdf_ok is None:
        print("pdf splice: NOT FOUND in PDF (token file stands alone)")
else:
    print("pdf splice: no MASTER_PROMPT.pdf in upload/ (token file stands alone)")

if pdf_ok is False:
    print("SPLICE-VERIFY: DIFFER — not storing")
    raise SystemExit(1)

CRED.write_text(tok + "\n")
CRED.chmod(0o600)
st = CRED.stat()
print(f"stored -> scratch/.pat_credential (mode {oct(st.st_mode & 0o777)}, "
      f"{len(tok)} chars)")
