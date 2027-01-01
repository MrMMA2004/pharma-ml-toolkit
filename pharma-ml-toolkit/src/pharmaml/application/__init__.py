"""The Application layer — use-case orchestration (part27 Phase 4).

This package owns **use cases**: the input → validate → orchestrate →
result flows that coordinate the domain engines without knowing about
HTTP, the FastAPI app, job managers or stores.  The API adapter layer
(``pharmaml.api``) calls into here; this layer never imports the API
layer (``tests/test_architecture_boundaries_r441.py`` enforces the
direction).  Scientific algorithms stay in the domain engines — this
layer only composes them.
"""

from pharmaml.application.deep_learning import (
    MIN_MPNN_ROWS,
    MIN_TUNE_ROWS,
    NETWORKS,
    accepted_keys,
    network_catalog,
    parse_smiles_rows,
    resolve_hyperparams,
    train_cnn_network,
    train_dmpnn,
    train_gnn_network,
    train_tabular_autoencoder,
    train_tabular_network,
    training_progress_hook,
    tune_tabular_network,
)
from pharmaml.application.descriptors import (
    ProgressReport,
    UseCaseCancelled,
    fingerprint_payload,
    frame_to_payload,
    generate_descriptors,
    generate_fingerprints,
    reject_accounting,
)
from pharmaml.application.docking import (
    ENGINES,
    campaign_census,
    campaigns_root,
    dock_smiles_batch,
    engine_catalog,
    parse_ligand_structure,
    run_docking_campaign,
)
from pharmaml.application.generative import (
    OBJECTIVE_CATALOG,
    build_objective,
    mcts_optimize,
    optimize_generation,
    rl_optimize,
    train_feature_diffusion,
    train_feature_gan,
    train_smiles_prior,
)
from pharmaml.application.registration import (
    register_family_feature_frame,
    register_feature_frame,
    standardize_dataset,
)

__all__ = [
    "ENGINES",
    "MIN_MPNN_ROWS",
    "MIN_TUNE_ROWS",
    "NETWORKS",
    "OBJECTIVE_CATALOG",
    "ProgressReport",
    "UseCaseCancelled",
    "accepted_keys",
    "build_objective",
    "campaign_census",
    "campaigns_root",
    "dock_smiles_batch",
    "engine_catalog",
    "fingerprint_payload",
    "frame_to_payload",
    "generate_descriptors",
    "generate_fingerprints",
    "mcts_optimize",
    "network_catalog",
    "optimize_generation",
    "parse_ligand_structure",
    "parse_smiles_rows",
    "register_family_feature_frame",
    "register_feature_frame",
    "reject_accounting",
    "resolve_hyperparams",
    "rl_optimize",
    "run_docking_campaign",
    "standardize_dataset",
    "train_cnn_network",
    "train_dmpnn",
    "train_feature_diffusion",
    "train_feature_gan",
    "train_gnn_network",
    "train_smiles_prior",
    "train_tabular_autoencoder",
    "train_tabular_network",
    "training_progress_hook",
    "tune_tabular_network",
]
