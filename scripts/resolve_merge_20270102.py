#!/usr/bin/env python3
"""Merge-conflict resolver for the branch-absorption merges (2027-01-02 redo).

Strategies per file class:
  tests/*            -> ours   (main's pins are newer; re-trued after all merges)
  i18n en/fa, tsx    -> union  (both sides added sibling blocks)
  api.d.ts           -> union  (additive interface members; regenerated later)
  QA audit md        -> union  (regenerated later by tools/connection_audit.py)
  contracts/openapi.json -> JSON deep-merge of :2 (ours) and :3 (theirs)
"""
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")

def git_show(stage: int, path: str) -> str:
    return subprocess.run(
        ["git", "show", f":{stage}:{path}"], cwd=REPO,
        capture_output=True, text=True, check=True
    ).stdout

def resolve_union(path: Path) -> None:
    s = path.read_text(encoding="utf-8")
    pat = re.compile(r"<<<<<<< HEAD\n(.*?)\n=======\n(.*?)\n>>>>>>> [^\n]*\n", re.S)
    def rep(m):
        return m.group(1) + "\n" + m.group(2) + "\n"
    n = pat.sub(rep, s)
    assert "<<<<<<<" not in n and ">>>>>>>" not in n, path
    path.write_text(n, encoding="utf-8")
    print("union ", path)

def resolve_ours(path: Path) -> None:
    s = path.read_text(encoding="utf-8")
    pat = re.compile(r"<<<<<<< HEAD\n(.*?)\n=======\n(.*?)\n>>>>>>> [^\n]*\n", re.S)
    n = pat.sub(lambda m: m.group(1) + "\n", s)
    assert "<<<<<<<" not in n, path
    path.write_text(n, encoding="utf-8")
    print("ours  ", path)

def resolve_json_union(relpath: str) -> None:
    ours = json.loads(git_show(2, relpath))
    theirs = json.loads(git_show(3, relpath))

    def merge(a, b):
        if isinstance(a, dict) and isinstance(b, dict):
            out = dict(a)
            for k, v in b.items():
                out[k] = merge(a[k], v) if k in a else v
            return out
        if isinstance(a, list) and isinstance(b, list):
            out = list(a)
            for x in b:
                if x not in out:
                    out.append(x)
            return out
        return a if a == b else a  # scalar: keep ours (regenerated later anyway)

    merged = merge(ours, theirs)
    p = REPO / relpath
    p.write_text(json.dumps(merged, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("json-u", p)

def main() -> int:
    union_files = [
        "pharma-ml-toolkit/frontend/src/services/i18n/en.ts",
        "pharma-ml-toolkit/frontend/src/services/i18n/fa.ts",
        "pharma-ml-toolkit/frontend/src/features/datasets/DatasetsPage.tsx",
        "pharma-ml-toolkit/frontend/src/types/api.d.ts",
        "pharma-ml-toolkit/docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md",
    ]
    ours_files = [
        "pharma-ml-toolkit/tests/test_frontend_multiresponse.py",
        "pharma-ml-toolkit/tests/test_frontend_registry.py",
        "pharma-ml-toolkit/tests/test_frontend_rsm.py",
        "pharma-ml-toolkit/tests/test_frontend_runs.py",
    ]
    for f in union_files:
        p = REPO / f
        if p.exists() and "<<<<<<<" in p.read_text(encoding="utf-8"):
            resolve_union(p)
    for f in ours_files:
        p = REPO / f
        if p.exists() and "<<<<<<<" in p.read_text(encoding="utf-8"):
            resolve_ours(p)
    if "<<<<<<<" in (REPO / "pharma-ml-toolkit/contracts/openapi.json").read_text(encoding="utf-8"):
        resolve_json_union("pharma-ml-toolkit/contracts/openapi.json")
    left = subprocess.run(["git", "diff", "--name-only", "--diff-filter=U"], cwd=REPO,
                          capture_output=True, text=True).stdout.split()
    if left:
        print("UNRESOLVED:", left)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
