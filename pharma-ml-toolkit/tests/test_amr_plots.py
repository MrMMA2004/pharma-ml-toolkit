"""The Bacteriology & AMR figure engines — part26 R20 known-answer suite.

Every headline number is independently stated (the demo AST panel is
hand-checkable against the synthetic seed breakpoint table: 6 S /
0 I / 6 R / 4 NO_BREAKPOINT over 16 interpreted cells, 8 exact MIC
values, 4 censored MIC reports, 4 excluded zone diameters), and the
AMR ML consistency pin proves the figure's recomputed AUROC equals
the trainer's reported AUROC for both evaluation splits — the figure
draws the REAL per-row scores, never a fabricated curve.
"""

from __future__ import annotations

import pytest

from pharmaml.amr.ast import parse_reported_value
from pharmaml.amr.breakpoints import default_registry, interpret
from pharmaml.amr.isolates import DEMO_AST_PANEL, IsolateRegistry
from pharmaml.amr.ml import generate_ml_cohort, train_resistance_model
from pharmaml.amr.models import (
    AMRModelRunSpec,
    ASTCategory,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
)
from pharmaml.amr.taxonomy import get_organism
from pharmaml.exceptions import DataValidationError
from pharmaml.viz import close_figure
from pharmaml.viz.amr_plots import (
    amr_ml_roc_stats,
    antibiogram_stack_stats,
    ast_sir_matrix,
    gene_phenotype_concordance_stats,
    genome_qc_stats,
    mic_distribution_stats,
    parse_score_rows,
    parse_surveillance_rows,
    plot_amr_ml_roc,
    plot_antibiogram_stacked,
    plot_ast_sir_heatmap,
    plot_gene_phenotype_concordance,
    plot_genome_qc,
    plot_mic_distribution,
    plot_resistance_prevalence,
    plot_surveillance_trend,
    resistance_prevalence_stats,
    surveillance_trend_stats,
)


def demo_interpretations():
    """The demo AST panel interpreted through the REAL engine path
    (the same scope derivation the /amr/ast/interpret route uses)."""
    registry = IsolateRegistry()
    registry.load_demo_cohort()
    reg = default_registry()
    out = []
    for isolate_id, antimicrobial, method, reported, unit in DEMO_AST_PANEL:
        iso = registry.get(isolate_id)
        organism = get_organism(iso.tax_id)
        scope = ";".join(
            s for s in (organism.scientific_name, organism.organism_group) if s
        )
        value, operator = parse_reported_value(reported)
        obs = ASTObservation(
            isolate_id=isolate_id, antimicrobial=antimicrobial,
            method=ASTMethod(method), value=value,
            unit=ASTValueUnit(unit), operator=operator,
        )
        out.append(interpret(obs, scope, reg))
    return out


@pytest.fixture(autouse=True)
def close_all():
    yield
    from pharmaml.viz._compat import get_pyplot

    get_pyplot().close("all")


# ---------------------------------------------------------------------------
# ast-heatmap
# ---------------------------------------------------------------------------


class TestAstHeatmap:
    def test_matrix_known_answers_over_the_demo_panel(self):
        stats = ast_sir_matrix(demo_interpretations())
        # 8 distinct isolates x 8 antimicrobials; 16 observed cells
        assert stats.isolates == (
            "ISO-000001", "ISO-000002", "ISO-000003", "ISO-000004",
            "ISO-000005", "ISO-000008", "ISO-000010", "ISO-000012",
        )
        assert stats.antimicrobials == (
            "cefoxitin", "ceftriaxone", "ciprofloxacin", "erythromycin",
            "linezolid", "meropenem", "oxacillin", "vancomycin",
        )
        assert stats.n_cells_observed == 16
        assert stats.n_cells_absent == 48
        # hand-checkable against the synthetic seed table:
        # S: cipro 0.06, ceftriaxone 0.25, mero 0.5, cipro <=0.25,
        #    vancomycin 1, linezolid 2
        # R: ceftriaxone >64, mero 16, mero >16, cefoxitin 21mm,
        #    vancomycin >32, erythromycin 6mm
        # NO_BREAKPOINT: cipro+ceftriaxone disk (S. aureus), oxacillin
        #    MIC (S. aureus), cipro MIC (C. jejuni)
        assert (stats.n_s, stats.n_i, stats.n_r, stats.n_no_breakpoint) == (
            6, 0, 6, 4,
        )
        assert stats.table_versions == ("16.1",)
        assert stats.category_systems == ("EUCAST",)

    def test_specific_cells(self):
        stats = ast_sir_matrix(demo_interpretations())
        row = stats.cells[stats.isolates.index("ISO-000003")]
        assert row[stats.antimicrobials.index("meropenem")] == "R"
        row1 = stats.cells[stats.isolates.index("ISO-000001")]
        assert row1[stats.antimicrobials.index("ciprofloxacin")] == "S"

    def test_figure_structure_and_honest_states(self):
        fig = plot_ast_sir_heatmap(demo_interpretations())
        ax = fig.axes[0]
        assert "16 interpreted cells" in ax.get_title()
        assert "6 S / 0 I / 6 R" in ax.get_title()
        assert "48 not observed" in ax.get_title()
        legend_texts = [t.get_text() for t in ax.get_legend().get_texts()]
        assert any("no breakpoint (kept honest)" in t for t in legend_texts)
        assert any("not observed this session" in t for t in legend_texts)
        close_figure(fig)

    def test_empty_refused(self):
        with pytest.raises(DataValidationError, match="no AST interpretations"):
            ast_sir_matrix([])


# ---------------------------------------------------------------------------
# mic-distribution
# ---------------------------------------------------------------------------


class TestMicDistribution:
    def test_known_answers_over_the_demo_panel(self):
        interps = demo_interpretations()
        stats = mic_distribution_stats([i.observation for i in interps])
        # 12 MIC rows = 8 exact + 4 censored; 4 zone rows excluded
        assert stats.n_zone_excluded == 4
        assert sum(p.n_exact for p in stats.panels) == 8
        assert sum(p.n_censored for p in stats.panels) == 4
        assert len(stats.panels) == 6
        # the censored reports, verbatim
        censored = {
            p.antimicrobial: p.censored
            for p in stats.panels if p.censored
        }
        assert censored["ceftriaxone"] == ((">", 64.0, 1),)
        assert censored["ciprofloxacin"] == (("≤", 0.25, 1),)
        assert censored["meropenem"] == ((">", 16.0, 1),)
        assert censored["vancomycin"] == ((">", 32.0, 1),)
        # an exact value bins to its nearest doubling dilution
        mero = next(p for p in stats.panels if p.antimicrobial == "meropenem")
        assert dict(mero.dilution_bins)[0.5] == 1

    def test_figure_states_censoring_and_zone_exclusions(self):
        interps = demo_interpretations()
        fig = plot_mic_distribution([i.observation for i in interps])
        titles = [ax.get_title() for ax in fig.axes if ax.get_visible()]
        assert any("4 zone-diameter" in t or "zone-diameter" in t
                   for t in [fig._suptitle.get_text()])
        assert any("censored" in t for t in titles)
        close_figure(fig)

    def test_zone_only_refused(self):
        obs = ASTObservation(
            isolate_id="I1", antimicrobial="cefoxitin",
            method=ASTMethod.DISK_DIFFUSION, value=21.0,
            unit=ASTValueUnit.MM,
        )
        with pytest.raises(DataValidationError, match="zone-diameter"):
            mic_distribution_stats([obs])

    def test_empty_refused(self):
        with pytest.raises(DataValidationError, match="no AST observations"):
            mic_distribution_stats([])


# ---------------------------------------------------------------------------
# antibiogram-stacked
# ---------------------------------------------------------------------------


class TestAntibiogramStacked:
    def test_known_answers(self):
        stats = antibiogram_stack_stats(demo_interpretations())
        # 12 called cells (6 S + 6 R) + 4 honest-state exclusions
        assert stats.n_cells_excluded == 4
        assert sum(b.n_tested for b in stats.bars) == 12
        mero = next(b for b in stats.bars if b.antimicrobial == "meropenem")
        assert (mero.n_s, mero.n_i, mero.n_r, mero.n_excluded) == (1, 0, 2, 0)
        oxa = next(b for b in stats.bars if b.antimicrobial == "oxacillin")
        assert (oxa.n_tested, oxa.n_excluded) == (0, 1)

    def test_figure_carries_denominators(self):
        fig = plot_antibiogram_stacked(demo_interpretations())
        ax = fig.axes[0]
        labels = [t.get_text() for t in ax.get_xticklabels()]
        assert any("n=3" in lbl for lbl in labels)   # meropenem
        assert any("1 excl." in lbl for lbl in labels)  # oxacillin
        assert "4 honest-state cell(s)" in ax.get_title()
        close_figure(fig)

    def test_all_honest_refused(self):
        interps = [
            i for i in demo_interpretations()
            if i.category == ASTCategory.NO_BREAKPOINT
        ]
        with pytest.raises(DataValidationError, match="no interpreted cell"):
            antibiogram_stack_stats(interps)


# ---------------------------------------------------------------------------
# resistance-prevalence
# ---------------------------------------------------------------------------


class TestResistancePrevalence:
    def test_known_answers_with_hand_checkable_ci(self):
        stats = resistance_prevalence_stats(demo_interpretations())
        rows = {r.antimicrobial: r for r in stats.rows}
        # meropenem: 2 R of 3 called -> 66.7%, Wilson CI hand-checkable
        mero = rows["meropenem"]
        assert (mero.n_r, mero.n_tested) == (2, 3)
        assert mero.percent_r == pytest.approx(66.6667, abs=1e-3)
        # Wilson 95% for 2/3: (0.2077, 0.9386) per the same formula the
        # antibiogram engine uses (z = 1.959963984540054)
        assert mero.ci_low == pytest.approx(20.77, abs=0.1)
        assert mero.ci_high == pytest.approx(93.85, abs=0.1)
        # exclusions ride every row
        assert rows["oxacillin"].n_excluded == 1
        assert rows["oxacillin"].n_tested == 0
        # cefoxitin 1/1 -> 100% with a real CI, not a point mass
        assert rows["cefoxitin"].percent_r == 100.0
        assert rows["cefoxitin"].ci_high == 100.0

    def test_figure_carries_ci_and_denominators(self):
        fig = plot_resistance_prevalence(demo_interpretations())
        ax = fig.axes[0]
        ylabels = [t.get_text() for t in ax.get_yticklabels()]
        assert "meropenem" in ylabels
        assert "95% CI" in ax.get_title()
        assert "denominators = called S/I/R cells" in ax.get_title()
        close_figure(fig)

    def test_all_honest_refused(self):
        interps = [
            i for i in demo_interpretations()
            if i.category == ASTCategory.NO_BREAKPOINT
        ]
        with pytest.raises(DataValidationError, match="no called"):
            resistance_prevalence_stats(interps)


# ---------------------------------------------------------------------------
# surveillance-trend
# ---------------------------------------------------------------------------


class TestSurveillanceTrend:
    ROWS = (
        {"source": "GLASS", "region": "X", "period": "2023",
         "organism": "Escherichia coli", "antimicrobial": "meropenem",
         "n_isolates_tested": 100, "n_nonsusceptible": 25,
         "proportion_nonsusceptible": 0.25},
        {"source": "GLASS", "region": "X", "period": "2024",
         "organism": "Escherichia coli", "antimicrobial": "meropenem",
         "n_isolates_tested": 120, "n_nonsusceptible": 60,
         "proportion_nonsusceptible": 0.5},
        {"source": "GLASS", "region": "X", "period": "2023",
         "organism": "Klebsiella pneumoniae", "antimicrobial": "meropenem",
         "n_isolates_tested": 50, "proportion_nonsusceptible": 0.1},
    )

    def test_parse_and_stats(self):
        records = parse_surveillance_rows(self.ROWS)
        assert len(records) == 3
        stats = surveillance_trend_stats(records)
        assert stats.periods == ("2023", "2024")
        eco = stats.series[0]
        assert eco.organism == "Escherichia coli"
        assert eco.proportions == (25.0, 50.0)
        assert eco.n_isolates == (100, 120)
        assert eco.delta_pp == 25.0
        kleb = stats.series[1]
        assert kleb.proportions == (10.0,)

    def test_figure_honesty_note(self):
        fig = plot_surveillance_trend(parse_surveillance_rows(self.ROWS))
        ax = fig.axes[0]
        assert "no incidence derivation" in ax.get_title()
        assert "as reported" in ax.get_title().lower()
        close_figure(fig)

    def test_malformed_row_refused(self):
        with pytest.raises(DataValidationError, match="malformed"):
            parse_surveillance_rows([{"period": "2023"}])

    def test_out_of_range_proportion_refused(self):
        bad = dict(self.ROWS[0], proportion_nonsusceptible=1.5)
        with pytest.raises(DataValidationError, match="outside"):
            parse_surveillance_rows([bad])

    def test_missing_rows_refused(self):
        with pytest.raises(DataValidationError, match="surveillance_rows"):
            parse_surveillance_rows([])

    def test_series_cap_refused(self):
        rows = []
        for i in range(9):
            rows.append({
                "period": "2023", "organism": f"org-{i}",
                "antimicrobial": "meropenem",
                "n_isolates_tested": 10,
                "proportion_nonsusceptible": 0.1,
            })
        with pytest.raises(DataValidationError, match="series exceed"):
            surveillance_trend_stats(parse_surveillance_rows(rows))


# ---------------------------------------------------------------------------
# genome-qc
# ---------------------------------------------------------------------------

GENOME_SUMMARIES = [
    {
        "upload_id": "GU-000001", "isolate_id": "ISO-000001",
        "organism_name": "Escherichia coli",
        "summary": {
            "filename": "eco-assembly.fasta", "format": "fasta",
            "records": 3, "total_bp": 5000, "n50_bp": 2000,
            "gc_percent": 50.5, "ambiguous_fraction": 0.001,
        },
    },
    {
        "upload_id": "GU-000002", "isolate_id": "ISO-000002",
        "organism_name": "Klebsiella pneumoniae",
        "summary": {
            "filename": "kpn-assembly.fasta", "format": "fasta",
            "records": 2, "total_bp": 8000, "n50_bp": 5000,
            "gc_percent": 57.2, "ambiguous_fraction": 0.0,
        },
    },
]


class TestGenomeQc:
    def test_known_answers(self):
        stats = genome_qc_stats(GENOME_SUMMARIES)
        assert len(stats.points) == 2
        assert (stats.min_n50, stats.max_n50) == (2000, 5000)
        assert stats.min_gc == 50.5
        assert stats.max_gc == 57.2
        p = stats.points[0]
        assert (p.filename, p.n_records, p.total_bp) == (
            "eco-assembly.fasta", 3, 5000,
        )

    def test_figure_two_panels(self):
        fig = plot_genome_qc(GENOME_SUMMARIES)
        assert len(fig.axes) == 2
        assert fig.axes[0].get_xlabel() == "total length (Mbp)"
        assert "N50" in fig.axes[0].get_ylabel()
        assert "2 validated upload(s)" in fig._suptitle.get_text()
        close_figure(fig)

    def test_empty_refused(self):
        with pytest.raises(DataValidationError, match="no genome uploads"):
            genome_qc_stats([])

    def test_malformed_summary_refused(self):
        with pytest.raises(DataValidationError, match="malformed"):
            genome_qc_stats([{"summary": {"records": 1}}])


# ---------------------------------------------------------------------------
# amr-ml-roc — real per-row scores, consistency-pinned
# ---------------------------------------------------------------------------


def train_demo():
    cohort, summary = generate_ml_cohort(562, "ceftriaxone", n_subjects=40)
    spec = AMRModelRunSpec(
        organism=summary["task"].split(" + ")[0],
        antimicrobial="ceftriaxone",
        feature_set="resistance gene presence (task vocabulary)",
        split_policy="subject-grouped; site-B external, never trained",
        label_source="deterministic synthetic rule (demo)",
    )
    return train_resistance_model(spec, cohort)


class TestAmrMlRoc:
    def test_hand_computed_mini_case(self):
        rows = (
            {"split": "holdout", "label": 1, "score": 0.9},
            {"split": "holdout", "label": 1, "score": 0.7},
            {"split": "holdout", "label": 0, "score": 0.6},
            {"split": "holdout", "label": 0, "score": 0.2},
        )
        stats = amr_ml_roc_stats(rows).splits[0]
        # perfect separation: AUROC 1, AP 1, Brier 0.125
        assert stats.auroc == 1.0
        assert stats.average_precision == 1.0
        assert stats.brier == pytest.approx(0.125)
        assert (stats.n_positive, stats.n_negative) == (2, 2)

    def test_consistency_with_the_trainer(self):
        payload = train_demo().as_dict()
        rows = payload["score_rows"]
        # only the two evaluation splits are exposed
        assert {r["split"] for r in rows} == {"holdout", "external-site-B"}
        for metric in payload["metrics"]:
            if metric["split"] == "train":
                continue
            sub = [r for r in rows if r["split"] == metric["split"]]
            recomputed = amr_ml_roc_stats(sub).splits[0]
            assert recomputed.n == metric["n_isolates"]
            # THE consistency pin: same numbers, not a re-derivation
            assert round(recomputed.auroc, 4) == metric["auroc"]

    def test_figure_four_panels_with_threshold(self):
        payload = train_demo().as_dict()
        fig = plot_amr_ml_roc(
            payload["score_rows"],
            decision_threshold=payload["decision_threshold"],
        )
        assert len(fig.axes) == 4
        roc_labels = [
            t.get_text() for t in fig.axes[0].get_legend().get_texts()
        ]
        assert any("holdout" in t for t in roc_labels)
        assert any("chance" in t for t in roc_labels)
        assert "real per-row scores" in fig.axes[0].get_title()
        assert "per-row" in fig._suptitle.get_text()
        close_figure(fig)

    def test_empty_refused(self):
        with pytest.raises(DataValidationError, match="no per-row"):
            parse_score_rows([])

    def test_bad_label_refused(self):
        with pytest.raises(DataValidationError, match="not 0/1"):
            parse_score_rows([{"split": "s", "label": 2, "score": 0.5}])

    def test_single_class_refused(self):
        rows = (
            {"split": "s", "label": 1, "score": 0.9},
            {"split": "s", "label": 1, "score": 0.1},
        )
        with pytest.raises(DataValidationError, match="single class"):
            amr_ml_roc_stats(rows)


# ---------------------------------------------------------------------------
# gene-phenotype-concordance (R22)
# ---------------------------------------------------------------------------

_BETA_LACTAM_DETAILS = (
    {"gene_symbol": "blaTEM-1", "class_of_resistance": "BETA-LACTAM"},
    {"gene_symbol": "blaOXA-1", "class_of_resistance": "BETA-LACTAM"},
)


def _by_isolate(interps):
    out = {}
    for interp in interps:
        out.setdefault(interp.observation.isolate_id, []).append(interp)
    return out


class TestGenePhenotypeConcordance:
    def test_known_answers_over_the_demo_cohort(self):
        by_iso = _by_isolate(demo_interpretations())
        stats = gene_phenotype_concordance_stats(
            {"ISO-000001": ("blaTEM-1", "blaOXA-1")},
            {"ISO-000001": _BETA_LACTAM_DETAILS},
            by_iso,
        )
        # ISO-000001's demo cells are ciprofloxacin S (fluoroquinolone
        # — no matching gene) and ceftriaxone S (third-generation
        # cephalosporin beta-lactam — the BETA-LACTAM class matches),
        # so the beta-lactam calls land exactly one
        # gene-present/susceptible discordance and one
        # concordant-susceptible pair.
        assert stats.n_pairs == 2
        assert stats.n_concordant == 1
        assert stats.concordance_percent == 50.0
        row = stats.rows[0]
        assert (
            row.n_concordant_resistant,
            row.n_phenotype_r_no_gene,
            row.n_gene_present_susceptible,
            row.n_concordant_susceptible,
        ) == (0, 0, 1, 1)
        assert stats.ci_low <= 50.0 <= stats.ci_high
        # the other demo isolates carry interpretations but no gene
        # calls — excluded AND stated, never silently dropped
        assert len(stats.phenotype_only_isolates) == 7
        assert stats.genotype_only_isolates == ()
        assert stats.call_sets_without_class == ()

    def test_classless_call_sets_refused(self):
        by_iso = _by_isolate(demo_interpretations())
        with pytest.raises(DataValidationError, match="WITHOUT resistance classes"):
            gene_phenotype_concordance_stats(
                {"ISO-000001": ("blaTEM-1",)},
                {"ISO-000001": (
                    {"gene_symbol": "blaTEM-1", "class_of_resistance": ""},
                )},
                by_iso,
            )

    def test_empty_session_refused(self):
        with pytest.raises(DataValidationError, match="BOTH"):
            gene_phenotype_concordance_stats({}, {}, {})

    def test_all_honest_cells_refused(self):
        # ISO-000005's demo cells are both NO_BREAKPOINT — no pair
        by_iso = _by_isolate(demo_interpretations())
        with pytest.raises(DataValidationError, match="no genotype-phenotype pair"):
            gene_phenotype_concordance_stats(
                {"ISO-000005": ("blaTEM-1",)},
                {"ISO-000005": _BETA_LACTAM_DETAILS},
                {"ISO-000005": by_iso["ISO-000005"]},
            )

    def test_plot_registers_and_closes(self):
        by_iso = _by_isolate(demo_interpretations())
        fig = plot_gene_phenotype_concordance(
            {"ISO-000001": ("blaTEM-1",)},
            {"ISO-000001": _BETA_LACTAM_DETAILS},
            {
                "ISO-000001": by_iso["ISO-000001"],
                "ISO-000005": by_iso["ISO-000005"],
            },
        )
        close_figure(fig)
