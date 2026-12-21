#!/usr/bin/env python
"""Build the stage-level visualization/download coverage inventory.

Reads the frontend workspace pages' stage registries and verifies whether
each page passes a ``stageResult`` payload to the shared ``WorkflowShell``
(which renders ``StageVisualizationDownload`` immediately after the active
stage's content). Writes:

* ``docs/QA/STAGE_COVERAGE_STATUS.json`` — machine-readable rows.
* ``docs/QA/STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md`` — the same rows
  as a reviewable Markdown table.

Status vocabulary: PASS / PARTIAL / MISSING / BLOCKED / NOT_APPLICABLE.
Computational stages stay PARTIAL until their producer-level DOM-order and
serializer behavior has test evidence; informational stages with no input or
computation are NOT_APPLICABLE with a written justification.

Usage::

    python tools/build_stage_coverage.py
    python tools/build_stage_coverage.py --check
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ROOT / "frontend" / "src" / "features"
OUT_JSON = ROOT / "docs" / "QA" / "STAGE_COVERAGE_STATUS.json"
OUT_MD = ROOT / "docs" / "QA" / "STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md"
SHARED_BLOCK = "frontend/src/components/workflow/StageVisualizationDownload.tsx"
SHELL = "frontend/src/components/workflow/WorkflowShell.tsx"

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

STAGE_ARRAY = re.compile(
    r"const\s+[A-Z_]+STAGES\s*:[^=]*=\s*\[(.*?)\n\];", re.S
)
STAGE_OBJECT = re.compile(
    r'\{\s*id:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*description:\s*(.*?)\n\s*\},',
    re.S,
)


def _clean_description(raw: str) -> str:
    parts = re.findall(r'"((?:[^"\\]|\\.)*)"', raw)
    text = " ".join(parts) if parts else raw.strip()
    return re.sub(r"\s+", " ", text).strip()


def _stage_rows() -> tuple[list[dict], list[dict]]:
    workflows: list[dict] = []
    rows: list[dict] = []
    for page in sorted(FEATURES.glob("*/*Page.tsx")):
        if page.parent.name not in WORKFLOW_IDS:
            continue
        text = page.read_text(encoding="utf-8")
        match = STAGE_ARRAY.search(text)
        if match is None:
            raise SystemExit(f"stage registry not found in {page}")
        body = match.group(1)
        stages = STAGE_OBJECT.findall(body)
        if not stages:
            raise SystemExit(f"no stages parsed from {page}")
        workflow = WORKFLOW_IDS[page.parent.name]
        wired = "stageResult=" in text
        rel_page = page.relative_to(ROOT).as_posix()
        workflows.append({
            "workflow": workflow,
            "page": rel_page,
            "stage_count": len(stages),
            "stage_result_wired": wired,
            "shared_visualization_download_block": wired,
        })
        for stage_id, label, description in stages:
            if workflow == "introduction":
                status = "NOT_APPLICABLE"
                justification = (
                    "Informational/overview stage; no user data input or "
                    "computational operation."
                )
                note = justification
            elif wired:
                status = "PARTIAL"
                justification = ""
                note = (
                    "Shared Visualization + Download block is rendered after the "
                    "stage content by WorkflowShell; producer-level DOM-order and "
                    "serializer test evidence is not exhaustive."
                )
            else:
                status = "MISSING"
                justification = ""
                note = "Page does not pass stageResult to WorkflowShell."
            rows.append({
                "producer_id": f"{workflow}:{stage_id}",
                "workflow_id": workflow,
                "page": rel_page,
                "stage_id": stage_id,
                "stage_label": label,
                "description": _clean_description(description),
                "input_component": "stage controls inside the page",
                "computation": stage_id,
                "visualizations": [
                    "StageVisualizationDownload: table / interactive Plotly charts / "
                    "backend statplots / stage figures"
                ],
                "downloads": [
                    "StageVisualizationDownload: table exports (CSV, TSV, XLSX, "
                    "Markdown, JSON, HTML), HTML report, registered stage artifacts"
                ],
                "artifact_owner": workflow,
                "dom_order": (
                    "WorkflowShell renders stage children, then "
                    "StageVisualizationDownload (Visualization section before "
                    "Download section)"
                ),
                "evidence": [SHARED_BLOCK, SHELL, rel_page],
                "frontend_tests": [],
                "backend_tests": [],
                "dom_order_verified": False,
                "status": status,
                "justification": justification,
                "note": note,
            })
    if not workflows:
        raise SystemExit("no workflow pages discovered")
    return workflows, rows


def build() -> dict:
    workflows, rows = _stage_rows()
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["status"]] = counts.get(row["status"], 0) + 1
    return {
        "schema": "pharmaml-stage-coverage/1",
        "generated_by": "tools/build_stage_coverage.py",
        "shared_component": SHARED_BLOCK,
        "shell": SHELL,
        "status_vocabulary": [
            "PASS", "PARTIAL", "MISSING", "BLOCKED", "NOT_APPLICABLE",
        ],
        "summary": {
            "workflows": len(workflows),
            "producers": len(rows),
            "status_counts": counts,
            "computational_workflows_wired": sum(
                1 for w in workflows
                if w["workflow"] != "introduction" and w["stage_result_wired"]
            ),
        },
        "workflows": workflows,
        "producers": rows,
    }


def render_markdown(data: dict) -> str:
    lines = [
        "# Stage-Level Visualization and Download Matrix",
        "",
        "Generated by `tools/build_stage_coverage.py` from the live frontend",
        "stage registries and page wiring. Run with `--check` to verify this",
        "file matches the source.",
        "",
        f"- Shared block: `{data['shared_component']}`",
        f"- Shell placement: `{data['shell']}` renders stage children first,",
        "  then the shared Visualization + Download block (Visualization before",
        "  Downloads in DOM order).",
        f"- Workflows: {data['summary']['workflows']}; producers: "
        f"{data['summary']['producers']}; status counts: "
        f"{data['summary']['status_counts']}.",
        "",
        "Status rule: **PARTIAL** means the shared block is wired for every",
        "stage of the workflow, but producer-level DOM-order and serializer",
        "evidence is not exhaustive. **NOT_APPLICABLE** marks informational",
        "stages with no input or computation. **PASS** is reserved for",
        "producer-level evidence.",
        "",
        "## Workflow Wiring",
        "",
        "| Workflow | Page | Stages | `stageResult` wired |",
        "|---|---|---|---|",
    ]
    for w in data["workflows"]:
        lines.append(
            f"| {w['workflow']} | `{w['page']}` | {w['stage_count']} | "
            f"{'yes' if w['stage_result_wired'] else 'no (informational)'} |"
        )
    lines += [
        "",
        "## Producer Matrix",
        "",
        "| Producer ID | Workflow | Stage | Visualizations | Downloads | DOM order | Status | Evidence / Note |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for row in data["producers"]:
        evidence = ", ".join(f"`{p}`" for p in row["evidence"])
        note = row["note"].replace("|", "/")
        lines.append(
            f"| `{row['producer_id']}` | {row['workflow_id']} | "
            f"{row['stage_label']} (`{row['stage_id']}`) | "
            "Shared Visualization section | Shared Download section | "
            "Stage content → Visualization → Download | **{status}** | "
            "{evidence}. {note} |".format(
                status=row["status"], evidence=evidence, note=note
            )
        )
    lines += [
        "",
        "## Limits",
        "",
        "- This inventory is stage-level. A navigation stage can contain more",
        "  than one producer operation; those operations are not enumerated",
        "  here yet.",
        "- `frontend_tests` and `backend_tests` stay empty until tests are run",
        "  and recorded against each producer.",
        "- Frontend dependencies are installed; focused Vitest suites,",
        "  typecheck, build, and the Bacteriology overview Demo Data browser",
        "  check passed. Full browser QA (`frontend/scripts/qa-smoke.mjs`)",
        "  across all ten workspaces still needs local Chromium system libraries.",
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
            data["summary"]["producers"], "producers across",
            data["summary"]["workflows"], "workflows;",
            data["summary"]["status_counts"],
        )
        return 0
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json_text, encoding="utf-8")
    OUT_MD.write_text(md_text, encoding="utf-8")
    print(
        f"wrote {OUT_JSON.relative_to(ROOT)} and {OUT_MD.relative_to(ROOT)} "
        f"({data['summary']['producers']} producers)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
