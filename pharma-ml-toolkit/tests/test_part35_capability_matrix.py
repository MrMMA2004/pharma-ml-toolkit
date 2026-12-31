"""Part 35 capability matrix truthing pins.

The matrix is documentation, but several rows have been wrong in the past
(multi-task stayed Partial after the panel existed; r764 probes gave false
negatives). These pins catch the most common drift: a row that claims a
capability is wired must name its route, its UI file and at least one test.

The drift guard tool (``tools/capability_matrix_guard.py``) re-derives
every table row's factual claims from live evidence: cited paths must
exist, cited VERB /path routes must be live OpenAPI paths, Class cells
must be V / E / P / M, and a P/M row that cites an existing UI file and
route is flagged for re-checking.
"""

from __future__ import annotations

import re
from pathlib import Path

from tools.capability_matrix_guard import check_matrix

REPO = Path(__file__).resolve().parents[2]
MATRIX = REPO / "pharma-ml-toolkit" / "docs" / "QA" / "PART35_PHASE4_CAPABILITY_MATRIX.md"


def _read_matrix() -> str:
    return MATRIX.read_text(encoding="utf-8")


def test_matrix_exists_and_records_multi_task_as_wired() -> None:
    text = _read_matrix()
    assert "Multi-task learning" in text
    # The row must classify multi-task as V (wired) and name the panel.
    assert "MultitaskPanel.tsx" in text
    assert "POST /api/v1/ml/multitask/train" in text


def test_matrix_keeps_partial_and_missing_rows_honest() -> None:
    text = _read_matrix()
    assert "Cross-workflow experiment comparison" in text
    assert "RunLineage.tsx" in text
    assert "POST /api/v1/runs/compare" in text
    assert "Transporter prediction" in text
    assert "| M |" in text


def test_matrix_names_the_implementation_queue() -> None:
    text = _read_matrix()
    assert "Implementation queue" in text
    assert "External connectors" in text


def test_matrix_records_the_offline_connector_as_wired() -> None:
    text = _read_matrix()
    assert "ConnectorsPanel.tsx" in text
    assert "POST /api/v1/connectors/pubchem/import" in text
    assert "tests/api/test_connectors_api.py" in text


class TestCapabilityMatrixDriftGuard:
    def test_guard_is_clean_on_the_committed_matrix(self) -> None:
        assert check_matrix() == []

    def test_guard_flags_a_removed_or_unknown_file_reference(self, tmp_path) -> None:
        text = _read_matrix()
        tampered = text.replace("`ml/sar.py`", "`ml/sar_removed.py`", 1)
        assert tampered != text
        matrix = tmp_path / "matrix.md"
        matrix.write_text(tampered, encoding="utf-8")
        findings = check_matrix(matrix_path=matrix)
        assert any("ml/sar_removed.py" in finding for finding in findings)

    def test_guard_flags_a_route_missing_from_the_contract(self, tmp_path) -> None:
        text = _read_matrix()
        tampered = text.replace(
            "POST /chemistry/sar/mmp", "POST /chemistry/sar/removed", 1
        )
        assert tampered != text
        matrix = tmp_path / "matrix.md"
        matrix.write_text(tampered, encoding="utf-8")
        findings = check_matrix(matrix_path=matrix)
        assert any("/chemistry/sar/removed" in finding for finding in findings)

    def test_guard_flags_a_partial_row_that_cites_existing_ui_and_route(
        self, tmp_path
    ) -> None:
        text = _read_matrix()
        marker = "| Multi-task learning |"
        line_start = text.index(marker)
        line_end = text.index("\n", line_start)
        row = text[line_start:line_end]
        tampered_row = re.sub(r"\| V \(.*?\) \|$", "| P |", row)
        assert tampered_row != row
        tampered = text[:line_start] + tampered_row + text[line_end:]
        matrix = tmp_path / "matrix.md"
        matrix.write_text(tampered, encoding="utf-8")
        findings = check_matrix(matrix_path=matrix)
        assert any("re-check the class" in finding for finding in findings)
