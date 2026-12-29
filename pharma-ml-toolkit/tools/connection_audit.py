#!/usr/bin/env python
"""The one-by-one backend-to-frontend connection audit (r424).

 part25 Phase 18/19 era deliverable, executed on the standing
 directive: "thoroughly check the connection of backend to frontend
 codes one by one (ignore previous reports and do the entire check
 from the beginning)".  This tool IS that fresh check — nothing is
 imported from the earlier traceability documents; every row below is
 re-derived from live evidence:

 * the REAL app is assembled (``pharmaml.api.create_app``) and its
   OpenAPI schema + route table are read in-memory;
 * the committed ``contracts/openapi.json`` is compared byte-for-byte
   against that live schema (the drift gate re-verified);
 * every frontend source file is parsed for API call sites (quoted
   and template literals, every ``api.*`` verb, the raw/form lanes);
 * each of the live HTTP operations is then checked one by one:
   backend anchor (module:line of the handler), frontend caller
   (client file -> exported function), the generated-type pin
   (``operations["<id>"]`` + schema names in ``types/api.d.ts``),
   the Python drift-guard pin (``tests/test_frontend_*.py``), the
   API-test coverage (``tests/api/``), and the UI consumers (the
   feature files importing the client);
 * the reverse direction is checked too: every frontend call site
   must resolve to a live backend route (the orphan lane).

Usage (from pharma-ml-toolkit/):

    python tools/connection_audit.py --report    # write the QA report
    python tools/connection_audit.py --check     # exit 1 on any red lane

The report path: ``docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md``.
"""

from __future__ import annotations

import inspect
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parent.parent
CONTRACT = REPO / "contracts" / "openapi.json"
APIDTS = REPO / "frontend" / "src" / "types" / "api.d.ts"
FRONTEND_SRC = REPO / "frontend" / "src"
GUARD_GLOB = "test_frontend_*.py"
API_TESTS = REPO / "tests" / "api"
ROOT_TESTS = REPO / "tests"
REPORT = REPO / "docs" / "QA" / "BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md"
# r425: the report path and the round label are overridable so every
# round re-runs the ENTIRE check from the beginning and writes its own
# dated report file without touching the previous rounds' files:
#   python tools/connection_audit.py --report \
#       --out docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R425.md \
#       --round "425 (the 218th recorded run)"
ROUND_LABEL = "424 (the 217th recorded run)"

VERB_MAP = {
    "get": "GET",
    "post": "POST",
    "postForm": "POST",
    "put": "PUT",
    "delete": "DELETE",
    "raw": "GET",  # the raw lane is the streaming-download GET lane
}


# --------------------------------------------------------------------------
# data model
# --------------------------------------------------------------------------
@dataclass
class BackendOp:
    method: str
    path: str
    operation_id: str
    module: str
    line: int
    request_schema: str | None
    response_schemas: list[str] = field(default_factory=list)


@dataclass
class CallSite:
    file: str  # repo-relative, forward slashes
    line: int
    verb: str  # api.get / api.post / ... / ws
    literal: str  # the raw literal as written
    normalized: str  # query-stripped, ${..}/{x} -> {p}
    fn: str  # enclosing exported function name


# --------------------------------------------------------------------------
# backend inventory (live)
# --------------------------------------------------------------------------
def _walk_api_routes(routes: list[Any], prefix: str = "") -> Any:
    """Yield ``(route, full_prefix)`` for every API route.

    FastAPI 0.166 (Starlette 1.10) keeps an included router as a single
    ``_IncludedRouter`` entry in ``app.routes``; the concrete
    ``APIRoute`` objects live on its ``original_router``, and the mount
    prefix (``/api/v1``) rides ``include_context.prefix`` instead of the
    route path.  Older releases flattened everything into
    ``app.routes``.  Walk both shapes, accumulating the nested
    prefixes, so this inventory reads the same app on either stack.
    """
    for route in routes:
        cls = type(route).__name__
        if cls in ("APIRoute", "APIWebSocketRoute"):
            yield route, prefix
            continue
        inner = getattr(route, "original_router", None)
        if inner is None:
            inner = getattr(route, "router", None)
        context = getattr(route, "include_context", None)
        mounted = getattr(context, "prefix", "") or ""
        # a plain Mount keeps its prefix on the route itself
        mounted = mounted or getattr(route, "path", "")
        inner_routes = getattr(inner, "routes", None)
        if inner_routes:
            yield from _walk_api_routes(
                list(inner_routes), f"{prefix}{mounted}".rstrip("/")
            )


def live_backend() -> tuple[dict[str, Any], list[BackendOp], list[str]]:
    from pharmaml.api import create_app

    app = create_app(token="connection-audit")
    schema = app.openapi()
    ops: list[BackendOp] = []
    ws_paths: list[str] = []

    for route, prefix in _walk_api_routes(list(app.routes)):
        cls = type(route).__name__
        full_path = f"{prefix}{route.path}" or "/"
        if cls == "APIWebSocketRoute":
            ws_paths.append(full_path)
            continue
        try:
            srcfile = inspect.getsourcefile(route.endpoint)
            srcline = inspect.getsourcelines(route.endpoint)[1]
        except (OSError, TypeError):
            srcfile, srcline = "<unknown>", 0
        module = (
            Path(srcfile).resolve().relative_to(REPO.resolve()).as_posix()
            if srcfile and Path(srcfile).resolve().is_relative_to(REPO.resolve())
            else (srcfile or "<unknown>")
        )
        for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
            path = full_path
            item = schema["paths"].get(path, {}).get(method.lower(), {})
            op_id = item.get("operationId", "")
            req_schema = None
            rb = item.get("requestBody", {})
            ref = (
                rb.get("content", {})
                .get("application/json", {})
                .get("schema", {})
                .get("$ref", "")
            )
            if ref:
                req_schema = ref.rsplit("/", 1)[-1]
            resp_schemas: list[str] = []
            for resp in item.get("responses", {}).values():
                for content in resp.get("content", {}).values():
                    rref = content.get("schema", {}).get("$ref", "")
                    if rref:
                        name = rref.rsplit("/", 1)[-1]
                        if name not in resp_schemas:
                            resp_schemas.append(name)
            ops.append(
                BackendOp(
                    method=method.upper(),
                    path=path,
                    operation_id=op_id,
                    module=module,
                    line=srcline,
                    request_schema=req_schema,
                    response_schemas=resp_schemas,
                )
            )
    return schema, ops, ws_paths


# --------------------------------------------------------------------------
# frontend inventory
# --------------------------------------------------------------------------
_CALL_HEAD_RE = re.compile(
    r"""api\s*\.\s*(?P<verb>get|post|put|delete|postForm|raw)\s*
        (?:<[^<>]*(?:<[^<>]*>)?[^<>]*>)?\s*\(\s*""",
    re.VERBOSE,
)
_FN_RE = re.compile(
    r"^\s*(?:export\s+)?(?:async\s+)?function\s+(?P<name>\w+)"
    r"|^\s*export\s+const\s+(?P<name2>\w+)\s*="
)


def scan_template(src: str, start: int) -> tuple[str, int]:
    """Scan a template literal from ``src[start] == '`'`` (nesting-aware)."""
    assert src[start] == "`"
    i = start + 1
    stack = ["t"]  # 't' = inside a template chunk, 'b' = inside a ${..} hole
    bdepth: list[int] = []
    while i < len(src):
        ch = src[i]
        if ch == "\\":
            i += 2
            continue
        if ch == "`":
            if stack[-1] == "t":
                stack.pop()
                if not stack:
                    return src[start : i + 1], i + 1
            else:
                stack.append("t")
            i += 1
            continue
        if ch == "$" and src[i : i + 2] == "${":
            stack.append("b")
            bdepth.append(1)
            i += 2
            continue
        if stack[-1] == "b":
            if ch == "{":
                bdepth[-1] += 1
            elif ch == "}":
                bdepth[-1] -= 1
                if bdepth[-1] == 0:
                    bdepth.pop()
                    stack.pop()
            i += 1
            continue
        i += 1
    return src[start:i], i


def scan_quoted(src: str, start: int) -> tuple[str, int]:
    """Scan a '...' or "..." literal from ``src[start]``."""
    quote = src[start]
    i = start + 1
    while i < len(src):
        ch = src[i]
        if ch == "\\":
            i += 2
            continue
        if ch == quote:
            return src[start : i + 1], i + 1
        if ch == "\n":  # unterminated on one line — stop honestly
            return src[start:i], i
        i += 1
    return src[start:i], i


def _find_hole_end(s: str, start: int) -> int:
    """End index of a ``${...}`` hole at ``start`` (brace-depth aware)."""
    depth = 1
    i = start + 2
    while i < len(s) and depth > 0:
        ch = s[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
        i += 1
    return i


def normalize(literal: str) -> str:
    """Query-strip + placeholder-normalize a call-site literal.

    Hole policy (the honest distinction): a ``${...}`` hole that forms a
    path SEGMENT (preceded by ``/`` or followed by ``/``) is a path
    parameter -> ``{p}``; a hole at the end of the literal that does not
    continue the path (the conditional-query / suffix builders like
    ``${aware ? `?aware=...` : ""}`` and ``${suffix}``) is a QUERY-SIDE
    suffix -> dropped, leaving the true base path.
    """
    lit = literal.strip("`\"'")
    # drop a literal query string written before any hole
    out: list[str] = []
    i = 0
    n = len(lit)
    while i < n:
        ch = lit[i]
        if ch == "$" and lit[i : i + 2] == "${":
            end = _find_hole_end(lit, i)
            prev = out[-1] if out else ""
            nxt = lit[end : end + 1]
            if prev == "/" or nxt == "/":
                out.append("{p}")  # a real path segment hole
            # else: query/suffix-side hole — dropped
            i = end
            continue
        if ch == "?":
            # a literal query string begins at depth 0 — everything
            # after it is query-side, never part of the path
            break
        out.append(ch)
        i += 1
    lit = "".join(out)
    # OpenAPI-style placeholders normalize identically
    lit = re.sub(r"\{[^}]+\}", "{p}", lit)
    while "//" in lit:
        lit = lit.replace("//", "/")
    return lit.rstrip("/") or lit


def segments(normalized: str) -> list[str]:
    return [s for s in normalized.split("/") if s]


def strip_comments(src: str) -> str:
    """Blank // and /* */ comments, preserving strings/templates + newlines."""
    out: list[str] = []
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        if ch in "\"'`":
            if ch == "`":
                lit, end = scan_template(src, i)
            else:
                lit, end = scan_quoted(src, i)
            out.append(lit)
            i = end
            continue
        if ch == "/" and src[i : i + 2] == "//":
            j = src.find("\n", i)
            j = n if j == -1 else j
            out.append(" " * (j - i))
            i = j
            continue
        if ch == "/" and src[i : i + 2] == "/*":
            j = src.find("*/", i + 2)
            j = n if j == -1 else j + 2
            block = src[i:j]
            out.append(re.sub(r"[^\n]", " ", block))
            i = j
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def frontend_calls() -> list[CallSite]:
    sites: list[CallSite] = []
    for path in sorted(FRONTEND_SRC.rglob("*")):
        if path.suffix not in {".ts", ".tsx"} or path.name.endswith(".d.ts"):
            continue
        if "__tests__" in path.as_posix() or ".test." in path.name:
            continue  # production call sites only; tests are their own lane
        rel = path.relative_to(REPO).as_posix()
        src = strip_comments(
            path.read_text(encoding="utf-8", errors="replace")
        )
        # the enclosing-function map: line -> exported name
        fn_at: list[tuple[int, str]] = [(0, "<module>")]
        for i, line in enumerate(src.splitlines(), start=1):
            m = _FN_RE.match(line)
            if m:
                fn_at.append((i, m.group("name") or m.group("name2") or "<export>"))

        def fn_for(pos: int, _src: str = src, _fn_at=fn_at) -> tuple[str, int]:
            line_no = _src.count("\n", 0, pos) + 1
            fn = "<module>"
            for start_line, name in _fn_at:
                if start_line <= line_no:
                    fn = name
                else:
                    break
            return fn, line_no

        direct_spans: list[tuple[int, int]] = []
        for m in _CALL_HEAD_RE.finditer(src):
            pos = m.end()
            if pos >= len(src):
                continue
            ch = src[pos]
            if ch in "\"'":
                lit, end = scan_quoted(src, pos)
            elif ch == "`":
                lit, end = scan_template(src, pos)
            else:
                continue  # a computed path variable — see the indirect pass
            direct_spans.append((m.start(), end))
            if "/api/v1/" not in lit:
                continue
            fn, line_no = fn_for(m.start())
            sites.append(
                CallSite(
                    file=rel,
                    line=line_no,
                    verb=m.group("verb"),
                    literal=lit,
                    normalized=normalize(lit),
                    fn=fn,
                )
            )
        # the indirect pass: /api/v1 literals in expression positions that
        # are NOT direct call arguments (paths built into variables — e.g.
        # the jobs/runs conditional query builders). verb="any". Only
        # strings that START with /api/v1/ count: JSX text (backticked
        # code samples) and prose fragments never begin with the prefix.
        for m in re.finditer(r"[\"'`]", src):
            start = m.start()
            if any(a <= start < b for a, b in direct_spans):
                continue
            ch = src[start]
            if ch == "`":
                lit, end = scan_template(src, start)
            else:
                lit, end = scan_quoted(src, start)
            body = lit[1:-1] if len(lit) > 1 else ""
            if not body.startswith("/api/v1/"):
                continue
            fn, line_no = fn_for(start)
            sites.append(
                CallSite(
                    file=rel,
                    line=line_no,
                    verb="any",
                    literal=lit,
                    normalized=normalize(lit),
                    fn=fn,
                )
            )
    return sites


def match(site_norm_segs: list[str], op_segs: list[str]) -> bool:
    """Segment-list match: exact, or frontend-prefix + trailing params."""
    if site_norm_segs == op_segs:
        return True
    # a client may pass only a prefix when the backend path is longer,
    # but ONLY if the frontend's last consumed segment is a placeholder
    if len(site_norm_segs) < len(op_segs) and site_norm_segs[-1] == "{p}":
        return op_segs[: len(site_norm_segs)] == site_norm_segs
    return False


# --------------------------------------------------------------------------
# consumers (reverse import map)
# --------------------------------------------------------------------------
_IMPORT_RE = re.compile(r"""from\s+["'](?P<spec>[^"']+)["']""")


def importers_map() -> dict[str, list[str]]:
    """module (repo-relative) -> list of modules importing it."""
    edges: dict[str, list[str]] = {}
    files = [
        p
        for p in FRONTEND_SRC.rglob("*")
        if p.suffix in {".ts", ".tsx"} and not p.name.endswith(".d.ts")
    ]
    rels = {p.relative_to(FRONTEND_SRC).as_posix(): p for p in files}
    for p in files:
        rel = p.relative_to(FRONTEND_SRC).as_posix()
        text = p.read_text(encoding="utf-8", errors="replace")
        for m in _IMPORT_RE.finditer(text):
            spec = m.group("spec")
            if spec.startswith("@/"):
                target = spec[2:]
                candidates = [target, f"{target}.ts", f"{target}.tsx", f"{target}/index.ts"]
            elif spec.startswith("."):
                # resolve relative (best effort, one level)
                base = Path(rel).parent
                resolved = (base / spec).as_posix()
                resolved = re.sub(r"^\./", "", resolved)
                candidates = [resolved, f"{resolved}.ts", f"{resolved}.tsx"]
            else:
                continue
            for cand in candidates:
                if cand in rels:
                    edges.setdefault(cand, []).append(rel)
                    break
    return edges


# --------------------------------------------------------------------------
# the audit
# --------------------------------------------------------------------------
# The honest classification of every BACKEND-ONLY lane (no SPA caller).
# Each entry names WHY the lane ships backend-side without a frontend
# consumer — recorded, never laundered. A lane absent from this table
# renders with the "unclassified" marker so new lanes force a decision.
BACKEND_ONLY_REASONS: dict[str, str] = {
    # r426 (the 219th recorded run): the owner's standing directive
    # "implement the backend-only items" connected ALL THIRTEEN lanes
    # the R424/R425 audits had classified here — the amr organism
    # detail + providers + surveillance import + taxonomy-import
    # history, the ml report + feature-selection lanes, the AD
    # catalog, the workflow run detail, the database single-key
    # preference read, the runs environment-card + compare, the
    # capability detail, and the audit trail (each with its client
    # function, its UI consumer and its tests). The dict stays EMPTY
    # and the gate stays armed: a lane that ever ships backend-side
    # without a SPA caller again renders UNCLASSIFIED and fails the
    # check until an honest reason is recorded here.
    #
    # r753: the desktop host's graceful-stop lane.  The Tauri sidecar
    # supervisor (src-tauri/src/backend_manager.rs `terminate`) calls
    # POST /api/v1/system/shutdown with the session token when the app
    # closes or restarts its backend — it is a host-lifecycle control,
    # deliberately NOT a SPA workflow action, so it has no TypeScript
    # caller.  It stays behind the normal route guard (token + loopback
    # Host/Origin), and tests/api/test_system_shutdown.py pins it.
    "POST /api/v1/system/shutdown": (
        "desktop-host lifecycle: the Tauri sidecar supervisor requests the "
        "graceful backend stop on app close/restart (src-tauri/src/"
        "backend_manager.rs); not a SPA workflow action"
    ),
    # r773: the multi-task masked-label analyze lane. The engine and the
    # REST contract ship whole (tests/api/test_multitask_api.py drives the
    # real masked evaluation end to end); the SPA panel (client function,
    # generated types, the ML workspace lane and its bilingual strings) is
    # the registered next step in docs/QA/PART35_IMPLEMENTATION_REPORT.md —
    # recorded here rather than laundering the lane as connected.
    "POST /api/v1/ml/multitask/analyze": (
        "backend-first delivery: the masked-label multi-task analysis ships "
        "with its engine + REST contract + API tests; the SPA panel is the "
        "registered next step (PART35_IMPLEMENTATION_REPORT r773 entry)"
    ),
    # r774 (the part35-followups absorption): the card-export family —
    # dataset cards and model cards rendered as Markdown/HTML artifacts
    # through the datasets and ml routes. The engines and the twelve REST
    # variants ship whole (tests/api/test_card_export_api.py drives both
    # card kinds end to end, artifact download included); the SPA surface
    # (a card lane in the Datasets and Model workspaces) is the registered
    # next step — the capability registry records the same honesty
    # (ml.model_card / ml.dataset_card seated as "api").
    "POST /api/v1/datasets/{dataset_id}/dataset-card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "GET /api/v1/datasets/{dataset_id}/dataset-card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "POST /api/v1/datasets/{dataset_id}/card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "GET /api/v1/datasets/{dataset_id}/card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "POST /api/v1/datasets/dataset-card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "POST /api/v1/datasets/card": (
        "backend-first card export: the dataset card renders via the "
        "datasets route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "POST /api/v1/ml/card": (
        "backend-first card export: the model card renders via the ml "
        "route family with API tests; the SPA card lane is the registered "
        "next step (r774)"
    ),
    "POST /api/v1/ml/model-card": (
        "backend-first card export: the model card renders via the ml "
        "route family with API tests; the SPA card lane is the registered "
        "next step (r774)"
    ),
    "POST /api/v1/ml/trained/{model_id}/model-card": (
        "backend-first card export: the trained model's card renders via "
        "the ml route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "POST /api/v1/ml/trained/{model_id}/card": (
        "backend-first card export: the trained model's card renders via "
        "the ml route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "GET /api/v1/ml/trained/{model_id}/model-card": (
        "backend-first card export: the trained model's card renders via "
        "the ml route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    "GET /api/v1/ml/trained/{model_id}/card": (
        "backend-first card export: the trained model's card renders via "
        "the ml route family with API tests; the SPA card lane is the "
        "registered next step (r774)"
    ),
    # r774 (the part35-followups absorption): the workflow replay lane.
    # The stored-spec replay ships whole (engine + route + API tests);
    # the SPA replay action in the Workflow workspace is the registered
    # next step.
    "POST /api/v1/workflow/runs/{run_id}/replay": (
        "backend-first workflow replay: the stored-spec re-execution ships "
        "with its engine + REST contract + API tests; the SPA replay "
        "action is the registered next step (r774)"
    ),
}


def run_audit() -> dict[str, Any]:
    schema, ops, ws_paths = live_backend()

    # 1. contract parity (the drift gate re-verified)
    committed = json.loads(CONTRACT.read_text(encoding="utf-8"))
    parity = committed == schema

    # 2. frontend call sites
    sites = frontend_calls()
    calls_by_norm: dict[str, list[CallSite]] = {}
    for s in sites:
        calls_by_norm.setdefault(s.normalized, []).append(s)

    # 3. guard + test corpora
    guard_text = "\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in sorted(ROOT_TESTS.glob(GUARD_GLOB))
    )
    api_test_text = "\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in sorted(API_TESTS.glob("test_*.py"))
    )
    root_test_text = "\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in sorted(ROOT_TESTS.glob("test_*.py"))
    )
    apidts_text = APIDTS.read_text(encoding="utf-8", errors="replace") if APIDTS.exists() else ""
    importers = importers_map()

    def guard_hit(path: str) -> bool:
        probes = {path, path.split("{")[0].rstrip("/")}
        return any(p and p in guard_text for p in probes)

    def api_test_hit(path: str) -> bool:
        probes = {path, path.split("{")[0].rstrip("/")}
        return any(p and (p in api_test_text or p in root_test_text) for p in probes)

    def ui_consumers(callers: list[CallSite]) -> list[str]:
        found: set[str] = set()
        for c in callers:
            mod = c.file.replace("frontend/src/", "")
            for imp in importers.get(mod, []):
                found.add(imp)
            # one more hop: features importing a barrel that re-exports
            for imp in importers.get(mod.replace("/client", ""), []):
                found.add(imp)
        return sorted(found)

    rows: list[dict[str, Any]] = []
    matched_sites: set[int] = set()
    for op in ops:
        op_segs = segments(normalize(op.path))
        callers: list[CallSite] = []
        for s in sites:
            if id(s) in matched_sites:
                continue
            if s.verb != "any" and VERB_MAP.get(s.verb) != op.method:
                continue
            if match(segments(s.normalized), op_segs):
                callers.append(s)
        for c in callers:
            matched_sites.add(id(c))
        op_id_pin = f'operations["{op.operation_id}"]' in apidts_text if op.operation_id else False
        schema_pins: list[str] = []
        if op.request_schema:
            schema_pins.append(op.request_schema)
        schema_pins.extend(op.response_schemas)
        schema_ok = all(f'"{name}"' in apidts_text for name in schema_pins) if schema_pins else True
        consumers = ui_consumers(callers)
        row = {
            "method": op.method,
            "path": op.path,
            "operation_id": op.operation_id,
            "backend": f"{op.module}:{op.line}",
            "callers": [f"{c.file.split('frontend/src/')[-1]}:{c.line} {c.fn}()" for c in callers],
            "callers_raw": callers,
            "op_pin": op_id_pin,
            "schema_pin": schema_ok,
            "guard": guard_hit(op.path),
            "api_test": api_test_hit(op.path),
            "consumers": consumers,
        }
        if callers and op_id_pin and schema_ok:
            verdict = "CONNECTED"
        elif callers and not (op_id_pin and schema_ok):
            verdict = "CONTRACT-GAP"
        else:
            verdict = "BACKEND-ONLY"
        row["verdict"] = verdict
        rows.append(row)

    # 4. reverse orphans: frontend call sites with no backend op
    orphans: list[CallSite] = []
    ws_norm = {normalize(p) for p in ws_paths}
    for s in sites:
        if id(s) in matched_sites:
            continue
        s_segs = segments(s.normalized)
        hit = any(
            (s.verb == "any" or VERB_MAP.get(s.verb) == op.method)
            and match(s_segs, segments(normalize(op.path)))
            for op in ops
        )
        ws_hit = s.normalized in ws_norm or any(
            s.normalized.startswith(w.rstrip("{p}") ) and w.startswith(s.normalized.split("{p}")[0])
            for w in ws_norm
        )
        if not (hit or ws_hit):
            orphans.append(s)

    return {
        "schema": schema,
        "ops": ops,
        "ws_paths": ws_paths,
        "parity": parity,
        "sites": sites,
        "rows": rows,
        "orphans": orphans,
        "counts": {
            "paths": len(schema["paths"]),
            "operations": len(ops),
            "schemas": len(schema.get("components", {}).get("schemas", {})),
            "call_sites": len(sites),
            "connected": sum(1 for r in rows if r["verdict"] == "CONNECTED"),
            "contract_gap": sum(1 for r in rows if r["verdict"] == "CONTRACT-GAP"),
            "backend_only": sum(1 for r in rows if r["verdict"] == "BACKEND-ONLY"),
            "unclassified": sum(
                1
                for r in rows
                if r["verdict"] == "BACKEND-ONLY"
                and f"{r['method']} {r['path']}" not in BACKEND_ONLY_REASONS
            ),
            "orphans": len(orphans),
        },
    }


# --------------------------------------------------------------------------
# report rendering
# --------------------------------------------------------------------------
def render_report(
    a: dict[str, Any],
    head: str,
    round_label: str = ROUND_LABEL,
) -> str:
    c = a["counts"]
    lines: list[str] = []
    ap = lines.append
    ap(f"# BACKEND-TO-FRONTEND CONNECTION AUDIT — round {round_label}")
    ap("")
    ap("Executed on the standing directive: *\"thoroughly check the connection of")
    ap("backend to frontend codes one by one (ignore previous reports and do the")
    ap("entire check from the beginning)\"*. Every row in this report is derived")
    ap("from LIVE evidence produced by `tools/connection_audit.py` at HEAD")
    ap(f"`{head}` — the real app assembled in-memory, the committed contract")
    ap("compared byte-for-byte, every frontend call site parsed, each HTTP")
    ap("operation checked individually. No earlier traceability document was")
    ap("read or imported; this is the from-the-beginning check the directive")
    ap("ordered.")
    ap("")
    ap("## 1. Method")
    ap("")
    ap("1. **Backend inventory (live)** — `pharmaml.api.create_app()` assembles the")
    ap("   real router tree; the OpenAPI schema and the route table are read from")
    ap("   the in-memory app (never from a stale copy). Every `APIRoute` yields")
    ap("   method + path + operationId + the handler's source module and line.")
    ap("2. **Contract parity** — `contracts/openapi.json` (the committed contract,")
    ap("   drift-gated by `tests/api/test_contracts.py`) is compared for equality")
    ap("   against the live schema.")
    ap("3. **Frontend inventory** — every `.ts`/`.tsx` file under `frontend/src` is")
    ap("   scanned for `api.get/post/put/delete/postForm/raw` call sites (quoted")
    ap("   and template literals); each site records file, line, verb, the raw")
    ap("   literal, its query-stripped `${…}`→`{p}` normalization, and the")
    ap("   enclosing exported client function.")
    ap("4. **Per-operation check (the one-by-one pass)** — for each of the")
    ap(f"   {c['operations']} live operations: the backend anchor, the frontend")
    ap("   caller(s) (verb-matched, segment-normalized), the generated-type pin")
    ap("   (`operations[\"<id>\"]` + every referenced schema name present in")
    ap("   `frontend/src/types/api.d.ts`), the Python drift-guard pin")
    ap("   (`tests/test_frontend_*.py`), the API-test coverage (`tests/api/`),")
    ap("   and the UI consumers (the reverse import map over `frontend/src`).")
    ap("5. **Reverse orphan check** — every frontend call site must resolve to a")
    ap("   live backend route (HTTP or the WebSocket lane). Unresolved sites are")
    ap("   reported as orphans — a call to a route that does not exist would be a")
    ap("   real defect, and is never laundered.")
    ap("")
    ap("## 2. Headline verdict")
    ap("")
    ap("| Lane | Count | Verdict |")
    ap("| --- | ---: | --- |")
    ap(f"| Live OpenAPI paths | {c['paths']} | measured |")
    ap(f"| Live HTTP operations (method × path) | {c['operations']} | measured |")
    ap(f"| Live schema components | {c['schemas']} | measured |")
    ap(f"| Frontend API call sites | {c['call_sites']} | parsed |")
    ap(f"| Committed contract == live schema | {'YES' if a['parity'] else 'NO — DRIFT'} | {'VERIFIED' if a['parity'] else 'FAIL'} |")
    ap(f"| Operations CONNECTED (caller + type pins) | {c['connected']} | see §3 |")
    ap(f"| Operations BACKEND-ONLY (no frontend caller) | {c['backend_only']} | classified §5 |")
    ap(f"| Operations with a CONTRACT-GAP | {c['contract_gap']} | {'none' if c['contract_gap'] == 0 else 'FAIL — see §6'} |")
    ap(f"| Frontend orphan call sites | {c['orphans']} | {'none' if c['orphans'] == 0 else 'FAIL — see §7'} |")
    ap(f"| WebSocket lanes | {len(a['ws_paths'])} | {', '.join(a['ws_paths'])} |")
    ap("")
    ap("## 3. The one-by-one connection table")
    ap("")
    ap("Columns: **B** = backend anchor (module:line of the handler) · **F** =")
    ap("frontend caller (client file:line → function) · **T** = generated-type pin")
    ap("(operationId + every referenced schema in `api.d.ts`) · **G** = Python")
    ap("drift-guard pin · **A** = API-test coverage · **U** = UI consumers (count")
    ap("of feature/hook modules importing the client).")
    ap("")

    # group rows by domain (second path segment)
    def domain(row: dict[str, Any]) -> str:
        parts = row["path"].split("/")
        return parts[2] if len(parts) > 2 else "misc"

    current = None
    for row in sorted(a["rows"], key=lambda r: (domain(r), r["path"], r["method"])):
        d = domain(row)
        if d != current:
            current = d
            ap(f"### `{d}`")
            ap("")
            ap("| # | Method | Path | B | F | T | G | A | U | Verdict |")
            ap("| --:| --- | --- | --- | --- | :-: | :-: | :-: | --:| --- |")
        idx = a["rows"].index(row) + 1
        callers = (
            "<br>".join(
                f"`{c.file.split('frontend/src/')[-1]}:{c.line} {c.fn}()`"
                + (" *(indirect)*" if c.verb == "any" else "")
                for c in row["callers_raw"]
            )
            if row["callers_raw"]
            else "—"
        )
        t = "✓" if (row["op_pin"] and row["schema_pin"]) else (
            "op✓/sch✗" if row["op_pin"] else "✗"
        )
        g = "✓" if row["guard"] else "—"
        at = "✓" if row["api_test"] else "—"
        u = str(len(row["consumers"])) if row["consumers"] else "—"
        ap(
            f"| {idx} | {row['method']} | `{row['path']}` | `{row['backend']}` "
            f"| {callers} | {t} | {g} | {at} | {u} | **{row['verdict']}** |"
        )
    ap("")

    backend_only = [r for r in a["rows"] if r["verdict"] == "BACKEND-ONLY"]
    ap("## 4. BACKEND-ONLY lanes (no frontend REST caller — classified)")
    ap("")
    if not backend_only:
        ap("None — every live HTTP operation has a frontend caller.")
    else:
        ap("These lanes ship in the backend contract (schema + api tests)")
        ap("without a SPA call site. Every one is classified below with its")
        ap("reason — recorded honestly, never laundered as \"connected\". A")
        ap("lane missing from the classification table renders as")
        ap("**UNCLASSIFIED** (the check gate fails on it).")
        ap("")
        ap("| Method | Path | Backend anchor | Why it has no SPA caller |")
        ap("| --- | --- | --- | --- |")
        unclassified = 0
        for r in backend_only:
            key = f"{r['method']} {r['path']}"
            reason = BACKEND_ONLY_REASONS.get(key)
            if reason is None:
                reason = "**UNCLASSIFIED — add the honest reason to BACKEND_ONLY_REASONS**"
                unclassified += 1
            ap(f"| {r['method']} | `{r['path']}` | `{r['backend']}` | {reason} |")
        if unclassified:
            a["counts"]["unclassified"] = unclassified
    ap("")
    ap("## 5. CONTRACT-GAP lanes")
    ap("")
    gaps = [r for r in a["rows"] if r["verdict"] == "CONTRACT-GAP"]
    if not gaps:
        ap("None — every operation with a frontend caller carries its")
        ap("generated-type pins (operationId + schemas in `api.d.ts`).")
    else:
        for r in gaps:
            ap(f"- `{r['method']} {r['path']}` op_pin={r['op_pin']} schema_pin={r['schema_pin']}")
    ap("")
    ap("## 6. Frontend orphan call sites")
    ap("")
    if not a["orphans"]:
        ap("None — every parsed frontend API call resolves to a live backend")
        ap("route (HTTP or WebSocket).")
    else:
        for o in a["orphans"]:
            ap(f"- `{o.file}:{o.line}` {o.verb} `{o.literal}` (in {o.fn}())")
    ap("")
    ap("## 7. UI consumer map (the clients and their importers)")
    ap("")
    ap("| Client module | Importing feature/hook modules |")
    ap("| --- | --- |")
    seen: set[str] = set()
    for row in sorted(a["rows"], key=lambda r: r["path"]):
        for c in row["callers_raw"]:
            mod = c.file.replace("frontend/src/", "")
            if mod in seen:
                continue
            seen.add(mod)
            consumers = row["consumers"]
            ap(f"| `{mod}` | {', '.join(f'`{x}`' for x in consumers) if consumers else '—'} |")
    ap("")
    ap("## 8. Reproduction")
    ap("")
    ap("```bash")
    ap("cd pharma-ml-toolkit")
    ap("python tools/connection_audit.py --report   # regenerate this file")
    ap("python tools/connection_audit.py --check    # CI-style gate (exit 1 on red lanes)")
    ap("```")
    ap("")
    ap(f"Generated at HEAD `{head}` — round {round_label}.")
    ap("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--report" not in argv and "--check" not in argv:
        print(__doc__)
        print("pass --report or --check")
        return 2
    import subprocess

    head = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        capture_output=True,
        text=True,
        cwd=REPO,
        check=False,
    ).stdout.strip()[:8]
    audit = run_audit()
    c = audit["counts"]
    print(
        f"paths={c['paths']} ops={c['operations']} schemas={c['schemas']} "
        f"sites={c['call_sites']} connected={c['connected']} "
        f"backend_only={c['backend_only']} "
        f"unclassified={c.get('unclassified', 0)} "
        f"contract_gap={c['contract_gap']} "
        f"orphans={c['orphans']} parity={audit['parity']}"
    )
    red = (
        (not audit["parity"])
        or c["contract_gap"] > 0
        or c["orphans"] > 0
        or c.get("unclassified", 0) > 0
    )
    if "--report" in argv:
        out = REPORT
        round_label = ROUND_LABEL
        if "--out" in argv:
            idx = argv.index("--out")
            if idx + 1 < len(argv):
                out = REPO / argv[idx + 1]
        if "--round" in argv:
            ridx = argv.index("--round")
            if ridx + 1 < len(argv):
                round_label = argv[ridx + 1]
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(render_report(audit, head, round_label), encoding="utf-8")
        print(f"report written: {out.relative_to(REPO)}")
    if "--check" in argv:
        if red:
            print(
                "CHECK FAILED: parity/contract-gap/orphan/unclassified lanes are red"
            )
            return 1
        print(
            "CHECK PASSED: zero contract gaps, zero orphans, zero unclassified "
            "backend-only lanes, contract parity holds"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
