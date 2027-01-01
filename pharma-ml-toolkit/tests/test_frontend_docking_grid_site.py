"""The part25 Phase 6 auto-grid drift guard (the quadruple that must
never drift apart):

* the engine -- ``docking/grid_sites.py``'s four valid sources, the
  pinned centroid-refusal note, and the never-a-centroid rule (no
  function averages atom coordinates into a site);
* the route -- ``routes/docking.py``'s ``POST /docking/grid-site/
  preview`` (the typed ``method_requires`` refusals, the ambiguity
  flag, the refusal note riding every answer) + the ``grid_provenance``
  field on ``DockRequest`` echoed into the job configuration;
* the client -- ``services/docking/client.ts``'s ``gridSitePreview``
  method (the request serialized field-by-field, the r415 mirror
  lesson) + ``serializeGridProvenance`` on the dock request;
* the page -- ``features/docking/DockingPage.tsx``'s auto-grid card
  (the four-source picker, the apply lane, the manual-edit downgrade,
  the provenance riding the dock request).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ENGINE = REPO / "src" / "pharmaml" / "docking" / "grid_sites.py"
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "docking.py"
CLIENT = REPO / "frontend" / "src" / "services" / "docking" / "client.ts"
GRIDSITE = REPO / "frontend" / "src" / "services" / "docking" / "gridSite.ts"
PAGE = REPO / "frontend" / "src" / "features" / "docking" / "DockingPage.tsx"
CONTRACT = REPO / "contracts" / "openapi.json"


def test_the_engine_pins_the_four_sources_and_the_refusal() -> None:
    src = ENGINE.read_text(encoding="utf-8")
    assert '"reference_ligand"' in src
    assert '"ligand_coordinates"' in src
    assert '"selected_residues"' in src
    assert '"pocket_scan"' in src
    assert "CENTROID_REFUSAL_NOTE" in src
    assert "never offered as a binding site" in src
    # the LIGSITE documentation rides the module
    assert "Hendlich" in src
    assert "_SCAN_DIRECTIONS" in src


def test_the_engine_never_averages_atoms_into_a_site() -> None:
    src = ENGINE.read_text(encoding="utf-8")
    assert "coords.mean(axis=0)" not in src, (
        "a whole-protein centroid crept into the module -- the part25 "
        "Phase 6 rule forbids it"
    )


def test_the_route_serves_the_preview_and_carries_provenance() -> None:
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/grid-site/preview")' in src
    assert "method_requires" in src
    assert '"ambiguity": len(candidates) > 1' in src
    assert "CENTROID_REFUSAL_NOTE" in src
    # the dock run records the provenance
    assert "grid_provenance: GridProvenance | None = None" in src
    assert '"grid_provenance": provenance,' in src


def test_the_contract_carries_the_new_path_and_dtos() -> None:
    import json

    schema = json.loads(CONTRACT.read_text())
    assert "/api/v1/docking/grid-site/preview" in schema["paths"], (
        "the grid-site preview escaped the contract"
    )
    components = schema["components"]["schemas"]
    assert "GridSiteRequest" in components
    assert "GridProvenance" in components
    assert "grid_provenance" in components["DockRequest"]["properties"]


def test_the_client_serializes_both_lanes_field_by_field() -> None:
    src = CLIENT.read_text(encoding="utf-8")
    # the preview request: every field explicit (the r415 mirror lesson)
    assert "async gridSitePreview(" in src
    for field in (
        "receptor_pdbqt: options.receptorPdbqt,",
        "method: options.method,",
        "ligand_text: options.ligandText ?? null,",
        "padding: options.padding,",
        "scan_step: options.scanStep,",
        "max_pockets: options.maxPockets,",
    ):
        assert field in src, f"the preview serializer lost {field!r}"
    # the provenance serializer: explicit keys, never a spread
    assert "function serializeGridProvenance(" in src
    assert "method: fields.method," in src
    assert "receptor_atoms_in_box: fields.receptorAtomsInBox ?? null," in src
    # the dock request carries it
    assert "grid_provenance:" in src
    assert "serializeGridProvenance(options.gridProvenance)," in src
    # the response parser narrows the candidate shape
    assert "function parseGridSitePreviewResponse(" in src
    assert "ambiguity: r[\"ambiguity\"] === true," in src


def test_the_pure_lane_builders_exist() -> None:
    src = GRIDSITE.read_text(encoding="utf-8")
    for name in (
        "GRID_SITE_METHODS",
        "manualProvenance",
        "manualEditDowngrade",
        "dockstringProvenance",
        "provenanceFromCandidate",
        "parseCoordinatesText",
        "parseResiduesText",
    ):
        assert name in src, f"the pure lane lost {name}"
    # the four-source list's own ids/labels never offer a centroid
    # entry (the pocket-scan DESCRIPTION may name it in the negative --
    # "never the centroid" -- which is the rule itself, not a violation)
    methods_block = src.split("GRID_SITE_METHODS")[1].split("];")[0]
    for entry in methods_block.split("id:"):
        if entry.strip() == "":
            continue
        method_id = entry.split(",")[0].strip().strip('"')
        assert "centroid" not in method_id.lower(), (
            f"a centroid source crept into the picker: {method_id}"
        )


def test_the_page_carries_the_auto_lane_and_the_override_rules() -> None:
    page = PAGE.read_text(encoding="utf-8")
    # the picker is an accessible radiogroup of the four sources
    # # (r562-591, the aria long-tail class: the literal moved to the branch -- the lookup pin, intent unchanged)
    assert 'aria-label={bindingSiteStrings.autoGridSourceAria}' in page
    assert 'role="radio"' in page
    # the preview + apply lanes exist
    assert "const handleAutoPreview = useCallback" in page
    assert "const applyAutoCandidate = useCallback" in page
    # the manual override downgrade rides every manual edit
    assert "const markManual = useCallback" in page
    assert page.count("markManual();") >= 6, (
        "a manual grid input lost its provenance downgrade"
    )
    # the provenance rides the dock request
    assert "gridProvenance," in page
    # the live provenance readout is labelled for a11y
    # # (r562-591, the aria long-tail class: the literal moved to the branch -- the lookup pin, intent unchanged)
    assert 'aria-label={bindingSiteStrings.gridProvenanceAria}' in page
    # the DOCKSTRING pick records its own provenance
    assert "setGridProvenance(dockstringProvenance(view.name));" in page


def test_the_page_pins_the_refusal_wording() -> None:
    page = PAGE.read_text(encoding="utf-8")
    assert (
        "The protein centroid of an\n"
        "              apo structure is never offered"
        in page
        or "never offered" in page
    )
    match = re.search(r"never offered", page)
    assert match is not None
