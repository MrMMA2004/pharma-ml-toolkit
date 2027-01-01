"""Docking command bodies for the pharmaml CLI (the r467 split).

The eleven ``_cmd_docking_*`` handler bodies (scan/check/preparation,
the dpf/gpf/vina probes, rescore and the campaign pair), moved verbatim
from the r466 ``cli_commands`` module when it split along its command
families; :mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse
from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_docking_scan(args: argparse.Namespace) -> int:
    from pharmaml.docking.parsing import scan_docking_directory
    from pharmaml.utils.io import write_table

    summary = scan_docking_directory(args.directory, log_name=args.log_name)
    print(summary.head(20).to_string(index=False))
    if args.out:
        # write_table falls back to CSV for unknown extensions: report
        # the path it RETURNS (26-R5).
        written = write_table(summary, args.out)
        print(f"saved -> {written}")
    return 0


def _cmd_docking_check(args: argparse.Namespace) -> int:
    from pharmaml.docking.parsing import check_docking_completion
    from pharmaml.utils.io import write_table

    audit = check_docking_completion(args.directory, log_name=args.log_name)
    print(audit.to_string(index=False))
    problems = int((audit["status"] != "OK").sum())
    if args.out:
        # write_table falls back to CSV for unknown extensions: report
        # the path it RETURNS (26-R5).
        written = write_table(audit, args.out)
        print(f"saved -> {written}")
    return 1 if problems else 0


def _cmd_docking_prep_ligands(args: argparse.Namespace) -> int:
    from pharmaml.docking import prepare_ligand_library

    report = prepare_ligand_library(
        args.ligands,
        args.out,
        smiles_col=args.smiles_col,
        name_col=args.name_col,
        folder_naming=args.naming,
    )
    print(report.library)
    print()
    print(report)
    if report.n_failed:
        # prepare_ligand_library already wrote failed_smiles.csv next to
        # the campaign (rar parity); just point the user at it.
        print(f"failed ligands -> {report.root / 'failed_smiles.csv'}")
        return 1
    return 0


def _cmd_docking_prep_protein(args: argparse.Namespace) -> int:
    from pharmaml.docking import prepare_protein

    altloc = args.altloc
    if altloc and altloc.lower() != "first":
        altloc = altloc.strip().upper()  # accept 'b' as 'B'
    report = prepare_protein(
        args.protein,
        args.out,
        keep_hetatm=args.keep_hetatm,
        chain=args.chain,
        default_altloc=altloc,
    )
    print(report)
    print(f"receptor -> {report.output_pdbqt}")
    return 0


def _cmd_docking_dpf(args: argparse.Namespace) -> int:
    from pharmaml.docking import write_dpf

    dpf_path = write_dpf(
        args.ligand,
        receptor_file=args.receptor,
        output_path=args.out,
        ga_run=args.ga_runs,
    )
    print(f"dpf -> {dpf_path}")
    return 0


def _cmd_docking_collect(args: argparse.Namespace) -> int:
    from pharmaml.docking import collect_files

    filename = args.filename
    if filename is None and args.pattern is None:
        filename = "r.dlg"  # rar default (extaacer.py / dlg_extracter.py)
    report = collect_files(
        args.dir,
        filename=filename,
        pattern=args.pattern,
        out_dir=args.out,
        dry_run=args.dry_run,
    )
    print(report.to_string(index=False))
    n_copied = int(report["copied"].sum()) if not report.empty else 0
    print(
        f"{len(report)} match(es), {n_copied} copied"
        + (" (dry run)" if args.dry_run else "")
    )
    return 0


def _cmd_docking_torsion(args: argparse.Namespace) -> int:
    from pharmaml.docking import scan_torsion_consistency

    report = scan_torsion_consistency(args.dir)
    print(report.to_string(index=False))
    return 0


def _cmd_docking_gpf_scan(args: argparse.Namespace) -> int:
    from pharmaml.docking import scan_gpf_ligand_types

    report = scan_gpf_ligand_types(args.dir)
    print(report.to_string(index=False))
    return 0


def _cmd_docking_vina_scan(args: argparse.Namespace) -> int:
    from pharmaml.docking import scan_vina_directory

    report = scan_vina_directory(args.dir)
    print(report.to_string(index=False))
    return 0


def _cmd_docking_rescore(args: argparse.Namespace) -> int:
    """Combine a summary table's evidence columns into a consensus ranking."""
    from pathlib import Path

    from pharmaml.docking import consensus_breakdown
    from pharmaml.exceptions import DataValidationError
    from pharmaml.utils.io import read_table, write_table

    frame = read_table(args.data)
    columns = [c.strip() for c in args.columns.split(",") if c.strip()]
    weights: list[float] | None = None
    if args.weights:
        try:
            weights = [float(w) for w in args.weights.split(",")]
        except ValueError as exc:
            raise DataValidationError(
                f"--weights must be comma-separated numbers ({args.weights!r})"
            ) from exc
    higher_is_better: dict[str, bool] = {}
    for names, value in ((args.higher, True), (args.lower, False)):
        if names:
            higher_is_better.update(
                {n.strip(): value for n in names.split(",") if n.strip()}
            )

    breakdown = consensus_breakdown(
        frame, columns, weights=weights,
        higher_is_better=higher_is_better or None,
    )
    rescored = frame.copy()
    for column in breakdown.columns:
        rescored[column] = breakdown[column].to_numpy()
    rescored = rescored.sort_values(
        "consensus", ascending=False, na_position="last"
    ).reset_index(drop=True)

    source = Path(args.data)
    out = Path(args.out) if args.out else source.with_name(f"{source.stem}_rescored.csv")
    written = write_table(rescored, out)

    # the introspection lines: which evidence, which direction, which weight.
    directions = higher_is_better or {}
    recipe = ", ".join(
        f"{col} ({'higher' if directions.get(col, not col.endswith(('energy', 'affinity'))) else 'lower'}=better"
        + (f", weight {w:g}" if weights else "")
        + ")"
        for col, w in zip(columns, weights or [1.0] * len(columns))
    )
    print(rescored.head(max(args.top, 0)).to_string(index=False))
    print(f"\nevidence: {recipe}")
    print(
        f"{len(rescored)} ligand(s) rescored -> {written} "
        "(consensus = weighted mean of the _norm columns, higher is better)"
    )

    if args.plots or args.pdf_report:
        from pharmaml.viz import plot_consensus_ranking, save_visual_bundle

        figures: dict[str, Any] = {
            "consensus_ranking": plot_consensus_ranking(rescored)
        }
        try:
            # scan-shaped tables also carry the energy landscape; a
            # consensus-only table simply skips it (the feature_importance
            # skip pattern from ml train --plots).
            from pharmaml.viz import plot_energy_distribution

            figures["energy_distribution"] = plot_energy_distribution(rescored)
        except DataValidationError:
            pass
        written_bundle = save_visual_bundle(
            figures,
            tables={"consensus_breakdown": rescored},
            out_dir=args.out_dir,
            title=f"pharmaml docking rescore — {len(columns)} evidence column(s)",
            subtitle=f"{recipe} — {source.name}",
            pdf_report=args.pdf_report,
        )
        bundle_dir = Path(args.out_dir)
        print(f"plots:    {bundle_dir / 'report.html'} (+{len(written_bundle) - 1} files)")
        if args.pdf_report:
            print(f"pdf:      {bundle_dir / 'report.pdf'}")
    return 0


def _cmd_docking_campaign_status(args: argparse.Namespace) -> int:
    import json

    from pharmaml.docking.campaign_status import inspect_vina_campaign

    result = inspect_vina_campaign(args.dir, check_originals=args.check_originals)
    print(json.dumps(result, indent=2, allow_nan=False))
    return 0  # Readable inspection, not an assertion that the campaign is complete or safe.


def _cmd_docking_campaign(args: argparse.Namespace) -> int:
    """Dispatch ``pharmaml docking campaign <verb>`` sub-commands."""
    from pharmaml.docking import (
        cleanup_tree,
        delete_named_files,
        distribute_files,
        list_file_names,
        reindex_by_number,
    )

    verb = args.campaign_command
    if verb == "list":
        names = list_file_names(args.dir, extension=args.ext, out_path=args.out)
        for name in names:
            print(name)
        print(f"{len(names)} file stem(s)")
        return 0
    if verb == "distribute":
        written = distribute_files(args.files, args.dir, overwrite=args.overwrite)
        for destination in written:
            print(destination)
        print(
            f"{len(written)} cop(y/ies) written"
            + (" (overwrite on)" if args.overwrite else "")
        )
        return 0
    if verb == "cleanup":
        report = cleanup_tree(
            args.dir,
            keep=args.keep,
            keep_pattern=args.keep_pattern,
            remove_empty=args.remove_empty,
            dry_run=args.dry_run,
        )
        print(report.to_string(index=False))
        n_deleted = int((report["action"] == "deleted").sum())
        n_dirs = int((report["action"] == "removed_dir").sum())
        print(
            f"{n_deleted} file(s) deleted, {n_dirs} director(y/ies) removed"
            + (" (dry run)" if args.dry_run else "")
        )
        return 0
    if verb == "delete-named":
        deleted = delete_named_files(args.dir, filename=args.name, dry_run=args.dry_run)
        print(
            f"{deleted} file(s) named {args.name!r} "
            + ("would be deleted (dry run)" if args.dry_run else "deleted")
        )
        return 0
    if verb == "reindex":
        from pharmaml.utils.io import read_table, write_table

        frame = read_table(args.data)
        result = reindex_by_number(
            frame,
            column=args.column,
            start=args.start,
            stop=args.stop,
            pattern=args.pattern,
        ).rename_axis("number")
        total = len(result)
        present = int(result[args.column].notna().sum())
        print(
            f"{present}/{total} ligand number(s) present in range "
            f"{args.start}..{args.stop}"
        )
        missing = [int(n) for n in result.index[result[args.column].isna()]]
        if missing and len(missing) <= 20:
            print("missing numbers: " + ", ".join(str(n) for n in missing))
        elif missing:
            print(f"{len(missing)} missing number(s) (not listed; more than 20)")
        if args.out:
            out_path = write_table(result, args.out, index=True)
            print(f"reindexed table -> {out_path}")
        else:
            print(result.to_string())
        return 0
    return 2  # pragma: no cover - argparse guards this


