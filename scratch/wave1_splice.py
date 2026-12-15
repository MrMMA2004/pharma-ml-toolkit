#!/usr/bin/env python3
"""wave1 splice — insert the staged key-appends (r562-r576) into the
existing dictionary branches of en.ts / fa.ts. Read-only check first
(--check), then the real splice. Every insert is brace-balanced by
locating the branch's closing '},' via a depth counter; the staged key
lines are inserted verbatim on their own lines before the closer."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
EN = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/en.ts"
FA = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts"
STAGE = ROOT / "scratch"

LANES = [f"wave1_r{n}" for n in range(562, 577)]


def parse_staged(path: Path) -> dict[str, list[str]]:
    """Parse '# branch: <name>' headers + the key lines that follow."""
    out: dict[str, list[str]] = {}
    branch = None
    for line in path.read_text().splitlines():
        m = re.match(r"^#\s*branch:\s*([a-zA-Z0-9_]+)", line)
        if m:
            branch = m.group(1)
            out.setdefault(branch, [])
            continue
        if branch and re.match(r"^\s+[a-zA-Z0-9_]+:", line):
            out[branch].append(line)
    return out


def branch_span(text: str, branch: str) -> tuple[int, int] | None:
    """Find '  <branch>: {' and its matching close (the line index of the
    closer '  },' line), by brace depth counting from the opener."""
    opener = re.compile(r"^  " + re.escape(branch) + r": \{$")
    lines = text.splitlines(keepends=True)
    for i, line in enumerate(lines):
        if opener.match(line.rstrip("\n")):
            depth = 0
            for j in range(i, len(lines)):
                depth += lines[j].count("{") - lines[j].count("}")
                if depth == 0:
                    return (i, j)
    return None


def splice_file(dict_path: Path, staged: dict[str, list[str]], label: str) -> int:
    text = dict_path.read_text()
    lines = text.splitlines(keepends=True)
    inserts: list[tuple[int, list[str]]] = []
    for branch, keys in staged.items():
        span = branch_span(text, branch)
        if span is None:
            raise SystemExit(f"FATAL: branch {branch} not found in {label}")
        _, close = span
        closer = lines[close]
        if closer.strip() != "},":
            raise SystemExit(f"FATAL: branch {branch} closer malformed in {label}")
        # insertion point: just before the closer line
        inserts.append((close, keys))
    # apply bottom-up so earlier indices stay valid
    for close, keys in sorted(inserts, key=lambda x: -x[0]):
        block = [f"{k}\n" for k in keys]
        lines[close:close] = block
    dict_path.write_text("".join(lines))
    return len(inserts)


def main() -> int:
    do_write = "--write" in sys.argv
    en_staged: dict[str, list[str]] = {}
    fa_staged: dict[str, list[str]] = {}
    for lane in LANES:
        d = STAGE / lane
        if not d.is_dir():
            raise SystemExit(f"FATAL: staging dir missing: {d}")
        for branch, keys in parse_staged(d / "en_keys.txt").items():
            en_staged.setdefault(branch, []).extend(keys)
        for branch, keys in parse_staged(d / "fa_keys.txt").items():
            fa_staged.setdefault(branch, []).extend(keys)
    # inventories must match key-for-key
    en_keys = {b: [re.match(r"^\s*([a-zA-Z0-9_]+):", k).group(1) for k in ks] for b, ks in en_staged.items()}
    fa_keys = {b: [re.match(r"^\s*([a-zA-Z0-9_]+):", k).group(1) for k in ks] for b, ks in fa_staged.items()}
    for b in en_keys:
        if en_keys[b] != fa_keys.get(b, []):
            raise SystemExit(f"FATAL: en/fa key inventory mismatch on {b}")
    total = sum(len(v) for v in en_keys.values())
    print(f"staged branches: {len(en_keys)}, total keys: {total}")
    for b in sorted(en_keys):
        print(f"  {b}: +{len(en_keys[b])}")
    # duplicate-key check against the live dictionaries
    for dict_path, staged_keys, label in ((EN, en_keys, "en.ts"), (FA, fa_keys, "fa.ts")):
        text = dict_path.read_text()
        for b, ks in staged_keys.items():
            span = branch_span(text, b)
            if span is None:
                raise SystemExit(f"FATAL: {b} missing in {label}")
            body = "".join(text.splitlines(keepends=True)[span[0]:span[1]])
            for k in ks:
                if re.search(r"^\s+" + re.escape(k) + r":", body, re.M):
                    raise SystemExit(f"FATAL: duplicate key {b}.{k} in {label}")
    if not do_write:
        print("CHECK OK (dry run — no write)")
        return 0
    ne = splice_file(EN, en_staged, "en.ts")
    nf = splice_file(FA, fa_staged, "fa.ts")
    print(f"spliced: en.ts {ne} branches, fa.ts {nf} branches")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
