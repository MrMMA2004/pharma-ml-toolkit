#!/usr/bin/env python3
"""R475 queue-closure verification, probe one: every large-file-queue split
family's hub surface resolves.  Eleven hubs (r465-r474): each hub imports,
its __all__ resolves from the hub alone, and the expected name count holds.
"""
from __future__ import annotations

import sys
sys.path.insert(0, "/home/z/my-project/pharma-ml-toolkit/src")

FAMILIES = [
    # (hub module, expected __all__ count, the split round)
    ("pharmaml.ml.catalog", 20, "r465"),
    ("pharmaml.viz.ml_plots", None, "r466"),
    ("pharmaml.cli", None, "r466"),
    ("pharmaml.cli.commands", None, "r467"),
    ("pharmaml.chem.features", None, "r468"),
    ("pharmaml.ml.tuner", None, "r469"),
    ("pharmaml.ml.xai", 45, "r470"),
    ("pharmaml.ml.explain", 15, "r471"),
    ("pharmaml.chem.molgraph", 24, "r472"),
    ("pharmaml.ml.rsm", 24, "r473"),
    ("pharmaml.generative.genetic", 2, "r474"),
]

fails = 0
for mod_name, expected, rnd in FAMILIES:
    try:
        mod = __import__(mod_name, fromlist=["__all__"])
        names = getattr(mod, "__all__", None)
        if names is None:
            print(f"OK  {rnd} {mod_name}: imports clean (no __all__)")
            continue
        missing = [n for n in names if not hasattr(mod, n)]
        status = "OK " if not missing else "FAIL"
        if missing:
            fails += 1
        expect_note = ""
        if expected is not None and len(names) != expected:
            status = "FAIL"
            fails += 1
            expect_note = f" (expected {expected})"
        print(f"{status} {rnd} {mod_name}: __all__ {len(names)} names{expect_note}"
              + (f" MISSING {missing}" if missing else ""))
    except Exception as e:
        fails += 1
        print(f"FAIL {rnd} {mod_name}: {type(e).__name__}: {e}")

print("surface probe:", "ALL GREEN" if fails == 0 else f"{fails} FAILURES")
sys.exit(1 if fails else 0)
