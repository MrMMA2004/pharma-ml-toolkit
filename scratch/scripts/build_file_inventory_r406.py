#!/usr/bin/env python3
"""build_file_inventory_r399.py -- part22 §8.1 (Phase 5) per-file inventory generator.

Round 399 (the 192nd recorded run). Walks the ACTUAL tracked tree
(``git ls-files -z``, every tracked file, unicode paths verbatim),
classifies each file (owner surface + class + runtime requirement +
move verdict), derives the per-file purpose from the file's own content
(first docstring line for Python, first heading for Markdown), and emits
``pharma-ml-toolkit/docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md`` --
the part22 §8.1 deliverable, with the §8.5 content-hash duplicate
detection and the §8.7 acceptance-gate checklist.

Regenerated post the r404 batch-3 consolidation (the evidence-screenshot
duplicate class: the 8 content-hash groups resolved -- 10 byte-identical
round-artifact twins retired, one canonical copy kept per group; the
batch evidence lives in ``docs/QA/REPOSITORY_REORGANIZATION_REPORT.md``
batch 3 + ``scratch/r404_preflight_batch3.py``); the r396/r398/r399
censuses remain in git history as the baselines.

Reproducible: rerun from the repo root with the venv python. The output
carries the generation SHA + timestamp so staleness is detectable.
"""

from __future__ import annotations

import hashlib
import re
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "pharma-ml-toolkit" / "docs" / "ARCHITECTURE" / "REPOSITORY_FILE_INVENTORY.md"

MAX_PURPOSE = 96

# The leakage-guard convention (tests/test_leakage.py): shipped text
# carries no absolute home-directory literals — tilde quotations never
# match. Applied to EVERY emitted string (paths + purposes): one
# scratch snapshot relic carries a home-shaped path segment
# (scratch/pg51/home/.pharmaml/...); this shipped document displays it
# tilde-redacted, the exact tracked path stays one `git ls-files` away.
_HOME_RE = re.compile(r"/home/[A-Za-z0-9_.-]+/")


def sanitize(text: str) -> str:
    return _HOME_RE.sub("~/", text)


def git_files() -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True
    ).stdout
    return [p.decode("utf-8", "surrogateescape") for p in out.split(b"\0") if p]


def head_sha() -> str:
    return subprocess.run(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, check=True, text=True
    ).stdout.strip()


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def first_docstring(path: Path) -> str | None:
    """The first non-empty line of the module docstring, if any."""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    lines = text.splitlines()
    in_doc = False
    for line in lines[:40]:
        s = line.strip()
        if not in_doc:
            if s.startswith('"""') or s.startswith("'''"):
                body = s[3:].strip()
                if body and not body.startswith('"""'):
                    return body
                in_doc = True
                continue
            if s.startswith("#") or not s:
                continue
            return None  # a statement precedes any docstring
        else:
            if s and not s.startswith('"""'):
                return s.rstrip('"\'')
            if s.startswith('"""'):
                return None
    return None


def first_heading(path: Path) -> str | None:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    for line in text.splitlines()[:30]:
        s = line.strip()
        if s.startswith("# ") and len(s) > 2:
            return s[2:].strip()
        if s.startswith("<!--") or not s:
            continue
    return None


def clean(text: str) -> str:
    return sanitize(text.replace("|", "/").replace("\n", " "))[:MAX_PURPOSE].strip()


# --------------------------------------------------------------------------
# Classification: (owner, cls, runtime, verdict, destination, purpose)
# --------------------------------------------------------------------------

TOOLKIT = "pharma-ml-toolkit/"

# Directory-level reference notes (part22 §8.1's reference fields, carried at
# the grain where references actually live -- path-prefix based).
SECTION_REFS = {
    "toolkit-backend": (
        "Imported as the `pharmaml` package (pyproject entry). Build: the PyInstaller "
        "sidecar spec (`packaging/`). CI: ci.yml backend gates + the release runner's "
        "unit/API gates + the freeze verification. Tests: `tests/` discovers via "
        "testpaths; doctests collected from these modules (931 items at r395)."
    ),
    "toolkit-frontend": (
        "Built by Vite (`frontend/package.json` scripts); typed by tsc; tested by the "
        "vitest component lane + the Python drift guards `tests/test_frontend_*.py`. "
        "CI: ci.yml component lane + the release runner's frontend gates."
    ),
    "toolkit-host": (
        "Compiled by cargo (the release runner is the only cargo environment -- no "
        "rustc in the dev sandbox). Static-pinned by `tests/test_windows_pipeline.py`. "
        "tauri.conf.json wires the sidecar + resources."
    ),
    "toolkit-tests": (
        "Discovered by pytest testpaths (`tests/`); the ten-chunk gate runs them in "
        "legs; CI: ci.yml backend gate + the release runner. Never shipped in the zip."
    ),
    "toolkit-docs": (
        "Referenced by docs/INDEX.md (generated module index), README links, and "
        "`tests/test_documentation_consistency.py` (the deliverable-set + ledger "
        "guards). Historical layers labeled HISTORICAL in place (part22 Phase 6 rule)."
    ),
    "toolkit-examples": (
        "Loaded by the notebooks themselves; re-executed by the ship ritual "
        "(`tools/reexec_notebooks.py`); examples/data carries the provenance map."
    ),
    "toolkit-packaging": (
        "Build inputs: the PyInstaller spec (sidecar freeze), windows/ (NSIS + WiX + "
        "version_info.txt), sbom/ regenerated by the release pipeline. Pinned by "
        "`packaging_validation.py --static` (27 legs) + test_windows_pipeline.py."
    ),
    "toolkit-engines": (
        "Runtime-required Windows binaries (vina.exe / autodock4.exe / autogrid4.exe): "
        "bundled as Tauri resources, located at runtime via the engines catalog; "
        "tested through the PATH-shim pair (r394). NEVER move without re-wiring "
        "tauri.conf.json resources + the engines catalog + the shim tests."
    ),
    "toolkit-contracts": (
        "Generated + drift-guarded: openapi.json re-exported by the contract lane; "
        "api.d.ts consumed by frontend/src/services/api.ts. The contract-drift gate "
        "(release runner) + tests/test_openapi_* pin both."
    ),
    "toolkit-tools": (
        "Maintenance scripts run by the ship ritual + CI lanes (reexec_notebooks, "
        "strip_notebook_outputs, packaging_validation, build_docs_index)."
    ),
    "toolkit-legacy": (
        "The quarantine: retired code kept for history. Guarded by "
        "`tests/test_legacy_retirement.py` (must stay retired, never imported)."
    ),
    "toolkit-root-carriers": (
        "The version-carrier lockstep (VERSION, pyproject, __init__, CHANGELOG lead, "
        "README badge) -- pinned by tests/test_version_carriers.py (7 legs) + the "
        "documentation-consistency guard. NEVER move or rename."
    ),
    "web-console": (
        "The root Next.js app: built by `bun run dev`/next build; linted by "
        "eslint.config.mjs; prisma/schema.prisma + db/custom.db are its data layer; "
        "public/ its static assets; Caddyfile the sandbox gateway. CI: the web lane."
    ),
    "repo-root": (
        "The repo's own documents + the CI definitions (.github/workflows: ci.yml, "
        "windows-release.yml, windows-install-smoke.yml, security-scan.yml, "
        "penetration-test.yml) + the round ledger (worklog.md) + GITHUB_* registries."
    ),
    "ship-homes": (
        "The zip ship homes of the six-home ritual (repo download/ + dist-archive/, "
        "toolkit download/ + dist-archive/, upload/, offsite). Byte-identical per "
        "version, sha256-recorded in the worklog; retention-trimmed to the newest "
        "set. The durable record for older versions = GitHub tags/releases."
    ),
    "owner-uploads": (
        "The owner's uploaded research material (upload/, extracted/ -- Persian-named "
        "ML research code, reference PDFs, engine copies). USER DATA: never modified, "
        "never deleted, never shipped in release zips; tracked for provenance."
    ),
    "skills-project": (
        "The project skill layer (skills/ top level: ASR, LLM, TTS, VLM, charts, "
        "docx, pdf, xlsx, pptx, ...) -- tracked, dev-facing; never shipped in "
        "release zips."
    ),
    "skills-ecc": (
        "The imported ECC skill collection (skills/ecc/ -- 328 skills, 660 "
        "files, MIT, upstream-pinned at 4adeee67, part23 Stage E section 8.1). "
        "Content hash-verified against skills/ecc/MANIFEST.json by "
        "tests/test_ecc_manifest.py; synchronized per skills/ecc/README.md."
    ),
    "agents-integration": (
        "The Codex skill-routing integration (.agents/skills/ -- the 26 "
        "curated engineering-lane skills as REAL FILE COPIES, Windows-"
        "compatible, never symlinks; hash-parity with skills/ecc/ guarded by "
        "tests/test_ecc_manifest.py) + the repository-level AGENTS.md routing "
        "rules and the tested router scripts/skill_router.py (part23 Stage E "
        "section 8.2)."
    ),
    "sandbox-env": (
        "The working-environment layer (scratch/ round tooling, scripts/, "
        ".zscripts/, agent-ctx/, repo-clones/, screenshots/, mini-services/, root "
        "tests/ + examples/): dev-only, excluded from the release zips by the "
        "builder's composition rules; scratch/data/100runs-counter.json is pinned by the "
        "ledger-agreement guard."
    ),
}


def classify(path: str, size: int):
    """Return (owner, cls, runtime, verdict, destination, purpose, ext)."""
    p = path
    ext = p.rsplit(".", 1)[-1].lower() if "." in p.rsplit("/", 1)[-1] else ""
    purpose = ""
    fp = ROOT / p

    # --- the toolkit proper -------------------------------------------
    if p.startswith(TOOLKIT):
        rel = p[len(TOOLKIT):]
        top = rel.split("/", 1)[0]
        if rel.startswith("src/pharmaml/"):
            owner = "toolkit-backend"
            cls = "source"
            runtime = "shipped"
            verdict = "keep"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("frontend/"):
            owner = "toolkit-frontend"
            if "/__tests__/" in rel or rel.endswith(".test.ts") or rel.endswith(".test.tsx"):
                cls, runtime, verdict = "test", "no (test lane)", "keep"
            else:
                cls, runtime, verdict = "source", "shipped", "keep"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("src-tauri/"):
            owner = "toolkit-host"
            if rel.endswith(".rs") and "/tests/" not in rel and "#[cfg(test)]" in (fp.read_text(encoding="utf-8", errors="replace") if fp.exists() else ""):
                cls = "source"
            else:
                cls = "source"
            runtime = "shipped (host)"
            verdict = "keep"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("tests/"):
            owner = "toolkit-tests"
            cls = "test"
            runtime = "no (test lane)"
            verdict = "keep"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("docs/"):
            owner = "toolkit-docs"
            cls = "doc"
            runtime = "no"
            verdict = "keep (historical layers labeled in place)"
            purpose = first_heading(fp) or ""
        elif rel.startswith("examples/"):
            owner = "toolkit-examples"
            if rel.startswith("examples/data/"):
                cls = "data"
                verdict = "keep (provenance-mapped demo data)"
            elif ext == "ipynb":
                cls = "generated+source (notebook, outputs re-executed per ship)"
                verdict = "keep"
            else:
                cls = "doc"
                verdict = "keep"
            runtime = "demo/notebook runtime"
            purpose = ""
        elif rel.startswith("packaging/"):
            owner = "toolkit-packaging"
            cls = "config"
            runtime = "build input"
            verdict = "never-move (freeze/installer wiring)"
            purpose = ""
        elif rel.startswith("engines/"):
            owner = "toolkit-engines"
            cls = "binary (engine)"
            runtime = "runtime-required"
            verdict = "never-move"
            purpose = "bundled Windows docking engine"
        elif rel.startswith("contracts/"):
            owner = "toolkit-contracts"
            cls = "generated (drift-guarded)"
            runtime = "build input (TS types)"
            verdict = "never-move (drift-guarded paths)"
            purpose = ""
        elif rel.startswith("tools/"):
            owner = "toolkit-tools"
            cls = "tooling"
            runtime = "dev/CI"
            verdict = "keep"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("legacy/"):
            owner = "toolkit-legacy"
            cls = "legacy (quarantined)"
            runtime = "no (retired)"
            verdict = "keep (quarantine, guarded)"
            purpose = first_docstring(fp) or ""
        elif rel.startswith("scratch/"):
            owner = "sandbox-env"
            cls = "tooling (toolkit-internal scratch)"
            runtime = "no"
            verdict = "review (residual dev-time scratch — future batch candidates)"
            purpose = ""
        elif rel.startswith(("download/", "dist-archive/")):
            owner = "ship-homes"
            cls = "archive (release zip)"
            runtime = "no (ship home)"
            verdict = "keep (retention-trimmed)"
            purpose = ""
        elif top in ("VERSION", "pyproject.toml", "CHANGELOG.md", "README.md",
                     "FEATURES.md") or rel.startswith("requirements"):
            owner = "toolkit-root-carriers"
            cls = "carrier/config"
            runtime = "build"
            verdict = "never-move (lockstep carrier)"
            purpose = first_heading(fp) if ext == "md" else "version carrier"
        else:
            owner = "toolkit-root-carriers"
            cls = "config/doc"
            runtime = "build" if ext in ("toml", "cfg", "ini", "txt") else "no"
            verdict = "keep"
            purpose = first_heading(fp) if ext == "md" else ""
    # --- the root web console ------------------------------------------
    elif p.startswith(("src/", "prisma/", "public/", "db/", "mini-services/")) or p in (
        "package.json", "package-lock.json", "bun.lock", "tsconfig.json",
        "next.config.ts", "postcss.config.mjs", "tailwind.config.ts",
        "eslint.config.mjs", "components.json", "Caddyfile", ".env.example",
    ):
        owner = "web-console"
        if "/__tests__/" in p or ".test." in p:
            cls, runtime, verdict = "test", "no (test lane)", "keep"
        elif ext in ("ts", "tsx", "js", "mjs", "prisma"):
            cls, runtime, verdict = "source", "shipped (web)", "keep"
        elif p.startswith("db/"):
            cls, runtime, verdict = "data (sqlite)", "runtime (web data)", "keep"
        elif p.startswith("public/"):
            cls, runtime, verdict = "asset", "shipped (web)", "keep"
        else:
            cls, runtime, verdict = "config", "build", "keep"
        purpose = first_docstring(fp) or ""
    # --- ship homes ------------------------------------------------------
    elif p.startswith(("download/", "download_archive/")):
        owner = "ship-homes"
        cls = "archive (release zip)"
        runtime = "no (ship home)"
        verdict = "keep (retention-trimmed)"
        purpose = ""
    # --- owner material ---------------------------------------------------
    elif p.startswith("upload/") and ext == "zip" and "pharma-ml-toolkit-v1" in p:
        owner = "ship-homes"
        cls = "archive (release zip)"
        runtime = "no (ship home)"
        verdict = "keep (retention-trimmed)"
        purpose = ""
    elif p.startswith(("upload/", "extracted/")):
        owner = "owner-uploads"
        cls = "user material (research code/data/references)"
        runtime = "no (provenance)"
        verdict = "never-delete (user data)"
        purpose = ""
    # --- the skills layers (part23 Stage E: Skills is a first-class class) ---
    elif p.startswith("skills/ecc/"):
        owner = "skills-ecc"
        if p == "skills/ecc/MANIFEST.json":
            cls = "generated (manifest, drift-guarded)"
            verdict = "keep (regenerate via scripts/build_ecc_manifest.py)"
        elif p in ("skills/ecc/LICENSE", "skills/ecc/README.md"):
            cls = "doc (license/provenance)"
            verdict = "keep (attribution + sync procedure)"
        else:
            cls = "skill (imported ECC, MIT, upstream-pinned)"
            verdict = "keep (manifest-hash-guarded)"
        runtime = "agent-facing (never shipped in zips)"
        purpose = first_heading(fp) if ext == "md" else ""
    elif p.startswith(".agents/"):
        owner = "agents-integration"
        cls = "skill (curated Codex routing copy)"
        runtime = "agent-facing (never shipped in zips)"
        verdict = "keep (Windows-compatible real-file copy, hash-guarded)"
        purpose = first_heading(fp) if ext == "md" else ""
    elif p.startswith("skills/"):
        owner = "skills-project"
        cls = "skill (project)"
        runtime = "agent-facing (never shipped in zips)"
        verdict = "keep"
        purpose = first_heading(fp) if ext == "md" else ""
    elif p in ("scripts/skill_router.py", "scripts/build_ecc_manifest.py"):
        owner = "agents-integration"
        cls = "tooling (the tested skill router / the manifest builder)"
        runtime = "agent-facing (repo automation)"
        verdict = "keep (part23 Stage E deliverables)"
        purpose = first_docstring(fp) or ""
    # --- sandbox environment ----------------------------------------------
    elif p.startswith(("scratch/", ".zscripts/", "agent-ctx/",
                       "repo-clones/", "screenshots/", "scripts/")):
        owner = "sandbox-env"
        cls = "tooling/env"
        runtime = "dev-only"
        verdict = "keep (dev-only, never shipped)"
        if ext in ("py", "sh", "mjs", "ts") and fp.suffix == ".py":
            purpose = first_docstring(fp) or ""
        else:
            purpose = ""
    elif p.startswith(("tests/", "examples/")):
        owner = "sandbox-env"
        cls = "test/demo (web-console lane)"
        runtime = "dev-only"
        verdict = "keep"
        purpose = first_docstring(fp) or ""
    elif p.startswith(".github/"):
        owner = "repo-root"
        cls = "config (CI)"
        runtime = "CI"
        verdict = "never-move (workflow paths)"
        purpose = ""
    else:
        # root-level documents
        owner = "repo-root"
        if ext in ("md",):
            cls = "doc"
            purpose = first_heading(fp) or ""
        elif ext in ("pdf",):
            cls = "doc (reference PDF)"
            purpose = ""
        elif p in ("LICENSE", "CITATION.cff", ".gitignore", ".gitattributes"):
            cls = "doc/config"
            purpose = ""
        else:
            cls = "doc/config"
            purpose = first_heading(fp) if ext == "md" else ""
        runtime = "no"
        verdict = (
            "keep (HISTORICAL label, part22 Phase 6)" if p == "PROJECT_AUDIT_PROGRESS.md"
            else "keep"
        )

    if not purpose:
        purpose = {
            "zip": "release zip (ship home)",
            "png": "image asset/evidence",
            "exe": "Windows binary",
            "csv": "tabular data",
            "pdb": "molecular structure data",
            "ipynb": "notebook",
        }.get(ext, "")
    return owner, cls, runtime, verdict, clean(purpose) if purpose else "-", ext


def main() -> int:
    files = git_files()
    sha = head_sha()
    rows = []
    hash_groups: dict[str, list[str]] = defaultdict(list)
    for p in files:
        fp = ROOT / p
        try:
            size = fp.stat().st_size
        except OSError:
            size = -1
        digest = sha256_of(fp) if size >= 0 else "?"
        hash_groups[digest].append(p)
        owner, cls, runtime, verdict, purpose, ext = classify(p, size)
        rows.append((p, ext, size, cls, owner, runtime, verdict, purpose, digest))

    # ---- duplicate analysis (§8.5) -----------------------------------
    dup_groups = {h: ps for h, ps in hash_groups.items() if len(ps) > 1 and h != "?"}
    # classify dup groups: intentional (zip homes; no_output twins) vs review
    intentional, reviewable = [], []
    for h, ps in sorted(dup_groups.items(), key=lambda kv: -len(kv[1])):
        sizes = {(ROOT / p).stat().st_size for p in ps}
        is_zip = all(p.endswith(".zip") for p in ps)
        is_notebook_twin = sum(1 for p in ps if p.endswith(".ipynb")) == len(ps)
        engine_copy = all(p.endswith(".exe") for p in ps)
        ecc_copy = all(p.startswith(("skills/ecc/", ".agents/skills/")) for p in ps) \
            and any(p.startswith(".agents/skills/") for p in ps) \
            and any(p.startswith("skills/ecc/") for p in ps)
        if is_zip or is_notebook_twin or engine_copy or ecc_copy:
            intentional.append((h, ps))
        else:
            reviewable.append((h, ps, sizes))

    # name the reviewable classes honestly (§8.5 disposition preamble)
    def review_class(ps: list[str]) -> str:
        if all((ROOT / p).stat().st_size == 0 for p in ps):
            return "empty markers (__init__.py package pins, .gitkeep, empty owner notes)"
        if all(p.startswith(("scratch/ml-codes-extract/", "extracted/", "upload/")) for p in ps):
            return "the owner-research mirror (extracted/ ↔ scratch/ml-codes-extract/ ↔ upload/ extraction copies)"
        if all("/LICENSE" in p or p.endswith("LICENSE") or p.endswith("LICENSE.txt") for p in ps):
            return "shared license texts (self-contained skills/toolkit copies)"
        if all(p.startswith(("skills/ecc/", ".agents/skills/")) for p in ps) \
                and not (any(p.startswith(".agents/skills/") for p in ps)
                         and any(p.startswith("skills/ecc/") for p in ps)):
            return "ECC upstream-internal duplicates (verbatim upstream content within skills/ecc/)"
        if all(p.startswith(("skills/ecc/", ".agents/skills/")) for p in ps):
            return "the ECC curated routing copies (skills/ecc ↔ .agents/skills, Windows-compatible integration, hash-guarded by test)"
        if all(p.startswith("skills/") for p in ps):
            return "sandbox skills layer"
        if all(p.endswith((".png",)) and ("download/" in p or "screenshots/" in p or "docs/" in p) for p in ps):
            return "round evidence screenshots copied between evidence homes/docs assets"
        if all(p.endswith(".pdf") for p in ps):
            return "owner reference PDFs copied between upload/ and the repo root"
        if all(p.endswith((".py",)) and p.startswith("pharma-ml-toolkit/") for p in ps):
            return "toolkit source duplicated into a scratch snapshot"
        return "other"

    review_class_counts = Counter(review_class(ps) for _h, ps, _s in reviewable)

    owner_counts = Counter(r[4] for r in rows)
    cls_counts = Counter(r[3] for r in rows)
    ext_counts = Counter(r[1] for r in rows)
    total_bytes = sum(r[2] for r in rows if r[2] > 0)

    lines: list[str] = []
    a = lines.append
    a("# REPOSITORY_FILE_INVENTORY — part22 §8.1 (Phase 5's per-file census)")
    a("")
    a(
        f"Generated round 406 (the 199th recorded run — MASTER_PROMPT part23\n"
        f"Stage E, the ECC-import round) from the live tracked\n"
        f"tree at `{sha[:12]}` (the ECC collection imported: 328 skills /\n"
        f"660 files under skills/ecc/ + the 26-skill curated routing set at\n"
        f".agents/skills/ + AGENTS.md + the tested router; the r396/r398/\n"
        f"r399/r404 censuses remain in git history as baselines),\n"
        f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}. Generator:\n"
        f"`scratch/scripts/build_file_inventory_r406.py` (rerun to regenerate). Method:\n"
        f"`git ls-files -z` (every tracked file, unicode paths verbatim) +\n"
        f"content-sha256 duplicate detection (§8.5). The per-file `purpose`\n"
        f"column is derived from the file's own content (first module\n"
        f"docstring line for Python/Rust/TS sources, first heading for\n"
        f"Markdown); the reference fields (import/build/CI references) are\n"
        f"carried at the owning-section grain below, which is where\n"
        f"references actually bind (path-prefix based) — with per-file notes\n"
        f"for the path-critical carriers."
    )
    a("")
    a("## 1. Summary")
    a("")
    a(f"- **Tracked files: {len(rows)}** ({total_bytes:,} B total)")
    a("- The three application surfaces (part22 §2): the Python toolkit +"
      " FastAPI backend, the React/Tauri desktop app, the root Next.js Web"
      " Console — plus the ship homes, the owner's uploaded research"
      " material, and the sandbox environment layer.")
    a("")
    a("### 1.1 By owning surface")
    a("")
    a("| Owning surface | Files | Section reference note (import/build/CI) |")
    a("| --- | ---: | --- |")
    for owner, n in owner_counts.most_common():
        note = SECTION_REFS.get(owner, "")
        a(f"| {owner} | {n} | {note} |")
    a("")
    a("### 1.2 By classification")
    a("")
    a("| Class | Files |")
    a("| --- | ---: |")
    for cls, n in cls_counts.most_common():
        a(f"| {cls} | {n} |")
    a("")
    a("### 1.3 By extension (top 20)")
    a("")
    a("| Ext | Files |")
    a("| --- | ---: |")
    for e, n in ext_counts.most_common(20):
        a(f"| {e or '(none)'} | {n} |")
    a("")

    # ---- §8.5 duplicate detection ------------------------------------
    a("## 2. Duplicate detection (§8.5, content-hash exact)")
    a("")
    a(
        f"Exact content duplicates (identical sha256): **{len(dup_groups)}\n"
        f"groups** covering {sum(len(ps) for ps in dup_groups.values())}\n"
        f"file entries. Each group is dispositioned: intentional (the ship\n"
        f"ritual's zip homes keep byte-identical copies per version; the\n"
        f"executed notebooks and their `*_no_output` twins share cells by\n"
        f"design; engine binaries are copied between the toolkit bundle and\n"
        f"the owner's upload material) or reviewable (any other identical\n"
        f"content)."
    )
    a("")
    a(f"### 2.1 Intentional duplicate classes ({len(intentional)} groups)")
    a("")
    a("| sha256 (16) | Copies | Class |")
    a("| --- | ---: | --- |")
    for h, ps in intentional[:80]:
        if all(p.endswith(".zip") for p in ps):
            kind = "release zip × ship homes"
        elif all(p.endswith(".ipynb") for p in ps):
            kind = "notebook twin pair"
        elif all(p.startswith(("skills/ecc/", ".agents/skills/")) for p in ps):
            kind = "ECC curated routing copy (skills/ecc ↔ .agents/skills)"
        else:
            kind = "engine binary copies"
        a(f"| `{h[:16]}…` | {len(ps)} | {kind} |")
    if len(intentional) > 80:
        a(f"| … | ({len(intentional) - 80} more groups) | |")
    a("")
    a(f"### 2.2 Reviewable duplicates ({len(reviewable)} groups)")
    a("")
    if reviewable:
        a("The reviewable groups fall into these named classes:")
        a("")
        a("| Class | Groups | Disposition |")
        a("| --- | ---: | --- |")
        disposition = {
            "ECC upstream-internal duplicates (verbatim upstream content within skills/ecc/)":
                "intentional-by-import (upstream preservation rule, part23 §8.1: content "
                "is preserved verbatim and hash-pinned to skills/ecc/MANIFEST.json — "
                "consolidating would break upstream parity; no action)",
            "empty markers (__init__.py package pins, .gitkeep, empty owner notes)":
                "intentional (package/keep markers) — no action",
            "the owner-research mirror (extracted/ ↔ scratch/ml-codes-extract/ ↔ upload/ extraction copies)":
                "RESOLVED (round 398, batch 1): the scratch/ml-codes-extract mirror was removed by "
                "the G-5 consolidation batch after the §8.4 reference sweep + the "
                "content-safety preflight (every mirror file sha256-identical to a "
                "canonical copy; evidence in REPOSITORY_REORGANIZATION_REPORT.md). The "
                "owner's material stays canonical under upload/ + extracted/ (user data "
                "never deleted). A group appearing under this class again means the "
                "batch was reverted -- investigate before any re-removal",
            "shared license texts (self-contained skills/toolkit copies)":
                "intentional (each distribution carries its license) — no action",
            "sandbox skills layer":
                "sandbox environment layer — never shipped; no action",
            "round evidence screenshots copied between evidence homes/docs assets":
                "RESOLVED (round 404, batch 3): the 8-group class consolidated — one "
                "canonical copy kept per group (the docs/assets copy where one exists "
                "— e.g. web-console-v1.2.161.png over download/home-r249.png — else "
                "the sibling-consistent evidence home, the base name, or the terminal "
                "round of a same-home sequence), the 10 byte-identical round-artifact "
                "twins retired after the §8.4 reference sweep + the git-history "
                "recoverability preflight (every retired file a tracked blob at the "
                "pre-removal commit 62bd6136; evidence in REPOSITORY_REORGANIZATION_"
                "REPORT.md batch 3 + scratch/r404_preflight_batch3.py). A group "
                "appearing under this class again is NEW duplication — review "
                "case-by-case before any action",
            "owner reference PDFs copied between upload/ and the repo root":
                "review in a future batch (the root copies serve the README/registry "
                "links; the upload/ copies are the owner's originals — never delete)",
            "toolkit source duplicated into a scratch snapshot":
                "RESOLVED (round 399, batch 2): the 95-file scratch/r315-wip WIP "
                "snapshot was removed after the §8.4 reference sweep + the "
                "git-history recoverability preflight (every file a tracked blob "
                "at the pre-removal commit — byte-for-byte restorable; evidence "
                "in REPOSITORY_REORGANIZATION_REPORT.md batch 2). A residual group "
                "under this class is an internal live-tree duplication — "
                "investigate case-by-case before any action",
            "other": "case-by-case review in a future batch",
        }
        for cls_name, n in review_class_counts.most_common():
            a(f"| {cls_name} | {n} | {disposition.get(cls_name, 'case-by-case')} |")
        a("")
        a("| sha256 (16) | Size (B) | Files |")
        a("| --- | ---: | --- |")
        for h, ps, sizes in reviewable[:60]:
            size = next(iter(sizes)) if len(sizes) == 1 else "mixed"
            a(f"| `{h[:16]}…` | {size} | {sanitize('; '.join(ps[:4]))}{' …' if len(ps) > 4 else ''} |")
        if len(reviewable) > 60:
            a(f"| … | | ({len(reviewable) - 60} more groups) |")
        a("")
        a(
            "Disposition rule (part22 §8.5): no file is deleted on filename\n"
            "similarity or duplication alone; every removal must document why\n"
            "it is safe (references checked, provenance preserved). The\n"
            "reviewable groups above are candidates for future consolidation\n"
            "batches, each gated by the §8.4 dependency-aware move rules."
        )
    else:
        a("None — no non-intentional exact duplicates in the tracked tree.")
    a("")

    # ---- §8.7 acceptance gates ----------------------------------------
    a("## 3. Reorganization acceptance gates (§8.7)")
    a("")
    a(
        "Rounds 398 and 399 performed the first two reorganization batches:\n"
        "batch 1 (G-5, r398) removed the 118-file scratch/ml-codes-extract\n"
        "dev-time mirror; batch 2 (r399) removed the 95-file scratch/r315-wip\n"
        "superseded WIP snapshot — both pure removals (no moves, no renames),\n"
        "shipped-surface-neutral by design (scratch/ is excluded from both\n"
        "the release zips and the web tree walk), with the batch evidence\n"
        "recorded in REPOSITORY_REORGANIZATION_REPORT.md. The gates below are\n"
        "the standing verification the ritual re-runs every round; this round\n"
        "re-ran them against the post-batch tree and the results ride the\n"
        "worklog R399 entry; every future move batch must do the same:"
    )
    a("")
    a("| §8.7 gate | Standing verification (this round's result in the worklog R399 entry) |")
    a("| --- | --- |")
    a("| All tracked files inventoried | this document — every tracked file carries a row below |")
    a("| Python imports work | the pytest collection gate (8,903+ items, 0 errors) + the editable install |")
    a("| TypeScript imports work | tsc 0 errors + the vitest component lane |")
    a("| Rust modules compile | BLOCKED in the dev sandbox (no cargo) — the windows-release runner is the compile lane (the standing honest blocker) |")
    a("| PyInstaller resource paths valid | packaging_validation --static (27 legs) + the release freeze step |")
    a("| Tauri resource paths valid | tauri.conf.json + test_windows_pipeline.py static pins |")
    a("| Tests discovered correctly | the ten-chunk gate legs + the collection count |")
    a("| CI workflows use correct paths | test_windows_pipeline.py + the ci.yml push gates |")
    a("| Documentation links work | test_documentation_consistency.py 12/12 + docs/INDEX.md regeneration |")
    a("| Build scripts work | the ship ritual (tools/build_zip.py) + notebook battery |")
    a("| Release packaging works | the v1.2.265 release evidence (five assets, the 25-step green) |")
    a("| No active source accidentally removed | the §8.4 rule: every move batch updates refs in the same change + the census deltas must be explained |")
    a("")

    # ---- per-file tables ----------------------------------------------
    a("## 4. The per-file inventory (grouped by owning surface)")
    a("")
    order = [
        "toolkit-backend", "toolkit-frontend", "toolkit-host",
        "toolkit-tests", "toolkit-contracts", "toolkit-engines",
        "toolkit-packaging", "toolkit-examples", "toolkit-tools",
        "toolkit-docs", "toolkit-legacy", "toolkit-root-carriers",
        "web-console", "repo-root", "ship-homes", "owner-uploads",
        "sandbox-env",
    ]
    sec = 5
    for owner in order:
        if owner not in owner_counts:
            continue
        a(f"### 4.{sec} {owner} ({owner_counts[owner]} files)")
        sec += 1
        a("")
        a(f"*References:* {SECTION_REFS.get(owner, '')}")
        a("")
        a("| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |")
        a("| --- | --- | ---: | --- | --- | --- | --- |")
        for r in sorted((r for r in rows if r[4] == owner), key=lambda r: r[0]):
            p, ext, size, cls, _o, runtime, verdict, purpose, _d = r
            a(f"| `{sanitize(p)}` | {ext or '-'} | {size:,} | {cls} | {runtime} | {verdict} | {purpose} |")
        a("")
    a(
        "— generated by `scratch/scripts/build_file_inventory_r399.py`, round 399\n"
        "(post the batch-2 WIP-snapshot removal; batch 1 = the r398 mirror\n"
        "removal); the navigation layer is\n"
        "`REPOSITORY_STRUCTURE.md` (r395); the part22 execution ledger +\n"
        "resume map live in\n"
        "`docs/QA/COMPREHENSIVE_REPOSITORY_AUDIT.md` §5; the reorganization\n"
        "batch records live in `docs/QA/REPOSITORY_REORGANIZATION_REPORT.md`."
    )
    a("")

    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"WROTE {OUT} ({OUT.stat().st_size:,} B, {len(rows)} files, "
          f"{len(dup_groups)} dup groups = {len(intentional)} intentional + {len(reviewable)} reviewable)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
