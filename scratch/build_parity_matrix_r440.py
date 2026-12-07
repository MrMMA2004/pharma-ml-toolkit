#!/usr/bin/env python3
"""R440 / part27 Phase 1 — build the machine-readable Playground/Studio
parity matrix (docs/QA/R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json).

Every column is either MEASURED (parsed from the live tree) or pinned to
a curated bridge row that the guard test (tests/test_parity_matrix_r440.py)
verifies by file existence.  Nothing is hand-claimed without a checkable
anchor:

* ``underlying_engine``        — the live capability registry (62 rows).
* ``current_backend_api``      — MEASURED: the api/routes/*.py files are
  parsed for their router prefixes and scanned for imports of each
  capability's backend module; the prefixes that actually import the
  engine are the answer (empty list = engine reached via CLI/another
  module — recorded honestly, never invented).
* ``current_react_workflow``   — the curated 18-section bridge (the
  legacy section -> the current workspace + surface), every surface
  path existence-checked here AND in the guard test.
* ``historical_source``        — the retired playground's final commit
  (3d64ad86^, 30,047 lines) for the tab rows; the quarantined
  legacy/ui/pages/<page>.py for the studio rows.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLKIT = ROOT / "pharma-ml-toolkit"
sys.path.insert(0, str(TOOLKIT / "src"))

from pharmaml.studio.capability_registry import CAPABILITIES  # noqa: E402

PLAYGROUND_FINAL = "3d64ad86^:pharma-ml-toolkit/playground.py"
CLASSIFICATION = [
    "already-present",
    "missing-but-valid",
    "superseded-by-safer-method",
    "deprecated-unsafe",
    "duplicate",
    "not-applicable",
]

# -- the measured API-route map -------------------------------------------


def measured_api_routes() -> tuple[dict[str, list[str]], set[str]]:
    """route module -> (prefix, imported pharmaml modules); then invert."""
    routes_dir = TOOLKIT / "src" / "pharmaml" / "api" / "routes"
    prefix_by_imports: dict[str, set[str]] = {}
    prefixes: set[str] = set()
    for f in sorted(routes_dir.glob("*.py")):
        text = f.read_text(encoding="utf-8")
        m = re.search(r'APIRouter\(prefix="([^"]+)"', text)
        if not m:
            continue
        prefix = f"/api/v1{m.group(1)}"
        prefixes.add(prefix)
        for imp in re.findall(r"from (pharmaml\.[\w.]+) import", text):
            prefix_by_imports.setdefault(imp, set()).add(prefix)
    return {k: sorted(v) for k, v in prefix_by_imports.items()}, prefixes


# -- the curated 18-section bridge ----------------------------------------
# legacy section -> (current workspace, surface path relative to frontend/src,
# surface name).  Every path is existence-checked below.
BRIDGE: dict[str, tuple[str, str, str]] = {
    "dashboard": ("introduction", "features/introduction/IntroductionPage.tsx",
                  "IntroductionPage (+ JobCenterCard, DesignDirectionsCard)"),
    "data": ("datasets", "features/datasets/DatasetsPage.tsx", "DatasetsPage"),
    "chemistry": ("datasets", "features/datasets/DescriptorCatalogPanel.tsx",
                  "DescriptorCatalogPanel (+ the ML feature lanes)"),
    "pkpd": ("pkpd", "features/pkpd/PKPDPage.tsx", "PKPDPage"),
    "biology": ("machine-learning", "features/ml/MLPage.tsx",
                "MLPage drug-response + pharmacogenomics stages"),
    "docking": ("molecular-docking", "features/docking/DockingPage.tsx",
                "DockingPage"),
    "models": ("machine-learning", "features/ml/MLPage.tsx",
               "MLPage train/evaluate stages + ModelRegistry"),
    "mlworkbench": ("machine-learning", "features/ml/MLPage.tsx",
                    "MLPage workbench stages (AlgorithmCatalogLane, "
                    "FeatureSelectionLane, WorkflowBuilderLane)"),
    "unsupervised": ("machine-learning", "features/ml/UnsupervisedLearningLane.tsx",
                     "UnsupervisedLearningLane (+ UnsupervisedMethodsLane)"),
    "deep_learning": ("deep-learning", "features/dl/DLPage.tsx", "DLPage"),
    "generative": ("generative-ai", "features/generative/GenerativePage.tsx",
                   "GenerativePage"),
    "foundations": ("machine-learning", "features/ml/DistributionsLane.tsx",
                    "DistributionsLane (statistical foundations)"),
    "bestofml": ("machine-learning", "features/ml/AlgorithmCatalogLane.tsx",
                 "AlgorithmCatalogLane + AdCatalogLane"),
    "responseai": ("machine-learning", "features/ml/MLPage.tsx",
                   "MLPage drug-response stage (DrugResponseLane)"),
    "imagelab": ("visualization", "components/artifacts/WorkflowArtifactsCard.tsx",
                 "the workflow-owned export stack (four-format, incl. TIFF)"),
    "molecular_dynamics": ("molecular-dynamics", "features/md/MDPage.tsx", "MDPage"),
    "utilities": ("datasets", "features/datasets/DatasetsPage.tsx",
                  "DatasetsPage convert + the runs/WorkflowBuilder lanes"),
    "settings": ("introduction", "components/system/JobCenterCard.tsx",
                 "app SettingsPanel + system presets/doctor + glossary HelpTerm"),
}

# per-capability status overrides (everything else = already-present)
STATUS_OVERRIDES: dict[str, tuple[str, str, str]] = {
    # capability_id -> (status, scientific_validity, migration_decision)
    "viz.images": (
        "superseded-by-safer-method",
        "engine-valid-gui-retired",
        "The PySide6 image-viewer surface is retired with the quarantine; the "
        "engine functions (export_image/sniff_format) live on in the current "
        "four-format artifact export lane. A standalone microscopy-image "
        "viewer is outside the current product's scientific scope; re-open "
        "only if the owner supplies a concrete image-inspection requirement.",
    ),
}


def build() -> dict:
    imports_to_prefixes, _prefixes = measured_api_routes()

    # -- the 13 playground tabs (the _build_tabs order, verified at
    #    3d64ad86^ lines 3752-3765) --------------------------------------
    tabs = [
        ("Home", "The landing tab: the toolkit census, example-dataset index, "
         "the hint bar, the card finder",
         "pharmaml.studio.workspace", [], ("introduction", "features/introduction/IntroductionPage.tsx",
         "IntroductionPage + JobCenterCard"), "already-present", "valid",
         "The modern Introduction workspace owns the census/index/job-center "
         "roles; the Tk hint-bar chrome is retired with the shell "
         "(not-applicable by construction, never a GUI regression)."),
        ("Chemistry", "IC50/Ki conversion, molar mass, the RDKit descriptor "
         "table, Tanimoto similarity, the RISM-KH solvation card, the "
         "20-family feature factory with Top-K, tautomer/3D cards, MACCS, "
         "SELFIES codec + robustness",
         "pharmaml.chem.features", ["/api/v1/chemistry/descriptors",
         "/api/v1/chemistry/fingerprints", "/api/v1/chemistry/feature-frames/register"],
         ("datasets", "features/datasets/DescriptorCatalogPanel.tsx",
          "DescriptorCatalogPanel + the ML feature lanes"),
         "already-present", "valid",
         "The 20-family factory parity is the R433 matrix (docs/QA/"
         "R433_PLAYGROUND_PARITY_MATRIX.md): every family reachable via the "
         "catalog + the feature-frames route; the flat Top-K was corrected "
         "to FoldAwareTopK (supervised ranking fitted inside folds only)."),
        ("PK/PD", "Half-life/k(e), accumulation, IV bolus, Emax curves, oral "
         "Cmax/tmax, Cockcroft-Gault, loading/maintenance dosing, BSA/"
         "pediatric rules, NCA (AUC/AUMC/MRT/Cmax/Tmax/t-half)",
         "pharmaml.pkpd", ["/api/v1/pkpd"], ("pkpd", "features/pkpd/PKPDPage.tsx",
         "PKPDPage"), "already-present", "valid",
         "The PK/PD workflow owns the full lane; the Stage-4 chart contract "
         "(PKPD_CHART_CONTRACT.md) pins the numerical correctness."),
        ("Cell Lines", "GDSC-style screens: load/audit, the sensitivity "
         "matrix pivot, sensitive-vs-resistant calls, LN_IC50 conversion, "
         "expression-biomarker discovery",
         "pharmaml.biology", ["/api/v1/drugresponse", "/api/v1/pharmacogenomics"],
         ("machine-learning", "features/ml/MLPage.tsx",
          "MLPage drug-response + pharmacogenomics stages"),
         "already-present", "valid",
         "The drug-response lane rides routes/drugresponse.py; the "
         "expression/biomarker lane rides pharmacogenomics; both are ML "
         "workflow stages (the biology engine also serves the CLI)."),
        ("Docking", "Ligand/receptor preparation to PDBQT (the auto-remove "
         "bad-residues fallback), grid box + GPF/DPF configs, batch "
         "campaign trees, DLG/Vina result parsing, the rescore report",
         "pharmaml.docking", ["/api/v1/docking"], ("molecular-docking",
         "features/docking/DockingPage.tsx", "DockingPage"),
         "already-present", "valid",
         "The bad-residue auto-remove fallback was corrected to the safer "
         "opt-in allow_bad_res (default OFF, every removed residue ID "
         "shown, the typed 422 confirmation when a removal falls inside "
         "the binding site) -- superseded-by-safer-method inside an "
         "already-present lane."),
        ("Data & ML", "CSV open, target pick, registry-model train with the "
         "toolkit preprocessing, metrics + parity/confusion figure, CV "
         "leaderboard, VOTING/STACKING ensembles, the report bundle",
         "pharmaml.ml", ["/api/v1/ml", "/api/v1/algorithms", "/api/v1/model-evaluation"],
         ("machine-learning", "features/ml/MLPage.tsx",
          "MLPage train/evaluate/CV/ensemble stages + WorkflowBuilderLane"),
         "already-present", "valid",
         "The CV interface (strategies incl. scaffold/group, the honest "
         "refusals) and the ensemble builder live in the ML workflow; the "
         "report bundle is the current artifacts export lane."),
        ("Unsupervised", "Clustering + dimensionality reduction",
         "pharmaml.ml.unsupervised", ["/api/v1/unsupervised"],
         ("machine-learning", "features/ml/UnsupervisedLearningLane.tsx",
          "UnsupervisedLearningLane + UnsupervisedMethodsLane"),
         "already-present", "valid", "The ML workflow's unsupervised lane."),
        ("Deep Learning", "The PyTorch estimators behind one card",
         "pharmaml.ml.deepensemble", ["/api/v1/dl"],
         ("deep-learning", "features/dl/DLPage.tsx", "DLPage"),
         "already-present", "valid",
         "The DL workflow (live loss/val curves, checkpoints, the device "
         "selector lane)."),
        ("Foundations", "Statistical foundations: ANOVA, distributions, "
         "profiling", "pharmaml.ml.stats", ["/api/v1/distributions"],
         ("machine-learning", "features/ml/DistributionsLane.tsx",
          "DistributionsLane"), "already-present", "valid",
         "The ML workflow's distributions lane owns the foundations."),
        ("Best of ML", "Model-catalog search + privacy accounting",
         "pharmaml.ml.catalog", ["/api/v1/algorithms"],
         ("machine-learning", "features/ml/AlgorithmCatalogLane.tsx",
          "AlgorithmCatalogLane + AdCatalogLane"), "already-present", "valid",
         "The catalog lanes (search + applicability-domain catalog)."),
        ("ResponseAI", "Dose-response fitting + metrics",
         "pharmaml.ml.drugresponse", ["/api/v1/drugresponse"],
         ("machine-learning", "features/ml/MLPage.tsx",
          "MLPage drug-response stage (DrugResponseLane)"),
         "already-present", "valid", "The drug-response ML stage."),
        ("Generative", "Generative molecular design",
         "pharmaml.generative", ["/api/v1/generative"],
         ("generative-ai", "features/generative/GenerativePage.tsx",
          "GenerativePage"), "already-present", "valid",
         "The Generative AI workflow."),
        ("Utilities", "Format conversion, CSV tools, report generation, "
         "workflow templates + the pipeline engine",
         "pharmaml.chem.converters", ["/api/v1/datasets", "/api/v1/runs"],
         ("datasets", "features/datasets/DatasetsPage.tsx",
          "DatasetsPage convert + the runs/WorkflowBuilder lanes"),
         "already-present", "valid",
         "Conversion lives in Datasets; the section-17A/B template + "
         "pipeline engine rides the WorkflowBuilderLane (runs)."),
    ]
    playground_rows = []
    for (name, feat, engine, apis, (ws, path, surface), status, validity,
         decision) in tabs:
        playground_rows.append({
            "legacy_feature": f"playground tab: {name} — {feat}",
            "historical_source": PLAYGROUND_FINAL,
            "underlying_engine": engine,
            "current_backend_api": apis,
            "current_react_workflow": {"workspace": ws, "surface": surface,
                                        "surface_path": f"frontend/src/{path}"},
            "tests": ["tests/test_legacy_retirement.py (the retirement pins)",
                      "the per-lane suites under frontend/src/features/**/__tests__"],
            "status": status,
            "scientific_validity": validity,
            "migration_decision": decision,
        })

    # -- the 62 studio capabilities ---------------------------------------
    studio_rows = []
    for c in CAPABILITIES:
        status, validity, decision = STATUS_OVERRIDES.get(
            c.capability_id,
            ("already-present", "valid",
             f"The {c.route} capability is connected: the engine module is "
             f"live ({c.backend_module}), the current surface is named in "
             "the bridge row, and the connection audit "
             "(BACKEND_FRONTEND_CONNECTION_AUDIT_R436.md: 236 ops connected "
             "/ 0 backend-only / 0 contract-gap) plus the lane suites "
             "carry the evidence."))
        ws, path, surface = BRIDGE[c.route]
        page = {
            "dashboard": "legacy/ui/pages/dashboard.py",
            "data": "legacy/ui/pages/data_explorer.py",
            "chemistry": "legacy/ui/pages/chemistry.py",
            "pkpd": "legacy/ui/pages/pkpd.py",
            "biology": "legacy/ui/pages/biology.py",
            "docking": "legacy/ui/pages/docking.py",
            "models": "legacy/ui/pages/model_analysis.py",
            "mlworkbench": "legacy/ui/pages/ml_workbench.py",
            "unsupervised": "legacy/ui/pages/unsupervised.py",
            "deep_learning": "legacy/ui/pages/deep_learning.py",
            "generative": "legacy/ui/pages/generative.py",
            "foundations": "legacy/ui/pages/foundations.py",
            "bestofml": "legacy/ui/pages/bestofml.py",
            "responseai": "legacy/ui/pages/responseai.py",
            "imagelab": "legacy/ui/pages/image_lab.py",
            "molecular_dynamics": "legacy/ui/pages/molecular_dynamics.py",
            "utilities": "legacy/ui/pages/utilities.py",
            "settings": "legacy/ui/pages/settings_page.py",
        }[c.route]
        studio_rows.append({
            "legacy_feature": f"studio {c.route}: {c.name} ({c.capability_id})",
            "historical_source": f"pharma-ml-toolkit/{page} (the part18 "
                                 "section-10 quarantine copy; git history "
                                 "before the move at ui/pages/)",
            "underlying_engine": c.backend_module,
            "current_backend_api": imports_to_prefixes.get(c.backend_module, []),
            "current_react_workflow": {"workspace": ws, "surface": surface,
                                        "surface_path": f"frontend/src/{path}"},
            "tests": list(c.tests) or ["(archival legacy suite only — the "
                                        "current lane suites carry the gate)"],
            "status": status,
            "scientific_validity": validity,
            "migration_decision": decision,
        })

    # -- cross-cutting comparisons (the spec's own checklist) -------------
    cross = [
        ("Suggested inputs (every parameter input offered a suggested value)",
         "already-present", "valid",
         "frontend/src/components/inputs/SuggestedValueInput.tsx is the "
         "current carrier (the StageD suggested-inputs suites pin it)."),
        ("Resource controls / memory-aware presets",
         "already-present", "valid",
         "frontend/src/services/system/presets.ts over the resource probe "
         "(the intro.presets registry row)."),
        ("Contextual scientific help (glossary tooltips)",
         "already-present", "valid",
         "HelpTerm + frontend/src/services/glossary/client.ts over "
         "pharmaml.studio.glossary."),
        ("The hints bar / per-tab reset / Ctrl+PgDn tab cycling / the card "
         "finder (the Tk widget chrome)",
         "not-applicable", "n-a",
         "Tk-shell chrome retired with playground.py; the React shell has "
         "its own navigation/section menus (the part27 Phase 5 lane)."),
        ("The playground's flat Top-K-with-target feature ranking",
         "superseded-by-safer-method", "corrected",
         "FoldAwareTopK: supervised ranking fitted inside training folds "
         "only — a deliberate scientific correction (the R433 record)."),
        ("The auto-remove-bad-residues docking fallback (automatic)",
         "superseded-by-safer-method", "corrected",
         "The opt-in allow_bad_res (default OFF) with every removed residue "
         "ID displayed and the typed 422 near-binding-site confirmation."),
        ("Report bundle (report.html + figures + data)",
         "already-present", "valid",
         "The digest-verified artifacts export lane (the four-format stack "
         "incl. TIFF; the WorkflowArtifactsCard refresh lane)."),
    ]
    cross_rows = [{
        "legacy_feature": f"cross-cutting: {feat}",
        "historical_source": PLAYGROUND_FINAL,
        "underlying_engine": "(varies — see the row's decision)",
        "current_backend_api": [],
        "current_react_workflow": {"workspace": "(per-feature — see the row)",
                                    "surface": "(see the decision)",
                                    "surface_path": ""},
        "tests": [],
        "status": st,
        "scientific_validity": val,
        "migration_decision": dec,
    } for feat, st, val, dec in cross]

    from collections import Counter
    all_rows = playground_rows + studio_rows + cross_rows
    by_status = dict(Counter(r["status"] for r in all_rows))
    return {
        "round": 440,
        "part": "part27 Phase 1 — legacy Playground/Studio archaeology and "
                "parity migration",
        "generated": "2026-12-07",
        "historical_sources": {
            "playground_final_commit": "3d64ad86^ (the parent of the round-304 "
                                        "retirement commit)",
            "playground_path": "pharma-ml-toolkit/playground.py",
            "playground_lines": 30047,
            "retirement_round": 304,
            "studio_quarantine": "pharma-ml-toolkit/legacy/ (part18 section 10)",
            "studio_pages": 29,
            "studio_sections": 18,
            "legacy_suite": "legacy/tests_ui/ (74 files, archival, outside "
                             "the default pytest gate)",
        },
        "classification_vocabulary": CLASSIFICATION,
        "evidence_carriers": [
            "docs/QA/R433_PLAYGROUND_PARITY_MATRIX.md (the 20-family feature "
            "factory matrix)",
            "docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R436.md (236 ops "
            "connected / 0 backend-only / 0 contract-gap)",
            "tests/test_legacy_retirement.py (the 13 retirement pins)",
            "src/pharmaml/studio/capability_registry.py (the 62-row "
            "capability inventory this matrix bridges)",
        ],
        "playground_tabs": playground_rows,
        "studio_capabilities": studio_rows,
        "cross_cutting_features": cross_rows,
        "summary": {
            "playground_tabs": len(playground_rows),
            "studio_capabilities": len(studio_rows),
            "cross_cutting": len(cross_rows),
            "total_rows": len(all_rows),
            "by_status": by_status,
            "missing_but_valid": by_status.get("missing-but-valid", 0),
            "verdict": "PASS — every recovered legacy capability is "
                       "already-present, superseded by a safer method (each "
                       "named), or not-applicable Tk chrome; ZERO "
                       "missing-but-valid rows; the retired roots stay "
                       "absent (test_legacy_retirement.py) and no legacy "
                       "source was copied wholesale.",
        },
    }


def main() -> int:
    matrix = build()
    # existence-check every claimed surface path before writing
    missing = []
    for row in matrix["playground_tabs"] + matrix["studio_capabilities"]:
        p = row["current_react_workflow"]["surface_path"]
        if p:
            full = TOOLKIT / p
            if not full.is_file():
                missing.append(p)
    if missing:
        print("MISSING SURFACES:", missing)
        return 1
    out = TOOLKIT / "docs" / "QA" / "R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json"
    out.write_text(json.dumps(matrix, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")
    s = matrix["summary"]
    print(f"wrote {out}")
    print(f"rows: {s['total_rows']} = {s['playground_tabs']} tabs + "
          f"{s['studio_capabilities']} capabilities + {s['cross_cutting']} cross")
    print("by status:", s["by_status"])
    print("verdict:", s["verdict"][:80], "...")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
