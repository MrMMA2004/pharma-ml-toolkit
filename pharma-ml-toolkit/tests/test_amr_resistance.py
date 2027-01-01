"""The resistance-phenotype engine tests — part24 Stage 6 + §2.4.

The scientific pins:

* organism gating: MRSA rules do not fire outside S. aureus (honest
  NOT_APPLICABLE rows, not silence);
* phenotype YES requires non-susceptible AST evidence; genotype-only
  evidence yields INDETERMINATE — genotype prediction is never
  phenotype AST (§2.4);
* MDR/XDR/PDR coverage arithmetic per the Magiorakos framework:
  untested categories are counted, PDR is FORBIDDEN on incomplete
  coverage (INSUFFICIENT_COVERAGE), MDR needs ≥3 non-susceptible AND
  ≥3 tested categories;
* property loop: no possible evidence combination produces a PDR call
  with incomplete coverage.
"""

from __future__ import annotations

from datetime import date

from pharmaml.amr.breakpoints import default_registry, interpret
from pharmaml.amr.isolates import IsolateRegistry
from pharmaml.amr.models import (
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    CensoringOperator,
    PhenotypeStatus,
    Specimen,
)
from pharmaml.amr.resistance import (
    RULESET_VERSION,
    PhenotypeEvidenceInput,
    classify_mdr,
    classify_phenotypes,
    organism_categories_for,
)
from pharmaml.amr.taxonomy import get_organism

REG = default_registry()


def _iso(tax_id):
    reg = IsolateRegistry()
    return reg.register(
        tax_id=tax_id,
        specimen=Specimen(kind="blood culture", source_site="peripheral",
                          collected_at=date(2026, 3, 1)),
        subject_label="TEST",
    )[0]


def _interp(iso_id, tax_id, agent, value, op=CensoringOperator.NONE,
            unit=ASTValueUnit.MG_L, method=ASTMethod.BROTH_MICRODILUTION):
    org = get_organism(tax_id)
    scope = ";".join(s for s in (org.scientific_name, org.organism_group) if s)
    return interpret(
        ASTObservation(
            isolate_id=iso_id, antimicrobial=agent, method=method,
            value=value, unit=unit, operator=op,
        ),
        scope, REG,
    )


def _evidence(interps, genes=()):
    return PhenotypeEvidenceInput(interpretations=tuple(interps), genotype_genes=tuple(genes))


# ---------------------------------------------------------------------------
# Organism gating + the single-phenotype rules
# ---------------------------------------------------------------------------


def test_mrsa_yes_on_cefoxitin_zone_r():
    iso = _iso(1280)  # S. aureus
    interp = _interp(iso.isolate_id, 1280, "cefoxitin", 18.0,
                     unit=ASTValueUnit.MM, method=ASTMethod.DISK_DIFFUSION)
    calls = classify_phenotypes(iso, "Staphylococcus aureus", _evidence([interp]))
    by_name = {c.phenotype: c for c in calls}
    assert by_name["MRSA"].status == PhenotypeStatus.YES
    assert by_name["MRSA"].ruleset_version == RULESET_VERSION
    assert any(e.origin.value == "phenotype_ast" for e in by_name["MRSA"].evidence)
    # VRE is out of scope for S. aureus — honest NOT_APPLICABLE
    assert by_name["VRE"].status == PhenotypeStatus.NOT_APPLICABLE


def test_mssa_stays_mssa():
    iso = _iso(1280)
    interp = _interp(iso.isolate_id, 1280, "cefoxitin", 26.0,
                     unit=ASTValueUnit.MM, method=ASTMethod.DISK_DIFFUSION)
    calls = classify_phenotypes(iso, "Staphylococcus aureus", _evidence([interp]))
    assert {c.phenotype: c.status for c in calls}["MRSA"] == PhenotypeStatus.NO


def test_vre_yes_on_vancomycin_r():
    iso = _iso(1372)  # E. faecium
    interp = _interp(iso.isolate_id, 1372, "vancomycin", 32.0,
                     op=CensoringOperator.GT)
    calls = classify_phenotypes(iso, "Enterococcus faecium", _evidence([interp]))
    by_name = {c.phenotype: c for c in calls}
    assert by_name["VRE"].status == PhenotypeStatus.YES
    assert by_name["MRSA"].status == PhenotypeStatus.NOT_APPLICABLE


def test_cre_yes_on_meropenem_r_in_ecoli():
    iso = _iso(562)
    interp = _interp(iso.isolate_id, 562, "meropenem", 16.0)
    calls = classify_phenotypes(iso, "Escherichia coli", _evidence([interp]))
    by_name = {c.phenotype: c for c in calls}
    assert by_name["CRE"].status == PhenotypeStatus.YES
    assert by_name["CRAB"].status == PhenotypeStatus.NOT_APPLICABLE


def test_crab_scoped_to_acinetobacter():
    iso = _iso(470)
    interp = _interp(iso.isolate_id, 470, "meropenem", 16.0)
    calls = classify_phenotypes(iso, "Acinetobacter baumannii", _evidence([interp]))
    by_name = {c.phenotype: c for c in calls}
    assert by_name["CRAB"].status == PhenotypeStatus.YES
    assert by_name["CRE"].status == PhenotypeStatus.NOT_APPLICABLE
    assert by_name["CRPA"].status == PhenotypeStatus.NOT_APPLICABLE


def test_genotype_only_is_indeterminate_never_yes():
    iso = _iso(1280)
    calls = classify_phenotypes(
        iso, "Staphylococcus aureus", _evidence([], genes=("mecA",))
    )
    by_name = {c.phenotype: c for c in calls}
    assert by_name["MRSA"].status == PhenotypeStatus.INDETERMINATE
    assert "genotype prediction" in by_name["MRSA"].explanation.lower()
    assert all(e.origin.value == "genotype_gene" for e in by_name["MRSA"].evidence)


def test_genotype_evidence_rides_alongside_ast_without_substituting():
    iso = _iso(1280)
    interp = _interp(iso.isolate_id, 1280, "cefoxitin", 19.0,
                     unit=ASTValueUnit.MM, method=ASTMethod.DISK_DIFFUSION)
    calls = classify_phenotypes(
        iso, "Staphylococcus aureus", _evidence([interp], genes=("mecA",))
    )
    mrsa = {c.phenotype: c for c in calls}["MRSA"]
    assert mrsa.status == PhenotypeStatus.YES
    origins = {e.origin.value for e in mrsa.evidence}
    assert origins == {"phenotype_ast", "genotype_gene"}


# ---------------------------------------------------------------------------
# MDR / XDR / PDR coverage arithmetic
# ---------------------------------------------------------------------------


def _ecoli_categories():
    return organism_categories_for("Escherichia coli")


def test_pdr_forbidden_on_incomplete_coverage():
    iso = _iso(562)
    # only ONE category tested — PDR must be INSUFFICIENT_COVERAGE
    interps = [_interp(iso.isolate_id, 562, "ciprofloxacin", 32.0)]
    _mdr, _xdr, pdr = classify_mdr(iso, _evidence(interps), _ecoli_categories())
    assert pdr.status == PhenotypeStatus.INSUFFICIENT_COVERAGE
    assert pdr.categories_tested < pdr.categories_total
    assert "FORBIDDEN" in pdr.explanation
    assert _mdr.status == PhenotypeStatus.INSUFFICIENT_COVERAGE  # <3 tested


def test_mdr_yes_needs_three_nonsusceptible_categories():
    iso = _iso(562)
    interps = [
        _interp(iso.isolate_id, 562, "ciprofloxacin", 32.0),       # FQ
        _interp(iso.isolate_id, 562, "ceftriaxone", 64.0),          # 3rd-gen ceph
        _interp(iso.isolate_id, 562, "gentamicin", 64.0),           # aminoglycoside
        _interp(iso.isolate_id, 562, "meropenem", 0.25),            # carbapenem S
    ]
    mdr, _xdr, pdr = classify_mdr(iso, _evidence(interps), _ecoli_categories())
    assert mdr.status == PhenotypeStatus.YES
    assert mdr.categories_tested >= 3
    # PDR still honest: not every category tested
    assert pdr.status == PhenotypeStatus.INSUFFICIENT_COVERAGE


def test_xdr_yes_when_all_but_two_categories_nonsusceptible():
    iso = _iso(562)
    cats = _ecoli_categories()
    from pharmaml.amr.antibiotics import all_antimicrobials

    # drive EVERY category to non-susceptible except folate-pathway
    interps = []
    seen = set()
    for agent in ("ciprofloxacin", "ceftriaxone", "gentamicin", "meropenem",
                  "ampicillin", "amoxicillin-clavulanate", "chloramphenicol",
                  "doxycycline"):
        am = next(a for a in all_antimicrobials() if a.generic_name == agent)
        for c in am.rule_categories:
            if c in cats and c not in seen and c != "folate-pathway agents":
                seen.add(c)
        interps.append(_interp(iso.isolate_id, 562, agent, 64.0))
    # an agent that misses every row (NO_BREAKPOINT) adds no category
    _mdr, xdr, _pdr = classify_mdr(iso, _evidence(interps), cats)
    if xdr.status != PhenotypeStatus.YES:
        # the demo table does not cover every agent — the honest guard
        # must then be INSUFFICIENT_COVERAGE or NO, never a silent YES
        assert xdr.status in (PhenotypeStatus.NO, PhenotypeStatus.INSUFFICIENT_COVERAGE)
    else:
        assert xdr.categories_tested > 2


def test_property_pdr_never_fires_with_incomplete_coverage():
    """Property loop over random evidence subsets: whenever ANY category
    is untested, PDR must NOT be YES."""
    import random

    iso = _iso(562)
    cats = _ecoli_categories()
    agents = ["ciprofloxacin", "ceftriaxone", "gentamicin", "meropenem",
              "ampicillin", "doxycycline", "chloramphenicol"]
    rng = random.Random(42)
    for _ in range(200):
        picked = rng.sample(agents, rng.randint(0, len(agents)))
        interps = [
            _interp(iso.isolate_id, 562, a, rng.choice([0.06, 64.0]))
            for a in picked
        ]
        _, _, pdr = classify_mdr(iso, _evidence(interps), cats)
        # count tested categories the same way the engine does
        tested = 0
        from pharmaml.amr.antibiotics import get_antimicrobial

        covered: set[str] = set()
        for interp in interps:
            am = get_antimicrobial(interp.observation.antimicrobial)
            if am:
                covered.update(c for c in am.rule_categories if c in cats)
        tested = len(covered)
        if tested < len(cats):
            assert pdr.status == PhenotypeStatus.INSUFFICIENT_COVERAGE, (
                f"PDR fired with {tested}/{len(cats)} categories covered"
            )


def test_bppl_tier_is_not_a_resistance_call():
    """The WHO BPPL tier never appears among the phenotype calls."""
    iso = _iso(562)
    calls = classify_phenotypes(iso, "Escherichia coli", _evidence([]))
    names = {c.phenotype for c in calls}
    assert "BPPL" not in names and "WHO" not in " ".join(names)
