"""Visual output for every PharmaML domain — plots, tables, HTML reports.

One import gives you the full "results in various visual formats"
layer for **all** toolkit codes:

* ML            — :func:`plot_confusion_matrix` (legacy PNG),
                  :func:`plot_roc_curves` (legacy per-class ROC),
                  :func:`plot_predicted_vs_actual` (legacy parity
                  scatter), plus new :func:`plot_residuals`,
                  :func:`plot_model_comparison`,
                  :func:`plot_class_distribution`,
                  :func:`plot_feature_importance`,
                  :func:`plot_cv_scores`,
                  :func:`plot_calibration_curve` (reliability diagram
                  + Brier score), :func:`plot_learning_curve`
                  (data-size vs CV score),
                  :func:`plot_applicability_domain` (the uploaded AD
                  workflow's combined reliability figure — training
                  distance density + distance-vs-prediction scatter);
* pharmaceutics — :func:`plot_concentration_profile` (linear + semi-log
                  with shaded AUC), :func:`plot_dose_accumulation`
                  (steady-state envelope);
* chemistry     — :func:`plot_descriptor_distributions`,
                  :func:`plot_similarity_heatmap`,
                  :func:`plot_table_comparison` (the figure twin of
                  the ligand-set reconciliation utilities);
* docking       — :func:`plot_energy_distribution`,
                  :func:`plot_top_ligands`,
                  :func:`plot_consensus_ranking` (the figure twin of
                  the explainable consensus leaderboard),
                  :func:`plot_receptor_atom_types`;
* multi-objective ML — :func:`plot_study_pareto` (full-objective front);
* molecular dynamics — :func:`plot_md_series` (metric traces),
                  :func:`plot_md_correlation` (aligned metric heatmap);
* generative    — :func:`plot_operator_trajectory` (the adaptive GA's
                  operator mix per generation — the "GA that learns"
                  learning curve, synced with the score trajectory every
                  run already carries in ``history``),
                  :func:`plot_pareto_front` (a MultiObjective run's
                  trade-off scatter: dominated points muted, the
                  non-dominated front highlighted) and
                  :func:`plot_rl_introspection` (an RL run's prior-drift
                  story: agent-vs-prior log-probabilities, the squared
                  drift the anchor penalises, and the exploration
                  entropy — four panels over ``history``) and
                  :func:`plot_sa_distribution` (a generation run's raw
                  Ertl SA-score histogram with the drug-like band
                  shaded — part3 section 24.3);
* molecular
  dynamics      — :func:`plot_md_series` (a parsed GROMACS metric as a
                  line chart with a mean reference line and the uploaded
                  pipeline's centered moving average as an explicit
                  overlay, styled by the ten-metric classifier) and
                  :func:`plot_md_correlation` (the cross-metric Pearson
                  heatmap over a ligand's ``{name: XvgSeries}`` mapping,
                  computed by the pipeline's own min-length-aligned
                  :func:`pharmaml.md.study.metric_correlations` — the
                  Python twins of the web Molecular-Dynamics tab);
* everywhere    — :class:`HTMLReport` (self-contained report with
                  embedded figures), :func:`export_table`
                  (csv/tsv/markdown/json/html), :func:`save_pdf_report`
                  (multi-page PDF document — the legacy scripts' only
                  report format), :func:`export_docx` (Word tables),
                  :func:`save_visual_bundle`, and the Part-3 §17
                  first-class image-export surface:
                  :func:`export_image` / :func:`export_matrix` /
                  :func:`export_figure` (PNG/TIFF/JPEG — 16-bit
                  TIFFs, multi-page stacks, JPEG quality, validated
                  writes) plus :class:`ExportManager` and
                  :func:`sniff_format`/ :func:`validate_export`
                  (magic-byte honesty checks).

matplotlib stays optional: importing this package never needs it —
only *calling* a plotting function does (clear
:class:`~pharmaml.exceptions.DependencyError` with the
``python -m pip install -e '.[reports]'`` hint).  Figures render through the
headless ``Agg`` backend, so servers and CI containers are safe.

Example
-------
>>> from pharmaml.viz import plot_confusion_matrix, save_figure   # doctest: +SKIP
>>> fig = plot_confusion_matrix(report)        # ClassificationReport  # doctest: +SKIP
>>> save_figure(fig, "confusion.png")          # png/svg/pdf            # doctest: +SKIP
"""

# part29 Phase H - the lazy module surface (PEP 562), the pharmaml.ml
# conversion sibling: the 11 eager plot-module imports this __init__
# carried pulled matplotlib + pandas + the whole figure stack into EVERY
# `import pharmaml.viz.X` (the measured 766 ms). The names resolve on
# first attribute access now; each plot module loads its OWN deps on
# demand (the plot modules themselves import lazily - verified: the
# amr_plots module pulls only stdlib + exceptions at import).

from __future__ import annotations

import importlib

#: exported name -> (submodule, inner name). The lazy surface map.
_LAZY_EXPORTS: dict[str, tuple[str, str]] = {
    "EXPORT_EXTENSIONS": ("pharmaml.viz.export", "EXPORT_EXTENSIONS"),
    "EXPORT_FILTERS": ("pharmaml.viz.export", "EXPORT_FILTERS"),
    "ExportFormat": ("pharmaml.viz.export", "ExportFormat"),
    "ExportManager": ("pharmaml.viz.export", "ExportManager"),
    "ExportResult": ("pharmaml.viz.export", "ExportResult"),
    "HTMLReport": ("pharmaml.viz.report", "HTMLReport"),
    "ImageExportOptions": ("pharmaml.viz.export", "ImageExportOptions"),
    "PALETTE": ("pharmaml.viz._compat", "PALETTE"),
    "PDF_THEMES": ("pharmaml.viz.report", "PDF_THEMES"),
    "PLOT_FORMATS": ("pharmaml.viz._compat", "PLOT_FORMATS"),
    "PoseControlStats": ("pharmaml.viz.docking_plots", "PoseControlStats"),
    "REPORT_THEMES": ("pharmaml.viz.report", "REPORT_THEMES"),
    "TABLE_FORMATS": ("pharmaml.viz.report", "TABLE_FORMATS"),
    "TIFF_COMPRESSIONS": ("pharmaml.viz.export", "TIFF_COMPRESSIONS"),
    "amr_ml_roc_stats": ("pharmaml.viz.amr_plots", "amr_ml_roc_stats"),
    "antibiogram_stack_stats": ("pharmaml.viz.amr_plots", "antibiogram_stack_stats"),
    "ast_sir_matrix": ("pharmaml.viz.amr_plots", "ast_sir_matrix"),
    "close_figure": ("pharmaml.viz._compat", "close_figure"),
    "export_docx": ("pharmaml.viz.report", "export_docx"),
    "export_figure": ("pharmaml.viz.export", "export_figure"),
    "export_image": ("pharmaml.viz.export", "export_image"),
    "export_matrix": ("pharmaml.viz.export", "export_matrix"),
    "export_table": ("pharmaml.viz.report", "export_table"),
    "figure_to_base64": ("pharmaml.viz._compat", "figure_to_base64"),
    "gene_phenotype_concordance_stats": ("pharmaml.viz.amr_plots", "gene_phenotype_concordance_stats"),
    "genome_qc_stats": ("pharmaml.viz.amr_plots", "genome_qc_stats"),
    "get_pyplot": ("pharmaml.viz._compat", "get_pyplot"),
    "metrics_to_dataframe": ("pharmaml.viz.report", "metrics_to_dataframe"),
    "mic_distribution_stats": ("pharmaml.viz.amr_plots", "mic_distribution_stats"),
    "new_figure": ("pharmaml.viz._compat", "new_figure"),
    "parse_score_rows": ("pharmaml.viz.amr_plots", "parse_score_rows"),
    "parse_surveillance_rows": ("pharmaml.viz.amr_plots", "parse_surveillance_rows"),
    "plot_amr_ml_roc": ("pharmaml.viz.amr_plots", "plot_amr_ml_roc"),
    "plot_antibiogram_stacked": ("pharmaml.viz.amr_plots", "plot_antibiogram_stacked"),
    "plot_applicability_domain": ("pharmaml.viz.ml_plots", "plot_applicability_domain"),
    "plot_ast_sir_heatmap": ("pharmaml.viz.amr_plots", "plot_ast_sir_heatmap"),
    "plot_calibration_curve": ("pharmaml.viz.ml_plots", "plot_calibration_curve"),
    "plot_class_distribution": ("pharmaml.viz.ml_plots", "plot_class_distribution"),
    "plot_concentration_profile": ("pharmaml.viz.pharma_plots", "plot_concentration_profile"),
    "plot_confusion_matrix": ("pharmaml.viz.ml_plots", "plot_confusion_matrix"),
    "plot_consensus_ranking": ("pharmaml.viz.docking_plots", "plot_consensus_ranking"),
    "plot_contact_map": ("pharmaml.viz.docking_plots", "plot_contact_map"),
    "plot_correlation_heatmap": ("pharmaml.viz.ml_plots", "plot_correlation_heatmap"),
    "plot_cv_scores": ("pharmaml.viz.ml_plots", "plot_cv_scores"),
    "plot_descriptor_distributions": ("pharmaml.viz.chem_plots", "plot_descriptor_distributions"),
    "plot_dose_accumulation": ("pharmaml.viz.pharma_plots", "plot_dose_accumulation"),
    "plot_edf": ("pharmaml.viz.ml_plots", "plot_edf"),
    "plot_energy_distribution": ("pharmaml.viz.docking_plots", "plot_energy_distribution"),
    "plot_feature_importance": ("pharmaml.viz.ml_plots", "plot_feature_importance"),
    "plot_gene_phenotype_concordance": ("pharmaml.viz.amr_plots", "plot_gene_phenotype_concordance"),
    "plot_genome_qc": ("pharmaml.viz.amr_plots", "plot_genome_qc"),
    "plot_gmm_selection": ("pharmaml.viz.ml_plots", "plot_gmm_selection"),
    "plot_gp_uncertainty": ("pharmaml.viz.ml_plots", "plot_gp_uncertainty"),
    "plot_hexbin_density": ("pharmaml.viz.ml_plots", "plot_hexbin_density"),
    "plot_intermediate_values": ("pharmaml.viz.ml_plots", "plot_intermediate_values"),
    "plot_kde_density": ("pharmaml.viz.ml_plots", "plot_kde_density"),
    "plot_kmeans_diagnostics": ("pharmaml.viz.ml_plots", "plot_kmeans_diagnostics"),
    "plot_learning_curve": ("pharmaml.viz.ml_plots", "plot_learning_curve"),
    "plot_manifold_embedding": ("pharmaml.viz.ml_plots", "plot_manifold_embedding"),
    "plot_mcts_introspection": ("pharmaml.viz.generative_plots", "plot_mcts_introspection"),
    "plot_md_correlation": ("pharmaml.viz.md_plots", "plot_md_correlation"),
    "plot_md_series": ("pharmaml.viz.md_plots", "plot_md_series"),
    "plot_mic_distribution": ("pharmaml.viz.amr_plots", "plot_mic_distribution"),
    "plot_model_comparison": ("pharmaml.viz.ml_plots", "plot_model_comparison"),
    "plot_operator_trajectory": ("pharmaml.viz.generative_plots", "plot_operator_trajectory"),
    "plot_optimization_history": ("pharmaml.viz.ml_plots", "plot_optimization_history"),
    "plot_parallel_coordinate": ("pharmaml.viz.ml_plots", "plot_parallel_coordinate"),
    "plot_param_importances": ("pharmaml.viz.ml_plots", "plot_param_importances"),
    "plot_pareto_front": ("pharmaml.viz.generative_plots", "plot_pareto_front"),
    "plot_pca_variance": ("pharmaml.viz.ml_plots", "plot_pca_variance"),
    "plot_permutation_heatmap": ("pharmaml.viz.ml_plots", "plot_permutation_heatmap"),
    "plot_permutation_importance": ("pharmaml.viz.ml_plots", "plot_permutation_importance"),
    "plot_plif_heatmap": ("pharmaml.viz.docking_plots", "plot_plif_heatmap"),
    "plot_pose_scores_vs_control": ("pharmaml.viz.docking_plots", "plot_pose_scores_vs_control"),
    "plot_pr_curves": ("pharmaml.viz.ml_plots", "plot_pr_curves"),
    "plot_predicted_vs_actual": ("pharmaml.viz.ml_plots", "plot_predicted_vs_actual"),
    "plot_prediction_intervals": ("pharmaml.viz.ml_plots", "plot_prediction_intervals"),
    "plot_receptor_atom_types": ("pharmaml.viz.docking_plots", "plot_receptor_atom_types"),
    "plot_residuals": ("pharmaml.viz.ml_plots", "plot_residuals"),
    "plot_resistance_prevalence": ("pharmaml.viz.amr_plots", "plot_resistance_prevalence"),
    "plot_rl_introspection": ("pharmaml.viz.generative_plots", "plot_rl_introspection"),
    "plot_roc_curves": ("pharmaml.viz.ml_plots", "plot_roc_curves"),
    "plot_sa_distribution": ("pharmaml.viz.generative_plots", "plot_sa_distribution"),
    "plot_selfies_robustness": ("pharmaml.viz.chem_plots", "plot_selfies_robustness"),
    "plot_shap_beeswarm": ("pharmaml.viz.ml_plots", "plot_shap_beeswarm"),
    "plot_shap_dependence": ("pharmaml.viz.ml_plots", "plot_shap_dependence"),
    "plot_shap_force": ("pharmaml.viz.ml_plots", "plot_shap_force"),
    "plot_shap_group_difference": ("pharmaml.viz.ml_plots", "plot_shap_group_difference"),
    "plot_shap_heatmap": ("pharmaml.viz.ml_plots", "plot_shap_heatmap"),
    "plot_shap_importance": ("pharmaml.viz.ml_plots", "plot_shap_importance"),
    "plot_shap_waterfall": ("pharmaml.viz.ml_plots", "plot_shap_waterfall"),
    "plot_signed_correlations": ("pharmaml.viz.ml_plots", "plot_signed_correlations"),
    "plot_similarity_heatmap": ("pharmaml.viz.chem_plots", "plot_similarity_heatmap"),
    "plot_slice": ("pharmaml.viz.ml_plots", "plot_slice"),
    "plot_study_pareto": ("pharmaml.viz.multiobjective_plots", "plot_study_pareto"),
    "plot_surveillance_trend": ("pharmaml.viz.amr_plots", "plot_surveillance_trend"),
    "plot_table_comparison": ("pharmaml.viz.chem_plots", "plot_table_comparison"),
    "plot_timeline": ("pharmaml.viz.ml_plots", "plot_timeline"),
    "plot_top_ligands": ("pharmaml.viz.docking_plots", "plot_top_ligands"),
    "plot_training_history": ("pharmaml.viz.ml_plots", "plot_training_history"),
    "pose_control_statistics": ("pharmaml.viz.docking_plots", "pose_control_statistics"),
    "require_matplotlib": ("pharmaml.viz._compat", "require_matplotlib"),
    "resistance_prevalence_stats": ("pharmaml.viz.amr_plots", "resistance_prevalence_stats"),
    "save_figure": ("pharmaml.viz._compat", "save_figure"),
    "save_pdf_report": ("pharmaml.viz.report", "save_pdf_report"),
    "save_visual_bundle": ("pharmaml.viz.report", "save_visual_bundle"),
    "sniff_format": ("pharmaml.viz.export", "sniff_format"),
    "surveillance_trend_stats": ("pharmaml.viz.amr_plots", "surveillance_trend_stats"),
    "validate_export": ("pharmaml.viz.export", "validate_export"),
}

__all__ = [
    "EXPORT_EXTENSIONS",
    "EXPORT_FILTERS",
    "PALETTE",
    "PDF_THEMES",
    "PLOT_FORMATS",
    "REPORT_THEMES",
    "TABLE_FORMATS",
    "TIFF_COMPRESSIONS",
    "ExportFormat",
    "ExportManager",
    "ExportResult",
    "HTMLReport",
    "ImageExportOptions",
    "PoseControlStats",
    "amr_ml_roc_stats",
    "antibiogram_stack_stats",
    "ast_sir_matrix",
    "close_figure",
    "export_docx",
    "export_figure",
    "export_image",
    "export_matrix",
    "export_table",
    "figure_to_base64",
    "gene_phenotype_concordance_stats",
    "genome_qc_stats",
    "get_pyplot",
    "metrics_to_dataframe",
    "mic_distribution_stats",
    "new_figure",
    "parse_score_rows",
    "parse_surveillance_rows",
    "plot_amr_ml_roc",
    "plot_antibiogram_stacked",
    "plot_applicability_domain",
    "plot_ast_sir_heatmap",
    "plot_calibration_curve",
    "plot_class_distribution",
    "plot_concentration_profile",
    "plot_confusion_matrix",
    "plot_consensus_ranking",
    "plot_contact_map",
    "plot_correlation_heatmap",
    "plot_cv_scores",
    "plot_descriptor_distributions",
    "plot_dose_accumulation",
    "plot_edf",
    "plot_energy_distribution",
    "plot_feature_importance",
    "plot_gene_phenotype_concordance",
    "plot_genome_qc",
    "plot_gmm_selection",
    "plot_gp_uncertainty",
    "plot_hexbin_density",
    "plot_intermediate_values",
    "plot_kde_density",
    "plot_kmeans_diagnostics",
    "plot_learning_curve",
    "plot_manifold_embedding",
    "plot_mcts_introspection",
    "plot_md_correlation",
    "plot_md_series",
    "plot_mic_distribution",
    "plot_model_comparison",
    "plot_operator_trajectory",
    "plot_optimization_history",
    "plot_parallel_coordinate",
    "plot_param_importances",
    "plot_pareto_front",
    "plot_pca_variance",
    "plot_permutation_heatmap",
    "plot_permutation_importance",
    "plot_plif_heatmap",
    "plot_pose_scores_vs_control",
    "plot_pr_curves",
    "plot_predicted_vs_actual",
    "plot_prediction_intervals",
    "plot_receptor_atom_types",
    "plot_residuals",
    "plot_resistance_prevalence",
    "plot_rl_introspection",
    "plot_roc_curves",
    "plot_sa_distribution",
    "plot_selfies_robustness",
    "plot_shap_beeswarm",
    "plot_shap_dependence",
    "plot_shap_force",
    "plot_shap_group_difference",
    "plot_shap_heatmap",
    "plot_shap_importance",
    "plot_shap_waterfall",
    "plot_signed_correlations",
    "plot_similarity_heatmap",
    "plot_slice",
    "plot_study_pareto",
    "plot_surveillance_trend",
    "plot_table_comparison",
    "plot_timeline",
    "plot_top_ligands",
    "plot_training_history",
    "pose_control_statistics",
    "require_matplotlib",
    "resistance_prevalence_stats",
    "save_figure",
    "save_pdf_report",
    "save_visual_bundle",
    "sniff_format",
    "surveillance_trend_stats",
    "validate_export",
]


def __getattr__(name: str):
    """PEP 562 - resolve an exported attribute lazily (first use imports)."""
    entry = _LAZY_EXPORTS.get(name)
    if entry is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    submodule, inner = entry
    module = importlib.import_module(submodule)
    value = getattr(module, inner)
    globals()[name] = value
    return value


def __dir__() -> list[str]:
    """The documented surface (the __all__ contract, unchanged)."""
    return sorted(__all__)

