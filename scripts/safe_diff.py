#!/usr/bin/env python3
"""Safely summarize textual differences between two files without printing huge lines."""
import sys
import difflib

a_path, b_path = sys.argv[1], sys.argv[2]
max_out = int(sys.argv[3]) if len(sys.argv) > 3 else 4000

with open(a_path, encoding="utf-8", errors="replace") as f:
    a = f.read()
with open(b_path, encoding="utf-8", errors="replace") as f:
    b = f.read()

if a == b:
    print("IDENTICAL")
    sys.exit(0)

la, lb = a.splitlines(keepends=True), b.splitlines(keepends=True)
print(f"lines: head={len(la)} wt={len(lb)}  bytes: head={len(a)} wt={len(b)}")

def clip(line: str, n: int = 110) -> str:
    line = line.rstrip("\n")
    return line[:n] + (f"...(+{len(line)-n}ch)" if len(line) > n else "")

shown = 0
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, la, lb, autojunk=False).get_opcodes():
    if tag == "equal":
        continue
    print(f"-- {tag} head[{i1}:{i2}] -> wt[{j1}:{j2}]")
    for line in la[i1:i2]:
        print(f"  HEAD: {clip(line)}")
    for line in lb[j1:j2]:
        print(f"  WT  : {clip(line)}")
    shown += 1
    if shown > 12:
        print("... more hunks truncated")
        break
