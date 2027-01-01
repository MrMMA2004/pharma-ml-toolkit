"""Raw AST observation validation — part24 Stage 5 (pre-interpretation).

The validation gate every observation passes BEFORE any interpretation:

* method ⇔ unit consistency (broth microdilution ⇔ mg/L MIC; disk
  diffusion ⇔ mm zone);
* MIC dilution semantics: non-negative, finite; censoring operators
  (``<``, ``≤``, ``>``, ``≥``) allowed only on MIC values — a censored
  ZONE is not a reportable zone in this engine;
* zone diameter: exact mm value within sane physical bounds (6–60 mm —
  a 100 mm zone is a data-entry error, and the validator says so);
* the engine NEVER infers a MIC from a zone (or vice versa) — no
  validated conversion exists between them (part24 Stage 5).

Invalid observations raise ``ASTValidationError`` with an honest
machine-readable reason — the API layer projects it as a 422.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from .models import ASTMethod, ASTObservation, ASTValueUnit, CensoringOperator


class ASTValidationError(ValueError):
    """An observation that must not enter the interpretation engine."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


#: Sane physical bounds for a disk-diffusion zone (mm) — beyond these
#: the value is a data-entry or imaging error, not a measurement.
ZONE_MIN_MM = 6.0
ZONE_MAX_MM = 60.0

#: MIC bounds (mg/L): 2^-9 .. 2^9 covers every realistic dilution panel
#: plus the standard censoring bounds reported around them.
MIC_MIN = 2.0 ** -9
MIC_MAX = 2.0 ** 9


@dataclass(frozen=True)
class ValidationResult:
    ok: bool
    reason: str = ""


def validate_observation(obs: ASTObservation) -> ValidationResult:
    """The single validation gate — pure, total, honest."""
    if not obs.isolate_id or not obs.isolate_id.strip():
        return ValidationResult(False, "isolate_id is required")

    if not obs.antimicrobial or not obs.antimicrobial.strip():
        return ValidationResult(False, "antimicrobial is required")

    if not isinstance(obs.value, (int, float)) or not math.isfinite(obs.value):
        return ValidationResult(False, "value must be a finite number")

    # method ⇔ unit consistency
    if obs.method == ASTMethod.BROTH_MICRODILUTION and obs.unit != ASTValueUnit.MG_L:
        return ValidationResult(
            False,
            f"broth microdilution reports MIC in mg/L, got unit {obs.unit.value!r}",
        )
    if obs.method == ASTMethod.DISK_DIFFUSION and obs.unit != ASTValueUnit.MM:
        return ValidationResult(
            False,
            f"disk diffusion reports zone diameter in mm, got unit {obs.unit.value!r}",
        )

    if obs.value <= 0:
        return ValidationResult(False, "value must be positive")

    if obs.method == ASTMethod.BROTH_MICRODILUTION:
        if not (MIC_MIN <= obs.value <= MIC_MAX):
            return ValidationResult(
                False,
                f"MIC {obs.value} mg/L outside the plausible dilution range "
                f"[{MIC_MIN:g}, {MIC_MAX:g}] — check the reported dilution",
            )
        if obs.operator == CensoringOperator.NONE and obs.value != _nearest_dilution(obs.value):
            # an exact MIC should sit on a two-fold dilution step; off-step
            # exact values are accepted but flagged by the API's warnings
            # lane (some instruments report averaged replicates) — the
            # honest engine notes it, never silently rounds.
            pass
    else:  # disk diffusion
        if obs.operator != CensoringOperator.NONE:
            return ValidationResult(
                False,
                "censoring operators (<, ≤, >, ≥) are MIC-only semantics; "
                "zone diameters are exact millimetre measurements",
            )
        if not (ZONE_MIN_MM <= obs.value <= ZONE_MAX_MM):
            return ValidationResult(
                False,
                f"zone diameter {obs.value} mm outside the plausible range "
                f"[{ZONE_MIN_MM:g}, {ZONE_MAX_MM:g}] mm",
            )

    if obs.replicate < 1:
        return ValidationResult(False, "replicate must be >= 1")

    return ValidationResult(True)


def validate_or_raise(obs: ASTObservation) -> ASTObservation:
    res = validate_observation(obs)
    if not res.ok:
        raise ASTValidationError(res.reason)
    return obs


def _nearest_dilution(value: float) -> float:
    """The nearest two-fold dilution step (anchor 1 mg/L)."""
    import math as _m

    return 2.0 ** round(_m.log2(value))


def parse_operator(raw: str) -> CensoringOperator:
    """Parse a raw operator string ('', '<', '<=', '≤', '>', '>=', '≥')."""
    s = raw.strip()
    if s in ("", "none", "NONE"):
        return CensoringOperator.NONE
    if s in ("<", "lt", "LT"):
        return CensoringOperator.LT
    if s in ("<=", "≤", "le", "LE"):
        return CensoringOperator.LE
    if s in (">", "gt", "GT"):
        return CensoringOperator.GT
    if s in (">=", "≥", "ge", "GE"):
        return CensoringOperator.GE
    raise ASTValidationError(f"unknown censoring operator {raw!r}")


def parse_reported_value(raw: str) -> tuple[float, CensoringOperator]:
    """Parse a reported MIC string like '0.5', '> 64', '≤ 0.25'.

    Returns (value, operator). Raises ASTValidationError on junk.
    """
    s = raw.strip()
    for op_str, op in (("<=", CensoringOperator.LE), ("≤", CensoringOperator.LE),
                       (">=", CensoringOperator.GE), ("≥", CensoringOperator.GE),
                       ("<", CensoringOperator.LT), (">", CensoringOperator.GT)):
        if s.startswith(op_str):
            num = s[len(op_str):].strip()
            return _parse_float(num), op
    return _parse_float(s), CensoringOperator.NONE


def _parse_float(num: str) -> float:
    try:
        return float(num)
    except ValueError as exc:
        raise ASTValidationError(f"not a numeric value: {num!r}") from exc
