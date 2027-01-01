"""The Bacteriology & AMR domain tests — part24 Stage 13 (unit layer).

Taxonomy/antibiotic catalogs, isolate registry, raw AST validation.
The scientific pins these tests enforce:

* catalog integrity: unique TaxIDs, provenance on EVERY row, the seed
  honesty flags (nothing ships as licensed data);
* the WHO BPPL tier is a separate public-health field, never an AST
  label (§2.3);
* duplicate isolates are FLAGGED, never merged (Stage 4);
* the raw-observation validator is total and honest: method⇔unit
  consistency, censoring operators are MIC-only, zone bounds, junk
  values rejected with reasons (Stage 5 pre-interpretation).
"""

from __future__ import annotations

from datetime import date

import pytest

from pharmaml.amr.antibiotics import (
    all_antimicrobials,
    get_antimicrobial,
    search_antimicrobials,
)
from pharmaml.amr.ast import (
    ASTValidationError,
    parse_operator,
    parse_reported_value,
    validate_observation,
)
from pharmaml.amr.isolates import IsolateRegistry, IsolateRegistryError
from pharmaml.amr.models import (
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    BPPLTier,
    CensoringOperator,
    Specimen,
)
from pharmaml.amr.taxonomy import (
    all_organisms,
    get_organism,
    search_organisms,
)

# ---------------------------------------------------------------------------
# Taxonomy catalog
# ---------------------------------------------------------------------------


def test_taxonomy_unique_tax_ids_and_provenance_everywhere():
    organisms = all_organisms()
    assert len(organisms) >= 20
    tax_ids = [o.tax_id for o in organisms]
    assert len(tax_ids) == len(set(tax_ids)), "duplicate TaxID in the catalog"
    for org in organisms:
        prov = org.provenance
        assert prov.provider and prov.source_url and prov.license
        assert prov.synthetic_demo is True, (
            f"{org.scientific_name} must ship flagged as seed data"
        )


def test_taxonomy_search_matches_synonyms_and_groups():
    hits = search_organisms(query="GAS")
    assert any(o.scientific_name == "Streptococcus pyogenes" for o in hits)
    hits = search_organisms(query="Enterobacterales", group="Enterobacterales")
    assert len(hits) >= 4
    hits = search_organisms(gram="positive")
    assert all(o.gram_stain.value == "positive" for o in hits)
    assert all(o.gram_stain.value != "negative" for o in hits)


def test_bppl_tier_is_separate_public_health_field():
    ecoli = get_organism(562)
    assert ecoli is not None
    assert ecoli.bppl_tier == BPPLTier.CRITICAL
    assert "carbapenem" in ecoli.bppl_context
    # the tier rides the ORGANISM — no AST anywhere in the catalog rows
    assert not hasattr(ecoli, "ast") and "ast" not in ecoli.as_dict()


def test_mycobacteria_are_not_gram_classified():
    mtb = get_organism(1773)
    assert mtb is not None
    assert mtb.gram_stain.value == "not_applicable"
    assert "acid-fast" in mtb.morphology


# ---------------------------------------------------------------------------
# Antibiotic catalog
# ---------------------------------------------------------------------------


def test_antibiotics_catalog_integrity_and_aware():
    drugs = all_antimicrobials()
    assert len(drugs) >= 25
    names = [d.generic_name for d in drugs]
    assert len(names) == len(set(names))
    for d in drugs:
        assert d.drug_class and d.mechanism
        assert d.aware_provenance, "AWaRe values carry their verification note"
    groups = {d.aware_group.value for d in drugs}
    assert {"Access", "Watch", "Reserve"} <= groups


def test_antibiotics_search_and_alias_resolution():
    assert get_antimicrobial("TMP-SMX") is not None
    assert get_antimicrobial("co-trimoxazole").generic_name == "trimethoprim-sulfamethoxazole"
    hits = search_antimicrobials(query="carbapenem")
    assert {h.generic_name for h in hits} >= {"meropenem", "imipenem", "ertapenem"}
    reserve = search_antimicrobials(aware="Reserve")
    assert all(d.aware_group.value == "Reserve" for d in reserve)
    assert len(reserve) >= 2


# ---------------------------------------------------------------------------
# Isolate registry
# ---------------------------------------------------------------------------


def test_isolate_registry_duplicate_flagging_never_merges():
    reg = IsolateRegistry()
    spec = Specimen(kind="urine", source_site="catheter",
                    collected_at=date(2026, 3, 2), geography="X")
    iso1, dup1 = reg.register(tax_id=562, specimen=spec, subject_label="S1")
    iso2, dup2 = reg.register(tax_id=562, specimen=spec, subject_label="S1")
    assert dup1 is False
    assert dup2 is True, "the natural-key duplicate must be flagged"
    assert iso1.isolate_id != iso2.isolate_id
    assert len(reg) == 2, "duplicates stay as separate records — no merge"
    # a different subject on the same specimen is NOT a duplicate
    _, dup3 = reg.register(tax_id=562, specimen=spec, subject_label="S2")
    assert dup3 is False


def test_isolate_registry_rejects_unknown_organism():
    reg = IsolateRegistry()
    with pytest.raises(IsolateRegistryError):
        reg.register(tax_id=999999999, specimen=Specimen(kind="urine"))


def test_demo_cohort_is_deterministic_and_labelled():
    reg1, reg2 = IsolateRegistry(), IsolateRegistry()
    s1 = reg1.load_demo_cohort()
    s2 = reg2.load_demo_cohort()
    assert s1["loaded"] == s2["loaded"] == 12
    assert s1["synthetic"] is True
    assert "SYNTHETIC" in s1["note"]
    assert [i.isolate_id for i in reg1.list()] == [i.isolate_id for i in reg2.list()]


# ---------------------------------------------------------------------------
# Raw AST validation
# ---------------------------------------------------------------------------


def _mic(value, op=CensoringOperator.NONE, agent="ciprofloxacin"):
    return ASTObservation(
        isolate_id="ISO-1", antimicrobial=agent,
        method=ASTMethod.BROTH_MICRODILUTION, value=value,
        unit=ASTValueUnit.MG_L, operator=op,
    )


def _zone(value, agent="cefoxitin"):
    return ASTObservation(
        isolate_id="ISO-1", antimicrobial=agent,
        method=ASTMethod.DISK_DIFFUSION, value=value, unit=ASTValueUnit.MM,
    )


def test_validation_accepts_valid_mic_and_zone():
    assert validate_observation(_mic(0.5)).ok
    assert validate_observation(_mic(64, CensoringOperator.GT)).ok
    assert validate_observation(_zone(21.0)).ok


def test_validation_rejects_method_unit_mismatch():
    res = validate_observation(ASTObservation(
        isolate_id="ISO-1", antimicrobial="ciprofloxacin",
        method=ASTMethod.BROTH_MICRODILUTION, value=1.0, unit=ASTValueUnit.MM,
    ))
    assert not res.ok and "mg/L" in res.reason
    res = validate_observation(ASTObservation(
        isolate_id="ISO-1", antimicrobial="cefoxitin",
        method=ASTMethod.DISK_DIFFUSION, value=20.0, unit=ASTValueUnit.MG_L,
    ))
    assert not res.ok and "mm" in res.reason


def test_validation_rejects_censored_zone_and_bad_bounds():
    res = validate_observation(ASTObservation(
        isolate_id="ISO-1", antimicrobial="cefoxitin",
        method=ASTMethod.DISK_DIFFUSION, value=20.0, unit=ASTValueUnit.MM,
        operator=CensoringOperator.GT,
    ))
    assert not res.ok and "MIC-only" in res.reason
    assert not validate_observation(_zone(100.0)).ok
    assert not validate_observation(_zone(2.0)).ok
    assert not validate_observation(_mic(100000.0)).ok
    assert not validate_observation(_mic(-1.0)).ok
    assert not validate_observation(_mic(float("nan"))).ok


def test_parse_reported_value_operators():
    assert parse_reported_value("0.5") == (0.5, CensoringOperator.NONE)
    assert parse_reported_value("> 64") == (64.0, CensoringOperator.GT)
    assert parse_reported_value("≥4") == (4.0, CensoringOperator.GE)
    assert parse_reported_value("≤0.25") == (0.25, CensoringOperator.LE)
    assert parse_reported_value("<0.03") == (0.03, CensoringOperator.LT)
    assert parse_operator(">=") == CensoringOperator.GE
    with pytest.raises(ASTValidationError):
        parse_reported_value("junk")


def test_no_zone_to_mic_inference_exists():
    """part24 Stage 5: never infer MIC from zones — the module must not
    even expose such a conversion (the API surface pins this by name)."""
    import pharmaml.amr.ast as ast_module

    public = [n for n in dir(ast_module) if "convert" in n.lower() or "infer" in n.lower()]
    assert public == [], f"no conversion/inference helpers may exist: {public}"
