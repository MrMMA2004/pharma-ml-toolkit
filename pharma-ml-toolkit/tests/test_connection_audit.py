"""The connection-audit regression pins (r424 — part25 Phase 18/19 era).

The one-by-one backend-to-frontend connection audit
(``tools/connection_audit.py``, report at
``docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md``) is not a one-off:
these pins turn its invariants red the moment a lane drifts.

* the committed ``contracts/openapi.json`` must equal the live schema
  (the drift gate re-verified outside ``tests/api/test_contracts.py``);
* ZERO contract-gap lanes (a frontend caller whose operationId/schema
  pins are missing from the generated ``api.d.ts``);
* ZERO frontend orphan call sites (a call to a route that does not
  exist);
* ZERO unclassified backend-only lanes (a new lane without a SPA caller
  forces an honest BACKEND_ONLY_REASONS entry, never a silent pass);
* the backend-only census is ZERO (the r426 connect-up — the owner's
  standing directive wired all thirteen R424-classified lanes: every
  one of the 230 live operations now has a SPA consumer; a change
  here is a real product decision this pin makes explicit);
* spot-pins: representative lanes stay CONNECTED with their known
  client files (chemistry descriptors, amr workspace-audit, the jobs
  lane, the runs lineage lane).
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TOOL = REPO / "tools" / "connection_audit.py"


def _load_tool():
    spec = importlib.util.spec_from_file_location("connection_audit_under_test", TOOL)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    sys.modules.setdefault("connection_audit_under_test", module)
    spec.loader.exec_module(module)
    return module


_AUDIT = None


def audit() -> dict:
    global _AUDIT
    if _AUDIT is None:
        _AUDIT = _load_tool().run_audit()
    return _AUDIT


def test_contract_parity_holds() -> None:
    assert audit()["parity"] is True, (
        "contracts/openapi.json drifted from the live app schema — "
        "re-run tools/export_openapi.py"
    )


def test_zero_contract_gaps() -> None:
    counts = audit()["counts"]
    assert counts["contract_gap"] == 0


def test_zero_frontend_orphans() -> None:
    assert audit()["counts"]["orphans"] == 0


def test_zero_unclassified_backend_only_lanes() -> None:
    counts = audit()["counts"]
    assert counts.get("unclassified", 0) == 0, (
        "a backend-only lane lost its honest classification — add the "
        "reason to BACKEND_ONLY_REASONS in tools/connection_audit.py"
    )


def test_backend_only_census_is_the_pinned_desktop_host_lane() -> None:
    """r753: the census is EXPLICITLY pinned, not accidentally zero.

    The r426 connect-up wired all thirteen R424-classified lanes, so the
    census stood at zero.  r753 added the host lane; r773 added the
    backend-first multitask analyze lane; r774 (the part35-followups
    absorption) added the thirteen card-export and workflow-replay
    lanes; the part35 follow-ups collapsed the twelve card variants to
    two GET lanes wired into the Model Registry and Datasets Inspect
    UI; r776 CLOSED the last two backend-first product lanes —
    the MultitaskPanel's analyze action (mlApi.multitaskAnalyze) and
    the ledger drill-down's Replay button (mlApi.workflowReplayRun);
    and r780 classified the FOUR provenance lanes the r779 seat
    shipped backend-first (the reproducibility family under
    /api/v1/ml/provenance/, SPA surface the seated next step).
    The four provenance audit lanes now have SPA consumers.  r785
    (the 2027-01-01 branch absorption) classified the managed
    feature-family benchmark lane the windows-mordred branch shipped
    backend-first.  The deliberate backend-only lanes are desktop-host
    shutdown, called by the Tauri sidecar supervisor on app
    close/restart (never by the SPA), and the feature-family
    benchmark, whose SPA caller is the seated next step.
    Any other move in this census is a real product decision — update the
    reason table and this pin together.
    """
    counts = audit()["counts"]
    assert counts["backend_only"] == 2, (
        f"backend-only census moved to {counts['backend_only']} — a lane "
        "gained or lost its caller; update BACKEND_ONLY_REASONS and this "
        "pin together"
    )
    backend_only = [
        r for r in audit()["rows"] if r["verdict"] == "BACKEND-ONLY"
    ]
    assert sorted(
        (r["method"], r["path"]) for r in backend_only
    ) == [
        ("POST", "/api/v1/ml/feature-family-benchmark"),
        ("POST", "/api/v1/system/shutdown"),
    ]


def test_spot_lanes_stay_connected() -> None:
    rows = {(r["method"], r["path"]): r for r in audit()["rows"]}
    spots = [
        ("POST", "/api/v1/chemistry/descriptors"),
        ("GET", "/api/v1/amr/workspace-audit"),
        ("POST", "/api/v1/amr/taxonomy/import"),
        ("GET", "/api/v1/jobs"),
        ("GET", "/api/v1/runs"),
        ("GET", "/api/v1/datasets/{dataset_id}/column/{column}"),
        ("POST", "/api/v1/dl/train"),
        ("GET", "/api/v1/health"),
        # the r426 connect-up: the thirteen former BACKEND-ONLY lanes
        # stay CONNECTED with their recorded callers (a regression here
        # is a lane silently losing its SPA consumer)
        ("GET", "/api/v1/capabilities/{capability_id}"),
        ("GET", "/api/v1/amr/organisms/{tax_id}"),
        ("GET", "/api/v1/amr/breakpoints/providers"),
        ("POST", "/api/v1/amr/surveillance/import"),
        ("GET", "/api/v1/amr/taxonomy/imports"),
        ("POST", "/api/v1/ml/report"),
        ("POST", "/api/v1/ml/feature-selection"),
        ("POST", "/api/v1/ml/feature-permutation"),
        ("GET", "/api/v1/applicability-domain/catalog"),
        ("GET", "/api/v1/workflow/runs/{run_id}"),
        ("GET", "/api/v1/database/preferences/{key}"),
        ("GET", "/api/v1/runs/{run_id}/environment-card"),
        ("POST", "/api/v1/runs/compare"),
        ("GET", "/api/v1/audit"),
        # the part35 card-export lanes (collapsed to two GET routes and
        # wired into the Model Registry and Datasets Inspect UI)
        ("GET", "/api/v1/datasets/{dataset_id}/dataset-card"),
        ("GET", "/api/v1/ml/trained/{model_id}/model-card"),
    ]
    for method, path in spots:
        row = rows[(method, path)]
        assert row["verdict"] == "CONNECTED", f"{method} {path}: {row}"
        assert row["callers_raw"], f"{method} {path}: no caller recorded"


def test_every_operation_has_backend_anchor() -> None:
    for row in audit()["rows"]:
        assert row["backend"] not in ("", "<unknown>"), row
        assert ":" in row["backend"], row


def test_committed_report_matches_a_fresh_render() -> None:
    """The QA report is evidence: a stale report fails like a red lane."""
    tool = _load_tool()
    assert tool.report_is_current(audit()), (
        "docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md is stale — run "
        "`python tools/connection_audit.py --report`"
    )
