#!/usr/bin/env python3
"""Measure the offline connector parse+map lane on synthetic CSV data.

The upload cap (``MAX_UPLOAD_BYTES``, 64 MiB) was documented, not
measured. This tool writes a synthetic PubChem-style CSV of N rows, feeds
it through the same parse + ``map_pubchem_compounds`` path the route uses,
and prints rows, bytes, seconds and MiB/s as JSON. It makes no network
call and touches no user data.

Usage (from pharma-ml-toolkit/):

    python tools/benchmark_connector_import.py --rows 100000
"""

from __future__ import annotations

import argparse
import io
import json
import time

import pandas as pd

from pharmaml.connectors import PubChemColumnMapping, map_pubchem_compounds


def build_csv(rows: int) -> bytes:
    frame = pd.DataFrame(
        {
            "SMILES": [
                ("CCO", "c1ccccc1", "CCN", "CC(=O)O")[i % 4]
                for i in range(rows)
            ],
            "CID": range(1, rows + 1),
            "IUPACName": [f"compound-{i}" for i in range(rows)],
            "MolecularWeight": [46.07 + (i % 97) * 0.11 for i in range(rows)],
        }
    )
    return frame.to_csv(index=False).encode("utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", type=int, default=10_000)
    args = parser.parse_args()
    payload = build_csv(args.rows)
    started = time.perf_counter()
    text = payload.decode("utf-8-sig")
    source = pd.read_csv(io.StringIO(text))
    mapped = map_pubchem_compounds(source, PubChemColumnMapping())
    elapsed = time.perf_counter() - started
    mib = len(payload) / (1024 * 1024)
    print(
        json.dumps(
            {
                "rows_in": int(len(source)),
                "rows_out": int(len(mapped)),
                "bytes": len(payload),
                "seconds": round(elapsed, 4),
                "mib_per_second": round(mib / elapsed, 2) if elapsed else None,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
