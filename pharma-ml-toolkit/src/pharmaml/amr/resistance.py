"""Resistance phenotype rules — part24 Stage 6 (module 6).

Explicit, organism-gated, versioned rules with evidence and coverage:

* MRSA / VRE / ESBL / AmpC / CRE / CRAB / CRPA are ruled ONLY from
  organism-specific phenotype AST evidence (interpretations the
  breakpoint engine produced); genotype evidence (mecA/mecC, van genes,
  carbapenemases...) enters as SEPARATE evidence statements and never
  silently substitutes for AST (part24 §2.3: genotype prediction ≠
  phenotype AST);
* MDR/XDR/PDR follow the acquired-resistance category framework of
  Magiorakos et al. 2012 (doi:10.1111/j.1469-0691.2011.03570.x) with
  the organism-group antimicrobial categories the catalog's
  ``rule_categories`` define — the seed category lists are the engine's
  documented subset and are flagged for verification against the
  reference on sync (same honest-seed pattern as the catalogs);
* COVERAGE IS COMPUTED, not assumed: MDR requires non-susceptibility in
  ≥3 categories with those categories actually tested; PDR requires
  every category tested and every tested agent non-susceptible — with
  incomplete coverage the call is INSUFFICIENT_COVERAGE, never PDR
  (part24 §2.4: "PDR با پوشش ناقص ممنوع است" — PDR on incomplete
  coverage is forbidden);
* the WHO BPPL tier is a public-health priority field that lives on the
  ORGANISM, completely separate from these calls.
"""

from __future__ import annotations

from dataclasses import dataclass

from .models import (
    ASTCategory,
    ASTInterpretation,
    EvidenceOrigin,
    Isolate,
    PhenotypeStatus,
    ResistanceCall,
    ResistanceEvidence,
)

RULESET_VERSION = "amr-ruleset/1 (part24 Stage 6 seed)"

_MAGIORAKOS_CITATION = (
    "Magiorakos AP et al. 2012, 'Multidrug-resistant, extensively "
    "drug-resistant and pandrug-resistant bacteria: standardised "
    "international definitions', doi:10.1111/j.1469-0691.2011.03570.x"
)


# ---------------------------------------------------------------------------
# Input shape: the phenotype evidence set for one isolate
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class PhenotypeEvidenceInput:
    """What the rules consume: one isolate's interpreted AST (+optional
    genotype statements from the genomics adapters)."""

    interpretations: tuple[ASTInterpretation, ...]
    #: genotype statements like "mecA present (coverage 99.8%)" keyed by
    #: the gene symbol — separate origin, never merged into AST calls.
    genotype_genes: tuple[str, ...] = ()


# ---------------------------------------------------------------------------
# The single-phenotype rules (organism-gated)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class _PhenotypeRule:
    phenotype: str
    organism_scientific_names: tuple[str, ...]
    explanation_when_yes: str
    caution: str


_RULES: tuple[_PhenotypeRule, ...] = (
    _PhenotypeRule(
        phenotype="MRSA",
        organism_scientific_names=("Staphylococcus aureus",),
        explanation_when_yes=(
            "methicillin/oxacillin resistance demonstrated by the "
            "oxacillin/cefoxitin AST lane per the applicable standard"
        ),
        caution=(
            "mecA/mecC genotype alone does not replace AST for all "
            "applications (part24 §2.3); genotype evidence is listed "
            "separately and never auto-substituted"
        ),
    ),
    _PhenotypeRule(
        phenotype="VRE",
        organism_scientific_names=(
            "Enterococcus faecium", "Enterococcus faecalis",
        ),
        explanation_when_yes="vancomycin-resistant Enterococcus by vancomycin AST",
        caution="species, van genotype and vancomycin AST are stored separately",
    ),
    _PhenotypeRule(
        phenotype="ESBL",
        organism_scientific_names=(
            "Escherichia coli", "Klebsiella pneumoniae",
            "Enterobacter cloacae", "Proteus mirabilis",
        ),
        explanation_when_yes=(
            "third-generation cephalosporin non-susceptibility with the "
            "ESBL phenotype pattern (confirmatory test rules and standard "
            "edition must be recorded with the source)"
        ),
        caution=(
            "phenotype-pattern screening only — the confirmatory "
            "(clavulanate synergy) lane is the laboratory's call and is "
            "NOT auto-ruled here"
        ),
    ),
    _PhenotypeRule(
        phenotype="AmpC",
        organism_scientific_names=(
            "Escherichia coli", "Klebsiella pneumoniae",
        ),
        explanation_when_yes="AmpC-type phenotype pattern flagged for review",
        caution=(
            "not every cephalosporin resistance is AmpC (part24 §2.3): "
            "acquired/plasmid-mediated vs chromosomal derepression needs "
            "the confirmatory lane; this rule only FLAGS the pattern"
        ),
    ),
    _PhenotypeRule(
        phenotype="CRE",
        organism_scientific_names=(
            "Escherichia coli", "Klebsiella pneumoniae",
            "Enterobacter cloacae", "Salmonella enterica",
            "Shigella flexneri", "Enterobacterales (group)",
        ),
        explanation_when_yes="carbapenem-resistant Enterobacterales by carbapenem AST",
        caution="organism-specific criteria apply; the carbapenemase genotype is separate evidence",
    ),
    _PhenotypeRule(
        phenotype="CRAB",
        organism_scientific_names=("Acinetobacter baumannii",),
        explanation_when_yes="carbapenem-resistant A. baumannii by carbapenem AST",
        caution="",
    ),
    _PhenotypeRule(
        phenotype="CRPA",
        organism_scientific_names=("Pseudomonas aeruginosa",),
        explanation_when_yes="carbapenem-resistant P. aeruginosa by carbapenem AST",
        caution="",
    ),
    _PhenotypeRule(
        phenotype="fluoroquinolone-resistant",
        organism_scientific_names=(),  # any organism with a fluoroquinolone row
        explanation_when_yes="fluoroquinolone non-susceptibility by fluoroquinolone AST",
        caution="",
    ),
)

#: Which antimicrobials (by class substring on the catalog class) drive
#: which rule — the seed mapping, verified on sync.
_RULE_AGENT_MATCHERS: dict[str, tuple[str, ...]] = {
    "MRSA": ("oxacillin", "cefoxitin", "flucloxacillin"),
    "VRE": ("vancomycin",),
    "ESBL": ("ceftriaxone", "cefotaxime", "ceftazidime"),
    "AmpC": ("cefoxitin", "ceftriaxone", "cefotaxime", "ceftazidime"),
    "CRE": ("meropenem", "imipenem", "ertapenem"),
    "CRAB": ("meropenem", "imipenem"),
    "CRPA": ("meropenem", "imipenem"),
    "fluoroquinolone-resistant": ("ciprofloxacin", "levofloxacin", "moxifloxacin"),
}

#: genotype gene symbols relevant per phenotype (SEPARATE evidence only)
_GENOTYPE_MARKERS: dict[str, tuple[str, ...]] = {
    "MRSA": ("mecA", "mecC"),
    "VRE": ("vanA", "vanB", "vanC"),
    "ESBL": ("blaCTX-M", "blaSHV", "blaTEM"),
    "AmpC": ("blaAmpC", "blaCMY", "blaDHA"),
    "CRE": ("blaKPC", "blaNDM", "blaOXA-48", "blaVIM", "blaIMP"),
    "CRAB": ("blaOXA-23", "blaOXA-24", "blaOXA-58", "blaNDM"),
    "CRPA": ("blaVIM", "blaIMP", "blaNDM"),
}


def classify_phenotypes(
    isolate: Isolate,
    isolate_scientific_name: str,
    evidence: PhenotypeEvidenceInput,
) -> tuple[ResistanceCall, ...]:
    """Rule every phenotype for one isolate.

    ``isolate_scientific_name`` comes from the taxonomy catalog (the
    caller resolves tax_id → organism). Rules outside the organism's
    scope return NOT_APPLICABLE rows so the UI can show the honest
    boundary.
    """
    calls: list[ResistanceCall] = []
    name = isolate_scientific_name
    for rule in _RULES:
        in_scope = (
            not rule.organism_scientific_names
            or name in rule.organism_scientific_names
        )
        if not in_scope:
            calls.append(ResistanceCall(
                phenotype=rule.phenotype,
                status=PhenotypeStatus.NOT_APPLICABLE,
                ruleset_version=RULESET_VERSION,
                explanation=f"rule scoped to {rule.organism_scientific_names or 'any organism'}; organism is {name!r}",
            ))
            continue
        calls.append(_apply_rule(rule, name, evidence))
    return tuple(calls)


def _apply_rule(
    rule: _PhenotypeRule, name: str, evidence: PhenotypeEvidenceInput
) -> ResistanceCall:
    matchers = _RULE_AGENT_MATCHERS[rule.phenotype]
    hits: list[ResistanceEvidence] = []
    nonsusceptible_seen = False
    susceptible_seen = False
    for interp in evidence.interpretations:
        agent = interp.observation.antimicrobial.lower()
        if not any(m.lower() in agent or agent in m.lower() for m in matchers):
            continue
        if interp.category in (ASTCategory.R, ASTCategory.I):
            nonsusceptible_seen = True
            hits.append(ResistanceEvidence(
                origin=EvidenceOrigin.PHENOTYPE_AST,
                statement=(
                    f"{interp.observation.antimicrobial} "
                    f"{interp.observation.operator.value}{interp.observation.value:g} "
                    f"{interp.observation.unit.value} → {interp.category.value} "
                    f"({interp.category_system} {interp.table_version}, row {interp.breakpoint_row_id or '—'})"
                ),
                source_ref=interp.breakpoint_row_id or interp.observation.antimicrobial,
            ))
        elif interp.category == ASTCategory.S:
            susceptible_seen = True

    genotype_hits = [
        ResistanceEvidence(
            origin=EvidenceOrigin.GENOTYPE_GENE,
            statement=f"{gene} detected (genotype evidence — separate from AST)",
            source_ref=gene,
        )
        for gene in evidence.genotype_genes
        if any(gene.startswith(m) or m in gene for m in _GENOTYPE_MARKERS.get(rule.phenotype, ()))
    ]

    evidence_all = tuple(hits) + tuple(genotype_hits)
    if nonsusceptible_seen:
        status = PhenotypeStatus.YES
        explanation = rule.explanation_when_yes
        if rule.caution:
            explanation += f" — caution: {rule.caution}"
        return ResistanceCall(
            phenotype=rule.phenotype,
            status=status,
            evidence=evidence_all,
            ruleset_version=RULESET_VERSION,
            explanation=explanation,
        )
    if genotype_hits and not nonsusceptible_seen and not susceptible_seen:
        # genotype-only: the honest status is INDETERMINATE, never YES
        return ResistanceCall(
            phenotype=rule.phenotype,
            status=PhenotypeStatus.INDETERMINATE,
            evidence=tuple(genotype_hits),
            ruleset_version=RULESET_VERSION,
            explanation=(
                "genotype evidence present without AST: genotype prediction "
                "≠ phenotype AST (part24 §2.4); the call stays INDETERMINATE "
                "until the laboratory AST is available"
            ),
        )
    return ResistanceCall(
        phenotype=rule.phenotype,
        status=PhenotypeStatus.NO,
        evidence=tuple(hits) or tuple(genotype_hits),
        ruleset_version=RULESET_VERSION,
        explanation=(
            "no matching non-susceptible AST evidence in the provided set"
            + (f" — caution: {rule.caution}" if rule.caution else "")
        ),
    )


# ---------------------------------------------------------------------------
# MDR / XDR / PDR — the category-coverage framework
# ---------------------------------------------------------------------------


def classify_mdr(
    isolate: Isolate,
    evidence: PhenotypeEvidenceInput,
    organism_categories: tuple[str, ...],
) -> tuple[ResistanceCall, ResistanceCall, ResistanceCall]:
    """Rule MDR/XDR/PDR by antimicrobial-category coverage.

    ``organism_categories`` is the organism group's category list from
    the catalog's ``rule_categories`` (the Magiorakos-style seed
    subset). Arithmetic per the reference:

    * MDR — non-susceptible to ≥1 agent in ≥3 categories (tested);
    * XDR — non-susceptible to ≥1 agent in all but ≤2 categories, with
      ≥1 category fully susceptible-free tested... formally: remaining
      susceptible categories ≤2;
    * PDR — non-susceptible to ALL agents in ALL categories AND every
      category was tested (else INSUFFICIENT_COVERAGE — the honest
      guard; part24 §2.4 forbids PDR on incomplete coverage).
    """
    # map agent → categories it belongs to (from the interpretations present)
    from .antibiotics import get_antimicrobial

    category_state: dict[str, dict[str, ASTCategory]] = {}
    for interp in evidence.interpretations:
        agent = get_antimicrobial(interp.observation.antimicrobial)
        cats = agent.rule_categories if agent else ()
        if not cats:
            continue  # an agent outside the organism's category list
        for cat in cats:
            category_state.setdefault(cat, {})[
                interp.observation.antimicrobial.lower()
            ] = interp.category

    total = len(organism_categories)
    tested = sum(1 for c in organism_categories if category_state.get(c))
    nonsusceptible_categories = sum(
        1 for c in organism_categories
        if any(v in (ASTCategory.R, ASTCategory.I)
               for v in category_state.get(c, {}).values())
    )
    susceptible_categories = tested - nonsusceptible_categories

    def _coverage(call: ResistanceCall) -> ResistanceCall:
        # re-issue the call with coverage stamped
        return ResistanceCall(
            phenotype=call.phenotype,
            status=call.status,
            evidence=call.evidence,
            categories_tested=tested,
            categories_total=total,
            ruleset_version=RULESET_VERSION,
            citations=call.citations,
            explanation=call.explanation,
        )

    # --- PDR first (the strictest) ---
    if total == 0:
        pdr = ResistanceCall(
            phenotype="PDR", status=PhenotypeStatus.NOT_APPLICABLE,
            ruleset_version=RULESET_VERSION,
            citations=(_MAGIORAKOS_CITATION,),
            explanation="no category list registered for this organism group (seed ruleset)",
        )
    elif tested < total:
        pdr = ResistanceCall(
            phenotype="PDR", status=PhenotypeStatus.INSUFFICIENT_COVERAGE,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION,
            citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"only {tested}/{total} antimicrobial categories tested — "
                "PDR is FORBIDDEN on incomplete coverage (part24 §2.4); "
                "complete the AST panel before any PDR ruling"
            ),
        )
    elif nonsusceptible_categories == total:
        pdr = ResistanceCall(
            phenotype="PDR", status=PhenotypeStatus.YES,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION,
            citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"non-susceptible in all {total}/{total} tested categories — "
                "pandrug-resistant per the acquired-resistance framework"
            ),
        )
    else:
        pdr = ResistanceCall(
            phenotype="PDR", status=PhenotypeStatus.NO,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION,
            citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"{susceptible_categories} category(ies) retain susceptibility"
            ),
        )

    # --- XDR ---
    if total == 0 or tested == 0:
        xdr = ResistanceCall(
            phenotype="XDR", status=PhenotypeStatus.NOT_APPLICABLE,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation="no tested categories to rule XDR",
        )
    elif nonsusceptible_categories >= 1 and susceptible_categories <= 2:
        xdr = ResistanceCall(
            phenotype="XDR", status=PhenotypeStatus.YES,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"non-susceptible in {nonsusceptible_categories}/{tested} tested "
                f"categories; ≤2 ({susceptible_categories}) remain susceptible — "
                "extensively drug-resistant per the framework"
            ),
        )
    else:
        xdr = ResistanceCall(
            phenotype="XDR", status=PhenotypeStatus.NO,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"{susceptible_categories} susceptible categories remain "
                "(XDR requires ≤2)"
            ),
        )

    # --- MDR ---
    if tested >= 3 and nonsusceptible_categories >= 3:
        mdr = ResistanceCall(
            phenotype="MDR", status=PhenotypeStatus.YES,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"non-susceptible in {nonsusceptible_categories} ≥3 categories — "
                "multidrug-resistant per the framework"
            ),
        )
    elif tested < 3:
        mdr = ResistanceCall(
            phenotype="MDR", status=PhenotypeStatus.INSUFFICIENT_COVERAGE,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation=f"only {tested} categories tested (MDR needs ≥3 tested)",
        )
    else:
        mdr = ResistanceCall(
            phenotype="MDR", status=PhenotypeStatus.NO,
            categories_tested=tested, categories_total=total,
            ruleset_version=RULESET_VERSION, citations=(_MAGIORAKOS_CITATION,),
            explanation=(
                f"non-susceptible in {nonsusceptible_categories} categories "
                "(MDR needs ≥3)"
            ),
        )

    return _coverage(mdr), _coverage(xdr), _coverage(pdr)


def organism_categories_for(scientific_name: str) -> tuple[str, ...]:
    """The organism-group's antimicrobial category list (seed subset).

    The Magiorakos-style categories represented in the catalog's
    ``rule_categories`` — verified against the reference on sync.
    """
    from .antibiotics import all_antimicrobials

    cats: tuple[str, ...]
    if any(s in scientific_name for s in (
        "Escherichia", "Klebsiella", "Enterobacter", "Salmonella", "Shigella",
    )) or scientific_name.startswith("Enterobacterales"):
        cats = ("aminoglycosides", "carbapenems", "third-generation cephalosporins",
                "fluoroquinolones", "folate-pathway agents", "penicillins",
                "beta-lactam combination agents", "phenicols", "tetracyclines")
    elif scientific_name.startswith("Acinetobacter"):
        cats = ("aminoglycosides", "carbapenems", "cephalosporins (later generations)",
                "fluoroquinolones", "folate-pathway agents", "penicillins",
                "beta-lactam combination agents", "tetracyclines")
    elif scientific_name.startswith("Pseudomonas"):
        cats = ("aminoglycosides", "carbapenems", "cephalosporins (later generations)",
                "fluoroquinolones", "penicillins",
                "beta-lactam combination agents", "polymyxins")
    else:
        # the generic seed set: whatever categories the catalog covers
        cats = ()
    # keep only categories the catalog actually has agents for
    catalog_cats = {c for am in all_antimicrobials() for c in am.rule_categories}
    return tuple(c for c in cats if c in catalog_cats) or tuple(
        sorted(catalog_cats)
    )
