# Skill: microbiology-amr

The project-specific scientific engineering skill for the
**Bacteriology & Antimicrobial Resistance (AMR)** workspace of PharmaML
Studio (`bacteriology-amr`, the tenth workspace — part24). Read this
COMPLETELY before any AMR task, then follow its rules.

## 1. The boundary (non-negotiable)

This workspace is a **research and laboratory data-analysis**
environment. It is **NOT a clinical diagnosis, treatment-selection or
dosing system**, and it never replaces an accredited laboratory or an
infectious-diseases specialist. Every report, export and status lane
carries this statement verbatim. Model predictions are never presented
as laboratory AST results and never as treatment advice.

## 2. Terminology (use exactly)

| Term | Meaning in this workspace |
| --- | --- |
| MIC | minimum inhibitory concentration, mg/L, possibly censored (`<`, `≤`, `>`, `≥`) |
| Zone | disk-diffusion inhibition zone diameter, exact mm (never censored) |
| AST | antimicrobial susceptibility testing — the RAW observation layer |
| Interpretation | the S/I/R ruling from ONE provider table version — a separate, versioned layer |
| EUCAST I | **Susceptible, increased exposure** — never mapped to CLSI "Intermediate" |
| CLSI I | Intermediate — CLSI's own semantics, kept on CLSI rows only |
| MDR/XDR/PDR | the Magiorakos et al. 2012 acquired-resistance category framework |
| Resistome | the set of acquired genes + chromosomal mutations from genomics adapters |
| Antibiogram | cohort aggregate with explicit first-isolate policy and Wilson 95% CI |
| BPPL tier | WHO 2024 public-health priority on a pathogen FAMILY — never an isolate label |

## 3. Source hierarchy (which source wins)

1. **Licensed breakpoint tables** (owner-imported via
   `load_table` with checksummed provenance) — the ONLY rows that may
   be called real breakpoints.
2. **The engine's synthetic demo rows** (`synthetic_demo: true`,
   footnote-stamped) — structure references for the offline demo lane;
   never presented as published breakpoints.
3. Public reference *structure* (EUCAST v16.1, CLSI M100 Ed36, FDA
   STIC) — provider metadata (versions, effective dates, URLs) only.

Official references to consult (pin version + retrieval date in any
derived work): EUCAST clinical breakpoint tables
(eucast.org), CLSI M100 (clsi.org, paywalled — never redistribute),
FDA STIC (fda.gov), WHO BPPL 2024, WHO AWaRe, WHO GLASS, ECDC
EARS-Net, NCBI Taxonomy, BacDive API v2, NCBI AMRFinderPlus,
ResFinder, CARD/RGI (license-gated — see §6).

## 4. Versioning + reproducibility rules

- Interpretations record: raw value + operator + unit, standard,
  table version, breakpoint row id, footnote, timestamp, software
  version (`pharmaml-amr-engine/1`).
- Registering a table version is immutable; changing content requires
  a NEW version string. Old interpretations must stay byte-reproducible
  after new tables load.
- Raw observations are frozen dataclasses; interpretation never
  mutates them.
- Seed catalogs (taxonomy, antibiotics) carry provenance on every row
  and are flagged for the NCBI/BacDive + WHO AWaRe verification sync —
  never present them as verified licensed data.

## 5. Interpretation cautions (the scientific core)

- **No cross-standard fallback**: a missing row is `NO_BREAKPOINT`,
  never a borrowed category from another provider.
- **Censored MICs**: `>`/`≥` bound reaching the R threshold → R;
  bounds that cannot separate categories → `INSUFFICIENT_DATA` (never
  a guess). Zones never carry operators.
- **No unit conversion**: method ⇔ unit mismatch is
  `NOT_APPLICABLE`, not a converted interpretation.
- **No MIC-from-zone inference** — no such helper may exist.
- **Genotype ≠ phenotype**: gene/variant calls are separate evidence
  classes (`genotype_gene` / `genotype_variant` origins); genotype-only
  phenotype calls are `INDETERMINATE`; discordance is reported with
  both sides and stays OPEN (no auto-resolution).
- **PDR is forbidden on incomplete coverage** →
  `INSUFFICIENT_COVERAGE` with the tested/total category counts.
  Untested categories never count as non-susceptible.
- **Absence of a detected gene is never susceptibility**;
  out-of-scope imports return `NOT_ASSESSED`.
- **Antibiograms**: state the first-isolate policy, time window,
  denominator, Wilson CI and small-cell rule; suppress or flag cells
  below the minimum denominator; never derive incidence from data
  without population/time denominators.

## 6. License rules (before download/cache/bundle/redistribute)

- A tool's software license does NOT license its databases — check
  each separately.
- CLSI M100 content: paywalled, never bundled or redistributed.
- EUCAST tables: © EUCAST — access is free but redistribution terms
  must be reviewed; this repo ships none.
- CARD/RGI: license-gated; never bundle CARD data without permission.
- WHO documents (BPPL, AWaRe, GLASS): possible NC/SA restrictions;
  legal review before commercial redistribution.
- Record SPDX identifier, source, version and redistribution
  permission for every external tool/database in the license manifest.

## 7. Data contracts (where things live)

| Concern | Location |
| --- | --- |
| Domain models | `pharma-ml-toolkit/src/pharmaml/amr/models.py` |
| Taxonomy catalog | `.../amr/taxonomy.py` (search, BPPL as separate field) |
| Antibiotic catalog | `.../amr/antibiotics.py` (AWaRe + rule categories) |
| Isolate registry | `.../amr/isolates.py` (duplicates FLAGGED, never merged) |
| Raw AST validation | `.../amr/ast.py` (the single validation gate) |
| Breakpoint engine | `.../amr/breakpoints.py` (providers, versioning, audit) |
| Resistance rules | `.../amr/resistance.py` (phenotypes + MDR/XDR/PDR) |
| Genomics adapters | `.../amr/genomics.py` (AMRFinderPlus TSV, ResFinder JSON) |
| Antibiogram/surveillance | `.../amr/epidemiology.py` |
| Taxonomy sources (part25 §16) | `.../amr/taxonomy_sources.py` (NCBI taxdump + BacDive JSON import lanes, offline, license-recorded, BPPL-free by construction) |
| Workspace audit (part25 §16) | `.../amr/workspace_audit.py` (the items-93–102 live audit board) |
| API lanes | `.../api/routes/amr.py` (`/api/v1/amr/*` incl. `/workspace-audit` + `/taxonomy/import(s)`) |
| Tests | `tests/test_amr_*.py` + `tests/api/test_amr.py` |

## 8. Required tests (a change is not done until these pass)

- `tests/test_amr_domain.py` — catalog integrity, provenance-on-every-
  row, duplicate flagging, validator totality.
- `tests/test_amr_breakpoints.py` — EUCAST I semantics, known-answer
  arithmetic, the no-fallback property loop, censoring arithmetic,
  version reproducibility, audit-trail completeness.
- `tests/test_amr_resistance.py` — organism gating, genotype-separation,
  the PDR-forbidden-on-incomplete-coverage property loop.
- `tests/test_amr_genomics.py` — adapter parsing, NOT_ASSESSED gate,
  discordance both-sides reporting.
- `tests/test_amr_epi.py` — Wilson CI known answer, first-isolate
  policy, small-cell suppression, surveillance honesty.
- `tests/test_amr_taxonomy_sources.py` (part25 §16) — the taxdump/
  BacDive parsers (validated-input-or-loud-refusal), the BPPL-free
  import invariant, the conflict-reporting merge, the item-96 coverage
  registry.
- `tests/test_amr_workspace_audit.py` (part25 §16) — the items-93–102
  board: live evidence per item, honest gaps surfaced (CARD/RGI
  license gate, unsupported FASTQ, synthetic demo tables), the
  layout-honest skip contract.
- `tests/api/test_amr.py` — the REST surface incl. the 401 guard and
  honest 422s.

Any new interpretation semantics REQUIRE a known-answer test whose
expected values are independently stated in the test (never computed
by the code under test). The clinical-validation gate additionally
requires independently reviewed known-answer suites against the
OFFICIAL licensed tables — without it, the engine stays honestly
"implemented (synthetic demo tables)".
