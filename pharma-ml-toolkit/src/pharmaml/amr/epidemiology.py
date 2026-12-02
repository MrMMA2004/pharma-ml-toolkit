"""Epidemiology: antibiograms + surveillance import — part24 Stage 8.

Cohort-based antibiograms with everything part24 demands stated
explicitly on every row:

* the FIRST-ISOLATE POLICY (per subject x organism within the time
  window — the CLSI M39-style deduplication lane), the time window and
  the stratification are printed on the result, not assumed;
* denominators and a Wilson-score 95% CI on the susceptible proportion;
* cells below the policy's minimum denominator are SUPPRESSED (flagged,
  with the counts withheld in the default view — the honest small-cell
  rule);
* surveillance imports (GLASS / EARS-Net shaped) preserve the ORIGINAL
  aggregation level; the engine never derives incidence from data
  lacking population/time denominators (part24 Stage 8).
"""

from __future__ import annotations

import csv
import io
import math
from dataclasses import dataclass
from datetime import date

from .models import (
    AntibiogramRow,
    ASTCategory,
    ASTInterpretation,
    Isolate,
    SurveillanceRecord,
)


class EpidemiologyError(ValueError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class AntibiogramPolicy:
    """The stated antibiogram methodology (part24: 'شفاف' — transparent)."""

    first_isolate_per: str = "subject x organism"  # the dedup unit
    window_start: date | None = None
    window_end: date | None = None
    min_denominator: int = 30
    #: suppress (True): withhold the proportion for small cells; flag-only
    #: (False): show the proportion WITH the below-minimum flag.
    suppress_small_cells: bool = True

    def window_label(self) -> str:
        return (
            f"{self.window_start.isoformat() if self.window_start else 'open'}"
            f"..{self.window_end.isoformat() if self.window_end else 'open'}"
        )


def _wilson_ci(successes: int, n: int, z: float = 1.959963984540054) -> tuple[float, float]:
    """The Wilson score interval (the honest CI for proportions).

    Bounds are rounded to 12 decimals — the closed-form upper bound at
    successes == n is exactly 1 and the rounding keeps the float noise
    out of the reported interval.
    """
    if n == 0:
        return 0.0, 1.0
    p = successes / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    margin = (z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / denom
    return (
        round(max(0.0, centre - margin), 12),
        round(min(1.0, centre + margin), 12),
    )


def build_antibiogram(
    isolates: tuple[Isolate, ...],
    interpretations: tuple[ASTInterpretation, ...],
    organism_names: dict[int, str],
    policy: AntibiogramPolicy | None = None,
) -> dict:
    """Build the organism x antimicrobial antibiogram.

    ``organism_names`` maps tax_id → scientific name (the caller's
    taxonomy resolution). Returns the rows plus the fully-stated
    methodology block — the UI renders both.
    """
    pol = policy or AntibiogramPolicy()
    if pol.min_denominator < 1:
        raise EpidemiologyError("min_denominator must be >= 1")

    iso_by_id = {i.isolate_id: i for i in isolates}

    # --- the first-isolate filter (subject x organism, within window) ---
    first_isolate_ids: set[str] = set()
    by_unit: dict[tuple, list[Isolate]] = {}
    for iso in isolates:
        if pol.window_start and iso.specimen.collected_at and iso.specimen.collected_at < pol.window_start:
            continue
        if pol.window_end and iso.specimen.collected_at and iso.specimen.collected_at > pol.window_end:
            continue
        unit = (iso.subject_label or iso.isolate_id, iso.tax_id)
        by_unit.setdefault(unit, []).append(iso)
    for unit, group in by_unit.items():
        group_sorted = sorted(
            group, key=lambda i: (i.specimen.collected_at or date.min, i.isolate_id)
        )
        first_isolate_ids.add(group_sorted[0].isolate_id)
    excluded = len(isolates) - len(first_isolate_ids)

    # --- aggregate S counts per organism x antimicrobial ---
    cells: dict[tuple[str, str], list[ASTCategory]] = {}
    for interp in interpretations:
        obs_iso = iso_by_id.get(interp.observation.isolate_id)
        if obs_iso is None or obs_iso.isolate_id not in first_isolate_ids:
            continue
        organism = organism_names.get(obs_iso.tax_id, f"taxid:{obs_iso.tax_id}")
        cells.setdefault((organism, interp.observation.antimicrobial), []).append(
            interp.category
        )

    rows: list[AntibiogramRow] = []
    for (organism, antimicrobial), cats in sorted(cells.items()):
        n_tested = sum(1 for c in cats if c in (ASTCategory.S, ASTCategory.I, ASTCategory.R))
        n_susceptible = sum(1 for c in cats if c == ASTCategory.S)
        small = n_tested < pol.min_denominator
        if n_tested == 0:
            continue
        p = n_susceptible / n_tested
        lo, hi = _wilson_ci(n_susceptible, n_tested)
        rows.append(AntibiogramRow(
            organism=organism,
            antimicrobial=antimicrobial,
            n_tested=n_tested,
            n_susceptible=n_susceptible,
            proportion_susceptible=p,
            ci_low=lo,
            ci_high=hi,
            suppressed=small and pol.suppress_small_cells,
            first_isolate_policy=(
                f"first isolate per {pol.first_isolate_per} within window "
                f"{pol.window_label()}; {excluded} later/duplicate isolate(s) excluded"
            ),
            time_window=pol.window_label(),
        ))

    return {
        "rows": [r.as_dict() for r in rows],
        "methodology": {
            "first_isolate_policy": (
                f"first isolate per {pol.first_isolate_per} within the window "
                f"{pol.window_label()}; {excluded} later/duplicate isolates excluded"
            ),
            "min_denominator": pol.min_denominator,
            "small_cell_rule": (
                f"cells with n_tested < {pol.min_denominator} are "
                + ("suppressed (proportion withheld)" if pol.suppress_small_cells
                   else "flagged (proportion shown with the caveat)")
            ),
            "confidence_interval": "Wilson score 95% on the susceptible proportion",
            "metrics_note": (
                "proportion susceptible among TESTED isolates only; not "
                "prevalence, not incidence (no population/time denominators "
                "are implied — part24 Stage 8)"
            ),
        },
        "n_isolates_total": len(isolates),
        "n_isolates_first_policy": len(first_isolate_ids),
    }


# ---------------------------------------------------------------------------
# Surveillance import (GLASS / EARS-Net shaped CSV)
# ---------------------------------------------------------------------------

#: the documented CSV column contract for the surveillance adapter
SURVEILLANCE_COLUMNS = (
    "source", "region", "period", "organism", "antimicrobial",
    "n_isolates_tested", "n_nonsusceptible", "proportion_nonsusceptible",
    "denominator_note", "aggregation_level",
)


def parse_surveillance_csv(text: str) -> tuple[SurveillanceRecord, ...]:
    """Parse the documented GLASS/EARS-Net-shaped aggregate CSV.

    The import preserves the ORIGINAL aggregation level; rows without a
    denominator note get the honest default warning stamped on them.
    """
    reader = csv.DictReader(io.StringIO(text))
    missing = [c for c in SURVEILLANCE_COLUMNS[:6] if c not in (reader.fieldnames or [])]
    if missing:
        raise EpidemiologyError(
            f"surveillance CSV missing required column(s): {missing} "
            f"(expected the documented contract: {list(SURVEILLANCE_COLUMNS)})"
        )
    records: list[SurveillanceRecord] = []
    for i, r in enumerate(reader):
        if not any((v or "").strip() for v in r.values()):
            continue
        try:
            n_tested = int(r["n_isolates_tested"])
        except (TypeError, ValueError):
            raise EpidemiologyError(
                f"row {i + 1}: n_isolates_tested must be an integer, got "
                f"{r['n_isolates_tested']!r}"
            ) from None
        n_ns: int | None = None
        p_ns: float | None = None
        try:
            if (r.get("n_nonsusceptible") or "").strip():
                n_ns = int(r["n_nonsusceptible"])
            if (r.get("proportion_nonsusceptible") or "").strip():
                p_ns = float(r["proportion_nonsusceptible"])
        except ValueError:
            raise EpidemiologyError(
                f"row {i + 1}: n_nonsusceptible / proportion_nonsusceptible "
                "must be numeric"
            ) from None
        if n_ns is not None and n_tested > 0 and n_ns > n_tested:
            raise EpidemiologyError(
                f"row {i + 1}: n_nonsusceptible ({n_ns}) exceeds "
                f"n_isolates_tested ({n_tested})"
            )
        records.append(SurveillanceRecord(
            source=(r.get("source") or "").strip() or "unspecified",
            region=r["region"].strip(),
            period=r["period"].strip(),
            organism=r["organism"].strip(),
            antimicrobial=r["antimicrobial"].strip(),
            n_isolates_tested=n_tested,
            n_nonsusceptible=n_ns,
            proportion_nonsusceptible=p_ns,
            denominator_note=(r.get("denominator_note") or "").strip()
            or "denominator not documented by the source — verify before comparison",
            aggregation_level=(r.get("aggregation_level") or "").strip()
            or "country-year",
        ))
    return tuple(records)


def surveillance_summary(records: tuple[SurveillanceRecord, ...]) -> dict:
    """Aggregate-view builder that preserves the honest boundaries."""
    if not records:
        return {"records": 0}
    return {
        "records": len(records),
        "sources": sorted({r.source for r in records}),
        "regions": sorted({r.region for r in records}),
        "periods": sorted({r.period for r in records}),
        "aggregation_levels": sorted({r.aggregation_level for r in records}),
        "notes": [
            (
                "the ORIGINAL aggregation level is preserved; rows from "
                "incompatible sampling/reporting definitions must NOT be "
                "combined without harmonization documentation (part24 Stage 8)"
            ),
            (
                "no incidence is derived — these are proportion/counts as "
                "reported by the source (population denominators are absent)"
            ),
        ],
    }
