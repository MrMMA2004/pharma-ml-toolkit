"""Bemis–Murcko scaffold networks for a molecule series.

A scaffold network summarises a compound set as a two-tier graph.  Every
molecule contributes its Bemis–Murcko framework (ring systems plus the
linkers between them, side chains pruned) and that framework's generic
topology (every atom a carbon, every bond a single bond).  Exact
scaffolds that collapse onto the same generic topology are children of
that generic node, and every node and edge carries the number of input
molecules behind it — the view medicinal chemists read to see which ring
systems dominate a series and which generic topologies are shared across
series.

The framework extraction uses RDKit's ``MurckoScaffold`` lazily
(``DependencyError`` when the optional chemistry wheel is absent).
Honest accounting: every input row lands in exactly one class

* ``invalid`` — not a string, empty, or an unparsable SMILES (the first
  12 rows are returned verbatim with the reason);
* ``acyclic`` — parses but has no ring system, so it has no scaffold
  node (``CCO``, ``CCCC``);
* scaffolded — a valid molecule with an exact and a generic node.

Examples
--------
>>> from pharmaml.ml.scaffold_network import build_scaffold_network
>>> net = build_scaffold_network(
...     ["c1ccccc1O", "c1ccccc1N", "CCO", "not-a-smiles"]
... )
>>> net.n_input, net.n_valid, net.n_acyclic, net.n_invalid
(4, 3, 1, 1)
>>> [(n.node_id, n.tier, n.n_molecules) for n in net.nodes]
[('C1CCCCC1', 'generic', 2), ('c1ccccc1', 'murcko', 2)]
>>> [(e.parent, e.child, e.n_molecules) for e in net.edges]
[('C1CCCCC1', 'c1ccccc1', 2)]
>>> net.invalid_rows[0]["row"], net.invalid_rows[0]["reason"]
(3, 'unparsable SMILES')
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from pharmaml.exceptions import DataValidationError, DependencyError

__all__ = [
    "ScaffoldEdge",
    "ScaffoldNetwork",
    "ScaffoldNode",
    "build_scaffold_network",
    "scaffold_network_summary",
]

_MAX_INVALID_ROWS = 12
_MAX_SMILES_CHARS = 120
_RDKIT_HINT = (
    "scaffold networks require RDKit — from the toolkit package root run "
    "python -m pip install -e '.[chem]'"
)

_NOTE = (
    "exact scaffolds are canonical Bemis–Murcko frameworks; generic "
    "nodes collapse every atom to carbon and every bond to single "
    "(RDKit MakeScaffoldGeneric). Acyclic molecules and invalid rows "
    "carry no node and are counted separately."
)


@dataclass(frozen=True)
class ScaffoldNode:
    """One scaffold node: its canonical SMILES, tier and molecule count."""

    node_id: str
    tier: str  # "murcko" | "generic"
    n_molecules: int


@dataclass(frozen=True)
class ScaffoldEdge:
    """A generic scaffold → exact scaffold edge with its molecule count."""

    parent: str
    child: str
    n_molecules: int


@dataclass(frozen=True)
class ScaffoldNetwork:
    """The whole network answer plus the honest input accounting."""

    nodes: tuple[ScaffoldNode, ...]
    edges: tuple[ScaffoldEdge, ...]
    n_input: int
    n_valid: int
    n_invalid: int
    n_acyclic: int
    invalid_rows: tuple[dict[str, Any], ...] = ()
    note: str = _NOTE


def _require_rdkit() -> tuple[Any, Any, Any, Any]:
    """Import and return the RDKit pieces, or raise the typed error."""
    try:
        from rdkit import Chem
        from rdkit.Chem.Scaffolds import MurckoScaffold
        from rdkit.rdBase import DisableLog, EnableLog
    except ImportError as exc:  # pragma: no cover - env-dependent branch
        raise DependencyError(_RDKIT_HINT) from exc
    return Chem, MurckoScaffold, DisableLog, EnableLog


def build_scaffold_network(smiles: Iterable[str]) -> ScaffoldNetwork:
    """Build the two-tier scaffold network for a molecule series.

    Parameters
    ----------
    smiles:
        An iterable of SMILES strings (not a bare string).  Invalid rows
        are counted and the first 12 are reported with their row index
        and reason, never silently dropped.

    Returns
    -------
    ScaffoldNetwork
        Nodes sorted by descending molecule count then node id; edges
        sorted by descending count then parent/child id.

    Raises
    ------
    DataValidationError
        When ``smiles`` is a bare string or not iterable.
    DependencyError
        When RDKit is not installed and the input carries rows.
    """
    if isinstance(smiles, (str, bytes)):
        raise DataValidationError(
            "build_scaffold_network needs an iterable of SMILES strings, "
            "not a single string"
        )
    try:
        rows = list(smiles)
    except TypeError as exc:
        raise DataValidationError(
            "build_scaffold_network needs an iterable of SMILES strings"
        ) from exc
    if not rows:
        return ScaffoldNetwork(
            nodes=(), edges=(), n_input=0, n_valid=0, n_invalid=0,
            n_acyclic=0, invalid_rows=(), note=_NOTE,
        )

    Chem, MurckoScaffold, DisableLog, EnableLog = _require_rdkit()
    murcko_counts: Counter[str] = Counter()
    generic_counts: Counter[str] = Counter()
    edge_counts: Counter[tuple[str, str]] = Counter()
    invalid_rows: list[dict[str, Any]] = []
    n_valid = 0
    n_acyclic = 0
    n_invalid = 0

    def _record_invalid(index: int, text: str, reason: str) -> None:
        nonlocal n_invalid
        n_invalid += 1
        if len(invalid_rows) < _MAX_INVALID_ROWS:
            invalid_rows.append(
                {"row": index, "smiles": text[:_MAX_SMILES_CHARS], "reason": reason}
            )

    # RDKit logs parse errors to stderr before returning None; the
    # per-row reason below is friendlier than the raw parser trace.
    DisableLog("rdApp.error")
    try:
        for index, raw in enumerate(rows):
            if not isinstance(raw, str):
                _record_invalid(index, str(raw), "not a string")
                continue
            text = raw.strip()
            if not text:
                _record_invalid(index, "", "empty SMILES")
                continue
            mol = Chem.MolFromSmiles(text)
            if mol is None:
                _record_invalid(index, text, "unparsable SMILES")
                continue
            n_valid += 1
            scaffold = MurckoScaffold.GetScaffoldForMol(mol)
            if scaffold is None or scaffold.GetNumAtoms() == 0:
                n_acyclic += 1
                continue
            exact = Chem.MolToSmiles(scaffold)
            generic = Chem.MolToSmiles(
                MurckoScaffold.MakeScaffoldGeneric(scaffold)
            )
            if not exact or not generic:
                n_acyclic += 1
                continue
            murcko_counts[exact] += 1
            generic_counts[generic] += 1
            edge_counts[(generic, exact)] += 1
    finally:
        EnableLog("rdApp.error")

    nodes = [
        ScaffoldNode(node_id=node_id, tier="murcko", n_molecules=count)
        for node_id, count in murcko_counts.items()
    ] + [
        ScaffoldNode(node_id=node_id, tier="generic", n_molecules=count)
        for node_id, count in generic_counts.items()
    ]
    nodes.sort(key=lambda node: (-node.n_molecules, node.node_id, node.tier))
    edges = [
        ScaffoldEdge(parent=parent, child=child, n_molecules=count)
        for (parent, child), count in edge_counts.items()
    ]
    edges.sort(key=lambda edge: (-edge.n_molecules, edge.parent, edge.child))
    return ScaffoldNetwork(
        nodes=tuple(nodes),
        edges=tuple(edges),
        n_input=len(rows),
        n_valid=n_valid,
        n_invalid=n_invalid,
        n_acyclic=n_acyclic,
        invalid_rows=tuple(invalid_rows),
        note=_NOTE,
    )


def scaffold_network_summary(network: ScaffoldNetwork) -> dict[str, Any]:
    """A bounded JSON-safe summary of one scaffold network.

    Carries the input accounting, node/edge counts, the top 10 nodes and
    edges by molecule count, and the first 12 invalid rows verbatim.
    """
    if not isinstance(network, ScaffoldNetwork):
        raise DataValidationError(
            "scaffold_network_summary needs a ScaffoldNetwork"
        )
    murcko = [n for n in network.nodes if n.tier == "murcko"]
    generic = [n for n in network.nodes if n.tier == "generic"]
    return {
        "schema": "pharmaml-scaffold-network/1",
        "n_input": network.n_input,
        "n_valid": network.n_valid,
        "n_acyclic": network.n_acyclic,
        "n_invalid": network.n_invalid,
        "n_murcko_nodes": len(murcko),
        "n_generic_nodes": len(generic),
        "n_edges": len(network.edges),
        "top_scaffolds": [
            {
                "node_id": node.node_id,
                "tier": node.tier,
                "n_molecules": node.n_molecules,
            }
            for node in network.nodes[:10]
        ],
        "top_edges": [
            {
                "parent": edge.parent,
                "child": edge.child,
                "n_molecules": edge.n_molecules,
            }
            for edge in network.edges[:10]
        ],
        "invalid_rows": [dict(row) for row in network.invalid_rows],
        "note": network.note,
    }
