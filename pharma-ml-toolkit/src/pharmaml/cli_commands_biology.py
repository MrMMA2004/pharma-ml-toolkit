"""Biology command bodies for the pharmaml CLI (the r467 split).

The ``_cmd_biology_*`` handler bodies (response audit, top biomarkers),
moved verbatim from the r466 ``cli_commands`` module when it split along
its command families; :mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_biology_response_audit(args: argparse.Namespace) -> int:
    """``pharmaml biology response-audit``: screen summary + audit + stats."""
    from pharmaml.biology import (
        audit_response_table,
        load_response_table,
        replicate_variability,
        summarize_compounds,
    )

    screen = load_response_table(
        args.data,
        cell_column=args.cell_column,
        compound_column=args.compound_column,
        tissue_column=args.tissue_column,
    )
    print(screen.summary())
    print("\naudit:")
    print(audit_response_table(screen).to_string(index=False))
    if args.replicate_cv:
        variability = replicate_variability(screen)
        if variability.empty:
            print(
                "\nreplicate variability: no duplicated "
                "(cell line, compound) pairs -- nothing to collapse"
            )
        else:
            print(
                "\nreplicate variability of duplicated pairs "
                "(pre-collapse; cv_pct = std / |mean| * 100):"
            )
            print(variability.to_string(index=False))
    metric = args.metric if args.metric is not None else screen.metrics[0]
    print(f"\nper-compound summary (metric {metric!r}):")
    print(summarize_compounds(screen, metric).to_string())
    return 0


def _cmd_biology_top_biomarkers(args: argparse.Namespace) -> int:
    """``pharmaml biology top-biomarkers``: expression vs. one drug."""
    import pandas as pd

    from pharmaml.biology import (
        direction_of_association,
        sensitivity_associations,
        top_biomarkers,
    )
    from pharmaml.biology.response import load_response_table
    from pharmaml.exceptions import DataValidationError
    from pharmaml.utils.io import read_table, write_table

    if args.lower_is_sensitive and args.higher_is_sensitive:
        raise DataValidationError(
            "pass at most one of --lower-is-sensitive / "
            "--higher-is-sensitive (they are opposites)"
        )
    lower_is_sensitive = not args.higher_is_sensitive

    screen = load_response_table(
        args.response,
        cell_column=args.cell_column,
        compound_column=args.compound_column,
        metrics=[args.response_column],
    )
    compounds = screen.compounds
    if args.compound is not None:
        if args.compound not in compounds:
            raise DataValidationError(
                f"compound {args.compound!r} not found in the response table "
                f"-- available compounds: {compounds}"
            )
        chosen = args.compound
    elif len(compounds) == 1:
        chosen = compounds[0]
    else:
        shown = ", ".join(compounds[:5])
        more = " ..." if len(compounds) > 5 else ""
        raise DataValidationError(
            f"response table holds {len(compounds)} compound(s) ({shown}{more}) "
            "-- pass --compound to pick one"
        )

    subset = screen.frame[screen.frame[screen.compound_col] == chosen]
    if subset[screen.cell_col].duplicated().any():
        n_dup = int(subset[screen.cell_col].duplicated().sum())
        _LOG.warning(
            "%d replicate row(s) for compound %r -- collapsed by median",
            n_dup,
            chosen,
        )
        # dropna=False keeps rows whose cell-line identifier is missing
        # as their own group (warn-don't-drop); the correlation
        # alignment then reports them as unmatched.
        subset = subset.groupby(
            screen.cell_col, as_index=False, dropna=False
        ).agg({args.response_column: "median"})
    response = subset.set_index(screen.cell_col)[args.response_column]
    if int(response.notna().sum()) < 3:
        raise DataValidationError(
            f"only {int(response.notna().sum())} non-NaN response value(s) for "
            f"compound {chosen!r} -- at least 3 are needed to correlate"
        )

    expression = read_table(args.expression)
    if args.cell_column in expression.columns:
        expression = expression.set_index(args.cell_column)
    elif not pd.api.types.is_numeric_dtype(expression[expression.columns[0]]):
        first = expression.columns[0]
        _LOG.debug(
            "Using expression column %r as the cell-line index", first
        )
        expression = expression.set_index(first)
    else:
        raise DataValidationError(
            "cannot identify a cell-line column in the expression table -- "
            f"name it {args.cell_column!r} or make the first column hold the "
            "cell-line identifiers"
        )

    associations = sensitivity_associations(
        expression, response, method=args.method
    )
    hits = top_biomarkers(associations, n=args.top).copy()
    hits["direction"] = [
        direction_of_association(rho, lower_is_sensitive=lower_is_sensitive)
        for rho in hits["rho"]
    ]
    print(f"compound : {chosen} ({len(response)} cell line(s))")
    print(f"response : column {args.response_column!r}, method {args.method}")
    print(
        f"genes    : {expression.shape[1]} correlated, "
        f"{int(associations['significant'].sum())} significant (FDR)"
    )
    print()
    print(hits.to_string(index=False))
    if args.out:
        written = write_table(hits, args.out)
        print(f"\nbiomarkers -> {written}")
    return 0


#: Column names accepted for the generative ``--seeds`` table (case-insensitive;
#: mirrors ``pharmaml.docking.ligands.SMILES_COLUMN_CANDIDATES``).
