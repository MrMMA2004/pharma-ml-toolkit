"""part25 Phase-14 — the sampling designs, tested.

The five probability designs (inclusion probabilities exact, weights
exactly 1/pi, seeded reproducible) and the four non-probability
designs (honestly non-representative, no fabricated probabilities) --
plus the separation from model splits, asserted against the live
splits module.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.sampling import (
    NONPROBABILITY_DESIGNS,
    SAMPLING_VS_SPLITS_NOTE,
    draw_sample,
    list_sampling_designs,
)


def _population(n: int = 12, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    return pd.DataFrame({
        "id": [f"P{i:03d}" for i in range(n)],
        "ward": ["A", "A", "A", "A", "B", "B", "B", "B", "C", "C", "C", "C"][:n],
        "value": list(rng.normal(0.0, 1.0, n)),
    })


class TestTheCatalog:
    def test_nine_designs_split_correctly(self):
        catalog = list_sampling_designs()
        assert catalog["probability"] == [
            "simple_random", "systematic", "stratified", "cluster",
            "multistage",
        ]
        assert catalog["non_probability"] == [
            "convenience", "snowball", "quota", "purposive",
        ]
        assert len(catalog["designs"]) == 9

    def test_non_probability_designs_never_representative(self):
        catalog = list_sampling_designs()
        for design in NONPROBABILITY_DESIGNS:
            assert catalog["designs"][design]["representative"] is False
            assert catalog["designs"][design]["probability"] is False

    def test_unknown_design_names_both_lists(self):
        with pytest.raises(DataValidationError, match="probability:"):
            draw_sample(_population(), "grab_bag")

    def test_empty_population_rejected(self):
        with pytest.raises(DataValidationError, match="empty"):
            draw_sample(pd.DataFrame({"x": []}), "simple_random", n=1, seed=0)


class TestSimpleRandom:
    def test_inclusion_probability_is_n_over_n(self):
        pop = _population(10)
        result = draw_sample(pop, "simple_random", n=4, seed=7)
        assert result.probability and result.representative
        assert result.inclusion_prob == [0.4] * 4
        assert result.weight == [2.5] * 4
        assert len(result.sample) == 4

    def test_seeded_reproducibility(self):
        pop = _population(10)
        a = draw_sample(pop, "simple_random", n=4, seed=7)
        b = draw_sample(pop, "simple_random", n=4, seed=7)
        c = draw_sample(pop, "simple_random", n=4, seed=8)
        assert a.sample["id"].tolist() == b.sample["id"].tolist()
        assert a.sample["id"].tolist() != c.sample["id"].tolist()

    def test_n_over_population_rejected(self):
        with pytest.raises(DataValidationError, match="exceeds"):
            draw_sample(_population(3), "simple_random", n=5, seed=0)

    def test_seed_required_for_probability_designs(self):
        with pytest.raises(DataValidationError, match="seed is required"):
            draw_sample(_population(5), "simple_random", n=2)


class TestSystematic:
    def test_every_kth_from_seeded_start(self):
        pop = _population(12)
        result = draw_sample(pop, "systematic", n=4, seed=3)
        interval = result.report["interval"]
        start = result.report["start"]
        assert interval == 3
        assert result.sample["id"].tolist() == [
            f"P{i:03d}" for i in range(start, 12, interval)
        ]
        assert result.inclusion_prob == [1.0 / 3.0] * len(result.sample)
        assert result.weight == [3.0] * len(result.sample)

    def test_realized_count_reported_honestly(self):
        # N=10, n=4 -> interval 2, start in {0,1}: 5 rows realized
        pop = _population(10)
        result = draw_sample(pop, "systematic", n=4, seed=0)
        assert result.report["realized_n"] == 5
        assert "realized count" in result.report["note"]

    def test_reproducible(self):
        pop = _population(12)
        a = draw_sample(pop, "systematic", n=6, seed=5)
        b = draw_sample(pop, "systematic", n=6, seed=5)
        assert a.sample["id"].tolist() == b.sample["id"].tolist()


class TestStratified:
    def test_allocation_sums_to_n(self):
        pop = _population(12)  # 4 A, 4 B, 4 C
        result = draw_sample(pop, "stratified", stratum="ward", n=6, seed=1)
        assert len(result.sample) == 6
        counts = result.sample["ward"].value_counts().to_dict()
        assert sum(counts.values()) == 6
        assert result.report["allocation"].startswith("proportional")

    def test_inclusion_probabilities_per_stratum(self):
        pop = _population(12)
        result = draw_sample(pop, "stratified", stratum="ward", n=6, seed=1)
        # proportional 6 over 3 equal strata: 2 each -> pi = 2/4 = 0.5
        assert result.inclusion_prob == [0.5] * 6
        assert result.weight == [2.0] * 6

    def test_stratum_column_rides_in_sample(self):
        pop = _population(12)
        result = draw_sample(pop, "stratified", stratum="ward", n=6, seed=1)
        assert "ward" in result.sample.columns

    def test_per_stratum_report(self):
        pop = _population(12)
        result = draw_sample(pop, "stratified", stratum="ward", n=6, seed=1)
        for ward in ("A", "B", "C"):
            entry = result.report["per_stratum"][ward]
            assert entry == {"population": 4, "target": 2, "selected": 2}

    def test_missing_stratum_column_named(self):
        with pytest.raises(DataValidationError, match="not in frame"):
            draw_sample(_population(), "stratified", stratum="ghost", n=3, seed=0)

    def test_unequal_strata_allocation(self):
        pop = pd.DataFrame({
            "ward": ["A"] * 6 + ["B"] * 2,
            "value": range(8),
        })
        result = draw_sample(pop, "stratified", stratum="ward", n=4, seed=0)
        # A: 4*6/8 = 3.0 exact; B: 4*2/8 = 1.0 exact
        assert result.report["per_stratum"]["A"]["selected"] == 3
        assert result.report["per_stratum"]["B"]["selected"] == 1
        pi_by_ward = {
            row.ward: result.inclusion_prob[i]
            for i, row in enumerate(result.sample.itertuples())
        }
        assert pi_by_ward["A"] == pytest.approx(0.5)
        assert pi_by_ward["B"] == pytest.approx(0.5)


class TestCluster:
    def test_whole_clusters_enter(self):
        pop = _population(12)
        result = draw_sample(pop, "cluster", cluster="ward", n_clusters=1, seed=2)
        wards = set(result.sample["ward"])
        assert len(wards) == 1
        assert len(result.sample) == 4  # the whole ward

    def test_inclusion_probability_c_over_c(self):
        pop = _population(12)
        result = draw_sample(pop, "cluster", cluster="ward", n_clusters=2, seed=2)
        assert result.inclusion_prob == [2.0 / 3.0] * len(result.sample)
        assert result.weight == [1.5] * len(result.sample)

    def test_too_many_clusters_rejected(self):
        with pytest.raises(DataValidationError, match="exceeds"):
            draw_sample(
                _population(12), "cluster", cluster="ward", n_clusters=4, seed=0
            )

    def test_per_cluster_report(self):
        pop = _population(12)
        result = draw_sample(pop, "cluster", cluster="ward", n_clusters=2, seed=2)
        assert len(result.report["per_cluster"]) == 2
        for entry in result.report["per_cluster"].values():
            assert entry == {"population": 4, "selected": 4}


class TestMultistage:
    def test_two_stage_product_probability(self):
        pop = _population(12)  # 3 wards x 4 rows
        result = draw_sample(
            pop, "multistage", cluster="ward", n_clusters=1,
            per_cluster=2, seed=4,
        )
        # pi = (1/3) * (2/4) = 1/6 for every selected row
        assert len(result.sample) == 2
        assert result.inclusion_prob == [pytest.approx(1.0 / 6.0)] * 2
        assert result.weight == [pytest.approx(6.0)] * 2

    def test_small_cluster_realized_honestly(self):
        pop = pd.DataFrame({
            "ward": ["A", "A", "B", "B", "B", "B", "C", "C", "C", "C"],
            "v": range(10),
        })
        result = draw_sample(
            pop, "multistage", cluster="ward", n_clusters=3,
            per_cluster=5, seed=0,
        )
        # ward A has only 2 rows: realized 2, target 5 -- reported
        assert result.report["per_cluster_realized"]["A"]["selected"] == 2
        assert result.report["per_cluster_target"] == 5

    def test_bad_per_cluster_rejected(self):
        with pytest.raises(DataValidationError, match="per_cluster"):
            draw_sample(
                _population(), "multistage", cluster="ward",
                n_clusters=1, per_cluster=0, seed=0,
            )


class TestNonProbabilityHonesty:
    def test_convenience_first_n(self):
        pop = _population(10)
        result = draw_sample(pop, "convenience", n=3)
        assert result.sample["id"].tolist() == ["P000", "P001", "P002"]
        assert result.probability is False
        assert result.representative is False
        assert result.inclusion_prob is None
        assert result.weight is None
        assert result.seed is None
        assert "not representative" in result.statement

    def test_convenience_positions(self):
        pop = _population(10)
        result = draw_sample(pop, "convenience", positions=[5, 2])
        assert result.sample["id"].tolist() == ["P005", "P002"]

    def test_snowball_expansion(self):
        pop = _population(8)
        links = {0: [1, 2], 1: [3], 3: [4]}
        result = draw_sample(
            pop, "snowball", seeds=[0], links=links, waves=3
        )
        # wave 1: 0 -> {1,2}; wave 2: {1,2} -> {3}; wave 3: {3} -> {4}
        assert sorted(result.sample.index.tolist()) == [0, 1, 2, 3, 4]
        assert result.report["per_wave"] == [
            {"wave": 1, "added": 2},
            {"wave": 2, "added": 1},
            {"wave": 3, "added": 1},
        ]
        assert result.probability is False

    def test_snowball_bad_link_rejected(self):
        pop = _population(4)
        with pytest.raises(DataValidationError, match="outside the population"):
            draw_sample(
                pop, "snowball", seeds=[0], links={0: [99]}, waves=1
            )

    def test_quota_fills_in_frame_order(self):
        pop = _population(12)
        result = draw_sample(pop, "quota", stratum="ward", quotas={"A": 2, "B": 1})
        assert len(result.sample) == 3
        counts = result.sample["ward"].value_counts().to_dict()
        assert counts == {"A": 2, "B": 1}
        assert result.representative is False

    def test_quota_unfilled_reported(self):
        pop = pd.DataFrame({
            "ward": ["A", "A", "B"], "v": [1.0, 2.0, 3.0],
        })
        result = draw_sample(pop, "quota", stratum="ward", quotas={"A": 2, "B": 5})
        assert result.report["unfilled"] == {"B": 4}
        assert "ran out" in result.report["note"]

    def test_quota_unknown_stratum_rejected(self):
        with pytest.raises(DataValidationError, match="not present"):
            draw_sample(
                _population(), "quota", stratum="ward", quotas={"Z": 1}
            )

    def test_purposive_positions(self):
        pop = _population(6)
        result = draw_sample(pop, "purposive", positions=[0, 5])
        assert result.sample["id"].tolist() == ["P000", "P005"]
        assert "caller-specified criterion" in result.report["note"]

    def test_purposive_duplicate_positions_rejected(self):
        with pytest.raises(DataValidationError, match="duplicate positions"):
            draw_sample(_population(6), "purposive", positions=[1, 1])

    def test_purposive_out_of_range_rejected(self):
        with pytest.raises(DataValidationError, match="outside"):
            draw_sample(_population(6), "purposive", positions=[9])


class TestSamplingIsNotSplitting:
    def test_the_note_points_at_the_splits_module(self):
        assert "pharmaml.ml.splits" in SAMPLING_VS_SPLITS_NOTE
        assert "leakage" in SAMPLING_VS_SPLITS_NOTE

    def test_the_model_splits_live_elsewhere(self):
        # the patient/site/time/clone/scaffold-aware MODEL splits are
        # the splits module's job -- asserted live, not just claimed
        from pharmaml.ml.splits import SPLIT_STRATEGIES

        for strategy in ("random", "stratified", "scaffold", "group",
                         "temporal"):
            assert strategy in SPLIT_STRATEGIES

    def test_every_report_carries_the_splits_note(self):
        result = draw_sample(_population(10), "simple_random", n=2, seed=0)
        assert result.report["splits_note"] == SAMPLING_VS_SPLITS_NOTE


class TestWeightsAndSummaries:
    def test_weights_are_exact_inverses(self):
        pop = _population(10)
        result = draw_sample(pop, "simple_random", n=4, seed=11)
        for pi, w in zip(result.inclusion_prob, result.weight):
            assert w == pytest.approx(1.0 / pi)

    def test_summary_shape(self):
        pop = _population(10)
        result = draw_sample(pop, "simple_random", n=3, seed=0)
        summary = result.summary()
        assert summary["design"] == "simple_random"
        assert summary["n_population"] == 10
        assert summary["n_sample"] == 3
        assert summary["probability"] is True
        assert len(summary["inclusion_prob"]) == 3

    def test_sample_rows_are_population_rows(self):
        pop = _population(12)
        result = draw_sample(pop, "stratified", stratum="ward", n=9, seed=0)
        merged = result.sample.merge(pop, on="id", suffixes=("", "_pop"))
        assert len(merged) == 9
        assert (merged["value"] == merged["value_pop"]).all()
