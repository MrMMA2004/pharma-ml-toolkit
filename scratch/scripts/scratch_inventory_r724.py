#!/usr/bin/env python3
"""Phase I (MASTER_PROMPT part29) - scratch/ inventory engine, r724.

Walks every file under scratch/ and records: relative path, type, bytes,
SHA-256, git blob SHA, last commit ISO date, category (rule-based),
reference count (tracked-tree scan), and duplicate-group id (same SHA-256).

Outputs a machine-readable manifest at scratch/data/scratch_inventory_r724.json
plus a stdout summary. Read-only: moves nothing (the dry-run contract).

Safety: never reads credential files' contents into the manifest; the
PAT credential lives under .credentials/ and scratch/.pat_credential which
are excluded from hashing output values (size/hash recorded only if tracked;
content never emitted beyond digest).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timezone

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SCRATCH = os.path.join(REPO, "scratch")
OUT = os.path.join(SCRATCH, "data", "scratch_inventory_r724.json")

# Files whose digests must not be reported (credential material).
SECRET_BASENAMES = {".pat_credential"}

EXT_TYPE = {
    ".py": "python", ".ts": "typescript", ".tsx": "typescript-react",
    ".js": "javascript", ".mjs": "javascript", ".json": "json",
    ".txt": "text", ".md": "markdown", ".html": "html", ".sh": "shell",
    ".png": "image", ".svg": "svg", ".jpg": "image", ".jpeg": "image",
    ".gif": "image", ".csv": "csv", ".tsv": "tsv", ".pdf": "pdf",
    ".ipynb": "notebook", ".yaml": "yaml", ".yml": "yaml", ".toml": "toml",
    ".zip": "archive", ".keys": "text", ".cff": "text", ".css": "css",
    ".log": "log", ".ps1": "shell", ".bat": "shell", ".ini": "text",
    ".lock": "text", ".whl": "archive", ".tar": "archive", ".gz": "archive",
}

GATE_PAT = re.compile(r"(_gate_|_gates_|gate_r|_vitest|_bun_install|_tsc|_ruff|_mypy|_census|_collection|_lint)")
CI_PAT = re.compile(r"(^ci_|_ci_|ci_verify|ci_receipts|ci_logs|ci_diagnose)")
PAT_PAT = re.compile(r"(pat_recover|pat_validate|pat_splice|_pat)")


def classify(rel: str, size: int) -> str:
    """Rule-based category; 'unknown' means preserve (never delete)."""
    low = rel.lower()
    base = os.path.basename(rel)
    inner = low[len("scratch/"):] if low.startswith("scratch/") else low
    top = inner.split("/", 1)[0]
    if top.startswith("quarantine"):
        return "quarantine-evidence"
    if inner.startswith("logs/") or GATE_PAT.search(low) and base.endswith(".txt"):
        return "ci-log"
    if CI_PAT.search(low):
        return "ci-evidence-script"
    if top == "images":
        return "design-rendered-image"
    if top == "r405-svg" or base.endswith(".svg"):
        return "design-source"
    if top == "brand":
        return "design-source"
    if top == "data":
        return "active-data"
    if top == "probes":
        return "investigation"
    if top == "blocker_register":
        return "audit-evidence"
    if top == "reports":
        return "generated-report"
    if top == "shell":
        return "active-script"
    if top == "prompt_registry":
        return "audit-evidence"
    if top == "github_links_registry":
        return "design-source"
    if top == "scripts":
        if PAT_PAT.search(base):
            return "credential-tooling"
        if base.startswith(("build_zip", "build_zip_")):
            return "release-tooling"
        if base.startswith(("chunk_gate", "gate_", "run_suite", "suite_r", "makeup")):
            return "gate-evidence-runner"
        if base.startswith(("e2e_", "probe_", "census", "walk_", "collect_", "verify_", "reprove_", "reexec_")):
            return "investigation"
        return "round-script"
    if re.match(r"^(batchc|wave)\d*_r\d+", top) or re.match(r"^r\d", top):
        return "round-experiment-evidence"
    if base.endswith(".py"):
        if base.startswith(("build_zip",)):
            return "release-tooling"
        if PAT_PAT.search(base):
            return "credential-tooling"
        if base.startswith(("chunk_gate", "gate_")) or base.endswith(("_gate.txt",)) is False and "_gate" in base:
            return "gate-evidence-runner"
        if base.startswith("ci_"):
            return "ci-evidence-script"
        return "round-script"
    if base.endswith((".png", ".jpg", ".svg", ".gif")):
        return "generated-report-image"
    if base.endswith((".txt",)) and GATE_PAT.search(low):
        return "ci-log"
    if base.endswith((".zip", ".whl", ".tar", ".gz")):
        return "archive-binary"
    return "unknown-preserve"


def main() -> int:
    # 1. git blob SHAs (tracked files) - one call.
    blob = {}
    out = subprocess.run(["git", "ls-files", "-s", "--", "scratch/"],
                         cwd=REPO, capture_output=True, text=True, check=True).stdout
    for line in out.splitlines():
        meta, path = line.split("\t", 1)
        blob[path] = meta.split()[1]

    # 2. last-commit date per file - one batched pass over history.
    last_date: dict[str, str] = {}
    seen: set[str] = set()
    log = subprocess.run(["git", "log", "--format=%H%x00%aI", "--name-only", "--", "scratch/"],
                         cwd=REPO, capture_output=True, text=True, check=True).stdout
    cur_date = None
    for line in log.splitlines():
        if "\x00" in line:
            cur_date = line.split("\x00")[1]
            continue
        if line.startswith("scratch/") and cur_date:
            if line not in seen:
                seen.add(line)
                last_date[line] = cur_date

    # 3. reference index: scan tracked text files (outside scratch/) for
    #    scratch path mentions. Stream contents once; match path substrings.
    files = subprocess.run(["git", "ls-files"], cwd=REPO, capture_output=True,
                           text=True, check=True).stdout.splitlines()
    scratch_paths = [p for p in blob if p.startswith("scratch/")]
    basenames = {os.path.basename(p): p for p in scratch_paths}
    path_set = set(scratch_paths)
    refs: dict[str, set[str]] = defaultdict(set)
    text_ext = {".md", ".py", ".ts", ".tsx", ".js", ".mjs", ".json", ".txt",
                ".yml", ".yaml", ".toml", ".html", ".sh", ".cff", ".css",
                ".config", ".mjs", ".bat", ".ps1", ".ini", ".cfg"}
    tok = re.compile(r"[\w.\-]+/[\w.\-/]+|[\w.\-]+\.[A-Za-z0-9]{1,5}")
    for f in files:
        if f.startswith("scratch/") or "node_modules" in f:
            continue
        ext = os.path.splitext(f)[1].lower()
        if ext not in text_ext and f != "worklog.md":
            continue
        try:
            with open(os.path.join(REPO, f), "r", encoding="utf-8", errors="ignore") as fh:
                content = fh.read()
        except OSError:
            continue
        if "scratch/" not in content and "scratch\\" not in content:
            continue
        for m in tok.findall(content):
            if m in path_set:
                refs[m].add(f)
            else:
                hit = basenames.get(os.path.basename(m)) if "/" in m else basenames.get(m)
                if hit:
                    refs[hit].add(f)

    # 4. walk scratch/ and build rows.
    rows = []
    hash_groups: dict[str, list[str]] = defaultdict(list)
    for root, dirs, names in os.walk(SCRATCH):
        dirs[:] = [d for d in dirs if d != ".git"]
        for n in sorted(names):
            fp = os.path.join(root, n)
            rel = os.path.relpath(fp, REPO).replace(os.sep, "/")
            st = os.stat(fp)
            digest = None
            if n in SECRET_BASENAMES:
                digest = "REDACTED-credential-material"
            else:
                h = hashlib.sha256()
                with open(fp, "rb") as fh:
                    for chunk in iter(lambda: fh.read(1 << 20), b""):
                        h.update(chunk)
                digest = h.hexdigest()
                hash_groups[digest].append(rel)
            ext = os.path.splitext(n)[1].lower()
            ftype = EXT_TYPE.get(ext, "other")
            if n in SECRET_BASENAMES:
                ftype = "credential-material"
            row = {
                "path": rel,
                "type": ftype,
                "bytes": st.st_size,
                "sha256": digest,
                "git_blob": blob.get(rel),
                "last_commit": last_date.get(rel),
                "category": classify(rel, st.st_size),
                "referenced_by": sorted(refs.get(rel, []))[:12],
                "reference_count": len(refs.get(rel, [])),
                "tracked": rel in blob,
            }
            rows.append(row)

    # duplicate groups (size > 1) - assign group ids.
    gid = 0
    dup_map: dict[str, int] = {}
    for digest, members in hash_groups.items():
        if digest == "REDACTED-credential-material" or len(members) < 2:
            continue
        gid += 1
        for m in members:
            dup_map[m] = gid
    for r in rows:
        r["duplicate_group"] = dup_map.get(r["path"])

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    manifest = {
        "generated": datetime.now(timezone.utc).isoformat(),
        "round": "r724",
        "phase": "I",
        "repo": "MrMMA2004/pharma-ml-toolkit",
        "file_count": len(rows),
        "rows": rows,
        "duplicate_groups": gid,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1, sort_keys=False)
        fh.write("\n")

    # summary
    cat = defaultdict(lambda: [0, 0])
    for r in rows:
        cat[r["category"]][0] += 1
        cat[r["category"]][1] += r["bytes"]
    print(f"inventory: {len(rows)} files -> {OUT}")
    print(f"duplicate groups: {gid}")
    for c in sorted(cat, key=lambda c: -cat[c][0]):
        n, b = cat[c]
        print(f"  {c:26s} {n:5d} files {b / (1 << 20):9.1f} MB")
    refd = sum(1 for r in rows if r["reference_count"] > 0)
    print(f"referenced files: {refd} / {len(rows)}")
    untracked = [r["path"] for r in rows if not r["tracked"]]
    print(f"untracked: {len(untracked)} {untracked[:5]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
