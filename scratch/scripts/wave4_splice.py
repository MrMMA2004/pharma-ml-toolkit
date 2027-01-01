#!/usr/bin/env python3
"""wave4 splice — r589/r590/r591: the NEW top-level branches (amrIsolates,
amrEpidemiology, vizChoose) append at the dictionary tails; the existing
branches (pkpdConfigure, datasetsDescriptorGeneration) take the staged
key-appends before their closers. en/fa inventories checked key-for-key."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
EN = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/en.ts"
FA = ROOT / "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts"
STAGE = ROOT / "scratch"

NEW_BRANCHES = {"amrIsolates", "amrEpidemiology", "vizChoose"}


def parse_staged(path: Path) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    branch = None
    for line in path.read_text().splitlines():
        m = re.match(r"^#\s*branch(?:es)?:\s*(.*)$", line)
        if m:
            rest = re.split(r" — |\(wave", m.group(1))[0]
            names = [n.strip() for n in rest.split("/")]
            names = [n for n in names if n and re.fullmatch(r"[a-zA-Z0-9_]+", n)]
            branch = names if names else None
            continue
        if branch and re.match(r"^\s+[a-zA-Z0-9_]+:", line):
            for b in branch:
                out.setdefault(b, [])
                out[b].append(line)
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


def insert_in_branch(dict_path: Path, staged: dict[str, list[str]], label: str) -> int:
    text = dict_path.read_text()
    lines = text.splitlines(keepends=True)
    inserts: list[tuple[int, list[str]]] = []
    for branch, keys in staged.items():
        if not keys or branch in NEW_BRANCHES:
            continue
        span = branch_span(text, branch)
        if span is None:
            raise SystemExit(f"FATAL: branch {branch} not found in {label}")
        _, close = span
        if lines[close].strip() != "},":
            raise SystemExit(f"FATAL: branch {branch} closer malformed in {label}")
        inserts.append((close, keys))
    for close, keys in sorted(inserts, key=lambda x: -x[0]):
        lines[close:close] = [f"{k}\n" for k in keys]
    dict_path.write_text("".join(lines))
    return len(inserts)


def append_new_branches(dict_path: Path, staged: dict[str, list[str]], label: str) -> int:
    text = dict_path.read_text()
    lines = text.splitlines(keepends=True)
    # the tail marker: en.ts closes its dictionary with '} as const;'
    # (followed by trailing helper consts); fa.ts closes with '};'.
    # find the LAST matching marker line.
    tail_idx = None
    for marker in ("} as const;", "};"):
        for i in range(len(lines) - 1, -1, -1):
            if lines[i].strip() == marker:
                tail_idx = i
                break
        if tail_idx is not None:
            break
    if tail_idx is None:
        raise SystemExit(f"FATAL: tail marker not found in {label}")
    blocks: list[str] = []
    for branch in NEW_BRANCHES:
        keys = staged.get(branch, [])
        if not keys:
            raise SystemExit(f"FATAL: staged branch {branch} missing for {label}")
        body = "\n".join(keys)
        blocks.append(f"  {branch}: {{\n{body}\n  }},\n")
    # insert all blocks just before the tail line
    lines[tail_idx:tail_idx] = blocks
    dict_path.write_text("".join(lines))
    return len(blocks)


def main() -> int:
    do_write = "--write" in sys.argv
    en_staged: dict[str, list[str]] = {}
    fa_staged: dict[str, list[str]] = {}
    for lane in ("wave4_r589", "wave4_r590", "wave4_r591"):
        for fn, sink in (("en_keys.txt", en_staged), ("fa_keys.txt", fa_staged)):
            p = STAGE / lane / fn
            if not p.exists():
                raise SystemExit(f"FATAL: {p} missing")
            for b, ks in parse_staged(p).items():
                sink.setdefault(b, []).extend(ks)
    en_keys = {b: [re.match(r"^\s*([a-zA-Z0-9_]+):", k).group(1) for k in ks] for b, ks in en_staged.items() if ks}
    fa_keys = {b: [re.match(r"^\s*([a-zA-Z0-9_]+):", k).group(1) for k in ks] for b, ks in fa_staged.items() if ks}
    for b in en_keys:
        if b not in fa_keys:
            raise SystemExit(f"FATAL: fa missing branch {b}")
        if en_keys[b] != fa_keys[b]:
            raise SystemExit(f"FATAL: en/fa mismatch on {b}")
    missing = set(fa_keys) - set(en_keys)
    if missing:
        raise SystemExit(f"FATAL: en missing {sorted(missing)}")
    total = sum(len(v) for v in en_keys.values())
    print(f"staged branches: {len(en_keys)}, total keys: {total}")
    for b in sorted(en_keys):
        print(f"  {b}: +{len(en_keys[b])}")
    # duplicate checks
    for dict_path, staged, label in ((EN, en_keys, "en.ts"), (FA, fa_keys, "fa.ts")):
        text = dict_path.read_text()
        for b, ks in staged.items():
            if b in NEW_BRANCHES:
                if branch_span(text, b) is not None:
                    raise SystemExit(f"FATAL: {b} already exists in {label}")
                continue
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
    for dict_path, staged, label in ((EN, en_staged, "en.ts"), (FA, fa_staged, "fa.ts")):
        n1 = insert_in_branch(dict_path, staged, label)
        n2 = append_new_branches(dict_path, staged, label)
        print(f"{label}: {n1} existing-branch inserts, {n2} new branches appended")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
