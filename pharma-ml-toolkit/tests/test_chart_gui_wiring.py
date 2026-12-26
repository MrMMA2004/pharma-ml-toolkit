"""Source guard: every backend chart endpoint / figure family reaches the GUI.

The installable Windows desktop shell loads the React frontend in
``frontend/src``; this guard pins the chart-generation contract end to end
at the source level:

* the backend figure routes exist and dispatch the real ``viz`` engines;
* every docking ``DOCKING_FIGURE_FAMILIES`` literal and every AMR
  ``AMR_FIGURE_FAMILIES`` literal is consumed by a feature page (not only
  by the typed client);
* the two PK/PD visualization figure routes are called from the PK/PD
  page;
* the remaining visualization endpoints have live feature/component
  callers (no client-only "connected" rows).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / "src" / "pharmaml"
ROUTES = SRC / "api" / "routes"
VIZ = SRC / "viz"
FRONTEND = REPO / "frontend" / "src"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _families(path: Path, name: str) -> list[str]:
    text = _read(path)
    match = re.search(rf"{name}[^=]*=\s*\((.*?)\)", text, re.S)
    assert match is not None, f"{name} registry not found in {path.name}"
    return re.findall(r'"([a-z0-9-]+)"', match.group(1))


def test_docking_backend_families_and_engines_exist() -> None:
    families = _families(ROUTES / "docking.py", "DOCKING_FIGURE_FAMILIES")
    assert families == [
        "energy-distribution",
        "top-ligands",
        "consensus-ranking",
        "contact-map",
        "plif-heatmap",
        "receptor-atom-types",
        "poses-vs-control",
    ]
    engine = _read(VIZ / "docking_plots.py")
    for func in (
        "plot_energy_distribution",
        "plot_top_ligands",
        "plot_consensus_ranking",
        "plot_contact_map",
        "plot_plif_heatmap",
        "plot_receptor_atom_types",
        "plot_pose_scores_vs_control",
    ):
        assert f"def {func}(" in engine, f"docking engine lost {func}"


def test_every_docking_figure_family_is_called_by_the_page() -> None:
    page = _read(FRONTEND / "features" / "docking" / "DockingPage.tsx")
    assert "dockingApi.dockingFigure(" in page
    for family in _families(ROUTES / "docking.py", "DOCKING_FIGURE_FAMILIES"):
        assert f'"{family}"' in page, (
            f"docking figure family {family!r} has no GUI callsite"
        )


def test_amr_backend_families_and_engines_exist() -> None:
    families = _families(ROUTES / "amr.py", "AMR_FIGURE_FAMILIES")
    assert families == [
        "ast-heatmap",
        "mic-distribution",
        "antibiogram-stacked",
        "resistance-prevalence",
        "surveillance-trend",
        "genome-qc",
        "amr-ml-roc",
        "gene-phenotype-concordance",
    ]
    engine = _read(VIZ / "amr_plots.py")
    for func in (
        "plot_ast_sir_heatmap",
        "plot_mic_distribution",
        "plot_antibiogram_stacked",
        "plot_resistance_prevalence",
        "plot_surveillance_trend",
        "plot_genome_qc",
        "plot_amr_ml_roc",
        "plot_gene_phenotype_concordance",
    ):
        assert f"def {func}(" in engine, f"AMR engine lost {func}"


def test_every_amr_figure_family_is_called_by_the_page() -> None:
    page = _read(FRONTEND / "features" / "bacteriology" / "BacteriologyPage.tsx")
    assert ".amrFigure(" in page
    for family in _families(ROUTES / "amr.py", "AMR_FIGURE_FAMILIES"):
        assert f'"{family}"' in page, (
            f"AMR figure family {family!r} has no GUI callsite"
        )


def test_pkpd_backend_visualization_routes_have_gui_callsites() -> None:
    route = _read(ROUTES / "visualization.py")
    assert '@router.post("/concentration-profile")' in route
    assert '@router.post("/dose-accumulation")' in route
    assert "plot_concentration_profile(" in route
    assert "plot_dose_accumulation(" in route

    page = _read(FRONTEND / "features" / "pkpd" / "PKPDPage.tsx")
    assert "vizApi.concentrationProfile(" in page, (
        "POST /visualization/concentration-profile has no GUI callsite"
    )
    assert "vizApi.doseAccumulation(" in page, (
        "POST /visualization/dose-accumulation has no GUI callsite"
    )


def test_visualization_endpoints_have_live_feature_callers() -> None:
    """No endpoint may be 'connected' only because the typed client exists."""
    sources = []
    for base in (FRONTEND / "features", FRONTEND / "components"):
        for path in base.rglob("*.tsx"):
            if "__tests__" in path.parts:
                continue
            sources.append(_read(path))
    frontend = "\n".join(sources)

    for method in (
        "stat",
        "chem",
        "concentrationProfile",
        "doseAccumulation",
        "interactive",
        "exportTable",
        "report",
    ):
        assert f"vizApi.{method}(" in frontend, (
            f"vizApi.{method} has no feature/component callsite"
        )
    # the md-series route is called through the MD workspace client
    assert "mdApi.mdSeries(" in frontend, (
        "POST /visualization/md-series has no feature/component callsite"
    )


def test_multiobjective_pareto_chart_is_rendered_in_the_gui() -> None:
    page = _read(FRONTEND / "features" / "ml" / "MultiobjectiveLane.tsx")
    assert "mooStrings.paretoChartTitleTemplate" in page
    assert "moResult.front.map(" in page
    # the backend engine remains the source study's own plot function
    assert "def plot_study_pareto(" in _read(VIZ / "multiobjective_plots.py")


def test_new_figure_routes_exist_in_backend() -> None:
    ml = _read(ROUTES / "ml.py")
    unsup = _read(ROUTES / "unsupervised.py")
    md = _read(ROUTES / "md.py")
    gen = _read(ROUTES / "generative.py")
    assert '@router.post("/figure")' in ml
    assert '@router.post("/figure")' in unsup
    assert '@router.post("/correlation")' in md
    assert '@router.post("/figure")' in gen
    for func in (
        "plot_optimization_history",
        "plot_slice",
        "plot_parallel_coordinate",
        "plot_param_importances",
        "plot_edf",
        "plot_timeline",
        "plot_intermediate_values",
        "plot_decision_curve",
        "plot_subgroup_performance",
        "plot_feature_importance",
        "plot_permutation_importance",
        "plot_shap_waterfall",
        "plot_shap_dependence",
        "plot_shap_heatmap",
        "plot_shap_force",
        "plot_shap_group_difference",
        "plot_permutation_heatmap",
        "plot_signed_correlations",
        "plot_correlation_heatmap",
    ):
        assert func in ml, f"ml route lost {func}"
    for func in (
        "plot_pca_variance",
        "plot_kmeans_diagnostics",
        "plot_gmm_selection",
        "plot_kde_density",
        "plot_manifold_embedding",
        "plot_hexbin_density",
    ):
        assert func in unsup, f"unsupervised route lost {func}"
    assert "plot_md_correlation" in md
    for func in (
        "plot_operator_trajectory",
        "plot_pareto_front",
        "plot_rl_introspection",
        "plot_mcts_introspection",
        "plot_sa_distribution",
    ):
        assert func in gen, f"generative route lost {func}"


def test_new_figure_routes_have_gui_callsites() -> None:
    sources = []
    for base in (FRONTEND / "features", FRONTEND / "components"):
        for path in base.rglob("*.tsx"):
            if "__tests__" in path.parts:
                continue
            sources.append(_read(path))
    frontend = "\n".join(sources)
    for callsite in (
        "mlApi.figure(",
        "unsupervisedApi.figure(",
        "mdApi.mdCorrelation(",
        "generativeApi.figure(",
    ):
        assert callsite in frontend, f"{callsite} has no feature/component callsite"
    dl_page = _read(FRONTEND / "features" / "dl" / "DLPage.tsx")
    ml_page = _read(FRONTEND / "features" / "ml" / "MLPage.tsx")
    # r765 addendum-3: the TrainEvaluateLane extraction (d406b51a) moved the
    # eval-family wiring out of MLPage.tsx -- this pin re-points at the lane
    # module per the r765 stale-source-pin precedent (test_frontend_split_
    # strategy.py was the first of the class).
    ml_train_eval = _read(FRONTEND / "features" / "ml" / "TrainEvaluateLane.tsx")
    explain = _read(FRONTEND / "features" / "ml" / "ResultExplainabilityLane.tsx")
    unsup = _read(FRONTEND / "features" / "ml" / "UnsupervisedLearningLane.tsx")
    md_page = _read(FRONTEND / "features" / "md" / "MDPage.tsx")
    gen_page = _read(FRONTEND / "features" / "generative" / "GenerativePage.tsx")
    for family in (
        '"hpo-history"',
        '"hpo-slice"',
        '"hpo-parallel-coordinate"',
        '"hpo-param-importances"',
        '"hpo-edf"',
        '"hpo-timeline"',
        '"hpo-intermediate-values"',
    ):
        assert family in dl_page, f"HPO family {family} has no DL callsite"
    for family in ('"decision-curve"', '"subgroup-performance"'):
        assert family in ml_train_eval, f"eval family {family} has no ML callsite"
    for family in (
        '"feature-importance"',
        '"shap-waterfall"',
        '"correlation-heatmap"',
    ):
        assert family in explain, f"SHAP family {family} has no explainability callsite"
    assert '"pca-variance"' in unsup
    assert '"hexbin-density"' in unsup
    assert "mdApi.mdCorrelation(" in md_page
    for family in (
        '"operator-trajectory"',
        '"rl-introspection"',
        '"mcts-introspection"',
        '"sa-distribution"',
    ):
        assert family in gen_page, f"generative family {family} has no callsite"
