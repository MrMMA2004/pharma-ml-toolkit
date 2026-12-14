#!/usr/bin/env python3
"""wave3 splice — insert the staged key-appends (r583-r588) into the
existing dictionary branches of en.ts / fa.ts. Same convention as
wave1_splice.py: '# branch: <name>' headers + key lines; empty lanes
(verification-only rounds, branch NONE or zero keys) are skipped."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
EN = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/en.ts"
FA = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts"
STAGE = ROOT / "scratch"

LANES = [f"wave3_r{n}" for n in range(583, 589)]


def parse_staged(path: Path) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    branch: list[str] | None = None
    lines = path.read_text().splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        m = re.match(r"^#\s*branch(?:es)?:\s*(.*)$", line)
        if m:
            rest = re.split(r" — |\(wave", m.group(1))[0]
            names = [n.strip() for n in rest.split("/")]
            names = [n for n in names if n and re.fullmatch(r"[a-zA-Z0-9_]+", n)]
            branch = names if names else None
            i += 1
            continue
        if branch and re.match(r"^\s+[a-zA-Z0-9_]+:", line):
            collected = [line]
            if line.rstrip().endswith("{"):
                depth = line.count("{") - line.count("}")
                j = i + 1
                while j < len(lines) and depth > 0:
                    collected.append(lines[j])
                    depth += lines[j].count("{") - lines[j].count("}")
                    j += 1
                i = j
            else:
                i += 1
            for b in branch:
                out.setdefault(b, [])
                out[b].extend(collected)
            continue
        i += 1
    return out


def branch_span(text: str, branch: str) -> tuple[int, int] | None:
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
        if not keys:
            continue
        span = branch_span(text, branch)
        if span is None:
            raise SystemExit(f"FATAL: branch {branch} not found in {label}")
        _, close = span
        closer = lines[close]
        if closer.strip() != "},":
            raise SystemExit(f"FATAL: branch {branch} closer malformed in {label}")
        inserts.append((close, keys))
    for close, keys in sorted(inserts, key=lambda x: -x[0]):
        block = [f"{k}\n" for k in keys]
        lines[close:close] = block
    dict_path.write_text("".join(lines))
    return len([i for i in inserts if i[1]])


def main() -> int:
    do_write = "--write" in sys.argv
    en_staged: dict[str, list[str]] = {}
    fa_staged: dict[str, list[str]] = {}
    for lane in LANES:
        d = STAGE / lane
        if not d.is_dir():
            raise SystemExit(f"FATAL: staging dir missing: {d}")
        for fn, sink in (("en_keys.txt", en_staged), ("fa_keys.txt", fa_staged)):
            p = d / fn
            if not p.exists():
                continue
            for branch, keys in parse_staged(p).items():
                sink.setdefault(branch, []).extend(keys)
    # inventory: top-level members only (4-space indent); nested
    # sub-branch blocks ride verbatim and are not counted as keys
    en_keys = {b: [re.match(r"^    ([a-zA-Z0-9_]+):", k).group(1) for k in ks if re.match(r"^    [a-zA-Z0-9_]+:", k)] for b, ks in en_staged.items() if ks}
    fa_keys = {b: [re.match(r"^    ([a-zA-Z0-9_]+):", k).group(1) for k in ks if re.match(r"^    [a-zA-Z0-9_]+:", k)] for b, ks in fa_staged.items() if ks}
    for b in en_keys:
        if b not in fa_keys:
            raise SystemExit(f"FATAL: fa missing branch {b}")
        if en_keys[b] != fa_keys[b]:
            raise SystemExit(f"FATAL: en/fa key inventory mismatch on {b}")
    missing_fa = set(fa_keys) - set(en_keys)
    if missing_fa:
        raise SystemExit(f"FATAL: en missing branches {sorted(missing_fa)}")
    total = sum(len(v) for v in en_keys.values())
    print(f"staged branches: {len(en_keys)}, total keys: {total}")
    for b in sorted(en_keys):
        print(f"  {b}: +{len(en_keys[b])}")
    for dict_path, staged_keys, label in ((EN, en_keys, "en.ts"), (FA, fa_keys, "fa.ts")):
        text = dict_path.read_text()
        for b, ks in staged_keys.items():
            span = branch_span(text, b)
            if span is None:
                raise SystemExit(f"FATAL: {b} missing in {label}")
            body = "".join(text.splitlines(keepends=True)[span[0]:span[1]])
            for k in ks:
                if re.search(r"^    " + re.escape(k) + r":", body, re.M):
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
