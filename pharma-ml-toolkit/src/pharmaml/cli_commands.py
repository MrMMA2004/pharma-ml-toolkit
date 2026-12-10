"""Command bodies for the pharmaml CLI (the r467 family split).

The 2,677-line r466 ``cli_commands`` module split along its command
families: data / ml / chem / pharma / docking / biology / generative
each carry their ``_cmd_*`` handler bodies and private helpers verbatim;
this hub re-exports the original top-level surface so
:mod:`pharmaml.cli` (the argparse builder, the ``_HANDLERS`` dispatch
table and ``main()``) and any observer of ``pharmaml.cli_commands``
keeps resolving identically.
"""

from __future__ import annotations

from pharmaml.cli_commands_biology import (
    _cmd_biology_response_audit,
    _cmd_biology_top_biomarkers,
)
from pharmaml.cli_commands_chem import (
    _cmd_chem_compare,
    _cmd_chem_descriptors,
    _cmd_chem_merge,
    _cmd_chem_pic50,
    _cmd_chem_rism,
)
from pharmaml.cli_commands_data import (
    _cmd_data_audit_splits,
    _cmd_data_convert,
    _cmd_data_inspect,
    _cmd_data_split,
    _read_split_audit_table,
    _sdf_drop_exit,
    _smi_bridge_frame,
)
from pharmaml.cli_commands_docking import (
    _cmd_docking_campaign,
    _cmd_docking_campaign_status,
    _cmd_docking_check,
    _cmd_docking_collect,
    _cmd_docking_dpf,
    _cmd_docking_gpf_scan,
    _cmd_docking_prep_ligands,
    _cmd_docking_prep_protein,
    _cmd_docking_rescore,
    _cmd_docking_scan,
    _cmd_docking_torsion,
    _cmd_docking_vina_scan,
)
from pharmaml.cli_commands_generative import (
    _GENERATIVE_SMILES_COLUMNS,
    _cmd_generative_corpus,
    _cmd_generative_run,
    _generative_objective,
    _generative_seed_smiles,
)
from pharmaml.cli_commands_ml import (
    _TUNE_RESOURCES,
    _annotate_domain,
    _annotate_drift,
    _bundle_feature_frame,
    _cmd_ml_ad,
    _cmd_ml_calibrate,
    _cmd_ml_calibrate_binary,
    _cmd_ml_card,
    _cmd_ml_check,
    _cmd_ml_compare,
    _cmd_ml_conformal_report,
    _cmd_ml_decide,
    _cmd_ml_drift,
    _cmd_ml_nested_ridge,
    _cmd_ml_predict,
    _cmd_ml_subgroup,
    _cmd_ml_train,
    _cmd_ml_tune,
    _cmd_models,
    _cmd_research,
    _compare_with_significance,
    _load_cli_dataset,
    _predict_with_conformal,
    _print_predict_metrics,
    _report_uniform,
    _train_figure_bundle,
    _tune_hypermodels,
    _write_predictions,
)
from pharmaml.cli_commands_pharma import (
    _cmd_pharma_approvals,
    _cmd_pharma_dose,
    _cmd_pharma_pk,
)

__all__ = [
    "_GENERATIVE_SMILES_COLUMNS",
    "_TUNE_RESOURCES",
    "_annotate_domain",
    "_annotate_drift",
    "_bundle_feature_frame",
    "_cmd_biology_response_audit",
    "_cmd_biology_top_biomarkers",
    "_cmd_chem_compare",
    "_cmd_chem_descriptors",
    "_cmd_chem_merge",
    "_cmd_chem_pic50",
    "_cmd_chem_rism",
    "_cmd_data_audit_splits",
    "_cmd_data_convert",
    "_cmd_data_inspect",
    "_cmd_data_split",
    "_cmd_docking_campaign",
    "_cmd_docking_campaign_status",
    "_cmd_docking_check",
    "_cmd_docking_collect",
    "_cmd_docking_dpf",
    "_cmd_docking_gpf_scan",
    "_cmd_docking_prep_ligands",
    "_cmd_docking_prep_protein",
    "_cmd_docking_rescore",
    "_cmd_docking_scan",
    "_cmd_docking_torsion",
    "_cmd_docking_vina_scan",
    "_cmd_generative_corpus",
    "_cmd_generative_run",
    "_cmd_ml_ad",
    "_cmd_ml_calibrate",
    "_cmd_ml_calibrate_binary",
    "_cmd_ml_card",
    "_cmd_ml_check",
    "_cmd_ml_compare",
    "_cmd_ml_conformal_report",
    "_cmd_ml_decide",
    "_cmd_ml_drift",
    "_cmd_ml_nested_ridge",
    "_cmd_ml_predict",
    "_cmd_ml_subgroup",
    "_cmd_ml_train",
    "_cmd_ml_tune",
    "_cmd_models",
    "_cmd_pharma_approvals",
    "_cmd_pharma_dose",
    "_cmd_pharma_pk",
    "_cmd_research",
    "_compare_with_significance",
    "_generative_objective",
    "_generative_seed_smiles",
    "_load_cli_dataset",
    "_predict_with_conformal",
    "_print_predict_metrics",
    "_read_split_audit_table",
    "_report_uniform",
    "_sdf_drop_exit",
    "_smi_bridge_frame",
    "_train_figure_bundle",
    "_tune_hypermodels",
    "_write_predictions",
]
