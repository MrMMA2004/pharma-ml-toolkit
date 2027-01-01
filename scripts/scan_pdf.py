#!/usr/bin/env python3
"""Diagnostic scan of MASTER_PROMPT.pdf text: find token-ish lines without printing them."""
import re
import subprocess

PDF = "/home/z/my-project/upload/MASTER_PROMPT.pdf"

def shape(s: str) -> str:
    return re.sub(r"[A-Za-z]", "a", re.sub(r"[0-9]", "9", s))

for mode in (["-layout"], ["-raw"], []):
    txt = subprocess.run(["pdftotext", *mode, PDF, "-"],
                         capture_output=True, text=True).stdout
    lines = [ln.strip() for ln in txt.splitlines()]
    interesting = [(i, ln) for i, ln in enumerate(lines)
                   if len(ln) >= 28 and not ln.startswith("http")
                   and " " not in ln]
    print(f"=== mode={mode or ['default']} interesting(no-space,>=28): {len(interesting)}")
    for i, ln in interesting[:40]:
        print(f"  L{i} len={len(ln)} shape={shape(ln)[:60]}")
    # any line mentioning 'pat' (case-insens) — print masked surroundings only
    patish = [(i, ln) for i, ln in enumerate(lines)
              if re.search(r"pat", ln, re.I)]
    print(f"  lines containing 'pat': {len(patish)}")
    for i, ln in patish[:12]:
        masked = re.sub(r"[A-Za-z0-9_]{25,}", lambda m: f"<{len(m.group(0))}chars:{shape(m.group(0))[:20]}>", ln)
        print(f"  L{i}: {masked[:150]}")
