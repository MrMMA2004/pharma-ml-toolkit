"""The MD-5 real-trajectory ingestion drift guard (the roadmap's row 41).

The lane spans four sources that must never drift apart:

* the reader -- ``md/readers.py``: the OPTIONAL ``MDAnalysis`` wheel
  decodes ``.xtc`` / ``.dcd`` / multi-model ``.pdb`` files into the
  SAME in-memory ``Trajectory`` the synthetic demo feeds, with the
  parse bounds enforced BEFORE the coordinates materialise and the
  honest ``DependencyError`` (the pip hint) when the wheel is absent;
* the route -- ``routes/md.py``'s ``POST /api/v1/md/load``: the
  datasets lane's own 64 MiB cap + the 415 whitelist + the file-pair
  rule (an xtc/dcd/trr needs its topology), the session-store
  registration, and the REAL metric bundle riding the answer; the
  hbond/plif/cv lanes' ``source: "session"`` + ``trajectory_id``;
* the client -- ``services/md/client.ts``'s ``loadTrajectory``
  (``api.postForm``) with ``parseTrajectoryLoad``'s strict narrowing
  (the mdtraj- id prefix, the meta/bundle count agreement, the
  mdanalysis flag) and the session passthrough on the three lane
  options;
* the page -- ``features/md/MDPage.tsx``'s stage-one file chip (the
  two file inputs, the honest-degrade note, the upload button, the
  session-trajectory meta line) and the lane mapping
  ``sourceKey === "file" -> source: "session"``.

plus the lane's own vitest pair -- ``TrajectoryUploadLane.test.tsx``.

Plus the roadmap's own honesty clauses:

* without the wheel the lane answers the honest 422 (the pip hint),
  never a silent 500;
* the upload cap is the datasets lane's own 64 MiB rule;
* a single-frame file reports the honest PCA note, never a fabricated
  projection.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
READER = REPO / "src" / "pharmaml" / "md" / "readers.py"
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "md.py"
CLIENT = REPO / "frontend" / "src" / "services" / "md" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
VITEST = (
    REPO / "frontend" / "src" / "features" / "md" / "__tests__"
    / "TrajectoryUploadLane.test.tsx"
)
API_TESTS = REPO / "tests" / "api" / "test_md_load.py"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def _reader() -> str:
    return READER.read_text(encoding="utf-8")


def _route() -> str:
    return ROUTE.read_text(encoding="utf-8")


def _client() -> str:
    return CLIENT.read_text(encoding="utf-8")


def _page() -> str:
    return PAGE.read_text(encoding="utf-8")


def _vitest() -> str:
    return VITEST.read_text(encoding="utf-8")


def _api_tests() -> str:
    return API_TESTS.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the reader
# ---------------------------------------------------------------------------

def test_reader_is_optional_wheel_gated() -> None:
    text = _reader()
    assert "def mdanalysis_available() -> bool:" in text
    assert "def require_mdanalysis() -> Any:" in text
    # the honest DependencyError with the pip hint, never a bare ImportError
    assert "DependencyError(" in text
    assert "pip install MDAnalysis" in text
    # the parse bounds live BEFORE the coordinate materialisation
    assert "MAX_LOAD_FRAMES" in text and "MAX_LOAD_ATOMS" in text
    frames_guard = re.search(
        r"n_atoms > max_atoms", text
    )
    assert frames_guard is not None, "the atom bound must guard the decode"


def test_reader_builds_the_house_trajectory() -> None:
    text = _reader()
    assert "Trajectory(" in text and "Topology(" in text
    # the residue metadata rides when the topology carries it
    assert "residue_names" in text and "residue_ids" in text


# ---------------------------------------------------------------------------
# the route
# ---------------------------------------------------------------------------

def test_route_registers_the_load_lane() -> None:
    text = _route()
    assert '@router.post("/load")' in text
    assert "load_trajectory(" in text
    assert "MAX_UPLOAD_BYTES" in text
    # the honest-degrade 422 (the pip hint), never a silent 500
    assert "MDAnalysis is required" in text
    assert "pip install MDAnalysis" in text
    # the 415 whitelist + the 413 cap + the file-pair rule
    assert "Unsupported trajectory file type" in text
    assert "byte session cap" in text
    assert "needs its topology file" in text


def test_route_session_source_feeds_the_lanes() -> None:
    text = _route()
    # the three structure lanes accept the session source
    assert text.count('Literal["synthetic", "inline", "session"]') == 3
    assert 'if source == "session":' in text
    assert "Unknown trajectory_id." in text
    # every resolver call site forwards the store + the id
    assert text.count("md_store=request.app.state.md_trajectory_store") == 2
    assert text.count("trajectory_id=req.trajectory_id") == 2


def test_route_metric_bundle_honest_single_frame_pca() -> None:
    text = _route()
    # the single-frame honest degrade (only reachable through md/load)
    assert "PCA needs at least two frames" in text
    assert "if traj.n_frames >= 2:" in text


# ---------------------------------------------------------------------------
# the client
# ---------------------------------------------------------------------------

def test_client_load_lane_strict_narrowing() -> None:
    text = _client()
    assert "async loadTrajectory(" in text
    assert "api.postForm(\n      \"/api/v1/md/load\",\n      form,\n    )" in text
    assert "export function parseTrajectoryLoad(" in text
    # the strict id prefix + the mdanalysis flag + the count agreement
    assert 'startsWith("mdtraj-")' in text
    assert 'r["mdanalysis"] !== true' in text
    assert "the meta frame/atom counts disagree with the bundle" in text
    # the three lane options AND their three responses carry the union
    assert text.count('readonly source: "synthetic" | "inline" | "session";') == 6
    assert text.count("readonly trajectoryId?: string | null;") == 3


def test_client_single_frame_pca_honest_null() -> None:
    text = _client()
    # the pca parser accepts the honest null block (the note rides)
    assert "method: null," in text
    assert "explained_variance_ratio: null" in text


# ---------------------------------------------------------------------------
# the page
# ---------------------------------------------------------------------------

def test_page_carries_the_file_lane() -> None:
    text = _page()
    assert '"synthetic" | "inline" | "file"' in text
    # (the r548-549 lane moved the file lane's label, the two inputs'
    # aria labels and the honest-degrade note into the mdLoadTopology
    # branch — the page consumes the loadStrings lookups and the frozen
    # anchors live in en.ts; the r498 truing class, the intent
    # unchanged)
    assert "loadStrings.sourceFileLabel" in text
    assert "handleUploadTrajectory" in text
    assert "mdApi.loadTrajectory" in text
    assert "aria-label={loadStrings.topologyFileAria}" in text
    assert "aria-label={loadStrings.trajectoryFileAria}" in text
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'sourceFileLabel: "Trajectory file (MD-5)",' in _en
    assert 'topologyFileAria: "the trajectory topology file",' in _en
    assert 'trajectoryFileAria: "the trajectory coordinate file",' in _en
    # the honest-degrade note states the contract (not imagined controls)
    # (the r548-549 lane moved the note into the mdLoadTopology branch's
    # fileNote — the lookup pinned here, the frozen anchor in en.ts;
    # the r498 truing class, the intent unchanged)
    assert "loadStrings.fileNote" in text
    assert "POST /api/v1/md/load (MD-5)" in _en
    assert "MDAnalysis wheel" in _en
    # the session mapping: the file source rides the three lanes
    assert text.count('sourceKey === "file" ? "session" : sourceKey') == 3
    assert "upload and load a trajectory file first (stage one)" in text


# ---------------------------------------------------------------------------
# the vitest pair + the API tests + the roadmap status
# ---------------------------------------------------------------------------

def test_vitest_pair_pins_the_user_flow() -> None:
    text = _vitest()
    assert "Trajectory file (MD-5)" in text
    assert "loadTrajectory" in text
    assert "session trajectory mdtraj-" in text
    assert "pip install MDAnalysis" in text


def test_api_tests_pin_the_acceptance_clauses() -> None:
    text = _api_tests()
    # the dependency-gated test (skipped-with-reason when absent)
    assert "skipif(" in text and "mdanalysis_available()" in text
    assert "reason=" in text
    # 1crn.pdb loads, the atom count matches, RMSD-to-first runs
    assert "1crn.pdb" in text
    assert "327" in text
    assert "approx(0.0" in text
    # the honest-degrade + cap lanes
    assert "MDAnalysis is required" in text
    assert "byte session cap" in text


def test_roadmap_row_marked_implemented() -> None:
    text = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round \d+, v1\.2\.\d+\)\*\* — "
        r"the `POST /api/v1/md/load`",
        text,
    )
    assert match is not None, (
        "the MD-5 row's Current status must carry the Implemented stamp "
        "(the round + the version the ship lands)"
    )
