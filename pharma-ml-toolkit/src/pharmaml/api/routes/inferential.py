"""Inferential group-comparison API over the maintained SciPy-backed engines."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.inferential import games_howell, tukey_hsd, welch_anova

from ..stores import json_safe

router = APIRouter(prefix="/inferential", tags=["inferential"])

MAX_GROUPS = 12
MAX_VALUES_PER_GROUP = 10_000
MAX_TOTAL_VALUES = 100_000


class InferentialGroup(BaseModel):
    """One named independent group."""

    label: str = Field(min_length=1, max_length=128)
    values: list[float] = Field(min_length=2, max_length=MAX_VALUES_PER_GROUP)


class InferentialAnalyzeRequest(BaseModel):
    """Bounded independent-group input for Welch ANOVA and two post-hocs."""

    groups: list[InferentialGroup] = Field(min_length=2, max_length=MAX_GROUPS)


def _records(frame) -> list[dict[str, Any]]:
    return [
        {str(key): json_safe(value) for key, value in row.items()}
        for row in frame.to_dict(orient="records")
    ]


@router.post("/analyze")
def analyze_inferential_groups(req: InferentialAnalyzeRequest) -> dict[str, Any]:
    """Run Welch ANOVA, Tukey HSD and Games-Howell on named groups."""
    labels: list[str] = []
    arrays: list[np.ndarray] = []
    total_values = 0

    try:
        for index, group in enumerate(req.groups):
            label = group.label.strip()
            if not label:
                raise DataValidationError("group labels must not be blank")
            normalized = label.casefold()
            if normalized in {item.casefold() for item in labels}:
                raise DataValidationError(
                    f"group labels must be unique (duplicate: {label!r})"
                )

            values = np.asarray(group.values, dtype=float)
            if values.size < 2:
                raise DataValidationError(
                    f"group {label!r} needs at least two observations"
                )
            if not np.isfinite(values).all():
                raise DataValidationError(
                    f"group {label!r} contains a non-finite observation"
                )
            variance = float(values.var(ddof=1))
            if not math.isfinite(variance) or variance <= 0.0:
                raise DataValidationError(
                    f"group {label!r} must have non-zero within-group variance"
                )

            total_values += int(values.size)
            if total_values > MAX_TOTAL_VALUES:
                raise DataValidationError(
                    f"total observations exceed the {MAX_TOTAL_VALUES:,} value limit"
                )
            labels.append(label)
            arrays.append(values)

        anova = welch_anova(arrays)
        tukey = tukey_hsd(arrays)
        howell = games_howell(arrays)

        label_map = {f"g{index}": label for index, label in enumerate(labels)}

        def labelled_pairwise(frame, method: str) -> list[dict[str, Any]]:
            rows = []
            for raw in frame.to_dict(orient="records"):
                rows.append({
                    "method": method,
                    "group_a": label_map.get(str(raw.get("A")), str(raw.get("A"))),
                    "group_b": label_map.get(str(raw.get("B")), str(raw.get("B"))),
                    "mean_a": json_safe(raw.get("mean(A)")),
                    "mean_b": json_safe(raw.get("mean(B)")),
                    "difference": json_safe(raw.get("diff")),
                    "standard_error": json_safe(raw.get("se")),
                    "statistic": json_safe(raw.get("T")),
                    "p_adjusted": json_safe(raw.get("p-tukey")),
                })
            return rows

        anova_rows = _records(anova)
        if not anova_rows:
            raise DataValidationError("Welch ANOVA returned no result")
        anova_row = anova_rows[0]

        summaries = []
        for label, values in zip(labels, arrays, strict=True):
            summaries.append({
                "label": label,
                "n": int(values.size),
                "mean": float(values.mean()),
                "std": float(values.std(ddof=1)),
            })

        return json_safe({
            "groups": summaries,
            "anova": {\n                "method": "Welch ANOVA",\n                "df1": json_safe(anova_row.get("ddof1")),\n                "df2": json_safe(anova_row.get("ddof2")),\n                "F": json_safe(anova_row.get("F")),\n                "p_value": json_safe(anova_row.get("p-unc")),\n            },
            "summary": {
                "F": anova_row.get("F"),
                "p_value": anova_row.get("p-unc"),
                "df1": anova_row.get("ddof1"),
                "df2": anova_row.get("ddof2"),
            },
            "tukey": labelled_pairwise(tukey, "Tukey HSD"),
            "games_howell": labelled_pairwise(howell, "Games–Howell"),
            "n_groups": len(arrays),
            "n_observations": total_values,
        })
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (ValueError, FloatingPointError, ZeroDivisionError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
