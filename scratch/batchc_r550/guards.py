# ---------------------------------------------------------------------------
# part27 Phase 6 (r550 — the Generative page-body's Generate stage lane,
# the thirty-rounds firing continuing, the page-body's first lane): the
# stage's four method bodies (the prior-sample train/sample pair, the
# RL-optimize lane, the MCTS-optimize lane, and the GA-optimize lane)
# ride the live locale through the ``generativeGenerate`` branch (59
# keys) — the run pairs with their busy labels, the five route notes,
# the four job-relay result labels, the three verdict titles with their
# step-curve titles, the twelve SuggestedValueInput labels with their
# schema-anchored explanations, the select labels with the engine's-own
# prior option and the prefix placeholder, the loss-curve honest notes,
# the no-prior empty state, the SELFIES working-set suffix, the
# round-trip accounting template, and the shared working-set template.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there; this page's own
# constant is defined fresh here and the region-slice helper scopes the
# refusals a neighboring stage could legitimately carry.

GENERATIVE_PAGE = SRC / "features" / "generative" / "GenerativePage.tsx"


def _generative_generate_stage_region(src: str) -> str:
    """The stage-gated region of the Generate lane: from the
    ``stage === "generate"`` gate to the next stage gate
    (``stage === "validate"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases the Configure stage's
    knobs or the Validate stage's prose legitimately carry stay out of
    scope)."""
    start = src.find('stage === "generate"')
    assert start != -1, "the generate stage gate left the page"
    end = src.find('stage === "validate"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_generative_generate_lane_consumes_the_dictionary() -> None:
    """The Generative page renders its Generate stage — the four method
    bodies' run pairs with their busy labels, the five route notes, the
    four job-relay result labels, the three verdict titles with their
    step-curve titles, the twelve knob labels with their schema-anchored
    explanations, the prior/tree-policy/prefix/tree-policy-rule labels
    with the engine's-own option and the prefix placeholder, the
    loss-curve honest notes, the no-prior empty state, the SELFIES
    working-set suffix, the round-trip accounting template, and the
    shared working-set template — through the ``generativeGenerate``
    branch while every machine VALUE (the backend's own route paths,
    the engine names, the measured report lines, the request
    vocabulary, the table headers mirroring the top-row fields, the
    UCT (v2)/PUCT (v1) options, and the chart instrumentation) stays
    machine — a re-frozen English literal in the stage is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeGenerate" in src
    assert "generateStrings" in src, "the lane var left the page top"
    region = _generative_generate_stage_region(src)

    # the lookup render sites — one pin per key of the branch (59)
    for pin in (
        "generateStrings.trainPriorButton",
        "generateStrings.trainingBusyLabel",
        "generateStrings.trainRouteNote",
        "generateStrings.priorResultLabel",
        "generateStrings.trainingMetricsPendingNote",
        "generateStrings.curveTooFewPointsNote",
        "generateStrings.noPriorEmptyState",
        "generateStrings.sampleCountLabel",
        "generateStrings.sampleCountExplanation",
        "generateStrings.temperatureLabel",
        "generateStrings.temperatureExplanation",
        "generateStrings.topKLabel",
        "generateStrings.topKExplanation",
        "generateStrings.sampleSeedLabel",
        "generateStrings.sampleSeedExplanation",
        "generateStrings.maxLengthLabel",
        "generateStrings.maxLengthExplanation",
        "generateStrings.sampleMoleculesButton",
        "generateStrings.samplingBusyLabel",
        "generateStrings.sampleRouteNote",
        "generateStrings.selfiesWorkingSetSuffix",
        "generateStrings.roundtripTemplate",
        "generateStrings.priorSelectLabel",
        "generateStrings.engineOwnPriorOption",
        "generateStrings.rlIterationsLabel",
        "generateStrings.rlIterationsExplanation",
        "generateStrings.rlBatchSizeLabel",
        "generateStrings.rlBatchSizeExplanation",
        "generateStrings.rlSeedLabel",
        "generateStrings.rlSeedExplanation",
        "generateStrings.rlTopNLabel",
        "generateStrings.rlTopNExplanation",
        "generateStrings.submittingLabel",
        "generateStrings.runRlButton",
        "generateStrings.rlRouteNote",
        "generateStrings.rlResultLabel",
        "generateStrings.rlVerdictTitle",
        "generateStrings.rlStepCurveTitle",
        "generateStrings.treePolicyLabel",
        "generateStrings.prefixLabel",
        "generateStrings.prefixPlaceholder",
        "generateStrings.treePolicyRuleLabel",
        "generateStrings.mctsCyclesLabel",
        "generateStrings.mctsCyclesExplanation",
        "generateStrings.mctsSeedLabel",
        "generateStrings.mctsSeedExplanation",
        "generateStrings.mctsTopNLabel",
        "generateStrings.mctsTopNExplanation",
        "generateStrings.runTreeSearchButton",
        "generateStrings.mctsRouteNote",
        "generateStrings.mctsResultLabel",
        "generateStrings.mctsVerdictTitle",
        "generateStrings.mctsStepCurveTitle",
        "generateStrings.runEvolutionButton",
        "generateStrings.gaRouteNote",
        "generateStrings.gaResultLabel",
        "generateStrings.gaProgressPendingNote",
        "generateStrings.gaVerdictTitle",
        "generateStrings.workingSetTemplate",
    ):
        assert pin in region, f"the lane lookup left the generate stage: {pin}"

    # the machine VALUE stays machine — the verdict tables' headers
    # mirror the backend's top-row fields (smiles/score/breakdown) and
    # the rank glyph; the GA table's mapped header array stays verbatim
    for machine_pin in (
        '<th scope="col" className="px-3 py-2">#</th>',
        '<th scope="col" className="px-3 py-2">SMILES</th>',
        '<th scope="col" className="px-3 py-2">score</th>',
        '<th scope="col" className="px-3 py-2">breakdown</th>',
        '{["SMILES", "Score", "Breakdown"].map((header) => (',
        '<option value="uct">UCT (v2)</option>',
        '<option value="puct">PUCT (v1)</option>',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the aria-labels stay machine page-local literals (the chart-aria
    # precedent — they double as the tests' accessible hooks)
    for aria_pin in (
        'aria-label="the RL lane\'s prior"',
        'aria-label="the MCTS lane\'s prior (the tree policy)"',
        'aria-label="the MCTS lane\'s prefix"',
        'aria-label="the MCTS tree policy rule"',
        'ariaLabel="the RL run\'s per-iteration step curve"',
        'ariaLabel="the MCTS run\'s per-cycle step curve"',
    ):
        assert aria_pin in region, f"the machine aria pin left: {aria_pin}"

    # the chart instrumentation stays machine (trace names, axes,
    # hovertemplates — the measured curves' own vocabulary)
    for chart_pin in (
        'name: "mean score"',
        'name: "best score"',
        'name: "unique molecules"',
        'title: "RL iteration"',
        'title: "objective score"',
        'title: "MCTS cycle"',
        'title: "objective score / unique count"',
        "iteration %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]}",
        "cycle %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]} · n_unique %{customdata[3]}",
    ):
        assert chart_pin in region, f"the chart pin left: {chart_pin}"

    # the measured report lines stay machine (composed at render time
    # from the backend's own values, never frozen into the dictionary)
    for report_pin in (
        "training.metrics: {trainingMetrics.stage}",
        "training SMILES · {trainedPrior.n_epochs} epochs ·",
        'final loss {formatValue(trainedPrior.final_loss)} ·',
        'corpus {formatValue(trainedPrior.corpus_source["source"])}',
        '{sampleResult.n_sampled} sampled ·{" "}',
        '{sampleResult.unique} unique · temperature{" "}',
        '· top_k{" "}',
        '{rlResult.optimization.iterations} iterations ·{" "}',
        "{rlResult.optimization.top.length} ranked molecules",
        '{mctsResult.optimization.iterations} cycles ·{" "}',
        '${mctsResult.optimization.metadata["n_nodes"]} tree nodes',
        "{optimization.generations} generations ·",
        "{iterations.length} iteration.update envelopes ·",
        "iteration ${row.iteration + 1} · mean ${formatValue(row.mean_score)} · best ${formatValue(row.best_score)}",
        "cycle ${row.cycle + 1} · mean ${formatValue(row.mean_score)} · best ${formatValue(row.best_score)} · n_unique ${formatValue(row.n_unique)}",
    ):
        assert report_pin in region, f"the report pin left: {report_pin}"

    # the request vocabulary rides the backend's own shapes (the five
    # call sites + the field names the handlers pass verbatim)
    for request_pin in (
        "generativeApi.trainPrior({",
        "generativeApi.sample({",
        "generativeApi.rlOptimize({",
        "generativeApi.mctsOptimize({",
        "generativeApi.optimize({",
        'smiles: corpusSource === "inline" ? inlineCorpus : null,',
        "seed: priorSeed,",
        'priorId: rlPriorId === "" ? null : rlPriorId,',
        "priorEpochs: 8,",
        "temperature: 0.9,",
        "anchorWeight: 0.1,",
        "entropyBonus: 0.02,",
        "replaySize: 64,",
        "prefix: mctsPrefix,",
        "treePolicy: mctsTreePolicy,",
        "puctC: 2.5,",
        "expansionThreshold: 0.995,",
        "maxLen: 80,",
        "seedSmiles:",
        "mutationMode: gaMutationMode,",
        "topN: rlTopN,",
        "topN: mctsTopN,",
        'mode: "job",',
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the template fills ride the runtime fmt/fmtN helpers (the
    # placeholders are positional; the values stay machine)
    assert "fmtN(generateStrings.roundtripTemplate, [" in region
    assert "fmt(generateStrings.workingSetTemplate, workingSetLabel)" in region
    assert "String(sampleResult.roundtrip.n_decoded)" in region
    assert "String(sampleResult.roundtrip.n_raw)" in region
    assert "String(sampleResult.roundtrip.n_rejected)" in region

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the JSX entity and rendered forms both refused)
    for refusal in (
        '"Train prior"',
        '"training…"',
        '"sampling…"',
        '"submitting…"',
        '"Sample molecules"',
        '"Run the RL optimization"',
        '"Run the tree search"',
        '"Run evolution"',
        "SmilesRnn.train_prior over the corpus",
        "the route declares no job mode",
        "honest, no pretend tracking",
        "REINVENT-style engine:",
        "ChemTSv2-style engine:",
        "GeneticOptimizer over the objective spec",
        "the prior view relay",
        "the RL optimization view relay",
        "the MCTS optimization view relay",
        "the optimization view relay",
        "The RL run&apos;s verdict",
        "The RL run's verdict",
        "The tree search&apos;s verdict",
        "The tree search's verdict",
        "The evolution&apos;s verdict",
        "The evolution's verdict",
        "the per-iteration step curve (mean",
        "the per-cycle step curve (mean",
        "Train a prior above",
        "the honest minimum",
        "REST relay below",
        "Working set: ",
        "round-trip: ",
        "the honest accounting",
        "SELFIES genomes decoded for the working set",
        "root the tree here",
        "the uniqueness count beside the list",
        "log-spaced suggestions, freely typeable",
        "the k most likely candidates",
        "the exact sample list",
        "drug-like strings rarely exceed",
        "the mean score stops climbing",
        "the gradient estimate's sample size",
        "the prior, sampling, and replay",
        "the verdict table keeps from the run",
        "the tree-search verdict table keeps",
        "iteration.update envelope per generation",
        "the engine&apos;s own (on-the-fly, DEFAULT_CORPUS)",
        "the engine's own (on-the-fly, DEFAULT_CORPUS)",
        '"Sample count"',
        '"Temperature"',
        '"Top k"',
        '"Sample seed"',
        '"Max length"',
        '"RL iterations"',
        '"RL batch size"',
        '"RL seed"',
        '"RL top n"',
        '"MCTS cycles"',
        '"MCTS seed"',
        '"MCTS top n"',
        '"prior"',
        '"tree policy"',
        '"prefix (extension mode)"',
        '"tree policy rule"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # region-scoped where a neighbor stage or a page comment could
    # legitimately carry the phrase ("sync by design" lives in the page
    # header's own honesty statement; "step curve" in the machine aria
    # labels; "verdict" in the Validate stage's prose)
    for refusal in (
        "sync by design",
        "the deterministic budget's RNG seed",
        "expands, simulates, and backs up",
    ):
        assert refusal not in region, (
            f"the literal re-froze in the generate stage: {refusal}"
        )


def test_the_generative_generate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeGenerate`` branch with the
    identical flat key inventory (59 keys); the English values are the
    pre-flight literals verbatim (the frozen anchors, the JSX entities
    normalized to the rendered characters); the Persian is a real
    translation with the machine tokens (the backend's own route paths,
    the engine names, SELFIES, SMILES, MCTS, RL, RDKit,
    training.metrics, iteration.update, DEFAULT_CORPUS) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeGenerate")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeGenerate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 59

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["trainPriorButton"] == "Train prior"
    assert en_branch["trainingBusyLabel"] == "training…"
    assert en_branch["submittingLabel"] == "submitting…"
    assert en_branch["runRlButton"] == "Run the RL optimization"
    assert en_branch["runTreeSearchButton"] == "Run the tree search"
    assert en_branch["runEvolutionButton"] == "Run evolution"
    assert en_branch["engineOwnPriorOption"] == (
        "the engine's own (on-the-fly, DEFAULT_CORPUS)"
    )
    assert en_branch["roundtripTemplate"] == (
        "round-trip: {0}/{1} genomes decoded · {2} rejected (the honest "
        "accounting — a genome that fails to decode, or decodes to a "
        "molecule RDKit refuses, is counted, never silently dropped)"
    )
    assert en_branch["workingSetTemplate"] == (
        "Working set: {0} — continue to Validate below."
    )
    assert en_branch["rlRouteNote"] == (
        "POST /api/v1/generative/rl-optimize (job mode) — the REAL "
        "REINVENT-style engine: the policy-gradient fine-tuning of the "
        "prior against the objective spec, with the prior-drift anchor "
        "and the experience-replay buffer; cancellation lands BETWEEN "
        "iterations (the population-route precedent)."
    )
    assert en_branch["noPriorEmptyState"] == (
        "Train a prior above (or select one from the session registry "
        "in the Configure stage) — the sample lane opens with the "
        "registered prior view."
    )
    assert en_branch["trainRouteNote"] == (
        "POST /api/v1/generative/rnn/train (job mode) — the REAL "
        "SmilesRnn.train_prior over the corpus"
    )
    assert en_branch["mctsRouteNote"] == (
        "POST /api/v1/generative/mcts-optimize (job mode) — the REAL "
        "ChemTSv2-style engine: UCB1/PUCT over SMILES prefixes with the "
        "expansion threshold's adaptive branching and the dedup cache "
        "scoring every distinct canonical molecule once; the same seed "
        "answers the same ranked tree (deterministic budget); "
        "cancellation lands BETWEEN cycles (the RL lane's own "
        "precedent)."
    )
    assert en_branch["gaRouteNote"] == (
        "POST /api/v1/generative/optimize (job mode) — the REAL "
        "GeneticOptimizer over the objective spec; cancelling is native "
        "(the job lands in CANCELLED, never FAILED)"
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/generative/rnn/train",
        "SmilesRnn.train_prior",
    ):
        assert token in fa_branch["trainRouteNote"], (
            f"the {token} token left the Persian train note"
        )
    for token in ("training.metrics", "REST", "epoch"):
        assert token in fa_branch["trainingMetricsPendingNote"], (
            f"the {token} token left the Persian pending-metrics note"
        )
    assert "epoch" in fa_branch["curveTooFewPointsNote"]
    assert "POST /api/v1/generative/rnn/sample" in fa_branch["sampleRouteNote"]
    for token in ("POST /api/v1/generative/rl-optimize", "REINVENT-style"):
        assert token in fa_branch["rlRouteNote"], (
            f"the {token} token left the Persian RL note"
        )
    for token in (
        "POST /api/v1/generative/mcts-optimize",
        "ChemTSv2-style",
        "UCB1/PUCT",
        "SMILES",
    ):
        assert token in fa_branch["mctsRouteNote"], (
            f"the {token} token left the Persian MCTS note"
        )
    for token in ("POST /api/v1/generative/optimize", "GeneticOptimizer", "CANCELLED"):
        assert token in fa_branch["gaRouteNote"], (
            f"the {token} token left the Persian GA note"
        )
    assert "DEFAULT_CORPUS" in fa_branch["engineOwnPriorOption"]
    assert "SELFIES" in fa_branch["selfiesWorkingSetSuffix"]
    assert " · " in fa_branch["selfiesWorkingSetSuffix"]
    assert "RDKit" in fa_branch["roundtripTemplate"]
    assert "{0}/{1}" in fa_branch["roundtripTemplate"]
    assert "iteration.update" in fa_branch["gaProgressPendingNote"]
    assert "{0}" in fa_branch["workingSetTemplate"]
    assert "SMILES" in fa_branch["maxLengthExplanation"]
    assert "CC(=O)O" in fa_branch["prefixPlaceholder"]
    assert "MCTS" in fa_branch["mctsCyclesLabel"]
    assert "RL" in fa_branch["rlIterationsLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_generative_generate_ride_is_pinned() -> None:
    """The Generate stage lane's vitest twin carries the frozen-anchor,
    disabled-idle, request-payload, machine-report, busy-label,
    error-path, runtime-switch, Persian-from-start (the MCTS lane driven
    end-to-end under the Persian chrome), GA-progress-note, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeGenerate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # payloads, the busy labels, the runtime switch, the Persian
    # drive, the data guards)
    for pin in (
        "en.generativeGenerate.trainPriorButton",
        "en.generativeGenerate.noPriorEmptyState",
        "en.generativeGenerate.rlRouteNote",
        "en.generativeGenerate.mctsRouteNote",
        "en.generativeGenerate.gaRouteNote",
        "en.generativeGenerate.roundtripTemplate",
        "en.generativeGenerate.workingSetTemplate",
        "en.generativeGenerate.engineOwnPriorOption",
        "fa.generativeGenerate.trainPriorButton",
        "fa.generativeGenerate.runTreeSearchButton",
        "fa.generativeGenerate.submittingLabel",
        "fa.generativeGenerate.mctsVerdictTitle",
        "fa.stageVocabulary",
        "Object.keys(fa.generativeGenerate)",
        "POST /api/v1/generative/rnn/train",
        "DEFAULT_CORPUS",
        "the engine's own (on-the-fly, DEFAULT_CORPUS)",
        "smiles-prior · 10 SMILES",
        "20 sampled SMILES off smiles-prior (sync lane)",
        "the RL run's top 2 molecules",
        "top_k",
        "0.4830",
        "60 tree nodes",
        "qed=0.4830",
        "UCT (v2)",
        "PUCT (v1)",
        "Request failed:",
        "rnn train failed: engine offline",
        "در حالِ ارسال…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "plotly-stub",
        "the RL run's per-iteration step curve",
        "the MCTS run's per-cycle step curve",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
