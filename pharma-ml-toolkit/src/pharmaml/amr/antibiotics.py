"""The antibiotic reference catalog — part24 module 3.

Generic name, drug class, mechanism, aliases and the WHO AWaRe
classification (Access / Watch / Reserve) with its own provenance
field. The AWaRe seed values are a SUMMARY of the WHO AWaRe 2023
publication and are flagged for verification on the documented sync —
the same honest-seed pattern as the taxonomy catalog.

``rule_categories`` carries which Magiorakos-style antimicrobial
category (or categories) each agent represents for the MDR/XDR/PDR
coverage arithmetic in ``resistance.py`` — the acquired-resistance
category framework is cited there (doi:10.1111/j.1469-0691.2011.03570.x).
"""

from __future__ import annotations

from .models import Antimicrobial, AWaReGroup

_SEED_ANTIMICROBIALS: tuple[Antimicrobial, ...] = (
    # --- aminoglycosides ---
    Antimicrobial(
        generic_name="gentamicin",
        drug_class="aminoglycoside",
        mechanism="30S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        aliases=("gentamicin sulfate",),
        rule_categories=("aminoglycosides",),
    ),
    Antimicrobial(
        generic_name="amikacin",
        drug_class="aminoglycoside",
        mechanism="30S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("aminoglycosides",),
    ),
    Antimicrobial(
        generic_name="tobramycin",
        drug_class="aminoglycoside",
        mechanism="30S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("aminoglycosides",),
    ),
    # --- beta-lactams: penicillins ---
    Antimicrobial(
        generic_name="ampicillin",
        drug_class="aminopenicillin beta-lactam",
        mechanism="penicillin-binding protein inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.ACCESS,
        aliases=("ampicillin sodium",),
        rule_categories=("penicillins",),
    ),
    Antimicrobial(
        generic_name="amoxicillin-clavulanate",
        drug_class="aminopenicillin + beta-lactamase inhibitor combination",
        mechanism="PBP inhibition plus clavulanate beta-lactamase inhibition",
        aware_group=AWaReGroup.ACCESS,
        aliases=("co-amoxiclav", "augmentin"),
        rule_categories=("beta-lactam combination agents",),
    ),
    Antimicrobial(
        generic_name="piperacillin-tazobactam",
        drug_class="ureidopenicillin + beta-lactamase inhibitor combination",
        mechanism="PBP inhibition plus tazobactam beta-lactamase inhibition",
        aware_group=AWaReGroup.WATCH,
        aliases=("pip-tazo",),
        rule_categories=("beta-lactam combination agents",),
    ),
    # --- beta-lactams: cephalosporins ---
    Antimicrobial(
        generic_name="ceftriaxone",
        drug_class="third-generation cephalosporin beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("third-generation cephalosporins",),
    ),
    Antimicrobial(
        generic_name="cefotaxime",
        drug_class="third-generation cephalosporin beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("third-generation cephalosporins",),
    ),
    Antimicrobial(
        generic_name="ceftazidime",
        drug_class="third-generation cephalosporin beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("third-generation cephalosporins",),
    ),
    Antimicrobial(
        generic_name="cefepime",
        drug_class="fourth-generation cephalosporin beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("cephalosporins (later generations)",),
    ),
    Antimicrobial(
        generic_name="cefoxitin",
        drug_class="second-generation cephamycin beta-lactam",
        mechanism="PBP inhibition; methicillin/oacillin-resistance surrogate test agent",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("cephamycins (MRSA surrogate agent)",),
    ),
    # --- beta-lactams: carbapenems ---
    Antimicrobial(
        generic_name="meropenem",
        drug_class="carbapenem beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("carbapenems",),
    ),
    Antimicrobial(
        generic_name="imipenem",
        drug_class="carbapenem beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("carbapenems",),
    ),
    Antimicrobial(
        generic_name="ertapenem",
        drug_class="carbapenem beta-lactam",
        mechanism="PBP inhibition; cell-wall synthesis",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("carbapenems",),
    ),
    # --- glycopeptides / lipopeptides ---
    Antimicrobial(
        generic_name="vancomycin",
        drug_class="glycopeptide",
        mechanism="D-alanyl-D-alanine cell-wall precursor binding",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("glycopeptides",),
    ),
    Antimicrobial(
        generic_name="teicoplanin",
        drug_class="glycopeptide",
        mechanism="D-alanyl-D-alanine cell-wall precursor binding",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("glycopeptides",),
    ),
    Antimicrobial(
        generic_name="daptomycin",
        drug_class="lipopeptide",
        mechanism="membrane depolarization",
        aware_group=AWaReGroup.RESERVE,
        rule_categories=("lipopeptides",),
    ),
    # --- fluoroquinolones ---
    Antimicrobial(
        generic_name="ciprofloxacin",
        drug_class="fluoroquinolone",
        mechanism="DNA gyrase / topoisomerase IV inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("fluoroquinolones",),
    ),
    Antimicrobial(
        generic_name="levofloxacin",
        drug_class="fluoroquinolone",
        mechanism="DNA gyrase / topoisomerase IV inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("fluoroquinolones",),
    ),
    Antimicrobial(
        generic_name="moxifloxacin",
        drug_class="fluoroquinolone",
        mechanism="DNA gyrase / topoisomerase IV inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("fluoroquinolones",),
    ),
    # --- macrolides / lincosamides / oxazolidinones ---
    Antimicrobial(
        generic_name="azithromycin",
        drug_class="macrolide",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("macrolides",),
    ),
    Antimicrobial(
        generic_name="clarithromycin",
        drug_class="macrolide",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("macrolides",),
    ),
    Antimicrobial(
        generic_name="erythromycin",
        drug_class="macrolide",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("macrolides",),
    ),
    Antimicrobial(
        generic_name="clindamycin",
        drug_class="lincosamide",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("lincosamides",),
    ),
    Antimicrobial(
        generic_name="linezolid",
        drug_class="oxazolidinone",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.RESERVE,
        rule_categories=("oxazolidinones",),
    ),
    # --- tetracyclines / folate / misc ---
    Antimicrobial(
        generic_name="doxycycline",
        drug_class="tetracycline",
        mechanism="30S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("tetracyclines",),
    ),
    Antimicrobial(
        generic_name="tigecycline",
        drug_class="glycylcycline (tetracycline class)",
        mechanism="30S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.WATCH,
        rule_categories=("tetracyclines",),
    ),
    Antimicrobial(
        generic_name="trimethoprim-sulfamethoxazole",
        drug_class="folate-pathway combination",
        mechanism="dihydrofolate reductase + dihydropteroate synthase inhibition",
        aware_group=AWaReGroup.ACCESS,
        aliases=("co-trimoxazole", "TMP-SMX", "TMP-SMX"),
        rule_categories=("folate-pathway agents",),
    ),
    Antimicrobial(
        generic_name="nitrofurantoin",
        drug_class="nitrofuran",
        mechanism="multiple enzyme damage after nitroreductase activation",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("nitrofurans",),
    ),
    Antimicrobial(
        generic_name="chloramphenicol",
        drug_class="phenicol",
        mechanism="50S ribosomal subunit binding; protein synthesis inhibition",
        aware_group=AWaReGroup.ACCESS,
        rule_categories=("phenicols",),
    ),
    Antimicrobial(
        generic_name="rifampicin",
        drug_class="rifamycin",
        mechanism="DNA-dependent RNA polymerase inhibition",
        aware_group=AWaReGroup.ACCESS,
        aliases=("rifampin",),
        rule_categories=("rifamycins",),
    ),
    Antimicrobial(
        generic_name="colistin",
        drug_class="polymyxin",
        mechanism="outer-membrane disruption (lipid A binding)",
        aware_group=AWaReGroup.RESERVE,
        aliases=("polymyxin E",),
        rule_categories=("polymyxins",),
    ),
)

_BY_NAME: dict[str, Antimicrobial] = {}
for _am in _SEED_ANTIMICROBIALS:
    _BY_NAME[_am.generic_name.lower()] = _am
    for _alias in _am.aliases:
        _BY_NAME.setdefault(_alias.lower(), _am)


def all_antimicrobials() -> tuple[Antimicrobial, ...]:
    """The full seed catalog (insertion order — stable per version)."""
    return _SEED_ANTIMICROBIALS


def get_antimicrobial(name: str) -> Antimicrobial | None:
    """Resolve by generic name or alias (case-insensitive)."""
    return _BY_NAME.get(name.strip().lower())


def search_antimicrobials(query: str = "", aware: str = "") -> tuple[Antimicrobial, ...]:
    """Case-insensitive search over name/aliases + optional AWaRe filter."""
    q = query.strip().lower()
    out: list[Antimicrobial] = []
    for am in _SEED_ANTIMICROBIALS:
        if q:
            haystack = (am.generic_name.lower(), am.drug_class.lower(),
                        *(a.lower() for a in am.aliases))
            if not any(q in h for h in haystack):
                continue
        if aware and am.aware_group.value != aware:
            continue
        out.append(am)
    return tuple(out)


CATALOG_SUMMARY = {
    "seed_antimicrobials": len(_SEED_ANTIMICROBIALS),
    "aware_groups_present": sorted(
        {am.aware_group.value for am in _SEED_ANTIMICROBIALS if am.aware_group.value != "NotClassified"}
    ),
    "note": (
        "Seed summary catalog with WHO AWaRe 2023 classification values; "
        "verify against the WHO AWaRe publication on the documented sync "
        "before redistribution decisions (license gate, part24 §4)."
    ),
}
