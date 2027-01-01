"""Phase 2 regression pins for the tracked architecture findings.

* R-03: the single backend-only lane is identified and documented.
* R-04: the architecture-audit import graph reports module-scope (hard)
  cycles separately from lazy edges, matching the metrics tool's cycle
  authority count.
* R-05: the duplicate-responsibility probe ignores Python's module
  protocol hook ``__getattr__`` (defined by the language, not a copy).
"""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = REPO.parent
IMPORT_GRAPH = (
    ROOT
    / ".agents"
    / "skills"
    / "specialized"
    / "architecture-audit"
    / "scripts"
    / "import_graph.py"
)
METRICS_TOOL = REPO / "tools" / "architecture_metrics.py"
CONNECTION_TOOL = REPO / "tools" / "connection_audit.py"


def _metrics(tmp_path: Path) -> dict:
    out = tmp_path / "architecture.json"
    subprocess.run(
        [sys.executable, str(METRICS_TOOL), str(out)],
        cwd=REPO,
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(out.read_text(encoding="utf-8"))


def _import_graph() -> dict:
    proc = subprocess.run(
        [sys.executable, str(IMPORT_GRAPH), "--json"],
        cwd=REPO,
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(proc.stdout)


def test_r04_import_graph_separates_hard_cycles_from_lazy_edges(
    tmp_path: Path,
) -> None:
    graph = _import_graph()
    metrics = _metrics(tmp_path)
    assert {"modules", "graph", "hard", "lazy", "all_scope"} <= set(graph)
    hard = graph["hard"]
    lazy = graph["lazy"]
    all_scope = graph["all_scope"]
    assert hard["cycle_count"] == metrics["cycle_count"] == 0
    assert hard["cycles"] == metrics["cycles"] == []
    assert hard["edge_count"] + lazy["edge_count"] == all_scope["edge_count"]
    assert lazy["edge_count"] > 0
    assert all_scope["cycle_count"] > 0
    assert all_scope["cycles"], "lazy seams should stay visible as all-scope cycles"


def test_r05_duplicate_probe_ignores_module_protocol_hooks(
    tmp_path: Path,
) -> None:
    metrics = _metrics(tmp_path)
    duplicates = metrics["duplicate_route_helper_names"]
    assert "__getattr__" not in duplicates
    assert duplicates == {}


def test_r03_backend_only_lane_is_the_documented_tauri_shutdown() -> None:
    spec = importlib.util.spec_from_file_location(
        "connection_audit_phase2", CONNECTION_TOOL
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules.setdefault("connection_audit_phase2", module)
    spec.loader.exec_module(module)
    reasons = module.BACKEND_ONLY_REASONS
    # r773: the multitask analyze lane joined the reason table (the
    # backend-first delivery with the SPA panel the registered next
    # step). r774: the card-export family (twelve dataset/model card
    # lanes) and the stored-spec workflow replay joined the same
    # honesty — fifteen deliberate lanes. r775 (the
    # part35-followups-remaining-items absorption): the twelve card
    # variants were COLLAPSED to two GET lanes wired into the SPA
    # (Model Registry + Datasets Inspect), so the card family left
    # the backend-only census whole — three deliberate lanes.
    # r776 (the six-item round): the analyze lane's SPA panel SHIPPED
    # (the MultitaskPanel's second lane over mlApi.multitaskAnalyze)
    # and the replay action SHIPPED (the Builder ledger's Replay over
    # mlApi.workflowReplayRun) — both LEFT the table; the census stands
    # at ONE deliberate lane, the desktop-host shutdown.
    # r781 re-true: the r779 seat's backend-first provenance family
    # (environment / declared-manifest / compare-manifests /
    # compare-training-records — contract-pinned with the SPA
    # reproducibility panel the seated next step) joined the table as
    # the four documented backend-first lanes the r780 close-out
    # trued the connection-audit census to (the same five-lane
    # deliberate set this R03 pin mirrors) — FIVE deliberate lanes.
    assert "POST /api/v1/system/shutdown" in reasons
    assert "Tauri" in reasons["POST /api/v1/system/shutdown"]
    provenance_lanes = sorted(
        lane for lane in reasons if "/provenance/" in lane
    )
    assert len(provenance_lanes) == 4, provenance_lanes
    for lane in provenance_lanes:
        assert "backend-first" in reasons[lane], lane
    card_lanes = sorted(lane for lane in reasons if lane.endswith("card"))
    assert len(card_lanes) == 0, card_lanes
    # r785 (the 2027-01-01 branch absorption): the managed
    # feature-family benchmark lane the windows-mordred branch shipped
    # backend-first joined the table with its honest reason (the SPA
    # caller is the seated next step) — SIX deliberate lanes.
    assert "POST /api/v1/ml/feature-family-benchmark" in reasons
    assert "backend-first" in reasons["POST /api/v1/ml/feature-family-benchmark"]
    # the table stays deliberate: nothing beyond the host lane, the
    # four documented provenance lanes and the benchmark lane may
    # appear unexplained.
    assert len(reasons) == 6, sorted(reasons)
