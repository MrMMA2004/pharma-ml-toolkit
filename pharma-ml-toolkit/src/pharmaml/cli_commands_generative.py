"""Generative command bodies for the pharmaml CLI (the r467 split).

The ``_cmd_generative_*`` handler bodies with the seed plumbing and the
SMILES column contract, moved verbatim from the r466 ``cli_commands``
module when it split along its command families;
:mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse
import math
from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


_GENERATIVE_SMILES_COLUMNS = (
    "smiles",
    "smile",
    "canonical_smiles",
    "smiles_nostereo",
    "smiles_no_stereo",
    "smiles_string",
    "canonical",
)


def _generative_seed_smiles(args: argparse.Namespace) -> list[str] | None:
    """Collect seed molecules from ``--seeds`` (table) + ``--seed-smiles``."""
    from pharmaml.exceptions import DataValidationError
    from pharmaml.utils.io import read_table

    seeds: list[str] = []
    if args.seeds:
        frame = read_table(args.seeds)
        lowered = {str(col).strip().lower(): col for col in frame.columns}
        smiles_col = next(
            (lowered[candidate] for candidate in _GENERATIVE_SMILES_COLUMNS
             if candidate in lowered),
            None,
        )
        if smiles_col is None:
            # Silent first-column guessing produced baffling downstream
            # errors (drug *names* parsed as SMILES); name the columns instead.
            raise DataValidationError(
                f"no SMILES column found in {args.seeds} -- available "
                f"columns: {list(frame.columns)} (expected one of "
                f"{list(_GENERATIVE_SMILES_COLUMNS)})"
            )
        seeds.extend(str(value) for value in frame[smiles_col].dropna().tolist())
    if args.seed_smiles:
        seeds.extend(
            part.strip() for part in args.seed_smiles.split(",") if part.strip()
        )
    return seeds or None


def _generative_objective(recipe: str, seeds: list[str] | None) -> tuple[Any, str]:
    """Build the recipe's scoring objective (plus a one-line description)."""
    from pharmaml.generative import (
        LogPBandObjective,
        MolecularWeightBandObjective,
        MultiObjective,
        NoveltyObjective,
        QedObjective,
        SimilarityObjective,
        TpsaBandObjective,
    )

    if recipe == "qed":
        return QedObjective(), "QED drug-likeness"
    if recipe == "logp":
        return LogPBandObjective(1.0, 3.0), "Crippen LogP band [1, 3]"
    if recipe == "druglike":
        objective = MultiObjective(
            [
                QedObjective(),
                MolecularWeightBandObjective(150, 450),
                TpsaBandObjective(30, 90),
            ]
        )
        return objective, "QED x MW(150-450) x TPSA(30-90) multi-objective"
    if recipe == "novel":
        # the 'druglike' recipe plus a hard anti-rediscovery constraint:
        # any corpus look-alike (novelty 0) vetoes the whole molecule.
        objective = MultiObjective(
            [
                QedObjective(),
                MolecularWeightBandObjective(150, 450),
                TpsaBandObjective(30, 90),
                NoveltyObjective(),
            ]
        )
        return (
            objective,
            "QED x MW(150-450) x TPSA(30-90) x novelty multi-objective",
        )
    from pharmaml.exceptions import DataValidationError

    if not seeds:
        raise DataValidationError(
            "the 'similar' recipe needs seed molecules -- pass "
            "--seeds PATH.csv (a table with a SMILES column) or "
            "--seed-smiles \"CCO,CCN\""
        )
    objective = MultiObjective(
        [SimilarityObjective(seeds[0]), QedObjective()], weights=[0.7, 0.3]
    )
    return objective, f"0.7 x similarity to {seeds[0]!r} + 0.3 x QED"


def _cmd_generative_run(args: argparse.Namespace) -> int:
    """``pharmaml generative run``: optimise molecules toward a recipe.

    With ``--plot PATH`` the run's own learning-curve figure is saved
    alongside the leaderboard: the GA's operator trajectory (needs
    ``--adaptive-operators``) or the RL run's prior-drift introspection
    (agent-vs-prior log-probabilities, the squared drift the anchor
    penalises, the exploration entropy).  With ``--pareto``
    (multi-objective recipes) the Pareto front -- the non-dominated
    trade-off molecules -- is extracted and printed after it,
    ``--pareto-plot PATH`` saves the trade-off scatter, and
    ``--pareto-keep N`` prunes an unwieldy front to its most isolated
    members (NSGA-II crowding distance).
    """
    from pharmaml.exceptions import DataValidationError
    from pharmaml.generative import DEFAULT_CORPUS, GeneticOptimizer, ReinventOptimizer
    from pharmaml.utils.io import write_table

    scaffold = bool(getattr(args, "scaffold", False))
    if scaffold and args.method != "ga":
        raise DataValidationError(
            "--scaffold selects the GA's scaffold-preserving mutation mode and "
            f"applies to --method ga only (got --method {args.method!r})"
        )
    scaffold_hop = bool(getattr(args, "scaffold_hop", False))
    if scaffold_hop and args.method != "ga":
        raise DataValidationError(
            "--scaffold-hop selects the GA's BREED-style scaffold-hop "
            "crossover and applies to --method ga only (got --method "
            f"{args.method!r})"
        )
    topology = bool(getattr(args, "topology", False))
    if topology and args.method != "ga":
        raise DataValidationError(
            "--topology selects the GA's ring-topology mutation mode and "
            f"applies to --method ga only (got --method {args.method!r})"
        )
    if topology and scaffold:
        raise DataValidationError(
            "--topology and --scaffold select different GA mutation modes "
            "-- pick one (topology: ring-size moves; scaffold: Murcko "
            "decoration resampling)"
        )
    adaptive_operators = bool(getattr(args, "adaptive_operators", False))
    if adaptive_operators and args.method != "ga":
        raise DataValidationError(
            "--adaptive-operators selects the GA's adaptive operator "
            "selection and applies to --method ga only (got --method "
            f"{args.method!r})"
        )
    plot_path = getattr(args, "plot", None)
    if plot_path and args.method == "ga" and not adaptive_operators:
        raise DataValidationError(
            "--plot draws the operator trajectory an adaptive run collects "
            "-- re-run with --adaptive-operators (a uniform run's operator "
            "mix is fixed, so it has no trajectory to draw; an RL run's "
            "--plot draws its prior-drift introspection instead)"
        )
    sa_weight = getattr(args, "sa_weight", None)
    if sa_weight is not None and (not math.isfinite(sa_weight) or sa_weight <= 0):
        raise DataValidationError("--sa-weight must be a finite positive number")
    pareto = bool(getattr(args, "pareto", False))
    pareto_plot_path = getattr(args, "pareto_plot", None)
    if pareto_plot_path and not pareto:
        raise DataValidationError(
            "--pareto-plot saves the trade-off scatter --pareto extracts; "
            "re-run with --pareto"
        )
    if pareto and args.recipe in ("qed", "logp") and sa_weight is None:
        raise DataValidationError(
            f"the {args.recipe!r} recipe optimises a single objective -- a "
            "Pareto front needs a multi-objective recipe (druglike, novel "
            "or similar), where the leaderboard's blended ranking hides "
            "the trade-offs"
        )
    pareto_keep = getattr(args, "pareto_keep", None)
    if pareto_keep is not None and not pareto:
        raise DataValidationError(
            "--pareto-keep prunes the front --pareto extracts; re-run "
            "with --pareto"
        )
    if pareto_keep is not None and pareto_keep < 1:
        raise DataValidationError(
            f"--pareto-keep must be at least 1, got {pareto_keep}"
        )

    seeds = _generative_seed_smiles(args)
    objective, description = _generative_objective(args.recipe, seeds)
    if sa_weight is not None:
        from pharmaml.generative import MultiObjective, SAScoreObjective

        if isinstance(objective, MultiObjective):
            objective = MultiObjective(
                [*objective.objectives, SAScoreObjective()],
                weights=[*objective.weights, sa_weight],
            )
        else:
            objective = MultiObjective([objective, SAScoreObjective()], weights=[1.0, sa_weight])
        description += f" + SA reward (weight {sa_weight:g})"

    print(f"method   : {args.method} (objective: {description})")
    print(f"budget   : {args.iterations} iteration(s), seed {args.seed}")
    if sa_weight is not None:
        print("SA       : sa_score is a 0-1 reward, not raw SA; "
              "it estimates complexity, not synthesis feasibility")
    if scaffold:
        print("scaffold : on (Murcko framework kept, decorations resampled)")
    if scaffold_hop:
        print("hop      : on (BREED-style homologous-cut recombination)")
    if topology:
        print("topology : on (ring contraction/expansion mutations)")
    if adaptive_operators:
        print("adaptive : on (operator draws follow per-operator credit)")
    if seeds:
        print(f"seeds    : {len(seeds)} molecule(s) anchor the search")

    if args.method == "ga":
        result = GeneticOptimizer(
            objective,
            population_size=args.population,
            generations=args.iterations,
            mutation="topology" if topology else ("scaffold" if scaffold else "uniform"),
            crossover="scaffold_hop" if scaffold_hop else "splice",
            operator_selection="adaptive" if adaptive_operators else "uniform",
            seed=args.seed,
        ).optimize(seed_smiles=seeds)
    else:
        # Seeded RL: bias the on-the-fly prior's corpus toward the user's
        # molecules (de novo corpora stay untouched).
        corpus = list(dict.fromkeys([*seeds, *DEFAULT_CORPUS])) if seeds else None
        result = ReinventOptimizer(
            objective,
            corpus=corpus,
            iterations=args.iterations,
            batch_size=args.batch_size,
            prior_epochs=args.prior_epochs,
            seed=args.seed,
        ).optimize()

    print()
    print(result.summary())
    meta = result.metadata
    print(
        f"valid    : {meta.get('valid_generated', 0)} valid molecule(s), "
        f"{meta.get('unique_generated', 0)} unique, "
        f"{meta.get('elapsed_s', float('nan')):.1f}s"
    )
    if plot_path:
        # the run's own learning curve (the chem compare --figure idiom:
        # build, save via save_figure, close, echo the artifact) -- the
        # GA's operator trajectory, or the RL run's prior-drift story
        from pharmaml.viz import close_figure, save_figure
        from pharmaml.viz.generative_plots import (
            plot_operator_trajectory,
            plot_rl_introspection,
        )

        if args.method == "ga":
            figure = plot_operator_trajectory(result)
            caption = "adaptive operator trajectory"
        else:
            figure = plot_rl_introspection(result)
            caption = "RL prior-drift introspection"
        written_figure = save_figure(figure, plot_path)
        close_figure(figure)
        print(f"plot     : {written_figure} ({caption})")
    if result.is_empty():
        print("\nno valid molecule generated -- try more iterations "
              "or a higher --prior-epochs")
        return 0

    leaderboard = result.to_dataframe()
    shown = leaderboard.head(max(args.top, 0))
    print()
    print(shown.to_string(index=False))
    if args.out:
        written = write_table(leaderboard, args.out)
        print(f"\nleaderboard ({len(leaderboard)} molecules) -> {written}")
    if pareto and not result.is_empty():
        from pharmaml.generative import pareto_front

        front = pareto_front(result)
        if pareto_keep is not None:
            # NSGA-II crowding-distance selection: keep the trade-off
            # corners + the most isolated interiors, drop the crowd
            front = front.prune(pareto_keep)
        print()
        print(f"pareto   : {front}")
        deepest = max(
            (result.smiles.index(smiles) for smiles in front.smiles),
            default=0,
        ) + 1
        if deepest > 1:
            print(
                f"           deepest front member sits at leaderboard rank "
                f"{deepest} of {len(result)} -- a trade-off the blended "
                "ranking hides"
            )
        front_rows = max(args.top, 0)
        shown_front = front.to_dataframe().head(front_rows)
        print()
        print(shown_front.to_string(index=False))
        if len(front) > front_rows:
            print(
                f"\n(front truncated to {front_rows} of {len(front)} "
                "non-dominated molecules; raise --top or use --out for more)"
            )
        if pareto_plot_path:
            from pharmaml.viz import close_figure, save_figure
            from pharmaml.viz.generative_plots import plot_pareto_front

            x, y = front.objectives[0], front.objectives[1]
            figure = plot_pareto_front(result, x=x, y=y)
            written_figure = save_figure(figure, pareto_plot_path)
            close_figure(figure)
            print(
                f"\npareto plot: {written_figure} (front over {x} x {y}, "
                "dominated molecules muted)"
            )
    return 0


def _cmd_generative_corpus(args: argparse.Namespace) -> int:
    """``pharmaml generative corpus``: dump the bundled generation corpus."""
    import pandas as pd

    from pharmaml.generative import DEFAULT_CORPUS
    from pharmaml.utils.io import write_table

    frame = pd.DataFrame(
        {"index": range(len(DEFAULT_CORPUS)), "smiles": DEFAULT_CORPUS}
    )
    print(f"bundled generation corpus: {len(DEFAULT_CORPUS)} canonical SMILES")
    print(frame.to_string(index=False))
    if args.out:
        written = write_table(frame, args.out)
        print(f"\ncorpus -> {written}")
    return 0
