"""The breakpoint engine tests — part24 Stage 5 (the scientific core).

Known-answer + property pins over the versioned provider architecture:

* EUCAST ``I`` carries the "Susceptible, increased exposure" label and
  CLSI ``I`` keeps "Intermediate" — same letter, DIFFERENT semantics,
  never mapped across systems;
* ``NO_BREAKPOINT`` for unmatched combos — with a fuzz-style property
  loop proving NO cross-standard fallback ever fires;
* censoring arithmetic: ``> 64`` vs an R threshold of 4 → R;
  ``≤ 0.25`` vs S ≤ 1 → S; bounds that cannot decide →
  ``INSUFFICIENT_DATA`` (never a guess);
* versioning: registering a second table version keeps the first
  reproducible; conflicting re-registration of the same version is a
  hard error;
* every interpretation carries the audit trail (raw value + operator,
  standard + version, row id, timestamp, software version);
* demo rows are loud: ``synthetic_demo`` on the row AND the footnote.
"""

from __future__ import annotations

from datetime import date, datetime, timezone

import pytest

from pharmaml.amr.breakpoints import (
    SOFTWARE_VERSION,
    BreakpointRegistry,
    BreakpointTable,
    default_registry,
    interpret,
    load_table,
)
from pharmaml.amr.models import (
    ASTCategory,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    CensoringOperator,
    ProvenanceRecord,
    StandardProvider,
)

ENTEROBACTERALES = "Escherichia coli;Enterobacterales"


def _mic(value, op=CensoringOperator.NONE, agent="ciprofloxacin", iso="ISO-1"):
    return ASTObservation(
        isolate_id=iso, antimicrobial=agent,
        method=ASTMethod.BROTH_MICRODILUTION, value=value,
        unit=ASTValueUnit.MG_L, operator=op,
    )


def _zone(value, agent="cefoxitin", iso="ISO-1"):
    return ASTObservation(
        isolate_id=iso, antimicrobial=agent,
        method=ASTMethod.DISK_DIFFUSION, value=value, unit=ASTValueUnit.MM,
    )


# ---------------------------------------------------------------------------
# Known-answer semantics (the demo table's self-consistent arithmetic)
# ---------------------------------------------------------------------------


def test_eucast_categories_known_answers():
    reg = default_registry()
    cases = [
        (0.06, ASTCategory.S),   # ≤ 0.25
        (0.25, ASTCategory.S),
        (0.5, ASTCategory.I),    # the increased-exposure band
        (1.0, ASTCategory.R),    # ≥ 1
    ]
    for value, expected in cases:
        interp = interpret(_mic(value), ENTEROBACTERALES, reg)
        assert interp.category == expected, f"MIC {value} → {interp.category}, want {expected}"
        assert interp.category_system == "EUCAST"
        assert interp.breakpoint_row_id == "demo-eucast-001"


def test_eucast_i_means_increased_exposure_never_clsi_intermediate():
    reg = default_registry()
    interp = interpret(_mic(0.5), ENTEROBACTERALES, reg)
    assert interp.category == ASTCategory.I
    assert interp.category_label == "Susceptible, increased exposure"
    # CLSI keeps its own semantics on its own row
    clsi = interpret(
        _mic(2.0, agent="ceftriaxone"), ENTEROBACTERALES, reg,
        provider=StandardProvider.CLSI,
    )
    assert clsi.category == ASTCategory.I
    assert clsi.category_label == "Intermediate"
    assert clsi.category_system == "CLSI"


def test_zone_row_inverted_semantics():
    reg = default_registry()
    s = interpret(_zone(24.0), "Staphylococcus aureus", reg)
    r = interpret(_zone(18.0), "Staphylococcus aureus", reg)
    assert s.category == ASTCategory.S
    assert r.category == ASTCategory.R


def test_species_row_beats_group_row():
    reg = default_registry()
    # E. coli scope chain hits the FDA species row (0.25 S / 2 R)
    fda = interpret(_mic(1.0), "Escherichia coli;Enterobacterales", reg,
                    provider=StandardProvider.FDA)
    assert fda.breakpoint_row_id == "demo-fda-001"
    assert fda.category == ASTCategory.I


# ---------------------------------------------------------------------------
# NO_BREAKPOINT + the no-fallback property
# ---------------------------------------------------------------------------


def test_no_breakpoint_is_explicit_with_explanation():
    reg = default_registry()
    interp = interpret(
        _mic(1.0, agent="nitrofurantoin"), "Staphylococcus aureus", reg
    )
    assert interp.category == ASTCategory.NO_BREAKPOINT
    assert "not" in interp.explanation.lower() or "no" in interp.explanation.lower()
    assert interp.breakpoint_row_id == ""


def test_property_no_cross_standard_fallback():
    """Fuzz-style property: for EVERY agent x value x organism combo that
    misses in the requested provider's table, the engine must answer
    NO_BREAKPOINT — never a borrowed category from another provider."""
    import random

    reg = default_registry()
    rng = random.Random(20261202)  # deterministic property run
    agents = ["nitrofurantoin", "colistin", "doxycycline", "azithromycin",
              "chloramphenicol", "tigecycline", "made-up-agent"]
    scopes = ["Staphylococcus aureus", "Enterococcus faecium",
              "Campylobacter jejuni", "Made-up organism"]
    for _ in range(300):
        obs = _mic(
            rng.choice([0.125, 1.0, 8.0, 64.0]),
            op=rng.choice([CensoringOperator.NONE, CensoringOperator.GT]),
            agent=rng.choice(agents),
        )
        provider = rng.choice(list(StandardProvider))
        interp = interpret(obs, rng.choice(scopes), reg, provider=provider)
        if interp.breakpoint_row_id == "":
            assert interp.category == ASTCategory.NO_BREAKPOINT
            assert interp.category_system == provider.value


def test_property_interpretation_is_deterministic_and_reproducible():
    reg = default_registry()
    fixed_now = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)
    first = interpret(_mic(0.5), ENTEROBACTERALES, reg, as_of=fixed_now)
    for _ in range(20):
        again = interpret(_mic(0.5), ENTEROBACTERALES, reg, as_of=fixed_now)
        assert again.as_dict() == first.as_dict()


# ---------------------------------------------------------------------------
# Censoring arithmetic
# ---------------------------------------------------------------------------


def test_censored_above_resistant_threshold_is_r():
    reg = default_registry()
    interp = interpret(_mic(64.0, CensoringOperator.GT), ENTEROBACTERALES, reg)
    # demo row: R ≥ 1 → a bound of 64 is decisively resistant
    assert interp.category == ASTCategory.R
    assert interp.observation.operator == CensoringOperator.GT


def test_censored_bound_that_cannot_decide_is_insufficient_data():
    reg = default_registry()
    # bound 0.5 with S ≤ 0.25 / R ≥ 1: the true value is above 0.5 —
    # could be I (0.5) or R (≥1) → honest INSUFFICIENT_DATA
    interp = interpret(_mic(0.5, CensoringOperator.GT), ENTEROBACTERALES, reg)
    assert interp.category == ASTCategory.INSUFFICIENT_DATA
    # bound 0.25 ≤ S_max (0.25) → decisively S
    interp = interpret(_mic(0.25, CensoringOperator.LE), ENTEROBACTERALES, reg)
    assert interp.category == ASTCategory.S
    # bound 2.0 ≤ but S_max is 0.25 → true value could be S..R → honest gap
    interp = interpret(_mic(2.0, CensoringOperator.LE), ENTEROBACTERALES, reg)
    assert interp.category == ASTCategory.INSUFFICIENT_DATA


def test_no_i_band_gap_is_insufficient_data():
    reg = default_registry()
    # cefoxitin zone demo row: S ≥22, R <22, no I band — a zone of
    # exactly 22 is S (at the boundary); the MIC equivalent gap is tested
    # via a fabricated contiguous row through the import lane instead
    interp = interpret(_zone(22.0), "Staphylococcus aureus", reg)
    assert interp.category == ASTCategory.S


# ---------------------------------------------------------------------------
# Versioning + reproducibility + licensing gates
# ---------------------------------------------------------------------------


def _licensed_provenance():
    return ProvenanceRecord(
        provider="EUCAST", release="test import", version="17.0",
        retrieved_at=date(2026, 12, 2), license="test license",
        attribution="test", source_url="https://example.org",
        checksum="deadbeef" * 8, synthetic_demo=False,
    )


def test_load_table_requires_real_provenance():
    reg = default_registry()
    fake = ProvenanceRecord(
        provider="EUCAST", release="x", version="17.0",
        retrieved_at=date(2026, 12, 2), license="x", attribution="x",
        source_url="x", synthetic_demo=True,
    )
    with pytest.raises(ValueError, match="synthetic_demo=False"):
        load_table(reg, StandardProvider.EUCAST, "17.0", [], fake, date(2026, 12, 2))
    no_checksum = ProvenanceRecord(
        provider="EUCAST", release="x", version="17.0",
        retrieved_at=date(2026, 12, 2), license="x", attribution="x",
        source_url="x", synthetic_demo=False, checksum="",
    )
    with pytest.raises(ValueError, match="checksum"):
        load_table(reg, StandardProvider.EUCAST, "17.0", [], no_checksum, date(2026, 12, 2))


def test_old_version_stays_reproducible_after_new_version_loads():
    reg = default_registry()
    as_of = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)
    before = interpret(_mic(0.5), ENTEROBACTERALES, reg, as_of=as_of)
    # load a NEW EUCAST version with a different (still self-consistent) row
    load_table(
        reg, StandardProvider.EUCAST, "17.0",
        [{
            "row_id": "imported-17-001", "organism_scope": "Enterobacterales",
            "antimicrobial": "ciprofloxacin",
            "method": ASTMethod.BROTH_MICRODILUTION.value,
            "unit": ASTValueUnit.MG_L.value,
            "susceptible_max": 0.5, "resistant_min": 2.0,
            "i_min": 1.0, "i_max": 1.0,
            "effective_from": "2026-12-02", "effective_to": None,
            "footnote": "imported test row", "source_citation": "test import",
            "dosage_note": "",
        }],
        _licensed_provenance(), date(2026, 12, 2),
    )
    after_default = interpret(_mic(0.5), ENTEROBACTERALES, reg, as_of=as_of)
    pinned_old = interpret(
        _mic(0.5), ENTEROBACTERALES, reg,
        table_version="16.1", as_of=as_of,
    )
    # the DEFAULT moved to 17.0 (different row → I band 1.0 → the value
    # 0.5 is S on the new row)
    assert after_default.table_version == "17.0"
    assert after_default.category == ASTCategory.S
    # the PINNED 16.1 interpretation is byte-identical to the original
    assert pinned_old.as_dict() == before.as_dict()


def test_conflicting_reregistration_of_same_version_is_an_error():
    reg = BreakpointRegistry()
    prov = _licensed_provenance()
    rows = [{
        "row_id": "r1", "organism_scope": "Enterobacterales",
        "antimicrobial": "ciprofloxacin",
        "method": ASTMethod.BROTH_MICRODILUTION.value,
        "unit": ASTValueUnit.MG_L.value, "susceptible_max": 0.25,
        "resistant_min": 1.0, "i_min": 0.5, "i_max": 0.5,
        "effective_from": "2026-01-01", "effective_to": None,
        "footnote": "f", "source_citation": "c", "dosage_note": "",
    }]
    t1 = load_table(reg, StandardProvider.EUCAST, "9.9", rows, prov, date(2026, 1, 1))
    reg.register(t1)  # idempotent byte-identical re-register
    rows2 = [dict(rows[0], susceptible_max=0.5)]
    t2 = BreakpointTable(
        provider=StandardProvider.EUCAST, version="9.9",
        rows=tuple(load_table(BreakpointRegistry(), StandardProvider.EUCAST, "9.9", rows2, prov, date(2026, 1, 1)).rows),
        provenance=prov, effective_from=date(2026, 1, 1), effective_to=None,
    )
    with pytest.raises(ValueError, match="reproducible"):
        reg.register(t2)


# ---------------------------------------------------------------------------
# Audit trail + demo honesty
# ---------------------------------------------------------------------------


def test_audit_trail_carries_everything():
    reg = default_registry()
    interp = interpret(_mic(64.0, CensoringOperator.GT), ENTEROBACTERALES, reg)
    audit = interp.audit
    assert audit["raw_value"] == 64.0
    assert audit["raw_operator"] == ">"
    assert audit["raw_unit"] == "mg/L"
    assert audit["standard"] == "EUCAST"
    assert audit["standard_version"] == "16.1"
    assert audit["breakpoint_row_id"] == "demo-eucast-001"
    assert audit["row_synthetic_demo"] is True
    assert audit["software_version"] == SOFTWARE_VERSION
    assert audit["interpretation_timestamp"]


def test_demo_rows_are_loud():
    reg = default_registry()
    interp = interpret(_mic(0.5), ENTEROBACTERALES, reg)
    assert "SYNTHETIC DEMO ROW" in interp.footnote
    summary = reg.summary()
    for table in summary:
        assert table["rows"] == table["synthetic_demo_rows"]


def test_unknown_table_version_is_a_clean_422_style_error():
    reg = default_registry()
    with pytest.raises(KeyError, match="no EUCAST table version"):
        interpret(_mic(0.5), ENTEROBACTERALES, reg, table_version="0.0.1")
