# part27 Phase 6 (r575 — the aria-label long tail) — the guards for the
# Generate stage's four aria-label rides plus the shared ErrorBanner's
# prefix ride (``generativeGenerate``: rlPriorAria, mctsPriorAria,
# mctsPrefixAria, mctsTreePolicyRuleAria, requestFailedPrefix).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND, GENERATIVE_PAGE and the
# region-slice helper _generative_generate_stage_region already exist
# there (defined by the r550 lane); nothing below redefines any of
# them.


def test_the_generative_generate_aria_lane_consumes_the_dictionary() -> None:
    """The Generative page's Generate stage rides its four controls'
    aria-label chrome through the ``generativeGenerate`` branch — the
    RL lane's prior select, the MCTS lane's prior select, the MCTS
    prefix input, and the MCTS tree policy rule select — and the
    page-level shared ErrorBanner's "Request failed:" prefix rides the
    same branch through the banner's own useTranslation hook (the
    datasetsImport precedent) while every machine VALUE (the prior
    registry's own option text, the UCT (v2)/PUCT (v1) options, the
    chart instrumentation) stays machine — a re-frozen English aria
    literal in the stage is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeGenerate" in src
    assert "generateStrings" in src, "the lane var left the page top"
    region = _generative_generate_stage_region(src)

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "generateStrings.rlPriorAria",
        "generateStrings.mctsPriorAria",
        "generateStrings.mctsPrefixAria",
        "generateStrings.mctsTreePolicyRuleAria",
    ):
        assert pin in region, f"the aria lookup left the generate stage: {pin}"

    # the shared banner's prefix rides the first body branch through
    # the banner's own hook (page-level — the banner renders wherever
    # an error lands)
    assert "t.generativeGenerate.requestFailedPrefix" in src, (
        "the error banner's prefix left the dictionary"
    )

    # the re-frozen-literal refusals (the pre-flight aria literals and
    # the banner prefix that moved into the dictionary)
    for refusal in (
        'aria-label="the RL lane\'s prior"',
        'aria-label="the MCTS lane\'s prior (the tree policy)"',
        'aria-label="the MCTS lane\'s prefix"',
        'aria-label="the MCTS tree policy rule"',
    ):
        assert refusal not in region, f"the aria literal re-froze: {refusal}"
    assert '"Request failed:"' not in src, "the banner prefix re-froze"

    # the machine VALUE stays machine — the engine's own options, the
    # registry's own row, and the chart arias (the chart-instrument
    # precedent keeps them machine page-local)
    for machine_pin in (
        '<option value="uct">UCT (v2)</option>',
        '<option value="puct">PUCT (v1)</option>',
        "{prior.name} · {prior.n_train_smiles} SMILES",
        'ariaLabel="the RL run\'s per-iteration step curve"',
        'ariaLabel="the MCTS run\'s per-cycle step curve"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"


def test_the_generative_generate_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeGenerate`` branch with
    the identical flat key inventory (64 keys after the r575 append);
    the five new English values are the pre-flight literals verbatim
    (the four aria labels and the banner prefix); the Persian is a
    real translation with the machine tokens RL / MCTS kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeGenerate")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeGenerate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 64

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["rlPriorAria"] == "the RL lane's prior"
    assert en_branch["mctsPriorAria"] == "the MCTS lane's prior (the tree policy)"
    assert en_branch["mctsPrefixAria"] == "the MCTS lane's prefix"
    assert en_branch["mctsTreePolicyRuleAria"] == "the MCTS tree policy rule"
    assert en_branch["requestFailedPrefix"] == "Request failed:"

    # the machine tokens stay Latin inside the Persian arias
    assert "RL" in fa_branch["rlPriorAria"]
    assert "MCTS" in fa_branch["mctsPriorAria"]
    assert "MCTS" in fa_branch["mctsPrefixAria"]
    assert "MCTS" in fa_branch["mctsTreePolicyRuleAria"]

    # the Persian is real Persian (the five new values carry
    # Arabic-script characters — the banner prefix included)
    for key in (
        "rlPriorAria",
        "mctsPriorAria",
        "mctsPrefixAria",
        "mctsTreePolicyRuleAria",
        "requestFailedPrefix",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_generative_generate_aria_ride_is_pinned() -> None:
    """The r575 aria lane's vitest twin carries the dictionary-aria,
    machine-row, runtime-switch, error-path (the shared banner's prefix
    riding the dictionary while the machine error string stays
    verbatim), and data-guard assertions so the ride cannot silently
    regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeGenerateAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary arias, the
    # machine rows, the runtime switch, the error path, the data
    # guards)
    for pin in (
        "en.generativeGenerate.rlPriorAria",
        "en.generativeGenerate.mctsPriorAria",
        "en.generativeGenerate.mctsPrefixAria",
        "en.generativeGenerate.mctsTreePolicyRuleAria",
        "fa.generativeGenerate.mctsPriorAria",
        "fa.generativeGenerate.mctsTreePolicyRuleAria",
        "Object.keys(fa.generativeGenerate)",
        "smiles-prior · 10 SMILES",
        "UCT (v2)",
        "PUCT (v1)",
        "rl lane failed: engine offline",
        "fa.generativeGenerate.requestFailedPrefix",
        'getSettingsStore().update({ language: "fa" })',
        "درخواست شکست خورد:",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
