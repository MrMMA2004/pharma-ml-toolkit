"""Pharma command bodies for the pharmaml CLI (the r467 split).

The three ``_cmd_pharma_*`` handler bodies (approvals, PK calculations,
dosage), moved verbatim from the r466 ``cli_commands`` module when it
split along its command families; :mod:`pharmaml.cli_commands`
re-exports the surface.
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_pharma_approvals(args: argparse.Namespace) -> int:
    from pharmaml.pharma.approvals import filter_approved_drugs

    names = filter_approved_drugs(
        list(args.data),
        drug_column=args.drug_column,
        approval_column=args.approval_column,
        approval_status=args.status,
        out_path=args.out,
    )
    print(f"{len(names)} unique drug name(s) with status {args.status!r}")
    for name in names:
        print(f"  {name}")
    if args.out:
        print(f"\ndrug list -> {args.out}")
    return 0


def _cmd_pharma_pk(args: argparse.Namespace) -> int:
    import json

    from pharmaml.pharma.pk import nca_summary
    from pharmaml.utils.io import read_table
    from pharmaml.utils.validation import require_columns

    frame = read_table(args.data)
    require_columns(frame, [args.time, args.conc])
    summary = nca_summary(frame[args.time].to_numpy(), frame[args.conc].to_numpy())
    payload = {
        k: (None if isinstance(v, float) and math.isnan(v) else v)
        for k, v in summary.as_dict().items()
    }
    print(json.dumps(payload, indent=2))
    if args.out:
        Path(args.out).write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"saved -> {args.out}")
    return 0


def _cmd_pharma_dose(args: argparse.Namespace) -> int:
    from pharmaml.pharma.dosage import loading_dose, maintenance_dose
    from pharmaml.pharma.pk import half_life, volume_of_distribution

    md = maintenance_dose(args.cl, args.target_css, args.tau, f=args.f)
    ld = loading_dose(args.vd, args.target_css, f=args.f)
    ke = args.cl / args.vd
    print(f"maintenance dose : {md:.2f} per {args.tau:g} h")
    print(f"loading dose     : {ld:.2f}")
    print(f"ke               : {ke:.4f} 1/h   (t1/2 = {half_life(ke):.2f} h)")
    print(f"Vd               : {volume_of_distribution(args.cl, ke):.2f} L")
    return 0


