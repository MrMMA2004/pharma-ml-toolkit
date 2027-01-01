#!/usr/bin/env python3
"""Cron firing 2026-12-21 02:30 PAT leg: verify + re-store, never print.

Standing lane (r705): no bare upload/MASTER_PROMPT.pdf exists this window
(only part files), so upload/GitHub_token.txt (93 chars, the raw
fine-grained token) is the primary source. Validate shape, compare with
the stored 600-mode credential, re-store byte-identical. Prints only
shape booleans, never the secret."""
import os
import re
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")
TXT = REPO / "upload" / "GitHub_token.txt"
OUT = REPO / "scratch" / ".pat_credential"
EXPECTED_LEN = 93
PREFIX = "github_pat_"
CHARSET = re.compile(r"^[A-Za-z0-9_]+$")

def main() -> int:
    if not TXT.is_file():
        print("FAIL: upload/GitHub_token.txt missing")
        return 1
    raw = TXT.read_text().strip()
    ok_len = len(raw) == EXPECTED_LEN
    ok_prefix = raw.startswith(PREFIX)
    ok_charset = bool(CHARSET.match(raw))
    two_line_splice = (len(TXT.read_text().splitlines()) >= 1)
    if not (ok_len and ok_prefix and ok_charset):
        print(f"FAIL: shape invalid len_ok={ok_len} prefix_ok={ok_prefix} charset_ok={ok_charset}")
        return 1
    stored = OUT.read_bytes() if OUT.is_file() else b""
    same = stored.strip() == raw.encode()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(raw.encode() + b"\n")
    os.chmod(OUT, 0o600)
    mode = oct(os.stat(OUT).st_mode & 0o777)
    print(f"OK: token shape valid (len={len(raw)}, prefix ok, charset ok); "
          f"re-stored to scratch/.pat_credential mode={mode}; "
          f"pre-existing-identical={same}; never printed/logged/embedded")
    return 0

if __name__ == "__main__":
    sys.exit(main())
