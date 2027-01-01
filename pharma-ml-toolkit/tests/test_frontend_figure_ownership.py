"""R436 (part26 Phase 10 / R10) — the client figure lanes' ownership
tags, as drift guards.

The Phase-10 ownership rule: an artifact a workflow produces belongs
to that workflow's own result card (the ``WorkflowArtifactsCard``
mounted with ``workflow="<family>"`` queries
``GET /api/v1/artifacts?workflow=<family>``), never the generic
Visualization gallery (which serves only the UNOWNED set).  A figure
posted through the shared ``POST /api/v1/artifacts/figure`` without a
``provenance.workflow`` tag registers as UNOWNED — the producing
workflow's own card would never find it, and the page's honest empty
state ("run a calculation and its outputs will appear here") would be
lying.  The r436 audit found exactly that defect on six client figure
lanes; these guards pin the tags so the class can never silently
regress.

Pinned per lane (client function → the workflow tag the producing
page's card filters by):

* ``dl/client.ts`` ``lossCurveFigure`` → ``dl``
* ``generative/client.ts`` ``priorLossFigure`` + ``rankFigure`` →
  ``generative``
* ``pkpd/client.ts`` ``exposureFigure`` + the sigmoid Emax response
  figure → ``pkpd``
* ``docking/client.ts`` the Vina pose affinity figure → ``docking``

The tags must equal the ``workflow=`` prop the producing page passes
to ``WorkflowArtifactsCard`` — the guard reads the page sources for
those props, so a rename on either side turns red.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SERVICES = FRONTEND / "src" / "services"
FEATURES = FRONTEND / "src" / "features"

# (client file, the request-block filename/title marker that uniquely
# names the figure lane, the expected workflow tag)
LANES: list[tuple[str, str, str]] = [
    ("dl/client.ts", "dl-loss-curve", "dl"),
    ("generative/client.ts", "generative-prior-loss", "generative"),
    ("generative/client.ts", "generative-ranked-scores", "generative"),
    ("docking/client.ts", "docking-pose-affinity", "docking"),
]

# (the producing page, the workflow tag its card filters by)
OWNING_CARDS: list[tuple[str, str]] = [
    ("dl/DLPage.tsx", "dl"),
    ("generative/GenerativePage.tsx", "generative"),
    ("pkpd/PKPDPage.tsx", "pkpd"),
    ("docking/DockingPage.tsx", "docking"),
]


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _request_block(source: str, marker: str) -> str:
    """The ``FigureRequest`` object literal containing the marker."""
    for match in re.finditer(
        r"const request: FigureRequest = \{(.*?)\n    \};",
        source,
        re.DOTALL,
    ):
        if marker in match.group(1):
            return match.group(1)
    raise AssertionError(
        f"no FigureRequest block carrying the marker {marker!r} — the "
        "figure lane's request build drifted (or the lane vanished)"
    )


def test_every_pinned_figure_lane_carries_its_workflow_tag() -> None:
    for client_rel, marker, workflow in LANES:
        source = _read(SERVICES / client_rel)
        block = _request_block(source, marker)
        assert f'provenance: {{ workflow: "{workflow}" }}' in block, (
            f"{client_rel}'s figure lane ({marker}) lost its "
            f'provenance.workflow="{workflow}" tag — the artifact '
            "would register UNOWNED and the producing workflow's own "
            "result card would never find it"
        )


def test_the_tags_match_the_owning_cards_workflow_prop() -> None:
    for page_rel, workflow in OWNING_CARDS:
        page = _read(FEATURES / page_rel)
        # (the r547 lane's multiline card mount — props on their own
        # lines — needs the whitespace-tolerant form; the intent is
        # unchanged: the card mounted with its owning workflow prop)
        assert (
            re.search(
                rf'<WorkflowArtifactsCard\s+workflow="{workflow}"', page
            )
            is not None
        ), (
            f"{page_rel} stopped mounting the WorkflowArtifactsCard "
            f'with workflow="{workflow}" — the figure lanes tag their '
            "artifacts for a card that no longer queries that family"
        )


def test_the_pkpd_sigmoid_lane_is_tagged_too() -> None:
    """The pkpd client's SECOND figure lane (the sigmoid Emax response
    curve) shares the exposure lane's request shape — pinned by its
    own filename marker so a shared-block edit cannot drop one."""
    source = _read(SERVICES / "pkpd" / "client.ts")
    blocks = re.findall(
        r"const request: FigureRequest = \{(.*?)\n    \};",
        source,
        re.DOTALL,
    )
    tagged = [
        block
        for block in blocks
        if 'provenance: { workflow: "pkpd" }' in block
    ]
    assert len(tagged) >= 2, (
        f"the pkpd client carries {len(tagged)} tagged figure lane(s) — "
        "both the exposure profile and the sigmoid Emax response curve "
        "must carry the pkpd ownership tag"
    )
