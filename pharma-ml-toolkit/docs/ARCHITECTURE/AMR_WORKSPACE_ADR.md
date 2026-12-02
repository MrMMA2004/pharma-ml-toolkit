# ADR — The Bacteriology & AMR Workspace (part24, the tenth workspace)

Status: ACCEPTED (round 408, the 201st recorded run) · Affects:
`src/pharmaml/amr/`, `src/pharmaml/api/routes/amr.py`,
`frontend/src/features/bacteriology/`, `skills/microbiology-amr/`,
`scripts/skill_router.py`

## Context

MASTER_PROMPT part24 directs a complete, scientifically defensible,
standalone **Bacteriology & Antimicrobial Resistance** workspace as the
tenth workspace (`bacteriology-amr`), covering ten workflow modules
(organism taxonomy, isolate registry, antibiotic catalog, AST/MIC,
breakpoint interpretation, resistance phenotypes, AMR genomics,
epidemiology/antibiograms, AMR ML, reports/export). The repo's nine
§10.1 workspaces must keep their IDs stable; the shared PharmaML
infrastructure (typed contracts, session stores, artifact lanes,
chart primitives) must be reused, not reimplemented.

## Decision

1. **Boundary.** The workspace is a research and laboratory
   data-analysis environment. It is NOT a clinical diagnosis,
   treatment-selection or dosing system, and does not replace an
   accredited laboratory or an infectious-diseases specialist. The
   boundary statement rides the status lane, every report export and
   the page banner, and the project skill pins it as rule #1.
2. **A dedicated engine package** `pharmaml.amr` (framework-free
   dataclasses + enums in `models.py`, one module per workflow stage)
   — the same one-DTO-source rule the rest of the toolkit follows.
   The FastAPI layer projects it; the tests import it directly.
3. **Raw observations are immutable; interpretation is a separate,
   versioned, reproducible layer.** The breakpoint engine is a
   provider-plugin architecture: independent EUCAST / CLSI /
   FDA-recognized providers, each carrying version, effective dates
   and source footnotes. EUCAST `I` is stored as *Susceptible,
   increased exposure* and never mapped onto CLSI "Intermediate".
   No cross-standard fallback: an unmatched combination is the honest
   `NO_BREAKPOINT`. Censored MICs (`<`, `≤`, `>`, `≥`) are interpreted
   against the reported bound; bounds that cannot separate the
   categories yield `INSUFFICIENT_DATA`, never a guess.
4. **License-honest reference data.** The toolkit ships NO licensed
   breakpoint content: provider tables are seeded with clearly-labelled
   synthetic demo rows (`synthetic_demo: true`, footnote-stamped) for
   the offline demo lane, and licensed verified data imports through
   the owner-managed `load_table` lane, which requires checksummed
   provenance. Catalogs (taxonomy, antibiotics) are provenance-tagged
   seed summaries flagged for the NCBI/BacDive + WHO AWaRe
   verification sync. CARD/RGI stay license-gated and unbundled.
5. **Resistance classification with coverage arithmetic.** Organism-
   gated phenotype rules (MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/FQ) with
   phenotype-AST evidence; genotype evidence (genes/variants) enters
   as a separate evidence class and never substitutes for AST
   (genotype-only calls are `INDETERMINATE`). MDR/XDR/PDR follow the
   Magiorakos et al. 2012 acquired-resistance category framework with
   tested/total coverage computed on every call; **PDR is forbidden on
   incomplete coverage** (`INSUFFICIENT_COVERAGE`). The WHO BPPL tier
   is a public-health priority field on the organism, never an isolate
   susceptibility label.
6. **Antibiograms state their methodology**: first-isolate policy,
   time window, denominators, Wilson-score 95% CIs, small-cell
   suppression rule; surveillance imports preserve the original
   aggregation level and never derive incidence without population
   denominators.
7. **AMR ML is honestly queued.** The task declaration
   (`AMRModelRunSpec`) is fixed (organism-specific, group/time-aware
   splits, external validation separate); the leakage-controlled
   training lane is the part24 Batch-5 follow-up. No fabricated model
   results render anywhere.
8. **Frontend**: one page (`BacteriologyPage`), the ten-stage
   sequential workflow, English-only, the existing theme/CSS-variable
   system and shared UI atoms; the workspace registry appends
   `bacteriology-amr` after Visualization (the nine §10.1 IDs stable).
9. **Skill routing**: a deterministic `bacteriology-amr` lane in
   `scripts/skill_router.py` (word-scoped short-form keywords to avoid
   "dynamic"-class false positives) selecting the part24-named ECC
   skills plus the mandatory project skill
   `skills/microbiology-amr/SKILL.md`.

## Source & data inventory (the part24 Stage 3 deliverable)

| Reference data | Location | Provenance | License gate |
| --- | --- | --- | --- |
| Organism seed catalog (part24 §2.2 families) | `amr/taxonomy.py` | provider `pharmaml-seed`, source_url NCBI Taxonomy, `synthetic_demo: true` | verify against NCBI/BacDive on the documented sync |
| Antibiotic seed catalog + AWaRe | `amr/antibiotics.py` | WHO AWaRe 2023 summary note on every row | verify against the WHO publication before redistribution |
| EUCAST table (structure ref) | `amr/breakpoints.py` `demo-eucast-*` | © EUCAST source URL; demo rows only | NOT redistributed; owner imports licensed data |
| CLSI M100 Ed36 (structure ref) | `amr/breakpoints.py` `demo-clsi-*` | paywalled standard; demo rows only | NOT redistributed |
| FDA STIC (structure ref) | `amr/breakpoints.py` `demo-fda-*` | US-government source URL; demo rows only | import verified listing before production |
| MDR/XDR/PDR categories | `amr/resistance.py` | Magiorakos et al. 2012, doi:10.1111/j.1469-0691.2011.03570.x | citation carried on every call |
| AMRFinderPlus adapter | `amr/genomics.py` | NCBI (public domain tool output) | database terms separate — verify before bundling |
| ResFinder adapter | `amr/genomics.py` | genomicepidemiology (open source) | database terms separate |
| CARD/RGI | NOT IMPORTED | license-gated upstream | never bundled without permission |
| Synthetic demo cohort | `amr/isolates.py` | deterministic, clearly labelled | internal test/demo data only |

## Consequences

- The workspace ships scientifically honest with every limit stated:
  demo tables are loud, ML is queued, genotype and phenotype never
  merge, PDR never fires on incomplete coverage.
- The acceptance gate before any clinical-validation claim: an
  independently reviewed known-answer suite against the OFFICIAL
  licensed tables (per standard/version lane), imported via
  `load_table` — recorded as the standing next action.
- The AMR-ML batch, the taxonomy/AWaRe verification sync, the PDF
  report lane (riding the artifact pipeline) and the GitHub-Actions
  Windows/security/low-disk lanes for the AMR surface are the
  documented follow-up batches (part24 Batch 5/7).
