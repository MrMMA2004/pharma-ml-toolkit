"""r541 completion staging (agent D of the six parallel completion
agents, the thirty-rounds firing continuing) — the Split / Leakage
Audit stage lane's three i18n drift guards.

The lane's dictionary branch (``datasetsSplitLeakageAudit``, 24 keys)
and the page ride (the stage region in DatasetsPage.tsx, ~lines
3153-3372) were landed by the concurrent authoring session (flight
63, round r541); this file is the lane's missing verification layer's
Python half. The vitest twin
``DatasetsSplitLeakageAudit.i18n.test.tsx`` is the runtime half.

The three guards below merge verbatim into tests/test_frontend_i18n.py:

* ``test_the_datasets_split_leakage_audit_lane_consumes_the_dictionary``
  — the page's split stage consumes the branch (the binding, the lane
  var, one render-site pin per key, the machine-value pins) and a
  re-frozen English literal in the stage region is a red test;
* ``test_the_datasets_split_leakage_audit_branch_is_bilingual`` — both
  dictionaries carry the branch with the identical key inventory, the
  English values are the pre-flight literals verbatim, and the
  Persian is a real translation with the machine tokens Latin;
* ``test_the_datasets_split_leakage_audit_ride_is_pinned`` — the twin
  exists and pins the lane both ways.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Staged-carrier bootstrap: the three functions below merge verbatim
# into tests/test_frontend_i18n.py, whose module-level constants
# (_read/_ts_branch/SRC/I18N/FRONTEND/DATASETS_PAGE) they reuse —
# never redefine. Until that merge, the import below lets this staged
# file run in place; the main session drops it at merge time.
_REPO_ROOT = Path(__file__).resolve().parents[2] / "pharma-ml-toolkit"
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from tests.test_frontend_i18n import (  # noqa: E402
    DATASETS_PAGE,
    FRONTEND,
    I18N,
    SRC,
    _read,
    _ts_branch,
)


def _split_stage_region(src: str) -> str:
    """The stage-gated region of the split lane: from the
    ``stage === "split-leakage-audit"`` gate to the next stage gate
    (``stage === "visualize"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage
    could legitimately carry stay out of scope)."""
    import re

    start = src.find('stage === "split-leakage-audit"')
    assert start != -1, "the split stage gate left the page"
    end = src.find('stage === "visualize"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_datasets_split_leakage_audit_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Split / Leakage Audit stage — the
    strategy label with the scaffold/group-conditional column labels and
    the auto-detect option, the three SuggestedValueInput labels with
    their schema-anchored explanations, the stratify toggle with its
    legacy-lane suffix, the run pair with its busy label, the
    group-required pointer, the pre-run empty state, the side cards'
    rows/groups templates, the diagnostics title with its balance
    suffix, and the group-census verdict pair — through the
    ``datasetsSplitLeakageAudit`` branch while every machine VALUE (the
    strategy option tokens, the column names, the side names, the
    strategy=/stratified=/seed= echoes, the counts, the balance chips,
    the diagnostics aria/empty hints) stays machine — a re-frozen
    English literal in the page is a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsSplitLeakageAudit" in src
    assert "splitStrings" in src, "the lane var left the page top"
    region = _split_stage_region(src)

    # the lookup render sites — one pin per key of the branch (24)
    for pin in (
        "splitStrings.strategyLabel",
        "splitStrings.smilesColumnLabel",
        "splitStrings.smilesAutoDetect",
        "splitStrings.groupColumnLabel",
        "splitStrings.testSizeLabel",
        "splitStrings.testSizeExplanation",
        "splitStrings.valSizeLabel",
        "splitStrings.valSizeExplanation",
        "splitStrings.stratifyCheck",
        "splitStrings.stratifyLegacySuffix",
        "splitStrings.randomSeedLabel",
        "splitStrings.randomSeedExplanation",
        "splitStrings.splittingLabel",
        "splitStrings.splitButton",
        "splitStrings.groupColumnRequiredNote",
        "splitStrings.emptyState",
        "splitStrings.sideRowsTemplate",
        "splitStrings.sideGroupsSuffixTemplate",
        "splitStrings.diagnosticsTitle",
        "splitStrings.diagnosticsBalanceSuffix",
        "splitStrings.sharedGroupsZeroLead",
        "splitStrings.scaffoldHoldoutSuffixTemplate",
        "splitStrings.groupHoldoutSuffixTemplate",
        "splitStrings.sharedGroupsLeakTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the strategy option tokens
    # ride the backend's own SplitStrategy vocabulary verbatim
    for token in (
        '<option value="auto">auto (stratify toggle)</option>',
        '<option value="kennard_stone">kennard_stone</option>',
        '<option value="temporal">temporal</option>',
    ):
        assert token in region, f"the strategy option token left: {token}"
    # the group column's own empty option stays a page-local machine
    # literal (it never moved — never refused, only pinned)
    assert '<option value="">select…</option>' in region

    # the request vocabulary rides the backend's SplitRequest shape
    for request_pin in (
        "test_size: testSize,",
        "val_size: valSize,",
        "random_state: randomState,",
        'mode: "sync",',
        "request.strategy = splitStrategy;",
        "request.smiles_column = splitSmilesColumn;",
        "request.group_column = splitGroupColumn;",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the report echoes, the balance chips, and the honest gates stay
    # machine (composed at render time from the report, never frozen)
    for machine_pin in (
        "strategy=${splitReport.strategy}",
        "stratified=${String(splitReport.stratified)}",
        "seed={splitReport.random_state}",
        "{label}: {count}",
        "splitChartTraces.length > 1",
        "splitStrategy === \"group\" && splitGroupColumn === \"\"",
        "splitReport.strategy === \"scaffold\" && splitReport.smiles_column !== null",
        "splitReport.strategy === \"group\" && splitReport.group_column !== null",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the diagnostics chart's aria/empty hints and axis titles stay
    # machine page-local literals
    for chart_pin in (
        "the split's side sizes in rows: ${splitSideNames.join(\", \")}",
        '"the split\'s side sizes in rows"',
        "the split answer carried no sides — nothing to plot",
        'title: { text: "split side" }',
        'title: { text: "rows (count)" }',
    ):
        assert chart_pin in region, f"the chart pin left: {chart_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase)
    for refusal in (
        '"Run the split"',
        '"Splitting…"',
        '" (legacy lane only)"',
        "shared groups across sides",
        "The split diagnostics — side sizes in rows",
        "group labels are never guessed",
        "the leakage-safe structure",
        "The fraction of rows held out",
        "Optional third side",
        "The RNG seed behind",
        "leakage verdict, not a warning",
        "target balance per class",
        '"Test size"',
        '"Validation size"',
        '"Random seed"',
        '"SMILES column"',
        '"group column"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    for refusal in (
        "{0} rows",
        " · {0} groups",
        "Bemis–Murcko families kept whole",
        "cohorts kept whole",
        "auto-detect",
    ):
        assert refusal not in region, f"the literal re-froze: {refusal}"


def test_the_datasets_split_leakage_audit_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsSplitLeakageAudit`` branch
    with the identical flat key inventory (24 keys); the English values
    are the pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (scaffold,
    kennard_stone, temporal, Bemis–Murcko, ML, SMILES, 0.2, 80/20)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsSplitLeakageAudit")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsSplitLeakageAudit")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 24

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["splitButton"] == "Run the split"
    assert en_branch["splittingLabel"] == "Splitting…"
    assert en_branch["sideRowsTemplate"] == "{0} rows"
    assert en_branch["sharedGroupsLeakTemplate"] == (
        "{0} shared groups across sides — a leakage verdict, not a warning."
    )
    assert en_branch["emptyState"] == (
        "The backend's split engine reports each side's row count and "
        "target balance — the leakage-safe structure (a seeded holdout "
        "the ML workspace will train against). Pick a strategy for "
        "scaffold/group-honest sides: the scaffold lane holds "
        "Bemis–Murcko families whole, the group lane holds labeled "
        "cohorts whole, kennard_stone spreads the feature space, and "
        "temporal cuts in given order."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("scaffold", "kennard_stone", "temporal", "Bemis–Murcko", "ML"):
        assert token in fa_branch["emptyState"], (
            f"the {token} token left the Persian empty state"
        )
    assert "0.2" in fa_branch["testSizeExplanation"]
    assert "80/20" in fa_branch["testSizeExplanation"]
    assert "SMILES" in fa_branch["smilesColumnLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_split_leakage_audit_ride_is_pinned() -> None:
    """The Split / Leakage Audit stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, request-payload, machine-report,
    census-verdict-pair, busy-label, error-path, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsSplitLeakageAudit.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the busy label, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.datasetsSplitLeakageAudit.strategyLabel",
        "en.datasetsSplitLeakageAudit.splitButton",
        "en.datasetsSplitLeakageAudit.emptyState",
        "en.datasetsSplitLeakageAudit.sharedGroupsLeakTemplate",
        "en.datasetsSplitLeakageAudit.scaffoldHoldoutSuffixTemplate",
        "fa.datasetsSplitLeakageAudit.strategyLabel",
        "fa.datasetsSplitLeakageAudit.splitButton",
        "fa.datasetsSplitLeakageAudit.sideRowsTemplate",
        "Object.keys(fa.datasetsSplitLeakageAudit)",
        "kennard_stone",
        "auto (stratify toggle)",
        "stratified=true · seed=42",
        "strategy=scaffold · seed=42",
        "high: 51",
        "split failed: engine offline",
        "در حالِ تقسیم…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
