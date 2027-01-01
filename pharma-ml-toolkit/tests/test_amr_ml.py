"""The AMR ML lane tests — part24 Batch 5 (the leakage-controlled
genotype→phenotype training lane).

Known-answer + property pins:

* cohort determinism — the same (task, n_subjects, seed) regenerates
  the identical cohort, every row loudly SYNTHETIC;
* the task gate — unsupported organism × antimicrobial pairs and
  out-of-bounds cohort sizes refuse with honest reasons;
* the organism gate — mixed-organism cohorts, a spec/cohort organism
  mismatch and an antimicrobial mismatch all refuse (never a universal
  mixed-organism classifier);
* the leakage controls, CHECKED not assumed — no subject spans
  train/holdout, the external site-B never enters training, repeat
  isolates of one subject all land on one side, and the leakage
  report says each of these in plain words;
* the known-answer recovery floor — the deterministic label rule is
  learnable on every supported task: non-train balanced accuracy
  ≥ 0.70 and holdout accuracy ≥ 0.75 over the default seeded cohort
  (the numbers are deterministic, so the floor is a fixed pin);
* the honest-vocabulary surfaces — the caveat, the calibrated
  decision threshold and the spec round-trip ride every result.
"""

from __future__ import annotations

import pytest

from pharmaml.amr.ml import (
    AMRMLError,
    generate_ml_cohort,
    supported_tasks,
    train_resistance_model,
)
from pharmaml.amr.models import AMRModelRunSpec

TASKS = [
    (1280, "Staphylococcus aureus", "oxacillin"),
    (562, "Escherichia coli", "ceftriaxone"),
    (573, "Klebsiella pneumoniae", "meropenem"),
    (470, "Acinetobacter baumannii", "meropenem"),
    (287, "Pseudomonas aeruginosa", "meropenem"),
    (1372, "Enterococcus faecium", "vancomycin"),
]


def _spec(organism: str, antimicrobial: str) -> AMRModelRunSpec:
    return AMRModelRunSpec(
        organism=organism,
        antimicrobial=antimicrobial,
        feature_set="resistance gene presence",
        split_policy="subject-grouped; site-B external, never trained",
        label_source="deterministic synthetic rule (demo)",
    )


def _default_cohort(tax_id: int, antimicrobial: str):
    return generate_ml_cohort(tax_id, antimicrobial, n_subjects=40, seed=20261202)


# ---------------------------------------------------------------------------
# The cohort generator
# ---------------------------------------------------------------------------


def test_cohort_is_deterministic_and_loudly_synthetic():
    c1, s1 = _default_cohort(1280, "oxacillin")
    c2, s2 = _default_cohort(1280, "oxacillin")
    assert [r.as_dict() for r in c1] == [r.as_dict() for r in c2]
    assert s1 == s2
    assert s1["synthetic"] is True
    assert "SYNTHETIC" in s1["note"]
    assert all(r.synthetic for r in c1)
    assert all(r.as_dict()["label_text"] in ("susceptible", "non-susceptible")
               for r in c1)
    # a different seed changes the cohort (the seed is real, not decorative)
    c3, _ = generate_ml_cohort(1280, "oxacillin", n_subjects=40, seed=777)
    assert [r.as_dict() for r in c1] != [r.as_dict() for r in c3]


def test_cohort_carries_the_leakage_realistic_structure():
    cohort, summary = _default_cohort(1280, "oxacillin")
    sites = {r.site for r in cohort}
    assert sites == {"site-A", "site-B"}
    assert summary["n_internal_subjects"] > 0
    assert summary["n_external_subjects"] > 0
    # repeat isolates exist (a subject with 2+ isolates) — the structure
    # a naive row-level random split would leak across sides
    per_subject: dict[str, int] = {}
    for r in cohort:
        per_subject[r.subject_label] = per_subject.get(r.subject_label, 0) + 1
    assert any(n > 1 for n in per_subject.values())
    # the documented discordance rows exist and are flagged
    assert summary["n_discordant"] > 0
    assert sum(1 for r in cohort if not r.rule_concordant) == summary["n_discordant"]


def test_unsupported_task_and_size_gates_refuse_honestly():
    with pytest.raises(AMRMLError, match="no supported ML task"):
        generate_ml_cohort(562, "oxacillin")
    with pytest.raises(AMRMLError, match="n_subjects must be within"):
        generate_ml_cohort(1280, "oxacillin", n_subjects=4)
    with pytest.raises(AMRMLError, match="n_subjects must be within"):
        generate_ml_cohort(1280, "oxacillin", n_subjects=4000)


def test_supported_tasks_list_the_gene_vocabulary():
    tasks = supported_tasks()
    assert len(tasks) == len(TASKS)
    by_pair = {(t["tax_id"], t["antimicrobial"]): t for t in tasks}
    genes = by_pair[(1280, "oxacillin")]["feature_genes"]
    assert set(genes) == {"mecA", "mecC"}  # the resistance engine's vocabulary
    for t in tasks:
        assert t["organism"] and t["label_rule"]


# ---------------------------------------------------------------------------
# The gates
# ---------------------------------------------------------------------------


def test_organism_and_antimicrobial_gates():
    cohort, _ = _default_cohort(1280, "oxacillin")
    with pytest.raises(AMRMLError, match="does not match the cohort's organism"):
        train_resistance_model(_spec("Escherichia coli", "oxacillin"), cohort)
    with pytest.raises(AMRMLError, match="does not match the cohort's"):
        train_resistance_model(_spec("Staphylococcus aureus", "vancomycin"), cohort)
    with pytest.raises(AMRMLError, match="the ML cohort is empty"):
        train_resistance_model(_spec("Staphylococcus aureus", "oxacillin"), ())
    with pytest.raises(AMRMLError, match="holdout_fraction must be within"):
        train_resistance_model(
            _spec("Staphylococcus aureus", "oxacillin"), cohort,
            holdout_fraction=0.9,
        )


def test_mixed_organism_cohort_is_refused():
    c_aureus, _ = _default_cohort(1280, "oxacillin")
    c_faecium, _ = _default_cohort(1372, "vancomycin")
    mixed = tuple(c_aureus) + tuple(c_faecium)
    with pytest.raises(AMRMLError, match="mixed-organism cohorts are refused"):
        train_resistance_model(_spec("Staphylococcus aureus", "oxacillin"), mixed)


# ---------------------------------------------------------------------------
# The leakage controls (checked, not assumed)
# ---------------------------------------------------------------------------


def test_leakage_controls_hold_on_every_task():
    for tax_id, organism, antimicrobial in TASKS:
        cohort, _ = generate_ml_cohort(tax_id, antimicrobial, 40, 20261202)
        result = train_resistance_model(_spec(organism, antimicrobial), cohort)
        report = result.leakage.as_dict()
        assert report["subject_overlap_empty"] is True
        assert report["external_in_train"] is False
        assert report["repeat_isolates_grouped"] is True
        assert report["n_train_subjects"] > 0
        assert report["n_holdout_subjects"] > 0
        assert report["n_external_subjects"] > 0
        # the sets really are disjoint — the report's words are checked
        train = set(result.leakage.train_subjects)
        holdout = set(result.leakage.holdout_subjects)
        external = set(result.leakage.external_subjects)
        assert not (train & holdout)
        assert not (external & (train | holdout))


def test_repeat_isolates_never_span_sides():
    cohort, _ = _default_cohort(573, "meropenem")
    result = train_resistance_model(_spec("Klebsiella pneumoniae", "meropenem"), cohort)
    train = set(result.leakage.train_subjects)
    holdout = set(result.leakage.holdout_subjects)
    internal = [r for r in cohort if r.site == "site-A"]
    for row in internal:
        side = "train" if row.subject_label in train else "holdout"
        assert (row.subject_label in train) == (side == "train")
        assert (row.subject_label in holdout) == (side == "holdout")
    # every subject's isolates land on exactly one side
    per_subject_side: dict[str, set[str]] = {}
    for row in internal:
        per_subject_side.setdefault(
            row.subject_label, set()
        ).add("train" if row.subject_label in train else "holdout")
    assert all(len(sides) == 1 for sides in per_subject_side.values())


# ---------------------------------------------------------------------------
# The known-answer recovery floor
# ---------------------------------------------------------------------------


def test_known_answer_recovery_on_every_task():
    """The deterministic rule is learnable through the leakage controls."""
    for tax_id, organism, antimicrobial in TASKS:
        cohort, _ = generate_ml_cohort(tax_id, antimicrobial, 40, 20261202)
        result = train_resistance_model(_spec(organism, antimicrobial), cohort)
        by_split = {m.split: m for m in result.metrics}
        assert by_split["train"].n_isolates > by_split["holdout"].n_isolates
        # the fixed floor (deterministic cohort -> deterministic metrics)
        assert by_split["holdout"].accuracy >= 0.75, (
            f"{organism}: holdout accuracy {by_split['holdout'].accuracy}"
        )
        for split in ("holdout", "external-site-B"):
            assert by_split[split].balanced_accuracy >= 0.70, (
                f"{organism}/{split}: balanced accuracy "
                f"{by_split[split].balanced_accuracy}"
            )
            assert by_split[split].auroc is not None
            assert by_split[split].auroc >= 0.7


def test_result_carries_the_honest_vocabulary():
    cohort, _ = _default_cohort(1280, "oxacillin")
    result = train_resistance_model(_spec("Staphylococcus aureus", "oxacillin"), cohort)
    payload = result.as_dict()
    assert payload["spec"] == _spec("Staphylococcus aureus", "oxacillin").as_dict()
    assert 0.0 < payload["decision_threshold"] < 1.0
    assert payload["hyperparameters"]["iterations"] == 3000
    assert "SYNTHETIC" in payload["caveat"]
    assert "no clinical claim" in payload["caveat"]
    assert len(payload["metrics"]) == 3
