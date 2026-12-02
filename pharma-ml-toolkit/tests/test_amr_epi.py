"""The epidemiology/antibiogram tests — part24 Stage 8.

Pins:

* the Wilson-score CI against an independently computed known answer;
* the first-isolate policy: later isolates per subject x organism are
  excluded and the exclusion count is STATED;
* small-cell suppression: cells below the minimum denominator are
  suppressed (proportion withheld) with the policy printed;
* the surveillance CSV adapter: the documented column contract, honest
  errors on bad rows, the aggregation level preserved and NO incidence
  derivation anywhere.
"""

from __future__ import annotations

from datetime import date

import pytest

from pharmaml.amr.epidemiology import (
    AntibiogramPolicy,
    EpidemiologyError,
    build_antibiogram,
    parse_surveillance_csv,
    surveillance_summary,
)
from pharmaml.amr.isolates import IsolateRegistry
from pharmaml.amr.models import (
    ASTCategory,
    ASTInterpretation,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    Specimen,
)

# ---------------------------------------------------------------------------
# Helpers: a small deterministic cohort
# ---------------------------------------------------------------------------


def _make_cohort():
    reg = IsolateRegistry()
    # 3 subjects x E. coli, each with an early and a LATER isolate
    # (the later ones must be excluded by the first-isolate policy)
    early = date(2026, 1, 10)
    later = date(2026, 2, 10)
    ids = []
    for subj in ("S1", "S2", "S3"):
        iso_first, _ = reg.register(
            tax_id=562,
            specimen=Specimen(kind="urine", source_site="catheter",
                              collected_at=early),
            subject_label=subj,
        )
        iso_later, _ = reg.register(
            tax_id=562,
            specimen=Specimen(kind="urine", source_site="catheter",
                              collected_at=later),
            subject_label=subj,
        )
        ids.extend([(iso_first.isolate_id, True), (iso_later.isolate_id, False)])
    return reg, ids


def _interp(iso_id, agent, category, value=1.0):
    obs = ASTObservation(
        isolate_id=iso_id, antimicrobial=agent,
        method=ASTMethod.BROTH_MICRODILUTION, value=value,
        unit=ASTValueUnit.MG_L,
    )
    return ASTInterpretation(
        observation=obs, category=category,
        category_system="EUCAST", category_label=category.value,
        table_version="16.1-demo",
    )


# ---------------------------------------------------------------------------
# The Wilson CI known answer
# ---------------------------------------------------------------------------


def test_wilson_ci_known_answer():
    from pharmaml.amr.epidemiology import _wilson_ci

    # 8 successes of 10: Wilson 95% = (0.4902, 0.9433) — computed
    # independently of the engine (the classic worked example)
    lo, hi = _wilson_ci(8, 10)
    assert abs(lo - 0.4902) < 0.001
    assert abs(hi - 0.9433) < 0.001
    # 0/0 is total: the empty interval
    assert _wilson_ci(0, 0) == (0.0, 1.0)
    # 30/30: upper bound pinned at 1
    lo, hi = _wilson_ci(30, 30)
    assert lo > 0.88 and hi == 1.0


# ---------------------------------------------------------------------------
# The antibiogram builder
# ---------------------------------------------------------------------------


def test_first_isolate_policy_excludes_and_states():
    reg, ids = _make_cohort()
    isolates = reg.list()
    interpretations = []
    for iso_id, _is_first in ids:
        interpretations.append(_interp(iso_id, "ciprofloxacin", ASTCategory.S))
    result = build_antibiogram(
        tuple(isolates), tuple(interpretations), {562: "Escherichia coli"},
    )
    assert result["n_isolates_total"] == 6
    assert result["n_isolates_first_policy"] == 3
    assert "3 later/duplicate" in result["methodology"]["first_isolate_policy"]
    row = next(r for r in result["rows"] if r["antimicrobial"] == "ciprofloxacin")
    assert row["n_tested"] == 3
    assert row["n_susceptible"] == 3
    assert row["proportion_susceptible"] == 1.0


def test_small_cell_suppression_withholds_proportion():
    reg, ids = _make_cohort()
    isolates = reg.list()
    interpretations = [
        _interp(iso_id, "ciprofloxacin", ASTCategory.S)
        for iso_id, _ in ids
    ]
    result = build_antibiogram(
        tuple(isolates), tuple(interpretations), {562: "Escherichia coli"},
        AntibiogramPolicy(min_denominator=30, suppress_small_cells=True),
    )
    row = next(r for r in result["rows"] if r["antimicrobial"] == "ciprofloxacin")
    assert row["n_tested"] == 3  # the denominator is still shown
    assert row["suppressed"] is True
    # flag-only mode keeps the proportion but marks the caveat
    result2 = build_antibiogram(
        tuple(isolates), tuple(interpretations), {562: "Escherichia coli"},
        AntibiogramPolicy(min_denominator=30, suppress_small_cells=False),
    )
    row2 = next(r for r in result2["rows"] if r["antimicrobial"] == "ciprofloxacin")
    assert row2["suppressed"] is False
    assert row2["proportion_susceptible"] == 1.0
    assert "flagged" in result2["methodology"]["small_cell_rule"]


def test_window_filters_by_collection_date():
    reg, ids = _make_cohort()
    isolates = reg.list()
    interpretations = [
        _interp(iso_id, "ciprofloxacin", ASTCategory.S) for iso_id, _ in ids
    ]
    result = build_antibiogram(
        tuple(isolates), tuple(interpretations), {562: "Escherichia coli"},
        AntibiogramPolicy(window_start=date(2026, 2, 1), window_end=date(2026, 2, 28)),
    )
    # only the February (later) isolates are in-window
    assert result["n_isolates_total"] == 6
    assert result["n_isolates_first_policy"] == 3
    assert result["methodology"]["first_isolate_policy"].startswith(
        "first isolate per subject x organism within the window 2026-02-01..2026-02-28"
    )


def test_bad_policy_is_rejected():
    with pytest.raises(EpidemiologyError):
        build_antibiogram((), (), {}, AntibiogramPolicy(min_denominator=0))


def test_metrics_note_denies_prevalence_and_incidence():
    reg, ids = _make_cohort()
    result = build_antibiogram(
        tuple(reg.list()),
        tuple(_interp(iso_id, "ciprofloxacin", ASTCategory.S) for iso_id, _ in ids),
        {562: "Escherichia coli"},
    )
    note = result["methodology"]["metrics_note"]
    assert "not prevalence" in note.lower()
    assert "incidence" in note.lower()


# ---------------------------------------------------------------------------
# The surveillance CSV adapter
# ---------------------------------------------------------------------------


SURVEILLANCE_SAMPLE = """source,region,period,organism,antimicrobial,n_isolates_tested,n_nonsusceptible,proportion_nonsusceptible,denominator_note,aggregation_level
GLASS,CountryA,2024,Escherichia coli,ciprofloxacin,1200,540,0.45,reported by national reference laboratory,country-year
EARS-Net,CountryB,2024,Klebsiella pneumoniae,meropenem,800,120,,carbapenem R via EARS-Net case definition,country-year
"""


def test_surveillance_csv_parses_and_preserves_aggregation():
    records = parse_surveillance_csv(SURVEILLANCE_SAMPLE)
    assert len(records) == 2
    assert records[0].source == "GLASS"
    assert records[0].n_nonsusceptible == 540
    assert records[1].n_nonsusceptible == 120
    assert records[1].proportion_nonsusceptible is None
    assert records[1].denominator_note.startswith("carbapenem R")
    summary = surveillance_summary(records)
    assert summary["records"] == 2
    assert set(summary["sources"]) == {"GLASS", "EARS-Net"}
    assert any("incidence" in n for n in summary["notes"])
    assert any("harmonization" in n for n in summary["notes"])


def test_surveillance_csv_rejects_bad_rows():
    bad = SURVEILLANCE_SAMPLE.replace("1200,540", "1200,lots")
    with pytest.raises(EpidemiologyError, match="numeric"):
        parse_surveillance_csv(bad)
    inconsistent = SURVEILLANCE_SAMPLE.replace("540", "9999")
    with pytest.raises(EpidemiologyError, match="exceeds"):
        parse_surveillance_csv(inconsistent)
    missing_cols = "region,period,organism\nX,2024,E. coli\n"
    with pytest.raises(EpidemiologyError, match="missing required"):
        parse_surveillance_csv(missing_cols)


def test_missing_denominator_note_gets_the_honest_default():
    no_note = "source,region,period,organism,antimicrobial,n_isolates_tested\nX,Y,2024,E. coli,cip,10\n"
    records = parse_surveillance_csv(no_note)
    assert "not documented" in records[0].denominator_note
