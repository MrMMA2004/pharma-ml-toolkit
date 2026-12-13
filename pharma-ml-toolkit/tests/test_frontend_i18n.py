"""part27 Phase 6 (flight 1) — the i18n-lane drift guards.

The Phase-6 foundation (REQ-11) is a frontend surface: the Python gate
cannot execute the React code, but every contract the lane rides CAN be
pinned against the real frontend source — these guards parse the REAL
i18n/settings/nav/shell files and turn a dropped locale, a lost RTL
protocol, a physical-position regression or a re-frozen English literal
into a red test before the frontend drifts:

* the i18n service exists as the house quartet (types/en/fa/index — no
  runtime dependency, no fetched translations, offline-first);
* the settings schema carries the ``language`` field with the
  ``en | fa`` vocabulary and English as the shipped default;
* the document-level locale protocol rides the store's OWN
  applyToDocument pass (``documentElement.lang``/``.dir`` written in
  exactly one place, from the LOCALE_LANG/LOCALE_DIR tables);
* the English dictionary stays pinned to the WORKSPACES registry (the
  single source of truth — the English rendering is byte-identical to
  the pre-lane literals) and the Persian dictionary is a REAL
  translation with the canonical scientific tokens kept Latin;
* the nav renders the translated labels; the shell chrome keeps the
  LOGICAL CSS properties (start/end) so RTL mirrors instead of
  clipping;
* the vitest pair (the per-locale completeness gate + the panel
  runtime-switch test) exists in the tree.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"
I18N = SRC / "services" / "i18n"
SETTINGS = SRC / "services" / "settings"
COMPONENTS = SRC / "components"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the service quartet + the no-new-dependency rule


def test_the_i18n_service_quartet_exists() -> None:
    for name in ("types.ts", "en.ts", "fa.ts", "index.ts"):
        assert (I18N / name).is_file(), f"the i18n service lost {name}"
    for pair in (
        I18N / "__tests__" / "locales.test.ts",
        SETTINGS / "__tests__" / "store.i18n.test.ts",
        COMPONENTS / "settings" / "__tests__" / "SettingsPanel.i18n.test.tsx",
        COMPONENTS / "layout" / "__tests__" / "WorkspaceNav.i18n.test.tsx",
    ):
        assert pair.is_file(), f"the Phase-6 vitest pair lost {pair}"


def test_no_translation_runtime_dependency_is_added() -> None:
    """The house rule: the locale rides the settings store, no i18n
    package, no fetched translations (offline-first)."""
    package = (FRONTEND / "package.json").read_text(encoding="utf-8")
    for banned in ("react-i18next", "i18next", "lingui", "react-intl"):
        assert banned not in package, f"an i18n runtime dependency appeared: {banned}"
    index = _read(I18N / "index.ts")
    assert "useSettings" in index, "the binding left the settings-store pattern"
    assert "DICTIONARIES" in index


# ---------------------------------------------------------------------------
# the settings schema: the language field


def test_the_settings_schema_carries_the_language_field() -> None:
    types = _read(SETTINGS / "types.ts")
    assert 'language: Locale' in types
    assert 'language: "en"' in types, "English must stay the shipped default"
    assert 'language?: Locale' in types, "the patch surface lost language"
    leaf = _read(I18N / "types.ts")
    assert 'export type Locale = "en" | "fa"' in leaf, "exactly two locales"


def test_the_store_validates_and_applies_the_locale() -> None:
    store = _read(SETTINGS / "store.ts")
    # validation: the enum is pinned, unknown languages are refused
    assert "'language must be one of \"en\" | \"fa\"'" in store
    assert "SUPPORTED_LOCALES.includes" in store
    # the update merge carries the language patch
    assert "patch.language !== undefined" in store
    # the DOM protocol rides applyToDocument (one place)
    assert "documentElement.lang = LOCALE_LANG" in store
    assert "documentElement.dir = LOCALE_DIR" in store
    # the additive-field migration for pre-Phase-6 blobs
    assert "function hydrate(" in store
    assert "validateSettings(hydrate(parsed))" in store


def test_the_locale_vocabulary_tables() -> None:
    leaf = _read(I18N / "types.ts")
    assert 'LOCALE_LANG' in leaf
    assert 'en: "en"' in leaf and 'fa: "fa-IR"' in leaf
    assert 'en: "ltr"' in leaf and 'fa: "rtl"' in leaf
    assert 'SUPPORTED_LOCALES: readonly Locale[] = ["en", "fa"]' in leaf


# ---------------------------------------------------------------------------
# the dictionaries


def test_the_english_dictionary_is_pinned_to_the_registry() -> None:
    en = _read(I18N / "en.ts")
    registry = _read(SRC / "app" / "workspaces.ts")
    for label in (
        "Introduction",
        "Datasets",
        "Machine Learning",
        "Deep Learning",
        "Generative AI",
        "Molecular Docking",
        "PK/PD",
        "Molecular Dynamics Analysis",
        "Bacteriology & AMR",
        "Visualization",
    ):
        assert f'label: "{label}"' in en, f"the English dictionary lost {label}"
        assert f'label: "{label}"' in registry, f"the registry lost {label}"


def test_the_persians_dictionary_is_a_real_translation() -> None:
    fa = _read(I18N / "fa.ts")
    assert "const fa: Dictionary" in fa, "the compile-time shape contract vanished"
    # the nav + the section surfaces carry genuine Persian
    for persian in (
        "معرفی",
        "یادگیری ماشین",
        "اتصال مولکولی",
        "پویایی‌شناسی مولکولی",
        "فضاهای کاری",
    ):
        assert persian in fa, f"the Persian dictionary lost {persian}"
    # canonical scientific tokens stay Latin in the Persian prose
    assert 'label: "PK/PD"' in fa, "the canonical PK/PD spelling must stay Latin"
    assert "AMR" in fa and "AST/MIC" in fa and "n_jobs" in fa
    # the locale options are self-named (each in its own language)
    assert 'english: "English"' in fa and 'persian: "فارسی"' in fa


def test_the_dictionary_covers_the_settings_panel_surface() -> None:
    en = _read(I18N / "en.ts")
    for literal in (
        "Appearance",
        "Charts",
        "Scientific execution defaults",
        "Notifications",
        "Resource monitor",
        "Diagnostics",
        "Language",
        "Reset all settings to defaults",
        "Default parallelism (n_jobs)",
        "Canvas paired (7 · light/dark)",
        "Classic Okabe-Ito (5 · fixed)",
        "Job completion toasts",
        "Monitor update interval (ms)",
        "Application settings",
    ):
        assert literal in en, f"the English dictionary lost the §10 literal: {literal}"


# ---------------------------------------------------------------------------
# the consumers


def test_the_nav_and_the_shell_render_the_translated_surface() -> None:
    nav = _read(COMPONENTS / "layout" / "WorkspaceNav.tsx")
    assert "useTranslation()" in nav
    assert "t.workspaces[workspace.id].label" in nav, "the nav left the dictionary"
    assert "aria-label={t.nav.ariaLabel}" in nav
    shell = _read(COMPONENTS / "layout" / "WorkspaceShell.tsx")
    assert "t.workspaces[entry.id]" in shell
    assert "t.shell.workflowTitle" in shell


def test_the_shell_chrome_keeps_logical_css_properties() -> None:
    """RTL mirrors instead of clipping: the floating chrome anchors to
    the inline start/end (logical), never a frozen physical edge."""
    back = _read(COMPONENTS / "layout" / "BackToTop.tsx")
    assert "start-4" in back, "BackToTop left the logical start anchor"
    assert "left-4" not in back, "the physical left anchor returned"
    toasts = _read(COMPONENTS / "settings" / "JobCompletionToasts.tsx")
    assert "end-4" in toasts, "the toast lane left the logical end anchor"
    assert "right-4" not in toasts, "the toast lane froze a physical edge"
    entry = _read(COMPONENTS / "settings" / "SettingsEntry.tsx")
    assert "end-0" in entry, "the popover left the logical end anchor"


def test_the_back_to_top_aria_renders_the_live_locale() -> None:
    back = _read(COMPONENTS / "layout" / "BackToTop.tsx")
    assert "aria-label={t.shell.backToTop}" in back
    en = _read(I18N / "en.ts")
    assert 'backToTop: "Back to top"' in en


# ---------------------------------------------------------------------------
# the react binding compiles the shape (static evidence)


def test_the_binding_is_typed_over_the_settings_store() -> None:
    index = _read(I18N / "index.ts")
    assert "export function useTranslation()" in index
    assert "settings.language" in index, "the locale must read the settings store"
    assert "DICTIONARIES[locale]" in index
    # the compile-time shape contract: fa is typed as the widened
    # English shape (Widen), so key drift fails the build
    en = _read(I18N / "en.ts")
    assert "type Widen<T>" in en and "export type Dictionary = Widen<typeof en>" in en


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 2 — the workflow chrome + the section search


def test_the_workflow_shell_renders_the_dictionary_chrome() -> None:
    """The shell's own vocabulary comes from the workflowChrome branch:
    Overview/Open, the honest status labels, the aria names and the
    honesty note all render through the dictionary — a re-frozen
    English literal in the shell is a red test."""
    shell = _read(COMPONENTS / "workflow" / "WorkflowShell.tsx")
    assert 'from "@/services/i18n"' in shell, "the shell left the i18n binding"
    assert "t.workflowChrome" in shell, "the shell chrome left the dictionary"
    for key in (
        "chrome.overview",
        "chrome.open",
        "t.workflowChrome.statusTodo",
        "t.workflowChrome.statusInProgress",
        "t.workflowChrome.statusDone",
        "chrome.sectionsAria",
        "chrome.stagesAria",
        "chrome.showSectionsTitle",
        "chrome.goToStageAria",
        "chrome.stageRegionAria",
        "chrome.overviewRegionAria",
        "chrome.statusNote",
    ):
        assert key in shell, f"the shell lost the {key} lookup"
    # the module-level STATUS_LABELS table is gone — the vocabulary
    # moved into the dictionary (the fa branch proves the translation)
    assert "STATUS_LABELS" not in shell
    # the error state is its own component and carries its own binding
    assert "t.workflowChrome.errorRegionAria" in shell


def test_the_workflow_chrome_dictionary_branch_is_bilingual() -> None:
    """Both dictionaries carry the workflowChrome + sectionSearch
    branches with the SAME key inventory — the compile-time Widen
    contract plus this source-level check keeps the pair honest."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    keys = (
        "overview",
        "open",
        "statusTodo",
        "statusInProgress",
        "statusDone",
        "sectionsAria",
        "stagesAria",
        "showSectionsTitle",
        "goToStageAria",
        "stageRegionAria",
        "overviewRegionAria",
        "errorRegionAria",
        "statusNote",
    )
    for key in keys:
        assert f"{key}:" in en and f"{key}:" in fa, f"{key} drifted between locales"
    # the English literals stay byte-identical to the pre-lane chrome
    assert 'overview: "Overview"' in en
    assert 'open: "Open"' in en
    assert 'statusTodo: "not started"' in en
    assert 'statusInProgress: "in progress"' in en
    assert 'statusDone: "done"' in en
    # the Persian branch is a REAL translation (spot the lexical tokens,
    # not just any non-empty string) and keeps the mixed-script rule
    assert 'overview: "نمای کلی"' in fa
    assert 'open: "باز کردن"' in fa
    assert 'statusTodo: "شروع نشده"' in fa
    assert 'statusInProgress: "در حال اجرا"' in fa
    assert 'statusDone: "انجام شد"' in fa


def test_the_section_search_renders_the_dictionary_strings() -> None:
    """The REQ-10 surface goes bilingual WITHOUT translating the
    matching index: the search still matches the registry's English
    vocabulary (machine data), the rendered strings come from the
    sectionSearch branch, and the group header resolves the live
    locale's workspace label from the dictionaries."""
    search = _read(COMPONENTS / "workflow" / "WorkflowSectionSearch.tsx")
    assert 'from "@/services/i18n"' in search, "the search left the i18n binding"
    assert "t.sectionSearch" in search, "the search strings left the dictionary"
    for key in (
        "strings.inputAria",
        "strings.placeholder",
        "strings.resultsAria",
        "strings.openWorkflowAria",
        "strings.openSectionAria",
        "strings.wholeWorkflow",
        "strings.stageSubsection",
        "strings.noResultsAria",
        "strings.noResults",
        "strings.censusHint",
    ):
        assert key in search, f"the search lost the {key} lookup"
    # the group header resolves the live locale's label — not the
    # index's English displayName
    assert "t.workspaces[group.workflowId].label" in search
    assert "{group.workflowLabel}" not in search
    # the two-argument template fill exists and the search is its
    # consumer (the "go to {0} — {1}" aria name)
    index = _read(I18N / "index.ts")
    assert "export function fmt2(" in index
    assert "fmt2(" in search


def test_the_flight2_surfaces_keep_logical_css_properties() -> None:
    """The shell's section menu and the search panel float: they anchor
    to the inline start/end and read the inline start — RTL mirrors
    instead of clipping (the flight-1 rule extended to the two new
    surfaces)."""
    shell = _read(COMPONENTS / "workflow" / "WorkflowShell.tsx")
    search = _read(COMPONENTS / "workflow" / "WorkflowSectionSearch.tsx")
    assert "start-0" in shell, "the section menu lost the logical start anchor"
    assert "left-0" not in shell, "the section menu froze a physical edge"
    assert "text-start" in shell
    assert "text-left" not in shell
    assert "end-0" in search, "the search panel lost the logical end anchor"
    assert "right-0" not in search, "the search panel froze a physical edge"
    assert "text-start" in search
    assert "text-left" not in search


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 2 — the validation-codes lane (the cut-off
# session's carriers, kept and finished per the completion precedent)


def test_the_store_carries_the_machine_codes_contract() -> None:
    """The verdict carries stable machine codes parallel to the English
    machine strings by index; the codes live in a public vocabulary
    table typed into the push signature — a typo'd code fails the
    build, not the panel."""
    store = _read(SETTINGS / "store.ts")
    types_src = _read(SETTINGS / "types.ts")
    assert "SETTINGS_ERROR_CODES" in types_src, "the vocabulary table left the schema types"
    for code in (
        "root-object",
        "unknown-key",
        "schema-version",
        "language-enum",
        "theme-enum",
        "density-enum",
        "group-object",
        "unknown-group-key",
        "charts-colorblindSafe-type",
        "charts-format-enum",
        "notifications-toasts-type",
        "parallelism-range",
        "interval-range",
        "monitor-visible-type",
    ):
        assert f'"{code}"' in types_src, f"the vocabulary lost {code}"
    assert "readonly codes" in store, "the verdict lost the codes lane"
    assert "const push = (code: SettingsErrorCode" in store, (
        "the push signature lost the vocabulary typing"
    )
    assert "SETTINGS_VALIDATION_RANGES" in store, (
        "the range constants left the contract (the dictionaries must "
        "never re-hard-code the numbers)"
    )


def test_the_panel_maps_codes_onto_the_live_locale() -> None:
    """The panel renders the localized message per code with the
    English fallback — an unknown code can never render a blank."""
    panel = _read(COMPONENTS / "settings" / "SettingsPanel.tsx")
    assert "export function localizeSettingError" in panel
    assert "t.settingsErrors" in panel, "the panel left the error dictionary"
    assert "SETTINGS_VALIDATION_RANGES" in panel, "the range codes lost the contract constants"
    assert 'if (template === undefined)' in panel, (
        "the unknown-code fallback (the English machine string) is the "
        "never-blank contract"
    )


def test_the_settings_errors_branch_is_bilingual() -> None:
    """Both dictionaries carry the settingsErrors branch over the SAME
    14-code inventory; the English values mirror the store's machine
    strings verbatim; the Persian values are real translations with
    the machine tokens untouched."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    codes = (
        "root-object",
        "unknown-key",
        "schema-version",
        "language-enum",
        "theme-enum",
        "density-enum",
        "group-object",
        "unknown-group-key",
        "charts-colorblindSafe-type",
        "charts-format-enum",
        "notifications-toasts-type",
        "parallelism-range",
        "interval-range",
        "monitor-visible-type",
    )
    for code in codes:
        assert f'"{code}":' in en and f'"{code}":' in fa, f"{code} drifted between locales"
    # the compile-time coverage guard pins the branch over the type
    assert "_errorCodeCoverage: Record<SettingsErrorCode, string>" in en
    # the English machine strings stay verbatim (the twins pin the
    # store's phrases; the dictionary mirrors them)
    assert '"settings must be an object"' in en
    assert '"schemaVersion must be 1"' in en
    # the Persian branch is a real translation, machine tokens Latin
    assert "باید یک شیء باشد" in fa
    assert "schemaVersion باید 1 باشد" in fa


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 3 — the startup surface


def test_the_startup_gate_renders_the_dictionary_chrome() -> None:
    """The boot gate's chrome — the D-3 honest headlines, the connecting
    prose, the retry action, the ready diagnostic and the WS banner —
    renders through the startup branch; the brand wordmark and the
    stage/cause machine ids stay untranslated."""
    gate = _read(SRC / "app" / "StartupGate.tsx")
    assert 'from "@/services/i18n"' in gate, "the gate left the i18n binding"
    for key in (
        "t.startup.headlineAuth",
        "t.startup.headlineNetwork",
        "t.startup.headlineUnhealthy",
        "t.startup.headlineDefault",
        "t.startup.startingTitle",
        "t.startup.startingProse",
        "t.startup.startingStatus",
        "t.startup.stageCause",
        "t.startup.retry",
        "t.startup.readySr",
        "t.startup.wsConnecting",
        "t.startup.wsReconnecting",
        "t.startup.wsClosedReason",
        "t.startup.wsClosed",
    ):
        assert key in gate, f"the gate lost the {key} lookup"
    # the machine data never translated: the wordmark literal stays,
    # the machine ids flow through the template untouched
    assert "PharmaML Studio" in gate, "the brand wordmark left the component"
    assert 'return "The backend rejected' not in gate, (
        "a frozen English headline returned to the switch"
    )


def test_the_startup_branch_is_bilingual() -> None:
    """Both dictionaries carry the startup branch over the same key
    inventory; the English values are the pre-lane literals; the
    Persian is a real translation with the machine tokens (sidecar,
    REST) Latin."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    keys = (
        "headlineAuth",
        "headlineNetwork",
        "headlineUnhealthy",
        "headlineDefault",
        "startingTitle",
        "startingProse",
        "startingStatus",
        "stageCause",
        "retry",
        "readySr",
        "wsConnecting",
        "wsReconnecting",
        "wsClosedReason",
        "wsClosed",
    )
    for key in keys:
        assert f"{key}:" in en and f"{key}:" in fa, f"{key} drifted between locales"
    assert 'startingTitle: "Starting the local scientific backend"' in en
    assert 'headlineDefault: "The backend did not start"' in en
    assert 'startingTitle: "راه‌اندازیِ پس‌زمینهٔ علمیِ محلی"' in fa
    assert 'headlineDefault: "پس‌زمینه شروع نشد"' in fa


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 4 — the page-registry stage vocabulary: the
# ten pages' own STAGES registries ride the live locale. The shell
# resolves the dictionary by the STABLE ids with the registry's own
# entry as the fallback; the English dictionary values are byte-identical
# to the registries (the r480 extractor generated them mechanically —
# this guard re-proves it source-level); the Persian branch is a real
# translation under the flight-1 rules.
STAGE_STRING = r'"(?:[^"\\]|\\.)*"'
PAGE_STAGES: tuple[tuple[str, str], ...] = (
    ("introduction", "introduction/IntroductionPage.tsx"),
    ("datasets", "datasets/DatasetsPage.tsx"),
    ("machine-learning", "ml/MLPage.tsx"),
    ("deep-learning", "dl/DLPage.tsx"),
    ("generative-ai", "generative/GenerativePage.tsx"),
    ("molecular-docking", "docking/DockingPage.tsx"),
    ("pkpd", "pkpd/PKPDPage.tsx"),
    ("molecular-dynamics", "md/MDPage.tsx"),
    ("bacteriology-amr", "bacteriology/BacteriologyPage.tsx"),
    ("visualization", "visualization/VisualizationPage.tsx"),
)


def _page_stages(rel: str) -> list[tuple[str, str, str]]:
    """Extract (id, label, description) from one page's STAGES array."""
    import json
    import re

    src = _read(SRC / "features" / rel)
    m = re.search(
        r"const [A-Z_]+_STAGES: readonly WorkflowStageDef\[\] = \[(.*?)^\];",
        src,
        re.DOTALL | re.MULTILINE,
    )
    assert m, f"no STAGES registry found in {rel}"
    out: list[tuple[str, str, str]] = []
    for block in re.finditer(r"\{([^{}]*)\}", m.group(1)):
        inner = block.group(1)
        if not re.search(r"\bid:\s*" + STAGE_STRING, inner):
            continue
        sid = json.loads(re.search(r"\bid:\s*(" + STAGE_STRING + ")", inner).group(1))
        label = json.loads(re.search(r"\blabel:\s*(" + STAGE_STRING + ")", inner).group(1))
        d_at = inner.index("description:")
        parts = re.findall(STAGE_STRING, inner[d_at:])
        description = "".join(json.loads(p) for p in parts)
        out.append((sid, label, description))
    return out


def _dictionary_stage_branch(path: Path) -> dict[str, dict[str, dict[str, str]]]:
    """Parse the stageVocabulary branch out of a dictionary source."""
    import json
    import re

    src = _read(path)
    m = re.search(r"stageVocabulary: \{\n(.*?)\n  \},\n", src, re.DOTALL)
    assert m, f"no stageVocabulary branch in {path.name}"
    branch: dict[str, dict[str, dict[str, str]]] = {}
    current: str | None = None
    for line in m.group(1).splitlines():
        ws = re.match(r"\s{4}([a-z-]+|\S+):\s*\{", line)
        if ws:
            current = json.loads(ws.group(1)) if ws.group(1).startswith('"') else ws.group(1)
            branch[current] = {}
            continue
        entry = re.match(
            r'\s{6}"([^"]+)": \{ label: (".*?"), description: (".*?") \},$', line
        )
        if entry and current is not None:
            branch[current][entry.group(1)] = {
                "label": json.loads(entry.group(2)),
                "description": json.loads(entry.group(3)),
            }
    return branch


def test_the_shell_resolves_the_stage_vocabulary_dictionary() -> None:
    """The shell renders every stage through the dictionary lookup:
    the import carries ``stageVocabularyFor``, the resolver falls back
    to the registry's own entry, and the four render sites (the
    section menu, the rail, the overview cards, the active heading)
    consume the resolved strings — a re-frozen ``stage.label`` render
    is a red test."""
    shell = _read(COMPONENTS / "workflow" / "WorkflowShell.tsx")
    assert "stageVocabularyFor" in shell, "the shell lost the stage lookup import"
    assert "stageVocabularyFor(locale, workflowId, stage.id)" in shell
    assert "?? stage" in shell, "the registry fallback left the resolver"
    for site in ("stageStrings.label", "stageStrings.description"):
        assert site in shell, f"the shell lost a {site} render site"
    assert "resolveStage" in shell
    assert "{stage.label}" not in shell, "a stage label re-froze off the dictionary"
    assert "{stage.description}" not in shell, "a stage description re-froze off the dictionary"
    index = _read(I18N / "index.ts")
    assert "export function stageVocabularyFor(" in index
    assert "?? null" in index, "the defensive null contract left the accessor"


def test_the_stage_vocabulary_branch_is_bilingual() -> None:
    """Both dictionaries carry the stageVocabulary branch over the ten
    workspace keys with the same per-workspace stage-id inventory; the
    Persian branch carries real Persian (not copies of English)."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    assert "stageVocabulary: {" in en and "stageVocabulary: {" in fa
    en_branch = _dictionary_stage_branch(I18N / "en.ts")
    fa_branch = _dictionary_stage_branch(I18N / "fa.ts")
    assert set(en_branch) == set(fa_branch) == {ws for ws, _ in PAGE_STAGES}
    total = 0
    for ws, entries in en_branch.items():
        assert set(entries) == set(fa_branch[ws]), f"{ws} stage ids drifted between locales"
        total += len(entries)
        for sid, entry in entries.items():
            persian = fa_branch[ws][sid]
            assert any("\u0600" <= ch <= "\u06FF" for ch in persian["label"]), (ws, sid)
            assert any("\u0600" <= ch <= "\u06FF" for ch in persian["description"]), (ws, sid)
            assert persian["description"] != entry["description"], (ws, sid)
    assert total >= 100, f"the stage coverage is not whole ({total} entries)"
    # the mixed-script rule: canonical Latin tokens stay Latin in the
    # Persian stage surface
    assert "GNN" in fa_branch["deep-learning"]["graph-neural-network"]["label"]
    assert "SELFIES" in fa_branch["generative-ai"]["selfies-robustness"]["label"]
    assert "AST/MIC" in fa_branch["bacteriology-amr"]["ast"]["description"]


def test_the_stage_vocabulary_matches_the_page_registries() -> None:
    """The parity twin: every stage of every page's STAGES registry
    carries a dictionary entry with the BYTE-IDENTICAL English label
    and description, over exactly the same id set — the dictionary can
    never drift from the registries the pages render."""
    en_branch = _dictionary_stage_branch(I18N / "en.ts")
    for ws, rel in PAGE_STAGES:
        stages = _page_stages(rel)
        assert stages, f"no stages extracted from {rel}"
        assert set(en_branch.get(ws, {})) == {s[0] for s in stages}, (
            f"{ws}: the dictionary id set drifted from the page registry"
        )
        for sid, label, description in stages:
            entry = en_branch[ws][sid]
            assert entry["label"] == label, f"{ws}.{sid}: label drifted"
            assert entry["description"] == description, f"{ws}.{sid}: description drifted"
    total = sum(len(v) for v in en_branch.values())
    assert total == sum(len(_page_stages(rel)) for _, rel in PAGE_STAGES)


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 5 — the definitions-registry introductions: the
# overview's ~five-line introductions ride the live locale through the
# new workflowIntroductions dictionary branch, with the definitions
# registry's own array as the fallback (the r459 defensive rule). The
# English values are byte-identical to the registry (the r481
# extractor generated them mechanically — the guard re-proves it
# source-level); the Persian is a real translation under the flight-1
# rules with the line count itself pinned.
DEF_ORDER = (
    "introduction",
    "datasets",
    "machine-learning",
    "deep-learning",
    "generative-ai",
    "molecular-docking",
    "pkpd",
    "molecular-dynamics",
    "bacteriology-amr",
    "visualization",
)


def _registry_introductions() -> dict[str, list[str]]:
    """Extract the ten introduction arrays from definitions.ts."""
    import json
    import re

    src = _read(SRC / "features" / "workflows" / "definitions.ts")
    out: dict[str, list[str]] = {}
    for wid in DEF_ORDER:
        m = re.search(
            r'id: "' + re.escape(wid) + r'".*?introduction: \[(.*?)\],\n',
            src,
            re.DOTALL,
        )
        assert m, f"no introduction for {wid}"
        out[wid] = [json.loads(x) for x in re.findall(STAGE_STRING, m.group(1))]
    return out


def _dictionary_intro_branch(path: Path) -> dict[str, list[str]]:
    """Parse the workflowIntroductions branch out of a dictionary."""
    import json
    import re

    src = _read(path)
    m = re.search(r"workflowIntroductions: \{\n(.*?)\n  \},\n", src, re.DOTALL)
    assert m, f"no workflowIntroductions branch in {path.name}"
    branch: dict[str, list[str]] = {}
    current: str | None = None
    for line in m.group(1).splitlines():
        ws = re.match(r'\s{4}(?:"([a-z-]+)"|([a-z-]+)): \[$', line)
        if ws:
            current = ws.group(1) or ws.group(2)
            branch[current] = []
            continue
        entry = re.match(r'\s{6}"(.*)",$', line)
        if entry and current is not None:
            branch[current].append(json.loads('"' + entry.group(1) + '"'))
    return branch


def test_the_shell_resolves_the_introduction_dictionary() -> None:
    """The shell's overview introduction resolves the live locale's
    dictionary lines FIRST with the definitions registry's own array
    as the fallback — a re-frozen registry-only lookup is a red test."""
    shell = _read(COMPONENTS / "workflow" / "WorkflowShell.tsx")
    assert "workflowIntroductionFor" in shell, "the shell lost the intro lookup"
    assert "workflowIntroductionFor(locale, workflowId)" in shell
    assert "WORKFLOW_DEFINITIONS.find" in shell, "the registry fallback left the shell"
    index = _read(I18N / "index.ts")
    assert "export function workflowIntroductionFor(" in index
    assert "?? null" in index, "the defensive null contract left the accessor"


def test_the_workflow_introductions_branch_is_bilingual() -> None:
    """Both dictionaries carry the workflowIntroductions branch over
    the ten workspace keys with the SAME per-workspace line counts
    (the tuple length is the compile-time contract; this is the
    runtime re-proof) and the Persian lines are real translations."""
    en_branch = _dictionary_intro_branch(I18N / "en.ts")
    fa_branch = _dictionary_intro_branch(I18N / "fa.ts")
    assert set(en_branch) == set(fa_branch) == set(DEF_ORDER)
    total = 0
    for wid in DEF_ORDER:
        assert len(en_branch[wid]) == len(fa_branch[wid]) == 5, wid
        total += len(en_branch[wid])
        for line in fa_branch[wid]:
            assert any("\u0600" <= ch <= "\u06FF" for ch in line), (wid, line[:40])
        # the honest limitation line is the last, in both locales
        assert en_branch[wid][4].startswith("Limitation:"), wid
        assert fa_branch[wid][4].startswith("محدودیت:"), wid
    assert total == 50
    # the mixed-script rule: canonical Latin tokens stay Latin
    assert "PK/PD" in fa_branch["pkpd"][0]
    assert "AST/MIC" in fa_branch["bacteriology-amr"][0]
    assert "S/I/R" in fa_branch["bacteriology-amr"][1]


def test_the_introductions_match_the_definitions_registry() -> None:
    """The parity twin: every workflow's dictionary introduction is
    byte-identical, line by line, to the definitions registry's own
    array — the dictionary can never drift from the registry the
    overview renders."""
    registry = _registry_introductions()
    en_branch = _dictionary_intro_branch(I18N / "en.ts")
    assert set(en_branch) == set(registry)
    for wid in DEF_ORDER:
        assert en_branch[wid] == registry[wid], (
            f"{wid}: the dictionary introduction drifted from the registry"
        )


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 6 — the App-shell chrome: the shell-level
# surfaces (the header tagline, the job-completion toast lane, the
# floating resource monitor's own chrome) ride the live locale; the
# machine values (the brand wordmark, the job ids, the numbers, the
# backend name/version) never translate.
APP = SRC / "app" / "App.tsx"
TOASTS = SRC / "components" / "settings" / "JobCompletionToasts.tsx"
MONITOR = SRC / "components" / "system" / "ResourceMonitor.tsx"


def test_the_app_shell_consumes_the_dictionary() -> None:
    """The three shell surfaces render through the dictionary: the
    App header's tagline, the toast template + kind labels through
    fmt2, and the monitor's chrome lookups — a re-frozen English
    literal in any of them is a red test."""
    app = _read(APP)
    assert "useTranslation" in app, "the App shell left the i18n binding"
    assert "t.appShell.tagline" in app, "the tagline left the dictionary"
    toasts = _read(TOASTS)
    assert "fmt2" in toasts, "the toast template left the positional fill"
    assert "t.appShell.jobToast" in toasts
    assert "KIND_LABEL_KEY" in toasts, "the kind labels left the dictionary"
    monitor = _read(MONITOR)
    assert "t.resourceMonitor" in monitor, "the monitor chrome left the dictionary"
    for key in (
        "monitor.panelAria",
        "monitor.moveAria",
        "monitor.toggleAria",
        "monitor.closeAria",
        "monitor.resizeAria",
        "monitor.compactAria",
        "monitor.fetching",
        "monitor.systemSection",
        "monitor.applicationSection",
    ):
        assert key in monitor, f"the monitor lost the {key} lookup"
    # the row/meter labels resolve the dictionary (spot the lookups)
    for key in ("rows.cpuCores", "rows.backend", "rows.jobsActive", "rows.gpuTemp"):
        assert key in monitor, f"the monitor lost the {key} lookup"


def test_the_app_shell_branches_are_bilingual() -> None:
    """Both dictionaries carry the appShell + resourceMonitor branches
    over the same key inventory; the English values are the pre-flight
    component literals verbatim; the Persian is a real translation
    with the canonical acronyms kept Latin."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    for src in (en, fa):
        assert "appShell: {" in src and "resourceMonitor: {" in src
    keys = (
        "tagline",
        "jobToast",
        "jobCompleted",
        "jobFailed",
        "jobCancelled",
    )
    for key in keys:
        assert f"{key}:" in en and f"{key}:" in fa, f"{key} drifted between locales"
    assert 'tagline: "Offline computational pharmacy workbench"' in en
    assert 'jobToast: "Job {0} {1}"' in en
    assert 'jobCompleted: "completed"' in en
    # the monitor branch inventory
    monitor_keys = (
        "panelAria",
        "moveAria",
        "resizeAria",
        "toggleAria",
        "closeAria",
        "compactAria",
        "compactJobs",
        "fetching",
        "healthyTitle",
        "failingTitle",
        "systemSection",
        "applicationSection",
        "cpuCores",
        "cpuUtilization",
        "loadAverage",
        "memoryUsedTotal",
        "memoryUsage",
        "memoryAvailable",
        "swapUsedTotal",
        "swapUsage",
        "diskUsedTotal",
        "diskUsage",
        "diskFree",
        "backend",
        "pid",
        "processCpu",
        "memoryRss",
        "threads",
        "jobsActive",
        "gpuMemory",
        "gpuTemp",
        "driver",
        "power",
    )
    for key in monitor_keys:
        assert f"{key}:" in en, f"en lost the {key} entry"
        assert f"{key}:" in fa, f"fa lost the {key} entry"
    assert 'panelAria: "Resource monitor"' in en
    assert 'systemSection: "System — host"' in en
    assert 'fetching: "fetching the first snapshot…"' in en
    assert 'jobsActive: "Jobs (active)"' in en
    # the Persian branch is real with the template placeholders intact
    assert 'tagline: "میزکارِ محاسباتیِ برون‌خطِ داروسازی"' in fa
    assert 'jobToast: "کار {0} {1}"' in fa
    assert 'panelAria: "پایشگرِ منابع"' in fa
    # the mixed-script rule: the canonical acronyms stay Latin
    assert 'pid: "PID"' in fa
    assert "CPU" in fa and "GPU" in fa


def test_the_app_shell_keeps_the_machine_data_machine() -> None:
    """The machine-data rule: the brand wordmark stays the component
    literal (never translated — the r479 wordmark rule), and the
    monitor's VALUE renderers stay machine (the numbers, the backend
    name/version, the snapshot source) — only the chrome localized."""
    app = _read(APP)
    assert "PharmaML Studio" in app, "the wordmark left the component literal"
    assert "Offline computational pharmacy workbench" not in app, (
        "the tagline re-froze off the dictionary"
    )
    monitor = _read(MONITOR)
    assert 'aria-label="Resource monitor"' not in monitor, (
        "the panel aria re-froze off the dictionary"
    )
    assert "backend live" not in monitor, "the health tooltip re-froze"
    # the machine values keep rendering from the snapshot
    assert "{snapshot.source}" in monitor or "snapshot.source" in monitor
    assert "snapshot.backend.version" in monitor


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 7 — the page chrome: the shell title/purpose
# wiring + the boundary-notice lane. The ten pages' own header literals
# (the h1 title, the one-line purpose, the optional boundary notice)
# ride the live locale through the pageChrome dictionary branch, keyed
# by the stable workspace id, with the page's own props as the fallback
# (the r459 defensive rule). The English values are byte-identical to
# the pages' WorkflowShell prop literals (the r483 extractor generated
# them mechanically — the parity guard re-proves it source-level); the
# Persian is a real translation under the flight-1 rules with the
# titles equal to the workspace registry labels.
SHELL = COMPONENTS / "workflow" / "WorkflowShell.tsx"


def _page_chrome_triples() -> dict[str, dict[str, str]]:
    """Extract the (title, purpose, boundaryNotice) prop literals each
    page hands its WorkflowShell — the parity source of truth."""
    import json
    import re

    out: dict[str, dict[str, str]] = {}
    for wid, rel in PAGE_STAGES:
        src = _read(SRC / "features" / rel)
        m = re.search(r"<WorkflowShell\b", src)
        assert m, f"no WorkflowShell in {rel}"
        block = src[m.start() : m.start() + 4000]
        got: dict[str, str] = {}
        for prop in ("workflowId", "title", "purpose", "boundaryNotice"):
            pm = re.search(r"\b" + prop + r"=" + STAGE_STRING, block)
            assert pm, f"no {prop} prop in {rel}"
            got[prop] = json.loads(pm.group(0).split("=", 1)[1])
        assert got["workflowId"] == wid, (wid, got["workflowId"])
        out[wid] = {
            "title": got["title"],
            "purpose": got["purpose"],
            "boundaryNotice": got["boundaryNotice"],
        }
    return out


def _dictionary_page_chrome(path: Path) -> dict[str, dict[str, str]]:
    """Parse the pageChrome branch out of a dictionary source."""
    import json
    import re

    src = _read(path)
    m = re.search(r"pageChrome: \{\n(.*?)\n  \},\n", src, re.DOTALL)
    assert m, f"no pageChrome branch in {path.name}"
    branch: dict[str, dict[str, str]] = {}
    current: str | None = None
    for line in m.group(1).splitlines():
        ws = re.match(r'\s{4}(?:"([a-z-]+)"|([a-z-]+)): \{$', line)
        if ws:
            current = ws.group(1) or ws.group(2)
            branch[current] = {}
            continue
        entry = re.match(r'\s{6}(title|purpose|boundaryNotice): ("(.*)"),$', line)
        if entry and current is not None:
            branch[current][entry.group(1)] = json.loads(entry.group(2))
    return branch


def test_the_shell_resolves_the_page_chrome_dictionary() -> None:
    """The shell renders the header trio through the dictionary lookup:
    the import carries ``pageChromeFor``, the resolver falls back to the
    page's own props (never a blank, never a re-frozen literal), and the
    h1/purpose/banner render sites all read the resolved strings."""
    shell = _read(SHELL)
    assert "pageChromeFor" in shell, "the shell lost the pageChrome lookup"
    assert "pageChromeFor(locale, workflowId)" in shell
    assert "pageStrings.title" in shell, "the h1 title render left the lookup"
    assert "pageStrings.purpose" in shell, "the purpose render left the lookup"
    assert "pageStrings.boundaryNotice" in shell, "the boundary render left the lookup"
    # the r459 defensive fallback keeps the page's own props
    assert "boundaryNotice ?? null" in shell, "the prop fallback left the resolver"
    index = _read(I18N / "index.ts")
    assert "export function pageChromeFor(" in index
    assert "?? null" in index, "the defensive null contract left the accessor"


def test_the_page_chrome_branch_is_bilingual() -> None:
    """Both dictionaries carry the pageChrome branch over the ten
    workspace keys with the identical field inventory; the titles equal
    the workspace registry labels in both locales (one name per
    workspace across the interface); the Persian entries are real
    translations with the canonical Latin tokens kept Latin."""
    en_branch = _dictionary_page_chrome(I18N / "en.ts")
    fa_branch = _dictionary_page_chrome(I18N / "fa.ts")
    assert set(en_branch) == set(fa_branch) == set(DEF_ORDER)
    fields = ("title", "purpose", "boundaryNotice")
    for wid in DEF_ORDER:
        for field in fields:
            assert en_branch[wid][field], (wid, field)
            assert fa_branch[wid][field], (wid, field)
        # the prose fields are real Persian; a TITLE may be the pure
        # Latin token when the workspace's canonical label itself is
        # (pkpd — the mixed-script rule, the r479 wordmark class)
        for field in ("purpose", "boundaryNotice"):
            assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[wid][field]), (
                wid,
                field,
            )
    # the mixed-script rule: the canonical scientific tokens stay Latin
    assert fa_branch["pkpd"]["title"] == "PK/PD"
    assert "AST/MIC" in fa_branch["bacteriology-amr"]["purpose"]
    assert "EUCAST / CLSI / FDA" in fa_branch["bacteriology-amr"]["purpose"]
    assert "MDR/XDR/PDR" in fa_branch["bacteriology-amr"]["purpose"]
    assert "Wilson 95%" in fa_branch["bacteriology-amr"]["purpose"]
    assert "GNN/MPNN" in fa_branch["deep-learning"]["purpose"]
    assert "D-MPNN" in fa_branch["deep-learning"]["purpose"]
    assert "SELFIES" in fa_branch["generative-ai"]["purpose"]
    assert "GAN" in fa_branch["generative-ai"]["purpose"]
    assert "ADMET" in fa_branch["machine-learning"]["purpose"]
    assert "DTI" in fa_branch["machine-learning"]["purpose"]
    # the titles equal the workspace registry labels in both locales
    import json
    import re

    for name in ("en", "fa"):
        src = _read(I18N / f"{name}.ts")
        labels: dict[str, str] = {}
        for wid in DEF_ORDER:
            key = wid if re.fullmatch(r"[a-z]+", wid) else f'"{wid}"'
            m = re.search(r"\n    " + key + r": \{\n      label: (" + STAGE_STRING + r"),", src)
            assert m, f"{name}: no workspace label for {wid}"
            labels[wid] = json.loads(m.group(1))
        branch = en_branch if name == "en" else fa_branch
        for wid in DEF_ORDER:
            assert branch[wid]["title"] == labels[wid], (name, wid)


def test_the_page_chrome_matches_the_page_literals() -> None:
    """The parity twin: every workflow's dictionary entry is
    byte-identical, field by field, to the page's own WorkflowShell
    prop literals — the dictionary can never drift from the pages."""
    pages = _page_chrome_triples()
    en_branch = _dictionary_page_chrome(I18N / "en.ts")
    assert set(en_branch) == set(pages)
    for wid in DEF_ORDER:
        for field in ("title", "purpose", "boundaryNotice"):
            assert en_branch[wid][field] == pages[wid][field], (
                f"{wid}.{field}: the dictionary drifted from the page literal"
            )


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 8 — the system-ledger lane: the Introduction
# workspace's session-ledger cluster rides the live locale — the Job
# Center (the live cross-workspace job ledger), the audit-trail browser,
# and the startup-recovery notice. Every VALUE stays machine (the job
# ids, the states, the operations, the workspaces, the progress
# numbers, the timestamps, the event types, the subject ids, the table
# names); the English chrome values are the pre-flight literals
# verbatim (pinned here as the anchor); the Persian is a real
# translation with the machine routes kept Latin.
JOB_CENTER = COMPONENTS / "system" / "JobCenterCard.tsx"
AUDIT_TRAIL = COMPONENTS / "system" / "AuditTrailCard.tsx"
RECOVERY = COMPONENTS / "system" / "StartupRecoveryNotice.tsx"


def test_the_system_ledger_components_consume_the_dictionary() -> None:
    """The three components render their chrome through the
    ``systemLedger`` branch — a re-frozen English literal in any of
    them is a red test."""
    job_center = _read(JOB_CENTER)
    assert "useTranslation" in job_center, "the Job Center left the binding"
    assert "t.systemLedger.jobCenter" in job_center
    assert 'aria-label="Job Center"' not in job_center, "the section aria re-froze"
    assert '"The Job Center"' not in job_center, "the title re-froze"
    assert "fmt(strings.cancelBody, cancelPending.job_id)" in job_center, (
        "the machine id left the cancel-body template fill"
    )
    audit = _read(AUDIT_TRAIL)
    assert "useTranslation" in audit
    assert "t.systemLedger.auditTrail" in audit
    assert 'aria-label="Audit trail"' not in audit
    assert '"The audit trail"' not in audit
    recovery = _read(RECOVERY)
    assert "useTranslation" in recovery
    assert "t.systemLedger.startupRecovery" in recovery
    assert "last session recovered" not in recovery, "the recovered line re-froze"
    assert "the full recovery report" not in recovery, "the reveal label re-froze"


def test_the_system_ledger_branch_is_bilingual() -> None:
    """Both dictionaries carry the three branches with the identical
    key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is real with the machine
    routes and positional placeholders intact."""
    en = _read(I18N / "en.ts")
    fa = _read(I18N / "fa.ts")
    for src in (en, fa):
        for branch in ("jobCenter: {", "auditTrail: {", "startupRecovery: {"):
            assert "systemLedger: {" in src and branch in src, branch
    # the English frozen anchors (the pre-flight literals verbatim)
    assert 'title: "The Job Center"' in en
    assert 'cardTitle: "The session ledger"' in en
    assert 'countPlural: "{0} jobs in the current session."' in en
    assert 'empty: "No jobs this session yet — run a computation in any workspace and it lands here."' in en
    assert 'title: "The audit trail"' in en
    assert 'colWhen: "When"' in en and 'colDetail: "Detail"' in en
    assert 'tableAria: "Audit events ({0})"' in en
    assert 'recoveredTemplate: "last session recovered: {0}"' in en
    # the machine routes stay Latin inside the Persian prose; the
    # placeholders survive verbatim in both locales
    assert "POST /api/v1/jobs/{0}/cancel" in fa
    assert "{0}" in fa and "{1}" in fa
    for probe in ("systemLedger",):
        assert probe in fa
    # the Persian branch is real Persian
    fa_branch = _read(I18N / "fa.ts")
    assert "مرکز کارها" in fa_branch
    assert "ردِ ممیزی" in fa_branch
    assert "نشستِ پیشین بازیابی شد: {0}" in fa_branch


def test_the_system_ledger_placeholders_survive_both_locales() -> None:
    """The positional template family: every template key carries its
    {0}/{1} placeholder in BOTH locales — a placeholder dropped or
    renamed in the Persian translation is a red test (the machine
    values would never render into the Persian chrome)."""
    import json
    import re

    def branch(path: Path, name: str) -> dict[str, str]:
        src = _read(path)
        m = re.search(name + r": \{\n(.*?)\n    \},\n", src, re.DOTALL)
        assert m, f"no {name} branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{6}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    templates = (
        "countSingular",
        "countPlural",
        "startedTemplate",
        "idTemplate",
        "fetchResultAria",
        "cancelAria",
        "cancelTitle",
        "cancelBody",
        "acknowledged",
        "alreadyGone",
    )
    for name in templates:
        for path in (I18N / "en.ts", I18N / "fa.ts"):
            jc = branch(path, "jobCenter")
            assert "{0}" in jc[name], (path.name, name)
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        at = branch(path, "auditTrail")
        assert "{0}" in at["tableAria"], path.name
        sr = branch(path, "startupRecovery")
        for key in ("recoveredTemplate", "droppedSingular", "droppedPlural"):
            assert "{0}" in sr[key], (path.name, key)
    # the cancel title/body and the notices carry the second slot too
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        jc = branch(path, "jobCenter")
        assert "{1}" in jc["cancelTitle"], path.name
        assert "{1}" in jc["acknowledged"], path.name
        assert "{1}" in jc["alreadyGone"], path.name


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 9 — the capability-census lane: the Introduction
# workspace's live capability census card (the by-status summary, the
# honest-exceptions table, the r426 detail drill-down) rides the live
# locale. Every VALUE stays machine (the totals, the status names, the
# card counts, the capability ids, the names, the workspaces, the test
# files, the optional deps, the backend modules, the public API
# symbols, the engines); the English chrome values are the pre-flight
# literals verbatim (the frozen anchors); the Persian is a real
# translation with the machine route kept Latin.
CENSUS_CARD = COMPONENTS / "system" / "CapabilityCensusCard.tsx"


def test_the_capability_census_component_consumes_the_dictionary() -> None:
    """The card renders its chrome through the ``capabilityCensus``
    branch — a re-frozen English literal in the card is a red test."""
    src = _read(CENSUS_CARD)
    assert "useTranslation" in src, "the census card left the binding"
    assert "t.capabilityCensus" in src
    assert 'aria-label="Live capability census"' not in src, "the card aria re-froze"
    assert '"Live capability census"' not in src, "the title re-froze"
    assert "every row is integrated" not in src, "the all-integrated label re-froze"
    assert "no test references" not in src, "the no-tests label re-froze"
    assert "Reading the registry" not in src, "the reading line re-froze"
    assert "name a capability_id first" not in src, "the empty-id refusal re-froze"
    assert "fmt(strings.totalTemplate" in src, "the count template fill left the card"
    assert (
        "strings.exceptionsSingular" in src
        and "strings.exceptionsPlural" in src
    ), "the exceptions templates left the toggle"


def test_the_capability_census_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``capabilityCensus`` branch with the
    identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    real with the machine route and the canonical tokens kept Latin."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"capabilityCensus: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no capabilityCensus branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    en_branch = branch(I18N / "en.ts")
    fa_branch = branch(I18N / "fa.ts")
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) >= 20
    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "Live capability census"
    assert en_branch["totalTemplate"] == "{0} capabilities"
    assert en_branch["exceptionsAllIntegrated"] == "every row is integrated"
    assert en_branch["exceptionsPlural"] == (
        "the {0} rows not integrated (the honest exceptions)"
    )
    assert en_branch["colTests"] == "Tests & optional deps"
    assert en_branch["detailAction"] == "Read the detail lane"
    assert en_branch["detailEmptyId"] == (
        "name a capability_id first (the census rows above carry them)"
    )
    # the machine route stays Latin inside the Persian prose; the
    # machine example id stays Latin too
    assert "GET /api/v1/capabilities/{capability_id}" in fa_branch["detailRouteNote"]
    assert "ml.scaffold-split" in fa_branch["detailPlaceholder"]
    # the Persian branch is real Persian
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["title"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["description"])


def test_the_capability_census_placeholders_survive_both_locales() -> None:
    """The positional template family: the count and the exceptions
    templates carry their ``{0}`` placeholder in BOTH locales — a
    placeholder dropped in the Persian translation is a red test (the
    machine counts would never render into the Persian chrome)."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"capabilityCensus: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no capabilityCensus branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    for path in (I18N / "en.ts", I18N / "fa.ts"):
        census = branch(path)
        for key in ("totalTemplate", "exceptionsSingular", "exceptionsPlural"):
            assert "{0}" in census[key], (path.name, key)


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 10 — the design-directions lane: the
# Introduction workspace's design-directions evidence card (the three
# canvas-documented direction variants, the rationale, the principles,
# the data palettes + status roles + plot contract) rides the live
# locale. Every VALUE stays machine — the canvas's own extracted
# evidence (the direction card numbers/names, the state lines, the
# fonts, the descriptions, the assessments, the swatch hexes and
# labels, the rationale lines, the principles, the plot-contract
# lines, the status-role names) renders verbatim from the
# canvasTokens registry in BOTH locales; the English chrome values
# are the pre-flight literals verbatim (the frozen anchors); the
# Persian is a real translation with the machine tokens kept Latin.
DESIGN_CARD = SRC / "features" / "introduction" / "DesignDirectionsCard.tsx"


def test_the_design_directions_component_consumes_the_dictionary() -> None:
    """The card renders its chrome through the ``designDirections``
    branch — a re-frozen English literal in the card is a red test."""
    src = _read(DESIGN_CARD)
    assert "useTranslation" in src, "the design card left the binding"
    assert "t.designDirections" in src
    assert 'aria-label="Design directions"' not in src, "the section aria re-froze"
    assert '"The design canvas: three directions, one scientific foundation"' not in src
    assert '"The scientific plot contract"' not in src, "the plot title re-froze"
    assert "Documentation only" not in src, "the not-a-theme notice re-froze"
    assert 'label="Light"' not in src and 'label="Dark"' not in src
    assert 'label="light fg/bg"' not in src and 'label="dark fg/bg"' not in src
    # the render-site pins: every chrome render reads the dictionary
    # (the phrase "Why Mineral wins" survives ONLY inside the doc
    # comment's quoted rationale reference — never as a render site)
    assert src.count("Why Mineral wins") == 1, "the rationale title re-froze"
    for pin in (
        "{strings.sectionAria}",
        "{strings.title}",
        "{strings.description}",
        "{strings.selectedAria}",
        "{strings.swatchesAria}",
        "{strings.documentationOnly}",
        "{strings.whyTitle}",
        "{strings.palettesTitle}",
        "{strings.palettesNote}",
        "{strings.lightLabel}",
        "{strings.darkLabel}",
        "{strings.statusTitle}",
        "{strings.statusNote}",
        "{strings.lightFgBg}",
        "{strings.darkFgBg}",
        "{strings.plotTitle}",
    ):
        assert pin in src, f"the render site left the dictionary: {pin}"


def test_the_design_directions_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``designDirections`` branch with the
    identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    real with the machine tokens kept Latin."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"designDirections: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no designDirections branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    en_branch = branch(I18N / "en.ts")
    fa_branch = branch(I18N / "fa.ts")
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) >= 15
    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == (
        "The design canvas: three directions, one scientific foundation"
    )
    assert en_branch["whyTitle"] == "Why Mineral wins"
    assert en_branch["selectedAria"] == "selected direction"
    assert en_branch["lightLabel"] == "Light"
    assert en_branch["darkLabel"] == "Dark"
    assert en_branch["lightFgBg"] == "light fg/bg"
    assert en_branch["darkFgBg"] == "dark fg/bg"
    assert en_branch["documentationOnly"].startswith("Documentation only")
    # the machine tokens stay Latin inside the Persian prose
    assert "01/MINERAL" in fa_branch["description"]
    assert "chart/*" in fa_branch["palettesTitle"]
    assert "status/*" in fa_branch["statusTitle"]
    assert "fg/bg" in fa_branch["lightFgBg"]
    # the Persian branch is real Persian
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["title"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["description"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["palettesNote"])


def test_the_design_directions_evidence_stays_machine_in_the_component() -> None:
    """The canvas's own extracted evidence renders verbatim from the
    canvasTokens registry — the component keeps consuming the registry
    directly (never a re-worded, never a translated copy)."""
    src = _read(DESIGN_CARD)
    for registry in (
        "DESIGN_DIRECTIONS",
        "WHY_MINERAL_WINS",
        "DESIGN_PRINCIPLES",
        "SCIENTIFIC_PLOT_CONTRACT",
        "CANVAS_DATA_PALETTES",
        "CANVAS_STATUS_ROLES",
    ):
        assert registry in src, f"the card dropped the {registry} registry"
    assert "{direction.card}" in src and "{direction.state}" in src
    assert "{swatch.hex}" in src and "{swatch.label}" in src
    assert "{role.role}" in src
    # the swatch/fg-bg/palette hexes render machine (no re-worded copy)
    assert "direction.swatches.map" in src
    assert "CANVAS_DATA_PALETTES.light" in src and "CANVAS_DATA_PALETTES.dark" in src


# ---------------------------------------------------------------------------
# part27 Phase 6 flight 11 — the database-preferences lane: the
# Introduction workspace's durable user-preference manager (the list /
# write / delete / verify quartet's consumer) rides the live locale.
# Every VALUE stays machine — the preference keys, the JSON values, the
# updated_at timestamps, the route tokens; the English chrome values
# are the pre-flight literals verbatim (the frozen anchors); the
# Persian is a real translation with the machine route kept Latin and
# the positional placeholders surviving verbatim in both locales.
PREFERENCES_CARD = COMPONENTS / "system" / "DatabasePreferences.tsx"


def test_the_database_preferences_component_consumes_the_dictionary() -> None:
    """The card renders its chrome through the ``databasePreferences``
    branch — a re-frozen English literal in the card is a red test."""
    src = _read(PREFERENCES_CARD)
    assert "useTranslation" in src, "the preferences card left the binding"
    assert "t.databasePreferences" in src
    assert 'aria-label="Studio preferences"' not in src, "the section aria re-froze"
    assert '"The durable preference store"' not in src, "the title re-froze"
    assert '"The stored preferences"' not in src, "the card title re-froze"
    assert "the preference key must be" not in src, "the key-bound refusal re-froze"
    assert "the preference value must be strict JSON" not in src
    assert "Non-durable instance" not in src, "the ephemeral note re-froze"
    assert "This removes exactly this one row" not in src
    # the refusal errors ride the LIVE-locale closures (the strings deps)
    assert "setError(strings.keyBoundError)" in src
    assert "setError(strings.valueJsonError)" in src
    # the ephemeral note renders from the live dictionary at render time
    assert "strings.ephemeralNote" in src
    assert "ephemeral ? (" in src
    # the template fills at every render site
    for pin in (
        "fmt(strings.savedTemplate",
        "fmt(strings.deletedTemplate",
        "fmt(strings.goneTemplate",
        "fmt(strings.verifiedTemplate",
        "fmt3(strings.changedTemplate",
        "fmt(strings.deleteConfirmTitle",
        "strings.deleteConfirmMetaTemplate",
        "fmt(strings.verifyAriaTemplate",
        "fmt(strings.deleteAriaTemplate",
        "strings.countSingular",
        "strings.countPlural",
    ):
        assert pin in src, f"the template fill left the card: {pin}"


def test_the_database_preferences_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``databasePreferences`` branch with
    the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    real with the machine route and the example JSON kept Latin."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"databasePreferences: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no databasePreferences branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    en_branch = branch(I18N / "en.ts")
    fa_branch = branch(I18N / "fa.ts")
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) >= 25
    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "The durable preference store"
    assert en_branch["cardTitle"] == "The stored preferences"
    assert en_branch["countPlural"] == "{0} preferences in the durable store."
    assert en_branch["keyBoundError"] == (
        "the preference key must be 1–128 characters (the backend's own bound)"
    )
    assert en_branch["valueJsonError"] == (
        "the preference value must be strict JSON "
        "(a number, string, boolean, array or object)"
    )
    assert en_branch["deleteConfirmTitle"] == "Delete the preference “{0}”?"
    assert en_branch["ephemeralNote"] == (
        "Non-durable instance — the preference store is unavailable "
        "(the shipped host always runs durable)."
    )
    assert en_branch["deleteConfirmBody"] == (
        "This removes exactly this one row from the durable store. Every other "
        "preference, every dataset, model and job stays untouched — and the "
        "next backup bundle simply no longer carries this key."
    )
    # the machine route + the example JSON stay Latin inside the Persian
    assert "PUT /api/v1/database/preferences/{key}" in fa_branch["writeNote"]
    assert '{"units": "mg/L"}' in fa_branch["valuePlaceholder"]
    # the Persian branch is real Persian
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["title"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["description"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["deleteConfirmBody"])


def test_the_database_preferences_placeholders_survive_both_locales() -> None:
    """The positional template family: the count/aria/verdict/notice
    templates carry their {0}/{1}/{2} placeholders in BOTH locales — a
    placeholder dropped in the Persian translation is a red test (the
    machine keys and values would never render into the Persian
    chrome)."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"databasePreferences: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no databasePreferences branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    two_slot = (
        "countSingular",
        "countPlural",
        "verifyAriaTemplate",
        "deleteAriaTemplate",
        "verifiedTemplate",
        "goneTemplate",
        "deleteConfirmTitle",
        "savedTemplate",
        "deletedTemplate",
    )
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        prefs = branch(path)
        for key in two_slot:
            assert "{0}" in prefs[key], (path.name, key)
        assert "{0}" in prefs["changedTemplate"] and "{1}" in prefs["changedTemplate"]
        assert "{2}" in prefs["changedTemplate"], (path.name, "changedTemplate {2}")
        assert "{0}" in prefs["deleteConfirmMetaTemplate"]
        assert "{1}" in prefs["deleteConfirmMetaTemplate"], (
            path.name,
            "deleteConfirmMetaTemplate {1}",
        )


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 12 — the diagnostics lane): the §15.5
# diagnostics/recovery card, the LAST Introduction page-body surface

DIAGNOSTICS_CARD = COMPONENTS / "system" / "DiagnosticsCard.tsx"


def test_the_diagnostics_component_consumes_the_dictionary() -> None:
    """The card renders its chrome through the ``diagnostics`` branch
    — a re-frozen English literal in the card is a red test."""
    src = _read(DIAGNOSTICS_CARD)
    assert "useTranslation" in src, "the diagnostics card left the binding"
    assert "t.diagnostics" in src
    assert '"System Diagnostics & Recovery"' not in src, "the title re-froze"
    assert "The §15.5 surface:" not in src, "the description re-froze"
    assert "Diagnostics failed:" not in src, "the error prefix re-froze"
    assert "Loading the diagnostics snapshot" not in src, "the loading re-froze"
    assert "Do not delete user data" not in src, "the §15.5 guarantee re-froze"
    assert "Functional probes: " not in src, "the probes prefix re-froze"
    assert "user data preserved" not in src, "the cleanup chrome re-froze"
    assert "The dependency availability table" not in src, "the summary re-froze"
    assert "No failed jobs recorded" not in src, "the empty crash state re-froze"
    assert "Ephemeral session" not in src, "the ephemeral prefix re-froze"
    assert "unavailable (" not in src, "the unavailable row re-froze"
    # the lookup render sites (the chrome) and the template fills
    for pin in (
        "strings.title",
        "strings.description",
        "strings.refreshAria",
        "strings.backendWord",
        "strings.loading",
        "strings.failedPrefix",
        "strings.toolsTitle",
        "strings.functionalProbesPrefix",
        "strings.toolAbsent",
        "strings.storageTitle",
        "strings.diskFreeLabel",
        "strings.databaseLabel",
        "strings.vaultLabel",
        "strings.ephemeralPrefix",
        "strings.crashTitle",
        "strings.logsTitle",
        "strings.levelLabel",
        "strings.handlersLabel",
        "strings.handlersNone",
        "strings.recoveryTitle",
        "strings.persistedLabel",
        "strings.inSessionLabel",
        "strings.recoveryNone",
        "strings.recoveryIdle",
        "strings.cleanupButton",
        "strings.cleanupAria",
        "strings.cleanupGuarantee",
        "fmt(strings.noFailedTemplate",
        # the multiline fill (the r487 fmt2 lesson class) trued to the
        # bare lookup; the unavailable template rides the subcomponent
        # prop-passing site
        "strings.dependencyTableTemplate",
        "unavailableTemplate={strings.unavailableTemplate",
        "fmt(unavailableTemplate, error)",
        "strings.cleanupNoteSingular",
        "strings.cleanupNotePlural",
    ):
        assert pin in src, f"the dictionary lookup left the card: {pin}"


def test_the_diagnostics_branch_is_bilingual() -> None:
    """Both dictionaries carry the top-level ``diagnostics`` branch
    with the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    real with the §15.5 guarantee quote kept VERBATIM (the
    requirements' own English sentence, never translated)."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        # the anchored form: a NESTED ``diagnostics`` branch already
        # lives inside ``settings`` — the 2-space anchor selects the
        # TOP-LEVEL flight-12 branch only
        m = re.search(r"\n  diagnostics: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no top-level diagnostics branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    en_branch = branch(I18N / "en.ts")
    fa_branch = branch(I18N / "fa.ts")
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) >= 30
    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "System Diagnostics & Recovery"
    assert en_branch["functionalProbesPrefix"] == "Functional probes: "
    assert en_branch["dependencyTableTemplate"] == (
        "The dependency availability table ({0} probes)"
    )
    assert en_branch["unavailableTemplate"] == "unavailable ({0})"
    assert en_branch["noFailedTemplate"] == "No failed jobs recorded ({0})."
    assert en_branch["ephemeralPrefix"] == "Ephemeral session — "
    assert en_branch["cleanupNoteSingular"] == (
        "Cleared {0} cached sample stat — user data preserved."
    )
    assert en_branch["cleanupNotePlural"] == (
        "Cleared {0} cached sample stats — user data preserved."
    )
    assert en_branch["cleanupAria"] == "Clear the derived cache (user data preserved)"
    assert en_branch["cleanupGuarantee"].startswith(
        '§15.5: "Do not delete user data during diagnostic or cleanup operations."'
    )
    # the §15.5 guarantee quote stays VERBATIM inside the Persian prose
    assert "Do not delete user data during diagnostic or cleanup operations." in (
        fa_branch["cleanupGuarantee"]
    )
    # the Persian branch is real Persian
    for key in ("title", "description", "toolsTitle", "storageTitle", "crashTitle"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_diagnostics_placeholders_survive_both_locales() -> None:
    """The positional template family: the dependency-table summary,
    the unavailable row, the empty crash state and the cleanup notes
    carry their {0} placeholder in BOTH locales — a placeholder
    dropped in the Persian translation is a red test (the machine
    counts and errors would never render into the Persian chrome)."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"\n  diagnostics: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no top-level diagnostics branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    one_slot = (
        "dependencyTableTemplate",
        "unavailableTemplate",
        "noFailedTemplate",
        "cleanupNoteSingular",
        "cleanupNotePlural",
    )
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        diag = branch(path)
        for key in one_slot:
            assert "{0}" in diag[key], (path.name, key)


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 13 — the Datasets page-body's Import stage lane):
# the FIRST of the nine workflow pages' bodies

DATASETS_PAGE = SRC / "features" / "datasets" / "DatasetsPage.tsx"


def test_the_datasets_import_component_consumes_the_dictionary() -> None:
    """The page renders its Import-stage chrome and its shared
    upload-flow machinery through the ``datasetsImport`` branch — a
    re-frozen English literal in the page is a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsImport" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved into the dictionary — the three OTHER JobRunCard result
    # labels stay page literals until their own lanes land)
    assert "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file" not in src, (
        "the file label re-froze"
    )
    assert '"Target column"' not in src, "the target label re-froze"
    assert '"Task override"' not in src, "the task label re-froze"
    assert 'placeholder="auto-detect"' not in src, "the target placeholder re-froze"
    assert 'placeholder="inferred"' not in src, "the task placeholder re-froze"
    assert '"Uploading…"' not in src, "the busy chrome re-froze"
    assert '"Tracking job…"' not in src, "the tracking line re-froze"
    assert '"Request failed:"' not in src, "the error prefix re-froze"
    assert '"queued"' not in src, "the queued fallback re-froze"
    # the result label survived exactly once — inside the upload
    # handler's own doc comment (the r486 comment-collision class:
    # the count-based pin, the frozen anchor lives in the dictionary)
    assert src.count("the registered dataset view") == 1, (
        "the result label re-froze outside the doc comment"
    )
    assert "The complete sequential workflow" not in src, "the orientation re-froze"
    assert "The upload parses through the backend" not in src, "the parse note re-froze"
    # (the parse-note honesty phrase "never silently dropped" is NOT
    # refused: three other stage lanes' own notes still carry it
    # verbatim — their flights will move them)
    assert "rows shown — the backend keeps" not in src, (
        "the preview footer re-froze"
    )
    # the lookup render sites (the chrome) and the template fills
    for pin in (
        "strings.orientation",
        "strings.fileLabel",
        "strings.targetLabel",
        "strings.targetPlaceholder",
        "strings.taskLabel",
        "strings.taskPlaceholder",
        "strings.uploadButton",
        "strings.uploading",
        "strings.parseNote",
        "strings.resultLabelUpload",
        "strings.trackingJob",
        "strings.cancelJob",
        "fmt2(strings.progressTemplate",
        "strings.queuedStage",
        "t.datasetsImport.requestFailedPrefix",
        "t.datasetsImport.previewNoteTemplate",
    ):
        assert pin in src, f"the dictionary lookup left the page: {pin}"
    # the machine VALUE stays machine: the accept-suffix list rides the
    # backend's own ingestion vocabulary verbatim (never localized)
    assert 'const ACCEPTED_SUFFIXES = ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.sdf,.mol,.smi,.gz"' in src


def test_the_datasets_import_branch_is_bilingual() -> None:
    """Both dictionaries carry the top-level ``datasetsImport`` branch
    with the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    a real translation with the canonical Latin engine tokens kept
    Latin inside the Persian prose."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"\n  datasetsImport: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no top-level datasetsImport branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    en_branch = branch(I18N / "en.ts")
    fa_branch = branch(I18N / "fa.ts")
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) >= 16
    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["fileLabel"] == "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file"
    assert en_branch["targetLabel"] == "Target column"
    assert en_branch["targetPlaceholder"] == "auto-detect"
    assert en_branch["taskLabel"] == "Task override"
    assert en_branch["taskPlaceholder"] == "inferred"
    assert en_branch["uploadButton"] == "Upload"
    assert en_branch["uploading"] == "Uploading…"
    assert en_branch["trackingJob"] == "Tracking job…"
    assert en_branch["cancelJob"] == "Cancel"
    assert en_branch["queuedStage"] == "queued"
    assert en_branch["progressTemplate"] == "{0}% · {1}"
    assert en_branch["requestFailedPrefix"] == "Request failed:"
    assert en_branch["resultLabelUpload"] == "the registered dataset view"
    assert en_branch["parseNote"].startswith("The upload parses through the backend's own load_dataset")
    assert "sdf_to_table / smi_to_csv" in en_branch["parseNote"]
    assert "never silently dropped" in en_branch["parseNote"]
    assert en_branch["previewNoteTemplate"] == (
        "{0} of {1} rows shown — the backend keeps the authoritative "
        "frame; workflows reference the dataset ID."
    )
    # the Latin engine tokens stay Latin inside the Persian prose
    for token in ("load_dataset", "sdf_to_table", "smi_to_csv", "SMILES"):
        assert token in fa_branch["parseNote"], token
    assert ".sdf / .sdf.gz / .mol / .smi" in fa_branch["parseNote"]
    assert "CSV / TSV / TXT / XLSX / SDF / MOL / SMI" in fa_branch["fileLabel"]
    # the Persian branch is real Persian
    for key in (
        "orientation",
        "fileLabel",
        "targetLabel",
        "taskLabel",
        "uploadButton",
        "uploading",
        "parseNote",
        "resultLabelUpload",
        "trackingJob",
        "queuedStage",
        "requestFailedPrefix",
        "previewNoteTemplate",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_datasets_import_placeholders_survive_both_locales() -> None:
    """The positional template family: the JobRunCard progress line
    and the PreviewTable footer note carry their {0}/{1} placeholders
    in BOTH locales — a dropped placeholder is a red test (the
    machine counts and percentages would never render)."""
    import json
    import re

    def branch(path: Path) -> dict[str, str]:
        source = _read(path)
        m = re.search(r"\n  datasetsImport: \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no top-level datasetsImport branch in {path.name}"
        out: dict[str, str] = {}
        for line in m.group(1).splitlines():
            entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if entry:
                out[entry.group(1)] = json.loads(entry.group(2))
        return out

    two_slot = ("progressTemplate", "previewNoteTemplate")
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        strings = branch(path)
        for key in two_slot:
            assert "{0}" in strings[key], (path.name, key)
            assert "{1}" in strings[key], (path.name, key)


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 14 — the Datasets page-body's Inspect/registry lane):
# the registry table, the deletion gate, the trash view, and the shared
# BulkActionBar machinery (the ``bulkBar`` branch riding BOTH the Datasets
# registry/trash views and the runs lineage's bulk lanes)

BULK_BAR = COMPONENTS / "datasets" / "BulkActionBar.tsx"
RUN_LINEAGE = COMPONENTS / "runs" / "RunLineage.tsx"


def _ts_branch(path: Path, name: str) -> dict[str, str]:
    """Extract a flat top-level string branch from a dictionary module."""
    import json
    import re

    source = _read(path)
    m = re.search(r"\n  " + name + r": \{\n(.*?)\n  \},\n", source, re.DOTALL)
    assert m, f"no top-level {name} branch in {path.name}"
    out: dict[str, str] = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


def test_the_datasets_inspect_component_consumes_the_dictionary() -> None:
    """The page renders its Inspect/registry lane — the registry table,
    the deletion gate, the trash view, the selected card — through the
    ``datasetsInspect`` branch, the notices compose at render time from
    the MACHINE payload state (the r488 lesson), and the shared
    BulkActionBar rides the ``bulkBar`` branch keyed by the caller's
    rowKind — a re-frozen English literal in the page or the bar is a
    red test."""
    src = _read(DATASETS_PAGE)
    bar = _read(BULK_BAR)
    lineage = _read(RUN_LINEAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsInspect" in src
    assert "inspectStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the OTHER stages' own literals
    # stay frozen until their lanes land)
    assert "No datasets registered yet — import one above." not in src, (
        "the empty-registry lane re-froze"
    )
    assert "{deletePending.shape[0]} rows × {deletePending.shape[1]} columns" not in src, (
        "the delete-gate metadata re-froze"
    )
    assert "{selected.shape[0]} rows ×" not in src, (
        "the selected card's metadata re-froze"
    )
    assert "Delete dataset \u201c" not in src, "the gate title re-froze"
    assert "was already gone (404) — registry refreshed." not in src, (
        "the 404 notice re-froze"
    )
    assert 'Deleted "' not in src, "the success notice re-froze"
    assert "dropped by the loader" not in src, "the loader badge re-froze"
    assert "categorical_columns.length} categorical" not in src, (
        "the categorical badge re-froze"
    )
    assert "Trash — {trash.length} dataset" not in src, "the trash title re-froze"
    assert "the trash is empty" not in src, "the empty trash lane re-froze"
    assert "Restore mode" not in src, "the restore mode re-froze"
    assert "Permanently-delete mode" not in src, "the purge mode re-froze"
    assert "Select for bulk actions" not in src, "the bulk sr-only re-froze"
    assert "Select for trash actions" not in src, "the trash sr-only re-froze"
    assert "restorable, invisible to" not in src, "the trash description re-froze"
    assert '`Select ${entry.name} for bulk actions`' not in src, (
        "the row select label re-froze"
    )
    # the lookup render sites (the chrome) and the template fills
    for pin in (
        "inspectStrings.bulkHeaderSrOnly",
        "inspectStrings.bulkHeaderChip",
        "inspectStrings.headerName",
        "inspectStrings.headerRows",
        "inspectStrings.headerColumns",
        "inspectStrings.headerTarget",
        "inspectStrings.headerTask",
        "inspectStrings.headerCreated",
        "inspectStrings.headerActions",
        "fmt(inspectStrings.rowSelectTemplate, entry.name)",
        "fmt(inspectStrings.rowDeleteTemplate, entry.name)",
        "inspectStrings.deleteButton",
        "inspectStrings.emptyRegistry",
        "fmt(inspectStrings.deletedNoticeTemplate, deleteNotice.name)",
        "fmt(inspectStrings.alreadyGoneNoticeTemplate, deleteNotice.name)",
        "fmt(inspectStrings.deleteCardTitleTemplate, deletePending.name)",
        "fmtN(inspectStrings.deleteCardMetaTemplate",
        "fmt(inspectStrings.deleteCardBodyTemplate, deletePending.dataset_id)",
        "inspectStrings.noTarget",
        "inspectStrings.inferredTask",
        "inspectStrings.deleteCardCancel",
        "inspectStrings.deleteCardBusy",
        "inspectStrings.deleteCardConfirm",
        "fmt2(\n                inspectStrings.trashTitleTemplate,",
        "inspectStrings.trashCountNoun",
        "inspectStrings.trashDescription",
        "inspectStrings.trashEmpty",
        "inspectStrings.restoreModeButton",
        "inspectStrings.purgeModeButton",
        "inspectStrings.trashCaptionSrOnly",
        "inspectStrings.trashBulkHeaderSrOnly",
        "inspectStrings.trashHeaderDeleted",
        "fmt(inspectStrings.trashRowSelectTemplate, entry.name)",
        "fmtN(inspectStrings.selectedMetaTemplate",
        "fmt(inspectStrings.droppedBadgeTemplate",
        "fmt(inspectStrings.categoricalBadgeTemplate",
        "inspectStrings.rowsPerPageLabel",
        'rowKind="dataset"',
        'rowKind="trashedDataset"',
    ):
        assert pin in src, f"the dictionary lookup left the page: {pin}"
    # the machine payload state — the notices compose at render time
    # from the machine name + the 404-ness, never a composed-string
    # state (the r488 lesson)
    assert "alreadyGone: true" in src, "the 404 lane lost its honest payload"
    assert "alreadyGone: false" in src, "the success lane lost its payload"
    assert "setDeleteNotice(`" not in src, "the notice state composes English"
    # the counted-noun morphology rides the shared helper
    assert "countedNoun(locale, inspectStrings.trashCountNoun, trash.length)" in src

    # the shared bar rides the bulkBar branch with the rowKind prop
    assert "useTranslation" in bar, "the bar left the binding"
    assert "t.bulkBar" in bar
    assert "countedNoun" in bar
    assert "readonly rowKind: BulkRowKind" in bar
    assert "rowLabel" not in bar, "the bar kept the raw-string noun prop"
    assert "Delete ${count}" not in bar, "the delete label re-froze"
    assert "is running\u2026" not in bar, "the busy line re-froze"
    assert "Bulk {results.action}" not in bar, "the results title re-froze"
    assert 'aria-label="Dismiss' not in bar, "the dismiss aria re-froze"
    assert "SECOND confirmation" not in bar, "the purge body re-froze"
    assert "cannot be undone" not in bar, "the purge ack re-froze"
    assert "to the trash?" not in bar, "the confirm question re-froze"
    for pin in (
        "strings.noneSelectedTemplate",
        "strings.selectedCountTemplate",
        "strings.selectAllAriaTemplate",
        "strings.selectAllButtonTemplate",
        "strings.clearButton",
        "strings.deleteLabelTemplate",
        "strings.restoreLabelTemplate",
        "strings.purgeLabelTemplate",
        "strings.busyTemplate",
        "strings.deleteConfirmTemplate",
        "strings.moveToTrashButton",
        "strings.cancelButton",
        "strings.purgeConfirmTitleTemplate",
        "strings.purgeConfirmBodyTemplate",
        "strings.purgeAck",
        "strings.purgeConfirmButton",
        "strings.resultsTitleTemplate",
        "strings.dismissButton",
        "strings.dismissAria",
        "strings.duplicatesTemplate",
        "strings.deleteDialogAria",
        "strings.purgeDialogAria",
        "strings.nouns[rowKind]",
    ):
        assert pin in bar, f"the dictionary lookup left the bar: {pin}"

    # the runs lineage passes the row KIND (its own page-body literals
    # stay frozen until the runs lane lands)
    assert 'rowKind="analysisResult"' in lineage
    assert 'rowKind="trashedAnalysisResult"' in lineage
    assert "rowLabel" not in lineage, "the lineage kept the raw-string prop"


def test_the_datasets_inspect_branches_are_bilingual() -> None:
    """Both dictionaries carry the ``datasetsInspect`` and ``bulkBar``
    branches with the identical flat key inventories (the bar's
    ``nouns`` sub-branch included); the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    a real translation with the machine tokens (the ``dataset_id``
    token, the 404 token) kept Latin inside the Persian prose."""
    import json
    import re

    def branch_with_nouns(path: Path, name: str) -> tuple[dict[str, str], dict[str, str]]:
        source = _read(path)
        m = re.search(r"\n  " + name + r": \{\n(.*?)\n  \},\n", source, re.DOTALL)
        assert m, f"no top-level {name} branch in {path.name}"
        out: dict[str, str] = {}
        nouns: dict[str, str] = {}
        for line in m.group(1).splitlines():
            flat = re.match(r'\s{4}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
            if flat:
                out[flat.group(1)] = json.loads(flat.group(2))
            nested = re.search(r"\n    nouns: \{\n(.*?)\n    \},", m.group(1), re.DOTALL)
            if nested:
                for nline in nested.group(1).splitlines():
                    nentry = re.match(r'\s{6}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', nline)
                    if nentry:
                        nouns[nentry.group(1)] = json.loads(nentry.group(2))
        return out, nouns

    en_inspect, _ = branch_with_nouns(I18N / "en.ts", "datasetsInspect")
    fa_inspect, _ = branch_with_nouns(I18N / "fa.ts", "datasetsInspect")
    en_bar, en_nouns = branch_with_nouns(I18N / "en.ts", "bulkBar")
    fa_bar, fa_nouns = branch_with_nouns(I18N / "fa.ts", "bulkBar")

    assert sorted(en_inspect) == sorted(fa_inspect) and len(en_inspect) >= 30
    assert sorted(en_bar) == sorted(fa_bar) and len(en_bar) >= 20
    assert sorted(en_nouns) == sorted(fa_nouns) == sorted(
        ["dataset", "trashedDataset", "analysisResult", "trashedAnalysisResult"]
    )

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_inspect["bulkHeaderSrOnly"] == "Select for bulk actions"
    assert en_inspect["headerName"] == "Name"
    assert en_inspect["headerActions"] == "Actions"
    assert en_inspect["rowSelectTemplate"] == "Select {0} for bulk actions"
    assert en_inspect["rowDeleteTemplate"] == "Delete dataset {0}"
    assert en_inspect["deleteButton"] == "Delete"
    assert en_inspect["emptyRegistry"] == "No datasets registered yet — import one above."
    assert en_inspect["deletedNoticeTemplate"] == 'Deleted "{0}" from the registry.'
    assert en_inspect["alreadyGoneNoticeTemplate"] == (
        '"{0}" was already gone (404) — registry refreshed.'
    )
    assert en_inspect["deleteCardTitleTemplate"] == "Delete dataset \u201c{0}\u201d?"
    assert en_inspect["deleteCardMetaTemplate"] == (
        "{0} rows × {1} columns · target {2} · task {3} · created {4} · id {5}"
    )
    assert "never touches another record" in en_inspect["deleteCardBodyTemplate"]
    assert en_inspect["noTarget"] == "none"
    assert en_inspect["inferredTask"] == "inferred"
    assert en_inspect["deleteCardCancel"] == "Cancel"
    assert en_inspect["deleteCardBusy"] == "Deleting\u2026"
    assert en_inspect["deleteCardConfirm"] == "Delete dataset"
    assert en_inspect["trashTitleTemplate"] == "Trash — {0} {1}"
    assert en_inspect["trashCountNoun"] == "dataset"
    assert en_inspect["trashEmpty"].startswith("the trash is empty")
    assert en_inspect["restoreModeButton"] == "Restore mode"
    assert en_inspect["purgeModeButton"] == "Permanently-delete mode"
    assert en_inspect["trashCaptionSrOnly"] == "The trashed datasets (restorable)"
    assert en_inspect["trashHeaderDeleted"] == "Deleted"
    assert en_inspect["trashRowSelectTemplate"] == "Select trashed dataset {0}"
    assert en_inspect["selectedMetaTemplate"] == (
        "{0} rows × {1} columns · {2} numeric features · target {3} · task {4}"
    )
    assert en_inspect["droppedBadgeTemplate"] == "{0} dropped by the loader"
    assert en_inspect["categoricalBadgeTemplate"] == "{0} categorical"
    assert en_inspect["rowsPerPageLabel"] == "rows"

    assert en_bar["noneSelectedTemplate"] == "No {0} selected"
    assert en_bar["selectedCountTemplate"] == "{0} of {1} {2} selected"
    assert en_bar["selectAllButtonTemplate"] == "Select all ({0})"
    assert en_bar["selectAllAriaTemplate"] == "Select all {0} filtered {1}"
    assert en_bar["clearButton"] == "Clear"
    assert en_bar["deleteLabelTemplate"] == "Delete {0} {1} (to trash)"
    assert en_bar["restoreLabelTemplate"] == "Restore {0} {1}"
    assert en_bar["purgeLabelTemplate"] == "Permanently delete {0} {1}"
    assert en_bar["busyTemplate"] == "the bulk {0} is running\u2026"
    assert en_bar["deleteConfirmTemplate"].startswith("Move {0} {1} to the trash?")
    assert "restorable, and nothing else is touched" in en_bar["deleteConfirmTemplate"]
    assert en_bar["moveToTrashButton"] == "Move to trash"
    assert en_bar["cancelButton"] == "Cancel"
    assert en_bar["purgeConfirmTitleTemplate"] == "Permanently delete {0} {1}?"
    assert en_bar["purgeConfirmBodyTemplate"].startswith(
        "This is the SECOND confirmation:"
    )
    assert en_bar["purgeAck"].startswith("I understand this cannot be undone")
    assert en_bar["purgeConfirmButton"] == "Permanently delete"
    assert en_bar["resultsTitleTemplate"] == "Bulk {0} — the per-ID outcomes"
    assert en_bar["dismissButton"] == "Dismiss"
    assert en_bar["dismissAria"] == "Dismiss the results summary"
    assert en_bar["duplicatesTemplate"] == " · duplicates collapsed: {0}"
    assert en_bar["deleteDialogAria"] == "Confirm the bulk delete"
    assert en_bar["purgeDialogAria"] == "Confirm the permanent purge"
    assert en_nouns == {
        "dataset": "dataset",
        "trashedDataset": "trashed dataset",
        "analysisResult": "analysis result",
        "trashedAnalysisResult": "trashed analysis result",
    }

    # the machine tokens stay Latin inside the Persian prose
    assert "dataset_id" in fa_inspect["deleteCardBodyTemplate"]
    assert "404" in fa_inspect["alreadyGoneNoticeTemplate"]
    # the Persian branches are real Persian
    for key, value in fa_inspect.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    for key, value in fa_bar.items():
        if key == "duplicatesTemplate":
            # the leading machine separator rides the template
            assert "\u00b7" in value
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    for key, value in fa_nouns.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_inspect_templates_survive_both_locales() -> None:
    """Every ``*Template`` key in both flight-14 branches carries its
    {i} placeholder set in BOTH locales — a dropped slot is a red test
    (the machine counts, names, ids and timestamps would never
    render)."""
    import re

    def slots(value: str) -> set[str]:
        return set(re.findall(r"\{\d+\}", value))

    for name in ("datasetsInspect", "bulkBar"):
        en_branch = _ts_branch(I18N / "en.ts", name)
        fa_branch = _ts_branch(I18N / "fa.ts", name)
        for key in en_branch:
            if not key.endswith("Template"):
                continue
            assert slots(en_branch[key]), (name, key)
            assert slots(fa_branch[key]) == slots(en_branch[key]), (name, key)


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 15 — the ML page-body's Select Dataset lane, the
# SECOND workspace of the two-workspaces directive): the §6.2 orientation
# prose pair + the stage's ML-specific prose ride the ``mlSelectDataset``
# branch; the registry table's chrome + the selected card's profile line
# ride the SHARED ``datasetsInspect`` branch (the r490 shared-branch
# precedent — the DATASET REGISTRY's own vocabulary).

ML_PAGE = SRC / "features" / "ml" / "MLPage.tsx"


def test_the_ml_select_dataset_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Select Dataset lane — the §6.2 orientation
    prose, the registry table, the selected card — through the live
    dictionary: the page's own prose through ``mlSelectDataset`` and the
    registry chrome through the SHARED ``datasetsInspect`` branch (the
    cross-page shared-vocabulary rule, the r490 precedent) — a
    re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlSelectDataset" in src
    assert "t.datasetsInspect" in src, (
        "the registry chrome left the shared branch (the shared-vocabulary rule)"
    )
    assert "mlStrings" in src
    assert "registryStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "The complete sequential workflow" not in src, (
        "the orientation P1 re-froze"
    )
    assert "State, honestly: the train" not in src, "the orientation P2 re-froze"
    assert "No datasets registered yet — import one in the Datasets workspace." not in src, (
        "the empty-registry pointer re-froze"
    )
    assert "reference this dataset_id" not in src, "the control-plane note re-froze"
    assert '"Name", "Rows", "Columns", "Target", "Task", "Created"' not in src, (
        "the registry headers re-froze (they ride the shared branch)"
    )
    assert "{selected.shape[0]} rows ×" not in src, (
        "the selected card's metadata re-froze"
    )
    # the lookup render sites (the page's own prose)
    for pin in (
        "mlStrings.orientationWorkflow",
        "mlStrings.orientationHonesty",
        "mlStrings.emptyRegistry",
        "mlStrings.controlPlaneNote",
    ):
        assert pin in src, f"the page's own lookup left the page: {pin}"
    # the lookup render sites (the SHARED registry vocabulary)
    for pin in (
        "registryStrings.headerName",
        "registryStrings.headerRows",
        "registryStrings.headerColumns",
        "registryStrings.headerTarget",
        "registryStrings.headerTask",
        "registryStrings.headerCreated",
        "fmtN(registryStrings.selectedMetaTemplate",
        "registryStrings.noTarget",
        "registryStrings.inferredTask",
    ):
        assert pin in src, f"the shared-branch lookup left the page: {pin}"
    # the machine values stay machine (the — fallback, the names, the
    # shapes, the target/task cells)
    assert 'entry.target ?? "—"' in src
    assert 'entry.task ?? "—"' in src


def test_the_ml_select_dataset_branches_are_bilingual() -> None:
    """Both dictionaries carry the ``mlSelectDataset`` branch with the
    identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    a real translation with the machine tokens (REST, Plotly, SHAP,
    x_test, shap_summary, dataset_id, §17.1, Python, API) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlSelectDataset")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlSelectDataset")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 4

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["orientationWorkflow"] == (
        "The complete sequential workflow — select dataset, target and "
        "features, preprocess, configure split/CV, algorithm, "
        "hyperparameters, train, evaluate, compare, applicability domain, "
        "semi-supervised learning, explainability, export — every step "
        "runs the real Python backend through the local API."
    )
    assert en_branch["orientationHonesty"].startswith(
        "State, honestly: the train and semi-supervised lanes run as "
        "managed background jobs"
    )
    assert en_branch["orientationHonesty"].endswith(
        "No feature on this page is a claim that was not executed."
    )
    assert en_branch["emptyRegistry"] == (
        "No datasets registered yet — import one in the Datasets workspace."
    )
    assert en_branch["controlPlaneNote"] == (
        "The registered dataset's own view — the training, prediction and "
        "applicability-domain lanes below all reference this dataset_id; "
        "the authoritative frame stays server-side (§17.1's control-plane "
        "rule)."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("REST", "Plotly", "SHAP", "x_test", "shap_summary"):
        assert token in fa_branch["orientationHonesty"], token
    for token in ("Python", "API"):
        assert token in fa_branch["orientationWorkflow"], token
    for token in ("dataset_id", "§17.1"):
        assert token in fa_branch["controlPlaneNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_select_dataset_shared_branch_ride_is_pinned() -> None:
    """The SHARED-branch ride is structural, not incidental: the ML page
    reads the ``datasetsInspect`` branch for the registry chrome AND
    the selected card's profile line — the same five-slot template the
    Datasets page renders (the r490 precedent extended from the shared
    BulkActionBar machinery to the registry's own vocabulary) — and the
    vitest twin carries the shared-branch assertions so the reuse
    cannot silently regress to page-local literals."""
    src = _read(ML_PAGE)
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLSelectDataset.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the page's own consumption sites (already pinned above) must sit
    # INSIDE the Select Dataset stage block, not some other lane —
    # the stage gating carries the ride
    assert 'stage === "select-dataset"' in src
    # the twin pins the shared-branch assertions both ways
    for pin in (
        "en.datasetsInspect.headerName",
        "fa.datasetsInspect.headerName",
        "en.mlSelectDataset.controlPlaneNote",
        "fa.mlSelectDataset.emptyRegistry",
        "Object.keys(fa.mlSelectDataset)",
    ):
        assert pin in twin, f"the twin lost the shared-branch pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 16 — the ML page-body's Target & Features lane,
# the first workspace of the standing two-workspaces directive
# continuing): the stage's own prose — the empty-state pointer, the three
# read-only chip templates + their fallback values, the feature-chips
# title, the FeatureChips component's own chrome, the loader-policy
# note — rides the ``mlTargetFeatures`` branch.


def test_the_ml_target_features_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Target & Features lane — the empty state,
    the three chips, the feature-chips section, the loader-policy note —
    through the live ``mlTargetFeatures`` branch: the page's prose and
    the chips' templates/fallbacks through the branch, and the chips'
    VALUE slots (the target/task vocabulary, the n_features count, the
    feature column names) staying machine — a re-frozen English literal
    in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlTargetFeatures" in src
    assert "targetStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved).
    # NOTE the r489 lesson class, stated: the bare `?? "inferred"`
    # fallback form also rides the algorithm/evaluate lanes' own cards
    # (their flights will move them) — the refusal below pins THIS
    # lane's own fallback pair, not the shared word.
    assert "Select a dataset above to see its target and feature" not in src, (
        "the empty-state pointer re-froze"
    )
    assert 'selected.target ?? "none (auto-detected)"' not in src, (
        "the target-chip fallback re-froze"
    )
    assert "{selected.n_features} numeric features" not in src, (
        "the numeric-features chip re-froze"
    )
    assert "Feature columns (the training matrix)" not in src, (
        "the feature-chips title re-froze"
    )
    assert "The target and feature columns come from the" not in src, (
        "the loader-policy note re-froze"
    )
    # the lookup render sites (the page's own prose + the chip templates)
    for pin in (
        "targetStrings.emptyState",
        "targetStrings.targetFallback",
        "targetStrings.taskFallback",
        "targetStrings.featureChipsTitle",
        "targetStrings.loaderPolicyNote",
        "fmtN(targetStrings.targetChipTemplate",
        "fmtN(targetStrings.taskChipTemplate",
        "fmtN(targetStrings.numericFeaturesTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "target-features"' in src
    # the machine values stay machine (the target/task slots, the count)
    assert "selected.target ??" in src
    assert "selected.task ??" in src
    assert "selected.n_features" in src


def test_the_ml_target_features_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlTargetFeatures`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine token (JSON) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlTargetFeatures")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlTargetFeatures")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 10

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["emptyState"] == (
        "Select a dataset above to see its target and feature columns."
    )
    assert en_branch["targetChipTemplate"] == "target: {0}"
    assert en_branch["targetFallback"] == "none (auto-detected)"
    assert en_branch["taskChipTemplate"] == "task: {0}"
    assert en_branch["taskFallback"] == "inferred"
    assert en_branch["numericFeaturesTemplate"] == "{0} numeric features"
    assert en_branch["featureChipsTitle"] == (
        "Feature columns (the training matrix)"
    )
    assert en_branch["chipsNone"] == "none"
    assert en_branch["chipsMoreTemplate"] == "+{0} more"
    assert en_branch["loaderPolicyNote"] == (
        "The target and feature columns come from the registered "
        "dataset's own loader policy (target auto-detection, task "
        "inference, non-numeric column dropping) — this frame does not "
        "re-derive or override them; the matrix itself never crosses the "
        "JSON boundary."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "JSON" in fa_branch["loaderPolicyNote"], "JSON"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_target_features_featurechips_ride_is_pinned() -> None:
    """The FeatureChips component's own chrome (the none fallback and
    the +N-more overflow template) rides the SAME ``mlTargetFeatures``
    branch directly (the BulkActionBar precedent — the component binds
    the dictionary itself), and the vitest twin carries the
    template-slot, overflow, and none-fallback assertions so the ride
    cannot silently regress to component-local literals."""
    src = _read(ML_PAGE)
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLTargetFeatures.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the component binds the dictionary itself and reads the branch
    assert "chipStrings.chipsNone" in src, (
        "the FeatureChips none fallback left the branch"
    )
    assert "chipStrings.chipsMoreTemplate" in src, (
        "the FeatureChips overflow template left the branch"
    )
    assert 'columns.length - 24' in src, (
        "the overflow machine count left the component"
    )

    # the twin pins the assertions both ways
    for pin in (
        "en.mlTargetFeatures.loaderPolicyNote",
        "fa.mlTargetFeatures.emptyState",
        "Object.keys(fa.mlTargetFeatures)",
        '"target: y"',
        '"هدف: y"',
        '"task: inferred"',
        '"وظیفه: استنباط‌شده"',
        '"+6 more"',
        '"‎+6 بیشتر"',
        'en.mlTargetFeatures.chipsNone',
        'fa.mlTargetFeatures.chipsNone',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 17 — the DL page-body's Select Dataset lane,
# the second workspace of the standing two-workspaces directive
# opening): the Deep Learning workspace's own orientation prose — the
# §6.2 honesty pair (the caller-owned statement, the mlSelectDataset
# precedent) — plus the stage's empty-registry pointer rides the
# ``dlSelectDataset`` branch, and the registry table's chrome rides the
# SHARED ``datasetsInspect`` branch (the r491 shared-branch precedent
# extended to the DL page's own registry).


def test_the_dl_select_dataset_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Select Dataset lane — the §6.2
    orientation prose pair and the empty-registry pointer — through the
    live ``dlSelectDataset`` branch, and the registry table's chrome
    through the SHARED ``datasetsInspect`` branch: a re-frozen English
    literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlSelectDataset" in src
    assert "t.datasetsInspect" in src
    assert "dlStrings" in src
    assert "registryStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved).
    # NOTE the r489 lesson class, stated: the empty-registry sentence is
    # word-identical to the ML page's own pointer (their flights moved
    # both into their own branches) — the refusal below pins the DL
    # page's copy only.
    assert "No datasets registered yet — import one in the Datasets workspace." not in src, (
        "the empty-registry pointer re-froze"
    )
    assert "The complete sequential workflow — select dataset, validate," not in src, (
        "the orientation workflow paragraph re-froze"
    )
    assert "State, honestly: the train lane runs as a managed background" not in src, (
        "the orientation honesty statement re-froze"
    )
    assert '["Name", "Rows", "Columns", "Target", "Task", "Created"]' not in src, (
        "the registry headers re-froze"
    )
    # the lookup render sites (the prose pair, the pointer, the headers)
    for pin in (
        "dlStrings.orientationWorkflow",
        "dlStrings.orientationHonesty",
        "dlStrings.emptyRegistry",
        "registryStrings.headerName",
        "registryStrings.headerRows",
        "registryStrings.headerColumns",
        "registryStrings.headerTarget",
        "registryStrings.headerTask",
        "registryStrings.headerCreated",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "select-dataset"' in src
    # the machine values stay machine (the row cells)
    assert "entry.dataset_id" in src
    assert "entry.created_at" in src


def test_the_dl_select_dataset_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlSelectDataset`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (training.metrics,
    /api/v1/ml/predict, joblib, torch, Python) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlSelectDataset")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlSelectDataset")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 3

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["orientationWorkflow"] == (
        "The complete sequential workflow — select dataset, validate, "
        "preprocess, select the torch architecture, configure the model "
        "and the training, train, monitor the live loss and validation "
        "curves, evaluate, inspect predictions, visualize, save the "
        "checkpoint, export — every step runs the real Python backend "
        "through the local API."
    )
    assert en_branch["orientationHonesty"] == (
        "State, honestly: the train lane runs as a managed background "
        "job whose REAL per-epoch `training.metrics` telemetry drives "
        "the Monitor stage; predictions ride the SINGLE session "
        "prediction path `/api/v1/ml/predict` (a DL-trained model "
        "registers in the same model store — never a second path); the "
        "checkpoint is the estimator's own joblib bundle with the full "
        "provenance metadata sidecar. The DL train route carries no "
        "preprocess toggle and no CV scores — both stated plainly in "
        "their own stages below. No feature on this page is a claim "
        "that was not executed."
    )
    assert en_branch["emptyRegistry"] == (
        "No datasets registered yet — import one in the Datasets workspace."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("training.metrics", "/api/v1/ml/predict", "joblib"):
        assert token in fa_branch["orientationHonesty"], token
    for token in ("torch", "Python", "API"):
        assert token in fa_branch["orientationWorkflow"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_select_dataset_shared_branch_ride_is_pinned() -> None:
    """The DL registry's chrome rides the SHARED ``datasetsInspect``
    branch — the same six headers the Datasets/ML registries render —
    and the vitest twin pins the shared headers, the machine rows, and
    the Persian switch so the cross-page chrome can never fork."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")
    twin = _read(
        FRONTEND / "src" / "features" / "dl" / "__tests__"
        / "DLSelectDataset.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the page reads the SHARED branch (the mlSelectDataset precedent
    # pinned structurally: the same six header keys, no DL-local copies)
    for pin in (
        "registryStrings.headerName",
        "registryStrings.headerCreated",
    ):
        assert pin in src, f"the shared-branch pin left the page: {pin}"
    assert "dlSelectDataset.headerName" not in src, (
        "the DL page forked the registry vocabulary"
    )

    # the twin pins the ride both ways
    for pin in (
        "en.datasetsInspect.headerName",
        "fa.datasetsInspect.headerCreated",
        "en.dlSelectDataset.orientationHonesty",
        "fa.dlSelectDataset.emptyRegistry",
        "Object.keys(fa.dlSelectDataset)",
        '"torch-fixture.csv"',
        '"2026-11-28T00:00:00Z"',
        '"training.metrics"',
        '"/api/v1/ml/predict"',
        '"joblib"',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 18 — the DL page-body's Validate lane, the
# first workspace of the standing two-workspaces directive continuing):
# the stage's own prose — the empty-state pointer, the shape/dropped/
# categorical chip templates, the task-mismatch warning, the
# loader-policy note — rides the ``dlValidate`` branch, and the
# target/task/numeric-features chips ride the SHARED
# ``mlTargetFeatures`` branch (the r492 lane's own vocabulary, read
# cross-page so the chip chrome can never fork between the ML/DL
# pages).


def test_the_dl_validate_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Validate lane — the empty state, the
    six chips, the task-mismatch warning, the loader-policy note —
    through the live ``dlValidate`` branch and the SHARED
    ``mlTargetFeatures`` chip branch: a re-frozen English literal in
    the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlValidate" in src
    assert "t.mlTargetFeatures" in src
    assert "validateStrings" in src
    assert "chipStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Select a dataset above to see its validation view" not in src, (
        "the empty-state pointer re-froze"
    )
    assert "{selected.shape[0]} rows ×" not in src, (
        "the shape chip re-froze"
    )
    assert 'selected.target ?? "none (auto-detected)"' not in src, (
        "the target-chip fallback re-froze"
    )
    assert "{selected.n_features} numeric features" not in src, (
        "the numeric-features chip re-froze"
    )
    assert "The dataset's task is not one of the two" not in src, (
        "the task-mismatch warning re-froze"
    )
    assert "The validation view comes from the registered" not in src, (
        "the loader-policy note re-froze"
    )
    # the lookup render sites (the stage's own prose + the chip
    # templates, own and shared)
    for pin in (
        "validateStrings.emptyState",
        "fmtN(validateStrings.shapeTemplate",
        "fmtN(validateStrings.droppedChipTemplate",
        "fmtN(validateStrings.categoricalChipTemplate",
        "validateStrings.taskMismatch",
        "validateStrings.loaderPolicy",
        "fmtN(chipStrings.targetChipTemplate",
        "fmtN(chipStrings.taskChipTemplate",
        "fmtN(chipStrings.numericFeaturesTemplate",
        "chipStrings.targetFallback",
        "chipStrings.taskFallback",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "validate"' in src
    # the machine values stay machine (the chip slots)
    assert "selected.shape[0]" in src
    assert "selected.n_features" in src
    assert "selected.dropped_columns.length" in src
    assert "selected.categorical_columns.length" in src


def test_the_dl_validate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlValidate`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (torch, classification /
    regression, 422, JSON, §17.1) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlValidate")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlValidate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 6

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["emptyState"] == (
        "Select a dataset above to see its validation view."
    )
    assert en_branch["shapeTemplate"] == "{0} rows × {1} columns"
    assert en_branch["droppedChipTemplate"] == "{0} dropped"
    assert en_branch["categoricalChipTemplate"] == "{0} categorical"
    assert en_branch["taskMismatch"] == (
        "The dataset's task is not one of the two the torch families "
        "serve (classification / regression) — the DL train route "
        "would refuse it with its own 422; no network below is "
        "selectable until a suited dataset is."
    )
    assert en_branch["loaderPolicy"] == (
        "The validation view comes from the registered dataset's own "
        "loader policy — target auto-detection, task inference, "
        "non-numeric column dropping — this frame does not re-derive "
        "or override any of it; the training matrix itself never "
        "crosses the JSON boundary (§17.1's control-plane rule)."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("classification / regression", "422", "torch"):
        assert token in fa_branch["taskMismatch"], token
    for token in ("JSON", "§17.1"):
        assert token in fa_branch["loaderPolicy"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_validate_shared_chip_ride_is_pinned() -> None:
    """The DL Validate stage's target/task/numeric-features chips ride
    the SHARED ``mlTargetFeatures`` branch (the r492 lane's own
    vocabulary — the r491/r493 shared-branch precedent carried to the
    chip vocabulary) and the vitest twin pins the shared chips, the
    machine slots, and the Persian switch so the cross-page chip chrome
    can never fork."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLValidate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the page reads the SHARED branch (the chip vocabulary pinned
    # structurally: no DL-local copies of the chip keys)
    for pin in (
        "chipStrings.targetChipTemplate",
        "chipStrings.numericFeaturesTemplate",
    ):
        assert pin in src, f"the shared-branch pin left the page: {pin}"
    assert "dlValidate.targetChipTemplate" not in src, (
        "the DL page forked the chip vocabulary"
    )
    assert "dlValidate.numericFeaturesTemplate" not in src, (
        "the DL page forked the chip vocabulary"
    )

    # the twin pins the ride both ways (the shared chips render, the
    # Persian twin follows, the machine slots survive)
    for pin in (
        "en.dlValidate.taskMismatch",
        "fa.dlValidate.emptyState",
        "Object.keys(fa.dlValidate)",
        '"24 rows × 3 columns"',
        '"24 ردیف × 3 ستون"',
        '"target: y"',
        '"هدف: y"',
        '"task: classification"',
        '"وظیفه: classification"',
        '"classification / regression"',
        '"422"',
        '"§17.1"',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 19 — the ML page-body's Preprocess lane, the
# second workspace of the standing two-workspaces directive continuing):
# the stage's own prose — the preprocess toggle's label and the policy
# note — rides the ``mlPreprocess`` branch.


def test_the_ml_preprocess_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Preprocess lane — the toggle's label
    and the policy note — through the live ``mlPreprocess`` branch:
    the toggle's VALUE (the checked state, the payload the route will
    receive) stays machine — a re-frozen English literal in the page is
    a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlPreprocess" in src
    assert "preprocessStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "preprocess (imputation + standardization inside the" not in src, (
        "the toggle's label re-froze"
    )
    assert "On, the train engine wraps the estimator in its own" not in src, (
        "the policy note re-froze"
    )
    # the lookup render sites (the label + the note)
    for pin in (
        "preprocessStrings.checkboxLabel",
        "preprocessStrings.policyNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "preprocess"' in src
    # the toggle's VALUE stays machine (the checked state binding)
    assert "checked={preprocess}" in src
    assert "setPreprocess(event.target.checked)" in src


def test_the_ml_preprocess_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlPreprocess`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (preprocess, train_model) kept
    Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlPreprocess")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlPreprocess")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 2

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["checkboxLabel"] == (
        "preprocess (imputation + standardization inside the fitted "
        "pipeline)"
    )
    assert en_branch["policyNote"] == (
        "On, the train engine wraps the estimator in its own "
        "preprocessing pipeline (missing-value imputation and scaling "
        "fitted on the training folds only); off, the raw numeric "
        "feature matrix goes straight to the estimator — the backend's "
        "own train_model policy either way."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "preprocess" in fa_branch["checkboxLabel"], "preprocess"
    assert "train_model" in fa_branch["policyNote"], "train_model"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_preprocess_ride_is_pinned() -> None:
    """The ML Preprocess lane's vitest twin carries the frozen-anchor,
    runtime-switch, Persian-from-start, and machine-toggle assertions
    so the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLPreprocess.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # runtime switch with the tokens Latin, the Persian-from-start
    # drive, the machine toggle)
    for pin in (
        "en.mlPreprocess.checkboxLabel",
        "en.mlPreprocess.policyNote",
        "fa.mlPreprocess.checkboxLabel",
        "fa.mlPreprocess.policyNote",
        "Object.keys(fa.mlPreprocess)",
        "getByRole(\"checkbox\")",
        "(box as HTMLInputElement).checked",
        "پیش‌پردازش",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"



# ---------------------------------------------------------------------------
# part27 Phase 6, flight 20 — the DL page-body's Preprocess lane (the
# Deep Learning workspace continuing, the four-rounds firing opening):
# the stage's own prose — the empty-state pointer and the no-toggle
# honesty note (the {0} slot carrying the machine column count) — rides
# the live ``dlPreprocess`` branch.


def test_the_dl_preprocess_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Preprocess lane — the empty-state
    pointer and the no-toggle policy note — through the live
    ``dlPreprocess`` branch, with the column-count VALUE riding the
    template's {0} slot machine (the loader's own count, never
    localized) — a re-frozen English literal in the page is a red
    test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlPreprocess" in src
    assert "preprocessStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Select a dataset above — its numeric feature matrix is" not in src, (
        "the empty-state pointer re-froze"
    )
    assert "There is no preprocess toggle on this lane" not in src, (
        "the no-toggle policy note re-froze"
    )
    # the lookup render sites (the pointer + the note template)
    for pin in (
        "preprocessStrings.emptyState",
        "preprocessStrings.policyNoteTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "preprocess"' in src
    # the machine column-count slot rides fmtN (the VALUE stays machine)
    assert "fmtN(preprocessStrings.policyNoteTemplate" in src
    assert "String(selected.n_features)" in src


def test_the_dl_preprocess_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlPreprocess`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST /api/v1/dl/train, fit,
    torch) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlPreprocess")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlPreprocess")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 2

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["emptyState"] == (
        "Select a dataset above — its numeric feature matrix is what "
        "the network trains on."
    )
    assert en_branch["policyNoteTemplate"] == (
        "There is no preprocess toggle on this lane — that is the "
        "backend's own design, stated honestly: the DL train route "
        "(`POST /api/v1/dl/train`) passes the dataset's numeric feature "
        "matrix straight to the torch estimator, whose own `fit` "
        "standardises per-feature on the training rows only (and "
        "regression targets too), so the validation split never leaks "
        "into the scaling — the estimator's internal policy, not a "
        "page-side pretence. Non-numeric columns were already dropped "
        "by the loader (stage 2's count); the matrix the network sees "
        "is the {0}-column numeric frame."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("POST /api/v1/dl/train", "`fit`", "torch"):
        assert token in fa_branch["policyNoteTemplate"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_preprocess_ride_is_pinned() -> None:
    """The DL Preprocess lane's vitest twin carries the frozen-anchor,
    runtime-switch, machine-slot, and Persian-from-start assertions
    so the ride cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLPreprocess.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # runtime switch with the tokens Latin, the machine slot flip,
    # the Persian-from-start drive)
    for pin in (
        "en.dlPreprocess.emptyState",
        "fa.dlPreprocess.emptyState",
        "Object.keys(fa.dlPreprocess)",
        "POST /api/v1/dl/train",
        "the 2-column numeric frame",
        "the 5-column numeric frame",
        "قابِ عددیِ 2-ستونی",
        "پیش‌پردازش",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6, flight 21 — the ML page-body's Split/CV configure lane
# (the Machine Learning workspace continuing, the second round of the
# four-rounds firing): the stage's own prose — the SuggestedValueInput
# labels and explanations (CV folds, Random seed, Held-out size), the
# tune toggle's label, the n_jobs policy note, the split-strategy label
# with its none-option display, the conditional SMILES/group column
# labels with their placeholder options, the group-required note, and
# the closing policy note — rides the live ``mlSplitCV`` branch.


def test_the_ml_split_cv_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Split/CV configure lane through the live
    ``mlSplitCV`` branch: the labels, the explanations, the notes and
    the strategy-none display; the strategy option NAMES and the
    n_jobs field label are backend vocabulary and stay machine
    (page-local) — a re-frozen English literal in the page is a red
    test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlSplitCV" in src
    assert "splitStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    # (the JSX attribute forms moved; the OTHER lanes' own
    # object-property "CV folds" fields stay frozen until their lanes
    # land — the r490 lesson)
    assert 'label="CV folds"' not in src, "the CV-folds label re-froze"
    assert 'label="Random seed"' not in src, "the random-seed label re-froze"
    assert 'label="Held-out size"' not in src, "the held-out label re-froze"
    assert '"split strategy"' not in src, "the strategy label re-froze"
    assert "tune (hyperparameter search)" not in src, "the tune label re-froze"
    assert "n_jobs: parallel workers for training." not in src, (
        "the n_jobs note re-froze"
    )
    assert "none (train on the full frame)" not in src, (
        "the strategy-none display re-froze"
    )
    assert "The group strategy needs an explicit group column" not in src, (
        "the group-required note re-froze"
    )
    assert "The cv folds (2-10), the hyperparameter search toggle" not in src, (
        "the closing policy note re-froze"
    )
    # the lookup render sites (the labels, the notes, the options)
    for pin in (
        "splitStrings.cvFoldsLabel",
        "splitStrings.cvFoldsExplanation",
        "splitStrings.tuneLabel",
        "splitStrings.nJobsNote",
        "splitStrings.randomSeedLabel",
        "splitStrings.randomSeedExplanation",
        "splitStrings.splitStrategyLabel",
        "splitStrings.strategyNone",
        "splitStrings.smilesColumnLabel",
        "splitStrings.smilesAutoDetect",
        "splitStrings.groupColumnLabel",
        "splitStrings.groupColumnSelect",
        "splitStrings.heldOutSizeLabel",
        "splitStrings.heldOutSizeExplanation",
        "splitStrings.groupColumnRequiredNote",
        "splitStrings.policyNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "configure-split-cv"' in src
    # the machine vocabulary stays page-local (never dictionary chrome)
    assert '<option value="random">random</option>' in src
    assert '<option value="kennard_stone">kennard_stone</option>' in src
    assert "                n_jobs\n" in src


def test_the_ml_split_cv_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlSplitCV`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (n_jobs, cv_mean, cv_std,
    TrainRequest, ml/splits, Bemis–Murcko) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlSplitCV")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlSplitCV")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 16

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["cvFoldsLabel"] == "CV folds"
    assert en_branch["cvFoldsExplanation"] == (
        "K-fold cross-validation refits the estimator k times and "
        "averages the held-out fold scores — cv_mean and cv_std "
        "estimate generalization."
    )
    assert en_branch["tuneLabel"] == "tune (hyperparameter search)"
    assert en_branch["splitStrategyLabel"] == "split strategy"
    assert en_branch["strategyNone"] == "none (train on the full frame)"
    assert en_branch["groupColumnRequiredNote"] == (
        "The group strategy needs an explicit group column — group "
        "labels are never guessed."
    )
    assert en_branch["policyNote"].endswith(
        "— the carve, its sides and its group census ride the train "
        "answer and the run record."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "tune" in fa_branch["tuneLabel"], "tune"
    assert "none" in fa_branch["strategyNone"], "none"
    for token in ("n_jobs", "BLAS", "-1"):
        assert token in fa_branch["nJobsNote"], token
    for token in ("cv_mean", "cv_std"):
        assert token in fa_branch["cvFoldsExplanation"], token
    for token in ("TrainRequest", "ml/splits", "Bemis–Murcko"):
        assert token in fa_branch["policyNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_split_cv_ride_is_pinned() -> None:
    """The ML Split/CV lane's vitest twin carries the frozen-anchor,
    runtime-switch, machine-knob, conditional-strategy, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLSplitCV.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # runtime switch with the tokens Latin, the machine knobs, the
    # conditional lanes, the data guards)
    for pin in (
        "en.mlSplitCV.cvFoldsLabel",
        "en.mlSplitCV.policyNote",
        "fa.mlSplitCV.cvFoldsLabel",
        "fa.mlSplitCV.groupColumnRequiredNote",
        "Object.keys(fa.mlSplitCV)",
        "getByLabelText(\"n_jobs\")",
        "toHaveValue(\"5\")",
        "getByRole(\"option\", { name: \"random\" })",
        "cv_mean",
        "TrainRequest",
        "پیکربندی",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6, flight 22 — the DL page-body's Select Architecture lane
# (the Deep Learning workspace continuing, the third round of the
# four-rounds firing): the stage's own prose — the catalog table's six
# column headers, the GPU cell template and fallback, the selected-row
# marker, the task-mismatch cell with its tooltip template, the two
# empty-catalog rows, the table note, and the selected-entry card's
# description/GPU/signature templates — rides the live ``dlArchitecture``
# branch.


def test_the_dl_architecture_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Select Architecture lane through the
    live ``dlArchitecture`` branch: the headers, the GPU cell and its
    fallback, the selected marker, the mismatch cell and tooltip, the
    empty-catalog rows, the table note, and the selected-entry card's
    templates — a re-frozen English literal in the page is a red
    test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlArchitecture" in src
    assert "archStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert '"Network", "Class", "Task", "Engine"' not in src, (
        "the header array re-froze"
    )
    assert "GPU: not stated by this catalog" not in src, (
        "the GPU fallback re-froze"
    )
    assert "task mismatch — the backend" not in src, "the mismatch cell re-froze"
    assert "the torch catalog carried no entries" not in src, (
        "the empty-catalog row re-froze"
    )
    assert "The four tabular torch families" not in src, (
        "the table note re-froze"
    )
    assert "The full signature defaults — Configure Model" not in src, (
        "the signature note re-froze"
    )
    assert "GPU support: this catalog entry states no GPU" not in src, (
        "the GPU-support fallback re-froze"
    )
    # the lookup render sites (the headers, the cells, the notes)
    for pin in (
        "archStrings.headerNetwork",
        "archStrings.headerSignatureDefaults",
        "archStrings.gpuCellTemplate",
        "archStrings.gpuNotStated",
        "archStrings.selectedMarker",
        "archStrings.mismatchCell",
        "archStrings.mismatchTitleTemplate",
        "archStrings.catalogFailedRow",
        "archStrings.catalogEmptyRow",
        "archStrings.tableNote",
        "archStrings.cardDescriptionTemplate",
        "archStrings.gpuSupportTemplate",
        "archStrings.gpuSupportNotStated",
        "archStrings.signatureNoteTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "select-architecture"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(archStrings.gpuCellTemplate" in src
    assert "fmtN(archStrings.mismatchTitleTemplate" in src
    assert "fmtN(archStrings.cardDescriptionTemplate" in src
    assert "fmtN(archStrings.gpuSupportTemplate" in src
    assert "fmtN(archStrings.signatureNoteTemplate" in src
    assert "DL_HYPERPARAM_KEYS.join" in src


def test_the_dl_architecture_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlArchitecture`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (torch, 422) kept Latin
    inside the Persian prose — except the two canonical-token keys
    (the GPU header and the GPU cell template) which keep the
    canonical Latin form in BOTH locales (the CPU/RAM/PID/GPU rule).
    """
    en_branch = _ts_branch(I18N / "en.ts", "dlArchitecture")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlArchitecture")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 18

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["headerNetwork"] == "Network"
    assert en_branch["headerSignatureDefaults"] == "Signature defaults"
    assert en_branch["gpuCellTemplate"] == "GPU: {0} — {1}"
    assert en_branch["selectedMarker"] == "selected"
    assert en_branch["mismatchCell"] == "task mismatch — the backend's 422"
    assert en_branch["mismatchTitleTemplate"] == (
        "network {0} is a {1} family but the dataset is {2}"
    )
    assert en_branch["catalogEmptyRow"] == "the torch catalog carried no entries"
    assert en_branch["tableNote"] == (
        "The four tabular torch families from the backend's live "
        "catalog — the defaults column is read off the class "
        "signatures server-side (one source of truth, never "
        "re-declared here). A network whose task differs from the "
        "selected dataset's stays disabled with the backend's own "
        "refusal reason."
    )
    assert en_branch["cardDescriptionTemplate"] == "{0} · engine {1} · {2}"
    assert en_branch["signatureNoteTemplate"].startswith(
        "The full signature defaults — Configure Model and Configure "
        "Training below start from these;"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "torch" in fa_branch["catalogEmptyRow"], "torch"
    assert "422" in fa_branch["mismatchCell"], "422"
    assert "422" in fa_branch["signatureNoteTemplate"], "422"

    # the two canonical-token keys keep the Latin form in BOTH locales
    assert fa_branch["headerGpu"] == en_branch["headerGpu"] == "GPU"
    assert fa_branch["gpuCellTemplate"] == en_branch["gpuCellTemplate"]

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    canonical = {"headerGpu", "gpuCellTemplate"}
    for key, value in fa_branch.items():
        if key in canonical:
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_architecture_ride_is_pinned() -> None:
    """The DL Select Architecture lane's vitest twin carries the
    frozen-anchor, machine-row, mismatch-tooltip, runtime-switch,
    empty-catalog, and Persian-from-start assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLArchitecture.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the mismatch tooltip, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlArchitecture.tableNote",
        "en.dlArchitecture.selectedMarker",
        "en.dlArchitecture.mismatchCell",
        "fa.dlArchitecture.headerNetwork",
        "fa.dlArchitecture.catalogEmptyRow",
        "Object.keys(fa.dlArchitecture)",
        "GPU: cpu-first — device",
        "network deep_mlp_classifier is a classification family but the dataset is regression",
        "pharmaml.ml.neural · engine torch · classification",
        "انتخاب معماری",
        "headerGpu",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6, flight 23 — the ML page-body's Select Algorithm lane (the
# Machine Learning workspace continuing, the fourth round of the
# four-rounds firing closing): the stage's own prose — the empty-state
# pointer, the task-filter line with its busy suffix, the catalog table's
# four column headers, the availability vocabulary with the requires
# template, the empty-catalog row, and the one-source-of-truth table note
# — rides the live ``mlAlgorithm`` branch.


def test_the_ml_algorithm_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Select Algorithm lane through the live
    ``mlAlgorithm`` branch: the headers, the task-filter line, the
    availability vocabulary, the requires template, the empty-catalog
    row, and the table note; the MEASURED compute note stays machine
    (the host's own report, rendered verbatim, never localized) — a
    re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlAlgorithm" in src
    assert "algorithmStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Select a dataset whose task is one of the registry" not in src, (
        "the empty-state pointer re-froze"
    )
    assert '"task filter: "' not in src, "the task-filter lead re-froze"
    assert '" — fetching the catalog…"' not in src, "the busy suffix re-froze"
    assert '"Name", "Task", "Available", "Notes"' not in src, (
        "the header array re-froze"
    )
    assert '"yes" : "unavailable"' not in src, "the availability re-froze"
    assert "The registry catalog returned no entries" not in src, (
        "the empty-catalog row re-froze"
    )
    assert "One source of truth: the backend" not in src, (
        "the table note re-froze"
    )
    # the lookup render sites (the headers, the filter, the cells, the rows)
    for pin in (
        "algorithmStrings.emptyState",
        "algorithmStrings.taskFilterTemplate",
        "algorithmStrings.fetchingCatalog",
        "algorithmStrings.headerName",
        "algorithmStrings.headerTask",
        "algorithmStrings.headerAvailable",
        "algorithmStrings.headerNotes",
        "algorithmStrings.availableYes",
        "algorithmStrings.availableUnavailable",
        "algorithmStrings.requiresTemplate",
        "algorithmStrings.catalogEmptyRow",
        "algorithmStrings.tableNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "select-algorithm"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(algorithmStrings.taskFilterTemplate" in src
    assert "fmtN(algorithmStrings.requiresTemplate" in src
    # the MEASURED compute note stays machine (rendered verbatim)
    assert "{computeNote}" in src


def test_the_ml_algorithm_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAlgorithm`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (classification / regression,
    list_models) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAlgorithm")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAlgorithm")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["emptyState"] == (
        "Select a dataset whose task is one of the registry's two "
        "(classification / regression) — the catalog filter syncs with "
        "the dataset's own task."
    )
    assert en_branch["taskFilterTemplate"] == "task filter: {0}"
    assert en_branch["fetchingCatalog"] == " — fetching the catalog…"
    assert en_branch["availableYes"] == "yes"
    assert en_branch["availableUnavailable"] == "unavailable"
    assert en_branch["requiresTemplate"] == " (requires {0})"
    assert en_branch["catalogEmptyRow"] == (
        "The registry catalog returned no entries for this task."
    )
    assert en_branch["tableNote"] == (
        "One source of truth: the backend's own list_models projection "
        "(name, task, available, requires, notes). Unavailable entries "
        "stay visible, disabled — their optional dependency is not "
        "built into this offline bundle, and no request fires for them."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "classification / regression" in fa_branch["emptyState"]
    assert "list_models" in fa_branch["tableNote"], "list_models"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_algorithm_ride_is_pinned() -> None:
    """The ML Select Algorithm lane's vitest twin carries the
    frozen-anchor, runtime-switch, machine-row, selection-drive,
    empty-catalog, and Persian-from-start assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLAlgorithm.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the runtime switch, the selection drive, the
    # data guards)
    for pin in (
        "en.mlAlgorithm.tableNote",
        "en.mlAlgorithm.emptyState",
        "fa.mlAlgorithm.headerName",
        "fa.mlAlgorithm.catalogEmptyRow",
        "Object.keys(fa.mlAlgorithm)",
        "task filter: classification",
        "unavailable (requires xgboost)",
        "ناموجود (نیازمندِ xgboost)",
        "random_forest",
        "list_models",
        "Train the model",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
