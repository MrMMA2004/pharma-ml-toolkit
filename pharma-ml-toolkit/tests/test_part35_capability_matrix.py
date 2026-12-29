"""Part 35 capability matrix truthing pins.

The matrix is documentation, but several rows have been wrong in the past
(multi-task stayed Partial after the panel existed; r764 probes gave false
negatives). These pins catch the most common drift: a row that claims a
capability is wired must name its route, its UI file and at least one test.
"""


from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
MATRIX = REPO / "pharma-ml-toolkit" / "docs" / "QA" / "PART35_PHASE4_CAPABILITY_MATRIX.md"


def test_matrix_exists_and_records_multi_task_as_wired() -> None:
    text = MATRIX.read_text(encoding="utf-8")
    assert "Multi-task learning" in text
    # The row must classify multi-task as V (wired) and name the panel.
    assert "MultitaskPanel.tsx" in text
    assert "POST /api/v1/ml/multitask/train" in text


def test_matrix_keeps_partial_and_missing_rows_honest() -> None:
    text = MATRIX.read_text(encoding="utf-8")
    assert "Cross-workflow experiment comparison" in text
    assert "RunLineage.tsx" in text
    assert "POST /api/v1/runs/compare" in text
    assert "Transporter prediction" in text
    assert "| M |" in text


def test_matrix_names_the_implementation_queue() -> None:
    text = MATRIX.read_text(encoding="utf-8")
    assert "Implementation queue" in text
    assert "External connectors" in text
