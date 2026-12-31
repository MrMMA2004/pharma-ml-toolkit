#!/usr/bin/env python3
"""Resolve single-hunk merge conflicts in place.

Usage: resolve_conflicts.py <policy> <file> [<file> ...]
Policy: ours | theirs | union
"""
import sys


def resolve(path: str, policy: str) -> None:
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().split("\n")

    out, ours, theirs = [], [], []
    state = "normal"
    for line in lines:
        if line.startswith("<<<<<<<"):
            state, ours, theirs = "ours", [], []
        elif state == "ours" and line.startswith("======="):
            state = "theirs"
        elif state == "theirs" and line.startswith(">>>>>>>"):
            state = "normal"
            if policy == "ours":
                out.extend(ours)
            elif policy == "theirs":
                out.extend(theirs)
            else:
                out.extend(ours)
                if ours and theirs and ours[-1].strip() and theirs[0].strip():
                    out.append("")
                out.extend(theirs)
        elif state == "ours":
            ours.append(line)
        elif state == "theirs":
            theirs.append(line)
        else:
            out.append(line)

    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out))


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__, file=sys.stderr)
        return 2
    policy, paths = sys.argv[1], sys.argv[2:]
    for path in paths:
        resolve(path, policy)
        print(f"resolved ({policy}): {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
