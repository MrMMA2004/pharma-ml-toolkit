# ---------------------------------------------------------------------------
# part27 Phase 6 (r551 — the Generative page-body's Configure
# Constraints/Objectives stage lane, the thirty-rounds firing
# continuing, the page-body's second lane): the stage's two method
# bodies (the prior-sample architecture/registry pair and the optimize
# objective/evolution pair) ride the live locale through the
# ``generativeConstraints`` branch (58 keys) — the four card titles
# with their descriptions, the shared representation label, the two
# SELFIES hints, the prior-name explanation, the eighteen knob labels
# with their schema-anchored explanations, the mutation/crossover mode
# labels with their option glosses, the registry's empty option, and
# the objective-param explanation template.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there; this page's own
# constant is defined fresh here and the region-slice helper scopes the
# refusals a neighboring stage could legitimately carry.

GENERATIVE_PAGE = SRC / "features" / "generative" / "GenerativePage.tsx"


def _generative_constraints_stage_region(src: str) -> str:
    """The stage-gated region of the Configure Constraints/Objectives
    lane: from the ``stage === "constraints-objectives"`` gate to the
    next stage gate (``stage === "generate"``) — the slice the
    region-scoped re-frozen-literal refusals police (phrases the
    Generate stage's prose, the annex stages' own toggles, or the
    page's own comments legitimately carry stay out of scope)."""
    start = src.find('stage === "constraints-objectives"')
    assert start != -1, "the constraints-objectives stage gate left the page"
    end = src.find('stage === "generate"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_generative_constraints_lane_consumes_the_dictionary() -> None:
    """The Generative page renders its Configure Constraints/Objectives
    stage — the prior-sample architecture/registry pair and the
    optimize objective/evolution pair — through the
    ``generativeConstraints`` branch (the four card titles with their
    descriptions, the shared representation label, the two SELFIES
    hints, the prior-name explanation, the eighteen knob labels with
    their schema-anchored explanations, the operator-mode labels with
    their option glosses, the registry's empty option, and the
    objective-param explanation template) while every machine VALUE
    (the objective-kind names, the catalog's own description strings,
    the param field names, the prior registry's own rows and measured
    report, the representation tokens, the operator-mode values, the
    request schema names, and the spec echo) stays machine — a
    re-frozen English literal in the stage is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeConstraints" in src
    assert "constraintStrings" in src, "the lane var left the page top"
    region = _generative_constraints_stage_region(src)

    # the lookup render sites — one pin per key of the branch (58)
    for pin in (
        "constraintStrings.priorArchCardTitle",
        "constraintStrings.priorArchCardDescription",
        "constraintStrings.representationLabel",
        "constraintStrings.selfiesPriorHint",
        "constraintStrings.priorNameExplanation",
        "constraintStrings.embeddingDimLabel",
        "constraintStrings.embeddingDimExplanation",
        "constraintStrings.hiddenDimLabel",
        "constraintStrings.hiddenDimExplanation",
        "constraintStrings.nLayersLabel",
        "constraintStrings.nLayersExplanation",
        "constraintStrings.epochsLabel",
        "constraintStrings.epochsExplanation",
        "constraintStrings.batchSizeLabel",
        "constraintStrings.batchSizeExplanation",
        "constraintStrings.lrLabel",
        "constraintStrings.lrExplanation",
        "constraintStrings.gradClipLabel",
        "constraintStrings.gradClipExplanation",
        "constraintStrings.priorSeedLabel",
        "constraintStrings.priorSeedExplanation",
        "constraintStrings.priorRegistryCardTitle",
        "constraintStrings.priorRegistryCardDescription",
        "constraintStrings.registryEmptyOption",
        "constraintStrings.objectiveCardTitle",
        "constraintStrings.objectiveCardDescription",
        "constraintStrings.objectiveParamExplanationTemplate",
        "constraintStrings.evolutionCardTitle",
        "constraintStrings.evolutionCardDescription",
        "constraintStrings.selfiesEvolutionHint",
        "constraintStrings.populationSizeLabel",
        "constraintStrings.populationSizeExplanation",
        "constraintStrings.generationsLabel",
        "constraintStrings.generationsExplanation",
        "constraintStrings.mutationRateLabel",
        "constraintStrings.mutationRateExplanation",
        "constraintStrings.crossoverRateLabel",
        "constraintStrings.crossoverRateExplanation",
        "constraintStrings.elitismLabel",
        "constraintStrings.elitismExplanation",
        "constraintStrings.mutationModeLabel",
        "constraintStrings.mutationModeUniformOption",
        "constraintStrings.mutationModeScaffoldOption",
        "constraintStrings.mutationModeTopologyOption",
        "constraintStrings.mutationModeBioisostereOption",
        "constraintStrings.crossoverModeLabel",
        "constraintStrings.crossoverModeSpliceOption",
        "constraintStrings.crossoverModeScaffoldHopOption",
        "constraintStrings.minHeavyAtomsLabel",
        "constraintStrings.minHeavyAtomsExplanation",
        "constraintStrings.tournamentKLabel",
        "constraintStrings.tournamentKExplanation",
        "constraintStrings.maxSmilesLengthLabel",
        "constraintStrings.maxSmilesLengthExplanation",
        "constraintStrings.evolutionSeedLabel",
        "constraintStrings.evolutionSeedExplanation",
        "constraintStrings.topNLabel",
        "constraintStrings.topNExplanation",
    ):
        assert pin in region, f"the lane lookup left the configure stage: {pin}"

    # the template fill rides the runtime fmtN helper (the
    # placeholder is positional; the example value stays machine)
    assert "fmtN(" in region
    assert "[formatValue(example)]" in region

    # the machine VALUE stays machine — the representation tokens,
    # the prior-name field, the registry's own rows and measured
    # report, the catalog's own kinds/description, the param field
    # names, the spec echo, the operator values, and the aria hooks
    for machine_pin in (
        '{mode === "smiles" ? "SMILES" : "SELFIES"}',
        'label="name"',
        "suggestions={[\"smiles-prior\", \"selfies-prior\", \"qed-prior\"]}",
        "defaultValue=\"smiles-prior\"",
        "{prior.name} · {prior.n_train_smiles} SMILES ·",
        "{prior.n_epochs} epochs · final loss",
        "{selectedPrior.prior_id} · kind {selectedPrior.kind} ·",
        'corpus {formatValue(selectedPrior.corpus_source["source"])}',
        "created {selectedPrior.created_at}",
        'losses: {selectedPrior.losses.map((v) => formatValue(v)).join(", ")}',
        "{OBJECTIVE_KINDS.map((kind) => (",
        "{kind}",
        "{objectiveEntry?.description ?? \"\"}",
        "label={param}",
        "spec: {JSON.stringify(objectiveSpec)}",
        "aria-label=\"ga mutation mode\"",
        "aria-label=\"ga crossover mode\"",
        'aria-label="the objective kind"',
        'aria-label="the session registry\'s prior"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request vocabulary rides the backend's own shapes (the two
    # call sites + the field names the handlers pass verbatim)
    for request_pin in (
        "generativeApi.trainPrior({",
        "generativeApi.optimize({",
        "name: priorName,",
        "embeddingDim,",
        "hiddenDim,",
        "nLayers,",
        "epochs,",
        "batchSize,",
        "lr,",
        "gradClip,",
        "seed: priorSeed,",
        "objective: objectiveSpec,",
        "mutationMode: gaMutationMode,",
        "crossoverMode: gaCrossoverMode,",
        "minHeavyAtoms: gaMinHeavyAtoms,",
        "topN,",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the JSX entity and rendered forms both refused)
    for refusal in (
        '"Prior architecture + training"',
        "prior learned over the corpus",
        "mirrored verbatim",
        "grammatical genome",
        "invalidity collapses toward zero",
        "the corpus is encoded through the SELFIES codec",
        "The label the trained prior registers under",
        "in the session registry.",
        '"The session prior registry"',
        "the sample lane rides any prior the session registered",
        "train a new prior below",
        '"Objective spec"',
        "The scoring oracle the engines optimize against",
        "surfaced verbatim at Generate",
        "freeform entry; the backend",
        '"Evolution parameters"',
        "The genetic optimizer&apos;s knobs",
        "The genetic optimizer's knobs",
        "variation budget over the corpus&apos;s genomes",
        "variation budget over the corpus's genomes",
        "the evolution runs over SELFIES genomes",
        "the ranked working set comes back decoded",
        "the vocabulary&apos;s learned representation",
        "the vocabulary's learned representation",
        "per SMILES position.",
        "depth composes longer-range dependencies",
        "the prior has learned enough",
        "smooth the gradient estimates",
        "its effect is multiplicative",
        "5 is the standard guard",
        "weight initialisation and shuffling",
        "makes the trained prior reproducible",
        "chemistry diversity before selection squeezes it",
        "the best score plateaus",
        "the engine&apos;s exploration dial",
        "the engine's exploration dial",
        "instead of passing through",
        "protects the best chemistry found so far",
        "rejected as degenerate",
        "sharpen selection pressure toward the current best",
        "rarely exceed ~100 characters",
        "less drug-like molecules.",
        "makes the evolution reproducible",
        "survive to the verdict table and the export lanes",
        '"uniform (character moves)"',
        '"scaffold (decoration resampling)"',
        '"topology (ring-size moves)"',
        '"bioisostere (matched pairs)"',
        '"splice (single-point)"',
        '"scaffold_hop (BREED-style hop)"',
        '"Embedding dim"',
        '"Hidden dim"',
        '"LSTM layers"',
        '"Epochs"',
        '"Batch size"',
        '"Learning rate"',
        '"Grad clip"',
        '"Prior seed"',
        '"Population size"',
        '"Generations"',
        '"Mutation rate"',
        '"Crossover rate"',
        '"Elitism"',
        '"Min heavy atoms"',
        '"Tournament k"',
        '"Max SMILES length"',
        '"Evolution seed"',
        '"Top n"',
        '"mutation mode"',
        '"crossover mode"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # region-scoped where a neighbor stage, an annex stage's own
    # representation toggle, or a page comment could legitimately carry
    # the phrase (the word "representation" rides the state machine
    # and the annex toggles; "symbol-level" rides the toggle's own
    # code comment; "the structural operators need the SMILES grammar"
    # rides the same comment verbatim)
    for refusal in (
        '"representation"',
        "symbol-level\n                      mutation + token splice",
        "the structural operators need",
        "squeezes it",
    ):
        assert refusal not in region, (
            f"the literal re-froze in the configure stage: {refusal}"
        )


def test_the_generative_constraints_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeConstraints`` branch with
    the identical flat key inventory (58 keys); the English values are
    the pre-flight literals verbatim (the frozen anchors, the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (the request schema names
    (generative.py, PriorTrainRequest, OptimizeRequest), GEN-5,
    SELFIES, SMILES, RNN, LSTM, RNG, QED, BREED-style, and the GA
    operator-mode values) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeConstraints")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeConstraints")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 58

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["priorArchCardTitle"] == "Prior architecture + training"
    assert en_branch["representationLabel"] == "representation"
    assert en_branch["registryEmptyOption"] == "train a new prior below…"
    assert en_branch["objectiveCardTitle"] == "Objective spec"
    assert en_branch["evolutionCardTitle"] == "Evolution parameters"
    assert en_branch["objectiveParamExplanationTemplate"] == (
        "e.g. {0} · freeform entry; the backend's honest 422 is the validation"
    )
    assert en_branch["crossoverModeScaffoldHopOption"] == (
        "scaffold_hop (BREED-style hop)"
    )
    assert en_branch["evolutionCardDescription"] == (
        "The genetic optimizer's knobs — population, selection, and variation "
        "budget over the corpus's genomes. Every bound is the route's own "
        "(generative.py `OptimizeRequest`), mirrored verbatim."
    )
    assert en_branch["minHeavyAtomsExplanation"] == (
        "The scaffold-hop child gate — hops below this atom count are rejected "
        "as degenerate (1 = off, the engine's own default)."
    )
    assert en_branch["priorArchCardDescription"] == (
        "The character-level RNN prior learned over the corpus — its "
        "embedding/LSTM capacity and the optimization knobs. Every bound below "
        "is the route's own (generative.py `PriorTrainRequest`), mirrored "
        "verbatim."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("generative.py", "PriorTrainRequest", "RNN", "LSTM"):
        assert token in fa_branch["priorArchCardDescription"], (
            f"the {token} token left the Persian prior card description"
        )
    assert "OptimizeRequest" in fa_branch["evolutionCardDescription"]
    for token in ("GEN-5", "SELFIES"):
        assert token in fa_branch["selfiesPriorHint"], (
            f"the {token} token left the Persian prior hint"
        )
    for token in ("SELFIES", "SMILES"):
        assert token in fa_branch["selfiesEvolutionHint"], (
            f"the {token} token left the Persian evolution hint"
        )
    assert "LSTM" in fa_branch["hiddenDimExplanation"]
    assert "SMILES" in fa_branch["hiddenDimExplanation"]
    assert "SMILES" in fa_branch["maxSmilesLengthExplanation"]
    assert "RNG" in fa_branch["priorSeedExplanation"]
    assert "RNG" in fa_branch["evolutionSeedExplanation"]
    assert "QED" in fa_branch["objectiveCardDescription"]
    for token in ("{0}", "422"):
        assert token in fa_branch["objectiveParamExplanationTemplate"], (
            f"the {token} token left the Persian param template"
        )
    assert "[0, 1]" in fa_branch["mutationRateExplanation"]
    assert "uniform" in fa_branch["mutationModeUniformOption"]
    assert "scaffold" in fa_branch["mutationModeScaffoldOption"]
    assert "topology" in fa_branch["mutationModeTopologyOption"]
    assert "bioisostere" in fa_branch["mutationModeBioisostereOption"]
    assert "splice" in fa_branch["crossoverModeSpliceOption"]
    for token in ("scaffold_hop", "BREED-style"):
        assert token in fa_branch["crossoverModeScaffoldHopOption"], (
            f"the {token} token left the Persian scaffold-hop option"
        )
    assert "scaffold-hop" in fa_branch["minHeavyAtomsExplanation"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_generative_constraints_ride_is_pinned() -> None:
    """The Configure Constraints/Objectives stage lane's vitest twin
    carries the frozen-anchor, registry-report, representation-toggle,
    operator-mode, objective-spec suggestion, empty-registry,
    cross-stage request-payload (the SELFIES representation riding the
    train request, the similarity spec riding the optimize request),
    runtime-switch, and Persian-from-start (the GA configure lane
    driven under the Persian chrome) assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeConstraints.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the registry report, the request pins, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.generativeConstraints.priorArchCardTitle",
        "en.generativeConstraints.priorArchCardDescription",
        "en.generativeConstraints.representationLabel",
        "en.generativeConstraints.registryEmptyOption",
        "en.generativeConstraints.selfiesPriorHint",
        "en.generativeConstraints.selfiesEvolutionHint",
        "en.generativeConstraints.objectiveCardDescription",
        "en.generativeConstraints.evolutionCardDescription",
        "en.generativeConstraints.objectiveParamExplanationTemplate",
        "en.generativeConstraints.mutationModeBioisostereOption",
        "en.generativeConstraints.crossoverModeScaffoldHopOption",
        "en.generativeConstraints.minHeavyAtomsExplanation",
        "fa.generativeConstraints.priorArchCardTitle",
        "fa.generativeConstraints.representationLabel",
        "fa.generativeConstraints.selfiesPriorHint",
        "fa.generativeConstraints.mutationModeLabel",
        "fa.stageVocabulary",
        "Object.keys(fa.generativeConstraints)",
        "fmtN(en.generativeConstraints.objectiveParamExplanationTemplate",
        "en.generativeGenerate.trainPriorButton",
        "en.generativeGenerate.runEvolutionButton",
        "Configure Constraints/Objectives",
        "the session registry's prior",
        "the objective kind",
        "ga mutation mode",
        "ga crossover mode",
        "seed_smiles",
        "radius",
        "smiles-prior · 10 SMILES · 8 epochs · final loss 0.7391",
        "prior-000550 · kind SmilesRnn · corpus inline · created 2026-12-02T00:00:00Z",
        "losses: 0.9000, 0.5000",
        "Tanimoto similarity to a seed molecule",
        "quantified drug-likeness (0..1, higher better)",
        '"kind":"qed"',
        '"kind":"similarity"',
        '"seed_smiles":"CCO"',
        'representation: "selfies"',
        'kind: "similarity"',
        'seed_smiles: "CCO"',
        "INLINE_CORPUS",
        "SMILES",
        "SELFIES",
        "scaffold_hop",
        "bioisostere",
        "Tanimoto",
        "getSettingsStore().update({ language: \"fa\" })",
        "renderAtStage",
        "gotoStage",
        "نمایندگی",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
