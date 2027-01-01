"""The AMR ML lane — part24 module 9, Batch 5 (the training lane).

The leakage-controlled genotype→phenotype prediction task over
clearly-labelled SYNTHETIC cohorts. The lane honors every rule the
``AMRModelRunSpec`` declaration fixed (part24 Stage 15, Batch 5):

* **organism-specific** — the cohort gate refuses mixed-organism
  cohorts and a spec whose organism does not match the cohort (a
  universal mixed-organism classifier is never trained);
* **isolate/patient-aware splits** — the split is GROUPED BY SUBJECT:
  every subject's isolates (repeat isolates included) land in exactly
  one side, so no patient leaks across the train/holdout boundary;
* **site-aware** — the cohort carries two synthetic sites; site-B is
  the EXTERNAL validation site and is never in training or the random
  holdout (external validation stays separate, exactly as declared);
* **time-aware by construction** — every row carries its collection
  date and the leakage report states the split policy verbatim.

The model is a deterministic, hyperparameter-documented L2-regularized
logistic regression over binary resistance-gene presence features
(pure stdlib — the same no-heavy-deps rule the rest of the
``pharmaml.amr`` engine follows). The metrics carry the honest
synthetic-cohort caveat on every surface: **demo mode only, never a
clinical claim** — the licensed-table known-answer suite remains the
standing clinical-validation gate (part24 Batch 3's limitation).
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from datetime import date, timedelta

from .models import AMRModelRunSpec
from .taxonomy import get_organism

#: The six supported organism × antimicrobial training tasks, with the
#: feature gene set taken verbatim from the resistance engine's genotype
#: marker vocabulary (``resistance._GENOTYPE_MARKERS``) so the ML lane
#: and the rules engine speak the same gene language.
ML_TASKS: dict[tuple[int, str], tuple[str, ...]] = {
    (562, "ceftriaxone"): ("blaCTX-M", "blaSHV", "blaTEM"),
    (573, "meropenem"): ("blaKPC", "blaNDM", "blaOXA-48", "blaVIM", "blaIMP"),
    (470, "meropenem"): ("blaOXA-23", "blaOXA-24", "blaOXA-58", "blaNDM"),
    (287, "meropenem"): ("blaVIM", "blaIMP", "blaNDM"),
    (1280, "oxacillin"): ("mecA", "mecC"),
    (1372, "vancomycin"): ("vanA", "vanB"),
}

#: The deterministic label rule every task follows: any task gene
#: present → non-susceptible (label 1). Every 13th isolate (by
#: generation order) carries a documented phenotype-genotype
#: discordance flip — synthetic biology noise that keeps the known
#: answer learnable but never perfect, exactly like real cohorts.
_DISCORDANCE_EVERY = 13

#: The fixed, documented trainer hyperparameters (no tuning on the
#: evaluation data — the leakage rule extends to model selection).
_HYPERPARAMS: dict[str, int | float] = {
    "learning_rate": 0.5, "iterations": 3000, "l2": 0.5,
}


class AMRMLError(ValueError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


# ---------------------------------------------------------------------------
# The synthetic cohort
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AMRCohortRow:
    """One isolate of the clearly-labelled SYNTHETIC ML cohort."""

    isolate_id: str
    subject_label: str
    site: str              # "site-A" (internal) | "site-B" (external)
    tax_id: int
    organism: str
    antimicrobial: str
    genes_present: tuple[str, ...]
    label: int             # 0 = susceptible, 1 = non-susceptible
    rule_concordant: bool  # False on the documented discordance rows
    collected_at: date
    synthetic: bool = True

    def as_dict(self) -> dict:
        return {
            "isolate_id": self.isolate_id,
            "subject_label": self.subject_label,
            "site": self.site,
            "tax_id": self.tax_id,
            "organism": self.organism,
            "antimicrobial": self.antimicrobial,
            "genes_present": list(self.genes_present),
            "label": self.label,
            "label_text": "non-susceptible" if self.label else "susceptible",
            "rule_concordant": self.rule_concordant,
            "collected_at": self.collected_at.isoformat(),
            "synthetic": self.synthetic,
        }


def supported_tasks() -> list[dict]:
    """The supported training tasks (organism × antimicrobial × genes)."""
    out = []
    for (tax_id, antimicrobial), genes in sorted(ML_TASKS.items()):
        org = get_organism(tax_id)
        out.append({
            "tax_id": tax_id,
            "organism": org.scientific_name if org else f"taxid:{tax_id}",
            "antimicrobial": antimicrobial,
            "feature_genes": list(genes),
            "label_rule": (
                "any feature gene present -> non-susceptible "
                f"(deterministic; every {_DISCORDANCE_EVERY}th isolate "
                "carries a documented discordance flip)"
            ),
        })
    return out


def generate_ml_cohort(
    tax_id: int,
    antimicrobial: str,
    n_subjects: int = 40,
    seed: int = 20261202,
) -> tuple[tuple[AMRCohortRow, ...], dict]:
    """Generate the deterministic SYNTHETIC ML cohort for one task.

    Structure (the leakage-realistic shape the spec demands):

    * ``n_subjects`` subjects; every 4th subject belongs to ``site-B``
      (the EXTERNAL validation site — never trained on);
    * each subject carries 1-3 isolates (repeat isolates) sharing the
      subject's base genotype, with occasional within-subject gene
      gain — the clone/patient structure a naive random split leaks;
    * the label follows the deterministic rule with the documented
      every-13th-isolate discordance flip.
    """
    if (tax_id, antimicrobial) not in ML_TASKS:
        names = []
        for t, a in sorted(ML_TASKS):
            org = get_organism(t)
            names.append(f"{org.scientific_name if org else t} + {a}")
        supported = "; ".join(names)
        raise AMRMLError(
            f"no supported ML task for tax_id {tax_id} + "
            f"{antimicrobial!r} — supported tasks: {supported}"
        )
    if not 8 <= n_subjects <= 400:
        raise AMRMLError(
            f"n_subjects must be within [8, 400] (got {n_subjects}) — "
            "smaller cohorts cannot carry both classes per split"
        )
    organism = get_organism(tax_id)
    if organism is None:
        raise AMRMLError(f"tax_id {tax_id} is not in the taxonomy catalog")
    genes = ML_TASKS[(tax_id, antimicrobial)]
    # gene-count-aware prevalence: the per-gene presence probability is
    # chosen so the susceptible (no-gene) fraction stays ~40% for every
    # task — a 5-gene task at a flat 0.35 would leave only ~12% 
    # susceptible rows and starve the minority class in every split
    p_gene = 1.0 - (0.4 ** (1.0 / len(genes)))
    rng = random.Random(seed)
    rows: list[AMRCohortRow] = []
    seq = 0
    for s in range(1, n_subjects + 1):
        subject = f"MLSUBJ-{s:04d}"
        site = "site-B" if s % 4 == 0 else "site-A"
        # subject-level base genotype: each gene present with p_gene
        base = tuple(g for g in genes if rng.random() < p_gene)
        n_isolates = rng.choice((1, 1, 2, 3))
        day = date(2026, 3, 1) + timedelta(days=rng.randrange(120))
        for _ in range(n_isolates):
            seq += 1
            # within-subject gene gain (a later isolate may gain a gene)
            gained = tuple(
                g for g in genes
                if g not in base and rng.random() < 0.12
            )
            present = base + gained
            rule_label = 1 if present else 0
            discordant = seq % _DISCORDANCE_EVERY == 0
            label = 1 - rule_label if discordant else rule_label
            rows.append(AMRCohortRow(
                isolate_id=f"ML-ISO-{seq:06d}",
                subject_label=subject,
                site=site,
                tax_id=tax_id,
                organism=organism.scientific_name,
                antimicrobial=antimicrobial,
                genes_present=present,
                label=label,
                rule_concordant=not discordant,
                collected_at=day,
            ))
    summary = {
        "task": f"{organism.scientific_name} + {antimicrobial}",
        "tax_id": tax_id,
        "antimicrobial": antimicrobial,
        "feature_genes": list(genes),
        "n_rows": len(rows),
        "n_subjects": n_subjects,
        "n_internal_subjects": sum(
            1 for s in range(1, n_subjects + 1) if s % 4 != 0
        ),
        "n_external_subjects": sum(
            1 for s in range(1, n_subjects + 1) if s % 4 == 0
        ),
        "n_discordant": sum(1 for r in rows if not r.rule_concordant),
        "seed": seed,
        "synthetic": True,
        "note": (
            "SYNTHETIC ML cohort — deterministic (seeded), clearly "
            "labelled, for tests/demo mode only; no real patient or "
            "laboratory data, and no clinical claim rides any metric."
        ),
    }
    return tuple(rows), summary


# ---------------------------------------------------------------------------
# The leakage-controlled trainer
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SplitMetrics:
    split: str
    n_isolates: int
    n_subjects: int
    n_positive: int
    accuracy: float
    balanced_accuracy: float
    sensitivity: float
    specificity: float
    ppv: float
    npv: float
    auroc: float | None

    def as_dict(self) -> dict:
        return {
            "split": self.split,
            "n_isolates": self.n_isolates,
            "n_subjects": self.n_subjects,
            "n_positive": self.n_positive,
            "accuracy": round(self.accuracy, 4),
            "balanced_accuracy": round(self.balanced_accuracy, 4),
            "sensitivity": round(self.sensitivity, 4),
            "specificity": round(self.specificity, 4),
            "ppv": round(self.ppv, 4),
            "npv": round(self.npv, 4),
            "auroc": round(self.auroc, 4) if self.auroc is not None else None,
        }


@dataclass(frozen=True)
class LeakageReport:
    split_policy: str
    label_source: str
    feature_set: str
    train_subjects: tuple[str, ...]
    holdout_subjects: tuple[str, ...]
    external_subjects: tuple[str, ...]
    subject_overlap: tuple[str, ...]
    external_in_train: bool
    repeat_isolates_grouped: bool
    n_discordant_rows: int

    def as_dict(self) -> dict:
        return {
            "split_policy": self.split_policy,
            "label_source": self.label_source,
            "feature_set": self.feature_set,
            "n_train_subjects": len(self.train_subjects),
            "n_holdout_subjects": len(self.holdout_subjects),
            "n_external_subjects": len(self.external_subjects),
            "subject_overlap": list(self.subject_overlap),
            "subject_overlap_empty": not self.subject_overlap,
            "external_in_train": self.external_in_train,
            "repeat_isolates_grouped": self.repeat_isolates_grouped,
            "n_discordant_rows": self.n_discordant_rows,
        }


@dataclass(frozen=True)
class ScoreRow:
    """One evaluation-split row with the model's raw score (part26
    R20 — the AMR ML ROC/PR/calibration figure input).

    Exposed PER SPLIT so the figure lane can draw real curves from
    real per-row scores — never a fabricated curve from the aggregate
    AUROC float.  ``split`` is ``"holdout"`` or ``"external-site-B"``
    (the two evaluation splits; train rows are deliberately NOT
    exposed — a train ROC is not an evaluation surface).
    """

    isolate_id: str
    subject_label: str
    split: str
    label: int               # 0 = susceptible, 1 = non-susceptible
    score: float             # the model's predicted probability

    def as_dict(self) -> dict:
        return {
            "isolate_id": self.isolate_id,
            "subject_label": self.subject_label,
            "split": self.split,
            "label": self.label,
            "score": self.score,
        }


@dataclass(frozen=True)
class AMRTrainingResult:
    spec: AMRModelRunSpec
    metrics: tuple[SplitMetrics, ...]
    leakage: LeakageReport
    decision_threshold: float = 0.5
    hyperparameters: dict = field(default_factory=lambda: dict(_HYPERPARAMS))
    #: per-row evaluation scores (part26 R20): every holdout +
    #: external-site-B isolate with its true label and the model's raw
    #: score.  The consistency guarantee the tests pin: the AUROC
    #: recomputed from these rows equals ``metrics``' reported AUROC
    #: for the same split (they are the same numbers).
    score_rows: tuple[ScoreRow, ...] = ()

    def as_dict(self) -> dict:
        return {
            "spec": self.spec.as_dict(),
            "metrics": [m.as_dict() for m in self.metrics],
            "leakage_report": self.leakage.as_dict(),
            "decision_threshold": self.decision_threshold,
            "hyperparameters": self.hyperparameters,
            "score_rows": [r.as_dict() for r in self.score_rows],
            "caveat": (
                "SYNTHETIC cohort metrics — demo mode only; no clinical "
                "claim. The licensed-table known-answer suite remains the "
                "standing clinical-validation gate."
            ),
        }


def _features(row: AMRCohortRow, genes: tuple[str, ...]) -> list[float]:
    return [1.0 if g in row.genes_present else 0.0 for g in genes] + [1.0]


def _sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z)) if z < 500 else 1.0
    ez = math.exp(z) if z > -500 else 0.0
    return ez / (1.0 + ez)


def _fit_logistic(
    rows: list[AMRCohortRow], genes: tuple[str, ...],
) -> list[float]:
    """L2-regularized logistic regression, plain gradient descent.

    The OR-rule decision boundary needs weights near the log-odds
    shifts (|w| ~ 2-5), so the descent runs 3000 fixed iterations at
    lr 0.5 — deterministic, no early stopping on evaluation data.
    """
    w = [0.0] * (len(genes) + 1)
    lr = _HYPERPARAMS["learning_rate"]
    l2 = _HYPERPARAMS["l2"]
    xs = [_features(r, genes) for r in rows]
    ys = [float(r.label) for r in rows]
    n = len(rows)
    for _ in range(int(_HYPERPARAMS["iterations"])):
        grad = [0.0] * len(w)
        for x, y in zip(xs, ys):
            p = _sigmoid(sum(wi * xi for wi, xi in zip(w, x)))
            err = p - y
            for j in range(len(w)):
                grad[j] += err * x[j]
        for j in range(len(w)):
            reg = l2 * w[j] if j < len(w) - 1 else 0.0  # no penalty on bias
            w[j] -= lr * (grad[j] / n + reg / n)
    return w


def _predict(w: list[float], row: AMRCohortRow, genes: tuple[str, ...]) -> float:
    return _sigmoid(
        sum(wi * xi for wi, xi in zip(w, _features(row, genes)))
    )


def _auroc(rows: list[AMRCohortRow], scores: list[float]) -> float | None:
    pos = [s for s, r in zip(scores, rows) if r.label == 1]
    neg = [s for s, r in zip(scores, rows) if r.label == 0]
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


def _calibrate_threshold(rows: list[AMRCohortRow], scores: list[float]) -> float:
    """Pick the balanced-accuracy-optimal threshold ON THE TRAIN SPLIT
    ONLY (leakage-free calibration — the holdout/external sides never
    touch it). Deterministic: candidates are the sorted train-score
    midpoints plus 0.5; ties break toward the candidate nearest 0.5.
    """
    candidates = sorted({0.5} | {
        (a + b) / 2 for a, b in zip(sorted(scores), sorted(scores)[1:])
    })
    best_t, best_ba = 0.5, -1.0
    for t in candidates:
        tp = sum(1 for s, r in zip(scores, rows) if s >= t and r.label == 1)
        tn = sum(1 for s, r in zip(scores, rows) if s < t and r.label == 0)
        fn = sum(1 for s, r in zip(scores, rows) if s < t and r.label == 1)
        fp = sum(1 for s, r in zip(scores, rows) if s >= t and r.label == 0)
        sens = tp / (tp + fn) if tp + fn else 0.0
        spec = tn / (tn + fp) if tn + fp else 0.0
        ba = (sens + spec) / 2
        if ba > best_ba or (ba == best_ba and abs(t - 0.5) < abs(best_t - 0.5)):
            best_t, best_ba = t, ba
    return best_t


def _metrics(
    split: str, rows: list[AMRCohortRow], w: list[float],
    genes: tuple[str, ...], threshold: float = 0.5,
) -> SplitMetrics:
    scores = [_predict(w, r, genes) for r in rows]
    preds = [1 if s >= threshold else 0 for s in scores]
    tp = sum(1 for p, r in zip(preds, rows) if p == 1 and r.label == 1)
    tn = sum(1 for p, r in zip(preds, rows) if p == 0 and r.label == 0)
    fp = sum(1 for p, r in zip(preds, rows) if p == 1 and r.label == 0)
    fn = sum(1 for p, r in zip(preds, rows) if p == 0 and r.label == 1)
    sens = tp / (tp + fn) if tp + fn else 0.0
    spec = tn / (tn + fp) if tn + fp else 0.0
    return SplitMetrics(
        split=split,
        n_isolates=len(rows),
        n_subjects=len({r.subject_label for r in rows}),
        n_positive=tp + fn,
        accuracy=(tp + tn) / len(rows) if rows else 0.0,
        balanced_accuracy=(sens + spec) / 2,
        sensitivity=sens,
        specificity=spec,
        ppv=tp / (tp + fp) if tp + fp else 0.0,
        npv=tn / (tn + fn) if tn + fn else 0.0,
        auroc=_auroc(rows, scores),
    )


def train_resistance_model(
    spec: AMRModelRunSpec,
    cohort: tuple[AMRCohortRow, ...],
    holdout_fraction: float = 0.25,
) -> AMRTrainingResult:
    """Train the organism-gated, leakage-controlled resistance model.

    Gates (each refuses with an honest reason — never a silent
    partial run): non-empty cohort, single organism, spec/cohort
    organism agreement, both classes in the internal site, and a
    usable train/holdout subject split.
    """
    if not cohort:
        raise AMRMLError("the ML cohort is empty — generate one first")
    organisms = {r.organism for r in cohort}
    if len(organisms) != 1:
        raise AMRMLError(
            "mixed-organism cohorts are refused — the task is "
            f"organism-specific (found: {sorted(organisms)})"
        )
    organism = next(iter(organisms))
    if spec.organism != organism:
        raise AMRMLError(
            f"the spec's organism {spec.organism!r} does not match the "
            f"cohort's organism {organism!r} — regenerate the cohort "
            "for the declared task"
        )
    antimicrobial = cohort[0].antimicrobial
    if spec.antimicrobial != antimicrobial:
        raise AMRMLError(
            f"the spec's antimicrobial {spec.antimicrobial!r} does not "
            f"match the cohort's {antimicrobial!r}"
        )
    genes = ML_TASKS.get((cohort[0].tax_id, antimicrobial))
    if genes is None:
        raise AMRMLError(
            "the cohort's task left the supported set — regenerate it"
        )
    if not 0.1 <= holdout_fraction <= 0.5:
        raise AMRMLError(
            f"holdout_fraction must be within [0.1, 0.5] "
            f"(got {holdout_fraction})"
        )

    internal = [r for r in cohort if r.site == "site-A"]
    external = [r for r in cohort if r.site == "site-B"]
    if not internal or not external:
        raise AMRMLError(
            "the cohort must carry both sites — site-A (internal) and "
            "site-B (external validation)"
        )
    labels = {r.label for r in internal}
    if labels != {0, 1}:
        raise AMRMLError(
            "the internal site must carry BOTH classes (susceptible and "
            "non-susceptible) — regenerate a larger cohort"
        )

    # -- the subject-grouped, label-stratified deterministic split -----
    subjects = sorted({r.subject_label for r in internal})
    rows_of = {
        s: [r for r in internal if r.subject_label == s] for s in subjects
    }
    # a subject is pure-positive / pure-negative when ALL its rows share
    # one label (mixed subjects — the discordance carriers — fill last)
    pure_pos = [s for s in subjects if all(r.label == 1 for r in rows_of[s])]
    pure_neg = [s for s in subjects if all(r.label == 0 for r in rows_of[s])]
    mixed = [s for s in subjects if s not in pure_pos and s not in pure_neg]
    n_holdout = max(1, round(len(subjects) * holdout_fraction))
    # alternate pure-positive / pure-negative subjects (deterministic —
    # no RNG) so BOTH sides carry both row-level classes, then fill
    holdout_set: set[str] = set()
    take: list[str] = []
    for p, n in zip(pure_pos, pure_neg):
        take.extend((p, n))
    take.extend(pure_pos[len(pure_neg):])
    take.extend(pure_neg[len(pure_pos):])
    take.extend(mixed)
    for s in take:
        if len(holdout_set) >= n_holdout:
            break
        holdout_set.add(s)
    i = 0
    while len(holdout_set) < n_holdout and i < len(subjects):
        holdout_set.add(subjects[i])
        i += 1
    train_rows = [r for r in internal if r.subject_label not in holdout_set]
    holdout_rows = [r for r in internal if r.subject_label in holdout_set]
    if not train_rows or not holdout_rows:
        raise AMRMLError(
            "the subject-grouped split produced an empty side — "
            "regenerate a larger cohort"
        )
    for side in (train_rows, holdout_rows):
        if {r.label for r in side} != {0, 1}:
            raise AMRMLError(
                "both split sides must carry both classes after the "
                "subject-grouped carve — regenerate a larger cohort"
            )

    # -- the leakage assertions (checked, not assumed) ------------------
    train_subjects = {r.subject_label for r in train_rows}
    holdout_subjects = {r.subject_label for r in holdout_rows}
    external_subjects = {r.subject_label for r in external}
    overlap = train_subjects & holdout_subjects
    if overlap:
        raise AMRMLError(  # pragma: no cover — the carve above prevents it
            f"subject leakage detected across train/holdout: {sorted(overlap)}"
        )
    external_in_train = bool(external_subjects & (train_subjects | holdout_subjects))
    if external_in_train:  # pragma: no cover — site gate prevents it
        raise AMRMLError("external-site subjects leaked into the internal split")
    repeat_grouped = all(
        len({("train" if r.subject_label in train_subjects else
              "holdout") for r in internal
             if r.subject_label == s}) == 1
        for s in train_subjects | holdout_subjects
    )

    w = _fit_logistic(train_rows, genes)
    train_scores = [_predict(w, r, genes) for r in train_rows]
    threshold = _calibrate_threshold(train_rows, train_scores)
    metrics = (
        _metrics("train", train_rows, w, genes, threshold),
        _metrics("holdout", holdout_rows, w, genes, threshold),
        _metrics("external-site-B", external, w, genes, threshold),
    )
    score_rows = tuple(
        ScoreRow(
            isolate_id=r.isolate_id,
            subject_label=r.subject_label,
            split=split,
            label=r.label,
            score=_predict(w, r, genes),
        )
        for split, rows in (
            ("holdout", holdout_rows),
            ("external-site-B", external),
        )
        for r in rows
    )
    leakage = LeakageReport(
        split_policy=spec.split_policy,
        label_source=spec.label_source,
        feature_set=spec.feature_set,
        train_subjects=tuple(sorted(train_subjects)),
        holdout_subjects=tuple(sorted(holdout_subjects)),
        external_subjects=tuple(sorted(external_subjects)),
        subject_overlap=(),
        external_in_train=False,
        repeat_isolates_grouped=repeat_grouped,
        n_discordant_rows=sum(1 for r in cohort if not r.rule_concordant),
    )
    return AMRTrainingResult(
        spec=spec, metrics=metrics, leakage=leakage,
        decision_threshold=round(threshold, 6),
        score_rows=score_rows,
    )


__all__ = [
    "ML_TASKS",
    "AMRCohortRow",
    "AMRMLError",
    "AMRTrainingResult",
    "LeakageReport",
    "ScoreRow",
    "SplitMetrics",
    "generate_ml_cohort",
    "supported_tasks",
    "train_resistance_model",
]
