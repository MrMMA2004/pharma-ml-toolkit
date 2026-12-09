"""The Bacteriology & AMR figure engines — part26 R20 (Phases 11 + 12).

Publication-style, workflow-owned charts for the Bacteriology & AMR
workspace, each paired with a pure stats companion so the API lane can
ride the headline numbers into the artifact metadata (the DOCK-4 /
R17 figure-family pattern):

* **ast-heatmap** — :func:`plot_ast_sir_heatmap`: the isolate x
  antimicrobial S/I/R categorical matrix with the four HONEST states
  (no breakpoint / not applicable / not tested / insufficient data)
  rendered as explicit grey cells, never dropped;
* **mic-distribution** — :func:`plot_mic_distribution`: per-antimicrobial
  MIC histograms on the log2 dilution scale with censored values
  (``<``/``≤``/``>``/``≥``) reported as annotated exclusions, never
  plotted as exact measurements;
* **antibiogram-stacked** — :func:`plot_antibiogram_stacked`: the
  S/I/R stacked-bar antibiogram with visible denominators and the
  excluded-cell counts stated under every bar;
* **resistance-prevalence** — :func:`plot_resistance_prevalence`:
  per-antimicrobial resistance prevalence with Wilson 95% CIs and
  n-tested labels (the same interval the antibiogram engine uses);
* **surveillance-trend** — :func:`plot_surveillance_trend`: the
  reported non-susceptibility proportions per period — as REPORTED,
  never an incidence derivation (the module's standing honesty pin);
* **genome-qc** — :func:`plot_genome_qc`: the assembly-QC pair
  (N50 vs total length; GC vs ambiguous fraction) over the session's
  validated genome uploads;
* **amr-ml-roc** — :func:`plot_amr_ml_roc`: the four-panel AMR ML
  evaluation figure (ROC, PR, calibration, score-by-class) drawn from
  the trainer's exposed PER-ROW evaluation scores — never a fabricated
  curve from the aggregate AUROC float;
* **gene-phenotype-concordance** — :func:`plot_gene_phenotype_concordance`:
  the genomics x AST joint figure (part26 R22) — per-isolate stacked
  concordance/discordance bars joining the imported acquired-gene calls
  with the called (S/I/R) interpretations through the SAME coarse
  drug-class matching the genomics import lane's ``discordance_report``
  uses, with visible pair denominators, a Wilson 95% CI on the session
  concordance, and the single-sided isolates stated, never dropped.

Every chart uses the shared colorblind-safe :data:`PALETTE`, states
its denominators, and keeps the research boundary wording (demo
tables, synthetic cohorts — no clinical claim) on the figure itself.

Examples
--------
>>> from pharmaml.amr.models import (
...     ASTMethod, ASTObservation, ASTValueUnit, CensoringOperator)
>>> obs = (
...     ASTObservation(isolate_id="I1", antimicrobial="meropenem",
...                    method=ASTMethod.BROTH_MICRODILUTION, value=1.0,
...                    unit=ASTValueUnit.MG_L),
...     ASTObservation(isolate_id="I2", antimicrobial="meropenem",
...                    method=ASTMethod.BROTH_MICRODILUTION, value=64.0,
...                    unit=ASTValueUnit.MG_L, operator=CensoringOperator.GT),
...     ASTObservation(isolate_id="I3", antimicrobial="meropenem",
...                    method=ASTMethod.DISK_DIFFUSION, value=20.0,
...                    unit=ASTValueUnit.MM),
... )
>>> stats = mic_distribution_stats(obs)
>>> (stats.panels[0].n_exact, stats.panels[0].n_censored,
...  stats.n_zone_excluded)
(1, 1, 1)
>>> stats.panels[0].dilution_bins
((1.0, 1),)
>>> stats.panels[0].censored
(('>', 64.0, 1),)

>>> from pharmaml.amr.models import SurveillanceRecord
>>> recs = (
...     SurveillanceRecord(source="GLASS", region="X", period="2023",
...                        organism="E. coli", antimicrobial="meropenem",
...                        n_isolates_tested=100, n_nonsusceptible=25,
...                        proportion_nonsusceptible=0.25),
...     SurveillanceRecord(source="GLASS", region="X", period="2024",
...                        organism="E. coli", antimicrobial="meropenem",
...                        n_isolates_tested=120, n_nonsusceptible=60,
...                        proportion_nonsusceptible=0.5),
... )
>>> trend = surveillance_trend_stats(recs)
>>> (trend.series[0].proportions, trend.series[0].delta_pp)
((25.0, 50.0), 25.0)

>>> rows = (
...     {"split": "holdout", "label": 1, "score": 0.9},
...     {"split": "holdout", "label": 1, "score": 0.7},
...     {"split": "holdout", "label": 0, "score": 0.6},
...     {"split": "holdout", "label": 0, "score": 0.2},
... )
>>> ml_stats = amr_ml_roc_stats(rows)
>>> (ml_stats.splits[0].auroc, ml_stats.splits[0].average_precision,
...  ml_stats.splits[0].brier)
(1.0, 1.0, 0.125)
"""

from __future__ import annotations

import itertools
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np

from pharmaml.amr.epidemiology import _wilson_ci
from pharmaml.amr.models import (
    ASTCategory,
    ASTInterpretation,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    SurveillanceRecord,
)
from pharmaml.exceptions import DataValidationError
from pharmaml.viz._compat import PALETTE, new_figure, require_matplotlib

#: The honest non-S/I/R categories rendered as explicit grey cells
#: (never silently dropped from a figure).
_HONEST_CATEGORIES: tuple[ASTCategory, ...] = (
    ASTCategory.NO_BREAKPOINT,
    ASTCategory.NOT_APPLICABLE,
    ASTCategory.NOT_TESTED,
    ASTCategory.INSUFFICIENT_DATA,
)

#: Category -> short cell marker (the heatmap's in-cell text).
_CATEGORY_MARKERS: dict[ASTCategory, str] = {
    ASTCategory.S: "S",
    ASTCategory.I: "I",
    ASTCategory.R: "R",
    ASTCategory.NO_BREAKPOINT: "NB",
    ASTCategory.NOT_APPLICABLE: "NA",
    ASTCategory.NOT_TESTED: "NT",
    ASTCategory.INSUFFICIENT_DATA: "ID",
}

#: Colorblind-safe category fills: S teal, I amber, R red (the
#: PALETTE's own accents); the honest states share neutral greys so
#: they read as "present but not a call", and the absent cell is the
#: lightest grey of all.
_CATEGORY_COLORS: dict[str, str] = {
    "S": PALETTE[0],          # teal
    "I": PALETTE[1],          # amber-700
    "R": PALETTE[3],          # red-900
    "NO_BREAKPOINT": "#9CA3AF",
    "NOT_APPLICABLE": "#B8BCC4",
    "NOT_TESTED": "#D1D5DB",
    "INSUFFICIENT_DATA": "#E5E7EB",
}
_ABSENT_CELL_COLOR = "#F3F4F6"

#: The maximum number of (organism x antimicrobial) series one
#: surveillance-trend figure draws before refusing (readability, not
#: data loss — the honest refusal names the filter need).
_MAX_SURVEILLANCE_SERIES = 8

#: The maximum number of per-antimicrobial MIC panels one figure draws.
_MAX_MIC_PANELS = 9

#: Equal-width calibration bins for the AMR ML reliability panel.
_CALIBRATION_BIN_EDGES: tuple[float, ...] = (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)

_RESEARCH_BOUNDARY_NOTE = (
    "research/lab data analysis — synthetic demo tables and cohorts; "
    "no clinical claim"
)


def _operator_value(obs: ASTObservation) -> str:
    """The observation's censoring operator as its plain value."""
    return str(getattr(obs.operator, "value", obs.operator) or "")


def _require_interpretations(
    interpretations: Sequence[ASTInterpretation],
) -> None:
    if not interpretations:
        raise DataValidationError(
            "no AST interpretations to plot — run the demo panel or "
            "/api/v1/amr/ast/interpret first"
        )


# ---------------------------------------------------------------------------
# 1. ast-heatmap — the isolate x antimicrobial S/I/R matrix
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AstSirMatrix:
    """The plotted matrix + its headline counts (ast-heatmap)."""

    isolates: tuple[str, ...]
    antimicrobials: tuple[str, ...]
    #: rows = isolates (same order), cols = antimicrobials; each cell
    #: is the category value string ("" when the pair was never tested).
    cells: tuple[tuple[str, ...], ...]
    n_cells_observed: int
    n_cells_absent: int
    n_s: int
    n_i: int
    n_r: int
    n_no_breakpoint: int
    n_not_applicable: int
    n_not_tested: int
    n_insufficient_data: int
    table_versions: tuple[str, ...]
    category_systems: tuple[str, ...]

    def as_dict(self) -> dict:
        return {
            "n_isolates": len(self.isolates),
            "n_antimicrobials": len(self.antimicrobials),
            "n_cells_observed": self.n_cells_observed,
            "n_cells_absent": self.n_cells_absent,
            "n_s": self.n_s,
            "n_i": self.n_i,
            "n_r": self.n_r,
            "n_no_breakpoint": self.n_no_breakpoint,
            "n_not_applicable": self.n_not_applicable,
            "n_not_tested": self.n_not_tested,
            "n_insufficient_data": self.n_insufficient_data,
            "table_versions": list(self.table_versions),
            "category_systems": list(self.category_systems),
        }


def ast_sir_matrix(
    interpretations: Sequence[ASTInterpretation],
) -> AstSirMatrix:
    """Build the isolate x antimicrobial category matrix.

    Rows sort by isolate id, columns by antimicrobial name (both
    deterministic).  A cell the session never observed stays ``""``
    and is counted as absent — an honest gap, never a silent S.
    """
    _require_interpretations(interpretations)
    isolates = tuple(sorted({i.observation.isolate_id for i in interpretations}))
    antimicrobials = tuple(sorted(
        {i.observation.antimicrobial for i in interpretations}
    ))
    lookup = {
        (i.observation.isolate_id, i.observation.antimicrobial): i
        for i in interpretations
    }
    counts = {cat: 0 for cat in _CATEGORY_MARKERS}
    cells: list[tuple[str, ...]] = []
    n_observed = 0
    for iso in isolates:
        row: list[str] = []
        for ab in antimicrobials:
            interp = lookup.get((iso, ab))
            if interp is None:
                row.append("")
                continue
            n_observed += 1
            counts[interp.category] += 1
            row.append(interp.category.value)
        cells.append(tuple(row))
    return AstSirMatrix(
        isolates=isolates,
        antimicrobials=antimicrobials,
        cells=tuple(cells),
        n_cells_observed=n_observed,
        n_cells_absent=len(isolates) * len(antimicrobials) - n_observed,
        n_s=counts[ASTCategory.S],
        n_i=counts[ASTCategory.I],
        n_r=counts[ASTCategory.R],
        n_no_breakpoint=counts[ASTCategory.NO_BREAKPOINT],
        n_not_applicable=counts[ASTCategory.NOT_APPLICABLE],
        n_not_tested=counts[ASTCategory.NOT_TESTED],
        n_insufficient_data=counts[ASTCategory.INSUFFICIENT_DATA],
        table_versions=tuple(sorted({i.table_version for i in interpretations})),
        category_systems=tuple(sorted(
            {i.category_system for i in interpretations}
        )),
    )


def plot_ast_sir_heatmap(
    interpretations: Sequence[ASTInterpretation],
    title: str = "AST S/I/R matrix",
) -> Any:
    """Render the S/I/R categorical heatmap (the honest states grey)."""
    # require_matplotlib() first: a bare `import matplotlib.patches` on a
    # host without the optional `reports` extra raised ModuleNotFoundError
    # straight out of the route and answered a 500 instead of the typed
    # DependencyError (a 422 with the pip hint).
    require_matplotlib()
    import matplotlib.patches as mpatches

    stats = ast_sir_matrix(interpretations)
    n_rows = len(stats.isolates)
    n_cols = len(stats.antimicrobials)
    fig_w = max(6.0, 0.9 * n_cols + 3.0)
    fig_h = max(4.0, 0.45 * n_rows + 2.6)
    fig, ax = new_figure(figsize=(fig_w, fig_h))
    for r in range(n_rows):
        for c in range(n_cols):
            value = stats.cells[r][c]
            if value == "":
                color, marker = _ABSENT_CELL_COLOR, "–"
            else:
                color = _CATEGORY_COLORS[value]
                marker = _CATEGORY_MARKERS[ASTCategory(value)]
            ax.add_patch(mpatches.Rectangle(
                (c, n_rows - 1 - r), 1, 1, facecolor=color,
                edgecolor="white", linewidth=1.2,
            ))
            ax.text(
                c + 0.5, n_rows - 1 - r + 0.5, marker,
                ha="center", va="center", fontsize=9,
                color="#111827",
            )
    ax.set_xlim(0, n_cols)
    ax.set_ylim(0, n_rows)
    ax.set_xticks([c + 0.5 for c in range(n_cols)])
    ax.set_xticklabels(stats.antimicrobials, rotation=45, ha="right")
    ax.set_yticks([n_rows - 1 - r + 0.5 for r in range(n_rows)])
    ax.set_yticklabels(stats.isolates)
    ax.set_xlabel("Antimicrobial")
    ax.set_ylabel("Isolate")
    ax.grid(False)
    handles = [
        mpatches.Patch(facecolor=_CATEGORY_COLORS[key], label=label)
        for key, label in (
            ("S", "S — susceptible"),
            ("I", "I — increased exposure / intermediate"),
            ("R", "R — resistant"),
            ("NO_BREAKPOINT", "NB — no breakpoint (kept honest)"),
            ("NOT_APPLICABLE", "NA — not applicable"),
            ("NOT_TESTED", "NT — not tested"),
            ("INSUFFICIENT_DATA", "ID — insufficient data (censored)"),
        )
    ]
    handles.append(mpatches.Patch(
        facecolor=_ABSENT_CELL_COLOR, label="– — not observed this session",
    ))
    ax.legend(
        handles=handles, loc="upper left",
        bbox_to_anchor=(1.02, 1.0), fontsize=8, frameon=False,
    )
    version_note = ", ".join(stats.table_versions) or "versioned tables"
    ax.set_title(
        f"{title}\n{stats.n_cells_observed} interpreted cells "
        f"({stats.n_s} S / {stats.n_i} I / {stats.n_r} R; "
        f"{stats.n_cells_absent} not observed) — breakpoint tables "
        f"{version_note}; {_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout()
    return fig


# ---------------------------------------------------------------------------
# 2. mic-distribution — log2 dilution histograms with honest censoring
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class MicPanelStats:
    """One antimicrobial's MIC distribution (mic-distribution)."""

    antimicrobial: str
    n_exact: int
    #: (operator symbol, value, n) per distinct censored report
    censored: tuple[tuple[str, float, int], ...]
    n_censored: int
    #: (dilution value, count) over the observed exact values, sorted
    dilution_bins: tuple[tuple[float, int], ...]
    n_zone_excluded: int


@dataclass(frozen=True)
class MicDistributionStats:
    """The plotted MIC panels + the zone-exclusion headline."""

    panels: tuple[MicPanelStats, ...]
    n_zone_excluded: int

    def as_dict(self) -> dict:
        return {
            "n_panels": len(self.panels),
            "n_mic_exact": sum(p.n_exact for p in self.panels),
            "n_mic_censored": sum(p.n_censored for p in self.panels),
            "n_zone_excluded": self.n_zone_excluded,
            "panels": [
                {
                    "antimicrobial": p.antimicrobial,
                    "n_exact": p.n_exact,
                    "n_censored": p.n_censored,
                    "censored": [
                        {"operator": op, "value": val, "n": n}
                        for op, val, n in p.censored
                    ],
                    "n_zone_excluded": p.n_zone_excluded,
                }
                for p in self.panels
            ],
        }


def mic_distribution_stats(
    observations: Sequence[ASTObservation],
) -> MicDistributionStats:
    """Tabulate exact MIC values per dilution + censored reports.

    Zone-diameter (mm) observations are EXCLUDED from the MIC figure
    and counted honestly (a censored zone is already refused upstream
    by the AST validator; a plain zone value is simply a different
    measurement and belongs to no MIC axis).
    """
    if not observations:
        raise DataValidationError(
            "no AST observations to plot — run the demo panel or "
            "/api/v1/amr/ast/interpret first"
        )
    mic: list[ASTObservation] = []
    n_zone = 0
    for obs in observations:
        if (
            obs.method == ASTMethod.BROTH_MICRODILUTION
            and obs.unit == ASTValueUnit.MG_L
        ):
            mic.append(obs)
        else:
            n_zone += 1
    if not mic:
        raise DataValidationError(
            "no MIC (mg/L) observations to plot — every observation is a "
            f"zone-diameter (mm) row ({n_zone} excluded); the MIC "
            "distribution figure needs broth-microdilution mg/L values"
        )
    panels: list[MicPanelStats] = []
    for antimicrobial in sorted({o.antimicrobial for o in mic}):
        rows = [o for o in mic if o.antimicrobial == antimicrobial]
        exact = [o for o in rows if not _operator_value(o)]
        censored_counts: dict[tuple[str, float], int] = {}
        for o in rows:
            op = _operator_value(o)
            if op:
                censored_counts.setdefault((op, o.value), 0)
                censored_counts[(op, o.value)] += 1
        bins: dict[float, int] = {}
        for o in exact:
            dilution = 2.0 ** round(math.log2(o.value))
            bins[dilution] = bins.get(dilution, 0) + 1
        panels.append(MicPanelStats(
            antimicrobial=antimicrobial,
            n_exact=len(exact),
            censored=tuple(
                (op, val, n)
                for (op, val), n in sorted(
                    censored_counts.items(), key=lambda kv: (kv[0][1], kv[0][0])
                )
            ),
            n_censored=sum(censored_counts.values()),
            dilution_bins=tuple(sorted(bins.items())),
            n_zone_excluded=0,
        ))
    return MicDistributionStats(
        panels=tuple(panels), n_zone_excluded=n_zone,
    )


def plot_mic_distribution(
    observations: Sequence[ASTObservation],
    title: str = "MIC distributions (log2 dilution scale)",
) -> Any:
    """Per-antimicrobial MIC histograms on the log2 dilution axis.

    Exact values bin to their nearest doubling dilution; censored
    reports (``<``/``≤``/``>``/``≥``) NEVER become bars — they ride an
    annotated exclusion line under each panel.
    """
    stats = mic_distribution_stats(observations)
    if len(stats.panels) > _MAX_MIC_PANELS:
        raise DataValidationError(
            f"{len(stats.panels)} antimicrobials exceed the "
            f"{_MAX_MIC_PANELS}-panel figure limit — filter the panel "
            "(the observations stay in the session untouched)"
        )
    ncols = min(3, len(stats.panels))
    nrows = math.ceil(len(stats.panels) / ncols)
    fig, axes = new_figure(
        nrows=nrows, ncols=ncols,
        figsize=(4.2 * ncols, 3.4 * nrows),
    )
    flat = list(np.atleast_1d(axes).ravel())
    for ax in flat[len(stats.panels):]:
        ax.set_visible(False)
    for ax, panel in zip(flat, stats.panels):
        labels = [f"{d:g}" for d, _ in panel.dilution_bins]
        counts = [n for _, n in panel.dilution_bins]
        ax.bar(range(len(counts)), counts, color=PALETTE[0], width=0.7)
        ax.set_xticks(range(len(counts)))
        ax.set_xticklabels(labels, rotation=45, ha="right", fontsize=8)
        for x, n in enumerate(counts):
            ax.text(x, n + 0.05, str(n), ha="center", fontsize=8)
        ax.set_xlabel("MIC (mg/L)")
        ax.set_ylabel("isolates (n)")
        censored_note = ", ".join(
            f"{op} {val:g} ×{n}" for op, val, n in panel.censored
        ) or "none"
        ax.set_title(
            f"{panel.antimicrobial}\n{panel.n_exact} exact; censored "
            f"(excluded from bars): {censored_note}",
            fontsize=9,
        )
    zone_note = (
        f"; {stats.n_zone_excluded} zone-diameter (mm) observation(s) "
        "excluded — not MIC measurements"
        if stats.n_zone_excluded else ""
    )
    fig.suptitle(
        f"{title}{zone_note} — dilution-binned exact values only; "
        f"{_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    return fig


# ---------------------------------------------------------------------------
# 3. antibiogram-stacked — S/I/R stacked bars with visible denominators
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AntibiogramBar:
    """One antimicrobial's stacked-bar segment counts."""

    antimicrobial: str
    n_s: int
    n_i: int
    n_r: int
    n_excluded: int   # honest-state cells kept out of the bar

    @property
    def n_tested(self) -> int:
        return self.n_s + self.n_i + self.n_r

    @property
    def percent_s(self) -> float:
        return 100.0 * self.n_s / self.n_tested if self.n_tested else 0.0

    @property
    def percent_i(self) -> float:
        return 100.0 * self.n_i / self.n_tested if self.n_tested else 0.0

    @property
    def percent_r(self) -> float:
        return 100.0 * self.n_r / self.n_tested if self.n_tested else 0.0


@dataclass(frozen=True)
class AntibiogramStackStats:
    bars: tuple[AntibiogramBar, ...]
    n_cells_excluded: int

    def as_dict(self) -> dict:
        return {
            "n_bars": len(self.bars),
            "n_tested_total": sum(b.n_tested for b in self.bars),
            "n_cells_excluded": self.n_cells_excluded,
            "bars": [
                {
                    "antimicrobial": b.antimicrobial,
                    "n_s": b.n_s, "n_i": b.n_i, "n_r": b.n_r,
                    "n_tested": b.n_tested, "n_excluded": b.n_excluded,
                }
                for b in self.bars
            ],
        }


def antibiogram_stack_stats(
    interpretations: Sequence[ASTInterpretation],
) -> AntibiogramStackStats:
    """Count S/I/R segments per antimicrobial over the interpreted cells.

    Only cells with a real call (S/I/R) enter the bar; the honest
    states (no breakpoint / NA / not tested / insufficient) are
    excluded and COUNTED — printed under the bar, never laundered.
    """
    _require_interpretations(interpretations)
    bars: list[AntibiogramBar] = []
    total_excluded = 0
    for antimicrobial in sorted(
        {i.observation.antimicrobial for i in interpretations}
    ):
        rows = [
            i for i in interpretations
            if i.observation.antimicrobial == antimicrobial
        ]
        n_s = sum(1 for i in rows if i.category == ASTCategory.S)
        n_i = sum(1 for i in rows if i.category == ASTCategory.I)
        n_r = sum(1 for i in rows if i.category == ASTCategory.R)
        n_excluded = sum(
            1 for i in rows if i.category in _HONEST_CATEGORIES
        )
        total_excluded += n_excluded
        bars.append(AntibiogramBar(
            antimicrobial=antimicrobial,
            n_s=n_s, n_i=n_i, n_r=n_r, n_excluded=n_excluded,
        ))
    if not any(b.n_tested for b in bars):
        raise DataValidationError(
            "no interpreted cell carries an S/I/R call — every "
            "observation landed in an honest state (no breakpoint / "
            "not applicable / not tested / insufficient data); the "
            "stacked antibiogram needs at least one called cell"
        )
    return AntibiogramStackStats(
        bars=tuple(bars), n_cells_excluded=total_excluded,
    )


def plot_antibiogram_stacked(
    interpretations: Sequence[ASTInterpretation],
    title: str = "Antibiogram — S/I/R proportions",
) -> Any:
    """Vertical stacked bars with n-tested labels + excluded counts."""
    stats = antibiogram_stack_stats(interpretations)
    plotted = [b for b in stats.bars if b.n_tested > 0]
    fig, ax = new_figure(
        figsize=(max(6.0, 1.1 * len(plotted) + 2.0), 5.2),
    )
    xs = range(len(plotted))
    bottoms = [0.0] * len(plotted)
    for segment, color, label in (
        ("percent_s", PALETTE[0], "S"),
        ("percent_i", PALETTE[1], "I"),
        ("percent_r", PALETTE[3], "R"),
    ):
        values = [getattr(b, segment) for b in plotted]
        ax.bar(xs, values, bottom=bottoms, color=color, width=0.62,
               label=label)
        for x, (v, b) in enumerate(zip(values, bottoms)):
            if v >= 8.0:
                ax.text(x, b + v / 2, f"{v:.0f}%", ha="center",
                        va="center", fontsize=8, color="white")
        bottoms = [b + v for b, v in zip(bottoms, values)]
    labels = [
        f"{b.antimicrobial}\nn={b.n_tested}"
        + (f"\n({b.n_excluded} excl.)" if b.n_excluded else "")
        for b in plotted
    ]
    ax.set_xticks(list(xs))
    ax.set_xticklabels(labels, fontsize=8)
    ax.set_ylabel("share of interpreted cells (%)")
    ax.set_ylim(0, 100)
    ax.legend(loc="upper left", bbox_to_anchor=(1.02, 1.0),
              frameon=False, fontsize=9)
    ax.set_title(
        f"{title}\n{stats.n_cells_excluded} honest-state cell(s) "
        f"excluded and counted (never coerced); "
        f"{_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout()
    return fig


# ---------------------------------------------------------------------------
# 4. resistance-prevalence — %R with Wilson 95% CI + denominators
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class PrevalenceRow:
    """One antimicrobial's resistance prevalence + Wilson 95% CI."""

    antimicrobial: str
    n_tested: int
    n_r: int
    percent_r: float
    ci_low: float     # percent, Wilson 95%
    ci_high: float    # percent, Wilson 95%
    n_excluded: int


@dataclass(frozen=True)
class ResistancePrevalenceStats:
    rows: tuple[PrevalenceRow, ...]

    def as_dict(self) -> dict:
        return {
            "n_rows": len(self.rows),
            "rows": [
                {
                    "antimicrobial": r.antimicrobial,
                    "n_tested": r.n_tested,
                    "n_r": r.n_r,
                    "percent_r": round(r.percent_r, 4),
                    "ci_low": round(r.ci_low, 4),
                    "ci_high": round(r.ci_high, 4),
                    "n_excluded": r.n_excluded,
                }
                for r in self.rows
            ],
        }


def resistance_prevalence_stats(
    interpretations: Sequence[ASTInterpretation],
) -> ResistancePrevalenceStats:
    """Per-antimicrobial %R among CALLED cells (S+I+R) + Wilson CI.

    The denominator is the called-cell count — the honest states stay
    out of the denominator AND out of the dark (``n_excluded`` rides
    every row).  The CI is the same Wilson score interval the
    antibiogram engine uses.
    """
    _require_interpretations(interpretations)
    rows: list[PrevalenceRow] = []
    for antimicrobial in sorted(
        {i.observation.antimicrobial for i in interpretations}
    ):
        cells = [
            i for i in interpretations
            if i.observation.antimicrobial == antimicrobial
        ]
        called = [
            i for i in cells
            if i.category in (ASTCategory.S, ASTCategory.I, ASTCategory.R)
        ]
        n_r = sum(1 for i in called if i.category == ASTCategory.R)
        n_excluded = len(cells) - len(called)
        if not called:
            rows.append(PrevalenceRow(
                antimicrobial=antimicrobial, n_tested=0, n_r=0,
                percent_r=0.0, ci_low=0.0, ci_high=100.0,
                n_excluded=n_excluded,
            ))
            continue
        lo, hi = _wilson_ci(n_r, len(called))
        rows.append(PrevalenceRow(
            antimicrobial=antimicrobial,
            n_tested=len(called),
            n_r=n_r,
            percent_r=100.0 * n_r / len(called),
            ci_low=100.0 * lo,
            ci_high=100.0 * hi,
            n_excluded=n_excluded,
        ))
    if not any(r.n_tested for r in rows):
        raise DataValidationError(
            "no called (S/I/R) cell exists — resistance prevalence "
            "needs at least one interpreted cell with a real call"
        )
    return ResistancePrevalenceStats(rows=tuple(rows))


def plot_resistance_prevalence(
    interpretations: Sequence[ASTInterpretation],
    title: str = "Resistance prevalence (Wilson 95% CI)",
) -> Any:
    """Horizontal %R bars with CI whiskers + n-tested labels."""
    stats = resistance_prevalence_stats(interpretations)
    plotted = [r for r in stats.rows if r.n_tested > 0]
    plotted.sort(key=lambda r: (-r.percent_r, r.antimicrobial))
    fig, ax = new_figure(
        figsize=(9.6, 0.62 * len(plotted) + 2.4),
    )
    ys = range(len(plotted))
    percents = [r.percent_r for r in plotted]
    lows = [r.percent_r - r.ci_low for r in plotted]
    highs = [r.ci_high - r.percent_r for r in plotted]
    ax.barh(list(ys), percents, xerr=[lows, highs],
            color=PALETTE[3], height=0.55, capsize=3,
            error_kw={"elinewidth": 1.1, "ecolor": "#374151"})
    for y, row in zip(ys, plotted):
        note = (f"{row.percent_r:.1f}% (95% CI {row.ci_low:.1f}–"
                f"{row.ci_high:.1f}), n={row.n_tested}")
        if row.n_excluded:
            note += f", {row.n_excluded} excl."
        ax.text(101.0, y, note, va="center", fontsize=8)
    ax.set_yticks(list(ys))
    ax.set_yticklabels([r.antimicrobial for r in plotted])
    ax.invert_yaxis()
    ax.set_xlim(0, 132)
    ax.set_xticks([0, 20, 40, 60, 80, 100])
    ax.set_xlabel("resistant share of called cells (%)")
    ax.set_title(
        f"{title}\ndenominators = called S/I/R cells; honest-state cells "
        f"excluded (counts stated); {_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout()
    return fig


# ---------------------------------------------------------------------------
# 5. surveillance-trend — reported proportions per period, as reported
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class TrendSeries:
    """One (organism x antimicrobial) series over sorted periods."""

    organism: str
    antimicrobial: str
    periods: tuple[str, ...]
    #: reported non-susceptibility proportions, percent, aligned with periods
    proportions: tuple[float, ...]
    n_isolates: tuple[int, ...]

    @property
    def delta_pp(self) -> float | None:
        """First -> last change in percentage points (None if 1 period)."""
        if len(self.proportions) < 2:
            return None
        return self.proportions[-1] - self.proportions[0]


@dataclass(frozen=True)
class SurveillanceTrendStats:
    series: tuple[TrendSeries, ...]
    periods: tuple[str, ...]

    def as_dict(self) -> dict:
        return {
            "n_series": len(self.series),
            "periods": list(self.periods),
            "series": [
                {
                    "organism": s.organism,
                    "antimicrobial": s.antimicrobial,
                    "n_periods": len(s.periods),
                    "delta_pp": (
                        round(s.delta_pp, 4) if s.delta_pp is not None
                        else None
                    ),
                }
                for s in self.series
            ],
        }


def parse_surveillance_rows(
    rows: Sequence[dict[str, Any]],
) -> tuple[SurveillanceRecord, ...]:
    """Validate the surveillance-row vocabulary (the import lane's own
    record dicts — source / region / period / organism / antimicrobial /
    n_isolates_tested / n_nonsusceptible / proportion_nonsusceptible)."""
    if not rows:
        raise DataValidationError(
            "the surveillance-trend family needs surveillance_rows — the "
            "records the /api/v1/amr/surveillance/import lane answered "
            "(they are not session-stored; pass them back)"
        )
    records: list[SurveillanceRecord] = []
    for idx, row in enumerate(rows):
        try:
            n_tested = int(row["n_isolates_tested"])
            raw_prop = row.get("proportion_nonsusceptible")
            prop = None if raw_prop is None else float(raw_prop)
            n_nonsus = row.get("n_nonsusceptible")
            n_nonsus_int = None if n_nonsus is None else int(n_nonsus)
            if prop is None and n_nonsus_int is not None and n_tested:
                prop = n_nonsus_int / n_tested
        except (KeyError, TypeError, ValueError) as exc:
            raise DataValidationError(
                f"surveillance row {idx} is malformed (needs "
                f"'n_isolates_tested' and 'proportion_nonsusceptible' or "
                f"'n_nonsusceptible'): {exc}"
            ) from exc
        period = str(row.get("period", "")).strip()
        organism = str(row.get("organism", "")).strip()
        antimicrobial = str(row.get("antimicrobial", "")).strip()
        if not period or not organism or not antimicrobial:
            raise DataValidationError(
                f"surveillance row {idx} needs non-empty 'period', "
                "'organism' and 'antimicrobial' fields"
            )
        if prop is None:
            raise DataValidationError(
                f"surveillance row {idx} (period {period!r}) reports "
                "neither a proportion nor a derivable numerator — the "
                "trend figure only plots REPORTED values"
            )
        if not 0.0 <= prop <= 1.0:
            raise DataValidationError(
                f"surveillance row {idx} proportion {prop!r} is outside "
                "[0, 1]"
            )
        if n_tested < 0:
            raise DataValidationError(
                f"surveillance row {idx} n_isolates_tested {n_tested} < 0"
            )
        records.append(SurveillanceRecord(
            source=str(row.get("source", "")),
            region=str(row.get("region", "")),
            period=period,
            organism=organism,
            antimicrobial=antimicrobial,
            n_isolates_tested=n_tested,
            n_nonsusceptible=n_nonsus_int,
            proportion_nonsusceptible=prop,
            denominator_note=str(row.get("denominator_note", "")),
            aggregation_level=str(
                row.get("aggregation_level", "country-year")
            ),
        ))
    return tuple(records)


def surveillance_trend_stats(
    records: Sequence[SurveillanceRecord],
) -> SurveillanceTrendStats:
    """Group records into per-(organism, antimicrobial) series."""
    if not records:
        raise DataValidationError(
            "no surveillance records to plot — import a GLASS/EARS-Net "
            "shaped CSV via /api/v1/amr/surveillance/import first"
        )
    periods = tuple(sorted({r.period for r in records}))
    keys = sorted({(r.organism, r.antimicrobial) for r in records})
    if len(keys) > _MAX_SURVEILLANCE_SERIES:
        raise DataValidationError(
            f"{len(keys)} (organism x antimicrobial) series exceed the "
            f"{_MAX_SURVEILLANCE_SERIES}-series figure limit — filter the "
            "import (the records stay untouched)"
        )
    series: list[TrendSeries] = []
    for organism, antimicrobial in keys:
        rows = [
            r for r in records
            if r.organism == organism and r.antimicrobial == antimicrobial
        ]
        by_period: dict[str, tuple[float, int]] = {}
        for r in rows:
            prop = r.proportion_nonsusceptible
            if prop is None:
                continue
            by_period[r.period] = (100.0 * prop, r.n_isolates_tested)
        series.append(TrendSeries(
            organism=organism,
            antimicrobial=antimicrobial,
            periods=tuple(p for p in periods if p in by_period),
            proportions=tuple(
                by_period[p][0] for p in periods if p in by_period
            ),
            n_isolates=tuple(
                by_period[p][1] for p in periods if p in by_period
            ),
        ))
    return SurveillanceTrendStats(series=tuple(series), periods=periods)


def plot_surveillance_trend(
    records: Sequence[SurveillanceRecord],
    title: str = "Non-susceptibility over time (as reported)",
) -> Any:
    """Line + marker trend per series with per-point denominators."""
    stats = surveillance_trend_stats(records)
    fig, ax = new_figure(figsize=(8.6, 5.0))
    for idx, s in enumerate(stats.series):
        color = PALETTE[idx % len(PALETTE)]
        xs = list(range(len(s.periods)))
        ys = list(s.proportions)
        ax.plot(xs, ys, marker="o", color=color, linewidth=1.6,
                label=f"{s.organism} — {s.antimicrobial}")
        for x, y, n in zip(xs, ys, s.n_isolates):
            if n:
                ax.annotate(
                    f"n={n}", (x, y), textcoords="offset points",
                    xytext=(0, 7), ha="center", fontsize=7,
                    color="#374151",
                )
    ax.set_xticks(list(range(len(stats.periods))))
    ax.set_xticklabels(stats.periods, rotation=45, ha="right")
    ax.set_ylabel("non-susceptible isolates (%)")
    ax.set_xlabel("period (as reported)")
    ax.set_ylim(-2.5, 102.5)
    ax.legend(loc="upper left", bbox_to_anchor=(1.02, 1.0),
              frameon=False, fontsize=8)
    ax.set_title(
        f"{title}\nreported proportions at their ORIGINAL aggregation "
        f"level — no incidence derivation, no population denominators "
        f"invented; {_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout()
    return fig


# ---------------------------------------------------------------------------
# 6. genome-qc — the assembly-QC pair over validated uploads
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class GenomeQcPoint:
    """One upload's assembly metrics (genome-qc)."""

    upload_id: str
    isolate_id: str
    organism_name: str
    filename: str
    file_format: str
    n_records: int
    total_bp: int
    n50_bp: int
    gc_percent: float
    ambiguous_fraction: float


@dataclass(frozen=True)
class GenomeQcStats:
    points: tuple[GenomeQcPoint, ...]

    @property
    def min_n50(self) -> int:
        return min(p.n50_bp for p in self.points)

    @property
    def max_n50(self) -> int:
        return max(p.n50_bp for p in self.points)

    @property
    def min_gc(self) -> float:
        return min(p.gc_percent for p in self.points)

    @property
    def max_gc(self) -> float:
        return max(p.gc_percent for p in self.points)

    def as_dict(self) -> dict:
        return {
            "n_uploads": len(self.points),
            "min_n50_bp": self.min_n50,
            "max_n50_bp": self.max_n50,
            "min_gc_percent": round(self.min_gc, 4),
            "max_gc_percent": round(self.max_gc, 4),
            "points": [
                {
                    "upload_id": p.upload_id,
                    "isolate_id": p.isolate_id,
                    "organism_name": p.organism_name,
                    "filename": p.filename,
                    "file_format": p.file_format,
                    "n_records": p.n_records,
                    "total_bp": p.total_bp,
                    "n50_bp": p.n50_bp,
                    "gc_percent": round(p.gc_percent, 4),
                    "ambiguous_fraction": p.ambiguous_fraction,
                }
                for p in self.points
            ],
        }


def genome_qc_stats(summaries: Sequence[dict[str, Any]]) -> GenomeQcStats:
    """Validate + collect the upload summaries' assembly metrics."""
    if not summaries:
        raise DataValidationError(
            "no genome uploads to plot — upload a validated FASTA/GenBank "
            "assembly via /api/v1/amr/isolates/{id}/genomes/upload first"
        )
    points: list[GenomeQcPoint] = []
    for idx, row in enumerate(summaries):
        try:
            summary = row.get("summary", row)
            point = GenomeQcPoint(
                upload_id=str(row.get("upload_id", f"upload-{idx + 1}")),
                isolate_id=str(row.get("isolate_id", "")),
                organism_name=str(row.get("organism_name", "")),
                filename=str(
                    summary.get("filename", row.get("filename", ""))
                ),
                file_format=str(
                    summary.get("format", row.get("file_format", ""))
                ),
                n_records=int(summary["records"]),
                total_bp=int(summary["total_bp"]),
                n50_bp=int(summary["n50_bp"]),
                gc_percent=float(summary["gc_percent"]),
                ambiguous_fraction=float(summary["ambiguous_fraction"]),
            )
        except (KeyError, TypeError, ValueError) as exc:
            raise DataValidationError(
                f"genome upload summary {idx} is malformed (needs records / "
                f"total_bp / n50_bp / gc_percent / ambiguous_fraction): {exc}"
            ) from exc
        if point.n50_bp <= 0 or point.total_bp <= 0:
            raise DataValidationError(
                f"genome upload summary {idx} carries a non-positive "
                "total_bp/n50_bp — not plottable"
            )
        points.append(point)
    return GenomeQcStats(points=tuple(points))


def plot_genome_qc(
    summaries: Sequence[dict[str, Any]],
    title: str = "Genome assembly QC",
) -> Any:
    """The two-panel assembly-QC figure (N50 vs length; GC vs ambiguous)."""
    stats = genome_qc_stats(summaries)
    fig, axes = new_figure(nrows=1, ncols=2, figsize=(11.2, 4.8))
    ax_a, ax_b = list(np.atleast_1d(axes).ravel())
    xs = [p.total_bp / 1_000_000.0 for p in stats.points]
    ys = [p.n50_bp / 1000.0 for p in stats.points]
    ax_a.scatter(xs, ys, color=PALETTE[0], s=64, zorder=3)
    for x, y, p in zip(xs, ys, stats.points):
        label = p.filename or p.upload_id
        ax_a.annotate(
            label, (x, y), textcoords="offset points", xytext=(5, 4),
            fontsize=7, color="#374151",
        )
    ax_a.set_xlabel("total length (Mbp)")
    ax_a.set_ylabel("N50 (kb)")
    ax_a.set_title("Assembly contiguity", fontsize=10)
    gcs = [p.gc_percent for p in stats.points]
    ambs = [100.0 * p.ambiguous_fraction for p in stats.points]
    ax_b.scatter(gcs, ambs, color=PALETTE[1], s=64, zorder=3)
    for x, y, p in zip(gcs, ambs, stats.points):
        label = p.filename or p.upload_id
        ax_b.annotate(
            label, (x, y), textcoords="offset points", xytext=(5, 4),
            fontsize=7, color="#374151",
        )
    ax_b.set_xlabel("GC content (%, length-weighted, unambiguous)")
    ax_b.set_ylabel("ambiguous bases (% of total)")
    ax_b.set_title("Composition + alphabet quality", fontsize=10)
    fig.suptitle(
        f"{title} — {len(stats.points)} validated upload(s); N50 "
        f"{stats.min_n50 / 1000:.1f}–{stats.max_n50 / 1000:.1f} kb, GC "
        f"{stats.min_gc:.1f}–{stats.max_gc:.1f}%; "
        f"{_RESEARCH_BOUNDARY_NOTE}",
        fontsize=10,
    )
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    return fig


# ---------------------------------------------------------------------------
# 7. amr-ml-roc — ROC / PR / calibration / score-by-class from REAL rows
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SplitRocStats:
    """One evaluation split's curve summary (amr-ml-roc)."""

    split: str
    n: int
    n_positive: int
    n_negative: int
    auroc: float | None
    average_precision: float | None
    brier: float

    def as_dict(self) -> dict:
        return {
            "split": self.split,
            "n": self.n,
            "n_positive": self.n_positive,
            "n_negative": self.n_negative,
            "auroc": round(self.auroc, 6) if self.auroc is not None else None,
            "average_precision": (
                round(self.average_precision, 6)
                if self.average_precision is not None else None
            ),
            "brier": round(self.brier, 6),
        }


@dataclass(frozen=True)
class AmrMlRocStats:
    splits: tuple[SplitRocStats, ...]

    def as_dict(self) -> dict:
        return {"splits": [s.as_dict() for s in self.splits]}


def parse_score_rows(
    rows: Sequence[dict[str, Any]],
) -> tuple[tuple[str, str, int, float], ...]:
    """Validate the score-row vocabulary (isolate_id / split / label /
    score — the trainer's exposed per-row evaluation scores)."""
    if not rows:
        raise DataValidationError(
            "no per-row evaluation scores to plot — train a model via "
            "/api/v1/amr/ml/train first (the figure draws REAL curves "
            "from the exposed score rows, never the aggregate AUROC)"
        )
    parsed: list[tuple[str, str, int, float]] = []
    for idx, row in enumerate(rows):
        try:
            isolate_id = str(row.get("isolate_id", f"row-{idx + 1}"))
            split = str(row["split"])
            label = int(row["label"])
            score = float(row["score"])
        except (KeyError, TypeError, ValueError) as exc:
            raise DataValidationError(
                f"score row {idx} is malformed (needs 'split', 'label' "
                f"(0/1) and 'score' in [0, 1]): {exc}"
            ) from exc
        if label not in (0, 1):
            raise DataValidationError(
                f"score row {idx} label {label!r} is not 0/1"
            )
        if not 0.0 <= score <= 1.0:
            raise DataValidationError(
                f"score row {idx} score {score!r} is outside [0, 1]"
            )
        parsed.append((isolate_id, split, label, score))
    return tuple(parsed)


def _split_auroc(rows: list[tuple[int, float]]) -> float | None:
    pos = [s for lab, s in rows if lab == 1]
    neg = [s for lab, s in rows if lab == 0]
    if not pos or not neg:
        return None
    wins = ties = 0
    for p in pos:
        for q in neg:
            if p > q:
                wins += 1
            elif p == q:
                ties += 1
    return (wins + 0.5 * ties) / (len(pos) * len(neg))


def _split_average_precision(rows: list[tuple[int, float]]) -> float | None:
    """AP = mean over positives of the precision at that positive
    (rows ranked by score desc, ties keep arrival order)."""
    n_pos = sum(1 for lab, _ in rows if lab == 1)
    if not n_pos:
        return None
    ranked = sorted(rows, key=lambda r: -r[1])
    hits = 0
    precision_sum = 0.0
    for k, (label, _score) in enumerate(ranked, start=1):
        if label == 1:
            hits += 1
            precision_sum += hits / k
    return precision_sum / n_pos


def amr_ml_roc_stats(score_rows: Sequence[dict[str, Any]]) -> AmrMlRocStats:
    """Per-split curve summaries over the REAL per-row scores."""
    parsed = parse_score_rows(score_rows)
    splits: list[SplitRocStats] = []
    for split in sorted({s for _, s, _, _ in parsed}):
        rows = [(lab, score) for _, s, lab, score in parsed if s == split]
        auroc = _split_auroc(rows)
        ap = _split_average_precision(rows)
        brier = sum((score - lab) ** 2 for lab, score in rows) / len(rows)
        splits.append(SplitRocStats(
            split=split,
            n=len(rows),
            n_positive=sum(1 for lab, _ in rows if lab == 1),
            n_negative=sum(1 for lab, _ in rows if lab == 0),
            auroc=auroc,
            average_precision=ap,
            brier=brier,
        ))
    if not any(s.n_positive and s.n_negative for s in splits):
        raise DataValidationError(
            "every split carries a single class — no ROC/PR curve is "
            "definable (the trainer's split gates should prevent this; "
            "regenerate the cohort)"
        )
    return AmrMlRocStats(splits=tuple(splits))


def _roc_points(rows: list[tuple[int, float]]) -> tuple[list[float], list[float]]:
    """Stepwise ROC points (FPR, TPR) over score-descending thresholds."""
    ranked = sorted(rows, key=lambda r: -r[1])
    n_pos = sum(1 for lab, _ in ranked if lab == 1)
    n_neg = len(ranked) - n_pos
    fpr, tpr = [0.0], [0.0]
    tp = fp = 0
    for label, _score in ranked:
        if label == 1:
            tp += 1
        else:
            fp += 1
        fpr.append(fp / n_neg)
        tpr.append(tp / n_pos)
    return fpr, tpr


def _pr_points(rows: list[tuple[int, float]]) -> tuple[list[float], list[float]]:
    """Stepwise PR points (recall, precision)."""
    ranked = sorted(rows, key=lambda r: -r[1])
    n_pos = sum(1 for lab, _ in ranked if lab == 1)
    recall, precision = [0.0], [1.0]
    tp = fp = 0
    for label, _score in ranked:
        if label == 1:
            tp += 1
        else:
            fp += 1
        recall.append(tp / n_pos)
        precision.append(tp / (tp + fp))
    return recall, precision


def plot_amr_ml_roc(
    score_rows: Sequence[dict[str, Any]],
    decision_threshold: float | None = None,
    title: str = "AMR ML evaluation — ROC / PR / calibration",
) -> Any:
    """The four-panel evaluation figure over REAL per-row scores.

    Panels: (a) ROC with the chance diagonal, (b) PR with the
    prevalence baseline, (c) the equal-width reliability diagram, and
    (d) the score-by-true-class distribution for the first evaluation
    split (with the decision threshold line when supplied).  Degenerate
    single-class splits are skipped on the curve panels and named in
    the legend — never silently fabricated.
    """
    stats = amr_ml_roc_stats(score_rows)
    parsed = parse_score_rows(score_rows)
    fig, axes = new_figure(nrows=2, ncols=2, figsize=(11.0, 8.6))
    ax_roc, ax_pr, ax_cal, ax_hist = list(np.atleast_1d(axes).ravel())
    curve_colors = {
        s.split: PALETTE[i % len(PALETTE)]
        for i, s in enumerate(stats.splits)
    }
    for s in stats.splits:
        rows = [(lab, score) for _, sp, lab, score in parsed if sp == s.split]
        color = curve_colors[s.split]
        if s.n_positive and s.n_negative:
            fpr, tpr = _roc_points(rows)
            ax_roc.step(fpr, tpr, where="post", color=color, linewidth=1.6,
                        label=f"{s.split} (AUC {s.auroc:.3f}, n={s.n})")
            recall, precision = _pr_points(rows)
            ax_pr.step(recall, precision, where="post", color=color,
                       linewidth=1.6,
                       label=f"{s.split} (AP {s.average_precision:.3f})")
        else:
            ax_roc.plot([], [], color=color, linestyle=":",
                        label=f"{s.split} (single class — no curve)")
    ax_roc.plot([0, 1], [0, 1], color="#9CA3AF", linewidth=1.0,
                linestyle="--", label="chance")
    ax_roc.set_xlabel("false-positive rate")
    ax_roc.set_ylabel("true-positive rate")
    ax_roc.set_xlim(0, 1)
    ax_roc.set_ylim(0, 1.02)
    ax_roc.set_title("(a) ROC — real per-row scores", fontsize=10)
    ax_roc.legend(fontsize=8, frameon=False, loc="lower right")
    for s in stats.splits:
        if not (s.n_positive and s.n_negative):
            continue
        prevalence = s.n_positive / s.n
        ax_pr.axhline(
            prevalence, color=curve_colors[s.split], linewidth=0.8,
            linestyle=":", alpha=0.6,
        )
    ax_pr.set_xlabel("recall (sensitivity)")
    ax_pr.set_ylabel("precision (PPV)")
    ax_pr.set_xlim(0, 1)
    ax_pr.set_ylim(0, 1.05)
    ax_pr.set_title("(b) Precision–recall (dotted = prevalence)", fontsize=10)
    ax_pr.legend(fontsize=8, frameon=False, loc="lower left")
    for s in stats.splits:
        rows = [(lab, score) for _, sp, lab, score in parsed if sp == s.split]
        mean_pred, observed = [], []
        for lo, hi in itertools.pairwise(_CALIBRATION_BIN_EDGES):
            in_bin = [
                (lab, score) for lab, score in rows
                if (lo <= score < hi) or (hi == 1.0 and score == 1.0)
            ]
            if not in_bin:
                continue
            mean_pred.append(sum(s for _, s in in_bin) / len(in_bin))
            observed.append(100.0 * sum(l for l, _ in in_bin) / len(in_bin))
        ax_cal.plot(
            [100.0 * p for p in mean_pred], observed, marker="o",
            linestyle="-", color=curve_colors[s.split], linewidth=1.4,
            label=s.split,
        )
    ax_cal.plot([0, 100], [0, 100], color="#9CA3AF", linewidth=1.0,
                linestyle="--")
    ax_cal.set_xlabel("mean predicted probability (%)")
    ax_cal.set_ylabel("observed non-susceptible (%)")
    ax_cal.set_xlim(0, 100)
    ax_cal.set_ylim(0, 100)
    ax_cal.set_title("(c) Calibration (equal-width bins)", fontsize=10)
    ax_cal.legend(fontsize=8, frameon=False, loc="upper left")
    first = stats.splits[0]
    rows = [(lab, score) for _, sp, lab, score in parsed if sp == first.split]
    scores_pos = [score for lab, score in rows if lab == 1]
    scores_neg = [score for lab, score in rows if lab == 0]
    bins = list(_CALIBRATION_BIN_EDGES)
    ax_hist.hist(
        scores_neg, bins=bins, color=PALETTE[0], alpha=0.65,
        label=f"susceptible (n={len(scores_neg)})",
    )
    ax_hist.hist(
        scores_pos, bins=bins, color=PALETTE[3], alpha=0.65,
        label=f"non-susceptible (n={len(scores_pos)})",
    )
    if decision_threshold is not None:
        ax_hist.axvline(
            decision_threshold, color="#111827", linewidth=1.1,
            linestyle="--",
            label=f"threshold {decision_threshold:g}",
        )
    ax_hist.set_xlabel("predicted probability of non-susceptibility")
    ax_hist.set_ylabel("isolates (n)")
    ax_hist.set_title(f"(d) Score distribution — {first.split} split",
                      fontsize=10)
    ax_hist.legend(fontsize=8, frameon=False)
    fig.suptitle(
        f"{title}\ncurves drawn from the trainer's exposed per-row "
        f"evaluation scores (holdout + external site) — SYNTHETIC cohort, "
        f"demo mode only; no clinical claim",
        fontsize=10,
    )
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    return fig


# ---------------------------------------------------------------------------
# 8. gene-phenotype concordance — R22, the genomics x AST joint figure
# ---------------------------------------------------------------------------

#: The four pair categories' colorblind-safe fills, keyed to the
#: module's S/R accents: concordant-resistant keeps the R red, the
#: discordant phenotype-R/no-gene state keeps the I amber (an alert,
#: not a call), the discordant gene-present/susceptible state takes the
#: palette's violet (the genotype's own accent), and concordant-
#: susceptible keeps the S teal.
_CONCORDANCE_COLORS: dict[str, str] = {
    "concordant_resistant": PALETTE[3],       # red-900  (the R accent)
    "phenotype_r_no_gene": PALETTE[1],        # amber    (the alert)
    "gene_present_susceptible": PALETTE[5],   # violet   (the genotype)
    "concordant_susceptible": PALETTE[0],     # teal     (the S accent)
}


def _genotype_supported(
    gene_classes: Sequence[str], antimicrobial: str,
) -> bool:
    """The genomics import lane's OWN coarse class matching.

    Mirrors ``discordance_report`` exactly — the antimicrobial's drug
    class is tokenized (>3-char tokens) and a gene call supports the
    phenotype side when ANY token appears in the call's resistance
    class.  Coarse by design: the concordance figure surfaces
    expert-review candidates, it never auto-resolves (part24 Stage 7).
    """
    from pharmaml.amr.antibiotics import get_antimicrobial

    agent = get_antimicrobial(antimicrobial)
    drug_class = (
        agent.drug_class.lower() if agent
        else antimicrobial.lower()
    )
    class_tokens = [
        tok for tok in drug_class.replace("-", " ").split()
        if len(tok) > 3
    ]
    return any(
        tok in (gcls or "").lower()
        for gcls in gene_classes
        for tok in class_tokens
    )


@dataclass(frozen=True)
class IsolateConcordanceRow:
    """One isolate's genotype-vs-phenotype pair accounting."""

    isolate_id: str
    #: the called (S/I/R) interpretations joined against a gene-call set
    n_pairs: int
    n_concordant_resistant: int
    n_phenotype_r_no_gene: int
    n_gene_present_susceptible: int
    n_concordant_susceptible: int

    @property
    def n_concordant(self) -> int:
        return (
            self.n_concordant_resistant + self.n_concordant_susceptible
        )

    @property
    def concordance_percent(self) -> float | None:
        if not self.n_pairs:
            return None
        return 100.0 * self.n_concordant / self.n_pairs


@dataclass(frozen=True)
class GenePhenotypeConcordanceStats:
    """The session-wide genotype-phenotype concordance accounting.

    Single-sided isolates (a gene-call set without interpretations, or
    interpretations without a gene-call set) are EXCLUDED from the
    pair denominators AND stated — never silently dropped.
    """

    rows: tuple[IsolateConcordanceRow, ...]
    n_pairs: int
    n_concordant: int
    concordance_percent: float
    ci_low: float
    ci_high: float
    genotype_only_isolates: tuple[str, ...]
    phenotype_only_isolates: tuple[str, ...]
    #: honest-state AST cells (no breakpoint / not applicable / not
    #: tested / insufficient data) excluded from the pair denominators
    n_honest_excluded_cells: int
    #: gene-call sets whose tool import carried no resistance class —
    #: they cannot enter the class matching and are stated, never
    #: silently treated as gene-absent
    call_sets_without_class: tuple[str, ...]

    def as_dict(self) -> dict:
        return {
            "n_pairs": self.n_pairs,
            "n_concordant": self.n_concordant,
            "concordance_percent": round(self.concordance_percent, 4),
            "ci_low": round(self.ci_low, 4),
            "ci_high": round(self.ci_high, 4),
            "n_isolates_joined": len(self.rows),
            "n_genotype_only": len(self.genotype_only_isolates),
            "n_phenotype_only": len(self.phenotype_only_isolates),
            "genotype_only_isolates": list(self.genotype_only_isolates),
            "phenotype_only_isolates": list(self.phenotype_only_isolates),
            "n_honest_excluded_cells": self.n_honest_excluded_cells,
            "call_sets_without_class": list(self.call_sets_without_class),
            "rows": [
                {
                    "isolate_id": r.isolate_id,
                    "n_pairs": r.n_pairs,
                    "n_concordant_resistant": r.n_concordant_resistant,
                    "n_phenotype_r_no_gene": r.n_phenotype_r_no_gene,
                    "n_gene_present_susceptible": (
                        r.n_gene_present_susceptible
                    ),
                    "n_concordant_susceptible": r.n_concordant_susceptible,
                }
                for r in self.rows
            ],
        }


def gene_phenotype_concordance_stats(
    gene_calls: Mapping[str, Sequence[str]],
    gene_details: Mapping[str, Sequence[Mapping[str, Any]]],
    interpretations: Mapping[str, Sequence[ASTInterpretation]],
) -> GenePhenotypeConcordanceStats:
    """Join the imported acquired-gene calls with the called AST
    interpretations — per isolate, through the import lane's coarse
    class matching.

    ``gene_calls`` maps isolate_id -> gene symbols (the session store's
    display lane); ``gene_details`` maps isolate_id -> the imported
    call records carrying ``class_of_resistance`` (the store keeps the
    full calls beside the symbols precisely so this joint figure never
    guesses a class).  The four pair categories, the session Wilson
    95% CI and BOTH single-sided isolate lists ride the stats.

    Raises :class:`DataValidationError` when NO isolate carries both
    sides, or when every joined isolate's call set lacks class
    information — the honest refusals, never a fabricated panel.
    """
    joined = [
        iso for iso in gene_calls
        if iso in interpretations and interpretations[iso]
        and gene_calls[iso]
    ]
    without_class = tuple(
        sorted(
            iso for iso in joined
            if not any(
                str(rec.get("class_of_resistance") or "").strip()
                for rec in gene_details.get(iso, ())
            )
        )
    )
    matchable = [iso for iso in joined if iso not in without_class]
    genotype_only = tuple(sorted(
        iso for iso in gene_calls
        if gene_calls[iso] and iso not in interpretations
    ))
    phenotype_only = tuple(sorted(
        iso for iso in interpretations
        if interpretations[iso] and iso not in gene_calls
    ))
    if not matchable:
        if joined and not matchable:
            raise DataValidationError(
                "every isolate with both sides carries a gene-call set "
                "imported WITHOUT resistance classes — the concordance "
                "figure never guesses a class (re-import via "
                "/api/v1/amr/genomics/import)"
            )
        raise DataValidationError(
            "no isolate in this session carries BOTH an imported "
            "gene-call set AND a called AST interpretation — import "
            "genomics via /api/v1/amr/genomics/import and interpret AST "
            "cells first; the concordance figure has no fabricated "
            "fallback"
        )
    rows: list[IsolateConcordanceRow] = []
    n_pairs = n_concordant = honest_excluded = 0
    for iso in sorted(matchable):
        classes = [
            str(rec.get("class_of_resistance") or "")
            for rec in gene_details.get(iso, ())
        ]
        n_cr = n_pr = n_gps = n_cs = 0
        for interp in interpretations[iso]:
            if interp.category in _HONEST_CATEGORIES:
                honest_excluded += 1
                continue
            supported = _genotype_supported(
                classes, interp.observation.antimicrobial,
            )
            phenotype_r = interp.category in (
                ASTCategory.R, ASTCategory.I,
            )
            if phenotype_r and supported:
                n_cr += 1
            elif phenotype_r:
                n_pr += 1
            elif supported:
                n_gps += 1
            else:
                n_cs += 1
        pairs = n_cr + n_pr + n_gps + n_cs
        if not pairs:
            continue
        rows.append(IsolateConcordanceRow(
            isolate_id=iso, n_pairs=pairs,
            n_concordant_resistant=n_cr,
            n_phenotype_r_no_gene=n_pr,
            n_gene_present_susceptible=n_gps,
            n_concordant_susceptible=n_cs,
        ))
        n_pairs += pairs
        n_concordant += n_cr + n_cs
    if not rows or not n_pairs:
        raise DataValidationError(
            "no genotype-phenotype pair exists — the joined isolates' "
            "interpretations are all honest non-call states; the "
            "concordance figure has no fabricated fallback"
        )
    lo, hi = _wilson_ci(n_concordant, n_pairs)
    return GenePhenotypeConcordanceStats(
        rows=tuple(rows),
        n_pairs=n_pairs,
        n_concordant=n_concordant,
        concordance_percent=100.0 * n_concordant / n_pairs,
        ci_low=100.0 * lo,
        ci_high=100.0 * hi,
        genotype_only_isolates=genotype_only,
        phenotype_only_isolates=phenotype_only,
        n_honest_excluded_cells=honest_excluded,
        call_sets_without_class=without_class,
    )


def plot_gene_phenotype_concordance(
    gene_calls: Mapping[str, Sequence[str]],
    gene_details: Mapping[str, Sequence[Mapping[str, Any]]],
    interpretations: Mapping[str, Sequence[ASTInterpretation]],
    title: str = "Gene-phenotype concordance (coarse class matching)",
) -> Any:
    """Per-isolate stacked concordance bars with the session CI.

    Four stacked segments per isolate (concordant-resistant /
    phenotype-R-no-gene / gene-present-susceptible / concordant-
    susceptible), the pair denominator under every bar, the session
    concordance with its Wilson 95% CI in the header, and BOTH
    single-sided isolate groups stated in the footnote — the honest
    exclusions stay in the dark about nothing.
    """
    stats = gene_phenotype_concordance_stats(
        gene_calls, gene_details, interpretations,
    )
    plotted = sorted(
        stats.rows,
        key=lambda r: (
            -(r.concordance_percent or 0.0), r.isolate_id,
        ),
    )
    fig, ax = new_figure(
        figsize=(9.6, 0.72 * len(plotted) + 3.0),
    )
    ys = range(len(plotted))
    categories = (
        "concordant_resistant", "phenotype_r_no_gene",
        "gene_present_susceptible", "concordant_susceptible",
    )
    labels = {
        "concordant_resistant": "concordant — phenotype R/I, gene present",
        "phenotype_r_no_gene": (
            "discordant — phenotype R/I, no matching gene call"
        ),
        "gene_present_susceptible": (
            "discordant — gene call present, phenotype S"
        ),
        "concordant_susceptible": "concordant — phenotype S, no gene call",
    }
    left = [0] * len(plotted)
    for cat in categories:
        widths = [
            getattr(r, f"n_{cat}")
            for r in plotted
        ]
        ax.barh(
            list(ys), widths, left=left, height=0.55,
            color=_CONCORDANCE_COLORS[cat],
            label=labels[cat],
        )
        left = [l + w for l, w in zip(left, widths)]
    for y, row in zip(ys, plotted):
        ax.text(
            row.n_pairs + 0.15, y,
            f"n={row.n_pairs}, {row.concordance_percent:.0f}%",
            va="center", fontsize=8,
        )
    ax.set_yticks(list(ys))
    ax.set_yticklabels([r.isolate_id for r in plotted])
    ax.invert_yaxis()
    ax.set_xlim(0, max(r.n_pairs for r in plotted) * 1.35 + 1)
    ax.set_xlabel("called AST interpretations joined to a gene-call set (n)")
    ax.legend(fontsize=7.5, frameon=False, loc="lower right")
    footnote = (
        f"excluded, stated: {len(stats.genotype_only_isolates)} "
        f"genotype-only ({', '.join(stats.genotype_only_isolates) or 'none'})"
        f"; {len(stats.phenotype_only_isolates)} phenotype-only "
        f"({', '.join(stats.phenotype_only_isolates) or 'none'})"
        f"; {stats.n_honest_excluded_cells} honest-state cells"
    )
    if stats.call_sets_without_class:
        footnote += (
            f"; class-less call sets {', '.join(stats.call_sets_without_class)}"
        )
    ax.set_title(
        f"{title}\nsession concordance {stats.concordance_percent:.1f}% "
        f"(Wilson 95% CI {stats.ci_low:.1f}\u2013{stats.ci_high:.1f}), "
        f"n={stats.n_pairs} pairs across {len(stats.rows)} isolates; "
        f"{footnote}; {_RESEARCH_BOUNDARY_NOTE}",
        fontsize=9,
    )
    fig.tight_layout()
    return fig


__all__ = [
    "AmrMlRocStats",
    "AntibiogramBar",
    "AntibiogramStackStats",
    "AstSirMatrix",
    "GenomeQcPoint",
    "GenomeQcStats",
    "MicDistributionStats",
    "MicPanelStats",
    "PrevalenceRow",
    "ResistancePrevalenceStats",
    "SplitRocStats",
    "SurveillanceTrendStats",
    "TrendSeries",
    "amr_ml_roc_stats",
    "antibiogram_stack_stats",
    "ast_sir_matrix",
    "gene_phenotype_concordance_stats",
    "genome_qc_stats",
    "mic_distribution_stats",
    "parse_score_rows",
    "parse_surveillance_rows",
    "plot_amr_ml_roc",
    "plot_antibiogram_stacked",
    "plot_ast_sir_heatmap",
    "plot_gene_phenotype_concordance",
    "plot_genome_qc",
    "plot_mic_distribution",
    "plot_resistance_prevalence",
    "plot_surveillance_trend",
    "resistance_prevalence_stats",
    "surveillance_trend_stats",
]
