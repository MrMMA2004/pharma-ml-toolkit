"""Chemistry command bodies for the pharmaml CLI (the r467 split).

The five ``_cmd_chem_*`` handler bodies (pIC50 conversion, descriptor
batches, RISM, comparison, merge), moved verbatim from the r466
``cli_commands`` module when it split along its command families;
:mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_chem_pic50(args: argparse.Namespace) -> int:
    from pharmaml.chem.converters import add_pic50_column
    from pharmaml.utils.io import read_table, write_table

    frame = read_table(args.data)
    converted = add_pic50_column(frame, source_col=args.column, unit=args.unit)
    out = Path(args.out) if args.out else Path(args.data).with_name(
        Path(args.data).stem + "_pic50.csv"
    )
    written = write_table(converted, out)
    print(f"pIC50 column added -> {written} ({len(converted)} rows)")
    return 0


def _cmd_chem_descriptors(args: argparse.Namespace) -> int:
    from pharmaml.chem.descriptors import compute_descriptors
    from pharmaml.utils.io import read_table, write_table

    frame = read_table(args.data)
    if args.smiles_col not in frame.columns:
        print(f"error: column {args.smiles_col!r} not found", file=sys.stderr)
        # 26-R5: exit 1, the convention every other CLI failure follows
        return 1
    descriptors = compute_descriptors(frame[args.smiles_col], descriptor_set=args.descriptor_set)
    # ``descriptors`` is indexed by *position* in the SMILES column, so the
    # join must be positional: aligning on the caller frame's index labels
    # would silently attach the wrong row's descriptors to any frame that
    # lacks a default RangeIndex.
    merged = frame.reset_index(drop=True).join(
        descriptors.drop(columns=["SMILES"]), how="left"
    )
    merged.index = frame.index
    out = Path(args.out) if args.out else Path(args.data).with_name(
        Path(args.data).stem + "_descriptors.csv"
    )
    # write_table falls back to CSV for unknown extensions (.dat -> .csv):
    # report the path it RETURNS, not the one the user typed (26-R5).
    written = write_table(merged, out)
    print(f"descriptors -> {written} ({descriptors.shape[1] - 1} columns)")
    return 0


def _cmd_chem_rism(args: argparse.Namespace) -> int:
    """`chem rism` — the 3D-RISM-KH solvation descriptor table.

    Mirrors ``chem descriptors`` (positional join, default
    ``<stem>_rism.csv`` output) so the two descriptor pipelines behave
    identically from the shell.
    """
    from pharmaml.chem.rism import RISM_DESCRIPTORS, compute_rism_descriptors
    from pharmaml.utils.io import read_table, write_table

    frame = read_table(args.data)
    if args.smiles_col not in frame.columns:
        print(f"error: column {args.smiles_col!r} not found", file=sys.stderr)
        return 1
    descriptors = compute_rism_descriptors(
        frame[args.smiles_col],
        solvent=args.solvent,
        temperature=args.temperature,
    )
    merged = frame.reset_index(drop=True).join(
        descriptors.drop(columns=["SMILES"]), how="left"
    )
    merged.index = frame.index
    out = Path(args.out) if args.out else Path(args.data).with_name(
        Path(args.data).stem + "_rism.csv"
    )
    written = write_table(merged, out)
    print(
        f"3D-RISM-KH descriptors -> {written} "
        f"({len(RISM_DESCRIPTORS)} columns, solvent={args.solvent}, "
        f"T={args.temperature:g} K, {len(descriptors)} valid molecules)"
    )
    return 0


def _cmd_chem_compare(args: argparse.Namespace) -> int:
    import pandas as pd

    from pharmaml.chem.tables import compare_tables

    comparison = compare_tables(
        args.data_a,
        args.data_b,
        column=args.column,
        strip_extension=not args.keep_extension,
        lowercase=not args.keep_case,
    )
    counts = comparison.summary()
    print(f"column {comparison.column!r}: " + ", ".join(
        f"{key}={counts[key]}" for key in ("common", "only_in_a", "only_in_b")
    ))
    for label, values in (
        ("common", comparison.common),
        ("only in A", comparison.only_in_a),
        ("only in B", comparison.only_in_b),
    ):
        if values:
            print(f"\n{label} ({len(values)}):")
            print("  " + "\n  ".join(values))
    if args.out:
        frame = pd.DataFrame(
            {
                f"only in {Path(args.data_a).name}": pd.Series(comparison.only_in_a),
                f"only in {Path(args.data_b).name}": pd.Series(comparison.only_in_b),
                "common": pd.Series(comparison.common),
            }
        )
        frame.to_csv(args.out, index=False)
        print(f"\ndifferences report -> {args.out}")
    if args.figure:
        from pharmaml.viz import close_figure, plot_table_comparison, save_figure

        fig = plot_table_comparison(
            comparison,
            labels=(Path(args.data_a).name, Path(args.data_b).name),
            title=f"Ligand-set reconciliation — column {comparison.column!r}",
        )
        figure_path = save_figure(fig, args.figure)
        close_figure(fig)
        print(f"overlap figure -> {figure_path}")
    return 0


def _cmd_chem_merge(args: argparse.Namespace) -> int:
    from pharmaml.chem.tables import merge_table_folder

    first_columns = (
        [c.strip() for c in args.first_columns.split(",") if c.strip()]
        if args.first_columns
        else None
    )
    merged = merge_table_folder(
        args.dir, extension=args.extension, out_path=args.out,
        first_columns=first_columns,
    )
    out = Path(args.out) if args.out else Path(args.dir) / "merged_output.csv"
    print(f"merged {len(merged)} rows x {merged.shape[1]} columns -> {out}")
    return 0


