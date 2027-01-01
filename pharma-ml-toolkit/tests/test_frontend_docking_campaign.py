"""The DOCK-2 campaign-lane drift guard (the roadmap's row 20).

The lane spans four sources that must never drift apart:

* the route -- ``routes/docking.py``'s ``POST /api/v1/docking/campaign``
  (job mode) + ``GET /api/v1/docking/campaign/{id}/census`` over the
  REAL engine (``docking/workflow.py``'s ``run_vina_batch`` with
  ``skip_existing=...``): every pose + log lands under a DURABLE
  per-campaign folder in the persistence data dir, the pre-flight
  resume census (``vina_batch_progress``) rides the submit answer AND
  the read lane, cancellation lands BETWEEN ligands through the
  engine's own ``on_ligand`` seam;
* the engine -- ``docking/workflow.py``'s own ``skip_existing``
  parameter + the ``on_ligand`` cancellation seam (DOCK-2's own
  addition) + the ``vina_batch_progress`` census the route reuses;
* the client -- ``services/docking/client.ts``'s ``campaignSubmit`` +
  ``campaignCensus`` operations with their strict parsers
  (``parseCampaignResultView`` / ``parseCampaignCensus``: the absent
  census stays null, the skipped rows ride the engine's own fields);
* the page -- ``features/docking/DockingPage.tsx``'s Run Docking stage
  campaign card (the id input, the ``=== name ===``-marked ligand
  blocks paste lane with its client pre-flight, the skip-existing
  toggle, the census readout, the per-ligand rows with the skipped
  rows highlighted);

plus the lane's own vitest pair -- ``CampaignLane.test.tsx`` and the
client pair ``campaign-client.test.ts``.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "docking.py"
USE_CASE = REPO / "src" / "pharmaml" / "application" / "docking.py"
ENGINE = REPO / "src" / "pharmaml" / "docking" / "workflow.py"
CLIENT = REPO / "frontend" / "src" / "services" / "docking" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "docking" / "DockingPage.tsx"
VITEST_PAGE = (
    REPO / "frontend" / "src" / "features" / "docking" / "__tests__"
    / "CampaignLane.test.tsx"
)
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "docking" / "__tests__"
    / "campaign-client.test.ts"
)
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_real_engine_durably() -> None:
    """The campaign route over the REAL run_vina_batch, durably.

    R463 (the part27 Phase-4 docking route-family migration): the
    campaign lane's implementation moved verbatim into
    ``pharmaml/application/docking.py`` — the source pins follow the
    OWNING module now (the r460/r462 collision-truing class), with
    BOTH lane surfaces covered: the route keeps the route decorators
    + the engine pre-flight import + the facade wiring, the use case
    carries the engine call, the durable folder, the census and the
    cancellation seam.
    """
    src = ROUTE.read_text(encoding="utf-8")
    own = USE_CASE.read_text(encoding="utf-8")
    assert '@router.post("/campaign")' in src, (
        "the campaign route was removed from routes/docking.py"
    )
    assert (
        '@router.get("/campaign/{campaign_id}/census")' in src
    ), "the campaign census read lane was removed"
    assert "from pharmaml.docking.workflow import" in src
    # the route's facades stay wired to the application layer
    assert "from pharmaml.application.docking import" in src, (
        "the campaign facade lost its application-layer import"
    )
    assert "run_docking_campaign(" in src, (
        "the campaign body facade stopped delegating to the use case"
    )
    assert "campaigns_root(request.app.state.persistence)" in src, (
        "the campaigns-root facade lost its persistence port"
    )
    # the engine + durability implementation lives in the use case now
    assert "from pharmaml.docking.workflow import" in own
    assert "run_vina_batch," in own or "run_vina_batch" in own
    assert "vina_batch_progress" in own, (
        "the use case stopped reusing the engine's own resume census"
    )
    # the durable folder under the persistence data dir
    assert "campaigns" in own and "persistence.data_dir" in own
    # the ephemeral-session boundary is an honest refusal
    assert "durable data dir" in own
    # the engine's own cancellation seam rides the use-case body
    assert "on_ligand" in own
    assert "Cancelled between campaign ligands" in own
    # the skip lane forwards the engine's own heuristic
    assert "skip_existing" in own
    assert "skip_existing" in src


def test_the_engine_keeps_the_seam_and_the_census() -> None:
    """The engine's own on_ligand seam + skip_existing resume stay."""
    src = ENGINE.read_text(encoding="utf-8")
    assert "def run_vina_batch(" in src
    assert "skip_existing: bool = False" in src, (
        "the engine lost its resume flag"
    )
    assert "on_ligand: Callable[[int], None] | None = None" in src, (
        "the engine lost its cancellation/telemetry seam"
    )
    assert "def vina_batch_progress(" in src, (
        "the engine's own pre-flight census was removed"
    )


def test_the_client_carries_the_operations_and_parsers() -> None:
    """The campaignSubmit + campaignCensus + strict parsers stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async campaignSubmit(" in src, (
        "the campaignSubmit operation was removed"
    )
    assert "async campaignCensus(" in src, (
        "the campaignCensus operation was removed"
    )
    assert '"/api/v1/docking/campaign"' in src
    assert "export function parseCampaignResultView(" in src, (
        "the campaign result parser was removed"
    )
    assert "export function parseCampaignCensus(" in src, (
        "the campaign census parser was removed"
    )
    # the typed views stay
    assert "CampaignResultView" in src and "CampaignCensusView" in src


def test_the_page_carries_the_campaign_card() -> None:
    """The Run Docking stage's campaign card stays."""
    src = PAGE.read_text(encoding="utf-8")
    assert 'data-testid="campaign-card"' in src, (
        "the campaign card was removed from the Run Docking stage"
    )
    # the paste lane + its client pre-flight
    # (the r544-547 lane moved the paste lane's aria label into the
    # dockingEngineDock branch — the page consumes the lookup
    # expression and the frozen anchor lives in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "aria-label={engineDockStrings.campaignLigandsAria}" in src
    assert (
        'campaignLigandsAria: "the campaign ligand PDBQT blocks",'
        in (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts")
        .read_text(encoding="utf-8")
    )
    assert "parseCampaignEntries" in src, (
        "the paste lane lost its pre-flight parser"
    )
    # the skip-existing toggle + the census read lane
    # (the r544-547 lane moved the toggle's label into the
    # dockingEngineDock branch — the lookup pinned here, the frozen
    # anchor in en.ts; the r498 truing class, the intent unchanged)
    assert "engineDockStrings.campaignSkipExistingCheck" in src
    assert (
        'campaignSkipExistingCheck: "skip existing (the resume lane)",'
        in (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts")
        .read_text(encoding="utf-8")
    )
    assert 'data-testid="campaign-census-read"' in src
    # the census view + the result view + the skipped-row highlight
    assert 'data-testid="campaign-census-view"' in src
    assert 'data-testid="campaign-result-view"' in src
    assert 'data-skipped={row.skipped ? "true" : undefined}' in src
    # the submit rides the typed service layer
    assert "dockingApi.campaignSubmit({" in src


def test_the_vitest_pair_pins_the_acceptance() -> None:
    """The lane's own vitest pair: the resume-control clause."""
    page_src = VITEST_PAGE.read_text(encoding="utf-8")
    assert "renders the campaign card and arms the resume lane" in page_src
    assert "renders the resume census + the skipped rows" in page_src
    # the roadmap's own "vitest resume-control test" clause
    assert "resume-control" in page_src
    # the pre-flight clause: a doomed block is refused HERE
    assert "never fired" in page_src

    client_src = VITEST_CLIENT.read_text(encoding="utf-8")
    assert "mirrors the engine's own census counts" in client_src
    assert "keeps a null census honestly null" in client_src
    assert "the skipped row" in client_src


def test_the_api_test_file_carries_the_acceptance() -> None:
    """The roadmap's fail-first API clauses, verbatim."""
    test_src = (
        REPO / "tests" / "api" / "test_docking_campaign.py"
    ).read_text(encoding="utf-8")
    assert "test_the_campaign_runs_resumes_and_the_census_reads_it" in (
        test_src
    )
    assert "test_the_ephemeral_boundary_is_an_honest_refusal" in test_src
    assert "test_the_crashed_ligand_redo_rule" in test_src
    assert "test_the_honest_refusal_lanes" in test_src


def test_roadmap_row_twenty_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 385[^\n]*"
        r"run_vina_batch[^\n]*on_ligand",
        src,
    )
    assert match is not None, (
        "the DOCK-2 row's status was not trued to the r385 implementation"
    )
