"""Molecule-level multi-parameter optimisation (MPO) with property constraints.

A molecule-level MPO ranks a compound table against several property
goals at once.  Each :class:`PropertyConstraint` names a property, a goal
(``maximize``, ``minimize``, ``target`` or ``range``), its 0..1
desirability anchors and a weight; optional ``required`` constraints are
acceptance gates.  The combined score is the weighted geometric mean of
the individual Derringer-Suich desirabilities (any zero desirability
yields ``0.0``).

Property resolution is explicit: a property present as a frame column is
used verbatim (so predicted activity, selectivity or docking scores can
be constrained), and otherwise the property is computed from the
molecule's SMILES through :func:`pharmaml.ml.admet.physchem_panel` over
RDKit.  Invalid rows (non-string / empty / unparsable SMILES and
non-finite property values) are counted and listed verbatim, never
silently dropped.  The request stays offline-first: no learned endpoint
model and no experimental fact is assumed.

Examples
--------
>>> import pandas as pd
>>> from pharmaml.ml.mpo import PropertyConstraint, score_mpo
>>> frame = pd.DataFrame({"smiles": ["CCO"], "activity": [8.0]})
>>> out = score_mpo(
...     frame,
...     [PropertyConstraint("activity", "maximize", low=5.0, high=10.0)],
... )
>>> out["n_feasible"], out["rows"][0]["score"]
(1, 0.6)
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import pandas as pd

from pharmaml.exceptions import DataValidationError, DependencyError

__all__ = [
    "MPO_GOALS",
    "MPO_SCHEMA",
    "PHYSCHEM_PROPERTIES",
    "PropertyConstraint",
    "score_mpo",
]

#: Schema tag carried by every :func:`score_mpo` answer.
MPO_SCHEMA = "pharmaml-mpo/1"

#: The four supported goal families (same vocabulary as the RSM goals).
MPO_GOALS = ("maximize", "minimize", "target", "range")

#: Properties computable from SMILES through ``ml.admet.physchem_panel``.
PHYSCHEM_PROPERTIES = (
    "molecular_weight",
    "logP",
    "hydrogen_bond_acceptors",
    "hydrogen_bond_donors",
    "Lipinski",
    "QED",
    "stereo_centers",
    "tpsa",
    "PAINS_alert",
    "BRENK_alert",
    "NIH_alert",
)

_MAX_CONSTRAINTS = 32
_MAX_ROWS = 50
_MAX_INVALID_ROWS = 12
_MAX_SMILES_CHARS = 120
_RDKIT_HINT = (
    "molecule MPO over computed physchem properties requires RDKit — "
    "from the toolkit package root run "
    "python -m pip install -e '.[chem]'"
)

_NOTES = (
    (
        "individual desirabilities follow the Derringer-Suich 0..1 "
        "scales for the declared goal, bounds and exponent"
    ),
    (
        "the combined score is the weighted geometric mean of the "
        "individual desirabilities; any zero desirability yields 0.0"
    ),
    (
        "required constraints are acceptance gates: maximize needs "
        "value >= low, minimize needs value <= high, target and range "
        "need low <= value <= high"
    ),
    (
        "frame columns are used verbatim when present; otherwise the "
        "property comes from pharmaml.ml.admet.physchem_panel over RDKit "
        "(computed estimates, never experimental facts)"
    ),
    "invalid rows are counted and listed verbatim, never silently dropped",
)


@dataclass(frozen=True)
class PropertyConstraint:
    """One property goal in a molecule-level MPO."""

    property: str
    goal: str
    low: float | None = None
    high: float | None = None
    target: float | None = None
    weight: float = 1.0
    exponent: float = 1.0
    required: bool = False


def _require_rdkit() -> tuple[Any, Any, Any]:
    """Import and return the RDKit pieces, or raise the typed error."""
    try:
        from rdkit import Chem
        from rdkit.rdBase import DisableLog, EnableLog
    except ImportError as exc:  # pragma: no cover - env-dependent branch
        raise DependencyError(_RDKIT_HINT) from exc
    return Chem, DisableLog, EnableLog


def _finite(value: Any, label: str) -> float:
    """Coerce a required finite float or raise verbatim."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise DataValidationError(
            f"score_mpo: {label} must be a finite number ({value!r})"
        )
    number = float(value)
    if not math.isfinite(number):
        raise DataValidationError(
            f"score_mpo: {label} must be a finite number ({value!r})"
        )
    return number


def _coerce_constraint(item: Any) -> PropertyConstraint:
    """Accept a :class:`PropertyConstraint` or a plain mapping."""
    if isinstance(item, PropertyConstraint):
        return item
    if isinstance(item, Mapping):
        try:
            return PropertyConstraint(**dict(item))
        except TypeError as exc:
            raise DataValidationError(
                f"score_mpo: invalid constraint {item!r}: {exc}"
            ) from exc
    raise DataValidationError(
        "score_mpo: every constraint must be a PropertyConstraint or "
        f"mapping (got {type(item).__name__})"
    )


def _validate_constraint(
    constraint: PropertyConstraint, columns: set[str]
) -> dict[str, Any]:
    """Validate one constraint and resolve its property source."""
    prop = constraint.property
    if not isinstance(prop, str) or not prop.strip():
        raise DataValidationError(
            "score_mpo: a constraint property must be a non-empty string"
        )
    prop = prop.strip()
    if prop in columns:
        source = "provided_column"
    elif prop in PHYSCHEM_PROPERTIES:
        source = "physchem_panel"
    else:
        raise DataValidationError(
            f"score_mpo: unknown property {prop!r} (not a frame column "
            f"and not a physchem panel property; known: "
            f"{list(PHYSCHEM_PROPERTIES)})"
        )
    goal = constraint.goal
    if goal not in MPO_GOALS:
        raise DataValidationError(
            f"score_mpo: unknown goal {goal!r} for {prop!r} "
            f"(choose from {list(MPO_GOALS)})"
        )
    weight = _finite(constraint.weight, f"weight for {prop!r}")
    if not (0.0 < weight <= 10.0):
        raise DataValidationError(
            f"score_mpo: the weight for {prop!r} must lie in (0, 10] "
            f"({weight})"
        )
    exponent = _finite(constraint.exponent, f"exponent for {prop!r}")
    if not (0.1 <= exponent <= 10.0):
        raise DataValidationError(
            f"score_mpo: the exponent for {prop!r} must lie in [0.1, 10] "
            f"({exponent})"
        )
    spec: dict[str, Any] = {
        "property": prop,
        "goal": goal,
        "weight": weight,
        "exponent": exponent,
        "required": bool(constraint.required),
        "source": source,
    }
    if goal in ("maximize", "minimize"):
        if constraint.low is None or constraint.high is None:
            raise DataValidationError(
                f"score_mpo: the {goal} goal for {prop!r} needs low and "
                "high bounds"
            )
        low = _finite(constraint.low, f"low bound for {prop!r}")
        high = _finite(constraint.high, f"high bound for {prop!r}")
        if not low < high:
            raise DataValidationError(
                f"score_mpo: the {goal} goal for {prop!r} needs low < high "
                f"({low} >= {high})"
            )
        spec["low"] = low
        spec["high"] = high
        spec["target"] = None
    elif goal == "target":
        if (
            constraint.low is None
            or constraint.target is None
            or constraint.high is None
        ):
            raise DataValidationError(
                f"score_mpo: the target goal for {prop!r} needs low, "
                "target and high bounds"
            )
        low = _finite(constraint.low, f"low bound for {prop!r}")
        target = _finite(constraint.target, f"target for {prop!r}")
        high = _finite(constraint.high, f"high bound for {prop!r}")
        if not low < target < high:
            raise DataValidationError(
                f"score_mpo: the target goal for {prop!r} needs "
                f"low < target < high ({low}, {target}, {high})"
            )
        spec["low"] = low
        spec["target"] = target
        spec["high"] = high
    else:  # range
        if constraint.low is None or constraint.high is None:
            raise DataValidationError(
                f"score_mpo: the range goal for {prop!r} needs low and "
                "high bounds"
            )
        low = _finite(constraint.low, f"low bound for {prop!r}")
        high = _finite(constraint.high, f"high bound for {prop!r}")
        if not low < high:
            raise DataValidationError(
                f"score_mpo: the range goal for {prop!r} needs low < high "
                f"({low} >= {high})"
            )
        spec["low"] = low
        spec["high"] = high
        spec["target"] = None
    return spec


def _individual_desirability(value: float, spec: dict[str, Any]) -> float:
    """One Derringer-Suich individual desirability, stated per goal."""
    goal = spec["goal"]
    exponent = spec["exponent"]
    low, high = spec["low"], spec["high"]
    if goal == "range":
        return 1.0 if low <= value <= high else 0.0
    if goal == "maximize":
        if value <= low:
            return 0.0
        if value >= high:
            return 1.0
        return ((value - low) / (high - low)) ** exponent
    if goal == "minimize":
        if value <= low:
            return 1.0
        if value >= high:
            return 0.0
        return ((high - value) / (high - low)) ** exponent
    target = spec["target"]
    if value <= low or value >= high:
        return 0.0
    if value == target:
        return 1.0
    if value < target:
        return ((value - low) / (target - low)) ** exponent
    return ((high - value) / (high - target)) ** exponent


def _violation(value: float, spec: dict[str, Any]) -> str | None:
    """Return the required-constraint violation text, or None."""
    if not spec["required"]:
        return None
    prop = spec["property"]
    goal = spec["goal"]
    low, high = spec["low"], spec["high"]
    if goal == "maximize":
        if value < low:
            return f"{prop} below required minimum {low}"
        return None
    if goal == "minimize":
        if value > high:
            return f"{prop} above required maximum {high}"
        return None
    if value < low or value > high:
        return f"{prop} outside required range [{low}, {high}]"
    return None


def score_mpo(
    frame: pd.DataFrame | Sequence[Mapping[str, Any]],
    constraints: Sequence[PropertyConstraint | Mapping[str, Any]],
    *,
    smiles_column: str = "smiles",
) -> dict[str, Any]:
    """Score a molecule table against property constraints (JSON-safe).

    Parameters
    ----------
    frame:
        A DataFrame (or a sequence of row mappings) carrying one SMILES
        per molecule and optional numeric property columns.
    constraints:
        One or more :class:`PropertyConstraint` objects (or mappings with
        the same keys).  At least one is required; property names must be
        unique.
    smiles_column:
        The column holding the SMILES strings.

    Returns
    -------
    dict
        The ``pharmaml-mpo/1`` payload: the normalised constraint list
        (each with its resolved ``source``), input/valid/invalid/feasible
        counts, the invalid rows verbatim (bounded), the ranked rows
        (feasible first, then score descending, then row order; bounded)
        and the best feasible row (or ``None``).
    """
    if isinstance(frame, pd.DataFrame):
        data = frame.reset_index(drop=True)
    elif isinstance(frame, (str, bytes)) or not isinstance(frame, Sequence):
        raise DataValidationError(
            "score_mpo needs a DataFrame or a sequence of row mappings"
        )
    else:
        data = pd.DataFrame(list(frame))
    if smiles_column not in data.columns:
        raise DataValidationError(
            f"score_mpo: missing smiles column {smiles_column!r} "
            f"(found {list(data.columns)})"
        )
    if not constraints:
        raise DataValidationError(
            "score_mpo: at least one property constraint is required"
        )
    if len(constraints) > _MAX_CONSTRAINTS:
        raise DataValidationError(
            f"score_mpo: at most {_MAX_CONSTRAINTS} property constraints "
            f"({len(constraints)} given)"
        )
    columns = {str(c) for c in data.columns}
    specs: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw_constraint in constraints:
        constraint = _coerce_constraint(raw_constraint)
        spec = _validate_constraint(constraint, columns)
        if spec["property"] in seen:
            raise DataValidationError(
                f"score_mpo: duplicate property constraint "
                f"{spec['property']!r}"
            )
        seen.add(spec["property"])
        specs.append(spec)

    needs_physchem = any(
        spec["source"] == "physchem_panel" for spec in specs
    )
    if needs_physchem:
        Chem, disable_log, enable_log = _require_rdkit()
        from pharmaml.ml.admet import physchem_panel

    smiles_values = data[smiles_column].tolist()
    column_values = {
        spec["property"]: data[spec["property"]].tolist()
        for spec in specs
        if spec["source"] == "provided_column"
    }
    total_rows = int(data.shape[0])
    invalid_rows: list[dict[str, Any]] = []
    n_invalid = 0

    def _invalid(row: int, raw_smiles: Any, reason: str) -> None:
        nonlocal n_invalid
        n_invalid += 1
        if len(invalid_rows) < _MAX_INVALID_ROWS:
            invalid_rows.append({
                "row": row,
                "smiles": str(raw_smiles)[:_MAX_SMILES_CHARS],
                "reason": reason,
            })

    rows: list[dict[str, Any]] = []
    for row_index, raw_smiles in enumerate(smiles_values):
        if not isinstance(raw_smiles, str):
            _invalid(row_index, raw_smiles, "not a string")
            continue
        smiles = raw_smiles.strip()
        if not smiles:
            _invalid(row_index, raw_smiles, "empty SMILES")
            continue
        panel: dict[str, float] | None = None
        if needs_physchem:
            disable_log("rdApp.error")
            try:
                mol = Chem.MolFromSmiles(smiles)
            except Exception:  # noqa: BLE001 - RDKit can raise on hostile input
                mol = None
            finally:
                enable_log("rdApp.error")
            if mol is None:
                _invalid(row_index, raw_smiles, "unparsable SMILES")
                continue
            try:
                panel = physchem_panel(mol)
            except DataValidationError:
                _invalid(row_index, raw_smiles, "unparsable SMILES")
                continue
            except Exception as exc:  # noqa: BLE001 - defensive accounting
                _invalid(
                    row_index, raw_smiles,
                    f"physchem panel failed: {exc}",
                )
                continue

        properties: dict[str, float] = {}
        failed_reason: str | None = None
        for spec in specs:
            prop = spec["property"]
            if spec["source"] == "provided_column":
                raw_value = column_values[prop][row_index]
                if isinstance(raw_value, bool):
                    value = float(raw_value)
                else:
                    try:
                        value = float(raw_value)
                    except (TypeError, ValueError):
                        failed_reason = (
                            f"property {prop!r} is not a finite number"
                        )
                        break
                if not math.isfinite(value):
                    failed_reason = (
                        f"property {prop!r} is not a finite number"
                    )
                    break
            else:
                assert panel is not None  # guarded by needs_physchem
                value = float(panel[prop])
                if not math.isfinite(value):
                    failed_reason = (
                        f"property {prop!r} is not a finite number"
                    )
                    break
            properties[prop] = value
        if failed_reason is not None:
            _invalid(row_index, raw_smiles, failed_reason)
            continue

        desirability = {
            spec["property"]: _individual_desirability(
                properties[spec["property"]], spec
            )
            for spec in specs
        }
        if any(value <= 0.0 for value in desirability.values()):
            score = 0.0
        else:
            total_weight = sum(spec["weight"] for spec in specs)
            score = math.exp(
                sum(
                    spec["weight"]
                    * math.log(desirability[spec["property"]])
                    for spec in specs
                )
                / total_weight
            )
        violations = [
            text
            for text in (
                _violation(properties[spec["property"]], spec)
                for spec in specs
            )
            if text is not None
        ]
        rows.append({
            "row": row_index,
            "smiles": smiles[:_MAX_SMILES_CHARS],
            "properties": properties,
            "desirability": desirability,
            "score": float(score),
            "feasible": not violations,
            "violations": violations,
        })

    n_valid = len(rows)
    n_feasible = sum(1 for row in rows if row["feasible"])
    rows.sort(key=lambda row: (not row["feasible"], -row["score"], row["row"]))
    return {
        "schema": MPO_SCHEMA,
        "backend": "pharmaml.ml.mpo.score_mpo",
        "smiles_column": smiles_column,
        "constraints": specs,
        "n_rows": total_rows,
        "n_valid": n_valid,
        "n_invalid": n_invalid,
        "n_feasible": n_feasible,
        "invalid_rows": invalid_rows,
        "rows": rows[:_MAX_ROWS],
        "rows_truncated": n_valid > _MAX_ROWS,
        "best": rows[0] if rows and rows[0]["feasible"] else None,
        "notes": list(_NOTES),
    }
