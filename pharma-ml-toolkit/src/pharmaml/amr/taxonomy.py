"""The organism & taxonomy catalog — part24 modules 1 + §2.2.

A searchable, provenance-carrying catalog seeded from the part24 §2.2
list (the WHO BPPL-relevant families plus other clinically important
groups). The seed is a SUMMARY, not an exhaustive taxonomy:

* every row carries its NCBI TaxID + lineage + gram/morphology METADATA
  (never the primary key) and a ``taxonomy_source`` that says the row
  must be re-verified against NCBI Taxonomy / BacDive on sync;
* the WHO BPPL 2024 tier is a separate PUBLIC-HEALTH priority field
  with its drug-class context — it is never an isolate susceptibility
  label (part24 §2.3);
* ``search_organisms`` matches scientific name, synonyms and group, so
  the UI never hard-codes a tiny list as if exhaustive.
"""

from __future__ import annotations

from .models import BPPLTier, GramStain, Organism, OxygenRequirement

#: The part24 §2.2 seed catalog. TaxIDs are the NCBI Taxonomy database
#: identifiers; the seed rows are engine-curated summaries flagged
#: ``synthetic_demo`` until the documented NCBI/BacDive sync runs (the
#: sync lane is the honest next-batch item — see SKILL.md).
_SEED_ORGANISMS: tuple[Organism, ...] = (
    # --- Gram-negative: Enterobacterales ---
    Organism(
        tax_id=562,
        scientific_name="Escherichia coli",
        genus="Escherichia", species="coli", family="Enterobacteriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="rod",
        synonyms=("E. coli",),
        organism_group="Enterobacterales",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant / third-generation-cephalosporin-resistant E. coli",
    ),
    Organism(
        tax_id=573,
        scientific_name="Klebsiella pneumoniae",
        genus="Klebsiella", species="pneumoniae", family="Enterobacteriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="rod, encapsulated",
        synonyms=("K. pneumoniae",),
        organism_group="Enterobacterales",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant / third-generation-cephalosporin-resistant K. pneumoniae",
    ),
    Organism(
        tax_id=550,
        scientific_name="Enterobacter cloacae",
        genus="Enterobacter", species="cloacae", family="Enterobacteriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="rod",
        synonyms=("E. cloacae",),
        organism_group="Enterobacterales; Enterobacter cloacae complex",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant Enterobacterales (complex)",
    ),
    Organism(
        tax_id=592,
        scientific_name="Salmonella enterica",
        genus="Salmonella", species="enterica", family="Enterobacteriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="rod, motile",
        synonyms=("S. enterica",),
        organism_group="Enterobacterales",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="drug-resistant Salmonella enterica (incl. Typhi/Paratyphi high-priority lanes)",
    ),
    Organism(
        tax_id=623,
        scientific_name="Shigella flexneri",
        genus="Shigella", species="flexneri", family="Enterobacteriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="rod, non-motile",
        synonyms=("S. flexneri",),
        organism_group="Enterobacterales; Shigella spp.",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="drug-resistant Shigella spp.",
    ),
    # --- Gram-negative: non-fermenters and other key species ---
    Organism(
        tax_id=470,
        scientific_name="Acinetobacter baumannii",
        genus="Acinetobacter", species="baumannii", family="Moraxellaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.AEROBIC,
        morphology="coccobacillus",
        synonyms=("A. baumannii",),
        organism_group="Acinetobacter calcoaceticus-baumannii complex",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant A. baumannii (CRAB)",
    ),
    Organism(
        tax_id=287,
        scientific_name="Pseudomonas aeruginosa",
        genus="Pseudomonas", species="aeruginosa", family="Pseudomonadaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.AEROBIC,
        morphology="rod, motile",
        synonyms=("P. aeruginosa",),
        organism_group="",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant / difficult-to-treat P. aeruginosa (CRPA)",
    ),
    Organism(
        tax_id=485,
        scientific_name="Neisseria gonorrhoeae",
        genus="Neisseria", species="gonorrhoeae", family="Neisseriaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.AEROBIC,
        morphology="diplococcus",
        synonyms=("N. gonorrhoeae", "gonococcus"),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="drug-resistant N. gonorrhoeae",
    ),
    Organism(
        tax_id=727,
        scientific_name="Haemophilus influenzae",
        genus="Haemophilus", species="influenzae", family="Hafniaceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccobacillus, fastidious",
        synonyms=("H. influenzae",),
        organism_group="fastidious organisms",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="drug-resistant H. influenzae",
    ),
    Organism(
        tax_id=197,
        scientific_name="Campylobacter jejuni",
        genus="Campylobacter", species="jejuni", family="Campylobacteraceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.MICROAEROPHILIC,
        morphology="curved rod, motile",
        synonyms=("C. jejuni",),
        organism_group="Campylobacter spp.",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="fluoroquinolone-resistant Campylobacter spp.",
    ),
    Organism(
        tax_id=195,
        scientific_name="Campylobacter coli",
        genus="Campylobacter", species="coli", family="Campylobacteraceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.MICROAEROPHILIC,
        morphology="curved rod, motile",
        synonyms=("C. coli",),
        organism_group="Campylobacter spp.",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="fluoroquinolone-resistant Campylobacter spp.",
    ),
    # --- Gram-positive ---
    Organism(
        tax_id=1280,
        scientific_name="Staphylococcus aureus",
        genus="Staphylococcus", species="aureus", family="Staphylococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, clusters",
        synonyms=("S. aureus", "MRSA carrier species", "MSSA/MRSA"),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="methicillin-resistant S. aureus (MRSA)",
    ),
    Organism(
        tax_id=1372,
        scientific_name="Enterococcus faecium",
        genus="Enterococcus", species="faecium", family="Enterococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, pairs/chains",
        synonyms=("E. faecium",),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="vancomycin-resistant E. faecium (VRE)",
    ),
    Organism(
        tax_id=1351,
        scientific_name="Enterococcus faecalis",
        genus="Enterococcus", species="faecalis", family="Enterococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, pairs/chains",
        synonyms=("E. faecalis",),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="vancomycin-resistant E. faecalis (VRE)",
    ),
    Organism(
        tax_id=1313,
        scientific_name="Streptococcus pneumoniae",
        genus="Streptococcus", species="pneumoniae", family="Streptococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, lancet diplococci",
        synonyms=("S. pneumoniae", "pneumococcus"),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="drug-resistant S. pneumoniae",
    ),
    Organism(
        tax_id=1314,
        scientific_name="Streptococcus pyogenes",
        genus="Streptococcus", species="pyogenes", family="Streptococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, chains",
        synonyms=("S. pyogenes", "group A Streptococcus", "GAS"),
        organism_group="",
        bppl_tier=BPPLTier.MEDIUM,
        bppl_context="macrolide-resistant group A Streptococcus",
    ),
    Organism(
        tax_id=1319,
        scientific_name="Streptococcus agalactiae",
        genus="Streptococcus", species="agalactiae", family="Streptococcaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="coccus, chains",
        synonyms=("S. agalactiae", "group B Streptococcus", "GBS"),
        organism_group="",
        bppl_tier=BPPLTier.MEDIUM,
        bppl_context="clarithromycin-resistant group B Streptococcus",
    ),
    # --- Other clinically important groups ---
    Organism(
        tax_id=1773,
        scientific_name="Mycobacterium tuberculosis",
        genus="Mycobacterium", species="tuberculosis", family="Mycobacteriaceae",
        gram_stain=GramStain.NOT_APPLICABLE,
        oxygen_requirement=OxygenRequirement.AEROBIC,
        morphology="acid-fast bacillus (not Gram-stained)",
        synonyms=("M. tuberculosis", "MTB"),
        organism_group="Mycobacterium tuberculosis complex (MTBC)",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="rifampicin-resistant / MDR/XDR-TB",
    ),
    Organism(
        tax_id=859,
        scientific_name="Helicobacter pylori",
        genus="Helicobacter", species="pylori", family="Helicobacteraceae",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.MICROAEROPHILIC,
        morphology="curved/spiral rod, flagellated",
        synonyms=("H. pylori",),
        organism_group="",
        bppl_tier=BPPLTier.HIGH,
        bppl_context="clarithromycin-resistant H. pylori",
    ),
    Organism(
        tax_id=1496,
        scientific_name="Clostridioides difficile",
        genus="Clostridioides", species="difficile", family="Clostridiaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.ANAEROBIC,
        morphology="spore-forming rod",
        synonyms=("Clostridium difficile", "C. difficile", "C. diff"),
        organism_group="anaerobes",
        bppl_tier=BPPLTier.NOT_LISTED,
    ),
    Organism(
        tax_id=1639,
        scientific_name="Listeria monocytogenes",
        genus="Listeria", species="monocytogenes", family="Listeriaceae",
        gram_stain=GramStain.POSITIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="short rod, tumbling motility",
        synonyms=("L. monocytogenes",),
        organism_group="",
        bppl_tier=BPPLTier.NOT_LISTED,
    ),
    # --- A group row: the Enterobacterales order-level scope used by
    # group-scoped breakpoint rows (species complexes modelled
    # separately per part24 §2.2) ---
    Organism(
        tax_id=91347,
        scientific_name="Enterobacterales (group)",
        genus="", species="", family="(order-level group row)",
        gram_stain=GramStain.NEGATIVE,
        oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
        morphology="(group row)",
        synonyms=("Enterobacteriaceae (historical)",),
        organism_group="Enterobacterales",
        bppl_tier=BPPLTier.CRITICAL,
        bppl_context="carbapenem-resistant Enterobacterales (CRE)",
    ),
)

_BY_TAX_ID: dict[int, Organism] = {o.tax_id: o for o in _SEED_ORGANISMS}


def all_organisms() -> tuple[Organism, ...]:
    """The full seed catalog (insertion order — stable per version)."""
    return _SEED_ORGANISMS


def get_organism(tax_id: int) -> Organism | None:
    return _BY_TAX_ID.get(tax_id)


def search_organisms(
    query: str = "",
    gram: str = "",
    group: str = "",
    bppl: str = "",
) -> tuple[Organism, ...]:
    """Case-insensitive search over name/synonyms/group + filters.

    ``gram`` filters the Gram metadata (positive/negative/variable/
    not_applicable); ``group`` substring-matches organism groups;
    ``bppl`` filters the WHO BPPL tier (critical/high/medium/not_listed).
    """
    q = query.strip().lower()
    out: list[Organism] = []
    for org in _SEED_ORGANISMS:
        if q:
            haystack = (
                org.scientific_name.lower(),
                *(s.lower() for s in org.synonyms),
                org.genus.lower(),
                org.organism_group.lower(),
            )
            if not any(q in h for h in haystack):
                continue
        if gram and org.gram_stain.value != gram:
            continue
        if group and group.lower() not in org.organism_group.lower():
            continue
        if bppl and org.bppl_tier.value != bppl:
            continue
        out.append(org)
    return tuple(out)


#: The honest catalog summary the /amr/status lane reports.
CATALOG_SUMMARY = {
    "seed_organisms": len(_SEED_ORGANISMS),
    "tax_ids_unique": len({o.tax_id for o in _SEED_ORGANISMS}),
    "bppl_tiers_present": sorted(
        {o.bppl_tier.value for o in _SEED_ORGANISMS if o.bppl_tier.value != "not_listed"}
    ),
    "note": (
        "Seed summary catalog (part24 §2.2 families); every row is "
        "provenance-tagged and must be re-verified against NCBI "
        "Taxonomy / BacDive by the documented sync lane. NOT an "
        "exhaustive taxonomy."
    ),
}
