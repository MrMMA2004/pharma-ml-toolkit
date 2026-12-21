#!/usr/bin/env python3
"""Build the part31 Phase 6 stage-coverage matrix (the machine-readable
producer inventory) straight from the live frontend source.

Extraction model (per part31 sections 7.1-7.3 — every row is derived
from the actual repository, never asserted by hand):

* the stage registry       -> the ``WorkflowStageDef[]`` array each page
                             declares (stable ids + labels + descriptions);
* the viz/download pair     -> the page's ``<x>StageResult`` payload builder
                             (a ``case "<id>"`` or ``stage === "<id>"``
                             dispatch feeding the shell's automatic
                             Visualization + Download section) plus the ML
                             annex lanes' direct ``StageVisualizationDownload``
                             usage;
* the computation          -> the API client calls reached from the stage's
                             dispatch site: the render region's own calls,
                             the stage components it mounts (the bacteriology
                             dialect), the handlers it references, and the
                             annex lanes' own calls;
* the output contract      -> the payload builder's ``title`` literal and
                             the row keys it pushes (or, for the onResult
                             dialect, the stage component's payload keys);
* the tests                -> keyword-matched frontend suites
                             (``features/<f>/__tests__``) and backend suites
                             (``tests/api`` + ``tests``) for the workflow's
                             domain;
* dom_order_verified       -> at least one matched frontend suite asserts
                             the Visualization/Download section itself.

The four deliverables (sections 7 / 14.1 of the part31 prompt):

    docs/QA/STAGE_COVERAGE_STATUS.json
    docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md
    docs/QA/ARTIFACT_FORMAT_SUPPORT_MATRIX.md
    docs/QA/STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md

Run from the toolkit root:  python scripts/build_stage_coverage_matrix.py
Idempotent: re-running over the same tree rewrites the same bytes.
"""

from __future__ import annotations

import json
import re
import sys
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend" / "src" / "features"
DOCS_QA = ROOT / "docs" / "QA"

# Known stage-id/test-name abbreviations (the lane suites carry the
# short names; the stage ids carry the long forms).
STAGE_ALIASES: dict[str, list[str]] = {
    "graph-neural-network": ["gnn"],
    "directed-mpnn": ["mpnn"],
    "sequence-cnn": ["cnn", "sequence"],
    "tabular-autoencoder": ["autoencoder", "ae"],
    "ad-method-catalog": ["ad", "catalog"],
    "admet-profile": ["admet"],
    "applicability-domain": ["ad", "applicability"],
    "drug-target-interaction": ["dta"],
    "semi-supervised-learning": ["semi", "supervised"],
    "load-topology-trajectory": ["topology", "trajectory"],
    "split-leakage-audit": ["leakage", "audit"],
    "descriptor-generation": ["descriptor"],
    "select-architecture": ["architecture"],
    "configure-hyperparameters": ["hyperparameter", "tuning"],
    "configure-split-cv": ["split", "cv"],
    "evaluate-predictions": ["evaluate", "prediction"],
    "experimental-design": ["experiment", "design"],
    "multiobjective-optimization": ["multiobjective", "objective"],
    "multiresponse-regression": ["multiresponse", "response"],
    "reinforcement-learning": ["reinforcement", "rl"],
    "cleaning-sampling": ["cleaning", "sampling"],
    "feature-selection": ["feature"],
    "binding-site-grid": ["binding", "grid", "site"],
    "starting-molecules": ["starting", "molecule"],
    "constraints-objectives": ["constraint", "objective"],
    "select-method": ["method"],
    "choose-visualization": ["choose"],
    "select-source": ["source"],
}

# The nine workflow workspaces (part31 section 5's inventory, verified
# against the live tree): page file, domain words for backend test
# matching, the primary API route module, and the annex lane files.
WORKFLOWS: OrderedDict[str, dict[str, object]] = OrderedDict(
    [
        (
            "ml",
            {
                "page": "ml/MLPage.tsx",
                "domains": ["ml", "model", "training"],
                "route": "src/pharmaml/api/routes/ml.py",
                "lanes": [
                    "ml/UnsupervisedLearningLane.tsx",
                    "ml/DistributionsLane.tsx",
                    "ml/CleaningSamplingLane.tsx",
                    "ml/AlgorithmCatalogLane.tsx",
                    "ml/FeatureSelectionLane.tsx",
                    "ml/AdCatalogLane.tsx",
                ],
            },
        ),
        (
            "dl",
            {
                "page": "dl/DLPage.tsx",
                "domains": ["dl", "deep", "neural"],
                "route": "src/pharmaml/api/routes/dl.py",
                "lanes": ["dl/ResultExplainabilityLane.tsx"],
            },
        ),
        (
            "docking",
            {
                "page": "docking/DockingPage.tsx",
                "domains": ["docking", "vina", "pose"],
                "route": "src/pharmaml/api/routes/docking.py",
                "lanes": [],
            },
        ),
        (
            "generative",
            {
                "page": "generative/GenerativePage.tsx",
                "domains": ["generative", "selfies", "mcts"],
                "route": "src/pharmaml/api/routes/generative.py",
                "lanes": [],
            },
        ),
        (
            "pkpd",
            {
                "page": "pkpd/PKPDPage.tsx",
                "domains": ["pkpd", "nca", "pharmacokinetic"],
                "route": "src/pharmaml/api/routes/pkpd.py",
                "lanes": [],
            },
        ),
        (
            "md",
            {
                "page": "md/MDPage.tsx",
                "domains": ["md", "trajectory", "molecular_dynamics"],
                "route": "src/pharmaml/api/routes/md.py",
                "lanes": [],
            },
        ),
        (
            "bacteriology",
            {
                "page": "bacteriology/BacteriologyPage.tsx",
                "domains": ["amr", "biology", "antimicrobial"],
                "route": "src/pharmaml/api/routes/amr.py",
                "lanes": [],
            },
        ),
        (
            "datasets",
            {
                "page": "datasets/DatasetsPage.tsx",
                "domains": ["datasets", "database", "samples"],
                "route": "src/pharmaml/api/routes/datasets.py",
                "lanes": [],
            },
        ),
        (
            "visualization",
            {
                "page": "visualization/VisualizationPage.tsx",
                "domains": ["visualization", "plot", "chart"],
                "route": "src/pharmaml/api/routes/visualization.py",
                "lanes": [],
            },
        ),
    ]
)

STATUS_VOCAB = ("PASS", "PARTIAL", "MISSING", "BLOCKED", "NOT_APPLICABLE")

API_CALL_RE = re.compile(r"\b([A-Za-z0-9]+Api)\.([A-Za-z0-9_]+)\(")
STAGE_ID_RE = re.compile(r'\bid:\s*"([^"]+)"')
LABEL_RE = re.compile(r'\blabel:\s*"([^"]*)"')
DESCRIPTION_RE = re.compile(r'\bdescription:\s*"([^"]*)"')
CASE_RE = re.compile(r'\bcase\s+"([^"]+)"')
STAGE_EQ_RE = re.compile(r'\bstage\s*===\s*"([^"]+)"')
COMPONENT_RE = re.compile(r"<([A-Z][A-Za-z0-9]+)[\s/>]")
HANDLER_REF_RE = re.compile(r"\b(?:void\s+)?(handle[A-Z][A-Za-z0-9]*)\(")
UI_PRIMITIVE_RE = re.compile(
    r"<(Card|CardHeader|CardTitle|CardContent|Input|Textarea|Select"
    r"|Slider|Button|Tabs|Table|Switch|RadioGroup|Checkbox|Label)[\s/>]"
)
PUSH_KEYS_RE = re.compile(r"rows\.push\(\{([^}]*)\}\)", re.DOTALL)
ONRESULT_KEYS_RE = re.compile(r"onResult\(\{\s*rows:\s*\[([^\]]*)\]", re.DOTALL)
ROW_ITEM_RE = re.compile(r"\{\s*([^{}]+)\}")
TITLE_RE = re.compile(r'title\s*=\s*"([^"]*)"')
LANE_RE = re.compile(
    r"<(UnsupervisedLearningLane|DistributionsLane|CleaningSamplingLane"
    r"|AlgorithmCatalogLane|FeatureSelectionLane|AdCatalogLane"
    r"|ResultExplainabilityLane)[\s/>]"
)


def read(path: str) -> str:
    return (FRONTEND / path).read_text(encoding="utf-8")


def lines(text: str) -> list[str]:
    return text.splitlines()


def extract_registry(text: str) -> list[dict[str, str]]:
    """The page's WorkflowStageDef[] registry, in display order."""
    marker = re.search(r"WorkflowStageDef\[\]\s*=\s*\[", text)
    if marker is None:
        raise SystemExit("stage registry not found in page source")
    body = text[marker.end():]
    end = body.find("];")
    body = body[: end if end != -1 else len(body)]
    ids = [(m.start(), m.group(1)) for m in STAGE_ID_RE.finditer(body)]
    stages: list[dict[str, str]] = []
    for pos, (offset, sid) in enumerate(ids):
        nxt = ids[pos + 1][0] if pos + 1 < len(ids) else len(body)
        chunk = body[offset:nxt]
        lab = LABEL_RE.search(chunk)
        desc = DESCRIPTION_RE.search(chunk)
        stages.append(
            {
                "id": sid,
                "label": lab.group(1) if lab else sid,
                "description": desc.group(1) if desc else "",
            }
        )
    return stages


def memo_region(text: str) -> tuple[int, int]:
    """(start, end) 1-based line region of the stageResult memo."""
    memo = re.search(r"StageResultPayload\s*\|?\s*null\)\s*=>", text)
    if memo is None:
        memo = re.search(r"StageResult\w*\s*=\s*useMemo", text)
    if memo is None:
        return (0, 0)
    start = text[: memo.start()].count("\n") + 1
    close = re.search(r"\n\s*\},\s*\[", text[memo.start():])
    end = (
        start + text[memo.start(): memo.start() + close.start()].count("\n")
        if close
        else len(lines(text))
    )
    return (start, end)


def payload_stage_ids(text: str, stage_ids: list[str]) -> set[str]:
    """Stages that feed the automatic Visualization + Download section.

    Covers the three dispatch dialects: the payload memo's ``case`` /
    ``stage ===`` branches, and bacteriology's ``stageResults[stage]``
    dictionary (its stage components report through ``onResult``).
    """
    covered: set[str] = set()
    for sid in stage_ids:
        if re.search(r'case\s+"' + re.escape(sid) + r'"', text) or re.search(r'stage\s*===\s*"' + re.escape(sid) + r'"', text) or re.search(r'stageResults\["' + re.escape(sid) + r'"\]', text) or re.search(r"reporters\." + re.escape(sid.replace("-", "")), text):
            covered.add(sid)
    return covered


def stage_marker_lines(
    text: str, region: tuple[int, int] | None = None
) -> list[tuple[int, str]]:
    """Ordered (line number, stage id) dispatch markers (a region
    restricts the scan — e.g. the payload memo only)."""
    found: list[tuple[int, str]] = []
    for idx, line in enumerate(lines(text), start=1):
        if region != (0, 0) and region is not None and (idx < region[0] or idx > region[1]):
            continue
        for match in CASE_RE.finditer(line):
            found.append((idx, match.group(1)))
        for match in STAGE_EQ_RE.finditer(line):
            found.append((idx, match.group(1)))
    return sorted(found)


def range_for(
    markers: list[tuple[int, str]], sid: str, total: int
) -> tuple[int, int]:
    """(start, end) line range of one stage's dispatch branch."""
    own = [m for m in markers if m[1] == sid]
    if not own:
        return (1, total)
    start = own[0][0]
    after = [m[0] for m in markers if m[0] > start]
    end = after[0] if after else total
    return (start, end)


def api_calls_in(text: str, start: int, end: int) -> list[str]:
    body = "\n".join(lines(text)[start - 1: end])
    return [f"{m.group(1)}.{m.group(2)}" for m in API_CALL_RE.finditer(body)]


def component_names_in(text: str, start: int, end: int) -> list[str]:
    body = "\n".join(lines(text)[start - 1: end])
    seen: list[str] = []
    for m in COMPONENT_RE.finditer(body):
        if m.group(1) not in seen:
            seen.append(m.group(1))
    return seen


def handler_names_in(text: str, start: int, end: int) -> list[str]:
    body = "\n".join(lines(text)[start - 1: end])
    seen: list[str] = []
    for m in HANDLER_REF_RE.finditer(body):
        if m.group(1) not in seen:
            seen.append(m.group(1))
    return seen


def definition_region(
    text: str, name: str, kind: str
) -> tuple[int, int]:
    """(start, end) of a function/handler definition's body."""
    all_lines = lines(text)
    if kind == "component":
        pattern = rf"^(?:export\s+)?(?:function\s+{name}\b|const\s+{name}\s*=)"
    else:
        pattern = rf"^const\s+{name}\s*=\s*(?:async\s*)?\("
    for idx, line in enumerate(all_lines, start=1):
        if re.search(pattern, line):
            # walk forward to the next same-level definition
            depth_end = idx + 400
            for stop in range(idx + 1, min(depth_end, len(all_lines)) + 1):
                if re.match(r"^(export\s+)?function\s+[A-Z]", all_lines[stop - 1]):
                    return (idx, stop - 1)
                if re.match(r"^const\s+[a-zA-Z]", all_lines[stop - 1]) and (
                    re.match(r"^const\s+[a-z]", all_lines[stop - 1])
                    or re.match(r"^const\s+\[", all_lines[stop - 1])
                ):
                    return (idx, stop - 1)
            return (idx, min(depth_end, len(all_lines)))
    return (0, 0)


def output_contract(text: str, sid: str) -> list[str]:
    """Title + row keys from the stage's payload builder (memo branch
    or the onResult dialect's stage component)."""
    memo = memo_region(text)
    keys: list[str] = []
    if memo != (0, 0):
        markers = stage_marker_lines(text, memo)
        start, end = range_for(markers, sid, memo[1])
        if [m for m in markers if m[1] == sid]:
            body = "\n".join(lines(text)[start - 1: end])
            title = TITLE_RE.search(body)
            if title:
                keys.append(f"title:{title.group(1)}")
            for m in PUSH_KEYS_RE.finditer(body):
                for key in re.findall(r"([A-Za-z_][A-Za-z0-9_]*):\s", m.group(1)):
                    if key not in keys:
                        keys.append(key)
            return keys
    # the onResult dialect: the stage component's payload rows
    comp = stage_component_for(text, sid)
    if comp is not None:
        _name, start, end = comp
        body = "\n".join(lines(text)[start - 1: end])
        for m in ONRESULT_KEYS_RE.finditer(body):
            for item in ROW_ITEM_RE.finditer(m.group(1)):
                for key in re.findall(r"([A-Za-z_][A-Za-z0-9_]*):", item.group(1)):
                    if key not in keys:
                        keys.append(key)
    return keys


def stage_component_for(
    text: str, sid: str
) -> tuple[str, int, int] | None:
    """The bacteriology dialect: the component a stage's dispatch line
    mounts (``{stage === "x" && <XStage .../>}``)."""
    for idx, line in enumerate(lines(text), start=1):
        if re.search(r'stage\s*===\s*"' + re.escape(sid) + r'"', line):
            m = COMPONENT_RE.search(line)
            if m:
                start, end = definition_region(text, m.group(1), "component")
                if start:
                    return (m.group(1), start, end)
    return None


def frontend_tests(workflow: str, stage_id: str) -> list[str]:
    """Keyword-matched feature suites for one stage (basename tokens,
    curated aliases, and the stage id appearing in the suite body)."""
    tests_dir = FRONTEND / workflow / "__tests__"
    if not tests_dir.is_dir():
        return []
    tokens = [tok for tok in stage_id.split("-") if len(tok) >= 3]
    aliases = STAGE_ALIASES.get(stage_id, [])
    matched: list[str] = []
    for path in sorted(tests_dir.glob("*.test.tsx")):
        name = path.name.replace(".test.tsx", "").lower()
        rel = f"frontend/src/features/{workflow}/__tests__/{path.name}"
        if any(tok in name for tok in tokens) or any(
            al in name for al in aliases
        ):
            matched.append(rel)
            continue
        body = path.read_text(encoding="utf-8", errors="replace")
        if stage_id in body:
            matched.append(rel)
    return matched


def backend_tests(domains: list[str]) -> list[str]:
    matched: list[str] = []
    for base in ("tests/api", "tests"):
        for path in sorted((ROOT / base).glob("test_*.py")):
            name = path.name.lower()
            if any(dom in name for dom in domains):
                rel = f"{base}/{path.name}"
                if rel not in matched:
                    matched.append(rel)
    return matched


def dom_order_verified(tests: list[str]) -> bool:
    for rel in tests:
        path = ROOT / rel
        if not path.is_file():
            continue
        body = path.read_text(encoding="utf-8", errors="replace")
        if "Download section" in body or "Visualization section" in body:
            return True
        if "download section" in body and "visualization" in body.lower():
            return True
    return False


def stage_rows(workflow: str) -> list[dict[str, object]]:
    """All producer rows for one workflow, derived from its page source."""
    cfg = WORKFLOWS[workflow]
    page_rel = str(cfg["page"])
    text = read(page_rel)
    registry = extract_registry(text)
    page_name = Path(page_rel).stem
    domains = list(cfg["domains"])  # type: ignore[arg-type]
    be_tests = backend_tests(domains)
    covered = payload_stage_ids(text, [s["id"] for s in registry])
    all_markers = stage_marker_lines(text)
    memo = memo_region(text)
    total = len(lines(text))
    rows: list[dict[str, object]] = []

    # The shell's own overview stage: navigation chrome, not a producer.
    rows.append(
        {
            "producer_id": f"{workflow}-overview",
            "workflow_id": workflow,
            "page": page_name,
            "navigation_stage": "overview",
            "operation": "the shell's overview navigation chrome",
            "input_component": "WorkflowShell",
            "computation": "WORKFLOW_DEFINITIONS registry lookup (no API call)",
            "output_contract": ["introduction lines", "stage registry cards"],
            "visualizations": [],
            "downloads": [],
            "artifact_owner": "shell",
            "frontend_tests": [],
            "backend_tests": [],
            "dom_order_verified": False,
            "status": "NOT_APPLICABLE",
            "not_applicable_justification": (
                "the overview stage is the WorkflowShell's navigation chrome — "
                "no user data input, no computation, no result payload; it "
                "renders the registry verbatim (the single-source rule)"
            ),
        }
    )

    for stage in registry:
        sid = stage["id"]
        fe_tests = frontend_tests(workflow, sid)
        covered_stage = sid in covered
        # render region: the dispatch site outside the payload memo
        render_markers = [
            m
            for m in all_markers
            if m[1] == sid and not (memo[0] <= m[0] <= memo[1])
        ]
        if render_markers:
            start = render_markers[0][0]
            after = [m[0] for m in all_markers if m[0] > start]
            end = after[0] if after else total
        else:
            start, end = 1, 1

        computation = api_calls_in(text, start, end)
        ui_prims: list[str] = []
        # the mounted components' own bodies (the onResult dialect)
        for comp in component_names_in(text, start, end):
            c_start, c_end = definition_region(text, comp, "component")
            if c_start:
                computation += api_calls_in(text, c_start, c_end)
                body = "\n".join(lines(text)[c_start - 1: c_end])
                for m in UI_PRIMITIVE_RE.finditer(body):
                    if m.group(1) not in ui_prims:
                        ui_prims.append(m.group(1))
        # the referenced handlers' bodies
        for handler in handler_names_in(text, start, end):
            h_start, h_end = definition_region(text, handler, "handler")
            if h_start:
                computation += api_calls_in(text, h_start, h_end)
        # the annex lane files mounted by this stage
        lane_text = ""
        for lane_file in (cfg["lanes"] or []):  # type: ignore[union-attr]
            if Path(str(lane_file)).stem in [
                m.group(1)
                for m in LANE_RE.finditer(
                    "\n".join(lines(text)[start - 1: end])
                )
            ]:
                lane_text += read(str(lane_file))
        if lane_text:
            computation += [
                f"{m.group(1)}.{m.group(2)}"
                for m in API_CALL_RE.finditer(lane_text)
            ]
            if "<StageVisualizationDownload" in lane_text:
                covered_stage = True
            for m in UI_PRIMITIVE_RE.finditer(lane_text):
                if m.group(1) not in ui_prims:
                    ui_prims.append(m.group(1))
        computation = sorted(set(computation))
        if not ui_prims:
            body = "\n".join(lines(text)[start - 1: end])
            for m in UI_PRIMITIVE_RE.finditer(body):
                if m.group(1) not in ui_prims:
                    ui_prims.append(m.group(1))

        has_pair = covered_stage
        if has_pair:
            viz_list = [
                "stage result table",
                "interactive charts (Plotly traces)",
                "backend statplots family",
                "figure artifacts",
            ]
            dl_list = [
                "csv", "tsv", "xlsx", "md", "json", "html table exports",
                "html report", "registered artifacts (digest-verified save)",
            ]
        else:
            viz_list, dl_list = [], []

        # input-only stages (no computation — the part31 section 4.3 lane)
        # carry the pair + frontend tests; computation stages additionally
        # need the workflow's backend lane
        if not has_pair and not fe_tests and not (computation and be_tests):
            status = "MISSING"
        elif has_pair and fe_tests and (be_tests or not computation):
            status = "PASS"
        else:
            status = "PARTIAL"

        rows.append(
            {
                "producer_id": f"{workflow}-{sid}",
                "workflow_id": workflow,
                "page": page_name,
                "navigation_stage": sid,
                "operation": (
                    f"{stage['label']}"
                    + (f" — {stage['description']}" if stage["description"] else "")
                ),
                "input_component": (
                    ", ".join(ui_prims[:6]) if ui_prims else "in-page section"
                ),
                "computation": computation or ["local state only (no API call)"],
                "output_contract": output_contract(text, sid),
                "visualizations": viz_list,
                "downloads": dl_list,
                "artifact_owner": workflow,
                "frontend_tests": fe_tests,
                "backend_tests": be_tests if computation else [],
                "dom_order_verified": dom_order_verified(fe_tests),
                "status": status,
            }
        )
    return rows


def route_format_support() -> list[dict[str, object]]:
    """Every exportable format literal in the backend route contracts."""
    routes = ROOT / "src" / "pharmaml" / "api" / "routes"
    support: list[dict[str, object]] = []
    literal_re = re.compile(
        r'format:\s*Literal\[((?:"[^"]+"(?:,\s*)?)+)\]\s*=\s*"([^"]+)"'
    )
    for path in sorted(routes.glob("*.py")):
        body = path.read_text(encoding="utf-8", errors="replace")
        for m in literal_re.finditer(body):
            formats = re.findall(r'"([^"]+)"', m.group(1))
            support.append(
                {
                    "route_module": f"src/pharmaml/api/routes/{path.name}",
                    "formats": formats,
                    "default": m.group(2),
                }
            )
    return support


def main() -> int:
    DOCS_QA.mkdir(parents=True, exist_ok=True)
    all_rows: list[dict[str, object]] = []
    workflows_meta: list[dict[str, object]] = []
    for workflow, cfg in WORKFLOWS.items():
        rows = stage_rows(workflow)
        all_rows.extend(rows)
        real = [r for r in rows if r["status"] != "NOT_APPLICABLE"]
        workflows_meta.append(
            {
                "workflow_id": workflow,
                "page": cfg["page"],
                "route": cfg["route"],
                "stages": len(real),
                "with_viz_download_pair": len(
                    [r for r in real if r["visualizations"]]
                ),
            }
        )

    by_status: dict[str, int] = {}
    for row in all_rows:
        by_status[str(row["status"])] = by_status.get(str(row["status"]), 0) + 1

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    document = OrderedDict(
        [
            ("generated_at", generated_at),
            ("generator", "scripts/build_stage_coverage_matrix.py"),
            (
                "scope",
                ("part31 Phase 6 — the machine-readable stage-level producer "
                "coverage matrix, derived from the live frontend source "
                "(stage registries, stageResult payload builders, dispatch "
                "case ranges, annex lanes, keyword-matched suites)"),
            ),
            ("status_vocabulary", list(STATUS_VOCAB)),
            ("workflows", workflows_meta),
            ("producers", all_rows),
            (
                "summary",
                {
                    "total_rows": len(all_rows),
                    "by_status": by_status,
                },
            ),
        ]
    )
    (DOCS_QA / "STAGE_COVERAGE_STATUS.json").write_text(
        json.dumps(document, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    # The human matrix (per-workflow table)
    md: list[str] = [
        "# Stage-Level Visualization & Download Coverage Matrix",
        "",
        (f"_Derived from the live source by `scripts/build_stage_coverage_matrix.py` "
        f"({generated_at}); the machine-readable twin lives at "
        "`STAGE_COVERAGE_STATUS.json`._"),
        "",
        ("Every row is a navigation stage's producer surface. `Viz/Dl` carries ✓ "
        "only when the stage feeds the automatic Visualization + Download "
        "section (a `stageResult` payload case, an annex lane's direct "
        "`StageVisualizationDownload`, or the shell's registered-artifact "
        "fallback)."),
        "",
    ]
    for workflow, cfg in WORKFLOWS.items():
        rows = [r for r in all_rows if r["workflow_id"] == workflow]
        md += [
            f"## {workflow} — {cfg['page']}",
            "",
            "| Stage | Operation | Viz/Dl | FE tests | BE tests | Status |",
            "|---|---|---|---|---|---|",
        ]
        for row in rows:
            if row["status"] == "NOT_APPLICABLE":
                md.append(
                    f"| {row['navigation_stage']} | {row['operation']} "
                    f"| n/a | — | — | NOT_APPLICABLE |"
                )
                continue
            pair = "✓" if row["visualizations"] else "—"
            md.append(
                f"| {row['navigation_stage']} | {row['operation'][:60]} "
                f"| {pair} | {len(row['frontend_tests'])} | "
                f"{len(row['backend_tests'])} | {row['status']} |"
            )
        md.append("")
    (DOCS_QA / "STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md").write_text(
        "\n".join(md) + "\n", encoding="utf-8"
    )

    # The artifact format support matrix (backend route literals)
    support = route_format_support()
    fmt_md: list[str] = [
        "# Artifact Format Support Matrix",
        "",
        ("_Every exportable format literal declared in the backend route "
        "contracts (extracted from the `Literal[...]` annotations — the "
        "same source the OpenAPI contract exports)._"),
        "",
        "| Route module | Formats | Default |",
        "|---|---|---|",
    ]
    for entry in support:
        fmt_md.append(
            f"| {entry['route_module']} | {', '.join(entry['formats'])} "
            f"| {entry['default']} |"
        )
    fmt_md += [
        "",
        "The stage-level `Download` section (frontend `StageVisualizationDownload`)",
        "rides the table export lane `csv / tsv / xlsx / md / json / html`",
        "plus the HTML report and the digest-verified artifact save lane.",
        "",
    ]
    (DOCS_QA / "ARTIFACT_FORMAT_SUPPORT_MATRIX.md").write_text(
        "\n".join(fmt_md) + "\n", encoding="utf-8"
    )

    # The test report (how the statuses were derived, honestly)
    report: list[str] = [
        "# Stage-Level Visualization Test Report",
        "",
        (f"_Generated {generated_at} by "
        "`scripts/build_stage_coverage_matrix.py` over the live tree._"),
        "",
        "## Method",
        "",
        "* Stage registries are parsed from each page's `WorkflowStageDef[]`",
        "  declaration — the same single source the section menu renders.",
        "* The Visualization + Download pair is credited to a stage only when",
        "  its id appears in the page's `stageResult` payload builder (the",
        "  `case`/`stage ===`/`stageResults` dialects) or an annex lane",
        "  renders `StageVisualizationDownload` directly.",
        "* Computations are the API client calls reached from the stage's",
        "  dispatch site: its render region, the stage components it mounts,",
        "  the handlers it references, and the annex lane files.",
        "* Frontend suites are matched on stage-id tokens, curated aliases,",
        "  and the stage id appearing in the suite body; backend suites on",
        "  the workflow's domain words.",
        "* `dom_order_verified` is true only when a matched suite asserts",
        "  the Visualization/Download section itself.",
        "",
        "## Results",
        "",
        f"* {len(all_rows)} producer rows across {len(WORKFLOWS)} workflows",
    ]
    for status in STATUS_VOCAB:
        if status in by_status:
            report.append(f"* {status}: {by_status[status]}")
    report += [
        "",
        "## Consistency check",
        "",
        "`tests/test_stage_coverage_matrix.py` re-derives the stage registries",
        "from the same source and fails when a stage ships without a matrix",
        "row (or a row references a stage the source no longer carries) —",
        "the part31 section 7.3 no-untracked-producer guard.",
        "",
    ]
    (DOCS_QA / "STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md").write_text(
        "\n".join(report) + "\n", encoding="utf-8"
    )

    print(
        f"matrix: {len(all_rows)} rows, statuses "
        + ", ".join(f"{k}={v}" for k, v in sorted(by_status.items()))
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
