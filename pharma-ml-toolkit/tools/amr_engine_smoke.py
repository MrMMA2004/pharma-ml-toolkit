#!/usr/bin/env python
"""The AMR engine smoke — a fast, dependency-light lane for CI runners.

Exercises the part24 Bacteriology & AMR surface end-to-end at the
engine level (no API server, no GUI): the demo cohort + AST panel
arithmetic, one breakpoint interpretation, the resistance gate, and
the Batch-5 ML lane (cohort generation + leakage-controlled training
with the known-answer floor). Runs on any OS with the toolkit core
installed — the windows-engine-integration CI job uses it to carry
the ``pharmaml.amr`` module through a windows-latest leg.

Exit 0 = every stage green; any failure raises with the honest reason.
"""

from __future__ import annotations

import sys

from pharmaml.amr import MODULE_STATUS
from pharmaml.amr.ast import parse_operator
from pharmaml.amr.breakpoints import default_registry, interpret
from pharmaml.amr.isolates import DEMO_AST_PANEL, IsolateRegistry
from pharmaml.amr.ml import generate_ml_cohort, train_resistance_model
from pharmaml.amr.models import (
    AMRModelRunSpec,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    StandardProvider,
)
from pharmaml.amr.taxonomy import get_organism


def main() -> int:
    # 1) the module board is honest
    assert MODULE_STATUS["amr_machine_learning"]["state"].startswith(
        "implemented"
    ), "the ML module must report implemented"

    # 2) the demo cohort + one interpretation through the versioned engine
    registry = IsolateRegistry()
    summary = registry.load_demo_cohort()
    assert summary["synthetic"] is True and summary["loaded"] == 12
    iso = registry.get("ISO-000001")
    assert iso is not None
    organism = get_organism(iso.tax_id)
    assert organism is not None
    isolate_id, antimicrobial, method, reported, unit = DEMO_AST_PANEL[0]
    value = float(reported)
    observation = ASTObservation(
        isolate_id=isolate_id,
        antimicrobial=antimicrobial,
        method=ASTMethod(method),
        value=value,
        unit=ASTValueUnit(unit),
        operator=parse_operator(""),
    )
    result = interpret(
        observation,
        ";".join(s for s in (organism.scientific_name, organism.organism_group) if s),
        default_registry(),
        provider=StandardProvider.EUCAST,
    )
    assert result.category in ("S", "I", "R"), result.category

    # 3) the ML lane: cohort + leakage-controlled training + the floor
    cohort, cohort_summary = generate_ml_cohort(
        1280, "oxacillin", n_subjects=40, seed=20261202
    )
    assert cohort_summary["synthetic"] is True
    spec = AMRModelRunSpec(
        organism="Staphylococcus aureus",
        antimicrobial="oxacillin",
        feature_set="mecA/mecC presence",
        split_policy="subject-grouped; site-B external, never trained",
        label_source="deterministic synthetic rule (demo)",
    )
    trained = train_resistance_model(spec, cohort)
    by_split = {m.split: m for m in trained.metrics}
    assert by_split["holdout"].accuracy >= 0.75, by_split["holdout"]
    assert by_split["external-site-B"].balanced_accuracy >= 0.70
    report = trained.leakage.as_dict()
    assert report["subject_overlap_empty"] and not report["external_in_train"]
    assert report["repeat_isolates_grouped"]

    print("AMR-ENGINE-SMOKE-DONE demo=12 isolates, interp="
          f"{result.category}, ml holdout acc="
          f"{by_split['holdout'].accuracy:.3f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
