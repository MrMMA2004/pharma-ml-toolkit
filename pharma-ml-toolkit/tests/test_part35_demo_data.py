"""Part 35 Phase 2 — demo-data catalog honesty and workspace coverage."""

from __future__ import annotations

from pharmaml.api.routes import samples as samples_module


def _entry(sample_id: str) -> dict:
    for entry in samples_module._CATALOG:
        if entry["id"] == sample_id:
            return entry
    raise AssertionError(f"catalog lost sample {sample_id!r}")


def _synthetic_ids() -> list[str]:
    return [
        "qsar-classification",
        "qsar-regression",
        "qsar-multiclass",
        "walkthrough-classification",
        "walkthrough-multiclass",
        "walkthrough-compounds",
        "cellline-expression",
        "cellline-screen",
        "pk-profile",
    ]


def test_synthetic_tabular_samples_disclose_synthetic_origin() -> None:
    missing = []
    for sample_id in _synthetic_ids():
        entry = _entry(sample_id)
        text = f"{entry['description']} {entry['scientific_context']}".lower()
        if "synthetic" not in text:
            missing.append(sample_id)
    assert missing == [], (
        f"these synthetic samples do not disclose synthetic origin: {missing}"
    )


def test_amr_catalog_description_matches_the_shipped_cohort() -> None:
    entry = _entry("amr-demo-cohort")
    description = entry["description"]
    assert "8 isolates" in description
    assert "16" in description
    assert "8 isolates x 8 antimicrobials" not in description


def test_visualization_workflow_lists_tabular_and_series_demo_data() -> None:
    offered = {
        entry["id"]
        for entry in samples_module._CATALOG
        if entry["kind"] in {"tabular", "series"}
        and "visualization" in entry["workflows"]
    }
    for sample_id in (
        "qsar-classification",
        "cellline-screen",
        "descriptor-library",
        "pk-profile",
    ):
        assert sample_id in offered, (
            f"{sample_id} is not offered in the Visualization demo picker"
        )


def test_screening_library_description_discloses_planted_invalid_rows() -> None:
    entry = _entry("screening-library")
    text = f"{entry['description']} {entry['scientific_context']}".lower()
    assert "planted" in text or "invalid" in text
