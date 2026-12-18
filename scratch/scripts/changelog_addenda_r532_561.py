#!/usr/bin/env python3
"""Insert the r532-r561 firing addenda above the r531 addendum line
(the newest-first convention, the ledger guard's bold singular form)."""
from pathlib import Path

P = Path("/home/z/my-project/pharma-ml-toolkit/CHANGELOG.md")
s = P.read_text(encoding="utf-8")

PRE = "- **The r531 addendum (same version"
B = "- **The r{r} addendum (same version — the NO-RELEASE rule stands; the standing part27 thirty-rounds-in-a-row re-fire, the {n}th recorded run — part27 Phase 6 flight {f}, REQ-11): {t}**\n"

ADDENDA = [
    (532, 327, 54, "the ML Statistical Distributions annex lane — the header/description pair, the catalog banner, the family select with its two optgroups, the evaluation/quantiles chrome, the sample + GoF templates — the live locale through the ``mlDistributions`` branch"),
    (533, 328, 55, "the ML Data Cleaning & Sampling annex lane — the workbench chrome, the op chain labels/buttons, the run line + report headers, the sampling designer's draw lines — the live locale through the ``mlCleaningSampling`` branch"),
    (534, 329, 56, "the ML Algorithm Catalog annex lane — the 8 field labels, the category labels map, the search chrome, the loading label — the live locale through the ``mlAlgorithmCatalog`` branch"),
    (535, 330, 57, "the ML Feature Selection annex lane — the gating errors, the option prose halves, the report lead template + scopes, the honesty claim — the live locale through the ``mlFeatureSelection`` branch"),
    (536, 331, 58, "the ML AD-method catalog annex lane — the title/description, the table label + 3 headers, the column captions — the live locale through the ``mlAdMethodCatalog`` branch; the ML page-body closes whole"),
    (537, 332, 59, "the Datasets Validate stage — the stage's own prose, the gating errors, the rule chrome, the report templates — the live locale through the ``datasetsValidate`` branch"),
    (538, 333, 60, "the Datasets Clean / Standardize / Select Columns stage — the stage prose + the endpoint note — the live locale through the ``datasetsClean`` branch"),
    (539, 334, 61, "the Datasets folded Feature Selection lane — the prose rides its own branch while staying mounted inside the clean stage — the live locale through the ``datasetsFeatureSelection`` branch"),
    (540, 335, 62, "the Datasets Descriptor / Fingerprint Generation stage — 49 keys over the page + the delegated DescriptorCatalogPanel (the panel binds the dictionary itself) — the live locale through the ``datasetsDescriptorGeneration`` branch"),
    (541, 336, 63, "the Datasets Split / Leakage Audit stage — the carve chrome, the leakage verdicts — the live locale through the ``datasetsSplitLeakageAudit`` branch"),
    (542, 337, 64, "the Datasets Visualize stage — the plot chrome, the figure-registers-as-artifact note template — the live locale through the ``datasetsVisualize`` branch"),
    (543, 338, 65, "the Datasets Export stage — the export chrome, the sha256/digest templates — the live locale through the ``datasetsExport`` branch; the Datasets page closes whole"),
    (544, 339, 66, "the Docking Select Ligands + Prepare Ligands stages AND the Define Binding Site/Grid stage (the round's two lanes) — the ligand/prepare chrome and the DOCKSTRING pick, the auto-grid preview, the candidate cards — the live locale through the ``dockingLigands`` + ``dockingBindingSiteGrid`` branches"),
    (545, 340, 67, "the Docking Prepare Receptor stage — the paste lane, the structure labels, the format select — the live locale through the ``dockingReceptor`` branch"),
    (546, 341, 68, "the Docking Configure Engine + Run Docking stages — the spacing field, the campaign arias, the engine chrome — the live locale through the ``dockingEngineDock`` branch"),
    (547, 342, 69, "the Docking Inspect Poses + Analyze Interactions + Visualize + Export stages AND the MD Inspect stage (the round's two lanes) — the poses/interactions/figures/export chrome and the MD inspect prose — the live locale through the ``dockingResultsExport`` + ``mdInspect`` branches"),
    (548, 343, 70, "the MD Select Analysis stage — the analysis catalog chrome — the live locale through the ``mdSelectAnalysis`` branch"),
    (549, 344, 71, "the MD Load Topology/Trajectory stage — the three source chips, the synthetic generator's four suggested-value fields, the xvg window lane, the honest 422 MDAnalysis-wheel file note — the live locale through the ``mdLoadTopology`` branch"),
    (550, 345, 72, "the Generative Generate stage — the four method bodies, the twelve knob labels with schema-anchored explanations, the round-trip accounting template — the live locale through the ``generativeGenerate`` branch"),
    (551, 346, 73, "the Generative Configure Constraints/Objectives stage — the constraint/objective chrome — the live locale through the ``generativeConstraints`` branch"),
    (552, 347, 74, "the Generative Validate stage — the validation chrome — the live locale through the ``generativeValidate`` branch"),
    (553, 348, 75, "the PKPD Diagnostics stage — the diagnostics chrome — the live locale through the ``pkpdDiagnostics`` branch"),
    (554, 349, 76, "the PKPD Configure stage — the five model titles, the grid/initial-conc/dose labels, the Kp organ labels, the sensitivity block — the live locale through the ``pkpdConfigure`` branch"),
    (555, 350, 77, "the PKPD Fit stage — the population/sensitivity chrome, the effect-table labels, the honest p5/p95 envelope headers (the digit-keyed tableHeaderP5/P95 pinned raw) — the live locale through the ``pkpdFit`` branch"),
    (556, 351, 78, "the AMR Genomics stage — the organism catalog, the NCBI TaxID detail route, the seed note — the live locale through the ``amrGenomics`` branch"),
    (557, 352, 79, "the AMR ML stage — the ML-stage chrome — the live locale through the ``amrMl`` branch"),
    (558, 353, 80, "the AMR Organisms stage — the taxonomy catalog, the numeric-TaxID-first policy (the Persian word order splits the NCBI/TaxID token pair, each pinned Latin) — the live locale through the ``amrOrganisms`` branch"),
    (559, 354, 81, "the Visualization Variables stage — the six stat-kind notes as keyed lookups, the scalar labels, the report templates, the registered-dataset column bridge; the bins input gains the htmlFor/id association — the live locale through the ``vizVariables`` branch"),
    (560, 355, 82, "the Visualization Inspect stage — the inspect chrome — the live locale through the ``vizInspect`` branch"),
    (561, 356, 83, "the Visualization Compare stage — the compare chrome — the live locale through the ``vizCompare`` branch; the six other pages' bodies close whole: ALL ten shell-migrated workspaces' page-bodies now ride the live locale"),
]

lines = s.splitlines(keepends=True)
anchor = None
for i, l in enumerate(lines):
    if l.startswith(PRE):
        anchor = i
        break
assert anchor is not None, "the r531 addendum line not found"
block = "".join(B.format(r=r, n=n, f=f, t=t) for r, n, f, t in ADDENDA)
lines.insert(anchor, block)
P.write_text("".join(lines), encoding="utf-8")
print(f"inserted {len(ADDENDA)} addenda above line {anchor + 1}")
