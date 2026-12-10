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
from pharmaml.application import (
    UseCaseCancelled,
    fingerprint_payload,
    frame_to_payload,
    generate_descriptors,
    generate_fingerprints,
    reject_accounting,
    register_family_feature_frame,
    register_feature_frame,
    standardize_dataset,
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


def _import_targets(tree: ast.Module) -> set[str]:
    """Every ``pharmaml...`` import target in the tree (any scope)."""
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
            if mod == "pharmaml" or mod.startswith("pharmaml."):
                found.add(mod)
                for alias in node.names:
                    found.add(f"{mod}.{alias.name}")
    return found


def _module_level_import_targets(tree: ast.Module) -> set[str]:
    """Same, but module scope only (the hard load-time graph)."""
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
            for target in _import_targets(tree):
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
                for target in _import_targets(tree):
                    if target.startswith(
                        ("pharmaml.api", "pharmaml.api.",
                         "pharmaml.application", "pharmaml.application.")
                    ):
                        violations.append((str(path), target))
        assert not violations, (
            "domain → api/application imports violate the dependency "
            f"direction (domain is the innermost layer): {violations}"
        )

    def test_the_descriptor_use_case_depends_only_on_the_domain_layer(self):
        """The migrated lane's exact graph: application.descriptors →
        chem.descriptors + chem.descriptor_catalog (domain) and nothing
        else internal."""
        path = SRC / "application" / "descriptors.py"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        resolved = {
            resolved
            for target in _import_targets(tree)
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
            for target in _import_targets(tree)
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


class TestCyclePrevention:
    def test_the_module_scope_import_graph_is_acyclic(self):
        edges: dict[str, set[str]] = defaultdict(set)
        for path in SRC.rglob("*.py"):
            src = _module_name(path)
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for target in _module_level_import_targets(tree):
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
