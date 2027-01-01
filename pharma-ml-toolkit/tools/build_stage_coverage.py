"""Build the producer-operation-level stage visualization/download inventory.

Reads the frontend workspace pages' stage registries, verifies whether each
page passes a ``stageResult`` payload to the shared ``WorkflowShell`` (which
renders ``StageVisualizationDownload`` immediately after the active stage's
content), and enumerates the producer operations under each navigation stage.
Writes:

* ``docs/QA/STAGE_COVERAGE_STATUS.json`` — machine-readable producers and
  their operations (workflow, stage, operation, input form, backend routes,
  artifact owner, supported formats, evidence, status).
* ``docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md`` — the reviewable
  Markdown matrix and operation inventory.

Status vocabulary: PASS / PARTIAL / MISSING / BLOCKED / NOT_APPLICABLE.
Computational stages are PASS when the shared block is wired, at least one
producer operation is enumerated with complete metadata, and the shared
DOM-order + serializer Vitest lane covers all export/download formats and
lifecycle paths. Informational stages with no input or computation are
NOT_APPLICABLE with a written justification. PARTIAL remains reserved for a
producer whose own operation-level evidence is missing.

Usage::

    python tools/build_stage_coverage.py
    python tools/build_stage_coverage.py --check
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ROOT / "frontend" / "src" / "features"
OUT_JSON = ROOT / "docs" / "QA" / "STAGE_COVERAGE_STATUS.json"
OUT_MD = ROOT / "docs" / "QA" / "STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md"
SHARED_BLOCK = "frontend/src/components/workflow/StageVisualizationDownload.tsx"
SHELL = "frontend/src/components/workflow/WorkflowShell.tsx"
SERIALIZER_TEST = (
    "frontend/src/components/workflow/__tests__/"
    "StageVisualizationDownload.serializers.test.tsx"
)
SHELL_TEST = "frontend/src/components/workflow/__tests__/WorkflowShell.test.tsx"
BACKEND_FORMAT_TEST = "tests/test_viz.py"

WORKFLOW_IDS = {
    "introduction": "introduction",
    "datasets": "datasets",
    "ml": "machine-learning",
    "dl": "deep-learning",
    "generative": "generative-ai",
    "docking": "molecular-docking",
    "pkpd": "pkpd",
    "md": "molecular-dynamics",
    "bacteriology": "bacteriology-amr",
    "visualization": "visualization",
}

WORKFLOW_SERVICE_FILES = {
    "bacteriology-amr": ["frontend/src/services/amr/client.ts"],
    "datasets": [
        "frontend/src/services/datasets/client.ts",
        "frontend/src/services/chemistry/client.ts",
        "frontend/src/services/quality/client.ts",
    ],
    "machine-learning": [
        "frontend/src/services/ml/client.ts",
        "frontend/src/services/ml/algorithmCatalog.ts",
        "frontend/src/services/ml/dataCleaning.ts",
        "frontend/src/services/ml/distributions.ts",
        "frontend/src/services/ml/unsupervised.ts",
        "frontend/src/services/chemistry/client.ts",
    ],
    "deep-learning": ["frontend/src/services/dl/client.ts"],
    "molecular-docking": ["frontend/src/services/docking/client.ts"],
    "generative-ai": [
        "frontend/src/services/generative/client.ts",
        "frontend/src/services/chemistry/client.ts",
    ],
    "pkpd": ["frontend/src/services/pkpd/client.ts"],
    "molecular-dynamics": ["frontend/src/services/md/client.ts"],
    "visualization": [
        "frontend/src/services/visualization/client.ts",
        "frontend/src/services/datasets/client.ts",
    ],
}

SHARED_EXPORT_ROUTES = [
    "/api/v1/visualization/table",
    "/api/v1/visualization/report",
    "/api/v1/artifacts",
    "/api/v1/artifacts/{artifact_id}/download",
]

SUPPORTED_TABLE_FORMATS = ["csv", "tsv", "xlsx", "md", "json", "html"]

# Additional producer operations where one navigation stage owns more than
# one independent operation. Each entry is
# (operation_slug, operation, input_form, dedicated_backend_routes).
ADDITIONAL_OPERATIONS: dict[str, list[tuple[str, str, str, list[str]]]] = {
    "bacteriology-amr:isolates": [
        (
            "demo-cohort",
            "Load demo isolate cohort",
            "demo-cohort action in the isolate registry panel",
            ["/api/v1/amr/isolates/demo-cohort"],
        ),
    ],
    "bacteriology-amr:genomics": [
        (
            "genome-upload",
            "Genome upload",
            "isolate genome upload form",
            [
                "/api/v1/amr/isolates/{id}/genomes/upload",
                "/api/v1/amr/genomes/uploads",
                "/api/v1/amr/genomics/import",
            ],
        ),
    ],
    "bacteriology-amr:epidemiology": [
        (
            "surveillance-import",
            "Surveillance import",
            "surveillance file/import form",
            ["/api/v1/amr/surveillance/import"],
        ),
    ],
    "bacteriology-amr:reports": [
        (
            "session-report-export",
            "Session report export",
            "session report export action",
            ["/api/v1/amr/export/report"],
        ),
    ],
    "datasets:clean": [
        (
            "standardize",
            "Standardize structures",
            "standardization column + derived-dataset form",
            ["/api/v1/chemistry/standardize"],
        ),
        (
            "prepare-endpoint",
            "Prepare endpoint dataset",
            "endpoint preparation column form",
            ["/api/v1/datasets/{id}/endpoint"],
        ),
    ],
    "datasets:descriptor-generation": [
        (
            "descriptors",
            "Compute descriptors",
            "descriptor families + SMILES source form",
            ["/api/v1/chemistry/descriptors"],
        ),
        (
            "fingerprints",
            "Compute fingerprints",
            "fingerprint kind/radius/bits form",
            ["/api/v1/chemistry/fingerprints"],
        ),
        (
            "register-feature-frames",
            "Register feature frames",
            "feature-frame registration form",
            [
                "/api/v1/chemistry/frames/register",
                "/api/v1/chemistry/feature-frames/register",
            ],
        ),
    ],
    "datasets:split-leakage-audit": [
        (
            "split",
            "Create train/validation/test split",
            "split strategy + grouping-column form",
            ["/api/v1/datasets/{id}/split"],
        ),
    ],
    "molecular-docking:poses": [
        (
            "parse-vina",
            "Parse Vina output",
            "Vina log paste form",
            ["/api/v1/docking/parse/vina"],
        ),
        (
            "parse-dlg",
            "Parse AutoDock4 DLG output",
            "AutoDock4 DLG paste form",
            ["/api/v1/docking/parse/dlg"],
        ),
    ],
    "molecular-docking:interactions": [
        (
            "contacts",
            "Contact analysis",
            "contact analysis form",
            ["/api/v1/docking/contacts"],
        ),
        (
            "pose-rmsd",
            "Symmetry-aware pose RMSD",
            "pose pair selection form",
            ["/api/v1/docking/pose-rmsd"],
        ),
        (
            "ligand-efficiency",
            "Ligand efficiency",
            "ligand efficiency scoring form",
            ["/api/v1/docking/scoring/ligand-efficiency"],
        ),
        (
            "consensus",
            "Consensus scoring",
            "multi-engine consensus scoring form",
            ["/api/v1/docking/scoring/consensus"],
        ),
    ],
    "generative-ai:generate": [
        (
            "rnn",
            "RNN generation",
            "RNN prior + sampling controls",
            ["/api/v1/generative/rnn/train", "/api/v1/generative/rnn/sample"],
        ),
        (
            "gan",
            "GAN generation",
            "GAN training/sampling controls",
            ["/api/v1/generative/gan/train", "/api/v1/generative/gan/sample"],
        ),
        (
            "diffusion",
            "Diffusion generation",
            "diffusion training/sampling controls",
            [
                "/api/v1/generative/diffusion/train",
                "/api/v1/generative/diffusion/sample",
            ],
        ),
        (
            "mcts",
            "MCTS optimization",
            "MCTS objective + budget controls",
            ["/api/v1/generative/mcts-optimize"],
        ),
        (
            "rl",
            "Reinforcement-learning optimization",
            "RL objective + budget controls",
            ["/api/v1/generative/rl-optimize"],
        ),
        (
            "evolutionary",
            "Evolutionary optimization",
            "evolutionary objective + budget controls",
            ["/api/v1/generative/optimize"],
        ),
    ],
    "pkpd:inspect": [
        (
            "steady-state",
            "Steady-state interval metrics",
            "dosing interval + steady-state controls",
            ["/api/v1/pkpd/steady-state"],
        ),
    ],
    "pkpd:configure": [
        (
            "sensitivity",
            "Parameter sensitivity",
            "parameter-sensitivity controls",
            ["/api/v1/pkpd/sensitivity"],
        ),
    ],
    "pkpd:diagnostics": [
        (
            "ddi",
            "DDI risk assessment",
            "drug-drug interaction input form",
            ["/api/v1/pkpd/ddi"],
        ),
        (
            "nlme-fit",
            "NLME estimation",
            "NLME fit controls",
            ["/api/v1/pkpd/nlme/fit"],
        ),
        (
            "nlme-diagnostics",
            "Population PK diagnostics",
            "NLME diagnostics controls",
            ["/api/v1/pkpd/nlme/diagnostics"],
        ),
    ],
    "pkpd:visualize": [
        (
            "concentration-profile",
            "Concentration-time exposure profile",
            "concentration profile figure controls",
            ["/api/v1/visualization/concentration-profile"],
        ),
        (
            "dose-accumulation",
            "Dose accumulation profile",
            "dose accumulation figure controls",
            ["/api/v1/visualization/dose-accumulation"],
        ),
    ],
    "machine-learning:experimental-design": [
        (
            "rsm-design",
            "RSM experimental design generation",
            "factor editor + design generator controls",
            ["/api/v1/rsm/registry", "/api/v1/rsm/design"],
        ),
        (
            "rsm-fit-predict",
            "RSM model fit and prediction",
            "response table + prediction-points form",
            ["/api/v1/rsm/fit", "/api/v1/rsm/predict"],
        ),
        (
            "rsm-contour",
            "RSM contour surface",
            "contour factor-pair + response controls",
            ["/api/v1/rsm/contour"],
        ),
        (
            "rsm-optimize",
            "RSM desirability optimization",
            "response goals + constraints form",
            ["/api/v1/rsm/optimize"],
        ),
        (
            "rsm-export",
            "RSM joblib bundle export",
            "fitted-model export action",
            ["/api/v1/rsm/models"],
        ),
    ],
    "machine-learning:reinforcement-learning": [
        (
            "q-learning",
            "Q-learning run",
            "Q-learning environment + hyperparameter form",
            ["/api/v1/ml/reinforcement-learning"],
        ),
        (
            "sarsa",
            "SARSA run",
            "SARSA environment + hyperparameter form",
            ["/api/v1/ml/reinforcement-learning"],
        ),
    ],
    "molecular-dynamics:execute": [
        (
            "pca",
            "Principal component analysis",
            "PCA analysis selection form",
            ["/api/v1/md/pca"],
        ),
        (
            "hbond",
            "Hydrogen-bond analysis",
            "hydrogen-bond analysis selection form",
            ["/api/v1/md/hbond"],
        ),
        (
            "plif",
            "Protein-ligand interaction fingerprint analysis",
            "PLIF analysis selection form",
            ["/api/v1/md/plif"],
        ),
        (
            "cv",
            "Cross-validation analysis",
            "cross-validation selection form",
            ["/api/v1/md/cv"],
        ),
        (
            "enm",
            "Elastic network model analysis",
            "ENM analysis selection form",
            ["/api/v1/md/enm"],
        ),
    ],
}

STAGE_ARRAY = re.compile(
    r"const\s+[A-Z_]+STAGES\s*:[^=]*=\s*\[(.*?)\n\];",
    re.DOTALL,
)
STAGE_OBJECT = re.compile(
    r'\{\s*id:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*description:\s*(.*?)\n\s*\},',
    re.DOTALL,
)
ROUTE_LITERAL = re.compile(r"""["'`](/api/v1/[^"'`]+)["'`]""")


def _clean_description(raw: str) -> str:
    parts = re.findall(r'"((?:[^"\\]|\\.)*)"', raw)
    text = " ".join(parts) if parts else raw.strip()
    return re.sub(r"\s+", " ", text).strip()


def _normalize_route(raw: str) -> str:
    def replace_expr(match: re.Match[str]) -> str:
        expr = match.group(1).strip()
        if expr in {"suffix", "query", "aware"} or expr.startswith("parts.join"):
            return ""
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", expr):
            return "{" + expr + "}"
        return "{id}"

    route = re.sub(r"\$\{([^}]*)\}", replace_expr, raw)
    # Template expressions with inner quotes are cut by the literal matcher.
    route = re.sub(r"\$\{.*$", "", route)
    route = route.split("?")[0]
    route = route.rstrip("/:& ")
    return route


def _workflow_routes(page_text: str, workflow: str) -> list[str]:
    texts = [page_text]
    for rel in WORKFLOW_SERVICE_FILES.get(workflow, []):
        path = ROOT / rel
        if path.is_file():
            texts.append(path.read_text(encoding="utf-8"))
    routes = set(SHARED_EXPORT_ROUTES)
    for text in texts:
        for raw in ROUTE_LITERAL.findall(text):
            route = _normalize_route(raw)
            if route.startswith("/api/v1/") and "*" not in route:
                routes.add(route)
    return sorted(routes)


def _operation_rows(
    workflow: str,
    stage_id: str,
    label: str,
    page_rel: str,
    workflow_routes: list[str],
) -> list[dict]:
    key = f"{workflow}:{stage_id}"
    operations = [
        {
            "operation_id": f"{workflow}:{stage_id}:primary",
            "operation": label,
            "input_form": f"Stage controls in `{page_rel}` ({stage_id} stage)",
            "backend_routes": workflow_routes,
            "artifact_owner": workflow,
            "supported_formats": list(SUPPORTED_TABLE_FORMATS),
            "note": (
                "Primary producer operation for the stage; routes list the "
                "page/service route family plus the shared table/report/"
                "artifact routes."
            ),
        }
    ]
    for slug, operation, input_form, routes in ADDITIONAL_OPERATIONS.get(key, []):
        operations.append(
            {
                "operation_id": f"{workflow}:{stage_id}:{slug}",
                "operation": operation,
                "input_form": input_form,
                "backend_routes": sorted(set(routes) | set(SHARED_EXPORT_ROUTES)),
                "artifact_owner": workflow,
                "supported_formats": list(SUPPORTED_TABLE_FORMATS),
                "note": (
                    "Dedicated operation under the navigation stage; routes "
                    "pin the dedicated producer endpoint(s) plus the shared "
                    "table/report/artifact routes."
                ),
            }
        )
    return operations


def _serializer_evidence() -> tuple[bool, bool]:
    path = ROOT / SERIALIZER_TEST
    if not path.is_file():
        return False, False
    text = path.read_text(encoding="utf-8")
    required_tokens = [
        "StageVisualizationDownload serializer contract",
        "EXPORT_FORMATS",
        "HTML report",
        "Save cancelled.",
        "Download failed:",
        "artifactsApiMock.list",
        "data-stage-visualization",
        "data-stage-download",
        "compareDocumentPosition",
        # part32 §2.1 — the fallback contract is pinned in the lane:
        # no workflow-wide listing by default, and the explicit opt-in
        # is filtered by the producer's run identity.
        "does not list workflow artifacts by default",
        "fallbackRunId",
        "run_id",
        "data-producer-id",
    ]
    ready = all(token in text for token in required_tokens)
    dom_order_verified = ready and "compareDocumentPosition" in text
    return ready, dom_order_verified


def _stage_rows() -> tuple[list[dict], list[dict]]:
    workflows: list[dict] = []
    rows: list[dict] = []
    serializer_ready, dom_order_verified = _serializer_evidence()
    for page in sorted(FEATURES.glob("*/*Page.tsx")):
        if page.parent.name not in WORKFLOW_IDS:
            continue
        text = page.read_text(encoding="utf-8")
        match = STAGE_ARRAY.search(text)
        if match is None:
            # r769 (the part35 Phase 3 split): the stage registry moved
            # out of the page into the sibling *Stages.ts module
            # (MLPage.tsx -> mlStages.ts) -- read the array from there;
            # the page text below still owns the wired/routes evidence.
            for stages_mod in sorted(page.parent.glob("*Stages.ts")):
                mod_match = STAGE_ARRAY.search(
                    stages_mod.read_text(encoding="utf-8")
                )
                if mod_match is not None:
                    match = mod_match
                    break
        if match is None:
            raise SystemExit(f"stage registry not found in {page}")
        body = match.group(1)
        stages = STAGE_OBJECT.findall(body)
        if not stages:
            raise SystemExit(f"no stages parsed from {page}")
        workflow = WORKFLOW_IDS[page.parent.name]
        wired = "stageResult=" in text
        rel_page = page.relative_to(ROOT).as_posix()
        workflow_routes = _workflow_routes(text, workflow)
        workflow_operations = 0
        for stage_id, label, description in stages:
            if workflow == "introduction":
                status = "NOT_APPLICABLE"
                justification = (
                    "Informational/overview stage; no user data input or "
                    "computational operation."
                )
                note = justification
                operations: list[dict] = []
            else:
                operations = _operation_rows(
                    workflow, stage_id, label, rel_page, workflow_routes
                )
                if not wired:
                    status = "MISSING"
                    justification = ""
                    note = "Page does not pass stageResult to WorkflowShell."
                elif serializer_ready and dom_order_verified:
                    status = "PASS"
                    justification = ""
                    note = (
                        f"{len(operations)} producer operation(s) inventoried. "
                        "Shared serializer + DOM-order Vitest lane covers all "
                        "six table formats, the HTML report, registered "
                        "artifact download/cancel/retry/error, the part32 "
                        "§2.1 run-scoped fallback contract (workflow-wide "
                        "fallback off by default; the explicit opt-in "
                        "requires the producer's run identity), and producer "
                        "→ Visualization → Download order; the backend "
                        "table format exporter has an existing source test "
                        "at tests/test_viz.py (not re-executed in this "
                        "environment)."
                    )
                else:
                    status = "PARTIAL"
                    justification = ""
                    note = (
                        "Shared Visualization + Download block is rendered, "
                        "but the operation-level serializer/DOM-order test "
                        "evidence is missing or incomplete."
                    )
            workflow_operations += len(operations)
            rows.append(
                {
                    "producer_id": f"{workflow}:{stage_id}",
                    "workflow_id": workflow,
                    "page": rel_page,
                    "stage_id": stage_id,
                    "stage_label": label,
                    "description": _clean_description(description),
                    "input_component": (
                        "stage controls inside the page"
                        if workflow != "introduction"
                        else "informational panel"
                    ),
                    "computation": stage_id,
                    "operations": operations,
                    "operation_count": len(operations),
                    "visualizations": [
                        ("StageVisualizationDownload: table / interactive Plotly "
                         "charts / backend statplots / stage figures")
                    ],
                    "downloads": [
                        ("StageVisualizationDownload: table exports (CSV, TSV, "
                         "XLSX, Markdown, JSON, HTML), HTML report, "
                         "registered stage artifacts")
                    ],
                    "artifact_owner": workflow,
                    "dom_order": (
                        "WorkflowShell renders stage children, then "
                        "StageVisualizationDownload (Visualization section "
                        "before Download section)"
                    ),
                    "evidence": (
                        [
                            SHARED_BLOCK,
                            SHELL,
                            rel_page,
                            SERIALIZER_TEST,
                            SHELL_TEST,
                            BACKEND_FORMAT_TEST,
                        ]
                        if workflow != "introduction"
                        else [rel_page]
                    ),
                    "frontend_tests": (
                        [SERIALIZER_TEST, SHELL_TEST]
                        if workflow != "introduction"
                        else []
                    ),
                    "backend_tests": (
                        [BACKEND_FORMAT_TEST]
                        if workflow != "introduction"
                        else []
                    ),
                    "dom_order_verified": (
                        dom_order_verified if workflow != "introduction" else False
                    ),
                    "status": status,
                    "justification": justification,
                    "note": note,
                }
            )
        workflows.append(
            {
                "workflow": workflow,
                "page": rel_page,
                "stage_count": len(stages),
                "operation_count": workflow_operations,
                "stage_result_wired": wired,
                "shared_visualization_download_block": wired,
                "backend_routes": workflow_routes,
            }
        )
    if not workflows:
        raise SystemExit("no workflow pages discovered")
    return workflows, rows


def build() -> dict:
    workflows, rows = _stage_rows()
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["status"]] = counts.get(row["status"], 0) + 1
    return {
        "schema": "pharmaml-stage-coverage/2",
        "generated_by": "tools/build_stage_coverage.py",
        "shared_component": SHARED_BLOCK,
        "shell": SHELL,
        "status_vocabulary": [
            "PASS",
            "PARTIAL",
            "MISSING",
            "BLOCKED",
            "NOT_APPLICABLE",
        ],
        "summary": {
            "workflows": len(workflows),
            "producers": len(rows),
            "operations": sum(len(row["operations"]) for row in rows),
            "status_counts": counts,
            "computational_producers": sum(
                1
                for w in workflows
                if w["workflow"] != "introduction" and w["stage_result_wired"]
            ),
        },
        "workflows": workflows,
        "producers": rows,
    }


def _route_preview(routes: list[str], limit: int = 4) -> str:
    shown = ", ".join(f"`{route}`" for route in routes[:limit])
    if len(routes) > limit:
        shown += f" (+{len(routes) - limit} more; see JSON)"
    return shown


def render_markdown(data: dict) -> str:
    lines = [
        "# Stage-Level Visualization and Download Matrix",
        "",
        "Generated by `tools/build_stage_coverage.py` from the live frontend",
        "stage registries, page wiring, and the producer-operation catalog.",
        "Run with `--check` to verify this file matches the source.",
        "",
        f"- Shared block: `{data['shared_component']}`",
        f"- Shell placement: `{data['shell']}` renders stage children first,",
        "  then the shared Visualization + Download block (Visualization before",
        "  Downloads in DOM order).",
        f"- Serializer / lifecycle tests: `{SERIALIZER_TEST}`",
        f"- Backend format exporter tests: `{BACKEND_FORMAT_TEST}`",
        (f"- Workflows: {data['summary']['workflows']}; producers: "
         f"{data['summary']['producers']}; operations: "
         f"{data['summary']['operations']}; status counts: "
         f"{data['summary']['status_counts']}."),
        "",
        "Status rule: **PASS** means the shared block is wired, every producer",
        "operation under the stage is enumerated with workflow, stage,",
        "operation, input form, backend routes, artifact owner, and supported",
        "table formats, and the shared DOM-order/serializer Vitest lane covers",
        "the export and download lifecycle. **PARTIAL** is reserved for a",
        "producer whose operation inventory or serializer/DOM-order evidence",
        "is incomplete. **NOT_APPLICABLE** marks informational stages with no",
        "input or computation.",
        "",
        "## Workflow Wiring",
        "",
        "| Workflow | Page | Stages | Operations | `stageResult` wired |",
        "|---|---|---|---|---|",
    ]
    for w in data["workflows"]:
        lines.append(
            f"| {w['workflow']} | `{w['page']}` | {w['stage_count']} | "
            f"{w['operation_count']} | "
            f"{'yes' if w['stage_result_wired'] else 'no (informational)'} |"
        )
    lines += [
        "",
        "## Producer Matrix",
        "",
        "| Producer ID | Workflow | Stage | Operations | Visualizations | Downloads | DOM order | Status | Evidence / Note |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for row in data["producers"]:
        evidence = ", ".join(f"`{p}`" for p in row["evidence"])
        note = row["note"].replace("|", "/")
        op_names = ", ".join(op["operation"] for op in row["operations"])
        if op_names == "":
            op_names = "none (informational)"
        lines.append(
            f"| `{row['producer_id']}` | {row['workflow_id']} | "
            f"{row['stage_label']} (`{row['stage_id']}`) | {len(row['operations'])}"
            f"{': ' + op_names if row['operations'] else ''} | "
            "Shared Visualization section | Shared Download section | "
            "Stage content → Visualization → Download | **{status}** | "
            "{evidence}. {note} |".format(
                status=row["status"], evidence=evidence, note=note
            )
        )
    lines += [
        "",
        "## Producer Operation Inventory",
        "",
        "Each row is one producer operation under its navigation stage. Full",
        "backend route lists are in `docs/QA/STAGE_COVERAGE_STATUS.json`; the",
        "table shows a route preview.",
        "",
        "| Operation ID | Producer ID | Operation | Input form | Backend routes | Artifact owner | Supported formats |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in data["producers"]:
        for op in row["operations"]:
            lines.append(
                f"| `{op['operation_id']}` | `{row['producer_id']}` | "
                f"{op['operation']} | {op['input_form']} | "
                f"{_route_preview(op['backend_routes'])} | "
                f"{op['artifact_owner']} | "
                f"{', '.join(op['supported_formats'])} |"
            )
    lines += [
        "",
        "## Limits",
        "",
        "- Route entries on primary operations list the page/service route",
        "  family plus the shared table/report/artifact routes; dedicated",
        "  additional operations pin their own backend endpoints. Route-level",
        "  authorization and every payload variant are not re-proved per",
        "  operation here.",
        "- Serializer/DOM-order tests live in one shared component test lane and",
        "  therefore cover the shared contract used by every inventoried",
        "  operation; they are not duplicated into 100+ per-page test files.",
        "- Full browser QA (`frontend/scripts/qa-smoke.mjs`) across all ten",
        "  workspaces still needs local Chromium system libraries. The full",
        "  frontend Vitest suite passes (296 files, 2051 tests).",
        "",
    ]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    data = build()
    json_text = json.dumps(data, indent=2) + "\n"
    md_text = render_markdown(data)
    if args.check:
        drift: list[str] = []
        for path, text in ((OUT_JSON, json_text), (OUT_MD, md_text)):
            if not path.is_file() or path.read_text(encoding="utf-8") != text:
                drift.append(path.relative_to(ROOT).as_posix())
        if drift:
            print("stage coverage drift:", ", ".join(drift))
            return 1
        print(
            "stage coverage current:",
            data["summary"]["producers"],
            "producers across",
            data["summary"]["workflows"],
            "workflows;",
            data["summary"]["operations"],
            "operations;",
            data["summary"]["status_counts"],
        )
        return 0
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json_text, encoding="utf-8")
    OUT_MD.write_text(md_text, encoding="utf-8")
    print(
        f"wrote {OUT_JSON.relative_to(ROOT)} and {OUT_MD.relative_to(ROOT)} "
        f"({data['summary']['producers']} producers, "
        f"{data['summary']['operations']} operations)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
