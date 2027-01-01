#!/usr/bin/env python3
"""r781 seat-2 dedup: remove main's drifted parseMLNestedValidationResult
(lines 396-516 of client.ts, verified by Read) keeping the seat's
backend-exact strict validator (folds ge=2 le=5, seed <= 4294967295,
task derived from the model vocabulary)."""

from pathlib import Path

P = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/services/ml/client.ts")
lines = P.read_text().splitlines(keepends=True)

# 1-indexed verification before touching anything
assert lines[395].startswith("/** Validate the nested-validation report"), lines[395]
assert lines[396].startswith("export function parseMLNestedValidationResult"), lines[396]
assert lines[514].rstrip() == "}", lines[514]
assert lines[515].strip() == "", lines[515]
assert lines[516].startswith("function cvMetricRecord"), lines[516]

# delete lines 396..516 (1-indexed) == indices 395..515 inclusive
del lines[395:516]

P.write_text("".join(lines))
text = "".join(lines)
assert text.count("export function parseMLNestedValidationResult") == 1
print("dedup OK: single parseMLNestedValidationResult remains")
