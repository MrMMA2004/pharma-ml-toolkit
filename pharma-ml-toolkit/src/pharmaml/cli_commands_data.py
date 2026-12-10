"""Data command bodies for the pharmaml CLI (the r467 split).

The ``pharmaml data`` handler bodies and their private bridge helpers
(``_smi_bridge_frame``, ``_sdf_drop_exit``, the split-audit table reader),
moved verbatim from the r466 ``cli_commands`` module when it split along
its command families; :mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_data_inspect(args: argparse.Namespace) -> int:
    from pharmaml.data import load_dataset

    dataset = load_dataset(args.data, target=args.target)
    print(dataset.summary())
    if args.head > 0:
        print(f"\nfirst {args.head} row(s):")
        print(dataset.frame.head(args.head).to_string(index=False))
    return 0


def _cmd_data_split(args: argparse.Namespace) -> int:
    from pharmaml.data import split_table

    result = split_table(
        path=args.data,
        target=args.target,
        test_size=args.test_size,
        val_size=args.val_size,
        stratify=not args.no_stratify,
        random_state=args.seed,
    )
    out_dir = args.out_dir or str(Path(args.data).parent)
    prefix = args.prefix or Path(args.data).stem
    result.write(out_dir, prefix)
    print(result)
    return 0


def _read_split_audit_table(path: Path, delimiter: str | None):
    """Compatibility wrapper around the identifier-preserving reader."""
    from pharmaml.utils.identifier_table import read_identifier_table

    return read_identifier_table(path, delimiter)


def _cmd_data_audit_splits(args: argparse.Namespace) -> int:
    """Audit exact identifier overlaps without printing raw identifiers."""
    import json
    import os
    import re

    from pharmaml.exceptions import DataValidationError
    from pharmaml.ml.split_audit import audit_split_overlap

    if len(args.partition) < 2:
        raise DataValidationError("at least two --partition NAME=PATH arguments are required")
    if len(set(args.key)) != len(args.key) or any(not key.strip() for key in args.key):
        raise DataValidationError("--key columns must be nonempty and unique")
    partitions: dict[str, list[Any]] = {}
    for specification in args.partition:
        name, separator, path_text = specification.partition("=")
        if not separator or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", name) or not path_text:
            raise DataValidationError("--partition must be NAME=PATH with a simple nonempty name")
        if name in partitions:
            raise DataValidationError(f"duplicate partition name: {name}")
        frame = _read_split_audit_table(Path(path_text), args.delimiter)
        missing = [key for key in args.key if key not in frame.columns]
        if missing:
            raise DataValidationError(f"partition {name!r} is missing key column(s): {', '.join(missing)}")
        selected = frame.loc[:, args.key]
        partitions[name] = (selected.iloc[:, 0].tolist() if len(args.key) == 1
                            else list(selected.itertuples(index=False, name=None)))
    report = audit_split_overlap(partitions)
    if args.details_json:
        output = Path(args.details_json)
        if output.suffix.lower() != ".json":
            raise DataValidationError("--details-json must end in .json")
        payload = {
            "key_columns": args.key,
            "partition_names": list(report.partition_names),
            "shared_keys": [
                {"key": item.key, "counts": dict(zip(report.partition_names, item.counts, strict=True))}
                for item in report.shared_keys
            ],
        }
        try:
            fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(payload, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
        except OSError as exc:
            raise DataValidationError(f"Cannot write new details file {output}: {exc}") from exc
    print(f"shared keys: {report.n_shared_keys}")
    for name, rows, duplicate, overlap in zip(
        report.partition_names, report.partition_rows, report.duplicate_rows,
        report.overlap_rows, strict=True,
    ):
        print(f"{name}: rows={rows} duplicate_rows={duplicate} overlap_rows={overlap}")
    print("pairwise shared unique keys:")
    print(report.pairwise_dataframe().to_string())
    if args.details_json:
        print(f"details: {args.details_json} (contains raw identifiers)")
    return 3 if report.has_overlap else 0


def _smi_bridge_frame(path: Path):
    """Read a ``.smi`` file into a SMILES/ID table (CLI-internal bridge).

    Lets ``--data x.smi --to sdf|smi`` reuse the table converters
    without a temporary CSV on disk (the legacy two-step workflow).
    """
    import pandas as pd

    from pharmaml.exceptions import DataValidationError

    rows: list[tuple[str, str]] = []
    with open(path, "r", encoding="utf-8", errors="ignore") as handle:
        for line in handle:
            parts = line.strip().split()
            if not parts:
                continue
            rows.append((parts[0], " ".join(parts[1:])))
    frame = pd.DataFrame(rows, columns=["SMILES", "ID"])
    if frame.empty:
        raise DataValidationError(f"no SMILES lines found in {path}")
    return frame


def _sdf_drop_exit(frame: Any) -> int:
    """Exit code for an SDF -> table conversion that dropped records.

    Mirrors the ``table_to_sdf`` CLI convention: any dropped record is
    reported on stderr and makes the command exit 1 -- surviving rows
    were converted, but data was lost and the user must know.
    """
    dropped = int(frame.attrs.get("sdf_dropped_records", 0))
    total = int(frame.attrs.get("sdf_total_records", 0))
    if dropped:
        print(
            f"{dropped} of {total} SDF records unparseable and dropped",
            file=sys.stderr,
        )
        return 1
    return 0


def _cmd_data_convert(args: argparse.Namespace) -> int:
    from pharmaml.chem.converters import (
        sdf_to_table,
        smi_to_csv,
        table_to_sdf,
        table_to_smi,
    )
    from pharmaml.exceptions import DataValidationError
    from pharmaml.utils.io import read_table, write_table

    src = Path(args.data)
    target = args.to
    suffix = src.suffix.lower()
    out = Path(args.out) if args.out else src.with_suffix(f".{target}")

    if suffix == ".smi":
        if target == "csv":
            written = smi_to_csv(src, out)
            print(f"converted {src.name} -> {written}")
            return 0
        if target == "smi":
            raise DataValidationError(
                f"input {src.name} is already a .smi file -- nothing to convert"
            )
        frame = _smi_bridge_frame(src)
        report = table_to_sdf(
            frame,
            out,
            smiles_col=args.smiles_col,
            name_col=args.name_col,
            embed3d=not args.no_3d,
        )
    elif suffix == ".sdf":
        if target == "sdf":
            raise DataValidationError(
                f"input {src.name} is already an SDF file -- use --to csv or --to smi"
            )
        if target == "csv":
            frame = sdf_to_table(src, out=out, smiles_col=args.smiles_col)
            print(f"converted {src.name} -> {out} ({len(frame)} molecules)")
            return _sdf_drop_exit(frame)
        frame = sdf_to_table(src, smiles_col=args.smiles_col)
        name_col = args.name_col or ("name" if "name" in frame.columns else None)
        written = table_to_smi(
            frame, out, smiles_col=args.smiles_col, name_col=name_col
        )
        print(f"converted {src.name} -> {written} ({len(frame)} molecules)")
        return _sdf_drop_exit(frame)
    else:  # CSV/TSV/Excel table input
        if target == "smi":
            written = table_to_smi(
                src, out, smiles_col=args.smiles_col, name_col=args.name_col
            )
            print(f"converted {src.name} -> {written}")
            return 0
        if target == "csv":
            if suffix == ".csv":
                # same-format guard (26-R5): csv -> csv used to rewrite the
                # INPUT in place (semicolon -> comma, exit 0)
                raise DataValidationError(
                    f"input {src.name} is already a CSV file -- nothing to convert"
                )
            frame = read_table(src)
            written = write_table(frame, out)
            print(f"converted {src.name} -> {written} ({len(frame)} rows)")
            return 0
        report = table_to_sdf(
            src,
            out,
            smiles_col=args.smiles_col,
            name_col=args.name_col,
            embed3d=not args.no_3d,
        )

    # --to sdf: full audit + output path; invalid SMILES -> exit 1
    print(report)
    print(f"output -> {report.output_sdf}")
    if report.failures:
        print(
            f"{report.failures} invalid SMILES skipped: "
            f"{report.failed_smiles}",
            file=sys.stderr,
        )
        return 1
    return 0


