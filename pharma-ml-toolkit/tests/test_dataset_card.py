"""Tests for :mod:`pharmaml.ml.dataset_card`.

The card is generated from a real frame (or file), so these tests build
one with :func:`pandas.DataFrame` and assert that every recorded fact
(shape, columns, missingness, target balance, feature ranges, provenance)
reaches the rendered Markdown and HTML.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.dataset_card import (
    build_dataset_card,
    dataset_card_html,
    dataset_card_markdown,
    write_dataset_card,
)


@pytest.fixture()
def frame():
    rng = np.random.default_rng(1)
    df = pd.DataFrame(
        {
            "a": rng.normal(size=60),
            "b": rng.integers(0, 5, size=60),
            "c": ["x" if i % 2 == 0 else "y" for i in range(60)],
            "y": [i % 3 for i in range(60)],
        }
    )
    df.loc[0, "a"] = None
    return df


class TestBuildDatasetCard:
    def test_identity_and_shape(self, frame):
        card = build_dataset_card(frame, name="demo", target="y", task="classification")
        assert card["name"] == "demo"
        assert card["n_rows"] == 60
        assert card["n_columns"] == 4
        assert card["target"] == "y"
        assert card["task"] == "classification"
        assert card["generated_at"]

    def test_columns_record_missing_and_unique(self, frame):
        card = build_dataset_card(frame)
        cols = {c["name"]: c for c in card["columns"]}
        assert cols["a"]["missing"] == 1
        assert cols["a"]["n_unique"] <= 60
        assert "min" in cols["a"] and "max" in cols["a"]
        assert "min" not in cols["c"]

    def test_target_balance_recorded(self, frame):
        card = build_dataset_card(frame, target="y")
        balance = card["target_balance"]
        assert balance is not None
        assert sum(balance.values()) == 60

    def test_feature_ranges_exclude_target(self, frame):
        card = build_dataset_card(frame, target="y")
        fr = card["feature_ranges"]
        assert fr is not None
        assert "y" not in fr
        assert "a" in fr

    def test_unknown_target_raises(self, frame):
        with pytest.raises(DataValidationError, match="target column"):
            build_dataset_card(frame, target="nope")

    def test_from_path(self, tmp_path, frame):
        path = tmp_path / "data.csv"
        frame.to_csv(path, index=False)
        card = build_dataset_card(path, target="y")
        assert card["n_rows"] == 60
        assert card["name"] == "data"

    def test_duck_typed_dataset(self, frame):
        class DS:
            def __init__(self, f, p):
                self.frame = f
                self.path = p

        ds = DS(frame, "/tmp/x.csv")
        card = build_dataset_card(ds)
        assert card["name"] == "x"
        assert card["n_rows"] == 60

    def test_json_safe(self, frame):
        card = build_dataset_card(frame, target="y")
        json.dumps(card)


class TestRender:
    def test_markdown_has_required_sections(self, frame):
        md = dataset_card_markdown(build_dataset_card(frame, target="y"))
        assert "# Dataset card: dataset" in md
        assert "## Columns" in md
        assert "## Target balance" in md
        assert "## Feature ranges" in md
        assert "## Intended use and limitations" in md
        assert "## FAIR metadata" in md

    def test_markdown_missing_target_balance(self, frame):
        md = dataset_card_markdown(build_dataset_card(frame))
        assert "Target balance" not in md or "## Target balance" not in md

    def test_html_is_real_document(self, frame):
        html = dataset_card_html(build_dataset_card(frame, target="y"))
        assert html.startswith("<!DOCTYPE html>")
        assert "<h1>Dataset card:" in html
        assert "<table>" in html

    def test_html_escapes_injection(self):
        bad = pd.DataFrame({"name": ["<script>alert(1)</script>"], "y": [0]})
        # name is a column value, not the card name; card name injection via name param
        html = dataset_card_html(build_dataset_card(bad, name="<script>"))
        assert "<script>" not in html
        assert "&lt;script&gt;" in html


class TestWriteDatasetCard:
    def test_default_markdown_path(self, frame, tmp_path):
        out = tmp_path / "card.md"
        written = write_dataset_card(frame, out, target="y")
        assert written == out and out.is_file()
        assert out.read_text(encoding="utf-8").startswith("# Dataset card")

    def test_html_suffix_selects_html(self, frame, tmp_path):
        out = tmp_path / "card.html"
        write_dataset_card(frame, out, target="y")
        assert out.read_text(encoding="utf-8").startswith("<!DOCTYPE html>")

    def test_json_suffix_round_trips(self, frame, tmp_path):
        out = tmp_path / "card.json"
        write_dataset_card(frame, out, target="y")
        payload = json.loads(out.read_text(encoding="utf-8"))
        assert payload["n_rows"] == 60

    def test_parent_directory_created(self, frame, tmp_path):
        out = tmp_path / "nested" / "deep" / "card.md"
        write_dataset_card(frame, out, target="y")
        assert out.is_file()

    def test_fmt_override(self, frame, tmp_path):
        out = tmp_path / "card.txt"
        write_dataset_card(frame, out, target="y", fmt="html")
        assert out.read_text(encoding="utf-8").startswith("<!DOCTYPE html>")
