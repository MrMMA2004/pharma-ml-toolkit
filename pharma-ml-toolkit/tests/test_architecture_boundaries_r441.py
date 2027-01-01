"""part27 Phase 4 (R441) — the architecture boundary guards.

The Modular Monolith rules the ADR
(``docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md``) pins:

1. **Dependency direction** — ``api → application → domain``.  The
   application layer (use cases) never imports the API package; the
   domain engines never import the API or application layers.  This
   holds for EVERY import in a file, including function-local lazy
   imports (a lazy ``from pharmaml.api import ...`` inside a domain
   module is still a violation).
2. **Cycle prevention** — the module-scope import graph over
   ``src/pharmaml`` is acyclic.  Function-local lazy imports are the
   sanctioned cycle-breaker and are exempt from the cycle rule (they
   are measured separately by ``tools/architecture_metrics.py``).
3. **Facade stability** — the representative migration (the SMILES
   featurization use case, R441) and the register-lane migrations
   (standardize / frames/register / feature-frames/register, R460)
   keep their historical import surfaces on
   ``pharmaml.api.routes.chemistry`` and their public HTTP contracts
   byte-identical (``tests/api/test_contracts.py`` pins the OpenAPI
   drift separately; the register lanes' behavior parity rides their
   own API suites — ``test_datasets_ml_artifacts.py`` and
   ``test_chemistry_feature_frames.py``).

The scanner below is deliberately self-contained (AST, no imports
from ``tools/``) so the guard runs in every CI environment.

**R461 strengthens the scanner**: the import walkers now resolve
RELATIVE imports too (``from ..stores import X`` in a route file is
an ``api → runtime`` dependency the pre-R461 walker could not see —
the r459 "stronger pin" class), and the direction rules gain the
runtime layer (the infrastructure extraction: ``events`` / ``jobs``
/ ``stores`` / ``persistence`` moved verbatim from ``pharmaml.api``
into ``pharmaml.runtime`` with compatibility shims at the old
paths — every historical name re-exported, identity-checked).

**R462 adds the dl route-family migration**: the six train bodies
(the tabular train + the DL-1 search lane + the GNN/CNN/autoencoder/
D-MPNN train bodies) and the lane machinery they own moved verbatim
to ``pharmaml.application.deep_learning`` — the first migration to
NAME the runtime record types (the R461 unblocker realized), so its
exact-graph guard pins both the domain engines AND the two runtime
modules the use cases import.  The route keeps the compatibility
facades (identity-pinned aliases + the six job-body facades with the
historical signatures) and the cancellation translation is asserted
for all six.

**R463 adds the docking route-family migration**: the lane bodies and
the machinery they own (the engine catalog projection, the RDKit
ligand parse with the honest reject accounting, the dock job/sync
body, the campaign lane's durable root + resume census + job body)
moved verbatim to ``pharmaml.application.docking`` — the second
family to NAME a runtime module (``json_safe`` from ``runtime.stores``
rides the dock body's result projection).  The route keeps the
identity-pinned aliases + the facades and the cancellation
translation is asserted for the dock body and the campaign use-case
signal wording (the campaign facade is the route's per-request
closure — the historical default-arg shape preserved).

**R464 adds the generative route-family migration** — the LAST
queued family: the six job bodies (the prior-train body, the GA
optimize body, the GAN and diffusion train bodies, the RL and MCTS
optimize bodies) and the lane machinery they own (the objective-spec
vocabulary — the catalog + the one builder) moved verbatim to
``pharmaml.application.generative`` — the third family to NAME the
runtime record types (``PriorRecord``/``FeaturePriorRecord`` from
``runtime.stores``, the typed events).  The route keeps the
identity-pinned aliases + the six facades and the cancellation
translation is asserted for all six bodies.
"""

from __future__ import annotations

import ast
import json
from collections import defaultdict
from pathlib import Path
from typing import ClassVar

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes import chemistry as chemistry_routes
from pharmaml.api.routes import dl as dl_routes
from pharmaml.api.routes import docking as docking_routes
from pharmaml.api.routes import generative as generative_routes
from pharmaml.application import (
    ENGINES,
    MIN_MPNN_ROWS,
    MIN_TUNE_ROWS,
    NETWORKS,
    OBJECTIVE_CATALOG,
    UseCaseCancelled,
    accepted_keys,
    build_objective,
    campaign_census,
    campaigns_root,
    dock_smiles_batch,
    engine_catalog,
    fingerprint_payload,
    frame_to_payload,
    generate_descriptors,
    generate_fingerprints,
    mcts_optimize,
    network_catalog,
    optimize_generation,
    parse_ligand_structure,
    parse_smiles_rows,
    register_family_feature_frame,
    register_feature_frame,
    reject_accounting,
    resolve_hyperparams,
    rl_optimize,
    run_docking_campaign,
    standardize_dataset,
    train_cnn_network,
    train_dmpnn,
    train_feature_diffusion,
    train_feature_gan,
    train_gnn_network,
    train_smiles_prior,
    train_tabular_autoencoder,
    train_tabular_network,
    training_progress_hook,
    tune_tabular_network,
)

SRC = Path(__file__).resolve().parent.parent / "src" / "pharmaml"

#: The domain-engine packages (the science) — ADR layer table.
DOMAIN_PACKAGES = (
    "chem",
    "ml",
    "docking",
    "md",
    "amr",
    "generative",
    "pkpd",
    "pharma",
    "biology",
    "viz",
    "workflow",
)

TEST_TOKEN = "test-session-token-0123456789"


def _absolute_relative(src_module: str, is_package: bool,
                        level: int, module: str) -> str:
    """R461 — resolve a relative import to its absolute module path.

    ``from ..stores import X`` in ``pharmaml.api.routes.dl`` names
    ``pharmaml.api.stores``; the pre-R461 walker only counted
    ``pharmaml``-prefixed ABSOLUTE imports and was blind to the
    relative ones (130 edges tree-wide — the strengthening's own
    motivation).  ``__init__.py`` files ARE the package, so level 1
    resolves to the module itself, not its parent.
    """
    parts = src_module.split(".")
    drop = level - 1 if is_package else level
    base = parts[: len(parts) - drop]
    return ".".join(base + ([module] if module else []))


def _import_targets(tree: ast.Module, path: Path) -> set[str]:
    """Every ``pharmaml...`` import target in the tree (any scope) —
    absolute and relative (R461) alike."""
    src_module = _module_name(path)
    is_package = path.name == "__init__.py"
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == "pharmaml" or alias.name.startswith(
                    "pharmaml."
                ):
                    found.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            if node.level:
                mod = _absolute_relative(
                    src_module, is_package, node.level, mod
                )
            if mod == "pharmaml" or mod.startswith("pharmaml."):
                found.add(mod)
                for alias in node.names:
                    found.add(f"{mod}.{alias.name}")
    return found


def _module_level_import_targets(tree: ast.Module, path: Path) -> set[str]:
    """Same, but module scope only (the hard load-time graph) —
    absolute and relative (R461) alike."""
    src_module = _module_name(path)
    is_package = path.name == "__init__.py"
    found: set[str] = set()
    for node in tree.body:
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == "pharmaml" or alias.name.startswith(
                    "pharmaml."
                ):
                    found.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            if node.level:
                mod = _absolute_relative(
                    src_module, is_package, node.level, mod
                )
            if mod == "pharmaml" or mod.startswith("pharmaml."):
                found.add(mod)
                for alias in node.names:
                    found.add(f"{mod}.{alias.name}")
    return found


def _iter_py(*subdirs: str):
    base = SRC.joinpath(*subdirs) if subdirs else SRC
    yield from sorted(base.rglob("*.py"))


def _module_name(path: Path) -> str:
    rel = path.relative_to(SRC.parent)
    parts = list(rel.with_suffix("").parts)
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


MODULES = {_module_name(p) for p in SRC.rglob("*.py")}


def _resolve(target: str) -> str | None:
    if target not in MODULES and "." in target:
        while "." in target:
            target = target.rsplit(".", 1)[0]
            if target in MODULES:
                return target
        return None
    return target if target in MODULES else None


class TestDependencyDirection:
    def test_the_application_layer_never_imports_the_api_package(self):
        violations = []
        for path in _iter_py("application"):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for target in _import_targets(tree, path):
                if target == "pharmaml.api" or target.startswith(
                    "pharmaml.api."
                ):
                    violations.append((str(path), target))
        assert not violations, (
            "application → api imports violate the dependency direction "
            f"(api → application → domain): {violations}"
        )

    def test_domain_engines_never_import_the_api_or_application_layers(
        self,
    ):
        violations = []
        for pkg in DOMAIN_PACKAGES:
            for path in _iter_py(pkg):
                tree = ast.parse(path.read_text(encoding="utf-8"))
                for target in _import_targets(tree, path):
                    if target.startswith(
                        ("pharmaml.api", "pharmaml.api.",
                         "pharmaml.application", "pharmaml.application.",
                         "pharmaml.runtime", "pharmaml.runtime.")
                    ):
                        violations.append((str(path), target))
        assert not violations, (
            "domain → api/application/runtime imports violate the "
            "dependency direction (domain is the innermost layer): "
            f"{violations}"
        )

    def test_the_runtime_layer_never_imports_the_api_or_application_layers(
        self,
    ):
        """R461 — the infrastructure extraction's own direction rule:
        the runtime sits BELOW the api and application layers (both
        may import it; it imports neither — only the domain/cross-
        cutting plumbing underneath)."""
        violations = []
        for path in _iter_py("runtime"):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for target in _import_targets(tree, path):
                if target.startswith(
                    ("pharmaml.api", "pharmaml.api.",
                     "pharmaml.application", "pharmaml.application.")
                ):
                    violations.append((str(path), target))
        assert not violations, (
            "runtime → api/application imports violate the dependency "
            f"direction (runtime is below both): {violations}"
        )

    def test_the_descriptor_use_case_depends_only_on_the_domain_layer(self):
        """The migrated lane's exact graph: application.descriptors →
        chem.descriptors + chem.descriptor_catalog (domain) and nothing
        else internal."""
        path = SRC / "application" / "descriptors.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        # normalize: drop targets that are mere ancestors of another
        # target (`from pharmaml.chem import descriptors` names the
        # parent package too, but the real dependency is the leaf)
        internal = {
            r for r in resolved
            if not any(
                o != r and o.startswith(r + ".") for o in resolved
            )
        }
        assert internal == {
            "pharmaml.chem.descriptors",
            "pharmaml.chem.descriptor_catalog",
        }, f"unexpected internal dependencies: {internal}"

    def test_the_register_lane_use_cases_depend_only_on_the_domain_layer(
        self,
    ):
        """The R460 register-lane migration's exact graph:
        application.registration → chem.standardize + chem.descriptors
        + chem.features (the function-local engine import) + data +
        exceptions, plus its sibling application.descriptors (the
        shared cancellation signal and progress port) — and nothing
        else internal (the DatasetStore is a duck-typed PORT, never an
        import)."""
        path = SRC / "application" / "registration.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        internal = {
            r for r in resolved
            if not any(
                o != r and o.startswith(r + ".") for o in resolved
            )
        }
        assert internal == {
            "pharmaml.application.descriptors",
            "pharmaml.chem.descriptors",
            "pharmaml.chem.features",
            "pharmaml.chem.standardize",
            "pharmaml.data",
            "pharmaml.exceptions",
        }, f"unexpected internal dependencies: {internal}"

    def test_the_register_lane_use_cases_are_reachable_from_the_layer(
        self,
    ):
        """R460 — the three register-lane use cases are exported from
        the application package's public surface."""
        assert callable(standardize_dataset)
        assert callable(register_feature_frame)
        assert callable(register_family_feature_frame)

    def test_the_deep_learning_use_cases_depend_only_on_the_domain_and_runtime_layers(
        self,
    ):
        """R462 — the dl route-family migration's exact graph:
        application.deep_learning → the domain engines (neural,
        transformer, gnn, cnn, autoencoder, mpnn, hpo) + chem.molgraph
        (the function-local SMILES parser in the honest row
        accounting) + exceptions + its sibling application.descriptors
        (the shared cancellation signal), AND — the R461 unblocker
        realized — the two runtime modules whose record types the use
        cases NAME (stores' ``TrainedModelRecord``/``json_safe``, the
        typed events) instead of duck-typing the whole store surface
        through the old API path. The r776 dl-sync absorption grows
        the exact graph by the fold-isolated CV body's two domain
        modules — ml.cv_provenance (the top-level provenance builder)
        and ml.splits (the function-local scaffold_groups lane) —
        both still inside the domain layer the boundary names.
        The r785 branch absorption grows it again by the dl-portable
        import's three cross-cutting modules — utils.checkpoints +
        utils.checkpoint_schema (the family-aware checkpoint walk) and
        logger — all outside every forbidden direction."""
        path = SRC / "application" / "deep_learning.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        internal = {
            r for r in resolved
            if not any(
                o != r and o.startswith(r + ".") for o in resolved
            )
        }
        assert internal == {
            "pharmaml.application.descriptors",
            "pharmaml.chem.molgraph",
            "pharmaml.exceptions",
            "pharmaml.ml.autoencoder",
            "pharmaml.ml.cnn",
            "pharmaml.ml.cv_provenance",
            "pharmaml.ml.gnn",
            "pharmaml.ml.hpo",
            "pharmaml.ml.mpnn",
            "pharmaml.ml.neural",
            "pharmaml.ml.splits",
            "pharmaml.ml.transformer",
            "pharmaml.runtime.events",
            "pharmaml.runtime.stores",
            "pharmaml.logger",
            "pharmaml.utils.checkpoint_schema",
            "pharmaml.utils.checkpoints",
        }, f"unexpected internal dependencies: {internal}"

    def test_the_deep_learning_use_cases_are_reachable_from_the_layer(
        self,
    ):
        """R462 — the six dl train use cases + the lane machinery are
        exported from the application package's public surface."""
        assert callable(train_tabular_network)
        assert callable(tune_tabular_network)
        assert callable(train_gnn_network)
        assert callable(train_cnn_network)
        assert callable(train_tabular_autoencoder)
        assert callable(train_dmpnn)
        assert callable(network_catalog)
        assert callable(resolve_hyperparams)
        assert callable(accepted_keys)
        assert callable(training_progress_hook)
        assert callable(parse_smiles_rows)
        assert NETWORKS and MIN_TUNE_ROWS == 12 and MIN_MPNN_ROWS == 12

    def test_the_docking_use_cases_depend_only_on_the_domain_and_runtime_layers(
        self,
    ):
        """R463 — the docking route-family migration's exact graph:
        application.docking → the domain engines (docking.workflow —
        the engine catalog probes, the batch runner and the census —
        and docking.smiles_docking) + exceptions + its sibling
        application.descriptors (the shared cancellation signal), AND
        the runtime module whose projection helper the dock body
        NAMES (stores' ``json_safe`` — the R461 unblocker realized
        for the second family)."""
        path = SRC / "application" / "docking.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        internal = {
            r for r in resolved
            if not any(
                o != r and o.startswith(r + ".") for o in resolved
            )
        }
        assert internal == {
            "pharmaml.application.descriptors",
            "pharmaml.docking.smiles_docking",
            "pharmaml.docking.workflow",
            "pharmaml.exceptions",
            "pharmaml.runtime.stores",
        }, f"unexpected internal dependencies: {internal}"

    def test_the_docking_use_cases_are_reachable_from_the_layer(self):
        """R463 — the six docking use cases + the engine registry are
        exported from the application package's public surface."""
        assert callable(engine_catalog)
        assert callable(parse_ligand_structure)
        assert callable(dock_smiles_batch)
        assert callable(campaigns_root)
        assert callable(campaign_census)
        assert callable(run_docking_campaign)
        assert set(ENGINES) == {"vina", "autogrid4", "autodock4"}

    def test_the_generative_use_cases_depend_only_on_the_domain_and_runtime_layers(
        self,
    ):
        """R464 — the generative route-family migration's exact graph:
        application.generative → the domain engines (rnn, genetic, gan,
        diffusion, rl, mcts, scoring — the seven-engine vocabulary) +
        exceptions + its sibling application.descriptors (the shared
cancellation signal), AND the two runtime modules whose record types
        the use cases NAME (stores' ``PriorRecord``/``FeaturePriorRecord``
        /``json_safe``, the typed events) — the R461 unblocker realized
        for the third family."""
        path = SRC / "application" / "generative.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        internal = {
            r for r in resolved
            if not any(
                o != r and o.startswith(r + ".") for o in resolved
            )
        }
        assert internal == {
            "pharmaml.application.descriptors",
            "pharmaml.generative.diffusion",
            "pharmaml.generative.gan",
            "pharmaml.generative.genetic",
            "pharmaml.generative.mcts",
            "pharmaml.generative.rl",
            "pharmaml.generative.rnn",
            "pharmaml.generative.scoring",
            "pharmaml.exceptions",
            "pharmaml.runtime.events",
            "pharmaml.runtime.stores",
        }, f"unexpected internal dependencies: {internal}"

    def test_the_generative_use_cases_are_reachable_from_the_layer(self):
        """R464 — the six generative use cases + the objective-spec
        vocabulary are exported from the application package's public
        surface."""
        assert callable(train_smiles_prior)
        assert callable(optimize_generation)
        assert callable(train_feature_gan)
        assert callable(train_feature_diffusion)
        assert callable(rl_optimize)
        assert callable(mcts_optimize)
        assert callable(build_objective)
        assert len(OBJECTIVE_CATALOG) == 9

    def test_the_runtime_layer_depends_only_on_the_domain_layer(self):
        """R461 — the extracted infrastructure's exact graph, module
        by module: ``runtime.events`` → nothing internal (pydantic +
        stdlib only); ``runtime.jobs`` → its sibling events;
        ``runtime.stores`` → pharmaml.data + the TYPE_CHECKING-only
        persistence hint; ``runtime.persistence`` → its sibling
        stores + the function-local data/runs imports its registry
        rehydration needs; ``runtime.runs`` → its sibling stores +
        pharmaml.exceptions; the package ``__init__`` → the five
        submodules. Nothing else internal — the FastAPI adapters
        live outside this layer, the science below it."""
        expected = {
            "events": set(),
            # r774 truing: the r773 cancellable admission wait needs the
            # scheduler's AdmissionRefused type — a runtime-sibling import
            # (intra-layer, like events/workloads), never a cross-layer edge.
            "jobs": {
                "pharmaml.runtime.compute_scheduler",
                "pharmaml.runtime.events",
                "pharmaml.runtime.workloads",
            },
            # Part 35 Phase 3: the scheduler shares the one cross-cutting
            # memory probe (utils.resources) instead of duplicating it.
            "compute_scheduler": {"pharmaml.utils.resources"},
            "workloads": set(),
            "stores": {"pharmaml.data", "pharmaml.runtime.persistence"},
            "persistence": {
                "pharmaml.data",
                "pharmaml.runtime.runs",
                "pharmaml.runtime.stores",
            },
            "runs": {"pharmaml.exceptions", "pharmaml.runtime.stores"},
            "__init__": {
                "pharmaml.runtime.compute_scheduler",
                "pharmaml.runtime.events",
                "pharmaml.runtime.jobs",
                "pharmaml.runtime.persistence",
                "pharmaml.runtime.runs",
                "pharmaml.runtime.stores",
            },
        }
        # the r610 truing: the package __init__ re-exports the sixth
        # module (compute_scheduler) — the set grew with the Phase-8
        # lane, and the per-module exact graphs stay pinned above
        for stem, want in expected.items():
            path = SRC / "runtime" / f"{stem}.py"
            tree = ast.parse(path.read_text(encoding="utf-8"))
            resolved = {
                resolved
                for target in _import_targets(tree, path)
                if (resolved := _resolve(target)) is not None
            }
            internal = {
                r for r in resolved
                if not any(
                    o != r and o.startswith(r + ".") for o in resolved
                )
            }
            assert internal == want, (
                f"runtime/{stem}.py unexpected internal dependencies: "
                f"{internal} (want {want})"
            )


class TestCyclePrevention:
    def test_the_module_scope_import_graph_is_acyclic(self):
        edges: dict[str, set[str]] = defaultdict(set)
        for path in SRC.rglob("*.py"):
            src = _module_name(path)
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for target in _module_level_import_targets(tree, path):
                dst = _resolve(target)
                if dst is not None and dst != src:
                    edges[src].add(dst)

        # Tarjan's SCC (iterative); any SCC larger than one node is a
        # cycle. Self-edges are already excluded above.
        index: dict[str, int] = {}
        low: dict[str, int] = {}
        on_stack: set[str] = set()
        stack: list[str] = []
        cycles: list[list[str]] = []
        counter = [0]
        for root in sorted(edges):
            if root in index:
                continue
            work = [(root, iter(sorted(edges.get(root, ()))))]
            index[root] = low[root] = counter[0]
            counter[0] += 1
            stack.append(root)
            on_stack.add(root)
            while work:
                node, it = work[-1]
                advanced = False
                for nxt in it:
                    if nxt not in edges and nxt not in index:
                        continue
                    if nxt not in index:
                        index[nxt] = low[nxt] = counter[0]
                        counter[0] += 1
                        stack.append(nxt)
                        on_stack.add(nxt)
                        work.append(
                            (nxt, iter(sorted(edges.get(nxt, ()))))
                        )
                        advanced = True
                        break
                    if nxt in on_stack:
                        low[node] = min(low[node], index[nxt])
                if advanced:
                    continue
                work.pop()
                if work:
                    parent = work[-1][0]
                    low[parent] = min(low[parent], low[node])
                if low[node] == index[node]:
                    comp: list[str] = []
                    while True:
                        w = stack.pop()
                        on_stack.discard(w)
                        comp.append(w)
                        if w == node:
                            break
                    if len(comp) > 1:
                        cycles.append(sorted(comp))
        assert not cycles, (
            "module-scope import cycles (break them with a function-"
            f"local lazy import or a port): {cycles}"
        )


class TestFacadeStability:
    def test_the_historical_import_surface_of_chemistry_is_stable(self):
        """The five names that lived in the route module before the
        R441 migration — plus the three register-lane names from the
        R460 migration — stay importable from it (compatibility
        facades)."""
        assert callable(chemistry_routes._descriptors_body)
        assert callable(chemistry_routes._fingerprints_body)
        assert chemistry_routes._frame_to_payload is frame_to_payload
        assert chemistry_routes._fp_to_payload is fingerprint_payload
        assert chemistry_routes._reject_accounting is reject_accounting
        # R460 — the register-lane compatibility facades
        assert callable(chemistry_routes._standardize_body)
        assert callable(chemistry_routes._frames_register_body)
        assert callable(chemistry_routes._feature_frames_body)

    def test_the_infrastructure_shims_re_export_every_historical_name(
        self,
    ):
        """R461 — the infrastructure extraction's compatibility
        surface: every name any consumer ever imported from
        ``pharmaml.api.events`` / ``.jobs`` / ``.stores`` /
        ``.persistence`` (the ``__all__`` members plus the
        non-``__all__`` names the routes and suites actually import —
        ``CancelledJob``, ``frame_payload``, ``MDTrajectoryStore``,
        ``MIGRATIONS``, ``SCHEMA_VERSION``, ``recover_registry``)
        stays importable from the old path AND names the runtime
        module's own object (identity — a shim, never a copy)."""
        import importlib

        cases = {
            "pharmaml.api.events": (
                "pharmaml.runtime.events",
                ["EventBus", "EventEnvelope", "EventType"],
            ),
            "pharmaml.api.jobs": (
                "pharmaml.runtime.jobs",
                ["JobManager", "JobRecord", "JobState", "CancelledJob"],
            ),
            "pharmaml.api.stores": (
                "pharmaml.runtime.stores",
                [
                    "MAX_ARTIFACTS", "MAX_ARTIFACT_TOTAL_BYTES",
                    "MAX_DATASETS", "MAX_PRIORS", "MAX_TRAINED_MODELS",
                    "MAX_UPLOAD_BYTES", "ArtifactRecord", "ArtifactStore",
                    "DatasetRecord", "DatasetStore", "FeaturePriorRecord",
                    "MDTrajectoryStore", "ModelStore", "PriorRecord",
                    "PriorStore", "TrainedModelRecord", "frame_payload",
                    "json_safe",
                ],
            ),
            "pharmaml.api.persistence": (
                "pharmaml.runtime.persistence",
                [
                    "APP_DIR_NAME", "FileVault", "Persistence",
                    "default_data_dir", "resolve_data_dir",
                    "MIGRATIONS", "SCHEMA_VERSION", "recover_registry",
                ],
            ),
            "pharmaml.api.runs": (
                "pharmaml.runtime.runs",
                [
                    "MAX_COMPARE_RUNS", "MAX_RUNS", "ExperimentRunRecord",
                    "RunStore", "build_ml_train_failed_run",
                    "build_ml_train_run", "compare_run_records",
                    "training_result_config",
                    "training_result_primary_metric", "uuid_hex12",
                ],
            ),
        }
        for old_path, (new_path, names) in cases.items():
            old_mod = importlib.import_module(old_path)
            new_mod = importlib.import_module(new_path)
            for name in names:
                assert hasattr(old_mod, name), (
                    f"{old_path} lost the historical name {name!r}"
                )
                assert getattr(old_mod, name) is getattr(new_mod, name), (
                    f"{old_path}.{name} is not the runtime module's own "
                    f"object — the shim must re-export, never copy"
                )
        # the runtime package surface re-exports the same objects too
        import pharmaml.runtime as runtime_pkg
        assert runtime_pkg.EventBus is importlib.import_module(
            "pharmaml.runtime.events"
        ).EventBus
        assert runtime_pkg.CancelledJob is importlib.import_module(
            "pharmaml.runtime.jobs"
        ).CancelledJob
        assert runtime_pkg.TrainedModelRecord is importlib.import_module(
            "pharmaml.runtime.stores"
        ).TrainedModelRecord
        assert runtime_pkg.Persistence is importlib.import_module(
            "pharmaml.runtime.persistence"
        ).Persistence
        assert runtime_pkg.RunStore is importlib.import_module(
            "pharmaml.runtime.runs"
        ).RunStore

    def test_the_use_case_cancellation_translates_to_cancelled_job(self):
        from pharmaml.api.jobs import CancelledJob

        class _Set:
            def is_set(self) -> bool:
                return True

        with pytest.raises(CancelledJob, match="before descriptor stage"):
            chemistry_routes._descriptors_body(
                ["CCO"], "rdkit_all", cancel_event=_Set()
            )
        with pytest.raises(CancelledJob, match="before fingerprint stage"):
            chemistry_routes._fingerprints_body(
                ["CCO"], "morgan", 2, 64, False, cancel_event=_Set()
            )

    def test_the_register_lane_cancellation_translates_to_cancelled_job(
        self,
    ):
        """R460 — the three register-lane facades translate the use
        cases' ``UseCaseCancelled`` into the Job Manager's
        ``CancelledJob`` with the historical stage wording (the
        pre-migration bodies raised ``CancelledJob`` at exactly these
        sites; the cancellation check fires before any store touch,
        so a ``None`` store port is safe here)."""
        import pandas as pd

        from pharmaml.api.jobs import CancelledJob

        class _Set:
            def is_set(self) -> bool:
                return True

        frame = pd.DataFrame({"smiles": ["CCO", "CC"]})
        with pytest.raises(
            CancelledJob, match="before the standardization stage"
        ):
            chemistry_routes._standardize_body(
                frame, "src-1", "src", "y", "regression",
                "smiles", ["reinvent"], True, None,
                cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the featurization stage"
        ):
            chemistry_routes._frames_register_body(
                frame, "src-1", "src", "smiles",
                "descriptors", "rdkit_all", "morgan", 2, 64,
                False, False, None, None, None,
                cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the feature-frame stage"
        ):
            chemistry_routes._feature_frames_body(
                frame, "src-1", "src", "smiles", ["morgan"],
                2, 64, False, False, 3, 1, None, None, None,
                cancel_event=_Set(),
            )

    def test_the_dl_route_family_facades_stay_importable(self):
        """R462 — the six train bodies that lived in the route module
        before the migration stay callable from it (compatibility
        facades), and the lane machinery's historical names are
        identity-pinned to the owning application module (aliases,
        never copies)."""
        assert callable(dl_routes._dl_train_body)
        assert callable(dl_routes._dl_tune_body)
        assert callable(dl_routes._gnn_train_body)
        assert callable(dl_routes._cnn_train_body)
        assert callable(dl_routes._autoencoder_train_body)
        assert callable(dl_routes._mpnn_train_body)
        # the lane machinery — identity-pinned aliases
        assert dl_routes._NETWORKS is NETWORKS
        assert dl_routes._network_catalog is network_catalog
        assert dl_routes._resolve_hyperparams is resolve_hyperparams
        assert dl_routes._accepted_keys is accepted_keys
        assert dl_routes._training_progress_hook is training_progress_hook
        assert dl_routes._parse_smiles_rows is parse_smiles_rows
        assert dl_routes._MIN_TUNE_ROWS is MIN_TUNE_ROWS
        assert dl_routes._MIN_MPNN_ROWS is MIN_MPNN_ROWS

    def test_the_dl_route_family_cancellation_translates_to_cancelled_job(
        self,
    ):
        """R462 — the six dl train facades translate the use cases'
        ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``
        with the historical stage wording (the pre-migration bodies
        raised ``CancelledJob`` at exactly these sites; the
        cancellation check fires before any store touch, so a
        ``None`` store port is safe here)."""
        from pharmaml.api.jobs import CancelledJob

        class _Set:
            def is_set(self) -> bool:
                return True

        with pytest.raises(
            CancelledJob, match="before the network build stage"
        ):
            dl_routes._dl_train_body(
                "ds-1", None, None, "y", "deep_mlp_regressor",
                None, None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the search stage"
        ):
            dl_routes._dl_tune_body(
                "ds-1", None, None, "y", "deep_mlp_regressor",
                None, None, 1, "tpe", 0, None,
                cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the graph assembly stage"
        ):
            dl_routes._gnn_train_body(
                [], [], {}, None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the sequence assembly stage"
        ):
            dl_routes._cnn_train_body(
                None, None, {}, None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the autoencoder build stage"
        ):
            dl_routes._autoencoder_train_body(
                "ds-1", None, {}, None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the SMILES assembly stage"
        ):
            dl_routes._mpnn_train_body(
                "ds-1", "smiles", "y", [], [], {}, 0.2, 0,
                None, cancel_event=_Set(),
            )

    def test_the_docking_route_family_facades_stay_importable(self):
        """R463 — the lane machinery that lived in the route module
        before the migration stays reachable from it (compatibility
        facades + identity-pinned aliases), and the dock job-body
        facade keeps its historical signature."""
        assert callable(docking_routes._dock_body)
        assert callable(docking_routes._campaign_root)
        # the lane machinery — identity-pinned aliases
        assert docking_routes._engine_catalog is engine_catalog
        assert docking_routes._parse_ligand_structure is parse_ligand_structure
        assert docking_routes._census_view is campaign_census
        assert docking_routes._ENGINES is ENGINES

    def test_the_docking_route_family_cancellation_translates_to_cancelled_job(
        self,
    ):
        """R463 — the dock body facade translates the use cases'
        ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``
        with the historical stage wording, and the campaign use case
        raises the application-level signal at exactly the sites the
        pre-migration closure raised ``CancelledJob`` (the route's
        per-request closure facade translates it; the cancellation
        check fires before any engine or store touch)."""
        from pharmaml.api.jobs import CancelledJob

        class _Set:
            def is_set(self) -> bool:
                return True

        with pytest.raises(
            CancelledJob, match="before the docking stage"
        ):
            docking_routes._dock_body(
                ["CCO"], "RECEPTOR", "vina", (0.0, 0.0, 0.0),
                (22.5, 22.5, 22.5), 0.375, 8, 9, 1, 0, 3600.0,
                cancel_event=_Set(),
            )
        with pytest.raises(
            UseCaseCancelled, match="before the campaign stage"
        ):
            run_docking_campaign(
                None, None, None, 1, 3600.0, True, 0, "campaign-x",
                None, cancel_event=_Set(),
            )

    def test_the_generative_route_family_facades_stay_importable(self):
        """R464 — the six job bodies that lived in the route module
        before the migration stay callable from it (compatibility
        facades), and the objective-spec machinery's historical names
        are identity-pinned to the owning module."""
        assert callable(generative_routes._prior_train_body)
        assert callable(generative_routes._optimize_body)
        assert callable(generative_routes._gan_train_body)
        assert callable(generative_routes._diffusion_train_body)
        assert callable(generative_routes._rl_optimize_body)
        assert callable(generative_routes._mcts_optimize_body)
        # the lane machinery — identity-pinned aliases
        assert generative_routes._OBJECTIVE_CATALOG is OBJECTIVE_CATALOG
        assert generative_routes._build_objective is build_objective

    def test_the_generative_route_family_cancellation_translates_to_cancelled_job(
        self,
    ):
        """R464 — the six generative facades translate the use cases'
        ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``
        with the historical stage wording (the pre-migration bodies
        raised ``CancelledJob`` at exactly these sites; the
        cancellation check fires before any engine or store touch)."""
        from pharmaml.api.jobs import CancelledJob

        class _Set:
            def is_set(self) -> bool:
                return True

        with pytest.raises(
            CancelledJob, match="before the prior build stage"
        ):
            generative_routes._prior_train_body(
                "p", ["CCO"] * 5, "inline", {}, {}, None,
                cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the GAN build stage"
        ):
            generative_routes._gan_train_body(
                "g", None, {}, "dataset:ds", None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the denoiser build stage"
        ):
            generative_routes._diffusion_train_body(
                "d", None, {}, "dataset:ds", None, cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the RL assembly stage"
        ):
            generative_routes._rl_optimize_body(
                {"kind": "qed"}, None, None, 8, {}, 30, 20, "src",
                cancel_event=_Set(),
            )
        with pytest.raises(
            CancelledJob, match="before the MCTS assembly stage"
        ):
            generative_routes._mcts_optimize_body(
                {"kind": "qed"}, None, None, 8, {}, "", 16, 20, "src",
                cancel_event=_Set(),
            )

    def test_the_use_case_level_cancellation_signal_exists(self):
        """The application layer's own cancellation exception — the
        adapter translates it; domain code never sees CancelledJob."""
        assert issubclass(UseCaseCancelled, Exception)


class TestEndToEndParity:
    """The representative use case migrated end-to-end: the sync
    endpoint and the direct use-case call return identical payloads
    for the same mixed valid/invalid batch (the managed-job mode rides
    the same facade body)."""

    SMILES: ClassVar[list[str]] = ["CCO", "not-a-smiles", "c1ccccc1"]

    @pytest.fixture()
    def client(self):
        app = create_app(token=TEST_TOKEN)
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            yield tc

    def test_descriptors_sync_endpoint_matches_the_use_case(self, client):
        resp = client.post(
            "/api/v1/chemistry/descriptors",
            json={"smiles": self.SMILES, "descriptor_set": "rdkit_all",
                  "mode": "sync"},
            headers={"X-Session-Token": TEST_TOKEN},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["mode"] == "sync"
        assert body["result"] == generate_descriptors(
            self.SMILES, "rdkit_all"
        )

    def test_fingerprints_sync_endpoint_matches_the_use_case(self, client):
        resp = client.post(
            "/api/v1/chemistry/fingerprints",
            json={"smiles": self.SMILES, "kind": "morgan", "radius": 2,
                  "n_bits": 64, "mode": "sync"},
            headers={"X-Session-Token": TEST_TOKEN},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["mode"] == "sync"
        assert body["result"] == generate_fingerprints(
            self.SMILES, "morgan", 2, 64, False
        )

    def test_the_reject_accounting_contract_survived_the_migration(
        self, client
    ):
        resp = client.post(
            "/api/v1/chemistry/descriptors",
            json={"smiles": self.SMILES, "descriptor_set": "rdkit_all",
                  "mode": "sync"},
            headers={"X-Session-Token": TEST_TOKEN},
        )
        rejected = resp.json()["result"]["rejected"]
        assert rejected == [
            {
                "row": 1,
                "input": "not-a-smiles",
                "reason": "unparseable",
            }
        ]


class TestCommittedMeasurements:
    def test_the_committed_dependency_graph_is_current(self):
        """The ADR's committed measurement must match a fresh run of
        the metrics tool (no stale architecture claims)."""
        repo_root = SRC.parent.parent
        committed = repo_root / "docs" / "QA" / (
            "R441_ARCHITECTURE_MEASUREMENTS.json"
        )
        assert committed.exists(), (
            "docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json missing — run "
            "tools/architecture_metrics.py"
        )
        data = json.loads(committed.read_text(encoding="utf-8"))
        fresh_files = len(list(SRC.rglob("*.py")))
        assert data["measured_files"] == fresh_files, (
            f"stale measurement: committed={data['measured_files']} "
            f"files, tree={fresh_files} files — re-run "
            "tools/architecture_metrics.py"
        )
        assert data["cycle_count"] == 0
        assert data["forbidden_direction_edges"] == []


class TestComputeSchedulerBoundaryR610:
    """part27 Phase 8 (r610) / Part 35 Phase 3 — the central compute lane's
    exact graph: compute_scheduler uses stdlib plus the one cross-cutting
    memory probe (utils.resources), so it can never smuggle an api,
    application or domain edge in through a helper import."""

    def test_the_scheduler_module_is_a_shared_probe_consumer(self):
        path = SRC / "runtime" / "compute_scheduler.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree, path)
            if (resolved := _resolve(target)) is not None
        }
        internal = {r for r in resolved if r.startswith("pharmaml")}
        assert internal == {"pharmaml.utils", "pharmaml.utils.resources"}, (
            "compute_scheduler internal dependencies changed: "
            f"{internal}"
        )

    def test_the_jobs_module_wiring_stays_runtime_local(self):
        """jobs.py integrates the scheduler by DUCK TYPE (the
        ``compute_scheduler`` parameter — the R461 pattern: the jobs
        module never imports it, so no import edge exists to pin),
        and the admit/release calls ride the runtime-local parameter."""
        source = (SRC / "runtime" / "jobs.py").read_text(encoding="utf-8")
        assert "compute_scheduler: Any = None" in source
        assert "self._compute_scheduler.admit(" in source
        assert "self._compute_scheduler.release(job_id)" in source
        for line in source.splitlines():
            stripped = line.strip()
            if stripped.startswith(("from pharmaml.api", "from pharmaml.application")):
                raise AssertionError(f"jobs.py imports above its layer: {stripped}")
