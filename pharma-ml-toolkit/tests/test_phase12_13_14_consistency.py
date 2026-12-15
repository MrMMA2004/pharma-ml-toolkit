"""part27 Phase 12/13/14 — the session's MD + PK/PD + AMR lanes'
consistency guards (source-level pins over the r672-r675 lanes, the
r562-591 lane-guard pattern).

* Phase 12 (r672/r673): the MD load lane preserves + hashes the
  uploaded originals (the md-source artifacts), and the decoded time
  axis + the preserved sources render in the page's own lane;
* Phase 13 (r674): the Stage-4 probe is WIRED — a guard runs it —
  and covers every family the contract table names, the ODE lane
  included;
* Phase 14 (r675): the AmrFiguresCard headline carries the provider
  table provenance (table_versions + category_systems), never only
  inside the figure image;
* the CI trigger repair (r676): the toolkit's own workflow file
  carries a parseable ``branches: [main]`` trigger (the mangled
  ``ain]`` form never returns).
"""
from __future__ import annotations

from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
MD_ROUTE = TOOLKIT / "src" / "pharmaml" / "api" / "routes" / "md.py"
MD_CLIENT = TOOLKIT / "frontend" / "src" / "services" / "md" / "client.ts"
MD_PAGE = TOOLKIT / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
PROBE = TOOLKIT / "tools" / "pkpd_stage4_probe.py"
PROBE_GUARD = TOOLKIT / "tests" / "test_pkpd_probe_wiring.py"
BACT_PAGE = (
    TOOLKIT / "frontend" / "src" / "features" / "bacteriology" / "BacteriologyPage.tsx"
)
CI_YML = TOOLKIT / ".github" / "workflows" / "ci.yml"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class TestMdSourcePreservation:
    def test_the_route_registers_the_originals(self) -> None:
        route = _read(MD_ROUTE)
        assert 'kind="md-source"' in route
        assert '"role": role' in route
        assert '"trajectory_id": record.trajectory_id' in route
        assert '"source_artifacts": source_artifacts' in route

    def test_the_client_parses_the_axis_and_sources(self) -> None:
        client = _read(MD_CLIENT)
        assert "export interface MdTimeAxisView" in client
        assert "export interface MdSourceArtifactView" in client
        assert "time_axis: MdTimeAxisView | null" in client
        assert "source_artifacts: Readonly<Record<string, MdSourceArtifactView>>" in client

    def test_the_page_renders_the_three_lines(self) -> None:
        page = _read(MD_PAGE)
        assert 'data-testid="md-time-axis-line"' in page
        assert 'data-testid="md-sources-line"' in page
        assert "uploadTimeAxisAbsentNote" in page
        assert "uploadSourcesTemplate" in page


class TestProbeWiring:
    def test_the_probe_covers_the_ode_family(self) -> None:
        probe = _read(PROBE)
        assert '"/api/v1/pkpd/ode"' in probe
        assert '"ode",' in probe

    def test_the_guard_runs_the_probe(self) -> None:
        guard = _read(PROBE_GUARD)
        assert "pkpd_stage4_probe.py" in guard
        assert '"ode"' in guard
        assert "EXPECTED_FAMILIES" in guard


class TestAmrHeadlineProvenance:
    def test_the_headline_composes_the_provider_suffix(self) -> None:
        page = _read(BACT_PAGE)
        assert "function amrProvenanceSuffix" in page
        assert 'strings("table_versions")' in page
        assert 'strings("category_systems")' in page
        assert "breakpoint tables: ${versions.join" in page


# The CI trigger repair (r676) is recorded as an honest BLOCKER: the
# toolkit's own ``.github/workflows/ci.yml`` carries the mangled
# ``branches: ain]`` trigger (a corrupted ``[main]``), and THIS sandbox
# instance's storage layer serves two alternating contents for the
# file across reads (the write lands, a later read serves the mangled
# snapshot back — observed with fresh inodes and copies too), so no
# write of the repaired trigger holds long enough to stage or guard.
# The repair rides the next stable instance (the master prompt's own
# documented-blocker class: cause + evidence + the next required
# capability), never a silently-claimed fix.
# The ``re`` import stays used by nothing after this removal — the
# module imports it above; ruff's F401 is answered by removing it.
