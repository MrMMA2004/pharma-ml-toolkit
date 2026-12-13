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
# ---------------------------------------------------------------------------
# part27 Phase 6, flights 25/29/33/37/39 (rounds r502/r504/r506/r508/r510 —
# the thirty-rounds firing continuing) — the ML page-body's five lanes:
# the Configure Hyperparameters lane, the Train lane, the Evaluate lane,
# the Compare lane, and the Applicability Domain stage's five analyze
# cards ride the live locale through the ``mlHyperparameters``/
# ``mlTrain``/``mlEvaluate``/``mlCompare``/``mlApplicabilityDomain``
# branches. (Staged for the tests/test_frontend_i18n.py merge — the
# constants _read/_ts_branch/I18N/ML_PAGE/FRONTEND are the main file's
# own, defined near the top.)
# ---------------------------------------------------------------------------


def test_the_ml_hyperparameters_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Configure Hyperparameters lane through
    the live ``mlHyperparameters`` branch: the model_params field's
    label (the request key staying Latin inside the prose), the
    textarea's placeholder (the machine JSON example riding verbatim),
    and the closing policy note; the textarea's own VALUE and the
    validation alert stay machine — a re-frozen English literal in the
    page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlHyperparameters" in src
    assert "hyperparamStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "model_params (JSON object of estimator parameter overrides)" not in src, (
        "the field label re-froze"
    )
    assert "or empty for the registry defaults" not in src, (
        "the placeholder re-froze"
    )
    assert "Hyperparameter overrides pin the estimator" not in src, (
        "the policy note re-froze"
    )
    # the lookup render sites
    for pin in (
        "hyperparamStrings.fieldLabel",
        "hyperparamStrings.placeholderExample",
        "hyperparamStrings.policyNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "configure-hyperparameters"' in src
    # the machine validation alert stays machine (rendered verbatim)
    assert "{modelParamsError}" in src


def test_the_ml_hyperparameters_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlHyperparameters`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (model_params, the JSON example,
    tune) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlHyperparameters")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlHyperparameters")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 3

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["fieldLabel"] == (
        "model_params (JSON object of estimator parameter overrides)"
    )
    assert en_branch["placeholderExample"] == (
        '{"max_depth": 6} or empty for the registry defaults'
    )
    assert en_branch["policyNote"] == (
        "Hyperparameter overrides pin the estimator's own capacity "
        "knobs — tree depth, regularisation strength, iteration counts "
        "— before the fit; empty leaves the registry's defaults in "
        "force. Validated on submit: the text must parse as a JSON "
        "object of parameter overrides, or stay empty — invalid JSON "
        "never leaves the page. With tune on, the registry's own "
        "hyperparameter search runs over its default grid; these "
        "overrides pin the estimator's fixed parameters either way."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "model_params" in fa_branch["fieldLabel"]
    assert '{"max_depth": 6}' in fa_branch["placeholderExample"]
    assert "tune" in fa_branch["policyNote"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_hyperparameters_ride_is_pinned() -> None:
    """The Configure Hyperparameters lane's vitest twin carries the
    frozen-anchor, runtime-switch, machine-value, Persian-from-start,
    and data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLHyperparameters.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlHyperparameters.fieldLabel",
        "en.mlHyperparameters.policyNote",
        "fa.mlHyperparameters.fieldLabel",
        "fa.mlHyperparameters.placeholderExample",
        "Object.keys(fa.mlHyperparameters)",
        "بازنویسی‌های ابرپارامتر",
        "model_params",
        '{"max_depth": 6}',
        "پیکربندیِ ابرپارامترها",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_train_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Train lane through the live ``mlTrain``
    branch: the Train button with its busy label, the result-relay note,
    the split-carve readout templates (the summary line, the group
    census suffix, the zero-shared carve verdict with its scaffold/
    group suffixes and the cv tail, the leakage verdict, the carve-sizes
    title), and the selection line's display fragments (inferred / on /
    off / the two split suffixes); the selection line's request-key
    lead itself stays machine, exactly the n_jobs precedent — a
    re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlTrain" in src
    assert "mlTrainStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the OTHER stages' own literals
    # stay frozen until their lanes land)
    assert 'task {selectedTask ?? "inferred"}' not in src, (
        "the selection line's task fragment re-froze"
    )
    assert " · split full frame" not in src, "the full-frame suffix re-froze"
    assert "Train the model" not in src, "the train button re-froze"
    assert "The train job registers the fitted model" not in src, (
        "the result-relay note re-froze"
    )
    assert "0 shared groups across the sides" not in src, (
        "the honest-carve verdict re-froze"
    )
    assert "a leakage verdict, not a warning" not in src, (
        "the leakage verdict re-froze"
    )
    assert "carve sizes — train versus held-out rows" not in src, (
        "the carve-sizes title re-froze"
    )
    assert "Bemis–Murcko families kept whole" not in src, (
        "the scaffold suffix re-froze"
    )
    assert "The cv scores below are computed over the carved" not in src, (
        "the cv tail re-froze"
    )
    # the lookup render sites
    for pin in (
        "mlTrainStrings.taskInferred",
        "mlTrainStrings.tuneOn",
        "mlTrainStrings.tuneOff",
        "mlTrainStrings.splitCarvedSuffixTemplate",
        "mlTrainStrings.splitFullFrameSuffix",
        "mlTrainStrings.trainButton",
        "mlTrainStrings.submittingLabel",
        "mlTrainStrings.resultRelayNote",
        "mlTrainStrings.splitSummaryTemplate",
        "mlTrainStrings.groupCensusSuffixTemplate",
        "mlTrainStrings.carveZeroSharedLead",
        "mlTrainStrings.carveScaffoldSuffixTemplate",
        "mlTrainStrings.carveGroupSuffixTemplate",
        "mlTrainStrings.carveCvNoteTail",
        "mlTrainStrings.sharedGroupsLeakageTemplate",
        "mlTrainStrings.carveSizesTitle",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "train"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(mlTrainStrings.splitSummaryTemplate" in src
    assert "fmtN(mlTrainStrings.sharedGroupsLeakageTemplate" in src
    # the selection line's request-key lead stays machine page-local
    assert "n_jobs {nJobs}" in src
    # the JobRunCard's own result label stays machine
    assert 'resultLabel="the trained model view"' in src


def test_the_ml_train_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlTrain`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (strategy=, seed, split, Bemis–Murcko, cv,
    best_params, fit_seconds) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlTrain")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlTrain")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 16

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["taskInferred"] == "inferred"
    assert en_branch["tuneOn"] == "on"
    assert en_branch["tuneOff"] == "off"
    assert en_branch["splitCarvedSuffixTemplate"] == " · split {0} (held-out {1})"
    assert en_branch["splitFullFrameSuffix"] == " · split full frame"
    assert en_branch["trainButton"] == "Train the model"
    assert en_branch["submittingLabel"] == "Submitting…"
    assert en_branch["resultRelayNote"] == (
        "The train job registers the fitted model in the session's "
        "model store and relays its view — name, cv scores, "
        "best_params, fit_seconds — through the authoritative REST "
        "result."
    )
    assert en_branch["splitSummaryTemplate"] == (
        "strategy={0} · held-out size {1} · seed {2} · train {3} of {4} "
        "rows · held-out {5}"
    )
    assert en_branch["groupCensusSuffixTemplate"] == (
        " · {0} train groups · {1} held-out groups"
    )
    assert en_branch["carveZeroSharedLead"] == (
        "0 shared groups across the sides — the honest carve"
    )
    assert en_branch["carveScaffoldSuffixTemplate"] == (
        " (Bemis–Murcko families kept whole over “{0}”)"
    )
    assert en_branch["carveGroupSuffixTemplate"] == " (cohorts kept whole over “{0}”)"
    assert en_branch["carveCvNoteTail"] == (
        ". The cv scores below are computed over the carved train side "
        "only."
    )
    assert en_branch["sharedGroupsLeakageTemplate"] == (
        "{0} shared groups across the sides — a leakage verdict, not a "
        "warning."
    )
    assert en_branch["carveSizesTitle"] == (
        "carve sizes — train versus held-out rows"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "split" in fa_branch["splitCarvedSuffixTemplate"]
    assert "split" in fa_branch["splitFullFrameSuffix"]
    assert "best_params" in fa_branch["resultRelayNote"]
    assert "fit_seconds" in fa_branch["resultRelayNote"]
    assert "strategy=" in fa_branch["splitSummaryTemplate"]
    assert "seed" in fa_branch["splitSummaryTemplate"]
    assert "Bemis–Murcko" in fa_branch["carveScaffoldSuffixTemplate"]
    assert "cv" in fa_branch["carveCvNoteTail"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_train_ride_is_pinned() -> None:
    """The Train lane's vitest twin carries the frozen-anchor,
    machine-selection-line, runtime-switch, completed-relay (the carve
    readout riding the templates), Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLTrain.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlTrain.trainButton",
        "fa.mlTrain.trainButton",
        "en.mlTrain.resultRelayNote",
        "en.mlTrain.carveSizesTitle",
        "fa.mlTrain.carveSizesTitle",
        "Object.keys(fa.mlTrain)",
        "فروشگاهِ مدلِ نشست",
        "split قابِ کامل",
        "تراشِ صادقانه",
        "گروهِ آموزش",
        "Bemis–Murcko",
        "best_params",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_evaluate_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Evaluate lane through the live
    ``mlEvaluate`` branch: the model-selector label with its select…
    placeholder, the predict button with its busy label, the result
    line, the two table headers (one per table), the rows-shown note,
    the probabilities chrome (the title, the class chips, the rows
    note), the no-probabilities note, and the empty-state pointer; the
    bare predict_proba checkbox token and the p(cls) column heads stay
    machine, page-local — a re-frozen English literal in the page is a
    red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlEvaluate" in src
    assert "mlEvalStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Trained model" not in src, "the selector label re-froze"
    assert 'value="">select…</option>' not in src, "the placeholder re-froze"
    assert "Inspect predictions" not in src, "the predict button re-froze"
    assert "rows predicted" not in src, "the result line re-froze"
    assert "the backend keeps the authoritative prediction set" not in src, (
        "the rows-shown note re-froze"
    )
    assert "Probabilities (predict_proba over the classes)" not in src, (
        "the probabilities title re-froze"
    )
    assert "probability rows × first" not in src, (
        "the probabilities rows note re-froze"
    )
    assert "does not expose predict_proba" not in src, (
        "the no-probabilities note re-froze"
    )
    assert "the predict lane runs sync in dataset mode" not in src, (
        "the empty-state pointer re-froze"
    )
    # the lookup render sites
    for pin in (
        "mlEvalStrings.modelSelectLabel",
        "mlEvalStrings.modelSelectPlaceholder",
        "mlEvalStrings.predictButton",
        "mlEvalStrings.predictingLabel",
        "mlEvalStrings.resultLineTemplate",
        "mlEvalStrings.headerRow",
        "mlEvalStrings.headerPrediction",
        "mlEvalStrings.rowsShownNoteTemplate",
        "mlEvalStrings.probabilitiesTitle",
        "mlEvalStrings.classChipTemplate",
        "mlEvalStrings.probabilitiesRowsNoteTemplate",
        "mlEvalStrings.noProbabilitiesNote",
        "mlEvalStrings.emptyState",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "evaluate-predictions"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(mlEvalStrings.resultLineTemplate" in src
    assert "fmtN(mlEvalStrings.probabilitiesRowsNoteTemplate" in src
    # the bare request token + the payload's own column heads stay
    # machine page-local (the n_jobs precedent)
    assert "predict_proba" in src
    assert "p({String(cls)})" in src


def test_the_ml_evaluate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlEvaluate`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine token predict_proba kept Latin inside
    the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlEvaluate")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlEvaluate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 13

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["modelSelectLabel"] == "Trained model"
    assert en_branch["modelSelectPlaceholder"] == "select…"
    assert en_branch["predictButton"] == "Inspect predictions"
    assert en_branch["predictingLabel"] == "Predicting…"
    assert en_branch["resultLineTemplate"] == (
        "model {0} over dataset {1} · {2} rows predicted"
    )
    assert en_branch["headerRow"] == "row"
    assert en_branch["headerPrediction"] == "prediction"
    assert en_branch["rowsShownNoteTemplate"] == (
        "20 of {0} rows shown — the backend keeps the authoritative "
        "prediction set; the Export stage registers the full rows as "
        "the table artifact."
    )
    assert en_branch["probabilitiesTitle"] == (
        "Probabilities (predict_proba over the classes)"
    )
    assert en_branch["classChipTemplate"] == "class {0}"
    assert en_branch["probabilitiesRowsNoteTemplate"] == (
        "20 of {0} probability rows × first {1} of {2} classes shown — "
        "the authoritative matrices stay in the prediction payload; "
        "Export carries them."
    )
    assert en_branch["noProbabilitiesNote"] == (
        "No probabilities block in this answer — either the toggle was "
        "off, or the estimator does not expose predict_proba (the "
        "backend refuses that combination with its own 422 detail)."
    )
    assert en_branch["emptyState"] == (
        "The predict lane runs sync in dataset mode over the selected "
        "dataset's feature matrix; a model without predict_proba "
        "answers the backend's honest refusal verbatim in the error "
        "banner above."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "predict_proba" in fa_branch["probabilitiesTitle"]
    assert "predict_proba" in fa_branch["noProbabilitiesNote"]
    assert "422" in fa_branch["noProbabilitiesNote"]
    assert "predict_proba" in fa_branch["emptyState"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_evaluate_ride_is_pinned() -> None:
    """The Evaluate lane's vitest twin carries the frozen-anchor,
    machine-row, runtime-switch, toggle-drive, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLEvaluate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlEvaluate.modelSelectLabel",
        "en.mlEvaluate.predictButton",
        "en.mlEvaluate.probabilitiesTitle",
        "fa.mlEvaluate.modelSelectLabel",
        "fa.mlEvaluate.emptyState",
        "Object.keys(fa.mlEvaluate)",
        "24 ردیف پیش‌بینی شد",
        "کلاس 0",
        "20 از 24 ردیفِ احتمال",
        "predict_proba",
        "p(0)",
        "predictProba: false",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_compare_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Compare lane through the live
    ``mlCompare`` branch: the refresh button, the session count
    template, the table's chrome column headers (Name / Task / Created
    — the payload's own projection headers model_id, CV mean, CV std,
    CV scores, fit s, train rows stay machine page-local), the empty
    row, and the sort note — a re-frozen English literal in the page is
    a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlCompare" in src
    assert "compareStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Refresh the trained registry" not in src, (
        "the refresh button re-froze"
    )
    assert "models trained this session" not in src, (
        "the session count re-froze"
    )
    assert '"Name", "model_id", "Task"' not in src, (
        "the header array re-froze"
    )
    assert "No trained models in this session yet" not in src, (
        "the empty row re-froze"
    )
    assert "Sorted by CV mean over the session registry" not in src, (
        "the sort note re-froze"
    )
    # the lookup render sites
    for pin in (
        "compareStrings.refreshButton",
        "compareStrings.sessionCountTemplate",
        "compareStrings.headerName",
        "compareStrings.headerTask",
        "compareStrings.headerCreated",
        "compareStrings.emptyRow",
        "compareStrings.sortNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "compare"' in src
    # the machine slot rides fmtN (the registry count stays machine)
    assert "fmtN(compareStrings.sessionCountTemplate" in src
    # the payload's own projection headers stay machine page-local,
    # riding the REAL interleaved render line (the chrome lookups and
    # the machine headers alternate inside the one array)
    assert (
        '[compareStrings.headerName, "model_id", compareStrings.headerTask,'
        ' "CV mean", "CV std", "CV scores", "fit s", "train rows",'
        " compareStrings.headerCreated]"
        in src
    )


def test_the_ml_compare_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlCompare`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (CV mean, tune) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlCompare")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlCompare")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 7

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["refreshButton"] == "Refresh the trained registry"
    assert en_branch["sessionCountTemplate"] == (
        "{0} models trained this session"
    )
    assert en_branch["headerName"] == "Name"
    assert en_branch["headerTask"] == "Task"
    assert en_branch["headerCreated"] == "Created"
    assert en_branch["emptyRow"] == (
        "No trained models in this session yet — train one in stage 7."
    )
    assert en_branch["sortNote"] == (
        "Sorted by CV mean over the session registry's own CV columns — "
        "models without CV (tune off, or the semi-supervised registry "
        "entries) show — and sort last. Selecting a row arms the "
        "Evaluate and Applicability Domain stages with that model's "
        "view."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "CV mean" in fa_branch["sortNote"]
    assert "tune" in fa_branch["sortNote"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_compare_ride_is_pinned() -> None:
    """The Compare lane's vitest twin carries the frozen-anchor,
    machine-row, runtime-switch, refresh/row-click drive, empty-registry,
    and data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLCompare.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlCompare.refreshButton",
        "fa.mlCompare.refreshButton",
        "en.mlCompare.sortNote",
        "fa.mlCompare.emptyRow",
        "Object.keys(fa.mlCompare)",
        "2 models trained this session",
        "2 مدل در این نشست آموزش دیده است",
        "مرتب‌شده با CV mean",
        "0.9050",
        "tm-cv",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_applicability_domain_lane_consumes_the_dictionary() -> None:
    """The ML page renders its Applicability Domain stage's five analyze
    cards through the live ``mlApplicabilityDomain`` branch: the
    no-model empty-state pointer; the ensemble analyze card (the
    assemble button, the model line, the assembly line with its
    truncated/skipped suffixes, the two toggles, the analyze button
    with its busy label, the analyze note with the {0} machine feature
    cap); the leverage/Williams lane; the distance-only kNN lane (with
    its verdict line and the inside/outside verdicts); the domain-box
    check (with its bridge chrome and the not-checked/outside/below/
    above verdicts); and the drift lane (its five labels with their
    options, the thresholds vocabulary riding the note's {0} slot, the
    headline templates, the chart title, the empty note, and the
    reference line); the k/percentile/n_models/metric field labels, the
    kNN frame's own column names, the drift table's payload headers, and
    the plot aria chrome stay machine, page-local — a re-frozen English
    literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlApplicabilityDomain" in src
    assert "adStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the OTHER stages' own literals
    # stay frozen until their lanes land)
    assert "the AD analysis runs over that model" not in src, (
        "the empty-state pointer re-froze"
    )
    assert "rows assembled from the first ≤500 rows per feature column" not in src, (
        "the assembly line re-froze"
    )
    assert '"Assemble x_test"' not in src, "the assemble button re-froze"
    assert '"bootstrap uncertainty"' not in src, "the uncertainty toggle re-froze"
    assert '"figure artifact"' not in src, "the figure toggle re-froze"
    assert "The analyze lane runs as a managed job" not in src, (
        "the analyze note re-froze"
    )
    assert "Leverage / Williams lane" not in src, "the Williams header re-froze"
    assert "no residual scale to standardize" not in src, (
        "the not-regression note re-froze"
    )
    assert "The hat-matrix leverage" not in src, "the Williams note re-froze"
    assert (
        "the SAME assembled x_test (the query rows' leverage-only "
        "extrapolation verdicts)"
    ) not in src, "the over-x_test phrase re-froze"
    assert "Distance-only AD (kNN)" not in src, "the kNN header re-froze"
    assert "x_train (≥10 rows, one per line)" not in src, (
        "the kNN train label re-froze"
    )
    assert "POST /api/v1/applicability-domain/knn — StandardScaler" not in src, (
        "the kNN note re-froze"
    )
    assert "Domain-box check" not in src, "the box header re-froze"
    assert "the persisted bundle's metadata JSON (the sidecar save_model" not in src, (
        "the box metadata label re-froze"
    )
    assert "no dataset (paste the rows)" not in src, (
        "the box none-option re-froze"
    )
    assert "A metadata block without a box answers" not in src, (
        "the box note re-froze"
    )
    assert "Data-drift check (PSI + KS)" not in src, "the drift header re-froze"
    assert '"score drift before you trust the metrics"' not in src, (
        "the drift badge re-froze"
    )
    assert "the current batch (new dataset)" not in src, (
        "the drift current label re-froze"
    )
    assert "Score the drift" not in src, "the drift button re-froze"
    assert "the credit-risk verdicts (" not in src, (
        "the drift note re-froze"
    )
    assert "PSI < 0.1" not in src, "the drift thresholds default re-froze"
    assert "PSI by feature (worst first)" not in src, (
        "the drift chart title re-froze"
    )
    assert "the honest empty answer, never a verdict" not in src, (
        "the drift empty note re-froze"
    )
    # the lookup render sites
    for pin in (
        "adStrings.emptyState",
        "adStrings.assembleButton",
        "adStrings.modelLineTemplate",
        "adStrings.assemblyLineTemplate",
        "adStrings.assemblyTruncatedNote",
        "adStrings.assemblySkippedSuffixTemplate",
        "adStrings.uncertaintyToggleLabel",
        "adStrings.figureToggleLabel",
        "adStrings.analyzeButton",
        "adStrings.submittingLabel",
        "adStrings.analyzeNoteTemplate",
        "adStrings.williamsHeader",
        "adStrings.williamsBadge",
        "adStrings.williamsNotRegressionNote",
        "adStrings.residualLimitLabel",
        "adStrings.williamsButton",
        "adStrings.williamsNoteTemplate",
        "adStrings.williamsOverXTest",
        "adStrings.williamsOverTrainOnly",
        "adStrings.knnHeader",
        "adStrings.knnBadge",
        "adStrings.knnTrainLabel",
        "adStrings.knnTestLabel",
        "adStrings.knnButton",
        "adStrings.knnRunningLabel",
        "adStrings.knnNote",
        "adStrings.knnResultLineTemplate",
        "adStrings.insideVerdict",
        "adStrings.outsideVerdict",
        "adStrings.boxHeader",
        "adStrings.boxBadge",
        "adStrings.boxMetadataLabel",
        "adStrings.boxRowsLabel",
        "adStrings.boxBridgeLabel",
        "adStrings.boxBridgeNoneOption",
        "adStrings.datasetOptionTemplate",
        "adStrings.boxBridgeButton",
        "adStrings.boxAssemblingLabel",
        "adStrings.boxButton",
        "adStrings.boxCheckingLabel",
        "adStrings.boxNote",
        "adStrings.boxNotCheckedTemplate",
        "adStrings.boxOutsideTemplate",
        "adStrings.boxBelowLead",
        "adStrings.boxAboveLead",
        "adStrings.driftHeader",
        "adStrings.driftBadge",
        "adStrings.driftReferenceLabel",
        "adStrings.driftRefModelOption",
        "adStrings.driftRefDatasetOption",
        "adStrings.driftModelLabel",
        "adStrings.driftNoModelOption",
        "adStrings.driftDatasetLabel",
        "adStrings.driftNoDatasetOption",
        "adStrings.driftCurrentLabel",
        "adStrings.driftButton",
        "adStrings.driftScoringLabel",
        "adStrings.driftNoteTemplate",
        "adStrings.driftThresholdsDefault",
        "adStrings.driftThresholdsTemplate",
        "adStrings.driftShiftedTemplate",
        "adStrings.driftShareSuffixTemplate",
        "adStrings.driftNoSharedLead",
        "adStrings.driftNoShiftLead",
        "adStrings.driftPsiChartTitle",
        "adStrings.driftEmptyNote",
        "adStrings.driftRefModelPhraseTemplate",
        "adStrings.driftRefDatasetPhraseTemplate",
        "adStrings.driftReferenceLineTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "applicability-domain"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(adStrings.modelLineTemplate" in src
    assert "fmtN(adStrings.analyzeNoteTemplate" in src
    assert "fmtN(adStrings.knnResultLineTemplate" in src
    assert "fmtN(adStrings.datasetOptionTemplate" in src
    assert "fmtN(adStrings.driftNoteTemplate" in src
    assert "fmtN(adStrings.driftReferenceLineTemplate" in src
    # the machine feature cap rides the {0} slot verbatim
    assert "AD_MAX_FEATURES" in src
    # the kNN frame's own column names + the aria chrome stay machine
    assert "knn_distance" in src
    assert 'aria-label="the x_train matrix"' in src
    # the JobRunCard's own result labels stay machine
    assert 'resultLabel="the applicability-domain analysis"' in src


def test_the_ml_applicability_domain_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlApplicabilityDomain`` branch with
    the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (x_test, x_train, kNN,
    StandardScaler, feature_ranges, checked: false, PSI + KS,
    POST /api/v1/..., plot_applicability_domain, plot_williams,
    n_models, h* = 3(p+1)/n) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlApplicabilityDomain")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlApplicabilityDomain")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 69

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["emptyState"] == (
        "Select a trained model in Evaluate or Compare — the AD "
        "analysis runs over that model's own training dataset and its "
        "feature list."
    )
    assert en_branch["assembleButton"] == "Assemble x_test"
    assert en_branch["modelLineTemplate"] == (
        "model {0} · {1} features · dataset {2}"
    )
    assert en_branch["assemblyLineTemplate"] == (
        "{0} of {1} rows assembled from the first ≤500 rows per feature "
        "column through the bounded column bridge"
    )
    assert en_branch["analyzeNoteTemplate"] == (
        "The analyze lane runs as a managed job: the kNN distance "
        "domain over standardized features, and — with bootstrap "
        "uncertainty on — the n_models ensemble whose per-member fits "
        "drive the live progress. The figure toggle registers the real "
        "plot_applicability_domain artifact. The engine's own feature "
        "cap is {0}; larger models are refused here honestly instead "
        "of failing server-side."
    )
    assert en_branch["williamsNoteTemplate"] == (
        "The hat-matrix leverage of every training row against the "
        "warning cut-off h* = 3(p+1)/n, with the standardized-residual "
        "±{0} band — over {1}. The figure toggle registers the real "
        "plot_williams artifact."
    )
    assert en_branch["knnNote"] == (
        "POST /api/v1/applicability-domain/knn — StandardScaler + the "
        "kNN mean neighbour distance (each training point's own "
        "self-match excluded), the threshold cut at the percentile of "
        "the training rows' own distances; the same lane serves the "
        "analyze stage's distance half without a trained model."
    )
    assert en_branch["knnResultLineTemplate"] == (
        "k {0} · percentile {1} · threshold {2} · train mean {3} · "
        "inside {4}/{5} of {6}+{7} rows"
    )
    assert en_branch["boxNote"] == (
        "POST /api/v1/applicability-domain/domain-box — the bundle's "
        "own per-feature min/max box (the metadata block every "
        "save_model writes, `feature_ranges` inside) checked against "
        "the rows: a row is out when any recorded feature falls below "
        "its training minimum or above its maximum. A metadata block "
        "without a box answers `checked: false` with its own reason — "
        "never an implied verdict."
    )
    assert en_branch["boxBelowLead"] == "below the training minimum: "
    assert en_branch["boxAboveLead"] == "above the training maximum: "
    assert en_branch["driftNoteTemplate"] == (
        "POST /api/v1/ml/drift — the batch-level companion the "
        "applicability box cannot answer (a thousand rows can each sit "
        "inside the box while the distribution moves): per-feature PSI "
        "over the reference's own decile bins + the two-sample KS, the "
        "credit-risk verdicts ({0}), the drifted list worst-first."
    )
    assert en_branch["driftThresholdsDefault"] == (
        "PSI < 0.1 stable · 0.1–0.2 moderate · ≥ 0.2 shifted"
    )
    assert en_branch["driftThresholdsTemplate"] == (
        "PSI < {0} stable · {1}–{2} moderate · ≥ {3} shifted"
    )
    assert en_branch["driftShiftedTemplate"] == "{0} of {1} feature(s) shifted"
    assert en_branch["driftShareSuffixTemplate"] == " (share {0}%) — "
    assert en_branch["driftNoSharedLead"] == "no shared numeric features — "
    assert en_branch["driftNoShiftLead"] == "no feature shifted — "
    assert en_branch["driftReferenceLineTemplate"] == (
        "reference: {0} · current: {1} ({2} rows)"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "x_test" in fa_branch["assembleButton"]
    assert "plot_applicability_domain" in fa_branch["analyzeNoteTemplate"]
    assert "kNN" in fa_branch["analyzeNoteTemplate"]
    assert "n_models" in fa_branch["analyzeNoteTemplate"]
    assert "Leverage" in fa_branch["williamsHeader"]
    assert "h* = 3(p+1)/n" in fa_branch["williamsNoteTemplate"]
    assert "x_test" in fa_branch["williamsOverTrainOnly"]
    assert "kNN" in fa_branch["knnHeader"]
    assert "x_train" in fa_branch["knnTrainLabel"]
    assert "StandardScaler" in fa_branch["knnNote"]
    assert "feature_ranges" in fa_branch["boxNote"]
    assert "checked: false" in fa_branch["boxNote"]
    assert "—" in fa_branch["boxNotCheckedTemplate"]
    assert "PSI + KS" in fa_branch["driftHeader"]
    assert "POST /api/v1/ml/drift" in fa_branch["driftNoteTemplate"]
    assert "PSI" in fa_branch["driftThresholdsDefault"]
    assert fa_branch["knnResultLineTemplate"].startswith("k ")

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_applicability_domain_ride_is_pinned() -> None:
    """The Applicability Domain stage's vitest twin carries the
    frozen-anchor, runtime-switch, kNN-drive, trained-model-lanes,
    box/drift-drive, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLApplicabilityDomain.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlApplicabilityDomain.emptyState",
        "en.mlApplicabilityDomain.assembleButton",
        "en.mlApplicabilityDomain.knnButton",
        "en.mlApplicabilityDomain.williamsButton",
        "en.mlApplicabilityDomain.boxButton",
        "en.mlApplicabilityDomain.driftButton",
        "fa.mlApplicabilityDomain.insideVerdict",
        "fa.mlApplicabilityDomain.knnHeader",
        "Object.keys(fa.mlApplicabilityDomain)",
        "inside 2/3 of 12+3 rows",
        "POST /api/v1/ml/drift",
        "feature_ranges",
        "1 of 3 feature(s) shifted",
        "plot_applicability_domain",
        "صدک 95",
        "رانش یافت",
        "share 33\\.3333%",
        "سهم 33\\.3333",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
# ---------------------------------------------------------------------------
# part27 Phase 6, rounds r501-r513 of the thirty-rounds firing — the DL
# page-body's seven remaining workflow lanes (Configure Model, Configure
# Training, Train, Monitor, Evaluate, Visualize, Save Checkpoint / Export):
# each lane's own prose rides its live dictionary branch (dlConfigureModel /
# dlConfigureTraining / dlTrain / dlMonitor / dlEvaluate / dlVisualize /
# dlSaveCheckpoint), the machine VALUES (architecture keys, option tokens,
# artifact ids, epoch counters, row caps) stay page-local or ride the fmtN
# slots, and each lane's vitest twin carries the frozen anchors, the runtime
# Persian switch, the machine-state drive, and the Persian-from-start drive.
#
# (staged block — to be appended to tests/test_frontend_i18n.py; the host
# module's _read / SRC / I18N / _ts_branch are assumed in scope)


# ---------------------------------------------------------------------------
# round r501 — the DL page-body's Configure Model lane


def test_the_dl_configure_model_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Configure Model lane — the hidden-layers
    label with its placeholder, the batchnorm checkbox label, and the
    ternary note that flips with the selected family — through the live
    ``dlConfigureModel`` branch, with the architecture KEY labels
    (d_model/heads/blocks/feedforward, dropout, activation) staying
    machine in the page source — a re-frozen English literal in the page
    is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlConfigureModel" in src
    assert "cfgModelStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "hidden layers (JSON list)" not in src, (
        "the hidden-layers label re-froze"
    )
    assert "empty = the signature default" not in src, (
        "the hidden-layers placeholder re-froze"
    )
    assert "batch normalisation" not in src, "the batchnorm label re-froze"
    assert "rides the same tabular train lane" not in src, (
        "the transformer note re-froze"
    )
    assert "The overrides validate BEFORE any request fires" not in src, (
        "the MLP note re-froze"
    )
    # the lookup render sites (the labels, the placeholder, the note)
    for pin in (
        "cfgModelStrings.hiddenLayersLabel",
        "cfgModelStrings.hiddenLayersPlaceholder",
        "cfgModelStrings.batchnormLabel",
        "cfgModelStrings.transformerNote",
        "cfgModelStrings.mlpNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the ternary note flips on the
    # selected family (no fmtN template on this lane — the note is whole)
    assert 'stage === "configure-model"' in src
    assert "? cfgModelStrings.transformerNote" in src
    assert ": cfgModelStrings.mlpNote" in src
    assert "isTransformerNetwork = selectedNetwork.startsWith" in src


def test_the_dl_configure_model_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlConfigureModel`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (relu, tanh, gelu, sigmoid,
    dropout, d_model/heads/n_blocks/dim_feedforward, 422) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlConfigureModel")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlConfigureModel")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 5

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["hiddenLayersLabel"] == "hidden layers (JSON list)"
    assert en_branch["hiddenLayersPlaceholder"] == (
        "[64, 32] — empty = the signature default"
    )
    assert en_branch["batchnormLabel"] == "batch normalisation"
    assert en_branch["transformerNote"].startswith(
        "The tabular Transformer (part18 §5.4) rides the same tabular "
        "train lane with its OWN architecture keys"
    )
    assert en_branch["mlpNote"].startswith(
        "The overrides validate BEFORE any request fires"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("d_model/heads/n_blocks/dim_feedforward", "422"):
        assert token in fa_branch["transformerNote"], token
    for token in ("`relu`", "`tanh`", "`gelu`", "`sigmoid`", "`dropout`"):
        assert token in fa_branch["mlpNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_configure_model_ride_is_pinned() -> None:
    """The DL Configure Model lane's vitest twin carries the
    frozen-anchor, transformer-flip, runtime-switch, machine-key, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLConfigureModel.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the two
    # catalog fixtures driving the ternary note flip, the machine KEY
    # labels, the runtime switch, the Persian-from-start drive, the
    # data guards)
    for pin in (
        "en.dlConfigureModel.hiddenLayersLabel",
        "fa.dlConfigureModel.hiddenLayersLabel",
        "Object.keys(fa.dlConfigureModel)",
        "TRANSFORMER_CATALOG",
        "tabular_transformer_classifier",
        "d_model (divisible by heads)",
        "isTransformerNetwork",
        "بازنویسی‌ها پیش از شلیکِ هر درخواست",
        "5 · پیکربندیِ مدل",
        "hidden layers (JSON list)",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r503 — the DL page-body's Configure Training lane


def test_the_dl_configure_training_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Configure Training lane — the three
    SuggestedValueInput label/explanation pairs, the four knob labels,
    the device selector's explanation with its measuring pending note,
    and the closing training note — through the live
    ``dlConfigureTraining`` branch; the `device` label stays machine
    (page-local) — a re-frozen English literal in the page is a red
    test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlConfigureTraining" in src
    assert "cfgTrainStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Full training passes over the dataset" not in src, (
        "the epochs explanation re-froze"
    )
    assert "Samples per optimization step" not in src, (
        "the batch-size explanation re-froze"
    )
    assert "The optimizer's step size" not in src, (
        "the learning-rate explanation re-froze"
    )
    assert "patience (early stopping)" not in src, (
        "the patience knob label re-froze"
    )
    assert "measuring the host's compute capability" not in src, (
        "the device pending note re-froze"
    )
    assert "The minibatch Adam loop's own controls" not in src, (
        "the training note re-froze"
    )
    # the lookup render sites (the labels, the explanations, the notes)
    for pin in (
        "cfgTrainStrings.epochsLabel",
        "cfgTrainStrings.epochsExplanation",
        "cfgTrainStrings.batchSizeLabel",
        "cfgTrainStrings.batchSizeExplanation",
        "cfgTrainStrings.learningRateLabel",
        "cfgTrainStrings.learningRateExplanation",
        "cfgTrainStrings.weightDecayLabel",
        "cfgTrainStrings.patienceLabel",
        "cfgTrainStrings.valSplitLabel",
        "cfgTrainStrings.seedLabel",
        "cfgTrainStrings.deviceExplanation",
        "cfgTrainStrings.devicePendingNote",
        "cfgTrainStrings.trainingNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the device label itself stays
    # machine (the request's own token vocabulary, page-local)
    assert 'stage === "configure-training"' in src
    assert 'label="device"' in src


def test_the_dl_configure_training_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlConfigureTraining`` branch with
    the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (`patience`,
    `device_used`, `device`, torch, cuda, NumPy) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlConfigureTraining")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlConfigureTraining")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 13

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["devicePendingNote"] == (
        "measuring the host's compute capability…"
    )
    assert en_branch["patienceLabel"] == "patience (early stopping)"
    assert en_branch["epochsExplanation"].startswith(
        "Full training passes over the dataset;"
    )
    assert en_branch["trainingNote"].startswith(
        "The minibatch Adam loop's own controls"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("torch", "`device`", "cuda"):
        assert token in fa_branch["deviceExplanation"], token
    for token in ("`patience`", "`device_used`", "torch", "NumPy"):
        assert token in fa_branch["trainingNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_configure_training_ride_is_pinned() -> None:
    """The DL Configure Training lane's vitest twin carries the
    frozen-anchor, device-pending, machine-value, runtime-switch, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLConfigureTraining.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the honest
    # pending note over a never-landing measurement, the machine
    # option tokens, the machine values surviving the switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlConfigureTraining.epochsLabel",
        "fa.dlConfigureTraining.epochsLabel",
        "Object.keys(fa.dlConfigureTraining)",
        "systemMocks.computeDevices",
        "measuring the host's compute capability…",
        'queryByRole("option", { name: "cuda" })',
        'toHaveValue("40")',
        "کنترل‌هایِ خودِ حلقهٔ Adamِ دسته‌کوچک",
        "6 · پیکربندیِ آموزش",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r505 — the DL page-body's Train lane


def test_the_dl_train_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Train lane — the tune toggle's label
    with its DL-1 badge, the search block's label, the tune policy
    note, the trials table's three chrome headers, the objective note,
    the Train button with its busy label, the selection line's
    template, and the closing job-mode note — through the live
    ``dlTrain`` branch; the n_trials/sampler/seed labels and the option
    tokens tpe/random stay machine (page-local) — a re-frozen English
    literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlTrain" in src
    assert "trainStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "search the hyperparameters instead of one fixed configuration" not in src, (
        "the tune toggle label re-froze"
    )
    assert "DL-1 · the in-house TPE/Random engine" not in src, (
        "the DL-1 badge re-froze"
    )
    assert "one JSON object; each key over" not in src, (
        "the search block label re-froze"
    )
    assert "each candidate is built and fit on a seeded train side" not in src, (
        "the tune note re-froze"
    )
    assert "the honest bigger-is-better verdict" not in src, (
        "the objective note re-froze"
    )
    assert "Train the network" not in src, "the train button re-froze"
    # the lookup render sites (the toggle, the badge, the notes, the button)
    for pin in (
        "trainStrings.tuneToggleLabel",
        "trainStrings.tuneBadge",
        "trainStrings.searchBlockLabel",
        "trainStrings.tuneNote",
        "trainStrings.headerParams",
        "trainStrings.headerScore",
        "trainStrings.headerObjective",
        "trainStrings.objectiveNote",
        "trainStrings.submittingLabel",
        "trainStrings.trainButton",
        "trainStrings.selectionTemplate",
        "trainStrings.trainNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the machine values ride the
    # selection template's fmtN slots (the network id, the dataset name)
    assert 'stage === "train"' in src
    assert "fmtN(trainStrings.selectionTemplate" in src
    assert 'selectedEntry.network, selected?.name ?? "—"' in src


def test_the_dl_train_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlTrain`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (POST /api/v1/dl/train, `tune: true`,
    `fit(X, y, on_epoch=…)`, accuracy / R², TPE/Random) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlTrain")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlTrain")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["trainButton"] == "Train the network"
    assert en_branch["submittingLabel"] == "Submitting…"
    assert en_branch["selectionTemplate"] == "{0} on {1} · job mode"
    assert en_branch["tuneBadge"] == "DL-1 · the in-house TPE/Random engine"
    assert en_branch["tuneNote"].startswith(
        "`POST /api/v1/dl/train` with `tune: true`"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in (
        "`POST /api/v1/dl/train`",
        "`tune: true`",
        "accuracy / R²",
    ):
        assert token in fa_branch["tuneNote"], token
    for token in ("`POST /api/v1/dl/train`", "`fit(X, y, on_epoch=…)`"):
        assert token in fa_branch["trainNote"], token
    assert "TPE/Random" in fa_branch["tuneBadge"], "TPE/Random"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_train_ride_is_pinned() -> None:
    """The DL Train lane's vitest twin carries the frozen-anchor,
    tune-toggle-flip, machine-JSON, runtime-switch, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLTrain.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the tune
    # toggle flip driving the search block + its machine JSON sample,
    # the machine aria-label, the runtime switch with the machine
    # values surviving the selection slots, the Persian-from-start
    # drive, the data guards)
    for pin in (
        "en.dlTrain.tuneToggleLabel",
        "fa.dlTrain.tuneToggleLabel",
        "en.dlTrain.trainButton",
        "Object.keys(fa.dlTrain)",
        "arm the hyperparameter search",
        "the tune search block",
        "the tune sampler",
        "deep_mlp_classifier on torch-fixture",
        "deep_mlp_classifier رویِ torch-fixture",
        "7 · آموزش",
        "Train the network",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r507 — the DL page-body's Monitor lane


def test_the_dl_monitor_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Monitor lane — the empty-state pointer,
    the two legend entries, the live stats line as a four-slot template,
    the telemetry table's five chrome headers, the no-telemetry note,
    and the closing reading note — through the live ``dlMonitor``
    branch; every VALUE (the epoch counters, the losses, the stale
    counts) stays machine — a re-frozen English literal in the page is a
    red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlMonitor" in src
    assert "monitorStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "the Monitor accumulates" not in src, (
        "the empty-state pointer re-froze"
    )
    assert "stale (the early-stop counter)" not in src, (
        "the stats template re-froze"
    )
    assert "No telemetry envelopes yet" not in src, (
        "the no-telemetry note re-froze"
    )
    assert "Falling train loss with a flattening validation loss" not in src, (
        "the reading note re-froze"
    )
    assert "one per epoch, with the train/val losses" not in src, (
        "the empty-state pointer re-froze"
    )
    # the lookup render sites (the pointer, the legends, the template,
    # the headers, the notes)
    for pin in (
        "monitorStrings.emptyState",
        "monitorStrings.legendTrainLoss",
        "monitorStrings.legendValLoss",
        "monitorStrings.statsTemplate",
        "monitorStrings.headerEpoch",
        "monitorStrings.headerTrainLoss",
        "monitorStrings.headerValLoss",
        "monitorStrings.headerBestVal",
        "monitorStrings.headerStale",
        "monitorStrings.noTelemetryNote",
        "monitorStrings.monitorNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the machine values ride the
    # stats template's fmtN slots (the epochs, the losses, the stale)
    assert 'stage === "monitor"' in src
    assert "fmtN(monitorStrings.statsTemplate" in src
    assert "String(monitorStats.epochsSeen)" in src
    assert "formatLoss(monitorStats.bestVal)" in src


def test_the_dl_monitor_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlMonitor`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine token `training.metrics` kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlMonitor")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlMonitor")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 11

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["statsTemplate"] == (
        "{0} epochs seen · epoch {1}/{2} · best validation loss {3} · "
        "{4} stale (the early-stop counter)"
    )
    assert en_branch["noTelemetryNote"] == (
        "No telemetry envelopes yet — the per-epoch metrics arrive on "
        "the WS bus as the epochs complete."
    )
    assert en_branch["headerStale"] == "stale"
    assert en_branch["emptyState"].startswith("Train above first")

    # the machine tokens stay Latin inside the Persian prose
    for key in ("emptyState", "monitorNote"):
        assert "`training.metrics`" in fa_branch[key], key

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_monitor_ride_is_pinned() -> None:
    """The DL Monitor lane's vitest twin carries the frozen-anchor,
    running-branch, runtime-switch, and Persian-from-start assertions
    so the ride cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLMonitor.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the fired
    # train job flipping the empty state into the running branch with
    # the honest no-telemetry note, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlMonitor.emptyState",
        "fa.dlMonitor.emptyState",
        "Object.keys(fa.dlMonitor)",
        "Tracking job…",
        "job-r507-monitor",
        "en.dlMonitor.noTelemetryNote",
        "en.dlMonitor.legendTrainLoss",
        "`training.metrics`",
        "8 · پایش",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r509 — the DL page-body's Evaluate lane


def test_the_dl_evaluate_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Evaluate lane — the probabilities toggle
    label, the Predict button with its busy label, the result summary
    line as a template, the two chrome headers, and the empty-state
    pointer — through the live ``dlEvaluate`` branch; the predictions,
    the class probabilities, and the p(cls) column heads stay machine —
    a re-frozen English literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlEvaluate" in src
    assert "evaluateStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "probabilities (classifiers only)" not in src, (
        "the probabilities label re-froze"
    )
    assert "Predict on the dataset" not in src, (
        "the predict button re-froze"
    )
    assert "the model's own training dataset" not in src, (
        "the result line template re-froze"
    )
    assert "the single session prediction path every trainer shares" not in src, (
        "the empty-state pointer re-froze"
    )
    assert "422 — surfaced verbatim, no invented" not in src, (
        "the empty-state pointer re-froze"
    )
    # the lookup render sites (the toggle, the button, the template,
    # the headers, the pointer)
    for pin in (
        "evaluateStrings.probabilitiesLabel",
        "evaluateStrings.predictingLabel",
        "evaluateStrings.predictButton",
        "evaluateStrings.resultLineTemplate",
        "evaluateStrings.headerRow",
        "evaluateStrings.headerPrediction",
        "evaluateStrings.emptyState",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the machine values ride the
    # result line's fmtN slots (the model id, the row count)
    assert 'stage === "evaluate-predictions"' in src
    assert "fmtN(evaluateStrings.resultLineTemplate" in src
    assert "String(predictResult.n_rows)" in src


def test_the_dl_evaluate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlEvaluate`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST /api/v1/ml/predict,
    `predict_proba`, 422) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlEvaluate")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlEvaluate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 7

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["probabilitiesLabel"] == "probabilities (classifiers only)"
    assert en_branch["resultLineTemplate"] == (
        "model {0} · {1} rows · the model's own training dataset"
    )
    assert en_branch["predictingLabel"] == "Predicting…"
    assert en_branch["emptyState"].startswith("Train above first")

    # the machine tokens stay Latin inside the Persian prose
    for token in ("`POST /api/v1/ml/predict`", "`predict_proba`", "422"):
        assert token in fa_branch["emptyState"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_evaluate_ride_is_pinned() -> None:
    """The DL Evaluate lane's vitest twin carries the frozen-anchor,
    empty-state-drive, disabled-button, runtime-switch, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLEvaluate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the honest
    # disabled button with the result line and the table headers down,
    # the runtime switch with the tokens Latin, the Persian-from-start
    # drive, the data guards)
    for pin in (
        "en.dlEvaluate.emptyState",
        "fa.dlEvaluate.emptyState",
        "Object.keys(fa.dlEvaluate)",
        "en.dlEvaluate.predictButton",
        "fa.dlEvaluate.predictButton",
        "toBeDisabled",
        "en.dlEvaluate.headerRow",
        "`POST /api/v1/ml/predict`",
        "`predict_proba`",
        "9 · ارزیابی — بررسیِ پیش‌بینی‌ها",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r511 — the DL page-body's Visualize lane


def test_the_dl_visualize_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Visualize lane — the format label, the
    Register button with its busy label, the download button's
    template, the publication figure note, and the artifact line as a
    template — through the live ``dlVisualize`` branch; the format
    OPTION names PNG/SVG/TIFF/JPEG stay machine (page-local) — a
    re-frozen English literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlVisualize" in src
    assert "visualizeStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Register the loss-curve figure" not in src, (
        "the register button re-froze"
    )
    assert "the fit's own diagnosis" not in src, (
        "the figure note re-froze"
    )
    assert "built through the §17 four-format export stack" not in src, (
        "the figure note re-froze"
    )
    assert "the download rides the token-header lane" not in src, (
        "the artifact line template re-froze"
    )
    assert "then downloaded through the token-header lane" not in src, (
        "the figure note re-froze"
    )
    # the lookup render sites (the label, the buttons, the templates,
    # the note)
    for pin in (
        "visualizeStrings.formatLabel",
        "visualizeStrings.registerButton",
        "visualizeStrings.registeringLabel",
        "visualizeStrings.downloadTemplate",
        "visualizeStrings.figureNote",
        "visualizeStrings.artifactLineTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the machine values ride the
    # download + artifact-line fmtN slots (the filename, the artifact
    # id/size/digest)
    assert 'stage === "visualize"' in src
    assert "fmtN(visualizeStrings.downloadTemplate" in src
    assert "fmtN(visualizeStrings.artifactLineTemplate" in src
    assert "figureArtifact.sha256.slice(0, 16)" in src


def test_the_dl_visualize_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlVisualize`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST /api/v1/artifacts/figure,
    §17, sha256, TIFF) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlVisualize")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlVisualize")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 6

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["registerButton"] == "Register the loss-curve figure"
    assert en_branch["downloadTemplate"] == "Download {0}"
    assert en_branch["artifactLineTemplate"] == (
        "artifact {0} · {1} bytes · sha256 {2}… — the download rides the "
        "token-header lane and verifies the served digest."
    )
    assert en_branch["figureNote"].startswith(
        "The artifact preserves the fit's own diagnosis"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("`POST /api/v1/artifacts/figure`", "§17", "TIFF"):
        assert token in fa_branch["figureNote"], token
    assert "sha256" in fa_branch["artifactLineTemplate"], "sha256"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_visualize_ride_is_pinned() -> None:
    """The DL Visualize lane's vitest twin carries the frozen-anchor,
    disabled-register, machine-option, runtime-switch, and
    Persian-from-start assertions so the ride cannot silently regress
    to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLVisualize.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the honest
    # disabled register below two telemetry points with the artifact
    # line down, the machine format OPTION names, the runtime switch,
    # the Persian-from-start drive, the data guards)
    for pin in (
        "en.dlVisualize.formatLabel",
        "fa.dlVisualize.formatLabel",
        "Object.keys(fa.dlVisualize)",
        "en.dlVisualize.registerButton",
        "fa.dlVisualize.registerButton",
        "toBeDisabled",
        '"PNG"',
        "`POST /api/v1/artifacts/figure`",
        "10 · تجسم",
        "artifact {0} · {1} bytes · sha256 {2}…",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# round r513 — the DL page-body's Save Checkpoint / Export lane


def test_the_dl_save_checkpoint_lane_consumes_the_dictionary() -> None:
    """The DL page renders its Save Checkpoint / Export lane — the three
    sub-card headers, the three action buttons with their busy labels,
    the source/format/mode/level/scope labels with the two
    export-source option displays, the three policy notes, the
    efficiency empty state, the download template, and the two
    artifact-line templates — through the live ``dlSaveCheckpoint``
    branch; the option tokens (predictions/evaluation, csv/tsv/xlsx,
    quantize_int8/quantize_nf4/prune, local/global) stay machine — a
    re-frozen English literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlSaveCheckpoint" in src
    assert "saveStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Checkpoint (model persistence)" not in src, (
        "the checkpoint header re-froze"
    )
    assert "the standard joblib bundle with the full" not in src, (
        "the checkpoint note re-froze"
    )
    assert "Export (the predictions table)" not in src, (
        "the export header re-froze"
    )
    assert "Exports the LAST predictions block" not in src, (
        "the export note re-froze"
    )
    assert "Efficiency lab (DL-3" not in src, "the efficiency header re-froze"
    assert "the efficiency lab reads the trained model" not in src, (
        "the efficiency empty state re-froze"
    )
    # the lookup render sites (the headers, the buttons, the labels, the
    # option displays, the notes, the templates)
    for pin in (
        "saveStrings.checkpointHeader",
        "saveStrings.saveButton",
        "saveStrings.savingLabel",
        "saveStrings.checkpointNote",
        "saveStrings.exportHeader",
        "saveStrings.exportButton",
        "saveStrings.exportingLabel",
        "saveStrings.sourceLabel",
        "saveStrings.sourceOptionPredictions",
        "saveStrings.sourceOptionEvaluation",
        "saveStrings.exportFormatLabel",
        "saveStrings.exportNote",
        "saveStrings.efficiencyHeader",
        "saveStrings.modeLabel",
        "saveStrings.levelLabel",
        "saveStrings.scopeLabel",
        "saveStrings.efficiencyButton",
        "saveStrings.measuringLabel",
        "saveStrings.efficiencyNote",
        "saveStrings.efficiencyEmptyState",
        "saveStrings.downloadTemplate",
        "saveStrings.checkpointArtifactTemplate",
        "saveStrings.exportArtifactTemplate",
        "saveStrings.headerLayer",
        "saveStrings.headerRmse",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride; the machine values ride the
    # fmtN slots (the filenames, the artifact id/size/kind/digest, the
    # {0}-row cap)
    assert 'stage === "save-checkpoint"' in src
    assert "fmtN(saveStrings.downloadTemplate" in src
    assert "fmtN(saveStrings.checkpointArtifactTemplate" in src
    assert "fmtN(saveStrings.exportArtifactTemplate" in src
    assert "fmtN(saveStrings.exportNote" in src
    assert "String(TABLE_EXPORT_MAX_ROWS)" in src


def test_the_dl_save_checkpoint_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlSaveCheckpoint`` branch with the
    identical flat key inventory (32 keys — the three sub-cards' chrome
    plus the efficiency table's nine headers); the English values are
    the pre-flight literals verbatim (the frozen anchors); the Persian
    is a real translation with the machine tokens (POST
    /api/v1/artifacts/model, joblib, POST /api/v1/visualization/table,
    POST /api/v1/dl/efficiency, int8, NF4, RMSE, local/global) kept
    Latin inside the Persian prose — except the one canonical-Latin
    rmse header, which keeps the Latin form in BOTH locales (the
    backend's own token, an honest exemption, not a translation
    miss)."""
    en_branch = _ts_branch(I18N / "en.ts", "dlSaveCheckpoint")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlSaveCheckpoint")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 32

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["checkpointHeader"] == "Checkpoint (model persistence)"
    assert en_branch["efficiencyEmptyState"] == (
        "Train a network in stage 6 first — the efficiency lab reads "
        "the trained model's own weight matrices."
    )
    assert en_branch["exportNote"].startswith(
        "Exports the LAST predictions block from Evaluate"
    )
    assert en_branch["downloadTemplate"] == "Download {0}"

    # the machine tokens stay Latin inside the Persian prose
    for token in ("`POST /api/v1/artifacts/model`", "joblib"):
        assert token in fa_branch["checkpointNote"], token
    for token in (
        "`POST /api/v1/dl/efficiency`",
        "int8",
        "NF4",
        "RMSE",
        "local/global",
    ):
        assert token in fa_branch["efficiencyNote"], token
    assert "POST /api/v1/visualization/table" in fa_branch["exportNote"]

    # the one canonical-Latin exception: the rmse header keeps the
    # Latin form in BOTH locales (the backend's own token)
    assert fa_branch["headerRmse"] == en_branch["headerRmse"] == "rmse"

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key == "headerRmse":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_save_checkpoint_ride_is_pinned() -> None:
    """The DL Save Checkpoint / Export lane's vitest twin carries the
    frozen-anchor, efficiency-empty-state, option-display,
    runtime-switch, and Persian-from-start assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__"
        / "DLSaveCheckpoint.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # efficiency empty state with the option displays machine, the
    # {0}-row cap slot machine, the runtime switch with the option
    # VALUES machine, the Persian-from-start drive, the data guards
    # with the honest canonical-Latin rmse exemption)
    for pin in (
        "en.dlSaveCheckpoint.checkpointHeader",
        "fa.dlSaveCheckpoint.checkpointHeader",
        "Object.keys(fa.dlSaveCheckpoint)",
        "en.dlSaveCheckpoint.efficiencyEmptyState",
        "fa.dlSaveCheckpoint.efficiencyEmptyState",
        "en.dlSaveCheckpoint.sourceOptionPredictions",
        "5000-row cap",
        "5000-ردیفی",
        "headerRmse",
        "quantize_int8",
        "POST /api/v1/visualization/table",
        "11 · ذخیرهٔ نقطهٔ بازگشت / برون‌ریزی",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6, flights 27/31/35/41/43 (rounds r512/r514/r516/r518/r520/r522
# — the thirty-rounds firing continuing) — the ML page-body's six
# specialist lanes: the ADMET scorecard lane, the drug–target
# interaction lane, the drug repurposing lane, the cancer cell-line
# drug-response lane, the pharmacogenomics lane, and the multi-objective
# optimization lane ride the live locale through the ``mlAdmet``/
# ``mlDta``/``mlRepurposing``/``mlDrugResponse``/``mlPharmacogenomics``/
# ``mlMultiobjective`` branches.
# ---------------------------------------------------------------------------


def test_the_ml_admet_lane_consumes_the_dictionary() -> None:
    """The ML page renders its ADMET scorecard lane through the live
    ``mlAdmet`` branch: the intro note, the registry line with the
    backend's own endpoint/category counts riding the slots, the SMILES
    label with the {0} machine batch cap, the Score button with its busy
    label, and the valid/invalid verdict line; the SMILES payload, the
    registry's own counts, the provenance tokens, and the backend's own
    disclaimer stay machine — a re-frozen English literal in the page is
    a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlAdmet" in src
    assert "admetStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the OTHER stages' own literals
    # stay frozen until their lanes land)
    assert "The part13 §11.1 lane over the REAL vendored backend" not in src, (
        "the intro note re-froze"
    )
    assert "endpoints below the vendor's 0.6 quality threshold" not in src, (
        "the registry line re-froze"
    )
    assert "SMILES (one per line, up to" not in src, (
        "the SMILES label re-froze"
    )
    assert '"Score ADMET"' not in src, "the score button re-froze"
    assert '"Scoring…"' not in src, "the busy label re-froze"
    assert "invalid rows report themselves" not in src, (
        "the verdict line re-froze"
    )
    # the lookup render sites
    for pin in (
        "admetStrings.introNote",
        "admetStrings.registryLineTemplate",
        "admetStrings.smilesLabelTemplate",
        "admetStrings.scoreButton",
        "admetStrings.scoringLabel",
        "admetStrings.resultLineTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "admet-profile"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(admetStrings.registryLineTemplate" in src
    assert "fmtN(admetStrings.smilesLabelTemplate" in src
    assert "fmtN(admetStrings.resultLineTemplate" in src
    assert "String(ADMET_MAX_SMILES)" in src
    # the textarea's aria chrome + the backend's own disclaimer stay
    # machine (rendered verbatim)
    assert 'aria-label="ADMET SMILES batch"' in src
    assert "{admetResult.provenance.disclaimer}" in src


def test_the_ml_admet_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAdmet`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (ml/admet.py, swansonk14/admet_ai,
    DrugBank, 0.6, provenance) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAdmet")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAdmet")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 6

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["registryLineTemplate"] == (
        "Registry: {0} endpoints across {1} categories ({2}); {3} "
        "endpoints below the vendor's 0.6 quality threshold."
    )
    assert en_branch["smilesLabelTemplate"] == "SMILES (one per line, up to {0})"
    assert en_branch["resultLineTemplate"] == (
        "{0} valid · {1} invalid (invalid rows report themselves) · "
        "provenance {2} — {3} shipped ensembles (the honest absence, "
        "stated)"
    )
    assert en_branch["introNote"] == (
        "The part13 §11.1 lane over the REAL vendored backend "
        "(ml/admet.py — swansonk14/admet_ai's own registry): the "
        "11-property physicochemical panel with the three "
        "structural-alert counters, the five-axis radial summary on the "
        "DrugBank percentile grid, and the low-confidence warnings. "
        "Predicted values are model estimates, never experimental "
        "facts; the 41 learned ensembles are not shipped — the radial "
        "axes use the honest offline stand-ins."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "ml/admet.py" in fa_branch["introNote"]
    assert "swansonk14/admet_ai" in fa_branch["introNote"]
    assert "0.6" in fa_branch["registryLineTemplate"]
    assert "SMILES" in fa_branch["smilesLabelTemplate"]
    assert "provenance" in fa_branch["resultLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_admet_ride_is_pinned() -> None:
    """The ADMET lane's vitest twin carries the frozen-anchor,
    runtime-switch, score-drive, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLAdmet.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlAdmet.introNote",
        "en.mlAdmet.registryLineTemplate",
        "en.mlAdmet.smilesLabelTemplate",
        "en.mlAdmet.resultLineTemplate",
        "fa.mlAdmet.scoreButton",
        "fa.mlAdmet.smilesLabelTemplate",
        "Object.keys(fa.mlAdmet)",
        "1 valid · 1 invalid",
        "52 endpoints across 6 categories",
        "pharmaml.ml.admet",
        "پروفایلِ ADMET",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_dta_lane_consumes_the_dictionary() -> None:
    """The ML page renders its drug–target interaction lane through the
    live ``mlDta`` branch: the intro note, the registry line over the
    backend's own alphabet/width counts, the pairs label with the {0}
    machine pair cap, the dipeptide toggle, the Featurize button with
    its busy label, the matrix line with its affinity/no-affinity
    suffixes, the dropped-row line, and the provenance line; the pair
    payloads, the dipeptide flag, and the backend's own disclaimer stay
    machine — a re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlDta" in src
    assert "dtaStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "this route never invents affinity predictions" not in src, (
        "the intro note re-froze"
    )
    assert "protein symbols" not in src, "the registry line re-froze"
    assert "Pairs — SMILES,PROTEIN[,AFFINITY] (one per line, up to" not in src, (
        "the pairs label re-froze"
    )
    assert "dipeptide panel (+401 columns)" not in src, (
        "the dipeptide toggle re-froze"
    )
    assert '"Featurize pairs"' not in src, "the featurize button re-froze"
    assert "no affinity column supplied" not in src, (
        "the no-affinity suffix re-froze"
    )
    assert "row {drop.index + 1} ({drop.smiles}): {drop.reason}" not in src, (
        "the dropped-row line re-froze"
    )
    # the lookup render sites
    for pin in (
        "dtaStrings.introNote",
        "dtaStrings.registryLineTemplate",
        "dtaStrings.pairsLabelTemplate",
        "dtaStrings.dipeptideToggleLabel",
        "dtaStrings.featurizeButton",
        "dtaStrings.featurizingLabel",
        "dtaStrings.resultLineTemplate",
        "dtaStrings.affinitySuffixTemplate",
        "dtaStrings.noAffinitySuffix",
        "dtaStrings.droppedRowTemplate",
        "dtaStrings.provenanceLineTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "drug-target-interaction"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(dtaStrings.registryLineTemplate" in src
    assert "fmtN(dtaStrings.pairsLabelTemplate" in src
    assert "fmtN(dtaStrings.resultLineTemplate" in src
    assert "fmtN(dtaStrings.affinitySuffixTemplate" in src
    assert "fmtN(dtaStrings.droppedRowTemplate" in src
    assert "fmtN(dtaStrings.provenanceLineTemplate" in src
    assert "String(DTA_MAX_PAIRS)" in src
    # the textarea's aria chrome + the dipeptide VALUE stay machine
    assert 'aria-label="DTA pairs batch"' in src
    assert "{dtaDipeptides}" in src


def test_the_ml_dta_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlDta`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (ml/dta.py, DeepDTA, DeepPurpose/
    DGL-LifeSci/TorchDrug, SMILES,PROTEIN[,AFFINITY], ECFP, AAC,
    provenance) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlDta")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlDta")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 11

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["pairsLabelTemplate"] == (
        "Pairs — SMILES,PROTEIN[,AFFINITY] (one per line, up to {0})"
    )
    assert en_branch["dipeptideToggleLabel"] == "dipeptide panel (+401 columns)"
    assert en_branch["resultLineTemplate"] == (
        "{0} pairs → {1} kept · {2} dropped (invalid rows report "
        "themselves) · the matrix: {3} features = {4} ECFP + {5} "
        "protein columns"
    )
    assert en_branch["affinitySuffixTemplate"] == (
        " · affinity {0} kept values, {1}–{2} (mean {3})"
    )
    assert en_branch["droppedRowTemplate"] == "row {0} ({1}): {2}"
    assert en_branch["provenanceLineTemplate"] == (
        "provenance {0} — {1} shipped checkpoints (the honest absence, "
        "stated) · {2}"
    )
    assert en_branch["registryLineTemplate"] == (
        "Alphabets: {0} protein symbols · {1} isomeric / {2} canonical "
        "SMILES symbols; the {3}-bit ECFP + {4} AAC columns → {5} "
        "features (with the dipeptide lane: {6})."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "ml/dta.py" in fa_branch["introNote"]
    assert "DeepDTA" in fa_branch["introNote"]
    assert "SMILES,PROTEIN[,AFFINITY]" in fa_branch["pairsLabelTemplate"]
    assert "+401" in fa_branch["dipeptideToggleLabel"]
    assert "ECFP" in fa_branch["resultLineTemplate"]
    assert "AAC" in fa_branch["registryLineTemplate"]
    assert "provenance" in fa_branch["provenanceLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_dta_ride_is_pinned() -> None:
    """The drug–target interaction lane's vitest twin carries the
    frozen-anchor, runtime-switch, featurization-drive,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLDta.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlDta.introNote",
        "en.mlDta.pairsLabelTemplate",
        "en.mlDta.resultLineTemplate",
        "en.mlDta.affinitySuffixTemplate",
        "en.mlDta.droppedRowTemplate",
        "fa.mlDta.featurizeButton",
        "fa.mlDta.pairsLabelTemplate",
        "Object.keys(fa.mlDta)",
        "3 pairs → 2 kept · 1 dropped",
        "2048 ECFP + 23 protein columns",
        "برهم‌کنشِ دارو–هدف",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_repurposing_lane_consumes_the_dictionary() -> None:
    """The ML page renders its drug repurposing lane through the live
    ``mlRepurposing`` branch: the intro note, the registry line over the
    backend's own strategy/metric/schema vocabulary, the eleven
    SuggestedValueInput field labels with their one-line explanations,
    the Run-the-screen button with its busy label, the result line with
    the {0}-slot machine telemetry and the stopped-early suffix, the
    per-profile header, the three table headers, and the provenance
    line; the request's parameter block, the screen telemetry, and the
    backend's own screen label + disclaimer stay machine — a re-frozen
    English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlRepurposing" in src
    assert "repurposingStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "The SELFormer/CNN/FiLM hybrid is NOT" not in src, (
        "the intro note re-froze"
    )
    assert "the metric contract: {rpRegistry.metrics.keys.length}" not in src, (
        "the registry line re-froze"
    )
    assert '"Run the screen"' not in src, "the run button re-froze"
    assert "stopped before diverging" not in src, (
        "the stopped-early suffix re-froze"
    )
    assert "lowest predicted IC50 =" not in src, (
        "the profile header re-froze"
    )
    assert "predicted IC50 (model estimate)" not in src, (
        "the table header re-froze"
    )
    assert 'label: "Cell lines"' not in src, "the field label re-froze"
    assert 'explanation:\n      "Rows of the synthetic screen — each cell line' not in src, (
        "the field explanation re-froze"
    )
    # the lookup render sites
    for pin in (
        "repurposingStrings.introNote",
        "repurposingStrings.registryLineTemplate",
        "repurposingStrings.runScreenButton",
        "repurposingStrings.fittingLabel",
        "repurposingStrings.resultLineTemplate",
        "repurposingStrings.stoppedEarlySuffix",
        "repurposingStrings.profileHeaderTemplate",
        "repurposingStrings.headerRank",
        "repurposingStrings.headerDrug",
        "repurposingStrings.headerPredicted",
        "repurposingStrings.provenanceLineTemplate",
        "repurposingStrings[field.labelKey]",
        "repurposingStrings[field.explanationKey]",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "drug-repurposing"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(repurposingStrings.registryLineTemplate" in src
    assert "fmtN(repurposingStrings.resultLineTemplate" in src
    assert "fmtN(repurposingStrings.profileHeaderTemplate" in src
    assert "fmtN(repurposingStrings.provenanceLineTemplate" in src
    # the machine parameter state rides the FIELDS map (page-local)
    assert "value={rpParams[field.key]}" in src
    assert "updateRpParam(field.key" in src


def test_the_ml_repurposing_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlRepurposing`` branch with the
    identical flat key inventory (the eleven field label/explanation
    pairs plus the section chrome); the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (ml/response_model.py,
    CaDRReS, DeepResponse, RepurposingInferenceEngine, SELFormer/CNN/
    FiLM, SYNTHETIC, IC50, rmse, accuracy, f=10, provenance) kept
    Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlRepurposing")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlRepurposing")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 33

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["nCellsLabel"] == "Cell lines"
    assert en_branch["nCellsExplanation"] == (
        "Rows of the synthetic screen — each cell line contributes one "
        "genomic profile and one IC50 entry per drug."
    )
    assert en_branch["nFactorsExplanation"] == (
        "Dimension of the shared cell–drug latent space the "
        "factorisation learns (the CaDRReS paper's f=10 runs sit at the "
        "cap)."
    )
    assert en_branch["learningRateExplanation"] == (
        "Step size of the matrix-factorisation gradient updates; the "
        "paper's runs used 0.01."
    )
    assert en_branch["resultLineTemplate"] == (
        "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · "
        "the fit: {5}/{6} epochs (observed RMSE {7}{8}) · rmse {9} · "
        "accuracy {10}"
    )
    assert en_branch["stoppedEarlySuffix"] == ", stopped before diverging"
    assert en_branch["profileHeaderTemplate"] == (
        "{0} — top {1} of {2} (lowest predicted IC50 = rank 1)"
    )
    assert en_branch["headerPredicted"] == "predicted IC50 (model estimate)"
    assert en_branch["provenanceLineTemplate"] == (
        "provenance {0} — {1} shipped checkpoints (the honest absence, "
        "stated) · the served screen: {2} · {3}"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "CaDRReS" in fa_branch["introNote"]
    assert "RepurposingInferenceEngine" in fa_branch["introNote"]
    assert "f=10" in fa_branch["nFactorsExplanation"]
    assert "SYNTHETIC" in fa_branch["resultLineTemplate"]
    assert "rmse" in fa_branch["resultLineTemplate"]
    assert "IC50" in fa_branch["headerPredicted"]
    assert "provenance" in fa_branch["provenanceLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_repurposing_ride_is_pinned() -> None:
    """The drug repurposing lane's vitest twin carries the
    frozen-anchor, runtime-switch, screen-drive, Persian-from-start,
    and data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLRepurposing.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlRepurposing.introNote",
        "en.mlRepurposing.nCellsLabel",
        "en.mlRepurposing.resultLineTemplate",
        "en.mlRepurposing.profileHeaderTemplate",
        "fa.mlRepurposing.runScreenButton",
        "fa.mlRepurposing.headerPredicted",
        "Object.keys(fa.mlRepurposing)",
        "12×8 screen (SYNTHETIC)",
        "77/96 observed entries (80%)",
        "rmse 0.512 · accuracy 0.900",
        "بازکاربردِ دارو",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_drug_response_lane_consumes_the_dictionary() -> None:
    """The ML page renders its cancer cell-line drug-response lane
    through the live ``mlDrugResponse`` branch: the intro note, the
    registry line over the backend's own metric/schema/rule
    vocabulary, the twelve SuggestedValueInput field labels with their
    one-line explanations, the Run-the-analysis button with its busy
    label, the result line with the {0}-slot machine telemetry, the
    per-cell profile header, the ranking headers, the biomarker header
    with its two headers, and the provenance line; the request's
    parameter block, the screen telemetry, and the backend's own
    screen label + disclaimer stay machine — a re-frozen English
    literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlDrugResponse" in src
    assert "drugResponseStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "No pretrained checkpoints ship" not in src, (
        "the intro note re-froze"
    )
    assert "The metric contract: {drRegistry.metrics.keys.length}" not in src, (
        "the registry line re-froze"
    )
    assert '"Run the analysis"' not in src, "the run button re-froze"
    assert "cross-cell-line CV: {drResult.cross_validation.n_folds}" not in src, (
        "the result line re-froze"
    )
    assert "biomarker weights (the composed W w_d readout)" not in src, (
        "the biomarker header re-froze"
    )
    assert "weight (logit contribution)" not in src, (
        "the weight header re-froze"
    )
    assert "highest predicted score =" not in src, (
        "the profile header re-froze"
    )
    # the lookup render sites
    for pin in (
        "drugResponseStrings.introNote",
        "drugResponseStrings.registryLineTemplate",
        "drugResponseStrings.runAnalysisButton",
        "drugResponseStrings.fittingLabel",
        "drugResponseStrings.resultLineTemplate",
        "drugResponseStrings.profileHeaderTemplate",
        "drugResponseStrings.headerRank",
        "drugResponseStrings.headerDrug",
        "drugResponseStrings.headerPredicted",
        "drugResponseStrings.biomarkerHeaderTemplate",
        "drugResponseStrings.headerFeature",
        "drugResponseStrings.headerWeight",
        "drugResponseStrings.provenanceLineTemplate",
        "drugResponseStrings[field.labelKey]",
        "drugResponseStrings[field.explanationKey]",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "drug-response"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(drugResponseStrings.registryLineTemplate" in src
    assert "fmtN(drugResponseStrings.resultLineTemplate" in src
    assert "fmtN(drugResponseStrings.profileHeaderTemplate" in src
    assert "fmtN(drugResponseStrings.biomarkerHeaderTemplate" in src
    assert "fmtN(drugResponseStrings.provenanceLineTemplate" in src
    # the machine parameter state rides the FIELDS map (page-local)
    assert "value={drParams[field.key]}" in src
    assert "updateDrParam(field.key" in src


def test_the_ml_drug_response_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlDrugResponse`` branch with the
    identical flat key inventory (the twelve field label/explanation
    pairs plus the section chrome); the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (ml/drugresponse.py,
    CaDRReS, W w_d, SYNTHETIC, pearson r, rmse, logit, provenance) kept
    Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlDrugResponse")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlDrugResponse")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 39

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["ridgePenaltyLabel"] == "L2 penalty"
    assert en_branch["ridgePenaltyExplanation"] == (
        "Ridge shrinkage on the factor weights — larger values trade "
        "fit for stability."
    )
    assert en_branch["cvFoldsExplanation"] == (
        "Cross-cell-line folds behind the generalization RMSE — folds "
        "split cell lines, so folds may not exceed the cell count."
    )
    assert en_branch["resultLineTemplate"] == (
        "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · "
        "the fit: {5}/{6} epochs (final loss {7}, pearson r {8}) · rmse "
        "{9} · cross-cell-line CV: {10} folds, mean rmse {11}"
    )
    assert en_branch["profileHeaderTemplate"] == (
        "{0} — top {1} of {2} (highest predicted score = rank 1)"
    )
    assert en_branch["biomarkerHeaderTemplate"] == (
        "{0} — top {1} biomarker weights (the composed W w_d readout)"
    )
    assert en_branch["headerWeight"] == "weight (logit contribution)"
    assert en_branch["provenanceLineTemplate"] == (
        "provenance {0} — {1} shipped checkpoints (the honest absence, "
        "stated) · the served screen: {2} · {3}"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "ml/drugresponse.py" in fa_branch["introNote"]
    assert "W w_d" in fa_branch["introNote"]
    assert "SYNTHETIC" in fa_branch["resultLineTemplate"]
    assert "pearson r" in fa_branch["resultLineTemplate"]
    assert "rmse" in fa_branch["resultLineTemplate"]
    assert "W w_d" in fa_branch["biomarkerHeaderTemplate"]
    assert "logit" in fa_branch["headerWeight"]
    assert "provenance" in fa_branch["provenanceLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_drug_response_ride_is_pinned() -> None:
    """The cancer cell-line drug-response lane's vitest twin carries
    the frozen-anchor, runtime-switch, analyze-drive,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLDrugResponse.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlDrugResponse.introNote",
        "en.mlDrugResponse.resultLineTemplate",
        "en.mlDrugResponse.ridgePenaltyLabel",
        "en.mlDrugResponse.cvFoldsExplanation",
        "fa.mlDrugResponse.runAnalysisButton",
        "fa.mlDrugResponse.headerWeight",
        "Object.keys(fa.mlDrugResponse)",
        "12×4 screen (SYNTHETIC)",
        "cross-cell-line CV: 3 folds, mean rmse 0.112",
        "biomarker weights (the composed W w_d readout)",
        "پاسخِ داروییِ ردهٔ سلولیِ سرطان",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_pharmacogenomics_lane_consumes_the_dictionary() -> None:
    """The ML page renders its pharmacogenomics lane through the live
    ``mlPharmacogenomics`` branch: the intro note, the
    feasibility-gates registry line with the backend's own
    percent-convention riding the {0} slot, the two
    SuggestedValueInput field labels with their one-line explanations,
    the Run-the-ANOVA button with its busy label, the result line with
    the {0}-slot machine screen and volcano counts, the
    top-associations title, the nine table headers, the mean-effects
    ruler line, and the provenance line; the seed/top_k values, the
    association statistics, and the backend's own reports stay machine
    — a re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlPharmacogenomics" in src
    assert "pgxStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "No real GDSC/CCLE/CTRP/DepMap table ships" not in src, (
        "the intro note re-froze"
    )
    assert "The feasibility gates: a drug needs" not in src, (
        "the registry line re-froze"
    )
    assert '"Run the ANOVA"' not in src, "the run button re-froze"
    assert "Top {pgResult.associations.top.length} associations" not in src, (
        "the top title re-froze"
    )
    assert "the mean-effects ruler (guarded pearson" not in src, (
        "the ruler line re-froze"
    )
    assert "Δ mean (ln µM)" not in src, "the delta header re-froze"
    assert 'label: "Top associations"' not in src, "the field label re-froze"
    # the lookup render sites
    for pin in (
        "pgxStrings.introNote",
        "pgxStrings.registryLineTemplate",
        "pgxStrings.runAnovaButton",
        "pgxStrings.analyzingLabel",
        "pgxStrings.resultLineTemplate",
        "pgxStrings.topTitleTemplate",
        "pgxStrings.headerDrug",
        "pgxStrings.headerFeature",
        "pgxStrings.headerCounts",
        "pgxStrings.headerDelta",
        "pgxStrings.headerSignedD",
        "pgxStrings.headerP",
        "pgxStrings.headerQ",
        "pgxStrings.headerFdr",
        "pgxStrings.headerVerdict",
        "pgxStrings.rulerLineTemplate",
        "pgxStrings.provenanceLineTemplate",
        "pgxStrings[field.labelKey]",
        "pgxStrings[field.explanationKey]",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "pharmacogenomics"' in src
    # the machine slots ride fmtN (the VALUES stay machine); the
    # backend's own percent-convention rides the {0} slot verbatim
    assert "fmtN(pgxStrings.registryLineTemplate" in src
    assert "fmtN(pgxStrings.resultLineTemplate" in src
    assert "fmtN(pgxStrings.topTitleTemplate" in src
    assert "fmtN(pgxStrings.rulerLineTemplate" in src
    assert "fmtN(pgxStrings.provenanceLineTemplate" in src
    assert "pgRegistry.multiple_testing.percent_convention" in src
    # the machine parameter state rides the FIELDS map (page-local)
    assert "value={pgParams[field.key]}" in src
    assert "updatePgParam(field.key" in src


def test_the_ml_pharmacogenomics_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlPharmacogenomics`` branch with
    the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (GDSC, ANOVA,
    Storey-Tibshirani, IC50, SYNTHETIC, pearson, provenance) kept Latin
    inside the Persian prose — except the four canonical-Latin
    statistical headers (n+ / n−, p, q, FDR %) which keep the backend's
    own tokens in BOTH locales, an honest exemption, not a translation
    miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlPharmacogenomics")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlPharmacogenomics")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 21

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["registryLineTemplate"] == (
        "The feasibility gates: a drug needs ≥ 6 non-NA IC50s, a "
        "feature ≥ 3 positives AND ≥ 3 negatives; {0}."
    )
    assert en_branch["resultLineTemplate"] == (
        "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · "
        "{5} associations over {6} drugs × {7} features · volcano: {8} "
        "sensitive / {9} resistant / {10} not significant"
    )
    assert en_branch["topTitleTemplate"] == (
        "Top {0} associations (statistic over the synthetic screen, "
        "sorted by p)"
    )
    assert en_branch["headerCounts"] == "n+ / n−"
    assert en_branch["headerDelta"] == "Δ mean (ln µM)"
    assert en_branch["rulerLineTemplate"] == (
        "the mean-effects ruler (guarded pearson {0} · spearman {1} · "
        "kendall {2}); normalized beyond the naive drug-mean ruler "
        "(pearson {3})"
    )
    assert en_branch["provenanceLineTemplate"] == (
        "provenance {0} — {1} shipped tables, {2} shipped checkpoints "
        "(the honest absence, stated) · the served screen: {3} · {4}"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "GDSC" in fa_branch["introNote"]
    assert "Storey-Tibshirani" in fa_branch["introNote"]
    assert "IC50" in fa_branch["registryLineTemplate"]
    assert "SYNTHETIC" in fa_branch["resultLineTemplate"]
    assert "pearson" in fa_branch["rulerLineTemplate"]
    assert "provenance" in fa_branch["provenanceLineTemplate"]

    # the four canonical-Latin exceptions: the statistical headers keep
    # the backend's own tokens in BOTH locales
    for key in ("headerCounts", "headerP", "headerQ", "headerFdr"):
        assert fa_branch[key] == en_branch[key], key

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key in ("headerCounts", "headerP", "headerQ", "headerFdr"):
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_pharmacogenomics_ride_is_pinned() -> None:
    """The pharmacogenomics lane's vitest twin carries the
    frozen-anchor, runtime-switch, ANOVA-drive, Persian-from-start,
    and data-guard assertions (with the honest canonical-Latin header
    exemptions) so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLPharmacogenomics.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlPharmacogenomics.introNote",
        "en.mlPharmacogenomics.resultLineTemplate",
        "en.mlPharmacogenomics.headerCounts",
        "en.mlPharmacogenomics.rulerLineTemplate",
        "fa.mlPharmacogenomics.runAnovaButton",
        "fa.mlPharmacogenomics.headerVerdict",
        "Object.keys(fa.mlPharmacogenomics)",
        "40×12 screen (SYNTHETIC)",
        "11 sensitive / 2 resistant / 95 not significant",
        "gdsctools' convention: FDR_THRESHOLD = 25 means 25 %",
        "داروژنومیک",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_multiobjective_lane_consumes_the_dictionary() -> None:
    """The ML page renders its multi-objective optimization lane
    through the live ``mlMultiobjective`` branch: the intro note, the
    registry line over the tunable-objective ledger, the model label,
    the nine SuggestedValueInput field labels with their one-line
    explanations, the Run-the-study button with its busy label, the
    result line with the {0}-slot machine telemetry and the under-ref
    suffix, the front title, the corners title, the best-for line, the
    shortlist title, and the provenance line; the task/sampler/weights
    bare request-key labels (the n_jobs precedent), the objective ids,
    the option values, the trial params, and the backends' own reports
    stay machine — a re-frozen English literal in the page is a red
    test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlMultiobjective" in src
    assert "mooStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "The part13 §12 lane over the REAL in-tree backend" not in src, (
        "the intro note re-froze"
    )
    assert "Every objective is minimized" not in src, (
        "the registry line re-froze"
    )
    assert "model (any sklearn registry name)" not in src, (
        "the model label re-froze"
    )
    assert '"Run the study"' not in src, "the run button re-froze"
    assert "The non-dominated front ({moResult.front.length}" not in src, (
        "the front title re-froze"
    )
    assert "Trade-off corners (the front member minimizing each" not in src, (
        "the corners title re-froze"
    )
    assert "best {name}: trial #{row.number}" not in src, (
        "the best-for line re-froze"
    )
    assert "Shortlist — keep {moResult.shortlist.keep}" not in src, (
        "the shortlist title re-froze"
    )
    assert 'label: "Trials"' not in src, "the field label re-froze"
    # the lookup render sites
    for pin in (
        "mooStrings.introNote",
        "mooStrings.registryLineTemplate",
        "mooStrings.modelLabel",
        "mooStrings.runStudyButton",
        "mooStrings.optimizingLabel",
        "mooStrings.resultLineTemplate",
        "mooStrings.refSuffixTemplate",
        "mooStrings.frontTitleTemplate",
        "mooStrings.cornersTitle",
        "mooStrings.bestForLineTemplate",
        "mooStrings.shortlistTitleTemplate",
        "mooStrings.provenanceLineTemplate",
        "mooStrings[field.labelKey]",
        "mooStrings[field.explanationKey]",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "multiobjective-optimization"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(mooStrings.registryLineTemplate" in src
    assert "fmtN(mooStrings.resultLineTemplate" in src
    assert "fmtN(mooStrings.refSuffixTemplate" in src
    assert "fmtN(mooStrings.frontTitleTemplate" in src
    assert "fmtN(mooStrings.bestForLineTemplate" in src
    assert "fmtN(mooStrings.shortlistTitleTemplate" in src
    assert "fmtN(mooStrings.provenanceLineTemplate" in src
    # the bare request-key labels + the objective ids + the aria
    # chrome stay machine (the n_jobs precedent)
    assert 'aria-label="multiobjective model"' in src
    assert 'aria-label="multiobjective sampler"' in src
    assert 'aria-label="multiobjective weight_mode"' in src
    assert "MO_OBJECTIVES" in src
    # the machine parameter state rides the FIELDS map (page-local)
    assert "value={moParams[field.key]}" in src
    assert "updateMoParam(field.key" in src


def test_the_ml_multiobjective_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlMultiobjective`` branch with the
    identical flat key inventory (the nine field label/explanation
    pairs plus the section chrome); the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (ml/multiobjective.py,
    optuna, NSGA-II, MOEA/D, Tchebycheff, sklearn, SYNTHETIC,
    hypervolume, n_estimators, max_depth, provenance) kept Latin inside
    the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlMultiobjective")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlMultiobjective")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 30

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["registryLineTemplate"] == (
        "Every objective is minimized — 'score' rides the negated mean "
        "CV score; the tunable ledger: {0}."
    )
    assert en_branch["modelLabel"] == "model (any sklearn registry name)"
    assert en_branch["nEstimatorsLowLabel"] == "n_estimators low"
    assert en_branch["nEstimatorsLowExplanation"] == (
        "Inclusive lower bound of the n_estimators search dimension "
        "(integral, low < high)."
    )
    assert en_branch["resultLineTemplate"] == (
        "{0} trials over {1}×{2} (SYNTHETIC) · front {3} · {4} · sampler "
        "{5} ({6} weights) · hypervolume {7}{8} · curve {9} points"
    )
    assert en_branch["refSuffixTemplate"] == " under ref [{0}]"
    assert en_branch["frontTitleTemplate"] == (
        "The non-dominated front ({0} members — every objective value a "
        "labelled statistic over the synthetic frame)"
    )
    assert en_branch["cornersTitle"] == (
        "Trade-off corners (the front member minimizing each objective)"
    )
    assert en_branch["bestForLineTemplate"] == "best {0}: trial #{1} ( {2} ) — {3}"
    assert en_branch["shortlistTitleTemplate"] == (
        "Shortlist — keep {0} by full-front crowding ( {1} rows)"
    )
    assert en_branch["provenanceLineTemplate"] == (
        "provenance {0} — {1} shipped checkpoints (the honest absence, "
        "stated) · the served dataset: {2} · {3}"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "optuna" in fa_branch["introNote"]
    assert "NSGA-II" in fa_branch["introNote"]
    assert "«score»" in fa_branch["registryLineTemplate"]
    assert "sklearn" in fa_branch["modelLabel"]
    assert "n_estimators" in fa_branch["nEstimatorsLowLabel"]
    assert "SYNTHETIC" in fa_branch["resultLineTemplate"]
    assert "hypervolume" in fa_branch["resultLineTemplate"]
    assert "provenance" in fa_branch["provenanceLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_multiobjective_ride_is_pinned() -> None:
    """The multi-objective optimization lane's vitest twin carries the
    frozen-anchor, runtime-switch, study-drive, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLMultiobjective.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlMultiobjective.introNote",
        "en.mlMultiobjective.modelLabel",
        "en.mlMultiobjective.resultLineTemplate",
        "en.mlMultiobjective.refSuffixTemplate",
        "en.mlMultiobjective.frontTitleTemplate",
        "fa.mlMultiobjective.runStudyButton",
        "fa.mlMultiobjective.bestForLineTemplate",
        "Object.keys(fa.mlMultiobjective)",
        "20 trials over 80×6",
        "under ref [-0.500, 0.360]",
        "بهینه‌سازیِ چندهدفه",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
"""STAGED BLOCK (task R-AB) — the DL-annex + ML-component i18n-lane guards.

This file is a STAGING copy ONLY: the eight lanes below landed on the
frontend, but their Python guards were lost in a sandbox rollback.  The
block below follows the exact house pattern of
``tests/test_frontend_i18n.py`` (the ``test_the_dl_architecture_*``
trio): it expects the file's existing ``_read``, ``_ts_branch``, ROOT,
FRONTEND, SRC, I18N and ML_PAGE helpers to be in scope, and adds one
new constant (``UNSUPERVISED_LANE``) for the component lanes.

The four DL annex lanes (``dlGnn`` / ``dlMpnn`` / ``dlSequence`` /
``dlAutoencoder``) ride the live dictionary through the bindings in
``DLPage.tsx`` (``gnnStrings`` / ``mpnnStrings`` / ``seqStrings`` /
``aeStrings``); the two ML component lanes (``mlUnsupervised`` /
``mlReinforcement``) ride through the component's OWN bindings in
``UnsupervisedLearningLane.tsx`` (``unsupervisedStrings`` /
``reinforceStrings`` — the FeatureChips precedent, so the MLPage
mount needs no dictionary wiring of its own).
"""

UNSUPERVISED_LANE = SRC / "features" / "ml" / "UnsupervisedLearningLane.tsx"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 38 — the DL page's GNN-annex lane, the
# thirty-rounds firing continuing) — the graph lane's three cards (the
# graph train card, the predict-on-graphs card, the edge-attribution
# card) ride the live ``dlGnn`` branch.


def test_the_dl_gnn_lane_consumes_the_dictionary() -> None:
    """The DL page renders its GNN annex lane through the live
    ``dlGnn`` branch: the lineage note, the train card's header and
    description, the source/motif/weight-decay knob chrome with the
    option display names, the inline-block label with its validation
    note, the buttons with their busy labels, the fixture line as a
    two-slot template, the predict result template with its table
    headers, the empty-state pointers, and the explain card's
    header/labels/templates/note — a re-frozen English literal in the
    page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlGnn" in src
    assert "gnnStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Train a graph model" not in src, "the train header re-froze"
    assert "synthetic motifs" not in src, "the source option re-froze"
    assert "inline graphs + labels" not in src, "the inline block re-froze"
    assert "a malformed block never leaves the page" not in src, (
        "the inline validation note re-froze"
    )
    assert "Train above first — a mismatched node-feature width" not in src, (
        "the predict empty state re-froze"
    )
    assert "the REAL gnnxai engine" not in src, "the explain card re-froze"
    assert "job mode, stage-level telemetry" not in src, (
        "the train description re-froze"
    )
    assert "weight decay" not in src, "the weight-decay knob re-froze"
    assert "motif count (10–500)" not in src, "the motif knob re-froze"
    assert "engine default" not in src, "the iters placeholder re-froze"
    # the lookup render sites (the headers, the knobs, the notes)
    for pin in (
        "gnnStrings.lineageNote",
        "gnnStrings.trainHeader",
        "gnnStrings.trainDescription",
        "gnnStrings.sourceLabel",
        "gnnStrings.sourceOptionSynthetic",
        "gnnStrings.sourceOptionInline",
        "gnnStrings.motifCountLabel",
        "gnnStrings.weightDecayLabel",
        "gnnStrings.inlineBlockLabel",
        "gnnStrings.inlineValidationNote",
        "gnnStrings.submittingLabel",
        "gnnStrings.syntheticFixtureTemplate",
        "gnnStrings.inlineFixtureNote",
        "gnnStrings.trainNote",
        "gnnStrings.predictHeader",
        "gnnStrings.predictDescription",
        "gnnStrings.predictResultTemplate",
        "gnnStrings.headerGraph",
        "gnnStrings.headerPrediction",
        "gnnStrings.predictEmptyState",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride (the annex's own stage id)
    assert 'stage === "graph-neural-network"' in src
    # the machine rows stay machine — the route's own knob labels, the
    # conv/pool catalog fallbacks, the aria-labels, and the job result
    # label never localize
    assert 'aria-label="gnn source"' in src
    assert 'aria-label="gnn conv"' in src
    assert 'aria-label="gnn pool"' in src
    assert 'aria-label="the explain method"' in src
    assert 'resultLabel="the trained GNN model view"' in src
    assert "heads (gat)" in src and "ratio (topk/sag)" in src
    assert '"gcn", "sage", "gin", "gat", "edge"' in src
    assert '"mean", "sum", "max", "topk", "sag"' in src
    assert 'parseGnnTrainResult(result, "dl gnn-train result")' in src
    assert "parseGnnInlineGraphs" in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(gnnStrings.syntheticFixtureTemplate" in src
    assert "fmtN(gnnStrings.predictResultTemplate" in src
    assert "fmtN(gnnStrings.explainSelectionTemplate" in src
    assert "fmtN(gnnStrings.explainResultTemplate" in src


def test_the_dl_gnn_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlGnn`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (POST /api/v1/dl/gnn-train, torch,
    loss_history_, GraphClassifier, gnn.convs/gnn.pools) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlGnn")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlGnn")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 36

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["trainHeader"] == "Train a graph model"
    assert en_branch["syntheticFixtureTemplate"] == (
        "synthetic motif fixture · {0} graphs · seed {1}"
    )
    assert en_branch["explainResultTemplate"] == (
        "{0} graph(s) explained · top_k {1} · seed {2}"
    )
    assert en_branch["itersPlaceholder"] == "engine default"

    # the machine tokens stay Latin inside the Persian prose
    for token in (
        "POST /api/v1/dl/gnn-train",
        "torch",
        "loss_history_",
        "GraphClassifier",
    ):
        assert token in fa_branch["trainNote"], token
    assert "gnn.convs" in fa_branch["trainNote"]
    assert "gnn.pools" in fa_branch["trainNote"]
    for token in ("/api/v1/dl/gnn-explain", "gnnxai"):
        assert token in fa_branch["explainDescription"], token
    for token in ("fidelity_plus/minus", "pgexplainer", "GAT"):
        assert token in fa_branch["explainNote"], token
    assert "GraphClassifier" in fa_branch["lineageNote"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_gnn_ride_is_pinned() -> None:
    """The GNN annex lane's vitest twin carries the frozen-anchor, the
    fixture-slot, the machine-row, the runtime-switch, the Persian-
    from-start, and the data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLGnn.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # fixture slots, the machine rows, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlGnn.lineageNote",
        "en.dlGnn.trainHeader",
        "fa.dlGnn.explainEmptyState",
        "Object.keys(fa.dlGnn)",
        "synthetic motif fixture · 18 graphs · seed 11",
        "POST /api/v1/dl/gnn-train",
        "loss_history_",
        "برازشِ واقعیِ",
        "fidelity_plus/minus",
        "مسیرِ گراف",
        "Every row validates BEFORE any request fires",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 40 — the DL page's molecular-annex lane) — the
# D-MPNN annex's two cards (the train-over-a-SMILES-column card, the
# predict-on-molecules card) ride the live ``dlMpnn`` branch.


def test_the_dl_mpnn_lane_consumes_the_dictionary() -> None:
    """The DL page renders its D-MPNN annex lane through the live
    ``dlMpnn`` branch: the lineage note, the train card's header and
    description, the dataset and SMILES-column selects with their
    placeholder displays, the train button with its busy label, the
    task-gate template, the policy note, the predict card's chrome
    with the result template and the three table headers, and the
    rejected-cell template — a re-frozen English literal in the page
    is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlMpnn" in src
    assert "mpnnStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Train over a SMILES column" not in src, "the train header re-froze"
    assert "— pick a dataset —" not in src, "the dataset placeholder re-froze"
    assert "the D-MPNN is a regressor" not in src, "the task gate re-froze"
    assert "train a molecular model above first" not in src, (
        "the unarmed predict note re-froze"
    )
    assert "the seeded held-out carve" not in src, (
        "the train description re-froze"
    )
    assert "re-read server-side" not in src, "the re-read note re-froze"
    assert "rejected: {0}" not in src, "the rejected cell re-froze"
    assert "SMILES (one per line)" not in src, "the predict label re-froze"
    # the lookup render sites (the headers, the selects, the templates)
    for pin in (
        "mpnnStrings.lineageNote",
        "mpnnStrings.trainHeader",
        "mpnnStrings.trainDescription",
        "mpnnStrings.datasetLabel",
        "mpnnStrings.datasetOptionPlaceholder",
        "mpnnStrings.smilesColumnLabel",
        "mpnnStrings.smilesOptionPlaceholder",
        "mpnnStrings.submittingLabel",
        "mpnnStrings.taskGateTemplate",
        "mpnnStrings.trainNote",
        "mpnnStrings.predictHeader",
        "mpnnStrings.predictDescription",
        "mpnnStrings.smilesInputLabel",
        "mpnnStrings.predictEmptyNote",
        "mpnnStrings.predictResultTemplate",
        "mpnnStrings.headerRow",
        "mpnnStrings.headerSmiles",
        "mpnnStrings.headerPrediction",
        "mpnnStrings.rejectedCellTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride (the annex's own stage id)
    assert 'stage === "directed-mpnn"' in src
    # the machine rows stay machine — the aria-labels, the job result
    # label, the route's own knob labels, and the honest task gate
    assert 'aria-label="the molecular lane\'s dataset"' in src
    assert 'aria-label="the SMILES column"' in src
    assert 'aria-label="the SMILES to predict"' in src
    assert 'resultLabel="the trained D-MPNN model view"' in src
    assert 'mpnnView.task !== "regression"' in src
    assert 'parseMpnnTrainResult(result, "dl mpnn-train result")' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(mpnnStrings.taskGateTemplate" in src
    assert "fmtN(mpnnStrings.predictResultTemplate" in src
    assert "fmtN(mpnnStrings.rejectedCellTemplate" in src


def test_the_dl_mpnn_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlMpnn`` branch with the identical
    flat key inventory; the English values are the pre-flight literals
    verbatim (the frozen anchors); the Persian is a real translation
    with the machine tokens (POST /api/v1/dl/mpnn-train, DMPNN,
    chemprop, SMILES) kept Latin inside the Persian prose — except the
    one canonical-token key (the SMILES table header) which keeps the
    canonical Latin form in BOTH locales (the SMILES vocabulary never
    translates)."""
    en_branch = _ts_branch(I18N / "en.ts", "dlMpnn")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlMpnn")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 22

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["trainHeader"] == "Train over a SMILES column"
    assert en_branch["datasetOptionPlaceholder"] == "— pick a dataset —"
    assert en_branch["taskGateTemplate"] == (
        "this dataset's task is {0} — the D-MPNN is a regressor; "
        "the lane needs a regression target (the route's own refusal)"
    )
    assert en_branch["predictResultTemplate"] == "{0} prediction(s) · {1} rejected"

    # the machine tokens stay Latin inside the Persian prose
    for token in ("POST /api/v1/dl/mpnn-train", "DMPNN", "chemprop"):
        assert token in fa_branch["trainNote"], token
    assert "/api/v1/dl/mpnn-predict" in fa_branch["predictDescription"]
    assert "SMILES" in fa_branch["smilesInputLabel"]

    # the canonical-token key keeps the Latin form in BOTH locales
    assert fa_branch["headerSmiles"] == en_branch["headerSmiles"] == "SMILES"

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    canonical = {"headerSmiles"}
    for key, value in fa_branch.items():
        if key in canonical:
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_mpnn_ride_is_pinned() -> None:
    """The D-MPNN annex lane's vitest twin carries the frozen-anchor,
    the task-gate, the machine-row, the runtime-switch, the Persian-
    from-start, and the canonical-header assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLMpnn.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the task
    # gate, the machine rows, the runtime switch, the Persian-from-start
    # drive, the data guards)
    for pin in (
        "en.dlMpnn.lineageNote",
        "en.dlMpnn.trainHeader",
        "fa.dlMpnn.predictEmptyNote",
        "Object.keys(fa.dlMpnn)",
        "the D-MPNN is a regressor",
        "POST /api/v1/dl/mpnn-train",
        "chemprop",
        "مسیرِ مولکولی",
        "— pick a dataset —",
        "rejected: {0}",
        "fa.dlMpnn.headerSmiles",
        "the molecular lane's dataset",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 42 — the DL page's convolutional-annex lane) —
# the sequence-CNN annex's two cards (the train-a-sequence-model card,
# the predict-on-sequences card) ride the live ``dlSequence`` branch.


def test_the_dl_sequence_lane_consumes_the_dictionary() -> None:
    """The DL page renders its sequence-CNN annex lane through the live
    ``dlSequence`` branch: the lineage note, the train card's header
    and description, the source/motif knob chrome with the option
    display names, the inline-block label with its validation note,
    the buttons with their busy labels, the fixture line as a two-slot
    template, the predict result/classes templates, the two table
    headers, and the empty-state pointer — a re-frozen English literal
    in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlSequence" in src
    assert "seqStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Train a sequence model" not in src, "the train header re-froze"
    assert "inline sequences + labels" not in src, "the inline block re-froze"
    assert "rectangular step lists" not in src, (
        "the inline validation note re-froze"
    )
    assert "never a fake image reshape" not in src, "the reshape refusal re-froze"
    assert "Train above first — a mismatched channel width" not in src, (
        "the predict empty state re-froze"
    )
    assert "no-fake-images" not in src, "the no-fake-images rule re-froze"
    assert "inline sequences · job mode" not in src, "the fixture note re-froze"
    assert " · classes {0}" not in src, "the classes template re-froze"
    # the lookup render sites (the headers, the knobs, the notes)
    for pin in (
        "seqStrings.lineageNote",
        "seqStrings.trainHeader",
        "seqStrings.trainDescription",
        "seqStrings.sourceLabel",
        "seqStrings.sourceOptionSynthetic",
        "seqStrings.sourceOptionInline",
        "seqStrings.motifCountLabel",
        "seqStrings.inlineBlockLabel",
        "seqStrings.inlineValidationNote",
        "seqStrings.submittingLabel",
        "seqStrings.syntheticFixtureTemplate",
        "seqStrings.inlineFixtureNote",
        "seqStrings.trainNote",
        "seqStrings.predictHeader",
        "seqStrings.predictDescription",
        "seqStrings.predictResultTemplate",
        "seqStrings.predictClassesTemplate",
        "seqStrings.headerSequence",
        "seqStrings.headerPrediction",
        "seqStrings.predictEmptyState",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride (the annex's own stage id)
    assert 'stage === "sequence-cnn"' in src
    # the machine rows stay machine — the aria-labels, the job result
    # label, the route's own knob labels, and the task option tokens
    assert 'aria-label="cnn source"' in src
    assert 'aria-label="cnn task"' in src
    assert 'resultLabel="the trained sequence model view"' in src
    assert "kernel (odd)" in src
    assert '<option value="classification">classification</option>' in src
    assert '<option value="regression">regression</option>' in src
    assert 'parseCnnTrainResult(result, "dl cnn-train result")' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(seqStrings.syntheticFixtureTemplate" in src
    assert "fmtN(seqStrings.predictResultTemplate" in src
    assert "fmtN(seqStrings.predictClassesTemplate" in src


def test_the_dl_sequence_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlSequence`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST /api/v1/dl/cnn-train,
    SequenceCNN, training.metrics, on_epoch, 422) kept Latin inside
    the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlSequence")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlSequence")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 25

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["trainHeader"] == "Train a sequence model"
    assert en_branch["inlineBlockLabel"] == "inline sequences + labels (JSON)"
    assert en_branch["syntheticFixtureTemplate"] == (
        "synthetic motif fixture · {0} sequences · seed {1}"
    )
    assert en_branch["predictClassesTemplate"] == " · classes {0}"

    # the machine tokens stay Latin inside the Persian prose
    for token in ("POST /api/v1/dl/cnn-train", "SequenceCNN", "training.metrics"):
        assert token in fa_branch["trainNote"], token
    assert "/api/v1/dl/cnn-predict" in fa_branch["predictDescription"]
    for token in ("422", "DeepMLP"):
        assert token in fa_branch["inlineValidationNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_sequence_ride_is_pinned() -> None:
    """The sequence-CNN annex lane's vitest twin carries the frozen-
    anchor, the fixture-slot, the machine-row, the runtime-switch, the
    Persian-from-start, and the data-guard assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLSequence.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # fixture slots, the machine rows, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlSequence.lineageNote",
        "en.dlSequence.trainHeader",
        "fa.dlSequence.trainHeader",
        "Object.keys(fa.dlSequence)",
        "synthetic motif fixture · 40 sequences · seed 0",
        "POST /api/v1/dl/cnn-train",
        "SequenceCNN",
        "cnn source",
        "کانولوشنی",
        " · classes {0}",
        "Every row validates BEFORE any request fires",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 44 — the DL page's representation-annex lane) —
# the tabular-autoencoder annex card rides the live ``dlAutoencoder``
# branch.


def test_the_dl_autoencoder_lane_consumes_the_dictionary() -> None:
    """The DL page renders its tabular-autoencoder annex lane through
    the live ``dlAutoencoder`` branch: the lineage note, the card's
    header and description, the latent-dim and hidden-stack knob
    labels with the hidden placeholder, the train button with its busy
    label, the selection line as a two-slot template, the unarmed
    pointer, the encode button with its busy label and its companion
    note, the heuristic note template, and the closing policy note — a
    re-frozen English literal in the page is a red test."""
    src = _read(SRC / "features" / "dl" / "DLPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.dlAutoencoder" in src
    assert "aeStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Train an autoencoder" not in src, "the train header re-froze"
    assert "the bottleneck width" not in src, "the train description re-froze"
    assert "hidden (JSON list)" not in src, "the hidden label re-froze"
    assert "the encoder stack, the decoder mirrors" not in src, (
        "the hidden placeholder re-froze"
    )
    assert "select a dataset above" not in src, "the unarmed pointer re-froze"
    assert "the reconstruction error is a heuristic ranking" not in src, (
        "the heuristic note re-froze"
    )
    assert "one path per model class, never two" not in src, (
        "the closing note re-froze"
    )
    assert "the honest outlier ranking" not in src, "the companion note re-froze"
    # the lookup render sites (the knobs, the buttons, the notes)
    for pin in (
        "aeStrings.lineageNote",
        "aeStrings.trainHeader",
        "aeStrings.trainDescription",
        "aeStrings.latentDimLabel",
        "aeStrings.hiddenLabel",
        "aeStrings.hiddenPlaceholder",
        "aeStrings.submittingLabel",
        "aeStrings.trainButton",
        "aeStrings.selectionTemplate",
        "aeStrings.selectDatasetNote",
        "aeStrings.encodeButton",
        "aeStrings.encodingLabel",
        "aeStrings.encodeCompanionNote",
        "aeStrings.heuristicNoteTemplate",
        "aeStrings.trainNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride (the annex's own stage id)
    assert 'stage === "tabular-autoencoder"' in src
    # the machine rows stay machine — the aria-label, the job result
    # label, the epochs knob (the route's own vocabulary), and the
    # result-card report lines
    assert 'aria-label="autoencoder latent dim"' in src
    assert 'resultLabel="the trained autoencoder view"' in src
    assert 'parseAutoencoderTrainResult(result, "dl autoencoder-train result")' in src
    assert "aeTrainResult.model.model_id" in src
    assert "mean reconstruction error" in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(aeStrings.selectionTemplate" in src
    assert "fmtN(aeStrings.heuristicNoteTemplate" in src


def test_the_dl_autoencoder_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dlAutoencoder`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST
    /api/v1/dl/autoencoder-train, POST /api/v1/dl/autoencoder-encode,
    unsupervised, Isolation Forest) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dlAutoencoder")
    fa_branch = _ts_branch(I18N / "fa.ts", "dlAutoencoder")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 15

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["trainHeader"] == "Train an autoencoder"
    assert en_branch["hiddenPlaceholder"] == (
        "[16] — the encoder stack, the decoder mirrors"
    )
    assert en_branch["selectionTemplate"] == "dataset {0} · {1} features"
    assert en_branch["selectDatasetNote"] == "select a dataset above"

    # the machine tokens stay Latin inside the Persian prose
    for token in (
        "POST /api/v1/dl/autoencoder-train",
        "POST /api/v1/dl/autoencoder-encode",
        "unsupervised",
    ):
        assert token in fa_branch["trainNote"], token
    assert "/api/v1/ml/predict" in fa_branch["trainNote"]
    assert "Isolation Forest" in fa_branch["heuristicNoteTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_dl_autoencoder_ride_is_pinned() -> None:
    """The tabular-autoencoder annex lane's vitest twin carries the
    frozen-anchor, the selection-slot, the machine-row, the runtime-
    switch, the Persian-from-start, and the data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        SRC / "features" / "dl" / "__tests__" / "DLAutoencoder.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # selection slots, the machine rows, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.dlAutoencoder.lineageNote",
        "en.dlAutoencoder.trainHeader",
        "fa.dlAutoencoder.trainHeader",
        "fa.dlAutoencoder.selectDatasetNote",
        "Object.keys(fa.dlAutoencoder)",
        "dataset ds-1 · 2 features",
        "POST /api/v1/dl/autoencoder-train",
        "one path per model class, never two",
        "Isolation Forest",
        "خودرمزگذارِ جدولی",
        "the scatter-plotable projection",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 46 — the ML page-body's Unsupervised Learning
# lane, the thirty-rounds firing continuing) — the lane rides the live
# locale through the ``mlUnsupervised`` branch (the FeatureChips
# precedent: the component itself binds the dictionary, so the MLPage
# mount at the ``unsupervised-learning`` stage needs no change).


def test_the_ml_unsupervised_lane_consumes_the_dictionary() -> None:
    """The ML page's Unsupervised Learning lane — the clustering card
    with the PCA sibling and the anomaly card — rides the live
    dictionary through the component's OWN ``mlUnsupervised`` binding
    (the FeatureChips precedent): the titles with their policy notes,
    the control labels' prose halves, the buttons with their busy
    labels, the gating pointers, the report lines' chrome templates,
    and the table headers localize while the metric vocabulary, the
    method option tokens, and every measured VALUE stay machine — a
    re-frozen English literal in the component is a red test."""
    src = _read(UNSUPERVISED_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlUnsupervised" in src
    assert "unsupervisedStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Unsupervised Learning (part18 §4.3 + §4.5)" not in src, (
        "the lane title re-froze"
    )
    assert "density / mode-seeking / graph clustering" not in src, (
        "the header note re-froze"
    )
    assert "DBSCAN (epsilon + min-samples" not in src, (
        "the clustering note re-froze"
    )
    assert "select a dataset first (the unsupervised fit runs on its full numeric matrix)" not in src, (
        "the gating pointer re-froze"
    )
    assert "spectral clustering needs an explicit n_clusters >= 2" not in src, (
        "the spectral gate re-froze"
    )
    assert "watch the Job Center" not in src, "the job template re-froze"
    assert "the first plot every chemist asks for" not in src, (
        "the PCA note re-froze"
    )
    assert "Anomaly Detection (Isolation Forest)" not in src, (
        "the anomaly title re-froze"
    )
    assert "contamination is an analyst prior" not in src, (
        "the anomaly note re-froze"
    )
    # the lookup render sites (the titles, the labels, the templates)
    for pin in (
        "unsupervisedStrings.title",
        "unsupervisedStrings.headerNote",
        "unsupervisedStrings.clusteringTitle",
        "unsupervisedStrings.clusteringNote",
        "unsupervisedStrings.fitButton",
        "unsupervisedStrings.needDatasetCluster",
        "unsupervisedStrings.needExplicitNClusters",
        "unsupervisedStrings.jobSubmittedTemplate",
        "unsupervisedStrings.labelsLineTemplate",
        "unsupervisedStrings.noisePresentSuffix",
        "unsupervisedStrings.diagnosticsTemplate",
        "unsupervisedStrings.emConverged",
        "unsupervisedStrings.emNotConverged",
        "unsupervisedStrings.pcaTitle",
        "unsupervisedStrings.nComponentsLabel",
        "unsupervisedStrings.pcaButton",
        "unsupervisedStrings.anomalyTitle",
        "unsupervisedStrings.anomalyNote",
        "unsupervisedStrings.detectButton",
        "unsupervisedStrings.flaggedRowsTemplate",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<UnsupervisedLearningLane selected={selected} />" in page
    assert 'stage === "unsupervised-learning"' in page
    # the machine rows stay machine — the method option tokens, the
    # request vocabulary, the aria-labels, and the host's own reports
    assert '<option value="dbscan">DBSCAN</option>' in src
    assert '<option value="meanshift">Mean Shift</option>' in src
    assert '<option value="kmeans">k-means</option>' in src
    assert 'aria-label="the clustering method"' in src
    assert 'aria-label="the PCA components"' in src
    assert "min_samples" in src
    assert '"n/a"' in src
    assert "clusterResult.summary" in src
    assert "pcaResult.honesty_note" in src
    assert "anomalyResult.honesty_note" in src
    assert "unsupervisedApi.cluster" in src
    assert "unsupervisedApi.pca" in src
    assert "unsupervisedApi.anomaly" in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(unsupervisedStrings.jobSubmittedTemplate" in src
    assert "fmtN(unsupervisedStrings.labelsLineTemplate" in src
    assert "fmtN(unsupervisedStrings.diagnosticsTemplate" in src
    assert "fmtN(unsupervisedStrings.modesSuffixTemplate" in src
    assert "fmtN(unsupervisedStrings.mixingWeightsTemplate" in src
    assert "fmtN(unsupervisedStrings.mergeHeightsTemplate" in src
    assert "fmtN(unsupervisedStrings.flaggedRowsTemplate" in src


def test_the_ml_unsupervised_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlUnsupervised`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (part18 §4.3 + §4.5, DBSCAN,
    Mean Shift, Spectral, k-means, GMM, AIC/BIC, silhouette,
    Davies–Bouldin, Calinski–Harabasz, PCA, pca_reduce, n_clusters,
    Isolation Forest, contamination) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlUnsupervised")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlUnsupervised")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 43

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["title"] == "Unsupervised Learning (part18 §4.3 + §4.5)"
    assert en_branch["jobSubmittedTemplate"] == (
        "submitted as job {0} — watch the Job Center; sync mode re-runs inline"
    )
    assert en_branch["diagnosticsTemplate"] == (
        "diagnostics — silhouette {0} · Davies–Bouldin {1} · "
        "Calinski–Harabasz {2} · noise {3} ({4})"
    )
    assert en_branch["contaminationLabel"] == "contamination (auto or 0.0–0.5)"

    # the machine tokens stay Latin inside the Persian prose
    assert "part18 §4.3 + §4.5" in fa_branch["title"]
    for token in ("DBSCAN", "Mean Shift", "Spectral", "k-means", "GMM"):
        assert token in fa_branch["clusteringNote"], token
    for token in ("silhouette", "Davies–Bouldin", "Calinski–Harabasz"):
        assert token in fa_branch["diagnosticsTemplate"], token
    assert "PCA" in fa_branch["pcaTitle"]
    for token in ("pca_reduce", "PC1"):
        assert token in fa_branch["pcaNote"], token
    assert "n_clusters" in fa_branch["needExplicitNClusters"]
    assert "eps" in fa_branch["epsLabel"]
    assert "Isolation Forest" in fa_branch["anomalyTitle"]
    for token in ("contamination", "decision_function", "sklearn"):
        assert token in fa_branch["anomalyNote"], token

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_unsupervised_ride_is_pinned() -> None:
    """The Unsupervised Learning lane's vitest twin carries the frozen-
    anchor, the fixture-value, the gating-pointer, the runtime-switch,
    the Persian-from-start, and the data-guard assertions so the ride
    cannot silently regress to component-local literals."""
    twin = _read(
        SRC / "features" / "ml" / "__tests__" / "MLUnsupervised.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # fixture values, the gating pointers, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.mlUnsupervised.title",
        "en.mlUnsupervised.clusteringNote",
        "fa.mlUnsupervised.clusteringTitle",
        "Object.keys(fa.mlUnsupervised)",
        "DBSCAN -- eps=1",
        "submitted as job job-unsup-9",
        "labels: n=163, distinct clusters 2, noise present",
        "the components are the axes of maximum retained variance",
        "تشخیص‌ها — silhouette",
        "anomaly labels are contamination-threshold verdicts",
        "fa.mlUnsupervised.headerComponent",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (flight 46 — the ML page-body's Reinforcement Learning
# lane, the Machine Learning workspace continuing) — the EXPERIMENTAL
# lane rides the live locale through the ``mlReinforcement`` branch
# (the FeatureChips precedent: the component itself binds the
# dictionary, so the MLPage mount at the ``reinforcement-learning``
# stage needs no change).


def test_the_ml_reinforcement_lane_consumes_the_dictionary() -> None:
    """The ML page's EXPERIMENTAL Reinforcement Learning lane rides the
    live dictionary through the component's OWN ``mlReinforcement``
    binding (the FeatureChips precedent): the experimental header with
    its scientific-honesty note, the agent select's prose
    parentheticals, the episodes/seed labels, the Train button with
    its busy label, and the result lines' chrome templates localize
    while the canonical algorithm names, the env string, the request
    vocabulary, and every measured VALUE stay machine — a re-frozen
    English literal in the component is a red test."""
    src = _read(UNSUPERVISED_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlReinforcement" in src
    assert "reinforceStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Reinforcement Learning — experimental" not in src, (
        "the lane title re-froze"
    )
    assert "NOT supervised registry entries and NOT pharmaceutical models" not in src, (
        "the honesty note re-froze"
    )
    assert "Q-Learning (off-policy TD)" not in src, "the agent option re-froze"
    assert "never settled (reported honestly)" not in src, (
        "the honest verdict re-froze"
    )
    assert "Train agent" not in src, "the train button re-froze"
    assert "reward curve: {0} episodes" not in src, "the reward template re-froze"
    assert "greedy policy over {0} states" not in src, "the policy template re-froze"
    assert "submitted as job {0} — watch the Job Center" not in src, (
        "the job template re-froze"
    )
    # the lookup render sites (the labels, the options, the templates)
    for pin in (
        "reinforceStrings.title",
        "reinforceStrings.headerNote",
        "reinforceStrings.agentLabel",
        "reinforceStrings.agentOptionQLearning",
        "reinforceStrings.agentOptionSarsa",
        "reinforceStrings.agentOptionDqn",
        "reinforceStrings.agentOptionReinforce",
        "reinforceStrings.agentOptionActorCritic",
        "reinforceStrings.episodesLabel",
        "reinforceStrings.seedLabel",
        "reinforceStrings.trainButton",
        "reinforceStrings.trainingLabel",
        "reinforceStrings.jobSubmittedTemplate",
        "reinforceStrings.experimentalResultTemplate",
        "reinforceStrings.successRateTemplate",
        "reinforceStrings.neverSettled",
        "reinforceStrings.rewardCurveTemplate",
        "reinforceStrings.policyTemplate",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<ReinforceLane />" in page
    assert 'stage === "reinforcement-learning"' in page
    # the machine rows stay machine — the request vocabulary, the
    # policy report, the engine's own notes, and the aria landmark
    assert 'aria-labelledby="reinforce-lane"' in src
    assert "reinforceApi.train" in src
    assert 'mode: "sync"' in src
    assert "rows: 4" in src
    assert "cols: 5" in src
    assert "Object.keys(runResult.policy)" in src
    assert 'runResult.notes.join("; ")' in src
    assert '"n/a"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(reinforceStrings.jobSubmittedTemplate" in src
    assert "fmtN(reinforceStrings.experimentalResultTemplate" in src
    assert "fmtN(reinforceStrings.successRateTemplate" in src
    assert "fmtN(reinforceStrings.rewardCurveTemplate" in src
    assert "fmtN(reinforceStrings.policyTemplate" in src


def test_the_ml_reinforcement_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlReinforcement`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (Q-learning, SARSA, DQN,
    REINFORCE, Actor-Critic, NumPy, part18 §6) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlReinforcement")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlReinforcement")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 18

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &apos; renders the apostrophe)
    assert en_branch["title"] == "Reinforcement Learning — experimental"
    assert en_branch["agentOptionQLearning"] == "Q-Learning (off-policy TD)"
    assert en_branch["rewardCurveTemplate"] == (
        "reward curve: {0} episodes · first-20 mean {1} → last-20 mean "
        "{2} · max {3}"
    )
    assert en_branch["policyTemplate"] == "greedy policy over {0} states; actions {1}"

    # the machine tokens stay Latin inside the Persian prose
    for token in ("Q-learning", "SARSA", "DQN", "NumPy", "REINFORCE"):
        assert token in fa_branch["headerNote"], token
    assert "Q-Learning" in fa_branch["agentOptionQLearning"]
    assert "SARSA" in fa_branch["agentOptionSarsa"]
    assert "NumPy" in fa_branch["agentOptionDqn"]
    assert "REINFORCE" in fa_branch["agentOptionReinforce"]
    assert "Actor-Critic" in fa_branch["agentOptionActorCritic"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_reinforcement_ride_is_pinned() -> None:
    """The Reinforcement Learning lane's vitest twin carries the
    frozen-anchor, the fixture-value, the never-settled verdict, the
    runtime-switch, the Persian-from-start, and the data-guard
    assertions so the ride cannot silently regress to component-local
    literals."""
    twin = _read(
        SRC / "features" / "ml" / "__tests__" / "MLReinforcement.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # fixture values, the honest verdict, the runtime switch, the
    # Persian-from-start drive, the data guards)
    for pin in (
        "en.mlReinforcement.title",
        "en.mlReinforcement.headerNote",
        "fa.mlReinforcement.title",
        "Object.keys(fa.mlReinforcement)",
        "experimental result — q_learning over GridWorldEnv",
        "convergence episode 95",
        "never settled (reported honestly)",
        "tabular q_learning, deterministic grid world",
        "reward curve: 150 episodes",
        'method: "q_learning"',
        "REINFORCE (گرادیانِ سیاست)",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (the c3 batch completion — flights r523-r528, the
# thirty-rounds firing continuing) — the ML page-body's LAST six lanes
# (the workflow builder, the semi-supervised twin cards, the
# explainability + conformal cards, the multi-response regression lane,
# the experimental-design (RSM) lane, and the export lane) ride the live
# dictionary through their own branches (``mlWorkflowBuilder`` /
# ``mlSemiSupervised`` / ``mlExplainability`` / ``mlMultiresponse`` /
# ``mlExperimentalDesign`` / ``mlExport``) with the bindings in
# ``MLPage.tsx`` (``builderStrings`` / ``semiStrings`` / ``xaiStrings``
# / ``mrsStrings`` / ``doeStrings`` / ``exportStrings``).


def test_the_ml_workflow_builder_lane_consumes_the_dictionary() -> None:
    """The ML page renders its workflow-builder lane through the live
    ``mlWorkflowBuilder`` branch: the intro note, the registry line
    over the §8 engine's own step/port-kind vocabulary, the synthetic
    note, the template line with the honest leakage suffix, the
    template/mode/spec field labels with the seed and records bounds,
    the Validate/Run/Ledger buttons with their busy labels, the
    valid/invalid and topological-order lines, the run line, both
    tables' headers, the reproducibility line, and the ledger title;
    the spec/template/run payloads, the digests, the node ids and
    states, and the sync/job request tokens stay machine — a re-frozen
    English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlWorkflowBuilder" in src
    assert "builderStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "The part13 §8 lane over the REAL in-tree engine" not in src, (
        "the intro note re-froze"
    )
    assert "two ports compatible only when their kinds are EQUAL" not in src, (
        "the registry line re-froze"
    )
    assert "the honest leakage reorder" not in src, (
        "the leakage suffix re-froze"
    )
    assert "the construct canvas — edit the nodes, wiring" not in src, (
        "the spec label re-froze"
    )
    assert "the gates fire client-side before any request" not in src, (
        "the run bounds re-froze"
    )
    assert "the canonical digest is the spec's identity" not in src, (
        "the topological line re-froze"
    )
    assert "select a row for the full record" not in src, (
        "the ledger title re-froze"
    )
    # the lookup render sites
    for pin in (
        "builderStrings.introNote",
        "builderStrings.registryLineTemplate",
        "builderStrings.syntheticNote",
        "builderStrings.templateLineTemplate",
        "builderStrings.leakageSuffix",
        "builderStrings.templateLabel",
        "builderStrings.syncOptionLabel",
        "builderStrings.jobOptionLabel",
        "builderStrings.seedLabelTemplate",
        "builderStrings.recordsLabelTemplate",
        "builderStrings.specLabel",
        "builderStrings.runBoundsTemplate",
        "builderStrings.validateButton",
        "builderStrings.validatingLabel",
        "builderStrings.runButton",
        "builderStrings.runningLabel",
        "builderStrings.validLineTemplate",
        "builderStrings.invalidLineTemplate",
        "builderStrings.topologicalLineTemplate",
        "builderStrings.runLineTemplate",
        "builderStrings.headerNode",
        "builderStrings.headerStep",
        "builderStrings.headerState",
        "builderStrings.headerErrorReason",
        "builderStrings.headerArtifacts",
        "builderStrings.reproducibilityTemplate",
        "builderStrings.ledgerButton",
        "builderStrings.ledgerReadingLabel",
        "builderStrings.ledgerTitleTemplate",
        "builderStrings.headerRun",
        "builderStrings.headerWorkflow",
        "builderStrings.headerSeed",
        "builderStrings.headerNodes",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "workflow-builder"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    for pin in (
        "fmtN(builderStrings.registryLineTemplate",
        "fmtN(builderStrings.templateLineTemplate",
        "fmtN(builderStrings.seedLabelTemplate",
        "fmtN(builderStrings.recordsLabelTemplate",
        "fmtN(builderStrings.runBoundsTemplate",
        "fmtN(builderStrings.validLineTemplate",
        "fmtN(builderStrings.invalidLineTemplate",
        "fmtN(builderStrings.topologicalLineTemplate",
        "fmtN(builderStrings.runLineTemplate",
        "fmtN(builderStrings.reproducibilityTemplate",
        "fmtN(builderStrings.ledgerTitleTemplate",
    ):
        assert pin in src, f"the template lookup left the page: {pin}"
    # the machine knobs stay machine — the aria-labelled editor chrome,
    # the sync/job option values, and the spec parser's own validation
    # strings (page-local, never dictionary chrome)
    for pin in (
        'aria-label="workflow template"',
        'aria-label="workflow run mode"',
        'aria-label="workflow seed"',
        'aria-label="workflow synthetic records"',
        'aria-label="workflow spec"',
        '<option value="sync">',
        '<option value="job">',
        "the spec is empty — load a template or paste a spec",
        "the spec must be a JSON object (the route's own shape)",
    ):
        assert pin in src, f"the machine pin left the page: {pin}"


def test_the_ml_workflow_builder_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlWorkflowBuilder`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (pharmaml.workflow, JobManager,
    SQLite, SYNTHETIC, sync/job, digest, digest_kind) kept Latin inside
    the Persian prose — except the job-mode option label, the machine
    token plus the engine's own name verbatim, an honest exemption, not
    a translation miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlWorkflowBuilder")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlWorkflowBuilder")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 33

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["registryLineTemplate"] == (
        "The registry: {0} steps · {1} port kinds ({2}) — two ports "
        "compatible only when their kinds are EQUAL, never an implicit "
        "conversion."
    )
    assert en_branch["templateLabel"] == "template (the saved chains)"
    assert en_branch["syncOptionLabel"] == "sync (bounded)"
    assert en_branch["seedLabelTemplate"] == "seed (0–{0})"
    assert en_branch["recordsLabelTemplate"] == (
        "records ({0}–{1}, SYNTHETIC stand-in)"
    )
    assert en_branch["runLineTemplate"] == (
        "run {0} · {1} · {2} · seed {3} · {4} completed / {5} failed / "
        "{6} skipped / {7} cancelled"
    )
    assert en_branch["headerArtifacts"] == (
        "artifacts (kind · digest_kind · lineage)"
    )
    assert en_branch["reproducibilityTemplate"] == (
        "reproducibility — toolkit {0} · python {1} ({2}) · {3} · spec "
        "digest {4}… · {5}"
    )
    assert en_branch["ledgerTitleTemplate"] == (
        "The execution history ({0} runs — {1}) — select a row for the "
        "full record"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "pharmaml.workflow" in fa_branch["introNote"]
    assert "JobManager" in fa_branch["introNote"]
    assert "SQLite" in fa_branch["introNote"]
    assert "SYNTHETIC" in fa_branch["syntheticNote"]
    assert "sync" in fa_branch["runBoundsTemplate"]
    assert "job" in fa_branch["runBoundsTemplate"]
    assert "digest" in fa_branch["validLineTemplate"]
    assert "digest_kind" in fa_branch["headerArtifacts"]

    # the genuinely-Latin canonical value: the job-mode option label
    # stays the machine token + the engine's own name, Latin in BOTH
    # locales (the Persian drops the article — still no Arabic script)
    assert fa_branch["jobOptionLabel"] == "job (JobManager)"

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key == "jobOptionLabel":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_workflow_builder_ride_is_pinned() -> None:
    """The workflow-builder lane's vitest twin carries the
    frozen-anchor, the registry/template/result-line templates, the
    run+ledger drives, the Persian-from-start drive, and the
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLWorkflowBuilder.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlWorkflowBuilder.introNote",
        "en.mlWorkflowBuilder.runButton",
        "en.mlWorkflowBuilder.ledgerTitleTemplate",
        "fa.mlWorkflowBuilder.templateLabel",
        "fa.mlWorkflowBuilder.runBoundsTemplate",
        "Object.keys(fa.mlWorkflowBuilder)",
        "guided-qsar · COMPLETED · seed 42",
        "3 completed / 0 failed / 0 skipped / 0 cancelled",
        "reproducibility — toolkit 1",
        "spec digest 3f2a3f2a3f2a3f2a…",
        "سازندهٔ جریان‌کار",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_semi_supervised_lane_consumes_the_dictionary() -> None:
    """The ML page renders its semi-supervised lane (the classification
    card + the part26 R21 regression card) through the live
    ``mlSemiSupervised`` branch: the select-first notes, the
    classification-only refusal note, the method/base-estimator labels
    with their option display names, the Train buttons with their busy
    labels, the intro notes, the labels preview, the held-out
    evaluation card (the title, the engine badge, the spec note, the
    button, the note, the four metric labels, the repeats label, the
    negative-delta note), the regression lane's title, intro,
    labeled-rows/stopping/fit/holdout lines, both tables' headers, and
    the audit/baseline captions; the mask_fraction/k_best/max_iter
    bare request-key labels (the n_jobs precedent), the method select
    values, the JobRunCard labels, and the mask-fraction machine
    validations stay machine — a re-frozen English literal in the page
    is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlSemiSupervised" in src
    assert "semiStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "the semi-supervised lane runs over the registered frame" not in src, (
        "the select-first note re-froze"
    )
    assert "semi-supervised training is a classification surface" not in src, (
        "the backend's own 422 message re-froze"
    )
    assert "the per-iteration pseudo-label audit" not in src, (
        "the audit caption re-froze"
    )
    assert "the supervised-baseline comparison on the same holdout" not in src, (
        "the baseline caption re-froze"
    )
    assert "a negative delta is a result, not a failure" not in src, (
        "the negative-delta note re-froze"
    )
    assert "its ensemble-agreement self-training fits CONTINUOUS targets only" not in src, (
        "the regression refusal re-froze"
    )
    assert "the comparison is the deliverable, never a promise" not in src, (
        "the regression intro re-froze"
    )
    assert "never a request the backend will 422" not in src, (
        "the regression refusal closer re-froze"
    )
    # the lookup render sites
    for pin in (
        "semiStrings.selectFirstNote",
        "semiStrings.classificationOnlyNoteTemplate",
        "semiStrings.methodSelfTrainingOption",
        "semiStrings.methodLabelSpreadingOption",
        "semiStrings.methodLabelPropagationOption",
        "semiStrings.baseEstimatorLabel",
        "semiStrings.baseDefaultOption",
        "semiStrings.trainButton",
        "semiStrings.introNote",
        "semiStrings.labelsPreviewTemplate",
        "semiStrings.registeredSuffixTemplate",
        "semiStrings.noModelSuffix",
        "semiStrings.heldoutTitle",
        "semiStrings.engineBadge",
        "semiStrings.evalSpecNoteTemplate",
        "semiStrings.evaluateButton",
        "semiStrings.evaluatingLabel",
        "semiStrings.evalNote",
        "semiStrings.heldoutAccuracyLabel",
        "semiStrings.deltaVsBaselineLabel",
        "semiStrings.repeatsLabel",
        "semiStrings.negativeDeltaNote",
        "semiStrings.selectFirstRegressionNote",
        "semiStrings.regressionRefusalNoteTemplate",
        "semiStrings.regressionTitle",
        "semiStrings.regressionBaseDefaultOption",
        "semiStrings.regressionTrainButton",
        "semiStrings.regressionIntroNote",
        "semiStrings.labeledRowsTemplate",
        "semiStrings.stoppingTemplate",
        "semiStrings.holdoutRowsTemplate",
        "semiStrings.auditCaption",
        "semiStrings.headerIter",
        "semiStrings.headerCandidates",
        "semiStrings.headerAccepted",
        "semiStrings.headerRejected",
        "semiStrings.headerMeanSigma",
        "semiStrings.headerThreshold",
        "semiStrings.baselineCaption",
        "semiStrings.headerModel",
        "semiStrings.rowSupervisedBaseline",
        "semiStrings.rowSemiSupervisedRow",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "semi-supervised-learning"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    for pin in (
        "fmtN(semiStrings.classificationOnlyNoteTemplate",
        "fmtN(semiStrings.evalSpecNoteTemplate",
        "fmtN(semiStrings.labelsPreviewTemplate",
        "fmtN(semiStrings.registeredSuffixTemplate",
        "fmtN(semiStrings.regressionRefusalNoteTemplate",
        "fmtN(semiStrings.labeledRowsTemplate",
        "fmtN(semiStrings.stoppingTemplate",
        "fmtN(semiStrings.holdoutRowsTemplate",
    ):
        assert pin in src, f"the template lookup left the page: {pin}"
    # the machine knobs stay machine — the bare request-key label
    # nodes (the n_jobs precedent), the regression card's aria-labelled
    # editor, the JobRunCard result labels, and the mask-fraction
    # machine validations
    for pin in (
        "                    method",
        "                    mask_fraction",
        "                    threshold",
        "                    k_best",
        "                    max_iter",
        "                    kernel",
        "                    gamma",
        "                    ensemble_size",
        "                    accept_quantile",
        "                    holdout_fraction",
        'aria-label="the semi-supervised regression base estimator"',
        'aria-label="the semi-supervised regression mask fraction"',
        'aria-label="the semi-supervised regression ensemble size"',
        'aria-label="the semi-supervised regression accept quantile"',
        'aria-label="the semi-supervised regression max iterations"',
        'aria-label="the semi-supervised regression holdout fraction"',
        'aria-label="the semi-supervised regression random state"',
        'resultLabel="the semi-supervised fit"',
        'resultLabel="the held-out semi-supervised evaluation"',
        (
            "mask_fraction must be a fraction in [0.05, 0.9], or empty "
            "when the target column already carries the unlabeled marker"
        ),
    ):
        assert pin in src, f"the machine pin left the page: {pin}"


def test_the_ml_semi_supervised_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlSemiSupervised`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (mask_fraction,
    /api/v1/ml/predict, LogisticRegression, evaluate_semi_supervised,
    scikit-learn, part26 R21, ridge) kept Latin inside the Persian
    prose — except the three canonical-Latin statistical headers
    (MAE / RMSE / R²) which keep the backend's own tokens in BOTH
    locales, an honest exemption, not a translation miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlSemiSupervised")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlSemiSupervised")

    # the flat parser's letter-only key pattern drops the three
    # digit-keyed values (heldoutF1Label / baselineF1Label / headerR2)
    # — 47 letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 47

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["trainButton"] == "Train semi-supervised"
    assert en_branch["engineBadge"] == "the real evaluate_semi_supervised engine"
    assert en_branch["labeledRowsTemplate"] == "labeled rows: {0} → {1} (+{2} pseudo)"
    assert en_branch["auditCaption"] == "the per-iteration pseudo-label audit"
    assert en_branch["headerMeanSigma"] == "mean σ"
    assert en_branch["baselineCaption"] == (
        "the supervised-baseline comparison on the same holdout"
    )
    assert en_branch["rowSupervisedBaseline"] == "supervised baseline"
    assert en_branch["regressionTitle"] == "Semi-supervised regression (part26 R21)"

    # the machine tokens stay Latin inside the Persian prose
    assert "mask_fraction" in fa_branch["introNote"]
    assert "/api/v1/ml/predict" in fa_branch["introNote"]
    assert "LogisticRegression" in fa_branch["baseDefaultOption"]
    assert "evaluate_semi_supervised" in fa_branch["engineBadge"]
    assert "test_size 0.25" in fa_branch["evalSpecNoteTemplate"]
    assert "random_state 42" in fa_branch["evalSpecNoteTemplate"]
    assert "scikit-learn" in fa_branch["noModelSuffix"]
    assert "part26 R21" in fa_branch["regressionTitle"]
    assert "ridge" in fa_branch["regressionBaseDefaultOption"]

    # the three digit-keyed values the flat parser drops: the EN raw
    # lines pinned verbatim; the FA keys present with headerR2 keeping
    # the canonical Latin token while the two F1 labels translate
    for raw_pin in (
        '    heldoutF1Label: "held-out F1 (macro):",',
        '    baselineF1Label: "baseline F1 (macro):",',
    ):
        assert raw_pin in _read(I18N / "en.ts"), raw_pin
    for key_pin in (
        '    heldoutF1Label: "',
        '    baselineF1Label: "',
    ):
        assert key_pin in _read(I18N / "fa.ts"), key_pin
    assert '    headerR2: "R²",' in _read(I18N / "fa.ts")

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key in ("headerMae", "headerRmse"):
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_semi_supervised_ride_is_pinned() -> None:
    """The semi-supervised lane's vitest twin carries the
    frozen-anchor, the classification-card chrome, the regression drive
    with the machine telemetry, the Persian-from-start drive, and the
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLSemiSupervised.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlSemiSupervised.baseEstimatorLabel",
        "en.mlSemiSupervised.heldoutTitle",
        "fa.mlSemiSupervised.baseDefaultOption",
        "fa.mlSemiSupervised.heldoutTitle",
        "Object.keys(fa.mlSemiSupervised)",
        "method self_training · 3 seeded repeats",
        "labeled rows: 40 → 47 (+7 pseudo)",
        "backend default (ridge)",
        "ردیف‌های برچسب‌دار: 40 → 47",
        "یادگیریِ نیمه‌نظارتی",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_explainability_lane_consumes_the_dictionary() -> None:
    """The ML page renders its explainability lane (the SHAP card + the
    conformal calibration card) through the live ``mlExplainability``
    branch: the select-first notes, the max-rows and figure-artifacts
    labels, the explain button with its busy label, the model/dataset
    line, the intro note, the workflow-artifacts title, the conformal
    card's title + description + labels + options + button + intro,
    and the catalog-error/slice/result-line templates with the
    interval/label-set tables' headers; the conditional-mode vocabulary
    and the aria-labelled editor stay machine — a re-frozen English
    literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlExplainability" in src
    assert "xaiStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "the SHAP explanation runs over that model's own training dataset's feature matrix" not in src, (
        "the select-first note re-froze"
    )
    assert "the tree-family SHAP lane" not in src, "the intro re-froze"
    assert "naming the permutation-importance sibling" not in src, (
        "the refusal note re-froze"
    )
    assert "the finite-sample guarantee needs exchangeable held-out rows" not in src, (
        "the conformal intro re-froze"
    )
    assert "no actual points are drawn; the empirical coverage line" not in src, (
        "the per-row note re-froze"
    )
    assert "label sets are categorical — no numeric lower/upper per row" not in src, (
        "the no-plot note re-froze"
    )
    assert "the family catalog could not be fetched" not in src, (
        "the catalog-error template re-froze"
    )
    # the lookup render sites
    for pin in (
        "xaiStrings.selectFirstNote",
        "xaiStrings.maxRowsLabel",
        "xaiStrings.figureArtifactsLabel",
        "xaiStrings.explainButton",
        "xaiStrings.explainingLabel",
        "xaiStrings.modelDatasetLineTemplate",
        "xaiStrings.introNote",
        "xaiStrings.workflowArtifactsTitle",
        "xaiStrings.conformalTitle",
        "xaiStrings.conformalDescription",
        "xaiStrings.conformalSelectFirstNote",
        "xaiStrings.alphaLabel",
        "xaiStrings.calibrationRowsLabel",
        "xaiStrings.testRowsLabel",
        "xaiStrings.smilesColumnLabel",
        "xaiStrings.smilesNoneOption",
        "xaiStrings.conditionalLabel",
        "xaiStrings.conditionalSplitOption",
        "xaiStrings.conditionalLabelOption",
        "xaiStrings.conformalButton",
        "xaiStrings.calibratingLabel",
        "xaiStrings.conformalIntroNote",
        "xaiStrings.catalogErrorTemplate",
        "xaiStrings.sliceLineTemplate",
        "xaiStrings.sliceTruncatedSuffix",
        "xaiStrings.sliceSmilesSuffixTemplate",
        "xaiStrings.regLineTemplate",
        "xaiStrings.intervalPlotTitle",
        "xaiStrings.noIntervalsNote",
        "xaiStrings.perRowNote",
        "xaiStrings.headerRow",
        "xaiStrings.headerPrediction",
        "xaiStrings.headerLower",
        "xaiStrings.headerUpper",
        "xaiStrings.empiricalCoverageTemplate",
        "xaiStrings.headerScaffoldGroup",
        "xaiStrings.headerCoverage",
        "xaiStrings.headerMeanSize",
        "xaiStrings.clsLineTemplate",
        "xaiStrings.thresholdSuffixTemplate",
        "xaiStrings.labelThresholdsTemplate",
        "xaiStrings.headerCovered",
        "xaiStrings.clsNoPlotNote",
        "xaiStrings.clsEmpiricalTemplate",
        "xaiStrings.headerClass",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "explainability"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    for pin in (
        "fmtN(xaiStrings.modelDatasetLineTemplate",
        "fmtN(xaiStrings.catalogErrorTemplate",
        "fmtN(xaiStrings.sliceLineTemplate",
        "fmtN(xaiStrings.sliceSmilesSuffixTemplate",
        "fmtN(xaiStrings.regLineTemplate",
        "fmtN(xaiStrings.empiricalCoverageTemplate",
        "fmtN(xaiStrings.clsLineTemplate",
        "fmtN(xaiStrings.thresholdSuffixTemplate",
        "fmtN(xaiStrings.labelThresholdsTemplate",
        "fmtN(xaiStrings.clsEmpiricalTemplate",
    ):
        assert pin in src, f"the template lookup left the page: {pin}"
    # the machine knobs stay machine — the conformal editor's
    # aria-labelled chrome, the shared model-evaluation conditional
    # vocabulary, and the client-side bounds validations
    for pin in (
        'aria-label="conformal alpha"',
        'aria-label="conformal calibration rows"',
        'aria-label="conformal test rows"',
        'aria-label="conformal smiles column"',
        'aria-label="conformal conditional mode"',
        'aria-label="conformal interval rows"',
        'aria-label="conformal coverage table"',
        'aria-label="conformal label-set rows"',
        'aria-label="conformal per-class coverage table"',
        "MODEL_EVALUATION_CONDITIONAL_LITERALS",
        "max_rows must be an integer in [1",
        "the calibration slice needs at least 2 rows and the test slice at least 1",
        "alpha must be strictly between 0 and 1",
        "the trained model's view carries no feature list",
    ):
        assert pin in src, f"the machine pin left the page: {pin}"


def test_the_ml_explainability_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlExplainability`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (SHAP, /api/v1/ml/explain,
    shap_summary, beeswarm, permutation-importance, prediction_sd,
    uncertainty_threshold, conformal-regression,
    conformal-classification, SMILES, Split/CV) kept Latin inside the
    Persian prose — except the four canonical-Latin payload column
    names (n_test / n_covered / prediction_set / set_size) which keep
    the backend's own tokens in BOTH locales, an honest exemption, not
    a translation miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlExplainability")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlExplainability")

    # the flat parser's letter-only key pattern drops the two
    # digit-keyed templates (first20IntervalsTemplate /
    # first20LabelSetsTemplate) — 49 letter-keyed entries stand,
    # identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 49

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["maxRowsLabel"] == "max rows"
    assert en_branch["conformalTitle"] == "Conformal calibration"
    assert en_branch["smilesNoneOption"] == "(none — no coverage table)"
    assert en_branch["conditionalSplitOption"] == "split (marginal)"
    assert en_branch["regLineTemplate"] == (
        "split-conformal intervals — alpha {0} · radius {1} · mean width "
        "{2} · {3} calibration rows · rank {4}"
    )
    assert en_branch["clsEmpiricalTemplate"] == (
        "empirical coverage (never the guarantee): {0}{1} covered{2} · "
        "mean set size {3}"
    )
    assert en_branch["headerPredictionSet"] == "prediction_set"

    # the machine tokens stay Latin inside the Persian prose
    assert "POST /api/v1/ml/explain" in fa_branch["introNote"]
    assert "shap_summary" in fa_branch["introNote"]
    assert "beeswarm" in fa_branch["introNote"]
    assert "permutation-importance" in fa_branch["introNote"]
    assert "prediction_sd" in fa_branch["introNote"]
    assert "uncertainty_threshold" in fa_branch["introNote"]
    assert "conformal-regression" in fa_branch["conformalDescription"]
    assert "conformal-classification" in fa_branch["conformalDescription"]
    assert "Split/CV" in fa_branch["conformalIntroNote"]
    assert "SMILES" in fa_branch["smilesColumnLabel"]
    assert "alpha {0}" in fa_branch["regLineTemplate"]

    # the four canonical-Latin exceptions: the payload column names
    # keep the backend's own tokens in BOTH locales (the digit-keyed
    # first-20 templates translate — their keys pinned against the raw
    # sources below)
    for key in ("headerNTest", "headerNCovered", "headerPredictionSet", "headerSetSize"):
        assert fa_branch[key] == en_branch[key], key
    assert (
        '    first20IntervalsTemplate: "first 20 of {0} interval rows rendered",'
        in _read(I18N / "en.ts")
    )
    for key_pin in (
        '    first20IntervalsTemplate: "',
        '    first20LabelSetsTemplate: "',
    ):
        assert key_pin in _read(I18N / "fa.ts"), key_pin

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key in ("headerNTest", "headerNCovered", "headerPredictionSet", "headerSetSize"):
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_explainability_ride_is_pinned() -> None:
    """The explainability lane's vitest twin carries the frozen-anchor,
    the twin-card chrome, the explain drive with the engine's own
    report, the Persian-from-start drive, and the data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLExplainability.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlExplainability.explainButton",
        "en.mlExplainability.conformalTitle",
        "fa.mlExplainability.conformalTitle",
        "fa.mlExplainability.conditionalLabel",
        "Object.keys(fa.mlExplainability)",
        "engine: shap_summary",
        "explained 24 of 24 rows",
        "shap-importance.png",
        "تفسیرپذیری و عدم‌قطعیت",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_multiresponse_lane_consumes_the_dictionary() -> None:
    """The ML page renders its multi-response regression lane through
    the live ``mlMultiresponse`` branch: the intro note, the
    strategy/base-estimator/missing-strategy labels with their option
    display names, the dataset label with its demo option, the CV and
    split knobs, the group/target-weights labels, the two toggles, the
    columns templates, the Train button with its busy label, the
    mechanism line, the provenance phrases, the meta line, the
    aggregates line with its suffix, the correlation and residuals
    titles, the residual sample, the export button with its artifact
    line, the predictions block, and the models-list table headers;
    the strategy/missing option values, the session's target names,
    and the multi-response machine validations stay machine — a
    re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlMultiresponse" in src
    assert "mrsStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "the generic multi-target supervised pipeline the domain lanes" not in src, (
        "the intro note re-froze"
    )
    assert "the only honest route for SVR/GBR" not in src, (
        "the wrapper mechanism note re-froze"
    )
    assert "never hidden behind the uniform/weighted aggregates reported alongside" not in src, (
        "the per-target honesty note re-froze"
    )
    assert "the aggregate rides alongside, never instead" not in src, (
        "the aggregates suffix re-froze"
    )
    assert "a weak target cannot hide" not in src, (
        "the aggregates suffix re-froze"
    )
    assert "the stable order is the selection order" not in src, (
        "the target-columns template re-froze"
    )
    assert "the comparison surface (per-target R2 side by side)" not in src, (
        "the models-list title re-froze"
    )
    # the lookup render sites
    for pin in (
        "mrsStrings.introNote",
        "mrsStrings.baseEstimatorLabel",
        "mrsStrings.missingStrategyLabel",
        "mrsStrings.completeCaseOption",
        "mrsStrings.perTargetOption",
        "mrsStrings.datasetLabel",
        "mrsStrings.demoOption",
        "mrsStrings.cvFoldsLabel",
        "mrsStrings.testSizeLabel",
        "mrsStrings.randomSeedLabel",
        "mrsStrings.groupColumnLabel",
        "mrsStrings.groupColumnPlaceholder",
        "mrsStrings.targetWeightsLabel",
        "mrsStrings.targetWeightsPlaceholder",
        "mrsStrings.featurePreprocessLabel",
        "mrsStrings.targetScalingLabel",
        "mrsStrings.featureColumnsTemplate",
        "mrsStrings.targetColumnsTemplate",
        "mrsStrings.trainButton",
        "mrsStrings.trainingLabel",
        "mrsStrings.mechanismLineTemplate",
        "mrsStrings.sampleWeightsSupportedPhrase",
        "mrsStrings.noSampleWeightsPhrase",
        "mrsStrings.registryLoadingPhrase",
        "mrsStrings.demoProvenancePhrase",
        "mrsStrings.datasetProvenanceTemplate",
        "mrsStrings.metaLineTemplate",
        "mrsStrings.mseLabel",
        "mrsStrings.explainedVarLabel",
        "mrsStrings.testRowsSuffixTemplate",
        "mrsStrings.aggregatesLineTemplate",
        "mrsStrings.aggregatesSuffix",
        "mrsStrings.correlationTitle",
        "mrsStrings.residualsTitle",
        "mrsStrings.residualSampleTemplate",
        "mrsStrings.exportButton",
        "mrsStrings.exportArtifactTemplate",
        "mrsStrings.predictionsTitle",
        "mrsStrings.predictModelIdPlaceholder",
        "mrsStrings.predictButton",
        "mrsStrings.predictingLabel",
        "mrsStrings.modelsListTitle",
        "mrsStrings.headerModel",
        "mrsStrings.headerStrategy",
        "mrsStrings.headerTargets",
        "mrsStrings.headerUniformR2",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "multiresponse-regression"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    for pin in (
        "fmtN(mrsStrings.featureColumnsTemplate",
        "fmtN(mrsStrings.targetColumnsTemplate",
        "fmtN(mrsStrings.mechanismLineTemplate",
        "fmtN(mrsStrings.metaLineTemplate",
        "fmtN(mrsStrings.testRowsSuffixTemplate",
        "fmtN(mrsStrings.aggregatesLineTemplate",
        "fmtN(mrsStrings.residualSampleTemplate",
        "fmtN(mrsStrings.exportArtifactTemplate",
        "fmtN(mrsStrings.datasetProvenanceTemplate",
    ):
        assert pin in src, f"the template lookup left the page: {pin}"
    # the machine knobs stay machine — the aria-labelled editor, the
    # per-target R2 column header (the digit-keyed lookup), and the
    # multi-response machine validations
    for pin in (
        'aria-label="multiresponse strategy"',
        'aria-label="multiresponse base estimator"',
        'aria-label="multiresponse missing strategy"',
        'aria-label="multiresponse dataset"',
        'aria-label="multiresponse cv folds"',
        'aria-label="multiresponse test size"',
        'aria-label="multiresponse random seed"',
        'aria-label="multiresponse group column"',
        'aria-label="multiresponse target weights"',
        'aria-label="multiresponse preprocess"',
        'aria-label="multiresponse target scaling"',
        'aria-label="multiresponse residual target"',
        'aria-label="multiresponse predict rows"',
        'aria-label="multiresponse predict model id"',
        "select at least one feature column (the route's own bound)",
        "multi-response training needs at least 2 target columns (the route's own bound)",
        "give a model id (a train above fills it) and rows as a JSON array",
        "the rows must parse as JSON (an array of row objects)",
    ):
        assert pin in src, f"the machine pin left the page: {pin}"


def test_the_ml_multiresponse_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlMultiresponse`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (ml/multiresponse.py,
    MultiOutputRegressor, RegressorChain, SVR/GBR, per_target,
    SYNTHETIC, joblib, R2) kept Latin inside the Persian prose —
    except the MSE metric name which keeps the backend's own token in
    BOTH locales, an honest exemption, not a translation miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlMultiresponse")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlMultiresponse")

    # the flat parser's letter-only key pattern drops the two
    # digit-keyed headers (headerPerTargetR2 / headerUniformR2) — 45
    # letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 45

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["demoOption"] == "demo (synthetic, 240x5+3)"
    assert en_branch["groupColumnPlaceholder"] == "e.g. batch"
    assert en_branch["targetWeightsPlaceholder"] == "e.g. 3, 1, 1"
    assert en_branch["mechanismLineTemplate"] == "mechanism {0} · {1}"
    assert en_branch["metaLineTemplate"] == (
        "· split {0} ({1} train / {2} test) · usable rows per target {3} · "
        "fit {4}s · model {5} · run {6}"
    )
    assert en_branch["residualSampleTemplate"] == (
        "{0}: {1} of {2} test rows sampled (the bound is {3}, reported — "
        "never silent)"
    )
    assert en_branch["aggregatesSuffix"] == (
        " (the aggregate rides alongside, never instead — a weak target "
        "cannot hide)"
    )
    assert en_branch["exportArtifactTemplate"] == (
        "artifact {0} · {1} · {2} bytes (digest-verified download below)"
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "ml/multiresponse.py" in fa_branch["introNote"]
    assert "MultiOutputRegressor" in fa_branch["introNote"]
    assert "RegressorChain" in fa_branch["introNote"]
    assert "SVR/GBR" in fa_branch["introNote"]
    assert "per_target" in fa_branch["introNote"]
    assert "complete_case" in fa_branch["completeCaseOption"]
    assert "per_target" in fa_branch["perTargetOption"]
    assert "SYNTHETIC" in fa_branch["demoProvenancePhrase"]
    assert "joblib" in fa_branch["exportButton"]
    assert "R2 {0} RMSE {1}" in fa_branch["aggregatesLineTemplate"]

    # the canonical-Latin exception: the MSE metric name keeps the
    # backend's own token in BOTH locales (the digit-keyed per-target
    # R2 headers translate — their keys pinned against the raw sources
    # below)
    assert fa_branch["mseLabel"] == en_branch["mseLabel"]
    for raw_pin in (
        '    headerPerTargetR2: "per-target R2",',
        '    headerUniformR2: "uniform R2",',
    ):
        assert raw_pin in _read(I18N / "en.ts"), raw_pin
    for key_pin in (
        '    headerPerTargetR2: "',
        '    headerUniformR2: "',
    ):
        assert key_pin in _read(I18N / "fa.ts"), key_pin

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key == "mseLabel":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_multiresponse_ride_is_pinned() -> None:
    """The multi-response regression lane's vitest twin carries the
    frozen-anchor, the demo train drive with the machine telemetry,
    the Persian-from-start drive, and the data-guard assertions so the
    ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLMultiresponse.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlMultiresponse.trainButton",
        "en.mlMultiresponse.correlationTitle",
        "fa.mlMultiresponse.datasetLabel",
        "fa.mlMultiresponse.demoProvenancePhrase",
        "Object.keys(fa.mlMultiresponse)",
        "mechanism native · sample weights supported",
        "mresp-test000001",
        "60 test rows",
        "رگرسیونِ چندپاسخی",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_experimental_design_lane_consumes_the_dictionary() -> None:
    """The ML page renders its experimental-design (RSM) lane through
    the live ``mlExperimentalDesign`` branch: the intro note, the
    registry line, the factor editor (the headers, the remove button,
    the add-factor button), the design configuration (the alpha-type
    label with its options, the center-points/seed labels, the
    randomize/blocks toggles, the Generate button), the fit
    configuration (the observed-results label with its demo option,
    the confidence label, the Fit/Export-bundle buttons), the
    prediction lane, the contour lane, the desirability goals table,
    and every result template; the factor names/ranges/units, the
    design and run-type vocabulary, the run tables, the coefficient
    tables, and the rsm editor's aria-labelled chrome stay machine —
    a re-frozen English literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlExperimentalDesign" in src
    assert "doeStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "nulls elsewhere, never invented" not in src, (
        "the intro note re-froze"
    )
    assert "it cannot extrapolate by construction" not in src, (
        "the optimiser note re-froze"
    )
    assert "the declared ranges drive the coded transform" not in src, (
        "the factors title re-froze"
    )
    assert "the seeded SYNTHETIC demo experiment" not in src, (
        "the observed-results label re-froze"
    )
    assert "the factor columns must ALSO be present in the dataset" not in src, (
        "the response-columns template re-froze"
    )
    assert "the bounds fall back to the OBSERVED design min/max" not in src, (
        "the goals title re-froze"
    )
    assert "nulls where the data cannot support the test" not in src, (
        "the ANOVA line re-froze"
    )
    # the lookup render sites
    for pin in (
        "doeStrings.introNote",
        "doeStrings.registryLineTemplate",
        "doeStrings.factorsTitle",
        "doeStrings.headerName",
        "doeStrings.headerLow",
        "doeStrings.headerHigh",
        "doeStrings.headerUnit",
        "doeStrings.removeButton",
        "doeStrings.addFactorButton",
        "doeStrings.alphaTypeLabel",
        "doeStrings.alphaRotatableOption",
        "doeStrings.alphaFacedOption",
        "doeStrings.alphaCustomOption",
        "doeStrings.centerPointsLabel",
        "doeStrings.seedLabel",
        "doeStrings.randomizeLabel",
        "doeStrings.blocksLabel",
        "doeStrings.generateButton",
        "doeStrings.generatingLabel",
        "doeStrings.designLineTemplate",
        "doeStrings.blocksYesPhrase",
        "doeStrings.blocksNoPhrase",
        "doeStrings.alphaSuffixTemplate",
        "doeStrings.censusSuffixTemplate",
        "doeStrings.headerOrder",
        "doeStrings.headerRun",
        "doeStrings.headerType",
        "doeStrings.headerBlock",
        "doeStrings.observedLabel",
        "doeStrings.demoExperimentOption",
        "doeStrings.confidenceLabel",
        "doeStrings.responseColumnsTemplate",
        "doeStrings.fitButton",
        "doeStrings.fittingLabel",
        "doeStrings.exportBundleButton",
        "doeStrings.artifactLineTemplate",
        "doeStrings.fitLineTemplate",
        "doeStrings.droppedSuffixTemplate",
        "doeStrings.syntheticDemoPhrase",
        "doeStrings.datasetPhraseTemplate",
        "doeStrings.aliasingTemplate",
        "doeStrings.responseStatsTemplate",
        "doeStrings.headerTerm",
        "doeStrings.headerEstimate",
        "doeStrings.headerStdError",
        "doeStrings.headerT",
        "doeStrings.headerP",
        "doeStrings.headerCi95",
        "doeStrings.anovaLineTemplate",
        "doeStrings.pureErrorNullPhrase",
        "doeStrings.lackOfFitNullPhrase",
        "doeStrings.presentPhrase",
        "doeStrings.diagnosticsLineTemplate",
        "doeStrings.headerModel",
        "doeStrings.headerFactors",
        "doeStrings.headerResponses",
        "doeStrings.headerRuns",
        "doeStrings.headerRank",
        "doeStrings.predictModelIdLabel",
        "doeStrings.pointsLabel",
        "doeStrings.predictSurfaceButton",
        "doeStrings.predictingSurfaceLabel",
        "doeStrings.headerZone",
        "doeStrings.extrapolationTemplate",
        "doeStrings.factorXLabel",
        "doeStrings.factorYLabel",
        "doeStrings.responseSurfaceOption",
        "doeStrings.desirabilityOverlayOption",
        "doeStrings.gridPointsLabel",
        "doeStrings.contourResponseLabel",
        "doeStrings.exploreButton",
        "doeStrings.griddingLabel",
        "doeStrings.fixedFactorsTemplate",
        "doeStrings.goalsTitle",
        "doeStrings.headerResponse",
        "doeStrings.headerGoal",
        "doeStrings.headerTarget",
        "doeStrings.headerWeight",
        "doeStrings.goalMaximizeOption",
        "doeStrings.goalMinimizeOption",
        "doeStrings.goalTargetOption",
        "doeStrings.goalRangeOption",
        "doeStrings.optimiseButton",
        "doeStrings.optimisingLabel",
        "doeStrings.combinedDesirabilityTemplate",
        "doeStrings.headerPrediction",
        "doeStrings.headerD",
        "doeStrings.headerBounds",
        "doeStrings.sensitivityTemplate",
        "doeStrings.headerAlternative",
        "doeStrings.headerSettings",
        "doeStrings.headerPredictions",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "experimental-design"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    for pin in (
        "fmtN(doeStrings.registryLineTemplate",
        "fmtN(doeStrings.designLineTemplate",
        "fmtN(doeStrings.alphaSuffixTemplate",
        "fmtN(doeStrings.censusSuffixTemplate",
        "fmtN(doeStrings.responseColumnsTemplate",
        "fmtN(doeStrings.artifactLineTemplate",
        "fmtN(doeStrings.fitLineTemplate",
        "fmtN(doeStrings.droppedSuffixTemplate",
        "fmtN(doeStrings.datasetPhraseTemplate",
        "fmtN(doeStrings.aliasingTemplate",
        "fmtN(doeStrings.responseStatsTemplate",
        "fmtN(doeStrings.anovaLineTemplate",
        "fmtN(doeStrings.diagnosticsLineTemplate",
        "fmtN(doeStrings.extrapolationTemplate",
        "fmtN(doeStrings.fixedFactorsTemplate",
        "fmtN(doeStrings.combinedDesirabilityTemplate",
        "fmtN(doeStrings.sensitivityTemplate",
    ):
        assert pin in src, f"the template lookup left the page: {pin}"
    # the machine knobs stay machine — the bare ``design``/``mode``
    # request-key labels (the n_jobs precedent), the design/alpha/goal
    # option values, the rsm editor's aria-labelled chrome, and the
    # client-side bounds validations (page-local, never dictionary
    # chrome)
    for pin in (
        "                design\n",
        "                mode\n",
        '<option value="rotatable">',
        '<option value="faced">',
        '<option value="custom">',
        '<option value="maximize">',
        '<option value="range">',
        '<option value="response">',
        '<option value="desirability">',
        'aria-label="rsm design"',
        'aria-label="rsm alpha type"',
        'aria-label="rsm center points"',
        'aria-label="rsm seed"',
        'aria-label="rsm randomize"',
        'aria-label="rsm blocks"',
        'aria-label="rsm dataset"',
        'aria-label="rsm confidence"',
        'aria-label="rsm predict model id"',
        'aria-label="rsm predict points"',
        'aria-label="rsm contour factor x"',
        'aria-label="rsm contour factor y"',
        'aria-label="rsm contour mode"',
        'aria-label="rsm contour grid"',
        'aria-label="rsm contour response"',
        "aria-label={`rsm factor ${i + 1} name`}",
        "aria-label={`rsm remove factor ${i + 1}`}",
        "aria-label={`rsm response column ${col}`}",
        "aria-label={`rsm goal for ${r}`}",
        "the design needs at least 2 valid factors",
        "every factor needs low < high (the route's own rule)",
        "the fit needs at least 2 valid declared factors",
        "a dataset fit needs at least one response column selected",
        "give a model id (a fit above fills it) and points as a JSON array of factor rows",
        "the points must parse as JSON (an array of row objects)",
        "the points must be a non-empty JSON array of row objects",
        "fit a surface first (the contour lane rides a fitted model)",
        "the pair needs two DIFFERENT factors (the route's own rule)",
        "the response mode needs the response name",
        "fit a surface first (the optimiser rides a fitted model)",
    ):
        assert pin in src, f"the machine pin left the page: {pin}"
    # the comment strings stay (the honest catch on the registry fetch)
    assert (
        "the registry line stays absent — never a fabricated summary" in src
    )


def test_the_ml_experimental_design_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlExperimentalDesign`` branch with
    the identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the machine tokens (ml/rsm.py, CCD,
    Box-Behnken, Derringer-Suich, joblib, SYNTHETIC, R2, RMSE, PRESS,
    ANOVA, (2k)^(1/4)) kept Latin inside the Persian prose — except
    the canonical-Latin display names (the two alpha-type options and
    the bare statistical header tokens t / p / CI (95%) / d / D) which
    keep the backend's own tokens in BOTH locales, an honest exemption,
    not a translation miss."""
    en_branch = _ts_branch(I18N / "en.ts", "mlExperimentalDesign")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlExperimentalDesign")

    # the flat parser's letter-only key pattern drops the digit-keyed
    # CI header (headerCi95) — 92 letter-keyed entries stand, identical
    # in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 92

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["registryLineTemplate"] == (
        "registry: {0} — goals: {1} · the demo frame: {2} ({3} runs, "
        "{4}, synthetic)"
    )
    assert en_branch["factorsTitle"] == (
        "factors (the declared ranges drive the coded transform)"
    )
    assert en_branch["designLineTemplate"] == (
        "{0} · {1} runs · centers {2} · replicates {3} · blocks {4}"
    )
    assert en_branch["observedLabel"] == (
        "observed results (empty = the seeded SYNTHETIC demo experiment)"
    )
    assert en_branch["fitLineTemplate"] == (
        "{0} → {1} · {2} runs{3} · {4} terms · df {5} · {6}"
    )
    assert en_branch["syntheticDemoPhrase"] == "SYNTHETIC demo (labelled)"
    assert en_branch["responseStatsTemplate"] == (
        "{0} (R2 {1} · adj {2} · pred {3} · RMSE {4} · outliers {5} · "
        "influential {6})"
    )
    assert en_branch["anovaLineTemplate"] == (
        "ANOVA — regression F {0} · pure error {1} · lack-of-fit {2} "
        "(nulls where the data cannot support the test — never invented)"
    )
    assert en_branch["pureErrorNullPhrase"] == "null (no replicates)"
    assert en_branch["diagnosticsLineTemplate"] == (
        "fitted-vs-observed: {0} rows — the first residual {1} · "
        "leverage {2} · Cook's {3}"
    )
    assert en_branch["goalsTitle"] == (
        "desirability goals (one per response — the bounds fall back to "
        "the OBSERVED design min/max when left empty, stated per goal)"
    )
    assert en_branch["extrapolationTemplate"] == (
        "extrapolation flagged on {0} point(s) — {1}"
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("ml/rsm.py", "CCD", "Box-Behnken", "Derringer-Suich", "joblib", "SYNTHETIC", "PRESS", "ANOVA"):
        assert token in fa_branch["introNote"], token
    assert "joblib" in fa_branch["exportBundleButton"]
    assert "SYNTHETIC" in fa_branch["syntheticDemoPhrase"]
    assert "digest" in fa_branch["artifactLineTemplate"]
    assert "R2 {1}" in fa_branch["responseStatsTemplate"]
    assert "RMSE" in fa_branch["responseStatsTemplate"]
    assert "ANOVA" in fa_branch["anovaLineTemplate"]
    assert "Cook" in fa_branch["diagnosticsLineTemplate"]
    assert "JSON" in fa_branch["pointsLabel"]
    assert "(2k)^(1/4)" in fa_branch["alphaRotatableOption"]

    # the canonical-Latin exceptions: the alpha-type option display
    # names and the bare statistical header tokens keep the backend's
    # own tokens in BOTH locales (the digit-keyed CI header is pinned
    # against the raw source below)
    for key in ("alphaRotatableOption", "alphaFacedOption", "headerT", "headerP", "headerD", "headerDAlternative"):
        assert fa_branch[key] == en_branch[key], key
    assert '    headerCi95: "CI (95%)",' in _read(I18N / "en.ts")
    assert '    headerCi95: "CI (95%)",' in _read(I18N / "fa.ts")

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        if key in ("alphaRotatableOption", "alphaFacedOption", "headerT", "headerP", "headerD", "headerDAlternative"):
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_experimental_design_ride_is_pinned() -> None:
    """The experimental-design (RSM) lane's vitest twin carries the
    frozen-anchor, the design/fit/bundle drives with the machine
    telemetry, the Persian templates with the machine values, the
    Persian-from-start drive, and the data-guard assertions so the
    ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLExperimentalDesign.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlExperimentalDesign.factorsTitle",
        "en.mlExperimentalDesign.exportBundleButton",
        "fa.mlExperimentalDesign.generateButton",
        "fa.mlExperimentalDesign.goalsTitle",
        "Object.keys(fa.mlExperimentalDesign)",
        "ccd · 17 runs · centers 3 · replicates 1",
        "census factorial: 8 · axial: 6 · center: 3",
        "SYNTHETIC demo (labelled)",
        "rsm-test000001",
        "rsm-rsm-test000001.joblib",
        "طراحیِ آزمایش و سطحِ پاسخ",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_ml_export_lane_consumes_the_dictionary() -> None:
    """The ML page renders its export lane through the live
    ``mlExport`` branch: the Export button with its busy label, the
    download button with its {0}-slot machine filename, the export note
    naming the table-artifact route, and the artifact line; the bare
    ``format`` request-key label (the n_jobs precedent), the CSV/TSV/
    XLSX option values, the machine filename, the table route, and
    the export machine validations stay machine — a re-frozen English
    literal in the page is a red test."""
    src = _read(ML_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlExport" in src
    assert "exportStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms)
    assert "the LAST predictions block from Evaluate" not in src, (
        "the export note re-froze"
    )
    assert "the prediction column plus one probability column per class" not in src, (
        "the export note re-froze"
    )
    assert "the download rides the token-header lane and verifies the served digest" not in src, (
        "the artifact line re-froze"
    )
    # the lookup render sites
    for pin in (
        "exportStrings.exportButton",
        "exportStrings.exportingLabel",
        "exportStrings.downloadButtonTemplate",
        "exportStrings.exportNote",
        "exportStrings.artifactLineTemplate",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the stage gating carries the ride
    assert 'stage === "export"' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(exportStrings.downloadButtonTemplate" in src
    assert "fmtN(exportStrings.artifactLineTemplate" in src
    # the machine knobs stay machine — the format select's own state,
    # the CSV/TSV/XLSX option values, the machine route + filename,
    # and the export lane's client-side validations (page-local, never
    # dictionary chrome)
    for pin in (
        "value={exportFormat}",
        '<option value="csv">',
        '<option value="tsv">',
        '<option value="xlsx">',
        '"/api/v1/visualization/table"',
        '"ml-predictions"',
        "the prediction block carries no rows to export",
        "the table export route's own cap is",
    ):
        assert pin in src, f"the machine pin left the page: {pin}"


def test_the_ml_export_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlExport`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (POST
    /api/v1/visualization/table, Evaluate, sha256, digest) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlExport")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlExport")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 5

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["exportButton"] == "Export the predictions"
    assert en_branch["exportingLabel"] == "Exporting…"
    assert en_branch["downloadButtonTemplate"] == "Download {0}"
    assert en_branch["exportNote"] == (
        "Exports the LAST predictions block from Evaluate — the "
        "prediction column plus one probability column per class — as a "
        "real registered table artifact (POST "
        "/api/v1/visualization/table), then downloads it through the "
        "token-header lane with the served digest verified."
    )
    assert en_branch["artifactLineTemplate"] == (
        "artifact {0} · {1} bytes · sha256 {2}… — the download rides the "
        "token-header lane and verifies the served digest."
    )

    # the machine tokens stay Latin inside the Persian prose
    assert "POST /api/v1/visualization/table" in fa_branch["exportNote"]
    assert "Evaluate" in fa_branch["exportNote"]
    assert "sha256" in fa_branch["artifactLineTemplate"]
    assert "digest" in fa_branch["artifactLineTemplate"]

    # the placeholder parity — every slot the English template carries
    # renders in BOTH locales
    assert "{0}" in en_branch["downloadButtonTemplate"]
    assert "{0}" in fa_branch["downloadButtonTemplate"]
    assert "{2}" in en_branch["artifactLineTemplate"]
    assert "{2}" in fa_branch["artifactLineTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_export_ride_is_pinned() -> None:
    """The export lane's vitest twin carries the frozen-anchor, the
    evaluate-armed export drive with the machine rows, the
    digest-verified download drive, the Persian-from-start drive, and
    the data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLExport.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlExport.exportButton",
        "en.mlExport.exportNote",
        "fa.mlExport.exportButton",
        "fa.mlExport.exportNote",
        "Object.keys(fa.mlExport)",
        "probability_0",
        "artifact art-export-1 · 4321 bytes",
        "digest verified: ab12cd34ef56ab12…",
        "برون‌ریزی",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6, r532 — the ML page-body's statistical Distributions
# lane (the thirty-rounds firing r532-561 continuing, the ML page's
# annex long tail) — the lane rides the live locale through the
# ``mlDistributions`` branch (the FeatureChips precedent: the component
# itself binds the dictionary, so the MLPage mount at the
# ``distributions`` stage needs no change). (Staged for the
# tests/test_frontend_i18n.py merge — the helpers ``_read`` and
# ``_ts_branch`` and the constants ``SRC`` / ``I18N`` / ``FRONTEND`` /
# ``ML_PAGE`` are the main file's own, defined near its top;
# ``DISTRIBUTIONS_LANE`` below is this block's one new constant.)
# ---------------------------------------------------------------------------

DISTRIBUTIONS_LANE = SRC / "features" / "ml" / "DistributionsLane.tsx"


def test_the_ml_distributions_lane_consumes_the_dictionary() -> None:
    """The ML page's statistical Distributions lane rides the live
    dictionary through the component's OWN ``mlDistributions`` binding
    (the FeatureChips precedent): the card title with its two-slot
    description, the family-kind select with its optgroup labels, the
    item-78 family badge with the units lead, the four gating pointers,
    the buttons with their busy labels, the sr-only table caption with
    the item-78 measure words, and the moments/sample/goodness-of-fit
    report-line templates localize while the kind option tokens, the
    parameter keys with their backend rules, the units strings, the
    math column headers, the q(·) quantile line, the honest-null
    phrases, and every measured VALUE stay machine — a re-frozen
    English literal in the component is a red test."""
    src = _read(DISTRIBUTIONS_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlDistributions" in src
    assert "distributionStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — the distinctive forms; the aria-label vocabulary keeps
    # its own machine strings)
    assert "Statistical Distributions" not in src, "the lane title re-froze"
    assert "The nine scipy-backed families" not in src, (
        "the header note re-froze"
    )
    assert "The distribution catalog failed to load" not in src, (
        "the catalog banner re-froze"
    )
    assert "Family kind" not in src, "the family-kind label re-froze"
    assert "Continuous (density)" not in src, "the continuous optgroup re-froze"
    assert "Discrete (probability mass)" not in src, (
        "the discrete optgroup re-froze"
    )
    assert "Provide at least one finite evaluation point" not in src, (
        "the points gate re-froze"
    )
    assert "Provide at least one probability in [0, 1]" not in src, (
        "the probabilities gate re-froze"
    )
    assert "The sample size must be an integer in [2, 100000]" not in src, (
        "the size gate re-froze"
    )
    assert "The seed must be a non-negative integer" not in src, (
        "the seed gate re-froze"
    )
    assert "Moments — mean" not in src, "the moments template re-froze"
    assert "Goodness of fit — " not in src, "the GoF template re-froze"
    assert "Sample mean" not in src, "the sample-moments template re-froze"
    assert "Probabilities (PPF input)" not in src, (
        "the probabilities label re-froze"
    )
    assert "Draw sample" not in src, "the sample button re-froze"
    # the lookup render sites (the title, the labels, the buttons, the
    # templates, the measure words, the badges)
    for pin in (
        "distributionStrings.title",
        "distributionStrings.headerNoteTemplate",
        "distributionStrings.catalogErrorTemplate",
        "distributionStrings.familyKindLabel",
        "distributionStrings.continuousGroupLabel",
        "distributionStrings.discreteGroupLabel",
        "distributionStrings.familyBadgeContinuous",
        "distributionStrings.familyBadgeDiscrete",
        "distributionStrings.unitsLeadTemplate",
        "distributionStrings.needPointsError",
        "distributionStrings.needProbsError",
        "distributionStrings.sizeError",
        "distributionStrings.seedError",
        "distributionStrings.pointsLabel",
        "distributionStrings.evaluateButton",
        "distributionStrings.evaluatingLabel",
        "distributionStrings.captionTemplate",
        "distributionStrings.measureWordDensity",
        "distributionStrings.measureWordMass",
        "distributionStrings.momentsTemplate",
        "distributionStrings.probabilitiesLabel",
        "distributionStrings.quantilesButton",
        "distributionStrings.computingLabel",
        "distributionStrings.sampleSizeLabel",
        "distributionStrings.seedLabel",
        "distributionStrings.sampleButton",
        "distributionStrings.drawingLabel",
        "distributionStrings.sampleLineTemplate",
        "distributionStrings.sampleMomentsTemplate",
        "distributionStrings.goodnessOfFitTemplate",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<DistributionsLane />" in page
    assert 'stage === "distributions"' in page
    # the machine rows stay machine — the aria vocabulary, the math
    # column headers, the honest-null phrases, the backend parameter
    # rules, the clipped-tail suffix, and the service boundary
    assert 'aria-label="Distribution kind"' in src
    assert 'aria-label="Evaluation points"' in src
    assert 'aria-label="Quantile probabilities"' in src
    assert 'aria-label="Sample size"' in src
    assert 'aria-label="Random seed"' in src
    assert "aria-label={`${kind} parameter ${key}`}" in src
    assert '"not defined"' in src
    assert '"n/a"' in src
    assert '"no statistic"' in src
    assert '"P(X = x)"' in src
    assert '"f(x)  (density)"' in src
    assert ">CDF P(X ≤ x)</th>" in src
    assert "evaluation.cdf_values" in src
    assert "spec?.parameters[key]" in src
    assert "spec.units" in src
    assert "sampleResult.values" in src
    assert "slice(0, 12)" in src
    assert '", …"' in src
    assert "diagnostics.test.reason" in src
    assert "q(${probability})" in src
    assert 'join("   ·   ")' in src
    assert "distributionsApi" in src
    assert ".catalog()" in src
    assert "distributionsApi.evaluate" in src
    assert "distributionsApi.quantiles" in src
    assert "distributionsApi.sample" in src
    assert "distributionsApi.summary" in src
    assert "distributionsApi.diagnostics" in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(distributionStrings.headerNoteTemplate" in src
    assert "fmtN(distributionStrings.catalogErrorTemplate" in src
    assert "fmtN(distributionStrings.unitsLeadTemplate" in src
    assert "fmtN(distributionStrings.captionTemplate" in src
    assert "fmtN(distributionStrings.momentsTemplate" in src
    assert "fmtN(distributionStrings.sampleLineTemplate" in src
    assert "fmtN(distributionStrings.sampleMomentsTemplate" in src
    assert "fmtN(distributionStrings.goodnessOfFitTemplate" in src


def test_the_ml_distributions_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlDistributions`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (part25 Phase 13, scipy,
    PDF/PMF, CDF, PPF, the kind option tokens, the parameter keys, the
    units strings, "not defined") kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlDistributions")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlDistributions")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 30

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "Statistical Distributions"
    assert en_branch["headerNoteTemplate"] == (
        "The nine scipy-backed families (part25 Phase 13): {0} continuous "
        "densities + {1} discrete masses — the PDF/PMF + CDF, the PPF "
        "quantiles, seeded sampling and the goodness-of-fit diagnostics, "
        "each against the real backend."
    )
    assert en_branch["catalogErrorTemplate"] == (
        "The distribution catalog failed to load: {0}"
    )
    assert en_branch["familyKindLabel"] == "Family kind"
    assert en_branch["continuousGroupLabel"] == "Continuous (density)"
    assert en_branch["discreteGroupLabel"] == "Discrete (probability mass)"
    assert en_branch["familyBadgeContinuous"] == "continuous · PDF"
    assert en_branch["familyBadgeDiscrete"] == "discrete · PMF"
    assert en_branch["unitsLeadTemplate"] == "— units/scale: {0}"
    assert en_branch["captionTemplate"] == (
        "The {0} and the CDF at the evaluation points"
    )
    assert en_branch["momentsTemplate"] == (
        "Moments — mean {0}, std {1}, median {2}, skew {3}, excess "
        'kurtosis {4} (a missing moment is "not defined", never '
        "fabricated)"
    )
    assert en_branch["goodnessOfFitTemplate"] == (
        "Goodness of fit — {0}: {1}, p {2}, verdict {3}"
    )
    assert en_branch["sampleLineTemplate"] == "n {0} · seed {1} · first 12: {2}"
    assert en_branch["sampleMomentsTemplate"] == (
        "Sample mean {0} (population {1}) · sample std {2} (population {3})"
    )

    # the machine tokens stay Latin inside the Persian prose (the live
    # Persian carries the section pointer as بخشِ 13ِ part25 — "part25"
    # Latin, the numeral Persian-idiomatic)
    for token in ("part25", "scipy", "PDF/PMF"):
        assert token in fa_branch["headerNoteTemplate"], token
    assert "CDF" in fa_branch["captionTemplate"]
    assert "PPF" in fa_branch["probabilitiesLabel"]
    assert '"not defined"' in fa_branch["momentsTemplate"]
    assert "[0, 1]" in fa_branch["needProbsError"]
    assert "PDF" in fa_branch["familyBadgeContinuous"]
    assert "PMF" in fa_branch["familyBadgeDiscrete"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_distributions_ride_is_pinned() -> None:
    """The statistical Distributions lane's vitest twin carries the
    frozen-anchor, the busy-label, the gating-pointer, the
    runtime-switch, the Persian-from-start, the item-78 discrete drive,
    and the data-guard assertions so the ride cannot silently regress
    to component-local literals."""
    twin = _read(
        SRC / "features" / "ml" / "__tests__" / "MLDistributions.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the busy
    # label, the gating pointers, the machine rows, the runtime switch,
    # the Persian-from-start drives, the item-78 discrete drive, the
    # data guards)
    for pin in (
        "en.mlDistributions.title",
        "en.mlDistributions.headerNoteTemplate",
        "en.mlDistributions.familyBadgeContinuous",
        "en.mlDistributions.familyBadgeDiscrete",
        "en.mlDistributions.evaluateButton",
        "en.mlDistributions.evaluatingLabel",
        "en.mlDistributions.needPointsError",
        "en.mlDistributions.sizeError",
        "fa.mlDistributions.title",
        "fa.mlDistributions.familyBadgeContinuous",
        "fa.mlDistributions.sampleButton",
        "fa.mlDistributions.evaluateButton",
        "Object.keys(fa.mlDistributions)",
        "The nine scipy-backed families (part25 Phase 13)",
        "The density and the CDF at the evaluation points",
        "The probability mass and the CDF at the evaluation points",
        "The distribution catalog failed to load: network unreachable",
        "Moments — mean 0.0000, std 1.0000",
        '"not defined", never fabricated',
        "n 200 · seed 0 · first 12",
        "Sample mean -0.0136 (population 0.0000)",
        "Goodness of fit — shapiro: 0.9938, p 0.7146, verdict ok",
        "q(0.025) = -1.9600",
        "n 200 · بذر 0 · نخستینِ ۱۲",
        "گشتاورها — میانگین",
        "چگالی و CDF در نقطه‌های ارزیابی",
        "حداقل یک نقطهٔ",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# (Staged for the tests/test_frontend_i18n.py merge — part27 Phase 6,
# r533 — the thirty-rounds firing continuing) the ML page's Cleaning/
# Sampling annex lane (the part25 Phase-14 cards over the REAL backend:
# the auditable cleaning workbench with the op-chain builder and the
# survey sampling designer with its nine designs) rides the live locale
# through the ``mlCleaningSampling`` branch (the FeatureChips
# precedent: the component itself binds the dictionary, so the MLPage
# mount at the ``cleaning-sampling`` stage needs no change). The helpers
# _read/_ts_branch/SRC/I18N/FRONTEND (and ML_PAGE) are the main file's
# own, defined earlier in the file; the lane constant below is new.
# ---------------------------------------------------------------------------

CLEANING_SAMPLING_LANE = SRC / "features" / "ml" / "CleaningSamplingLane.tsx"


def test_the_ml_cleaning_sampling_lane_consumes_the_dictionary() -> None:
    """The ML page's Cleaning/Sampling lane — the auditable cleaning
    workbench and the survey sampling designer — rides the live
    dictionary through the component's OWN ``mlCleaningSampling``
    binding (the FeatureChips precedent): the card titles, the catalog
    lines' chrome, the chain label with its malformed-JSON error, the
    three run buttons with their busy labels, the audit lines' chrome
    templates, the derived-registry lines, the design select's display
    names, the n/seed labels, and the draw lines' templates localize
    while the op/design ids, the request vocabulary, the backend's own
    prose, the per-row reasons, and every measured VALUE stay machine —
    a re-frozen English literal in the component is a red test."""
    src = _read(CLEANING_SAMPLING_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlCleaningSampling" in src
    assert "cleaningSamplingStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Data cleaning (auditable, dry-run first)" not in src, (
        "the cleaning title re-froze"
    )
    assert "learn from data (fit on the training table" not in src, (
        "the cleaning catalog line re-froze"
    )
    assert '"loading the catalog…"' not in src, "the busy catalog line re-froze"
    assert "catalog failed:" not in src, "the catalog-failure lead re-froze"
    assert "Operation chain (kind + params" not in src, (
        "the chain label re-froze"
    )
    assert "malformed — not applied" not in src, (
        "the malformed-JSON error re-froze"
    )
    assert '"Preview (dry run)"' not in src, "the preview button re-froze"
    assert '"previewing…"' not in src, "the preview busy label re-froze"
    assert '"Apply + register derived"' not in src, "the apply button re-froze"
    assert '"Undo last step"' not in src, "the undo button re-froze"
    assert '"dry run"' not in src, "the run-summary word re-froze"
    assert "fit scope:" not in src, "the fit-scope lead re-froze"
    assert "rows out" not in src, "the rows-out suffix re-froze"
    assert "learned from the fit table" not in src, (
        "the learned suffix re-froze"
    )
    assert "row {row}" not in src, "the per-row reason re-froze"
    assert "frozen: {JSON.stringify" not in src, (
        "the frozen-params line re-froze"
    )
    assert "registered derived dataset" not in src, (
        "the registration lead re-froze"
    )
    assert "Derived-dataset registry" not in src, (
        "the derived-registry title re-froze"
    )
    assert "Sampling designs (probability vs non-probability)" not in src, (
        "the sampling title re-froze"
    )
    assert "probability designs" not in src, (
        "the sampling catalog line re-froze"
    )
    assert '"loading the designs…"' not in src, "the busy designs line re-froze"
    assert "Simple random" not in src, "the design label re-froze"
    assert "every k-th" not in src, "the systematic label re-froze"
    assert '"Quota (non-probability)"' not in src, "the quota label re-froze"
    assert "n (target size)" not in src, "the n label re-froze"
    assert "Seed {isProbability" not in src, "the seed label re-froze"
    assert '"(required, reproducible)"' not in src, (
        "the seed suffix re-froze"
    )
    assert '"Draw sample"' not in src, "the draw button re-froze"
    assert "rows drawn" not in src, "the drawn line re-froze"
    assert '"probability design"' not in src, (
        "the probability-design word re-froze"
    )
    assert "inclusion probabilities:" not in src, (
        "the inclusion lead re-froze"
    )
    assert '"weights:"' not in src, "the weights lead re-froze"
    # the lookup render sites (the titles, the labels, the templates)
    for pin in (
        "cleaningSamplingStrings.cleaningTitle",
        "cleaningSamplingStrings.cleaningCatalogTemplate",
        "cleaningSamplingStrings.loadingCatalog",
        "cleaningSamplingStrings.catalogFailedTemplate",
        "cleaningSamplingStrings.chainLabel",
        "cleaningSamplingStrings.chainMalformed",
        "cleaningSamplingStrings.previewButton",
        "cleaningSamplingStrings.previewingLabel",
        "cleaningSamplingStrings.applyButton",
        "cleaningSamplingStrings.applyingLabel",
        "cleaningSamplingStrings.undoButton",
        "cleaningSamplingStrings.undoingLabel",
        "cleaningSamplingStrings.dryRunWord",
        "cleaningSamplingStrings.appliedWord",
        "cleaningSamplingStrings.fitScopeLead",
        "cleaningSamplingStrings.changedWord",
        "cleaningSamplingStrings.droppedWord",
        "cleaningSamplingStrings.rowsOutSuffixTemplate",
        "cleaningSamplingStrings.learnedSuffix",
        "cleaningSamplingStrings.rowReasonTemplate",
        "cleaningSamplingStrings.frozenParamsTemplate",
        "cleaningSamplingStrings.registeredDerivedLead",
        "cleaningSamplingStrings.registeredTailTemplate",
        "cleaningSamplingStrings.derivedRegistryTitleTemplate",
        "cleaningSamplingStrings.derivedRecordTemplate",
        "cleaningSamplingStrings.samplingTitle",
        "cleaningSamplingStrings.samplingCatalogTemplate",
        "cleaningSamplingStrings.loadingDesigns",
        "cleaningSamplingStrings.designLabel",
        "cleaningSamplingStrings.designSimpleRandom",
        "cleaningSamplingStrings.designSystematic",
        "cleaningSamplingStrings.designStratified",
        "cleaningSamplingStrings.designCluster",
        "cleaningSamplingStrings.designMultistage",
        "cleaningSamplingStrings.designConvenience",
        "cleaningSamplingStrings.designSnowball",
        "cleaningSamplingStrings.designQuota",
        "cleaningSamplingStrings.designPurposive",
        "cleaningSamplingStrings.nLabel",
        "cleaningSamplingStrings.seedLabel",
        "cleaningSamplingStrings.seedRequiredSuffix",
        "cleaningSamplingStrings.seedUnusedSuffix",
        "cleaningSamplingStrings.drawButton",
        "cleaningSamplingStrings.drawingLabel",
        "cleaningSamplingStrings.drawnLineTemplate",
        "cleaningSamplingStrings.probabilityDesignWord",
        "cleaningSamplingStrings.nonProbabilityDesignWord",
        "cleaningSamplingStrings.inclusionLead",
        "cleaningSamplingStrings.weightsLead",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<CleaningSamplingLane />" in page
    assert 'stage === "cleaning-sampling"' in page
    # the machine rows stay machine — the request vocabulary, the
    # backend's own prose fields, the demo fixture names, and the
    # section's aria-label never localize
    assert 'aria-label="Data cleaning and sampling (part25 Phase 14)"' in src
    assert 'stratum: "assay"' in src
    assert '"lane-demo-source"' in src
    assert "{catalog?.fitFrameRule}" in src
    assert "{catalog.splitsNote}" in src
    assert "{draw.statement}" in src
    assert "report.notes.map" in src
    assert "report.reasons" in src
    assert "designLabels[name] ?? name" in src
    assert 'Object.keys(designLabels)' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(cleaningSamplingStrings.cleaningCatalogTemplate" in src
    assert "fmtN(cleaningSamplingStrings.catalogFailedTemplate" in src
    assert "fmtN(cleaningSamplingStrings.rowsOutSuffixTemplate" in src
    assert "fmtN(cleaningSamplingStrings.rowReasonTemplate" in src
    assert "fmtN(cleaningSamplingStrings.frozenParamsTemplate" in src
    assert "fmtN(cleaningSamplingStrings.registeredTailTemplate" in src
    assert "fmtN(cleaningSamplingStrings.derivedRegistryTitleTemplate" in src
    assert "fmtN(cleaningSamplingStrings.derivedRecordTemplate" in src
    assert "fmtN(cleaningSamplingStrings.samplingCatalogTemplate" in src
    assert "fmtN(cleaningSamplingStrings.drawnLineTemplate" in src


def test_the_ml_cleaning_sampling_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlCleaningSampling`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (kind + params, n, N, k, JSON)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlCleaningSampling")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlCleaningSampling")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 49

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["cleaningTitle"] == (
        "Data cleaning (auditable, dry-run first)"
    )
    assert en_branch["cleaningCatalogTemplate"] == (
        "{0} operation kinds · {1} learn from data (fit on the training "
        "table, frozen everywhere else)"
    )
    assert en_branch["chainLabel"] == (
        "Operation chain (kind + params, applied top to bottom)"
    )
    assert en_branch["chainMalformed"] == (
        "the chain JSON is malformed — not applied"
    )
    assert en_branch["rowReasonTemplate"] == "row {0}: {1}"
    assert en_branch["derivedRecordTemplate"] == (
        "{0} — {1} · {2} rows · from {3}"
    )
    assert en_branch["samplingTitle"] == (
        "Sampling designs (probability vs non-probability)"
    )
    assert en_branch["designSimpleRandom"] == "Simple random (n of N)"
    assert en_branch["designSystematic"] == "Systematic (every k-th)"
    assert en_branch["drawnLineTemplate"] == "{0} of {1} rows drawn"
    assert en_branch["registeredTailTemplate"] == "({0}, {1} rows)"

    # the machine tokens stay Latin inside the Persian prose
    assert "kind + params" in fa_branch["chainLabel"]
    assert "JSON" in fa_branch["chainMalformed"]
    assert "n (" in fa_branch["nLabel"]
    assert "n از N" in fa_branch["designSimpleRandom"]
    assert "k" in fa_branch["designSystematic"]
    assert "{0}" in fa_branch["catalogFailedTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_cleaning_sampling_ride_is_pinned() -> None:
    """The Cleaning/Sampling lane's vitest twin carries the
    frozen-anchor, runtime-switch, preview-drive, busy-label,
    catalog-failure, apply-drive, Persian-from-start, non-probability
    honesty, and data-guard assertions so the ride cannot silently
    regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLCleaningSampling.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # rows, the runtime switch, the drives, the data guards)
    for pin in (
        "en.mlCleaningSampling.cleaningTitle",
        "en.mlCleaningSampling.chainLabel",
        "en.mlCleaningSampling.derivedRecordTemplate",
        "fa.mlCleaningSampling.cleaningTitle",
        "fa.mlCleaningSampling.samplingTitle",
        "fa.mlCleaningSampling.drawButton",
        "Object.keys(fa.mlCleaningSampling)",
        "5 operation kinds · 4 learn from data",
        "missing: filled logp with median 2.5",
        'frozen: \\{"logp":2\\.5\\}',
        "row 1: missing: filled logp with median 2\\.5",
        "A non-probability sample: it is not representative",
        "simple_random",
        "stratified",
        "convenience",
        "lane-demo-source",
        "learning operations fit on the training fold",
        'منجمد: \\{"logp":2\\.5\\}',
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r534 — the ML page's Algorithm Catalog annex lane, the
# thirty-rounds firing r532-561 continuing) — the lane rides the live locale
# through the new ``mlAlgorithmCatalog`` branch (the FeatureChips
# precedent: the component itself binds the dictionary, so the MLPage
# mount at the ``algorithm-catalog`` stage needs no change): the title
# template, the policy note, the nine category chip labels, the search
# chrome with its busy labels, the failure banner lead, the empty-query
# pointer, and the eight model-card field labels localize; the catalog's
# own VALUES (the entry names, the status vocabulary, the tags, the
# hyperparameters, the whole card prose, the machine category keys, the
# typed query) stay machine.
#
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/ML_PAGE are the main file's own,
# defined near the top; the guard names below do not collide with the
# r500 ``mlAlgorithm`` trio — these are the catalog-lane guards.)
# ---------------------------------------------------------------------------

ALGORITHM_CATALOG_LANE = SRC / "features" / "ml" / "AlgorithmCatalogLane.tsx"


def test_the_ml_algorithm_catalog_lane_consumes_the_dictionary() -> None:
    """The ML page's Algorithm Catalog lane — the estimator-family
    catalog over ``/api/v1/algorithms`` — rides the live dictionary
    through the component's OWN ``mlAlgorithmCatalog`` binding (the
    FeatureChips precedent): the title template, the policy note, the
    nine category chips' display labels, the search chrome with its
    busy labels, the catalog-failure banner lead, the empty-query
    pointer, and the eight model-card field labels localize while the
    catalog's own VALUES (the entry names, the status vocabulary, the
    tags, the hyperparameters, the whole card prose, the machine
    category keys, the typed query) stay machine — a re-frozen
    English literal in the component is a red test."""
    src = _read(ALGORITHM_CATALOG_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlAlgorithmCatalog" in src
    assert "algorithmCatalogStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Algorithm catalog ({nEntries} cards)" not in src, (
        "the title template re-froze"
    )
    assert "Every requested algorithm categorised and carded" not in src, (
        "the policy note re-froze"
    )
    assert '"catalog failed: "' not in src, "the failure lead re-froze"
    assert "Supervised classification" not in src, "the family label re-froze"
    assert "Clustering (unsupervised)" not in src, "the family label re-froze"
    assert "Neural architectures" not in src, "the family label re-froze"
    assert '"Frameworks"' not in src, "the family label re-froze"
    assert "search name, task, engine, limitations" not in src, (
        "the placeholder re-froze"
    )
    assert "the search query must not be empty" not in src, (
        "the gating pointer re-froze"
    )
    assert '"searching…"' not in src, "the search busy label re-froze"
    assert '"Search"' not in src, "the search button re-froze"
    assert '"Clear"' not in src, "the clear button re-froze"
    assert '"loading the category…"' not in src, "the busy label re-froze"
    for frozen in (
        '"Task:"',
        '"Schema:"',
        '"Hyperparameters"',
        '"Validation:"',
        '"Resources:"',
        '"Limitations:"',
        '"Persistence:"',
        '"Engine:"',
    ):
        assert frozen not in src, f"the field label re-froze: {frozen}"
    # the lookup render sites (the title, the chips, the search, the fields)
    for pin in (
        "algorithmCatalogStrings.titleTemplate",
        "algorithmCatalogStrings.headerNote",
        "algorithmCatalogStrings.catalogFailedTemplate",
        "algorithmCatalogStrings.categorySupervisedClassification",
        "algorithmCatalogStrings.categorySupervisedRegression",
        "algorithmCatalogStrings.categoryClustering",
        "algorithmCatalogStrings.categoryDimensionalityReduction",
        "algorithmCatalogStrings.categoryAnomalyDetection",
        "algorithmCatalogStrings.categoryReinforcementLearning",
        "algorithmCatalogStrings.categoryEvolutionaryOptimization",
        "algorithmCatalogStrings.categoryNeuralArchitecture",
        "algorithmCatalogStrings.categoryFramework",
        "algorithmCatalogStrings.searchPlaceholder",
        "algorithmCatalogStrings.searchButton",
        "algorithmCatalogStrings.searchingLabel",
        "algorithmCatalogStrings.clearButton",
        "algorithmCatalogStrings.needQuery",
        "algorithmCatalogStrings.loadingCategoryLabel",
        "algorithmCatalogStrings.fieldTask",
        "algorithmCatalogStrings.fieldSchema",
        "algorithmCatalogStrings.fieldHyperparameters",
        "algorithmCatalogStrings.fieldValidation",
        "algorithmCatalogStrings.fieldResources",
        "algorithmCatalogStrings.fieldLimitations",
        "algorithmCatalogStrings.fieldPersistence",
        "algorithmCatalogStrings.fieldEngine",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<AlgorithmCatalogLane />" in page
    assert 'stage === "algorithm-catalog"' in page
    # the machine rows stay machine — the entry names, the status
    # vocabulary, the tags, the hyperparameters, the card prose, the
    # aria-labels, the request vocabulary, and the host's own errors
    assert 'aria-label="Algorithm catalog (part25 Phase 15)"' in src
    assert 'aria-label="Search algorithms"' in src
    assert "supervised_classification" in src
    assert "dimensionality_reduction" in src
    assert 'busy === "search"' in src
    assert 'busy === "category"' in src
    for machine in (
        "{card.task}",
        "{card.schema}",
        "{card.name}",
        "{card.engine}",
        "{card.status}",
        "{card.tags.map(",
        "{entry.category}",
        "{entry.nAlgorithms}",
        "describeError",
        "algorithmsApi",
        ".catalog(name)",
        ".search(trimmed)",
    ):
        assert machine in src, f"the machine row left the component: {machine}"
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(algorithmCatalogStrings.titleTemplate" in src
    assert "fmtN(algorithmCatalogStrings.catalogFailedTemplate" in src


def test_the_ml_algorithm_catalog_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAlgorithmCatalog`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (native / external / reference,
    name / task / engine / limitations, visualization, mode collapse)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAlgorithmCatalog")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAlgorithmCatalog")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 26

    # the English frozen anchors (the pre-flight literals verbatim —
    # the JSX entities normalized to the rendered characters)
    assert en_branch["titleTemplate"] == "Algorithm catalog ({0} cards)"
    assert en_branch["headerNote"] == (
        "Every requested algorithm categorised and carded — the seven "
        "model-card fields plus the engine audit (native / external / "
        "reference: a reference card ships no engine and says so)."
    )
    assert en_branch["catalogFailedTemplate"] == "catalog failed: {0}"
    assert en_branch["categoryClustering"] == "Clustering (unsupervised)"
    assert en_branch["categoryNeuralArchitecture"] == "Neural architectures"
    assert en_branch["categoryFramework"] == "Frameworks"
    assert en_branch["searchPlaceholder"] == (
        "search name, task, engine, limitations — e.g. visualization, "
        "mode collapse"
    )
    assert en_branch["searchButton"] == "Search"
    assert en_branch["searchingLabel"] == "searching…"
    assert en_branch["clearButton"] == "Clear"
    assert en_branch["needQuery"] == "the search query must not be empty"
    assert en_branch["loadingCategoryLabel"] == "loading the category…"
    assert en_branch["fieldTask"] == "Task:"
    assert en_branch["fieldSchema"] == "Schema:"
    assert en_branch["fieldHyperparameters"] == "Hyperparameters"
    assert en_branch["fieldEngine"] == "Engine:"

    # the machine tokens stay Latin inside the Persian prose
    assert "native / external / reference" in fa_branch["headerNote"]
    for token in ("visualization", "mode collapse"):
        assert token in fa_branch["searchPlaceholder"], token
    assert "{0}" in fa_branch["titleTemplate"]
    assert "{0}" in fa_branch["catalogFailedTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_algorithm_catalog_ride_is_pinned() -> None:
    """The Algorithm Catalog lane's vitest twin carries the
    frozen-anchor, the runtime-switch, the machine-row, the search
    drive, the category drive, and the data-guard assertions so the
    ride cannot silently regress to component-local literals."""
    twin = _read(
        SRC
        / "features"
        / "ml"
        / "__tests__"
        / "MLAlgorithmCatalog.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the runtime switch, the drives, the data guards)
    for pin in (
        "en.mlAlgorithmCatalog.titleTemplate",
        "en.mlAlgorithmCatalog.headerNote",
        "en.mlAlgorithmCatalog.needQuery",
        "fa.mlAlgorithmCatalog.searchButton",
        "fa.mlAlgorithmCatalog.loadingCategoryLabel",
        "Object.keys(fa.mlAlgorithmCatalog)",
        "Algorithm catalog (13 cards)",
        "DBSCAN",
        "none (reference entry — ships no engine)",
        "visualization",
        "framework",
        "کاتالوگ شکست خورد",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r535 — the ML page's Feature Selection annex lane, the
# thirty-rounds firing continuing) — the lane rides the live locale through
# the ``mlFeatureSelection`` branch (the mlUnsupervised precedent: the
# component itself binds the dictionary, so the MLPage mount at the
# ``feature-selection`` stage needs no change).
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/ML_PAGE/FRONTEND are the main file's own,
# defined near the top.)
# ---------------------------------------------------------------------------

FEATURE_SELECTION_LANE = SRC / "features" / "ml" / "FeatureSelectionLane.tsx"


def test_the_ml_feature_selection_lane_consumes_the_dictionary() -> None:
    """The ML page's Feature Selection lane — the leakage-safe Top-K
    selection card — rides the live dictionary through the component's
    OWN ``mlFeatureSelection`` binding (the mlUnsupervised precedent):
    the card title with its policy note, the method options' prose
    halves, the cv control's prose half, the run button with its busy
    label, the client-side gating pointers, the report lead's template
    with its two scope phrases, the frequency table's headers, the
    never-fallback, and the no-predictive-relevance honesty claim
    localize while the feature family names, the request vocabulary
    (k, cv, the — method · k · cv · engine echo tail), the aria-labels,
    and every backend VALUE (the selected column names, the per-fold
    sets, the scores, the host's own selection note and fewer-than-k
    reason) stay machine — a re-frozen English literal in the component
    is a red test."""
    src = _read(FEATURE_SELECTION_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlFeatureSelection" in src
    assert "featureSelectionStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Feature selection — the leakage-safe Top-K lane" not in src, (
        "the lane title re-froze"
    )
    assert "part25 Phase 3 over the registered dataset" not in src, (
        "the header note re-froze"
    )
    assert "f_classif (supervised, fold-aware)" not in src, (
        "the f_classif option label re-froze"
    )
    assert "mutual_info (supervised, fold-aware)" not in src, (
        "the mutual_info option label re-froze"
    )
    assert '"variance (unsupervised)"' not in src, (
        "the variance option label re-froze"
    )
    assert "redundancy (unsupervised, |r| pruning)" not in src, (
        "the redundancy option label re-froze"
    )
    assert "cv (supervised only)" not in src, "the cv label re-froze"
    assert "Run the selection (sync)" not in src, "the run button re-froze"
    assert "Selecting…" not in src, "the busy label re-froze"
    assert (
        "select a dataset first — the selection runs over the registered frame"
        not in src
    ), "the gating pointer re-froze"
    assert "Select a dataset first — the selection runs over the registered" not in src, (
        "the empty state re-froze"
    )
    assert "k must be a positive integer" not in src, "the k bound re-froze"
    assert "cv must be an integer in [2, 10]" not in src, "the cv bound re-froze"
    assert "column(s) selected in" not in src, "the report lead re-froze"
    assert '"every fold"' not in src, "the every-fold scope re-froze"
    assert '"the full-frame pass"' not in src, "the full-frame scope re-froze"
    assert "No column survived every fold" not in src, (
        "the no-survivor note re-froze"
    )
    assert ">Feature</th>" not in src, "the feature header re-froze"
    assert '"Folds selected"' not in src, "the folds header re-froze"
    assert '"Variance score"' not in src, "the variance header re-froze"
    assert "Per-fold sets" not in src, "the per-fold header re-froze"
    assert '"never"' not in src, "the never-fallback re-froze"
    assert "No predictive relevance is claimed" not in src, (
        "the honesty claim re-froze"
    )
    # the lookup render sites (the title, the options, the pointers, the
    # templates, the headers, the honesty claim)
    for pin in (
        "featureSelectionStrings.title",
        "featureSelectionStrings.headerNote",
        "featureSelectionStrings.methodLabel",
        "featureSelectionStrings.methodOptionFClassif",
        "featureSelectionStrings.methodOptionMutualInfo",
        "featureSelectionStrings.methodOptionVariance",
        "featureSelectionStrings.methodOptionRedundancy",
        "featureSelectionStrings.cvLabel",
        "featureSelectionStrings.runButton",
        "featureSelectionStrings.selectingLabel",
        "featureSelectionStrings.emptyState",
        "featureSelectionStrings.needDataset",
        "featureSelectionStrings.kInvalid",
        "featureSelectionStrings.cvInvalid",
        "featureSelectionStrings.selectedCountTemplate",
        "featureSelectionStrings.selectedInEveryFold",
        "featureSelectionStrings.selectedInFullFrame",
        "featureSelectionStrings.noColumnSurvived",
        "featureSelectionStrings.headerFeature",
        "featureSelectionStrings.headerFoldsSelected",
        "featureSelectionStrings.headerVarianceScore",
        "featureSelectionStrings.headerPerFoldSets",
        "featureSelectionStrings.neverSelected",
        "featureSelectionStrings.noPredictiveRelevance",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<FeatureSelectionLane selected={selected} />" in page
    assert 'stage === "feature-selection"' in page
    # the machine rows stay machine — the method option values, the
    # request vocabulary, the aria-labels, and the host's own reports
    assert '<option value="f_classif">' in src
    assert '<option value="mutual_info">' in src
    assert '<option value="variance">' in src
    assert '<option value="redundancy">' in src
    assert 'aria-label="The selection method"' in src
    assert 'aria-label="The top-k bound"' in src
    assert 'aria-label="The cross-validation fold count"' in src
    assert 'aria-label="The selection frequency table"' in src
    assert "mlApi.featureSelection" in src
    assert 'mode: "sync"' in src
    assert "report.selectionNote" in src
    assert "report.fewerThanKReason" in src
    assert "report.selectedColumns.map" in src
    # the request-echo tail stays machine verbatim (the vocabulary echo)
    assert "— method" in src
    assert "` · cv ${report.cv}`" in src
    assert "· engine" in src
    # the machine count and scope ride fmtN (the VALUES stay machine)
    assert "fmtN(featureSelectionStrings.selectedCountTemplate" in src
    # the frequency cells and the variance scores stay machine
    assert "${row.foldsSelected}/${report.cv ?? \"cv\"}" in src
    assert ".toFixed(4)" in src


def test_the_ml_feature_selection_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlFeatureSelection`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (f_classif, mutual_info,
    variance, redundancy, |r|, k, cv, fold, Top-K, part25) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlFeatureSelection")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlFeatureSelection")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 24

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &rsquo; renders the apostrophe)
    assert en_branch["title"] == "Feature selection — the leakage-safe Top-K lane"
    assert en_branch["headerNote"] == (
        "part25 Phase 3 over the registered dataset: supervised methods "
        "select INSIDE each CV fold (the held-out rows never influence "
        "the selection); unsupervised methods never claim predictive "
        "relevance. The report carries the per-fold selections, the "
        "frequency table and the engine version."
    )
    assert en_branch["methodOptionRedundancy"] == "redundancy (unsupervised, |r| pruning)"
    assert en_branch["cvLabel"] == "cv (supervised only)"
    assert en_branch["runButton"] == "Run the selection (sync)"
    assert en_branch["selectingLabel"] == "Selecting…"
    assert en_branch["emptyState"] == (
        "Select a dataset first — the selection runs over the registered "
        "frame’s numeric feature matrix."
    )
    assert en_branch["needDataset"] == (
        "select a dataset first — the selection runs over the registered frame"
    )
    assert en_branch["kInvalid"] == (
        "k must be a positive integer (the backend validates, never clamps)"
    )
    assert en_branch["cvInvalid"] == (
        "cv must be an integer in [2, 10] (the route's own bound)"
    )
    assert en_branch["selectedCountTemplate"] == "{0} column(s) selected in {1}"
    assert en_branch["selectedInEveryFold"] == "every fold"
    assert en_branch["selectedInFullFrame"] == "the full-frame pass"
    assert en_branch["noColumnSurvived"] == (
        "No column survived every fold — the frequency table below shows "
        "each column’s own count."
    )
    assert en_branch["noPredictiveRelevance"] == (
        "No predictive relevance is claimed for this method — a "
        "high-variance or non-redundant feature is not an informative one."
    )

    # the machine tokens stay Latin inside the Persian prose (the fa pins
    # quote the branch as merged into fa.ts — the shared-template strings
    # are byte-stable across the batch's authors)
    assert "Top-K" in fa_branch["title"]
    assert "part25" in fa_branch["headerNote"]
    assert fa_branch["methodOptionFClassif"] == "f_classif (نظارت‌شده، آگاه از fold)"
    assert fa_branch["methodOptionMutualInfo"] == "mutual_info (نظارت‌شده، آگاه از fold)"
    assert fa_branch["methodOptionVariance"] == "variance (بدون‌نظارت)"
    assert fa_branch["methodOptionRedundancy"] == "redundancy (بدون‌نظارت، هرسِ |r|)"
    assert fa_branch["cvLabel"] == "cv (فقطِ نظارت‌شده)"
    assert "k" in fa_branch["kInvalid"]
    assert "[2, 10]" in fa_branch["cvInvalid"]
    assert fa_branch["selectedCountTemplate"] == "{0} ستون در {1} برگزیده شد"
    assert fa_branch["selectedInEveryFold"] == "همهٔ foldها"
    assert fa_branch["selectedInFullFrame"] == "گذرِ قابِ کامل"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_feature_selection_ride_is_pinned() -> None:
    """The Feature Selection lane's vitest twin carries the frozen-anchor,
    busy-label, gating-pointer, empty-state, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLFeatureSelection.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the busy
    # label, the gating pointers, the machine rows, the runtime switch,
    # the Persian-from-start drive, the data guards)
    for pin in (
        "en.mlFeatureSelection.title",
        "en.mlFeatureSelection.kInvalid",
        "en.mlFeatureSelection.selectingLabel",
        "fa.mlFeatureSelection.title",
        "fa.mlFeatureSelection.headerVarianceScore",
        "Object.keys(fa.mlFeatureSelection)",
        "getByText(\"f_classif\")",
        "— method · k 2 · cv 5",
        "5/5",
        "redundancy pruning returned 2 < k=3",
        "fit inside each CV fold",
        "2 ستون در همهٔ foldها",
        "unsupervised variance-ranked greedy correlation pruning",
        "getSettingsStore().update({ language: \"fa\" })",
        "getSettingsStore().reset()",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6, r536 — the ML page-body's AD-method catalog annex lane
# (the thirty-rounds firing continuing, the fifth lane of the batch
# closing the ML page's annex long tail): the applicability-domain
# method catalog card over GET /api/v1/applicability-domain/catalog
# (the r426 connect-up) rides the live locale through the
# ``mlAdMethodCatalog`` branch (the FeatureChips precedent: the
# component itself binds the dictionary, so the MLPage mount at the
# ``ad-method-catalog`` stage needs no change). (Staged for the
# tests/test_frontend_i18n.py merge — the constants _read/_ts_branch/
# SRC/I18N/FRONTEND/ML_PAGE are the main file's own, defined near the
# top.)

AD_METHOD_CATALOG_LANE = SRC / "features" / "ml" / "AdCatalogLane.tsx"


def test_the_ml_ad_method_catalog_lane_consumes_the_dictionary() -> None:
    """The ML page's AD-method catalog annex lane — the applicability-
    domain method catalog card over GET /api/v1/applicability-domain/
    catalog (the r426 connect-up) — rides the live dictionary through
    the component's OWN ``mlAdMethodCatalog`` binding (the FeatureChips
    precedent): the card's title and description, the read button with
    its busy label, the table's aria-label with its three column
    headers, the two column-list captions, and the busy/empty states
    localize while every registry VALUE — the method entry point names,
    the engine names, the default parameter keys, the result and
    williams column names, the backend's own error string — stays
    machine — a re-frozen English literal in the component is a red
    test."""
    src = _read(AD_METHOD_CATALOG_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlAdMethodCatalog" in src
    assert "adMethodCatalogStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert '"The applicability-domain method catalog"' not in src, (
        "the card title re-froze"
    )
    assert "The registry&rsquo;s own answer" not in src, (
        "the card description re-froze (the entity form)"
    )
    assert "The registry’s own answer" not in src, (
        "the card description re-froze (the normalized form)"
    )
    assert '"Reading…"' not in src, "the busy button label re-froze"
    assert '"Read the catalog"' not in src, "the idle button label re-froze"
    assert '"The AD entry points"' not in src, "the table aria-label re-froze"
    assert '"Entry point"' not in src, "the entry-point header re-froze"
    assert '"Backend engine"' not in src, "the backend-engine header re-froze"
    assert '"Defaults"' not in src, "the defaults header re-froze"
    assert '"Shared result columns"' not in src, (
        "the result-columns caption re-froze"
    )
    assert '"Williams plot columns"' not in src, (
        "the williams-columns caption re-froze"
    )
    assert '"Reading the AD catalog…"' not in src, "the busy state re-froze"
    assert "Read the catalog to see the four analyze lanes" not in src, (
        "the empty state re-froze"
    )
    # the lookup render sites (the title, the description, the button
    # pair, the table label, the headers, the captions, the states)
    for pin in (
        "adMethodCatalogStrings.title",
        "adMethodCatalogStrings.description",
        "adMethodCatalogStrings.readButton",
        "adMethodCatalogStrings.readingLabel",
        "adMethodCatalogStrings.tableLabel",
        "adMethodCatalogStrings.headerEntryPoint",
        "adMethodCatalogStrings.headerBackendEngine",
        "adMethodCatalogStrings.headerDefaults",
        "adMethodCatalogStrings.resultColumnsLabel",
        "adMethodCatalogStrings.williamsColumnsLabel",
        "adMethodCatalogStrings.busyState",
        "adMethodCatalogStrings.emptyState",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<AdCatalogLane />" in page
    assert 'stage === "ad-method-catalog"' in page
    # the machine rows stay machine — the registry's own answer rides
    # verbatim: the method entry point names, the engine names, the
    # default parameter keys (through the lane's own defaults
    # renderer), and the joined result/williams column lists
    assert "mlApi.adCatalog()" in src
    assert "{entry.route}" in src
    assert "{entry.backend}" in src
    assert "{describeDefaults(entry.defaults)}" in src
    assert 'catalog.resultColumns.join(" · ")' in src
    assert 'catalog.williamsColumns.join(" · ")' in src
    # the backend's own error string stays machine (rendered verbatim)
    assert "{error}" in src


def test_the_ml_ad_method_catalog_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAdMethodCatalog`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors — the JSX &rsquo; entity
    normalized to the rendered ’); the Persian is a real translation
    with the machine tokens (AD, Williams) kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAdMethodCatalog")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAdMethodCatalog")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &rsquo; renders ’)
    assert en_branch["title"] == "The applicability-domain method catalog"
    assert en_branch["description"] == (
        "The registry’s own answer — the four AD entry points with their "
        "backend engines and default parameters, the shared result columns "
        "and the Williams plot’s own columns. The AD cards’ method pickers "
        "above are checked against this, never the other way round."
    )
    assert en_branch["readButton"] == "Read the catalog"
    assert en_branch["readingLabel"] == "Reading…"
    assert en_branch["tableLabel"] == "The AD entry points"
    assert en_branch["headerEntryPoint"] == "Entry point"
    assert en_branch["headerBackendEngine"] == "Backend engine"
    assert en_branch["headerDefaults"] == "Defaults"
    assert en_branch["resultColumnsLabel"] == "Shared result columns"
    assert en_branch["williamsColumnsLabel"] == "Williams plot columns"
    assert en_branch["busyState"] == "Reading the AD catalog…"
    assert en_branch["emptyState"] == (
        "Read the catalog to see the four analyze lanes’ live registry "
        "answer (routes, engines, defaults, result columns)."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in ("AD", "Williams"):
        assert token in fa_branch["description"], token
    assert "Williams" in fa_branch["williamsColumnsLabel"]
    for key in ("tableLabel", "busyState"):
        assert "AD" in fa_branch[key], key

    # the Persian title mirrors the flight-4 stage vocabulary's own
    # label for the stage (one lane, one rendering, both places)
    assert fa_branch["title"] == "کاتالوگِ روش‌های دامنهٔ کاربرد"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_ad_method_catalog_ride_is_pinned() -> None:
    """The ML AD-method catalog lane's vitest twin carries the frozen-
    anchor, runtime-switch, machine-row, read-drive, busy-label,
    error-path, Persian-from-start, and data-guard assertions so the
    ride cannot silently regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLAdMethodCatalog.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the runtime switch, the read drive, the busy
    # label, the error path, the data guards)
    for pin in (
        "en.mlAdMethodCatalog.title",
        "en.mlAdMethodCatalog.description",
        "fa.mlAdMethodCatalog.headerEntryPoint",
        "fa.mlAdMethodCatalog.emptyState",
        "Object.keys(fa.mlAdMethodCatalog)",
        "knn_applicability_domain",
        "/leverage-williams",
        "residual_limit=3 · figure=false",
        "name · leverage · std_residual · inside",
        "ad catalog: entry_points is not an array",
        "کاتالوگِ روش‌های دامنهٔ کاربرد",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


# ---------------------------------------------------------------------------
# part27 Phase 6 (r537 — the Datasets page-body's Validate stage lane, the
# thirty-rounds firing continuing): the profile action, the pre-run empty
# state, and the stage-local ProfileVariables evidence table (the
# ``datasetsValidate`` branch)


def test_the_datasets_validate_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Validate stage — the profile action
    with its busy label, the pre-run empty state, and the stage-local
    ProfileVariables evidence table's eight column headers — through the
    ``datasetsValidate`` branch while every machine VALUE (the
    profile_frame table-level keys, the per-variable stats keys, the
    numbers, the backend's column names and kind vocabulary, the
    backend's own error strings) stays machine — a re-frozen English
    literal in the page is a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsValidate" in src
    assert "validateStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert '"Profile the dataset"' not in src, "the profile button re-froze"
    assert '"Profiling…"' not in src, "the busy label re-froze"
    assert "profile_frame&apos;s table-level statistics" not in src, (
        "the empty state re-froze (the entity form)"
    )
    assert "table-level statistics and the" not in src, (
        "the empty state re-froze (the normalized form)"
    )
    assert "render here after the run" not in src, (
        "the empty state tail re-froze"
    )
    assert (
        '["column", "kind", "n", "missing", "distinct", "mean", "min", "max"]'
        not in src
    ), "the evidence table's header list re-froze"
    # the lookup render sites (the action pair, the empty state, the
    # eight table headers)
    for pin in (
        "validateStrings.profileButton",
        "validateStrings.profilingLabel",
        "validateStrings.emptyState",
        "validateStrings.headerColumn",
        "validateStrings.headerKind",
        "validateStrings.headerN",
        "validateStrings.headerMissing",
        "validateStrings.headerDistinct",
        "validateStrings.headerMean",
        "validateStrings.headerMin",
        "validateStrings.headerMax",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"
    # the machine VALUE stays machine: the profile_frame table-level key
    # vocabulary rides the backend's own engine verbatim (never localized)
    assert (
        '["n", "n_var", "n_cells", "n_cells_missing", "n_duplicates",'
        ' "memory_bytes"]' in src
    ), "the table-level key list left the badge lane"
    # the per-variable stats keys stay machine (the cell lookups)
    for cell_key in (
        'cell("kind")',
        'cell("n")',
        'cell("n_missing")',
        'cell("n_distinct")',
        'cell("mean")',
        'cell("min")',
        'cell("max")',
    ):
        assert cell_key in src, f"the stats-key lookup left: {cell_key}"
    # the request vocabulary and the machine badge rendering stay verbatim
    assert "datasetsApi.profile(selectedId, { mode: \"sync\" })" in src
    assert "{key}: {String(value)}" in src
    # the stage still mounts the DataQualityCard (its own chrome lane to
    # come — the mount itself is pinned, never its literals)
    assert "<DataQualityCard" in src


def test_the_datasets_validate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsValidate`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors — the JSX &apos; entity
    normalized to the rendered apostrophe); the Persian is a real
    translation with the profile_frame token kept Latin inside the
    Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsValidate")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsValidate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 11

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["profileButton"] == "Profile the dataset"
    assert en_branch["profilingLabel"] == "Profiling…"
    assert en_branch["emptyState"] == (
        "profile_frame's table-level statistics and the per-variable "
        "profiles (missing values, distinct counts, constants, duplicate "
        "rows) render here after the run."
    )
    assert en_branch["headerColumn"] == "column"
    assert en_branch["headerKind"] == "kind"
    assert en_branch["headerN"] == "n"
    assert en_branch["headerMissing"] == "missing"
    assert en_branch["headerDistinct"] == "distinct"
    assert en_branch["headerMean"] == "mean"
    assert en_branch["headerMin"] == "min"
    assert en_branch["headerMax"] == "max"

    # the Latin machine token stays Latin inside the Persian prose
    assert "profile_frame" in fa_branch["emptyState"], (
        "the profile_frame token left the Persian empty state"
    )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_validate_ride_is_pinned() -> None:
    """The Datasets Validate stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, click-drive, busy-label, machine-payload,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsValidate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # rows, the busy label, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.datasetsValidate.profileButton",
        "en.datasetsValidate.emptyState",
        "en.datasetsValidate.headerColumn",
        "fa.datasetsValidate.profileButton",
        "fa.datasetsValidate.headerColumn",
        "Object.keys(fa.datasetsValidate)",
        "n_cells_missing: 12",
        "memory_bytes: 2048",
        'getByText("n: 128")',
        "Categorical",
        "-3.1400",
        "profile failed: engine offline",
        "در حالِ پروفایل‌سازی…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

"""r538 — the Datasets Clean/Standardize stage lane guards (the
``datasetsClean`` branch, the twin, and the ride). Staged by the
completion agent A for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` / ``DATASETS_PAGE`` helpers to be in scope — reused,
never redefined."""


def test_the_datasets_clean_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Clean stage — the need-dataset
    pointer, the Standardize workbench (title, SMILES-column label, the
    tautomer/REINVENT4-chain/uncharge checkboxes, the action button with
    its busy label, the provenance note) and the Prepare-endpoint
    workbench (title, the endpoint/unit/output/duplicate labels, the
    auto-detect option, the aria name, the action button with its busy
    label, the two derived-dataset select actions) — through the
    ``datasetsClean`` branch while every machine VALUE (the report
    counts lines, the ops vocabulary, the unit and duplicate-aggregate
    vocabularies, the backend's own column names, the derived dataset
    identities) stays machine — a re-frozen English literal inside the
    clean stage region is a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsClean" in src
    assert "cleanStrings" in src

    # the lookup render sites (one per key of the branch)
    for pin in (
        "cleanStrings.needDataset",
        "cleanStrings.standardizeTitle",
        "cleanStrings.smilesColumnLabel",
        "cleanStrings.tautomerCheck",
        "cleanStrings.chainCheck",
        "cleanStrings.unchargeCheck",
        "cleanStrings.submittingLabel",
        "cleanStrings.standardizeButton",
        "cleanStrings.standardizeNote",
        "cleanStrings.selectDerivedButton",
        "cleanStrings.endpointTitle",
        "cleanStrings.endpointColumnLabel",
        "cleanStrings.endpointAutoOption",
        "cleanStrings.unitLabel",
        "cleanStrings.outputColumnLabel",
        "cleanStrings.outputColumnAria",
        "cleanStrings.duplicateSmilesLabel",
        "cleanStrings.preparingLabel",
        "cleanStrings.prepareButton",
        "cleanStrings.endpointNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the r538 close's endpointNote repair (the completion pass caught the
    # concurrent session's frozen note; the main session landed the 20th
    # key + the ride): the paragraph rides the branch and the frozen prose
    # is gone page-wide
    assert "The engine converts the magnitude column" not in src, (
        "the endpoint note re-froze"
    )

    # the machine VALUE stays machine: the engines' own route
    # vocabularies ride the requests verbatim
    assert "await chemistryApi.standardize(selectedId, {" in src, (
        "the standardize request left the page"
    )
    assert 'ops.push("canonical_tautomer")' in src, (
        "the tautomer op literal left the payload builder"
    )
    assert 'ops.push("reinvent")' in src, (
        "the chain op literal left the payload builder"
    )
    assert "column: stdColumn," in src
    assert "neutralize: stdNeutralize," in src
    assert "await datasetsApi.endpoint(selectedId, {" in src, (
        "the endpoint request left the page"
    )
    assert 'value_column: epColumn === "" ? null : epColumn,' in src
    assert "out_col: out," in src
    assert "aggregate: epAggregate," in src
    # the knob vocabularies stay machine (the engine's own lists)
    assert '(["nM", "uM", "µM", "mM", "M", "pM"] as const)' in src, (
        "the unit vocabulary list left the endpoint workbench"
    )
    assert '(["median", "mean", "first", "keep"] as const)' in src, (
        "the duplicate-aggregate vocabulary list left the workbench"
    )
    # the report lines render machine verbatim (never localized)
    assert (
        "{stdReport.counts.n_rows} rows → {stdReport.counts.changed} changed"
        in src
    ), "the standardization counts line left the report lane"
    assert (
        "{epReport.report.rows_in} rows in → {epReport.report.rows_out} out"
        in src
    ), "the endpoint counts line left the report lane"
    assert (
        "derived dataset: {stdReport.dataset.name} ({stdReport.dataset.dataset_id})"
        in src
    ), "the standardization derived-identity line left the report lane"
    assert (
        "derived dataset: {epReport.dataset.name} ({epReport.dataset.dataset_id})"
        in src
    ), "the endpoint derived-identity line left the report lane"
    assert 'kind "standardized" from {stdReport.source_dataset_id}' in src, (
        "the provenance machine phrase left the standardization lane"
    )
    assert (
        'kind &quot;endpoint-prepared&quot; from {epReport.source_dataset_id}'
        in src
    ), "the provenance machine phrase left the endpoint lane"
    assert 'resultLabel="the standardization report"' in src, (
        "the job card's machine result label left the standardization lane"
    )
    assert '<option value="">select…</option>' in src, (
        "the machine placeholder option left the column select"
    )

    # the re-frozen-literal refusals — scoped to the clean stage region
    # slice (the same phrases legitimately live in other stage regions:
    # the descriptor-generation stage keeps its own frozen prose and
    # its own "Select the derived dataset" buttons), so each refusal
    # fails exactly when the literal returns to THIS stage's region
    start = src.index('{stage === "clean" && (')
    end = src.index('{stage === "descriptor-generation" && (')
    clean = src[start:end]
    for literal in (
        "Select a dataset in Inspect to see the loader",
        "arm the standardization action",
        "Standardize — the Clean stage's verb",
        "SMILES column",
        "canonical tautomer pass",
        "REINVENT4 chain",
        "the chain's step 4",
        "the chain&apos;s step 4",
        "Standardize → derived dataset",
        "Prepare → derived dataset",
        "Submitting…",
        "Preparing…",
        "The standardized frame registers",
        "carried in its view",
        "Rows the engine rejects are reported below",
        "Select the derived dataset",
        "Prepare endpoint",
        "the potency engine",
        "Endpoint column",
        "auto-detect (EC50 / IC50 candidates)",
        "Output column",
        "Output column name",
        "Duplicate SMILES",
        ">Unit</span>",
    ):
        assert literal not in clean, (
            f"the literal re-froze into the clean stage region: {literal!r}"
        )


def test_the_datasets_clean_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsClean`` branch with the
    identical flat key inventory (20 keys — the 19 the concurrent
    session landed + the endpointNote repair the completion pass
    caught); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the canonical Latin machine
    tokens (SMILES, REINVENT4, pIC50/pKi, EC50 / IC50) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsClean")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsClean")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 20

    # the English frozen anchors (the LIVE en values, exact equality)
    assert en_branch["needDataset"] == (
        "Select a dataset in Inspect to see the loader's column policy "
        "and arm the standardization action."
    )
    assert en_branch["standardizeTitle"] == (
        "Standardize — the Clean stage's verb (the REINVENT-style engine)"
    )
    assert en_branch["standardizeNote"] == (
        "The standardized frame registers as a NEW derived dataset "
        "(provenance — source id, column, ops — carried in its view); the "
        "source dataset is never modified. Rows the engine rejects are "
        "reported below, never silently dropped."
    )
    assert en_branch["chainCheck"] == (
        "REINVENT4 chain (fragment → salts → uncharge → cleanup → gates)"
    )
    assert en_branch["endpointAutoOption"] == (
        "auto-detect (EC50 / IC50 candidates)"
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "SMILES" in fa_branch["smilesColumnLabel"], (
        "the SMILES token left the Persian label"
    )
    assert "REINVENT4" in fa_branch["chainCheck"], (
        "the REINVENT4 token left the Persian chain label"
    )
    assert "pIC50/pKi" in fa_branch["endpointTitle"], (
        "the pIC50/pKi token left the Persian endpoint title"
    )
    assert "EC50" in fa_branch["endpointAutoOption"], (
        "the EC50 token left the Persian auto-detect option"
    )
    assert "IC50" in fa_branch["endpointAutoOption"], (
        "the IC50 token left the Persian auto-detect option"
    )
    assert "SMILES" in fa_branch["duplicateSmilesLabel"], (
        "the SMILES token left the Persian duplicate label"
    )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_clean_ride_is_pinned() -> None:
    """The Datasets Clean stage lane's vitest twin carries the
    need-dataset, workbench-chrome, click-drive, request-payload,
    busy-label, machine-report, error-path, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsClean.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine report lines, the busy pair, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsClean.needDataset",
        "en.datasetsClean.standardizeButton",
        "en.datasetsClean.endpointTitle",
        "en.datasetsClean.outputColumnAria",
        "en.datasetsClean.submittingLabel",
        "fa.datasetsClean.standardizeTitle",
        "fa.datasetsClean.prepareButton",
        "Object.keys(fa.datasetsClean)",
        'expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1"',
        'expect(datasetsMocks.endpoint).toHaveBeenCalledWith("ds-1"',
        "canonical_tautomer",
        "REINVENT4",
        "5 rows → 2 changed",
        "4 rows in → 1 out",
        "target pIC50",
        "در حالِ ارسال…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r539 — the Datasets Clean stage's folded
# feature-selection prose lane, the thirty-rounds firing continuing) —
# the r444 BACT fold's own prose rides the live locale through the
# ``datasetsFeatureSelection`` branch: the three loader-policy chip
# titles (numeric kept / categorical kept / dropped by the loader) plus
# the real load_dataset policy paragraph localize while the fold stays
# mounted inside the clean stage region (the page is not restructured)
# and every VALUE stays machine — the backend's own column names riding
# the chips, the chip counts, the none fallback for an empty group.
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/DATASETS_PAGE are the main file's
# own, defined near the top.)
# ---------------------------------------------------------------------------


def test_the_datasets_feature_selection_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders the r444-folded feature-selection prose
    — the three loader-policy chip titles plus the load_dataset policy
    paragraph, still mounted inside the Clean / Standardize / Select
    Columns stage — through the ``datasetsFeatureSelection`` branch
    while every machine VALUE (the backend's own column names riding the
    chips, the chip counts, the none fallback, the 24-chip cap) stays
    machine — a re-frozen English literal in the fold's region is a red
    test."""
    src = _read(DATASETS_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsFeatureSelection" in src
    assert "featureSelectionStrings" in src

    # the fold rides INSIDE the clean stage region — the refusals scope
    # to that region's slice alone (the same phrase could legitimately
    # ride another stage's region; the r538 datasetsClean lane's own
    # literals share this region and are this guard's neighbors, never
    # its targets)
    start = src.index('{stage === "clean"')
    end = src.index('{stage === "descriptor-generation"')
    clean_region = src[start:end]

    # the re-frozen-literal refusals (the fold's own pre-flight
    # literals that moved — scoped to the fold's own region)
    assert '"Numeric features (kept)"' not in clean_region, (
        "the kept-chips title re-froze"
    )
    assert '"Categorical (kept)"' not in clean_region, (
        "the categorical-chips title re-froze"
    )
    assert '"Dropped by the loader"' not in clean_region, (
        "the dropped-chips title re-froze"
    )
    assert "The real load_dataset policy:" not in clean_region, (
        "the policy note's head re-froze"
    )
    assert "the target column is auto-detected" not in clean_region, (
        "the policy note's body re-froze"
    )
    assert "nothing is lost server-side" not in clean_region, (
        "the policy note's tail re-froze"
    )

    # the lookup render sites (one per key of the branch)
    for pin in (
        "featureSelectionStrings.chipsKeptTitle",
        "featureSelectionStrings.chipsCategoricalTitle",
        "featureSelectionStrings.chipsDroppedTitle",
        "featureSelectionStrings.loaderPolicyNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the fold's three chip groups mount inside the clean region — the
    # page keeps its shape (no restructure, no fold back out)
    assert clean_region.count("<ColumnChips") == 3, (
        "the fold lost (or gained) a chip group inside the clean region"
    )

    # the machine VALUE stays machine: the chip feeds ride the
    # backend's own column arrays verbatim (never localized)
    for feed in (
        "columns={selected.feature_names}",
        "columns={selected.categorical_columns}",
        "columns={selected.dropped_columns}",
    ):
        assert feed in clean_region, f"the chip feed left the fold: {feed}"

    # the machine count suffix, the 24-chip cap, and the none fallback
    # ride the shared ColumnChips renderer itself (the page-local
    # machine word, never the branch's chrome)
    assert "{title} ({columns.length})" in src, (
        "the chip count suffix left the renderer"
    )
    assert "columns.slice(0, 24).map" in src, "the 24-chip cap left the renderer"
    assert ">none</span>" in src, "the empty-group fallback left the renderer"


def test_the_datasets_feature_selection_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsFeatureSelection`` branch with
    the identical flat key inventory; the English values are the fold's
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the load_dataset engine token kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsFeatureSelection")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsFeatureSelection")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 4

    # the English frozen anchors (the fold's pre-flight literals verbatim)
    assert en_branch["chipsKeptTitle"] == "Numeric features (kept)"
    assert en_branch["chipsCategoricalTitle"] == "Categorical (kept)"
    assert en_branch["chipsDroppedTitle"] == "Dropped by the loader"
    assert en_branch["loaderPolicyNote"] == (
        "The real load_dataset policy: non-numeric, non-categorical "
        "columns (IDs, free text, dates) are dropped from the feature "
        "matrix; the target column is auto-detected and its task "
        "inferred. The full frame stays available to the backend — "
        "nothing is lost server-side."
    )

    # the Latin machine token stays Latin inside the Persian prose
    assert "load_dataset" in fa_branch["loaderPolicyNote"], (
        "the load_dataset engine token left the Persian policy note"
    )

    # two Persian anchors pinned literally (the kept-chips title, the
    # dropped-chips title)
    assert fa_branch["chipsKeptTitle"] == "ویژگی‌های عددی (نگه‌داشته‌شده)"
    assert fa_branch["chipsDroppedTitle"] == "کنارگذاشته‌های بارگذار"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_feature_selection_ride_is_pinned() -> None:
    """The folded feature-selection prose lane's vitest twin carries the
    frozen-anchor, un-armed-absence, machine-column-vocabulary, none-
    fallback, stage-interaction payload, busy-label, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsFeatureSelection.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # column vocabulary with the chip-span selector, the none
    # fallback, the stage interaction's request payload, the runtime
    # switch, the Persian-from-start drive, the data guards)
    for pin in (
        "en.datasetsFeatureSelection.chipsKeptTitle",
        "en.datasetsFeatureSelection.loaderPolicyNote",
        "fa.datasetsFeatureSelection.chipsDroppedTitle",
        "fa.datasetsFeatureSelection.loaderPolicyNote",
        "Object.keys(fa.datasetsFeatureSelection)",
        "${en.datasetsFeatureSelection.chipsKeptTitle} (3)",
        "${fa.datasetsFeatureSelection.chipsDroppedTitle} (2)",
        "load_dataset",
        "molwt",
        "compound_id",
        'getByText("molwt", { selector: "span" })',
        'getAllByText("none")',
        'datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10)',
        "chemistryMocks.standardize",
        "en.datasetsClean.standardizeTitle",
        "en.datasetsClean.submittingLabel",
        "getSettingsStore().update({ language: \"fa\" })",
        "fa.stageVocabulary.datasets.clean.label",
        "renderAtStage",
        "gotoStage",
        "کنارگذاشته‌های بارگذار",
        "ویژگی‌های عددی (نگه‌داشته‌شده)",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r540 — the Datasets Descriptor / Fingerprint
# Generation stage lane, the thirty-rounds firing continuing) — the
# stage's own chrome rides the live locale through the
# ``datasetsDescriptorGeneration`` branch, AND the delegated
# DescriptorCatalogPanel binds the same branch itself (the
# DistributionsLane precedent): the page carries the SMILES source
# toggle with its two options, the column pull pair, the direct-input
# label with its cap note and the parsed-count line's over/within-cap
# suffixes, the arming empty state, the Descriptors and Fingerprints
# card titles with their scientific explanations, the descriptor-set
# label with its preview template, the compute pairs with their busy
# label, and the catalog-applied status with its clear action; the
# panel carries its aria label, the search chrome, the family/kind
# filter labels with all seven option labels, the status line's
# busy/total/selected phrases, the sr-only caption and select header,
# the four table headers, the row-select template, the
# undocumented-unit fallback, the item-20 estimate template, the
# honest rdkit-only note, and the Apply pair — while every VALUE stays
# machine (the catalog entry ids/labels/units/costs, the pulled
# column's own summary, the descriptor-set and fp-kind option tokens,
# the request payloads' engine vocabulary, the computed-frame export
# chrome which keeps its own lane to come). (Staged for the
# tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/DATASETS_PAGE are the main
# file's own, defined near the top; DESCRIPTOR_CATALOG_PANEL is this
# lane's own delegated-panel constant.)
# ---------------------------------------------------------------------------

DESCRIPTOR_CATALOG_PANEL = SRC / "features" / "datasets" / "DescriptorCatalogPanel.tsx"


def test_the_datasets_descriptor_generation_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Descriptor / Fingerprint Generation
    stage — the SMILES source toggle, the column pull pair, the
    direct-input lane with its cap note and parsed-count verdicts, the
    arming empty state, the two compute cards, the catalog-applied
    status — through the ``datasetsDescriptorGeneration`` branch, and
    the delegated DescriptorCatalogPanel binds the SAME branch itself,
    while every machine VALUE (the descriptor-set and fp-kind option
    tokens, the pulled column's own summary, the catalog entry
    ids/units/costs, the filter VALUE keys the backend reads, the
    rdkit-only Apply gate, the request payloads' engine vocabulary)
    stays machine — a re-frozen English literal in the stage's region
    or the panel is a red test."""
    src = _read(DATASETS_PAGE)
    panel = _read(DESCRIPTOR_CATALOG_PANEL)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsDescriptorGeneration" in src
    assert "descriptorStrings" in src
    # the delegated panel binds the stage's own branch itself (the
    # DistributionsLane precedent — not a props-drilled chrome)
    assert "useTranslation" in panel, "the panel left the binding"
    assert "t.datasetsDescriptorGeneration" in panel
    assert "catalogStrings" in panel

    # the stage's own region slice — the refusals scope to it alone
    # (a neighboring stage's region may legitimately carry its own
    # literals; this lane's region spans the source toggle through the
    # register-lane reports, ending where the split stage begins)
    start = src.index('{stage === "descriptor-generation"')
    end = src.index('{stage === "split-leakage-audit"')
    region = src[start:end]

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — scoped to the stage's region for the page)
    assert '"SMILES source"' not in region, "the source label re-froze"
    assert '"Dataset column"' not in region, "the column option re-froze"
    assert '"Direct SMILES input"' not in region, "the direct option re-froze"
    assert '"SMILES column"' not in region, "the column label re-froze"
    assert '"Pull the column"' not in region, "the pull button re-froze"
    assert '"Pulling…"' not in region, "the pull busy label re-froze"
    assert "Pull a SMILES column to arm the chemistry engines." not in region, (
        "the arming empty state re-froze"
    )
    assert "chemistry engines accept 1 to 500" not in region, (
        "the direct-input cap note re-froze"
    )
    assert "SMILES parsed (empty lines ignored)" not in region, (
        "the parsed-count template re-froze"
    )
    assert "over the engines' {0}-line cap" not in region, (
        "the over-cap suffix re-froze"
    )
    assert "within the engines' 1-500 cap" not in region, (
        "the within-cap suffix re-froze"
    )
    assert '"Descriptors"' not in region, "the descriptors title re-froze"
    assert "One numeric feature vector per molecule" not in region, (
        "the descriptors note re-froze"
    )
    assert "Morgan circular-count descriptors" not in region, (
        "the descriptors note's engine list re-froze"
    )
    assert '"Fingerprints"' not in region, "the fingerprints title re-froze"
    assert "Fixed-length bit vectors encoding" not in region, (
        "the fingerprints note re-froze"
    )
    assert '"Compute descriptors"' not in region, "the compute button re-froze"
    assert '"Submitting…"' not in region, "the compute busy label re-froze"
    assert '"Generate fingerprints"' not in region, (
        "the fingerprints button re-froze"
    )
    assert "Descriptor set: {0}" not in region, "the set preview re-froze"
    assert "catalog column(s) applied to the next RDKit descriptors run" not in region, (
        "the catalog-applied status re-froze"
    )
    assert ">clear</button>" not in region, "the clear action re-froze"

    # the panel's own re-frozen-literal refusals (the panel is this
    # lane's own single-purpose component — the whole file is its
    # region)
    assert '"Descriptor catalog"' not in panel, "the panel aria re-froze"
    assert '"Search descriptors"' not in panel, "the search label re-froze"
    assert '"e.g. molecular weight"' not in panel, "the placeholder re-froze"
    assert '"All families"' not in panel, "the family all-option re-froze"
    assert '"RDKit 2D descriptors"' not in panel, "the rdkit family option re-froze"
    assert '"Mordred suite"' not in panel, "the mordred family option re-froze"
    assert '"Descriptors + fingerprints"' not in panel, "the both kind re-froze"
    assert '"Descriptors only"' not in panel, "the descriptor kind re-froze"
    assert '"Fingerprints only"' not in panel, "the fingerprint kind re-froze"
    assert '"Searching…"' not in panel, "the searching label re-froze"
    assert "{0} catalog entries" not in panel, "the total template re-froze"
    assert " — {0} selected" not in panel, "the selected suffix re-froze"
    assert "Descriptor catalog entries with unit, cost" not in panel, (
        "the sr-only caption re-froze"
    )
    assert '"Select"' not in panel, "the select header re-froze"
    assert '"undocumented"' not in panel, "the undocumented-unit fallback re-froze"
    assert "Estimate for {0} rows: {1} columns, {2}." not in panel, (
        "the estimate template re-froze"
    )
    assert "Exact-column compute accepts RDKit 2D descriptor ids only" not in panel, (
        "the rdkit-only note re-froze"
    )
    assert '"Apply selected columns"' not in panel, "the idle apply re-froze"
    assert '"Select {0}"' not in panel, "the row-select template re-froze"
    assert '"Apply {0} selected columns"' not in panel, (
        "the counted apply re-froze"
    )

    # the lookup render sites — one per key of the branch, the page's
    # twenty-three
    for pin in (
        "descriptorStrings.smilesSourceLabel",
        "descriptorStrings.sourceOptionColumn",
        "descriptorStrings.sourceOptionDirect",
        "descriptorStrings.smilesColumnLabel",
        "descriptorStrings.pullButton",
        "descriptorStrings.pullingLabel",
        "descriptorStrings.directInputLabel",
        "descriptorStrings.directNote",
        "descriptorStrings.directCountTemplate",
        "descriptorStrings.overCapSuffixTemplate",
        "descriptorStrings.withinCapSuffix",
        "descriptorStrings.needSmiles",
        "descriptorStrings.descriptorsTitle",
        "descriptorStrings.descriptorsNote",
        "descriptorStrings.descriptorSetLabel",
        "descriptorStrings.computeDescriptorsButton",
        "descriptorStrings.submittingLabel",
        "descriptorStrings.descriptorSetPreviewTemplate",
        "descriptorStrings.catalogAppliedTemplate",
        "descriptorStrings.clearButton",
        "descriptorStrings.fingerprintsTitle",
        "descriptorStrings.fingerprintsNote",
        "descriptorStrings.generateFingerprintsButton",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the lookup render sites — the delegated panel's twenty-seven (the
    # same branch's other half)
    for pin in (
        "catalogStrings.panelAria",
        "catalogStrings.searchLabel",
        "catalogStrings.searchPlaceholder",
        "catalogStrings.familyLabel",
        "catalogStrings.familyAllOption",
        "catalogStrings.familyRdkit2dOption",
        "catalogStrings.familyFingerprintOption",
        "catalogStrings.familyMordredOption",
        "catalogStrings.kindLabel",
        "catalogStrings.kindBothOption",
        "catalogStrings.kindDescriptorOption",
        "catalogStrings.kindFingerprintOption",
        "catalogStrings.searchingLabel",
        "catalogStrings.totalEntriesTemplate",
        "catalogStrings.selectedSuffixTemplate",
        "catalogStrings.captionSrOnly",
        "catalogStrings.selectHeaderSrOnly",
        "catalogStrings.headerDescriptor",
        "catalogStrings.headerFamily",
        "catalogStrings.headerUnit",
        "catalogStrings.headerCost",
        "catalogStrings.selectRowTemplate",
        "catalogStrings.undocumentedUnit",
        "catalogStrings.estimateTemplate",
        "catalogStrings.exactColumnNote",
        "catalogStrings.applyIdleButton",
        "catalogStrings.applyCountTemplate",
    ):
        assert pin in panel, f"the panel lookup left the delegated lane: {pin}"

    # the machine VALUE stays machine: the descriptor-set select's own
    # option tokens render verbatim (never localized)
    for option in (
        '<option value="morgan">Morgan (RDKit)</option>',
        '<option value="rdkit_all">RDKit descriptors (all)</option>',
        '<option value="mordred">Mordred</option>',
        '<option value="morgan">Morgan</option>',
        '<option value="rdkit">RDKit topological</option>',
        '<option value="atom_pair">Atom pair</option>',
        '<option value="avalon">Avalon</option>',
    ):
        assert option in region, f"the machine option left the stage: {option}"

    # the compute requests carry the engine's own vocabulary: the
    # descriptor set, the catalog-applied exact columns (the rdkit_all
    # fold), the job mode, and the fingerprints' own knobs — the
    # handlers live above the JSX region, so these pins ride the whole
    # page (the request vocabulary is page-unique)
    assert "chemistryApi.descriptors(lines, {" in src, (
        "the descriptors request left the stage"
    )
    assert '{ columns: catalogColumns }' in src, (
        "the catalog-columns fold left the descriptors request"
    )
    assert 'descriptorSet === "rdkit_all" && catalogColumns' in src, (
        "the exact-columns gate left the request fold"
    )
    assert 'mode: "job"' in src, "the job mode left the compute requests"
    assert "chemistryApi.fingerprints(lines, {" in src, (
        "the fingerprints request left the stage"
    )
    for knob in (
        "kind: fpKind",
        "radius,",
        "nBits,",
        "asCounts,",
        'includeChirality: fpKind === "morgan" ? includeChirality : false',
    ):
        assert knob in src, f"the fingerprint knob left the request: {knob}"

    # the source resolver and the cards' arming gate stay the engine's
    # own (the pulled column or the direct lines — both capped 1-500)
    assert 'smilesSource === "direct" || smiles.length > 0' in region, (
        "the cards' arming gate left the stage"
    )
    assert 'smilesSource === "column" ? smiles.length : directCount' in region, (
        "the panel's nRows bridge left the mount"
    )
    assert "<DescriptorCatalogPanel" in region, (
        " the delegated panel unmounted from the stage"
    )
    assert "CHEMISTRY_MAX_SMILES" in region, (
        "the engines' own cap left the stage"
    )
    assert (
        'fmt(descriptorStrings.overCapSuffixTemplate, String(CHEMISTRY_MAX_SMILES))'
        in region
    ), "the over-cap suffix lost the machine cap fill"

    # the pulled column's own summary, the truncation verdict, and the
    # job card's result label stay machine verbatim
    assert "{column.returned}/{column.n_rows} values ({column.dtype})" in region, (
        "the pulled-column summary left the stage"
    )
    assert "truncated at the chemistry engine's own 500-smiles cap" in region, (
        "the truncation verdict left the stage"
    )
    assert 'resultLabel="the featurization payload"' in region, (
        "the job card's machine result label left the stage"
    )
    # the computed-frame export and the register lane keep their own
    # machine chrome (their own lanes to come — pinned here as the
    # boundary, never as this lane's chrome)
    assert "Export the computed frame" in region, (
        "the export lane's machine title left the stage"
    )
    assert "Register as derived dataset" in region, (
        "the register lane's machine title left the stage"
    )

    # the panel's machine VALUEs: the filter VALUE keys the backend
    # reads, the rdkit-only Apply gate, the search/estimate request
    # vocabulary, and the byte formats
    for value_key in (
        'value: ""',
        'value: "rdkit_2d"',
        'value: "fingerprint"',
        'value: "mordred"',
        'value: "descriptor"',
    ):
        assert value_key in panel, f"the filter VALUE key left the panel: {value_key}"
    assert 'id.startsWith("rdkit.")' in panel, "the rdkit-only gate left the panel"
    assert (
        ".search({ family: family || undefined, kind: kind || undefined, q: query || undefined })"
        in panel
    ), "the search request vocabulary left the panel"
    assert ".estimate(selected, Math.max(1, nRows))" in panel, (
        "the estimate request vocabulary left the panel"
    )
    assert "formatBytes(estimate.estimated_bytes)" in panel, (
        "the machine byte format left the estimate line"
    )
    assert "MiB" in panel and "KiB" in panel, "the byte units left the panel"
    assert "data-testid=\"descriptor-catalog-panel\"" in panel, (
        "the panel's own test id left the component"
    )
    # the machine catalog entries render through the entry's own fields
    # (the label rides the row-select template's fill — pinned above)
    for entry_field in (
        "{entry.id}",
        "{entry.description}",
        "{entry.family}",
        "{entry.unit ?? catalogStrings.undocumentedUnit}",
        "{entry.cost}",
    ):
        assert entry_field in panel, f"the entry field left the table: {entry_field}"


def test_the_datasets_descriptor_generation_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsDescriptorGeneration`` branch
    with the identical flat key inventory (fifty keys — forty-nine
    letter-keyed entries through the flat parser plus the one
    digit-keyed family option pinned raw); the English values are the
    stage's and the panel's pre-flight literals verbatim (the frozen
    anchors); the Persian is a real translation with the machine tokens
    — SMILES, RDKit, Mordred, Morgan, the 1-500 cap — kept Latin inside
    the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsDescriptorGeneration")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsDescriptorGeneration")

    # the flat parser's letter-only key pattern drops the one
    # digit-keyed family option (familyRdkit2dOption) — 49
    # letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 49

    # the digit-keyed family option the flat parser drops: the EN raw
    # line pinned verbatim; the FA line pinned with its RDKit token
    # kept Latin inside the Persian prose (the entry's own Persian
    # proof — the Arabic script rides the pinned line itself)
    assert '    familyRdkit2dOption: "RDKit 2D descriptors",' in _read(
        I18N / "en.ts"
    )
    assert '    familyRdkit2dOption: "توصیف\u200cگرهایِ دوبُعدیِ RDKit",' in _read(
        I18N / "fa.ts"
    )

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["smilesSourceLabel"] == "SMILES source"
    assert en_branch["computeDescriptorsButton"] == "Compute descriptors"
    assert en_branch["submittingLabel"] == "Submitting…"
    assert en_branch["needSmiles"] == (
        "Pull a SMILES column to arm the chemistry engines."
    )
    assert en_branch["catalogAppliedTemplate"] == (
        "{0} catalog column(s) applied to the next RDKit descriptors run"
    )
    assert en_branch["estimateTemplate"] == "Estimate for {0} rows: {1} columns, {2}."

    # the Latin machine tokens stay Latin inside the Persian prose
    assert "SMILES" in fa_branch["smilesSourceLabel"], (
        "the SMILES token left the Persian source label"
    )
    assert "SMILES" in fa_branch["directNote"], (
        "the SMILES token left the Persian cap note"
    )
    assert "Mordred" in fa_branch["familyMordredOption"], (
        "the Mordred token left the Persian family option"
    )
    assert "Morgan" in fa_branch["descriptorsNote"], (
        "the Morgan token left the Persian descriptors note"
    )
    assert "RDKit" in fa_branch["catalogAppliedTemplate"], (
        "the RDKit token left the Persian applied status"
    )
    assert "RDKit" in fa_branch["exactColumnNote"], (
        "the RDKit token left the Persian rdkit-only note"
    )
    assert "1-500" in fa_branch["withinCapSuffix"], (
        "the machine cap left the Persian within-cap suffix"
    )

    # one Persian anchor pinned literally (the compute busy label)
    assert fa_branch["submittingLabel"] == "در حالِ ارسال…"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_descriptor_generation_ride_is_pinned() -> None:
    """The Descriptor / Fingerprint Generation stage lane's vitest twin
    carries the frozen-anchor, disarmed-idle, direct-input, delegated-
    panel, estimate/Apply, request-payload, busy-label, over-cap,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local or
    panel-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsDescriptorGeneration.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # delegated panel's chrome, the machine catalog values, the request
    # payloads, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsDescriptorGeneration.smilesSourceLabel",
        "en.datasetsDescriptorGeneration.needSmiles",
        "en.datasetsDescriptorGeneration.computeDescriptorsButton",
        "en.datasetsDescriptorGeneration.submittingLabel",
        "en.datasetsDescriptorGeneration.pullingLabel",
        "en.datasetsDescriptorGeneration.panelAria",
        "en.datasetsDescriptorGeneration.selectRowTemplate",
        "en.datasetsDescriptorGeneration.applyCountTemplate",
        "fa.datasetsDescriptorGeneration.needSmiles",
        "fa.datasetsDescriptorGeneration.descriptorsTitle",
        "fa.datasetsDescriptorGeneration.totalEntriesTemplate",
        "Object.keys(fa.datasetsDescriptorGeneration)",
        "rdkit.MolWt",
        "g/mol",
        "Morgan (RDKit)",
        "3/128 values (object)",
        '["CCO", "CCC", "c1ccccc1"]',
        'descriptorSet: "rdkit_all"',
        "columns: [",
        '["rdkit.MolWt"], 2',
        "descriptors failed: engine offline",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary.datasets["descriptor-generation"].label',
        "CHEMISTRY_MAX_SMILES",
        "1-500",
        "در حالِ ارسال…",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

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


def _split_stage_region(src: str) -> str:
    """The stage-gated region of the split lane: from the
    ``stage === "split-leakage-audit"`` gate to the next stage gate
    (``stage === "visualize"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage
    could legitimately carry stay out of scope)."""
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

"""r542 — the Datasets Visualize stage lane guards (the
``datasetsVisualize`` branch, the twin, and the ride). Staged by the
completion agent E for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` / ``DATASETS_PAGE`` helpers to be in scope — reused,
never redefined."""


def test_the_datasets_visualize_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Visualize stage — the histogram
    card's numeric-column label, the compute pair with its busy label,
    the figure-artifact template, the pre-run empty state, and the
    download template; and the chemistry figures card's title with its
    long description, the registered-dataset label with its empty
    option, the three kind-conditional input labels with the
    comparison's empty option, the render pair with its busy label,
    the route note, and the no-datasets pointer — through the
    ``datasetsVisualize`` branch while every machine VALUE (the stats
    dict's keys and numbers, the backend's own column names, the chem
    kind tokens, the dataset names and row counts in the options, the
    figure result line and its two answer sentences, the artifact
    metadata, and the handler-composed digest statuses) stays machine
    — a re-frozen English literal inside the visualize stage region is
    a red test."""
    src = _read(DATASETS_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsVisualize" in src
    assert "vizStrings" in src

    # the lookup render sites (one per key of the branch — 19 keys)
    for pin in (
        "vizStrings.numericColumnLabel",
        "vizStrings.computeButton",
        "vizStrings.computingLabel",
        "vizStrings.figureArtifactTemplate",
        "vizStrings.downloadTemplate",
        "vizStrings.emptyState",
        "vizStrings.chemTitle",
        "vizStrings.chemDescription",
        "vizStrings.chemDatasetLabel",
        "vizStrings.chemDatasetEmptyOption",
        "vizStrings.chemSmilesLabel",
        "vizStrings.chemColumnsLabel",
        "vizStrings.chemSecondDatasetLabel",
        "vizStrings.chemSecondDatasetEmptyOption",
        "vizStrings.chemIdColumnLabel",
        "vizStrings.chemRenderButton",
        "vizStrings.chemRenderingLabel",
        "vizStrings.chemRouteNote",
        "vizStrings.chemNoDatasets",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine: the stat engine's own request
    # vocabulary rides the POST verbatim (never localized)
    assert "datasetsApi.column(selectedId, vizColumn)" in src, (
        "the column pull left the stat handler"
    )
    assert '"/api/v1/visualization/stat"' in src, (
        "the stat route literal left the handler"
    )
    for field in (
        'kind: "histogram",',
        'bins: "auto",',
        "whis: 1.5,",
        "n_boot: 200,",
        "seed: 0,",
        'format: "PNG",',
        "with_artifact: true,",
    ):
        assert field in src, f"the stat request field left: {field}"
    # the stats dict's own bins keys stay machine (the inline
    # histogram re-renders exactly the bars the backend figure drew)
    assert 'statsNumberArray(statResult.stats, "centers")' in src, (
        "the centers-bin extraction left the trace builder"
    )
    assert 'statsNumberArray(statResult.stats, "counts")' in src, (
        "the counts-bin extraction left the trace builder"
    )
    assert 'type: "bar",' in src, "the bar trace type left the builder"
    assert (
        'hovertemplate: "bin center %{x}: %{y} values<extra></extra>",' in src
    ), "the machine hovertemplate left the trace builder"
    # the stats badges render the dict's keys verbatim (numbers at 4
    # decimals, arrays at their own string form)
    assert (
        '{key}: {typeof value === "number" ? Number(value.toFixed(4))'
        " : String(value)}" in src
    ), "the machine badge rendering left the stat lane"
    # the inline histogram mounts the real chart component
    assert "<PlotlyFigure" in src, "the inline histogram left the stage"

    # the chem figure request's own payload vocabulary stays machine
    for field in (
        "bins: 25,",
        "maxColumns: 9,",
        "annotate: null,",
        "dpi: 150,",
        'format: "PNG",',
    ):
        assert field in src, f"the chem request field left: {field}"
    assert 'assertChemFigureBounds("chemistry figures", options)' in src, (
        "the route-mirrored pre-flight call left the chem handler"
    )
    assert "vizApi.chem(options)" in src, (
        "the typed chem client call left the handler"
    )

    # the chem kind tokens and the machine picker hint stay machine
    # (the visualize stage region carries them; the other stages keep
    # their own copies until their own lanes land)
    start = src.index('{stage === "visualize"')
    end = src.index('{stage === "export"')
    region = src[start:end]
    for kind in (
        '"descriptor-distributions",',
        '"similarity-heatmap",',
        '"table-comparison",',
        "] as const",
    ):
        assert kind in region, f"the chem kind vocabulary left: {kind}"
    assert '<option value="">select…</option>' in region, (
        "the machine placeholder option left the numeric-column select"
    )
    # the figure result's two answer sentences + the artifact
    # metadata stay machine verbatim
    assert "no inline arrays ride the response" in region, (
        "the honest route sentence left the chem answer"
    )
    assert "no distribution arrays ride the response" in region, (
        "the descriptor-specific honest sentence left the chem answer"
    )
    assert "bytes ·" in region, "the artifact byte meta left the answer"
    assert "sha256" in region, "the artifact digest meta left the answer"

    # the handler-composed digest statuses stay machine page-local
    # (the stat + the chem download handlers of THIS lane only)
    h_start = src.index("const handleStat = useCallback")
    h_end = src.index("// stage 8: export + the verified download")
    handlers = src[h_start:h_end]
    assert "digest verified: " in handlers, (
        "the verified status left the stat/chem download handlers"
    )
    assert (
        "DIGEST MISMATCH — the downloaded bytes differ from the route's"
        " promise" in handlers
    ), "the mismatch status left the stat/chem download handlers"

    # the re-frozen-literal refusals — scoped to the visualize stage
    # region slice (the same phrases could legitimately live in other
    # stage regions: "registered dataset" rides the shell's own stage
    # definitions, "Download" rides the compute/export lanes), so each
    # refusal fails exactly when the literal returns to THIS stage's
    # region
    for literal in (
        "Numeric column",
        "Histogram + stats",
        "Computing…",
        "figure artifact registered:",
        "Download ",
        "The stat engine computes",
        "render inline after the run.",
        "Chemistry figures",
        "descriptor distributions, the Tanimoto similarity heatmap",
        "the digest-verified download instead of fabricating a preview",
        "registered dataset",
        "— pick a registered dataset —",
        "smiles column (similarity-heatmap)",
        "columns (comma separated, optional)",
        "second dataset",
        "— pick the other dataset —",
        "id column (both tables)",
        "Generate the figure",
        "Rendering figure…",
        (
            "POST /api/v1/visualization/chem — the figure registers as a"
            " real artifact"
        ),
        "No datasets registered yet",
        "import one in the Import stage to draw its chemistry figures",
    ):
        assert literal not in region, (
            f"the literal re-froze into the visualize stage region: {literal!r}"
        )


def test_the_datasets_visualize_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsVisualize`` branch with
    the identical flat key inventory (19 keys); the English values are
    the ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (Tanimoto,
    matplotlib, POST /api/v1/visualization/chem, bins, smiles,
    similarity-heatmap) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsVisualize")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsVisualize")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 19

    # the English frozen anchors (the LIVE en values, exact equality)
    assert en_branch["numericColumnLabel"] == "Numeric column"
    assert en_branch["computeButton"] == "Histogram + stats"
    assert en_branch["computingLabel"] == "Computing…"
    assert en_branch["downloadTemplate"] == "Download {0}"
    assert en_branch["chemTitle"] == "Chemistry figures"
    assert en_branch["chemRenderButton"] == "Generate the figure"
    assert en_branch["emptyState"] == (
        "The stat engine computes the distribution's statistics and"
        " registers a real figure artifact — the histogram's own bins"
        " render inline after the run."
    )
    assert en_branch["figureArtifactTemplate"] == (
        "figure artifact registered: {0} ({1} bytes) — the download"
        " rides the token-header lane and verifies the served digest."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "bins" in fa_branch["emptyState"], (
        "the bins token left the Persian empty state"
    )
    assert "Tanimoto" in fa_branch["chemDescription"], (
        "the Tanimoto token left the Persian description"
    )
    assert "matplotlib" in fa_branch["chemDescription"], (
        "the matplotlib token left the Persian description"
    )
    assert "POST /api/v1/visualization/chem" in fa_branch["chemRouteNote"], (
        "the chem route token left the Persian route note"
    )
    assert "similarity-heatmap" in fa_branch["chemSmilesLabel"], (
        "the similarity-heatmap token left the Persian smiles label"
    )
    assert "smiles" in fa_branch["chemSmilesLabel"], (
        "the smiles token left the Persian smiles label"
    )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_visualize_ride_is_pinned() -> None:
    """The Datasets Visualize stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, stat-click-drive, request-payload,
    busy-pair, machine-payload, chem-click-drive, honest-answer,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsVisualize.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the stat
    # request payload, the machine bins, the busy pair, the chem
    # payload, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsVisualize.computeButton",
        "en.datasetsVisualize.emptyState",
        "en.datasetsVisualize.chemTitle",
        "en.datasetsVisualize.figureArtifactTemplate",
        "en.datasetsVisualize.chemNoDatasets",
        "fa.datasetsVisualize.numericColumnLabel",
        "fa.datasetsVisualize.chemRenderButton",
        "Object.keys(fa.datasetsVisualize)",
        '"/api/v1/visualization/stat"',
        "POST /api/v1/visualization/chem",
        "n: 6",
        "counts: 2,2,2",
        "descriptor-distributions",
        "similarity-heatmap",
        "table-comparison",
        "digest verified: ffffffffffffffff…",
        "در حالِ محاسبه…",
        "درخواست شکست خورد:",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.datasets.visualize.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r543 — the Datasets page-body's Export stage lane, the
# thirty-rounds firing continuing, the workspace closing): the format
# label, the export pair with its busy label, the download template, and
# the artifact line's three-slot template (the ``datasetsExport`` branch)
# — the sibling of the ML page's own ``mlExport`` lane (flight 65; the
# names here stay the datasets_export family, never the ml_export one)
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND, DATASETS_PAGE already exist there.


def test_the_datasets_export_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Export stage — the format label,
    the export action with its busy label, the download button
    template, and the registered artifact's identity line — through
    the ``datasetsExport`` branch while every machine VALUE (the CSV/
    TSV/XLSX format vocabulary, the artifact id, the byte count, the
    sha256 digest prefix, the filename, the handler-composed digest
    statuses) stays machine — a re-frozen English literal in the stage
    is a red test."""
    src = _read(DATASETS_PAGE)
    # the export stage region slice (the page's LAST stage — from its
    # gate to the page end): the refusals for phrases that legitimately
    # live in OTHER stages' regions ("Exporting…" — the descriptor
    # stage's computed-frame pair — and the artifact line's "bytes ·
    # sha256" fragment — the computed lane's own rendering) are scoped
    # to this slice so they refuse only this stage's re-freezes
    gate = 'stage === "export"'
    assert gate in src, "the export stage gate left the page"
    region = src[src.index(gate):]

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsExport" in src
    assert "exportStrings" in src
    # the lookup render sites (one per key of the branch)
    for pin in (
        "exportStrings.formatLabel",
        "exportStrings.exportButton",
        "exportStrings.exportingLabel",
        "exportStrings.downloadButtonTemplate",
        "exportStrings.artifactLineTemplate",
    ):
        assert pin in region, f"the lane lookup left the export stage: {pin}"

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved) — the distinctive ones page-wide
    assert '"Export the dataset"' not in src, "the export button re-froze"
    assert '"Download {0}"' not in src, "the download template re-froze"
    assert (
        "artifact {0} · {1} bytes · sha256 {2}…" not in src
    ), "the artifact line template re-froze"
    assert (
        "the download rides the token-header lane and verifies the served digest"
        not in src
    ), "the artifact line tail re-froze"
    # the shared ones scoped to the stage region ("Exporting…" also
    # lives in the descriptor stage's computed-frame pair)
    assert '"Exporting…"' not in region, (
        "the busy label re-froze in the export stage"
    )
    assert '"format"' not in region, "the format label re-froze in the export stage"

    # the machine VALUE stays machine: the route + payload vocabulary
    # and the format union ride the backend's own engine verbatim
    assert '"/api/v1/artifacts/table"' in src, "the table-export route left the lane"
    assert "format: exportFormat," in src, "the request payload lost the machine format"
    assert 'useState<"csv" | "tsv" | "xlsx">("csv")' in src, (
        "the format union vocabulary left the state"
    )
    # the select options stay machine (never localized)
    assert '<option value="csv">CSV</option>' in region
    assert '<option value="tsv">TSV</option>' in region
    assert '<option value="xlsx">XLSX</option>' in region
    # the artifact line's template slots feed the machine values
    assert "String(exportArtifact.size_bytes)" in region
    assert "exportArtifact.sha256.slice(0, 16)" in region
    assert "exportArtifact.filename" in region
    # the verified download rides the artifact registry lane with the
    # handler-composed machine statuses
    assert "artifactsApi.download(exportArtifact.artifact_id)" in src
    assert "digest verified: ${download.actual_sha256?.slice(0, 16)}…" in src
    assert (
        "downloaded; local digest unavailable (insecure context) — the route's"
        " X-Artifact-SHA256 was received" in src
    )
    assert (
        "DIGEST MISMATCH — the downloaded bytes differ from the route's promise"
        in src
    )


def test_the_datasets_export_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsExport`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (sha256, digest) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsExport")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsExport")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 5

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["formatLabel"] == "format"
    assert en_branch["exportButton"] == "Export the dataset"
    assert en_branch["exportingLabel"] == "Exporting…"
    assert en_branch["downloadButtonTemplate"] == "Download {0}"
    assert en_branch["artifactLineTemplate"] == (
        "artifact {0} · {1} bytes · sha256 {2}… — the download rides the "
        "token-header lane and verifies the served digest."
    )

    # the Latin machine tokens stay Latin inside the Persian prose
    assert "{0}" in fa_branch["downloadButtonTemplate"], (
        "the positional placeholder left the Persian download template"
    )
    for token in ("{0}", "{1}", "{2}", "sha256", "digest"):
        assert token in fa_branch["artifactLineTemplate"], (
            f"the {token} machine token left the Persian artifact line"
        )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_export_ride_is_pinned() -> None:
    """The Datasets Export stage lane's vitest twin carries the
    frozen-anchor, disabled-idle, request-payload, machine-artifact,
    digest-status, busy-label, error-path, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsExport.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payload, the artifact identity, the digest
    # statuses, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsExport.formatLabel",
        "en.datasetsExport.exportButton",
        "en.datasetsExport.exportingLabel",
        "en.datasetsExport.downloadButtonTemplate",
        "en.datasetsExport.artifactLineTemplate",
        "fa.datasetsExport.formatLabel",
        "fa.datasetsExport.exportButton",
        "fa.datasetsExport.exportingLabel",
        "Object.keys(fa.datasetsExport)",
        '"/api/v1/artifacts/table"',
        'dataset_id: "ds-1"',
        "artifact art-1 · 96 bytes · sha256",
        "digest verified: aaaaaaaaaaaaaaaa…",
        "X-Artifact-SHA256 was received",
        "table export failed: registry offline",
        "آرتیفکت art-1",
        "در حالِ برون‌بری…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r547 — the thirty-rounds firing continuing, the six pages'
# bodies wave) — the Molecular Dynamics page-body's Inspect stage lane's
# three i18n drift guards. The lane's dictionary branch (``mdInspect``,
# 44 keys) and the page ride (the stage region in MDPage.tsx, ~lines
# 3516-4177 — the biggest MD stage: the analysis-results inspection) are
# staged by this wave-1 agent for the main session's merge; the vitest
# twin ``MDInspect.i18n.test.tsx`` is the runtime half of the verification
# layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there; the page constant
# is defined fresh below (no other MD lane has landed one yet).


MD_PAGE = SRC / "features" / "md" / "MDPage.tsx"


def _md_inspect_region(src: str) -> str:
    """The stage-gated region of the Inspect lane: from the JSX gate
    ``{stage === "inspect" && (`` to the next stage gate
    (``{stage === "visualize" && (``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage or
    a page-local figure component could legitimately carry stay out
    of scope; the full JSX gate form is the anchor so a flight
    comment naming the stage id never widens the slice)."""
    start = src.find('{stage === "inspect" && (')
    assert start != -1, "the inspect stage gate left the page"
    end = src.find('{stage === "visualize" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_md_inspect_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Inspect stage — the card
    title and description, the metric-bundle summary template with its
    first/last-suffixed row templates, the contact-map & PCA title with
    the unavailable fallback, the rmsf curve card with its note, the
    g(r) card's five-slot header with its normalization note, the
    dihedral card with its table headers, the `.xvg` stats card, the
    ANM card, the standalone-PCA card with its preview note and chart
    titles, the H-bond card's six-slot header with its zero-timeline
    note and pairs empty verdict, the PLIF census headers and
    honest-zero verdict, the CV card with its COLVAR reveal, the study
    block's title templates, and the pre-run pointer — through the
    ``mdInspect`` branch while every machine VALUE (the analysis
    names, the trajectory vocabulary, the metric keys, the counts,
    the cutoff numbers, the chart axis labels) stays machine — a
    re-frozen English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_inspect_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdInspect" in src
    assert "inspectStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (44)
    for pin in (
        "inspectStrings.title",
        "inspectStrings.description",
        "inspectStrings.bundleSummaryTemplate",
        "inspectStrings.firstLastRowTemplate",
        "inspectStrings.lastRowTemplate",
        "inspectStrings.contactPcaTitle",
        "inspectStrings.pcaUnavailableFallback",
        "inspectStrings.rmsfCurveTitleTemplate",
        "inspectStrings.rmsfCurveNote",
        "inspectStrings.rdfTitleTemplate",
        "inspectStrings.rdfNote",
        "inspectStrings.dihedralTitleTemplate",
        "inspectStrings.dihedralAtomsHeader",
        "inspectStrings.dihedralFirstLastHeader",
        "inspectStrings.dihedralMinMaxHeader",
        "inspectStrings.xvgTitleTemplate",
        "inspectStrings.anmTitleTemplate",
        "inspectStrings.anmAtomHeader",
        "inspectStrings.anmFluctuationHeader",
        "inspectStrings.pcaTitleTemplate",
        "inspectStrings.pcaFrameHeader",
        "inspectStrings.pcaPreviewNoteTemplate",
        "inspectStrings.pcaProjectionTitle",
        "inspectStrings.pcaVarianceTitle",
        "inspectStrings.hbondTitleTemplate",
        "inspectStrings.hbondMeanMinMaxLabel",
        "inspectStrings.saltBridgeMeanLabel",
        "inspectStrings.donorHeader",
        "inspectStrings.acceptorHeader",
        "inspectStrings.framesHeader",
        "inspectStrings.occupancyHeader",
        "inspectStrings.hbondZeroNoteTemplate",
        "inspectStrings.hbondEmptyState",
        "inspectStrings.plifTitleTemplate",
        "inspectStrings.plifLigandHeader",
        "inspectStrings.plifProteinHeader",
        "inspectStrings.plifInteractionHeader",
        "inspectStrings.plifEmptyState",
        "inspectStrings.cvTitleTemplate",
        "inspectStrings.cvColvarSummary",
        "inspectStrings.studyTitleTemplate",
        "inspectStrings.studyRdfTitleTemplate",
        "inspectStrings.studyDihedralTitle",
        "inspectStrings.emptyState",
    ):
        assert pin in region, f"the lane lookup left the inspect stage: {pin}"

    # the machine VALUE stays machine — the backend's own metric keys
    # and the route-shaped composed lines ride verbatim
    for machine_pin in (
        "contact_map.n_pairs",
        "contact_map.strong_pairs",
        "contact_map.strong_pair_fraction",
        "pca.explained_variance_ratio[{i}]",
        "pca.method",
        "native_contact_fraction_last",
        "pca_explained_variance_ratio[{i}]",
        ">{key}</td>",
        ">mean</td>",
        ">std</td>",
        ">cv</td>",
        ">CV</th>",
        ">mean</th>",
        ">std</th>",
        ">min</th>",
        ">max</th>",
        ">rmsf_max</td>",
        "entries · max ",
        "pc{c + 1}",
        "{family}: {plifResult.totals[family]}/",
        "String(PREVIEW_ROWS)",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the chart axis labels and the cutoff/value formatting stay machine
    for chart_pin in (
        'xLabel="atom"',
        'yLabel="rmsf"',
        'pointNoun="atom"',
        'yUnit="Å"',
        'xLabel="r (Å)"',
        'yLabel="g(r)"',
        'yLabel="fluctuation"',
        "formatValue(bundle.rdf.r_max)",
        "formatValue(hbondResult.distance_cutoff)",
        "formatValue(hbondResult.angle_cutoff)",
        "formatValue(hbondResult.salt_bridge_cutoff)",
        "formatValue(enmResult.cutoff)",
        "formatValue(enmResult.gamma)",
    ):
        assert chart_pin in region, f"the chart pin left: {chart_pin}"

    # the analysis names ride the page's own AnalysisKey union (the
    # backend's own lane ids, never localized), and the eight lanes'
    # route calls stay the request vocabulary
    assert (
        '"trajectory-metrics"\n  | "xvg-stats"\n  | "enm"\n  | "pca"\n'
        '  | "hbond"\n  | "plif"\n  | "cv"\n  | "study";' in src
    ), "the analysis-name union left the page"
    for route_pin in (
        "mdApi.analyze({",
        "mdApi.xvg({",
        "mdApi.enm({ coords, cutoff, gamma })",
        "mdApi.pca({",
        "mdApi.hbond({",
        "mdApi.plif({",
        "mdApi.cv({",
        "mdApi.study({",
    ):
        assert route_pin in src, f"the route call pin left: {route_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Analysis results"',
        "Every number below is the backend",
        "Nothing is client-side imputed",
        "metric bundle summary (",
        " first / last",
        "min / max",
        "native_contact_fraction last",
        "contact map &amp; PCA",
        "contact map & PCA",
        "unavailable for this trajectory",
        "RMSF per atom (",
        "carries N/CA/C",
        "flexible-loop amplification",
        "time-averaged over",
        "zero-distance pairs",
        "dihedral distributions — ",
        "torsion(s)",
        "per-frame series + histograms",
        "`.xvg` series — ",
        "Å · gamma",
        "trajectory PCA — ",
        "rows total",
        "projection — one marker per frame",
        "explained variance ratio per component",
        "H-bond / salt-bridge timeline — ",
        "hbond mean / min / max",
        "salt-bridge mean",
        " deg criterion",
        "answers a zero timeline",
        "the flat zero line is the verdict",
        "held a bond under the cutoffs",
        "ligand rows ×",
        " own PRINT output",
        "” · seed ",
        "frames averaged",
        "dihedral histograms (MD-4 include)",
        "run an analysis first (stage four)",
        '<th className="px-2 py-1 text-left font-medium">atoms</th>',
        '<th className="px-2 py-1 text-left font-medium">first / last (deg)</th>',
        '<th className="px-2 py-1 text-left font-medium">min / max</th>',
        '<th className="px-2 py-1 text-left font-medium">atom</th>',
        '<th className="px-2 py-1 text-left font-medium">fluctuation</th>',
        '<th className="px-2 py-1 text-left font-medium">frame</th>',
        '<th className="px-2 py-1 text-left font-medium">donor</th>',
        '<th className="px-2 py-1 text-left font-medium">acceptor</th>',
        '<th className="px-2 py-1 text-left font-medium">frames</th>',
        '<th className="px-2 py-1 text-left font-medium">occupancy</th>',
        '<th className="px-2 py-1 text-left font-medium">ligand row</th>',
        '<th className="px-2 py-1 text-left font-medium">protein row</th>',
        '<th className="px-2 py-1 text-left font-medium">interaction</th>',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage or a
    # page-local figure component could legitimately carry (the
    # select-analysis prose, the CvSeriesFigure caption, the Visualize
    # stage's export note, the page's own doc comment), so only this
    # stage's re-freezes refuse
    for region_refusal in (
        "finite-system normalization",
        "honest zero verdict",
        "CVs over",
        "carries every row",
        "ANM fluctuations — ",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the inspect stage: {region_refusal}"
        )


def test_the_md_inspect_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdInspect`` branch with the
    identical flat key inventory (44 keys); the English values are the
    pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (RMSD, RMSF, Rg,
    native-contact, contact-map, PCA, ANM, g(r), r_max, `.xvg`,
    H-bond, salt-bridge, hbond, COLVAR, PLUMED, PRINT, CV, MD-4) kept
    Latin inside the Persian prose, and every multi-slot template
    carries every positional placeholder in both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "mdInspect")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdInspect")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 44

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Analysis results"
    assert en_branch["description"] == (
        "Every number below is the backend's own verdict — RMSD / RMSF / Rg / "
        "native-contact series, the contact-map occupancy summary, the PCA "
        "explained variance; the study lane adds its own summary block. "
        "Nothing is client-side imputed."
    )
    assert en_branch["bundleSummaryTemplate"] == "metric bundle summary ({0} lane)"
    assert en_branch["firstLastRowTemplate"] == "{0} first / last"
    assert en_branch["lastRowTemplate"] == "{0} last"
    assert en_branch["rdfTitleTemplate"] == (
        "g(r) — time-averaged over {0} frames · groups {1}/{2} atoms · "
        "{3} bins · r_max {4} Å"
    )
    assert en_branch["hbondTitleTemplate"] == (
        "H-bond / salt-bridge timeline — {0} lane · {1} frames × {2} atoms · "
        "cutoffs {3} Å / {4} deg / {5} Å"
    )
    assert en_branch["hbondZeroNoteTemplate"] == (
        "the engine honestly answers a zero timeline — no donor-acceptor "
        "pair satisfies the {0} Å / {1} deg criterion in any frame (the "
        "flat zero line is the verdict, never an error)"
    )
    assert en_branch["xvgTitleTemplate"] == "`.xvg` series — {0} · {1} points"
    assert en_branch["cvColvarSummary"] == (
        "the COLVAR text (PLUMED's own PRINT output)"
    )
    assert en_branch["studyTitleTemplate"] == "study “{0}” · seed {1}"
    assert en_branch["emptyState"] == "run an analysis first (stage four)"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "RMSD",
        "RMSF",
        "Rg",
        "native-contact",
        "contact-map",
        "PCA",
    ):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in ("g(r)", "r_max", "bins", "Å"):
        assert token in fa_branch["rdfTitleTemplate"], (
            f"the {token} token left the Persian rdf header"
        )
    for token in ("r_max", "g(r)"):
        assert token in fa_branch["rdfNote"], (
            f"the {token} token left the Persian rdf note"
        )
    assert "N/CA/C" in fa_branch["rmsfCurveNote"]
    assert "`.xvg`" in fa_branch["xvgTitleTemplate"]
    assert "ANM" in fa_branch["anmTitleTemplate"]
    for token in ("H-bond", "salt-bridge", "Å", "deg"):
        assert token in fa_branch["hbondTitleTemplate"], (
            f"the {token} token left the Persian hbond header"
        )
    assert "hbond" in fa_branch["hbondMeanMinMaxLabel"]
    assert "salt-bridge" in fa_branch["saltBridgeMeanLabel"]
    for token in ("COLVAR", "PLUMED", "PRINT"):
        assert token in fa_branch["cvColvarSummary"], (
            f"the {token} token left the Persian COLVAR summary"
        )
    assert "CV" in fa_branch["cvTitleTemplate"]
    assert "MD-4" in fa_branch["studyRdfTitleTemplate"]
    assert "MD-4" in fa_branch["studyDihedralTitle"]

    # every multi-slot template carries every positional placeholder in
    # BOTH locales (the Persian reorders freely around them)
    for key, slots in (
        ("bundleSummaryTemplate", 1),
        ("firstLastRowTemplate", 1),
        ("lastRowTemplate", 1),
        ("rmsfCurveTitleTemplate", 1),
        ("rdfTitleTemplate", 5),
        ("dihedralTitleTemplate", 1),
        ("xvgTitleTemplate", 2),
        ("anmTitleTemplate", 3),
        ("pcaTitleTemplate", 3),
        ("pcaPreviewNoteTemplate", 2),
        ("hbondTitleTemplate", 6),
        ("hbondZeroNoteTemplate", 2),
        ("plifTitleTemplate", 4),
        ("cvTitleTemplate", 4),
        ("studyTitleTemplate", 2),
        ("studyRdfTitleTemplate", 1),
    ):
        for index in range(slots):
            slot = "{" + str(index) + "}"
            assert slot in en_branch[key], f"the {slot} slot left the en {key}"
            assert slot in fa_branch[key], (
                f"the {slot} slot left the Persian {key}"
            )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_md_inspect_ride_is_pinned() -> None:
    """The MD Inspect stage lane's vitest twin carries the frozen-anchor,
    pre-run-pointer, request-payload, machine-metric-key, honest-zero,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDInspect.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdInspect.title",
        "en.mdInspect.description",
        "en.mdInspect.bundleSummaryTemplate",
        "en.mdInspect.firstLastRowTemplate",
        "en.mdInspect.rdfTitleTemplate",
        "en.mdInspect.hbondTitleTemplate",
        "en.mdInspect.hbondZeroNoteTemplate",
        "en.mdInspect.pcaUnavailableFallback",
        "en.mdInspect.cvColvarSummary",
        "en.mdInspect.emptyState",
        "fa.mdInspect.bundleSummaryTemplate",
        "fa.mdInspect.rmsfCurveTitleTemplate",
        "fa.mdInspect.rdfTitleTemplate",
        "fa.mdInspect.pcaUnavailableFallback",
        "fa.mdInspect.emptyState",
        "Object.keys(fa.mdInspect)",
        "contact_map.n_pairs",
        "pca.explained_variance_ratio[0]",
        "ionic: 6/6 frames",
        "1.5000 / 1 / 2",
        "6 entries · max 3",
        "0-1-2-3",
        "Backbone RMSD",
        "rmsf versus atom",
        "the trajectory's PC1 versus PC2 projection scatter",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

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

# ---------------------------------------------------------------------------
# part27 Phase 6 (r553 — the thirty-rounds firing continuing, batch C wave 1)
# — the PK/PD page-body's Diagnostics stage lane guards (the
# ``pkpdDiagnostics`` branch, the twin, and the ride): the
# model-diagnostics card, the DDI risk-assessment card, and the NLME
# estimation card's poppk sub-card. Staged for tests/test_frontend_i18n.py
# — expects the main file's existing _read / _ts_branch / SRC / I18N /
# FRONTEND helpers to be in scope — reused, never redefined.

PKPD_PAGE = SRC / "features" / "pkpd" / "PKPDPage.tsx"


def _pkpd_diagnostics_region(src: str) -> str:
    """The Diagnostics stage's own render region — from its stage gate to
    the visualize stage's gate, so refusals for phrases that legitimately
    live in a neighbor stage's region (the Inspect stage's own steady-state
    lane, the Fit stage's population prose) stay region-scoped."""
    start = src.index('{stage === "diagnostics"')
    end = src.index('{stage === "visualize"')
    return src[start:end]


def test_the_pkpd_diagnostics_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Diagnostics stage — the model-
    diagnostics card's title/description/empty state with the terminal-
    phase regression pair and the steady-state/population verdict
    templates, the DDI risk-assessment card's mode/sample/scalar chrome
    with the assess pair, the inhibition + qualification verdict
    templates and the network table's headers, and the NLME estimation
    card's source/mode/demo-knob/records chrome with the fit verdict's
    templates, the poppk sub-card and its computed line — through the
    ``pkpdDiagnostics`` branch while every machine VALUE (the model
    names, the AIC/BIC-class metric keys, the backend's own route paths
    and plot vocabulary, the option tokens, the classification strings,
    the network's own perpetrator rows) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdDiagnostics" in src
    assert "diagnosticsStrings" in src, "the lane var left the page top"
    region = _pkpd_diagnostics_region(src)

    # the lookup render sites — one pin per key of the branch (103)
    for key in (
        "title",
        "description",
        "emptyState",
        "terminalHeader",
        "terminalFitTemplate",
        "spanLeadTemplate",
        "spanLowNote",
        "spanAdequateNote",
        "ssIntervalHeaderTemplate",
        "ssMetricsTemplate",
        "rAccumNote",
        "popEnvelopeTemplate",
        "gridMidpointTemplate",
        "popSeedTemplate",
        "ddiTitle",
        "ddiDescription",
        "ddiModeLabel",
        "ddiModeAria",
        "ddiSampleButton",
        "ddiSampleNote",
        "ddiKiLabel",
        "ddiKiHint",
        "ddiInhibitorConcLabel",
        "ddiFmLabel",
        "ddiFmHint",
        "ddiIcLabel",
        "ddiIcHint",
        "ddiSubstrateLabel",
        "ddiKmLabel",
        "ddiObservedRatioLabel",
        "ddiObservedRatioHint",
        "ddiIncludeNetworkAria",
        "ddiIncludeNetworkLabel",
        "ddiObservedListLabel",
        "ddiObservedListAria",
        "ddiPredictedListLabel",
        "ddiPredictedListAria",
        "ddiAssessButton",
        "ddiAssessingLabel",
        "ddiInhibitionModeNote",
        "ddiQualificationModeNote",
        "ddiAucLeadTemplate",
        "ddiRLineTemplate",
        "ddiKiDerivedNote",
        "ddiKiDirectNote",
        "ddiGuestWindowTemplate",
        "ddiGuestInsideNote",
        "ddiGuestOutsideNote",
        "ddiTwofoldWithinNote",
        "ddiTwofoldOutsideNote",
        "ddiObservedCategoryLead",
        "ddiNoObservedNote",
        "ddiScorecardTemplate",
        "ddiGmfeTemplate",
        "ddiNetworkLeadTemplate",
        "ddiNetworkHeaderPerpetrator",
        "ddiNetworkHeaderRoute",
        "ddiNetworkHeaderN",
        "ddiNetworkHeaderMedianAuc",
        "ddiNetworkHeaderMin",
        "ddiNetworkHeaderMax",
        "ddiNetworkHeaderMedianCmax",
        "nlmeTitle",
        "nlmeDescription",
        "nlmeSourceAria",
        "nlmeSourceDemoOption",
        "nlmeSourceRecordsOption",
        "nlmeModeAria",
        "nlmeModeJobOption",
        "nlmeSeedLabel",
        "nlmeSeedExplanation",
        "nlmeSubjectsLabel",
        "nlmeSubjectsExplanation",
        "nlmeIterationsLabel",
        "nlmeIterationsExplanation",
        "nlmeRecordsLabel",
        "nlmeRecordsAria",
        "nlmeRunButton",
        "nlmeEstimatingLabel",
        "nlmeCancelNote",
        "nlmeFitRelayLabel",
        "nlmeFitHeaderTemplate",
        "nlmeTableHeaderTheta",
        "nlmeTableHeaderFit",
        "nlmeTableHeaderTruth",
        "nlmeTableHeaderDelta",
        "nlmeEtaShrinkageTemplate",
        "nlmeCountsTemplate",
        "nlmeEmptyState",
        "poppkTitle",
        "poppkEtasLabel",
        "poppkEtasAria",
        "poppkOmegaLabel",
        "poppkOmegaAria",
        "poppkListsLabel",
        "poppkObservedAria",
        "poppkPredictedAria",
        "poppkIwresAria",
        "poppkComputeButton",
        "poppkComputingLabel",
        "poppkComputedLead",
        "poppkEtaSuffixTemplate",
        "poppkEpsilonSuffixTemplate",
    ):
        assert f"diagnosticsStrings.{key}" in region, (
            f"the lane lookup left the Diagnostics stage region: {key}"
        )

    # the machine VALUE stays machine: the option tokens ride the
    # backend's own unions verbatim (never localized)
    for option in (
        '<option value="inhibition">inhibition</option>',
        '<option value="qualification">qualification</option>',
        '<option value="sync">sync</option>',
        '<option value="job">',
        '<option value="demo">',
        '<option value="records">',
    ):
        assert option in region, f"the option token left: {option}"
    assert 'setDdiMode(' in src, "the ddi mode state left the page"
    assert (
        'setNlmeSource(event.target.value as "demo" | "records")' in src
    ), "the nlme source union left the handler"
    assert (
        'setNlmeMode(event.target.value as "job" | "sync")' in src
    ), "the nlme mode union left the handler"
    assert (
        'useState<"inhibition" | "qualification">("inhibition")' in src
    ), "the ddi mode union left the state"

    # the request vocabulary rides the backend's own route shapes
    for request_pin in (
        "pkpdApi.ddi({",
        'mode: "qualification",',
        "includeNetwork: ddiIncludeNetwork,",
        'ki: scalar(ddiKi, "Ki"),',
        'ic50: scalar(ddiIc50, "IC50"),',
        'fm: scalar(ddiFm, "fm"),',
        "pkpdNlmeApi.nlmeFit({",
        "source: nlmeSource,",
        "seed: nlmeSeed,",
        "nSubjects: nlmeSubjects,",
        "iterations: nlmeIterations,",
        "lr: 0.08,",
        "mode: nlmeMode,",
        "pkpdNlmeApi.nlmeDiagnostics({",
        "etas,",
        "omegaVariances: omega,",
        "covariance: null,",
        "iwres,",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the machine report lines stay machine verbatim (the backend's own
    # metric keys and table cells, composed at render time — never
    # localized, never re-frozen)
    for machine_pin in (
        "clast_pred {formatValue(ncaResult.terminal.clast_pred)}",
        "Cmax_ss {formatValue(ssResult.metrics.Cmax_ss)}",
        "ncaResult.terminal.span_low",
        '{ddiResult.classification}',
        '{ddiResult.observed.classification}',
        'ddiResult.ki_source === "chen_prusoff"',
        "{group.perpetrator}",
        "{group.route}",
        "{group.n}",
        "formatValue(group.median_auc_ratio)",
        "diagResult.computed.join(\", \")",
        "`${k} ${formatValue(v)}%`",
        "nlmeBody.fit.theta[key]",
        'placeholder={"1.34',
        'placeholder={"1.29',
        'placeholder={"1\\t0.5\\t2.9\\t320\\t70',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage or a source
    # comment legitimately carries the same phrase)
    for refusal in (
        '"Model diagnostics"',
        '"DDI risk assessment"',
        '"NLME population estimation"',
        '"Assess DDI"',
        '"assess\u2026"',
        '"Run estimation"',
        '"estimating\u2026"',
        '"Compute diagnostics"',
        '"computing\u2026"',
        '"Load the strong-inhibition sample"',
        '"the fit body relay"',
        '"Ki (direct)"',
        '"[I] inhibitor conc"',
        '"fm (fraction metabolized)"',
        '"IC50 (Cheng-Prusoff)"',
        '"substrate conc [S]"',
        '"observed AUC ratio (optional)"',
        "the Guest et al. window anchor",
        "the DDI include-network toggle",
        "include the digoxin P-gp network block",
        "AUC-ratio list (one value per line)",
        "the DDI observed ratio list",
        "the DDI predicted ratio list",
        "the FDA-2020 basic model over the engine's own R",
        "the GMFE scorecard over the pasted ratio pairs",
        "the predicted AUC ratio",
        "CLint multiplier",
        "derived through the engine's Cheng-Prusoff lane",
        "the prediction lands INSIDE the Guest window",
        "the prediction lands OUTSIDE the Guest window",
        "no Guest-window verdict",
        "the qualification scorecard",
        "median AUC ratio",
        "median Cmax ratio",
        "The RNG seed behind the simulated population",
        "pin the random effects tighter",
        "refine the theta/eta estimates",
        "records — one row per observation",
        "cancellation lands between Adam steps",
        "the backend's own verdicts rendered verbatim",
        "tail points — the backend's own fit",
        "not computable without dose/lambda_z",
        "the real simulated spread at one point",
        "the same seed reproduces the same population",
        "the sample: ki 1",
        "run the NCA (stage two)",
        "nothing is invented here",
        "poppk diagnostics over your parameter tables",
        "etas (one row per subject)",
        "omega variances (one per eta column)",
        "IWRES (one list each)",
        "the demo lane answers the ground truth",
        "no fabricated truth",
        "either/or Ki conflict",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    for refusal in (
        "SPAN_LOW",
        "span adequate",
        "steady-state interval (\u03c4",
        "population envelope (",
        "half-lives",
        "job mode",
        "records paste",
        "demo ground truth",
        "a strong inhibitor inside the Guest cone",
        "the grid midpoint",
        "computed: ",
        "\u03b5-shrinkage",
        "\u03b7-shrinkage",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Diagnostics stage region: {refusal}"
        )


def test_the_pkpd_diagnostics_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdDiagnostics`` branch with the
    identical flat key inventory (103 keys); the English values are the
    stage's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (POST
    /api/v1/pkpd/ddi, POST /api/v1/pkpd/nlme/fit, FDA-2020, GMFE,
    Cheng-Prusoff, Ki, [I], fm, IC50, [S], SPAN_LOW, span_half_lives,
    span_low, digoxin P-gp, NCA, AUC, R = 1 + I/Ki, ofv, AIC, BIC,
    eta_ka, eta_cl, eta_v, PRED/IPRED/CWRES, ID, TIME_H, CONC_MG_L,
    DOSE_MG, WEIGHT_KG, theta) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdDiagnostics")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdDiagnostics")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 103

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Model diagnostics"
    assert en_branch["ddiTitle"] == "DDI risk assessment"
    assert en_branch["ddiAssessButton"] == "Assess DDI"
    assert en_branch["ddiAssessingLabel"] == "assessing\u2026"
    assert en_branch["nlmeRunButton"] == "Run estimation"
    assert en_branch["nlmeEstimatingLabel"] == "estimating\u2026"
    assert en_branch["poppkComputeButton"] == "Compute diagnostics"
    assert en_branch["poppkComputingLabel"] == "computing\u2026"
    assert en_branch["terminalFitTemplate"] == (
        "r\u00b2 {0} (adjusted {1}) over {2} tail points — the backend's"
        " own fit, method {3}"
    )
    assert en_branch["spanLowNote"] == (
        "— SPAN_LOW: the tail covers under one half-life (the backend's"
        " own warning, rendered verbatim)"
    )
    assert en_branch["ddiAucLeadTemplate"] == "the predicted AUC ratio {0} — "
    assert en_branch["ddiGmfeTemplate"] == (
        "GMFE {0} · {1} within the 2-fold band · {2} within the Guest"
        " window — the engine's own `qualification_metrics` scorecard"
    )
    assert en_branch["nlmeEtaShrinkageTemplate"] == (
        "\u03b7-shrinkage: eta_ka {0}% · eta_cl {1}% · eta_v {2}% ·"
        " \u03a9 condition number {3}"
    )
    assert en_branch["poppkComputedLead"] == "computed: "
    assert en_branch["poppkEpsilonSuffixTemplate"] == " · \u03b5-shrinkage {0}%"
    assert en_branch["emptyState"] == (
        "run the NCA (stage two), the steady-state lane or the population"
        " simulation — the diagnostics are their own honest outputs,"
        " nothing is invented here."
    )
    assert en_branch["ddiDescription"] == (
        "POST /api/v1/pkpd/ddi — the REAL DDI stack: the inhibition lane"
        " answers the FDA-2020 basic-model AUC ratio 1/(fm/R + 1 - fm)"
        " over the engine's own R = 1 + I/Ki (Ki direct, or derived"
        " through the Cheng-Prusoff triple) with the FDA classification"
        " and — against an optional observed ratio — the Guest et al."
        " window verdict; the qualification lane answers the GMFE"
        " scorecard over the pasted ratio pairs; include-network serves"
        " the real 34-record digoxin P-gp group table. The either/or Ki"
        " conflict and the missing scalars are the route's own honest"
        " 422s."
    )
    assert en_branch["nlmeEmptyState"] == (
        "run the estimation — the demo lane answers the ground truth +"
        " the measured recovery (the pre-registered acceptance), the"
        " paste lane fits your rows with no fabricated truth."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/pkpd/ddi",
        "FDA-2020",
        "GMFE",
        "Cheng-Prusoff",
        "1/(fm/R + 1 - fm)",
        "R = 1 + I/Ki",
        "digoxin P-gp",
        "422",
    ):
        assert token in fa_branch["ddiDescription"], (
            f"the {token} token left the Persian DDI description"
        )
    assert "SPAN_LOW" in fa_branch["spanLowNote"]
    assert "span_half_lives" in fa_branch["description"]
    assert "span_low" in fa_branch["description"]
    assert "NCA" in fa_branch["emptyState"]
    assert "AUC" in fa_branch["ddiAucLeadTemplate"]
    assert "R = 1 + I/Ki" in fa_branch["ddiRLineTemplate"]
    assert "CLint" in fa_branch["ddiRLineTemplate"]
    assert "fluctuation" in fa_branch["ssMetricsTemplate"]
    assert "swing" in fa_branch["ssMetricsTemplate"]
    assert "lambda_z" in fa_branch["rAccumNote"]
    assert "p5" in fa_branch["gridMidpointTemplate"]
    assert "p95" in fa_branch["gridMidpointTemplate"]
    assert "seed" in fa_branch["popSeedTemplate"]
    assert "POST /api/v1/pkpd/nlme/fit" in fa_branch["nlmeDescription"]
    assert "ofv" in fa_branch["nlmeFitHeaderTemplate"]
    assert "AIC" in fa_branch["nlmeFitHeaderTemplate"]
    assert "BIC" in fa_branch["nlmeFitHeaderTemplate"]
    assert "eta_ka" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "eta_cl" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "eta_v" in fa_branch["nlmeEtaShrinkageTemplate"]
    assert "PRED/IPRED/CWRES" in fa_branch["nlmeCountsTemplate"]
    assert "ID, TIME_H, CONC_MG_L, DOSE_MG, WEIGHT_KG" in (
        fa_branch["nlmeRecordsLabel"]
    )
    assert "theta" in fa_branch["nlmeTableHeaderTheta"]
    assert "n" in fa_branch["ddiNetworkHeaderN"]
    assert "min" in fa_branch["ddiNetworkHeaderMin"]
    assert "max" in fa_branch["ddiNetworkHeaderMax"]
    assert "AUC" in fa_branch["ddiNetworkHeaderMedianAuc"]
    assert "Cmax" in fa_branch["ddiNetworkHeaderMedianCmax"]
    assert "etas" in fa_branch["poppkEtasLabel"]
    assert "omega" in fa_branch["poppkOmegaLabel"]
    assert "IWRES" in fa_branch["poppkListsLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_diagnostics_ride_is_pinned() -> None:
    """The PK/PD Diagnostics stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, sample-click, request-payload, machine-
    verdict, network-table, qualification-drive, busy-pair, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so the
    ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpDiagnostics.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine verdicts, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.pkpdDiagnostics.title",
        "en.pkpdDiagnostics.emptyState",
        "en.pkpdDiagnostics.ddiModeAria",
        "en.pkpdDiagnostics.ddiSampleButton",
        "en.pkpdDiagnostics.ddiAssessButton",
        "en.pkpdDiagnostics.ddiRLineTemplate",
        "en.pkpdDiagnostics.ddiGuestWindowTemplate",
        "en.pkpdDiagnostics.ddiNetworkLeadTemplate",
        "en.pkpdDiagnostics.ddiScorecardTemplate",
        "en.pkpdDiagnostics.ddiGmfeTemplate",
        "en.pkpdDiagnostics.ddiAssessingLabel",
        "en.pkpdDiagnostics.nlmeRunButton",
        "en.pkpdDiagnostics.nlmeFitHeaderTemplate",
        "en.pkpdDiagnostics.nlmeEtaShrinkageTemplate",
        "en.pkpdDiagnostics.nlmeCountsTemplate",
        "en.pkpdDiagnostics.poppkComputeButton",
        "en.pkpdDiagnostics.poppkComputingLabel",
        "en.pkpdDiagnostics.poppkComputedLead",
        "en.pkpdDiagnostics.poppkEtaSuffixTemplate",
        "en.pkpdDiagnostics.poppkEpsilonSuffixTemplate",
        "fa.pkpdDiagnostics.title",
        "fa.pkpdDiagnostics.ddiModeAria",
        "fa.pkpdDiagnostics.ddiAssessButton",
        "fa.pkpdDiagnostics.emptyState",
        "fa.pkpdDiagnostics.ddiGuestWindowTemplate",
        "Object.keys(fa.pkpdDiagnostics)",
        "inhibition",
        "qualification",
        "sync",
        "strong inhibitor",
        "amiodarone",
        "clarithromycin",
        "eta_ka 22.5000%",
        "tka",
        "0.1400",
        "observedRatio: 11,",
        "omegaVariances: [0.01, 0.02],",
        "lr: 0.08,",
        "ddi verdict failed: engine offline",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u0631\u0632\u06cc\u0627\u0628\u06cc\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.diagnostics.label",
        "6 · Diagnostics",
        "renderAndOpen",
        "gotoDiagnostics",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

"""r556 — the Bacteriology & AMR Genomics stage lane guards (the
``amrGenomics`` branch, the twin, and the ride). Staged by the
batch-C wave-1 authoring agent for the main session to land; expects
the main file's existing ``_read`` / ``_ts_branch`` / ``SRC`` /
``I18N`` / ``FRONTEND`` helpers to be in scope — reused, never
redefined."""

AMR_PAGE = SRC / "features" / "bacteriology" / "BacteriologyPage.tsx"


def _amr_genomics_stage_region(src: str) -> str:
    """The Genomics stage's own slice of the Bacteriology page — from
    the stage function's gate to the Epidemiology stage's gate (the
    region carries the genome upload lane and the shared figure-lane
    machinery inside it)."""
    start = src.find("function GenomicsStage()")
    assert start != -1, "the genomics stage gate left the page"
    end = src.find("function EpidemiologyStage()", start)
    assert end != -1, "the epidemiology stage gate left the page"
    return src[start:end]


def test_the_amr_genomics_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its Genomics stage — the AMR
    genomics import card (the title, the description, the format
    label with the two tool option labels, the tool-output label,
    the import pair with its busy label and isolate-carrying
    template, the not-assessed lead, the gene-calls/discordance
    tables), the genome assembly upload lane (the title/description,
    the no-isolates note, the demo loader pair, the isolate/file
    labels with the select's empty option, the upload pair, the
    duplicate banner, the three provenance/summary/records tables),
    and the two figure cards the stage carries (their call-site
    titles/descriptions/seed labels plus the shared figure card's
    family/format/title labels, render/seed/download pairs, seeded
    note, artifact line, route note, and per-family display labels +
    honesty captions) — through the ``amrGenomics`` branch while
    every machine VALUE (the AMRFinderPlus/ResFinder format tokens,
    the demo isolate id, the gene symbols and resistance classes, the
    tool version, the not-assessed reason, the discordance rows, the
    isolate ids + tax ids, the sha256/parser/uploaded-at values, the
    counts and record details, the stats headline, the digest
    statuses, and the POST /api/v1/amr/figures/{family} route
    tokens) stays machine — a re-frozen English literal in the region
    is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrGenomics" in src
    assert "genomicsStrings" in src, "the lane var left the region top"
    region = _amr_genomics_stage_region(src)

    # the lookup render sites — one pin per key of the branch (89)
    for pin in (
        "genomicsStrings.importTitle",
        "genomicsStrings.importDescription",
        "genomicsStrings.formatLabel",
        "genomicsStrings.formatAmrfinderOption",
        "genomicsStrings.formatResfinderOption",
        "genomicsStrings.toolOutputLabel",
        "genomicsStrings.importButtonTemplate",
        "genomicsStrings.importingLabel",
        "genomicsStrings.notAssessedTemplate",
        "genomicsStrings.geneCallsCaption",
        "genomicsStrings.geneHeader",
        "genomicsStrings.classHeader",
        "genomicsStrings.geneCallsEmpty",
        "genomicsStrings.discordanceCaption",
        "genomicsStrings.antimicrobialHeader",
        "genomicsStrings.phenotypeHeader",
        "genomicsStrings.genotypeHeader",
        "genomicsStrings.discordanceHeader",
        "genomicsStrings.discordanceEmpty",
        "genomicsStrings.uploadTitle",
        "genomicsStrings.uploadDescription",
        "genomicsStrings.noIsolatesNote",
        "genomicsStrings.loadingLabel",
        "genomicsStrings.loadDemoButton",
        "genomicsStrings.isolateLabel",
        "genomicsStrings.selectIsolateOption",
        "genomicsStrings.assemblyFileLabel",
        "genomicsStrings.uploadingLabel",
        "genomicsStrings.uploadButton",
        "genomicsStrings.duplicateFlaggedTemplate",
        "genomicsStrings.provenanceCaption",
        "genomicsStrings.fieldHeader",
        "genomicsStrings.valueHeader",
        "genomicsStrings.uploadIdLabel",
        "genomicsStrings.fileRowLabel",
        "genomicsStrings.sizeRowLabel",
        "genomicsStrings.shaRowLabel",
        "genomicsStrings.parserRowLabel",
        "genomicsStrings.uploadedAtLabel",
        "genomicsStrings.originalRetainedLabel",
        "genomicsStrings.retainedYes",
        "genomicsStrings.retainedNo",
        "genomicsStrings.bytesTemplate",
        "genomicsStrings.summaryCaption",
        "genomicsStrings.metricHeader",
        "genomicsStrings.recordsLabel",
        "genomicsStrings.totalLengthLabel",
        "genomicsStrings.bpTemplate",
        "genomicsStrings.n50Label",
        "genomicsStrings.gcLabel",
        "genomicsStrings.ambiguousFractionLabel",
        "genomicsStrings.recordsTruncatedCaption",
        "genomicsStrings.recordHeader",
        "genomicsStrings.lengthBpHeader",
        "genomicsStrings.gcPercentHeader",
        "genomicsStrings.ambiguousHeader",
        "genomicsStrings.accessionHeader",
        "genomicsStrings.qcTitle",
        "genomicsStrings.qcDescription",
        "genomicsStrings.qcSeedLabel",
        "genomicsStrings.concordanceTitle",
        "genomicsStrings.concordanceDescription",
        "genomicsStrings.concordanceSeedLabel",
        "genomicsStrings.figureFamilyLabel",
        "genomicsStrings.titleLabel",
        "genomicsStrings.titlePlaceholder",
        "genomicsStrings.renderButton",
        "genomicsStrings.renderingLabel",
        "genomicsStrings.seedingLabel",
        "genomicsStrings.seededNote",
        "genomicsStrings.downloadButton",
        "genomicsStrings.artifactLineTemplate",
        "genomicsStrings.routeNoteTemplate",
        "genomicsStrings.familyLabelAstHeatmap",
        "genomicsStrings.familyLabelMicDistribution",
        "genomicsStrings.familyLabelAntibiogramStacked",
        "genomicsStrings.familyLabelResistancePrevalence",
        "genomicsStrings.familyLabelSurveillanceTrend",
        "genomicsStrings.familyLabelGenomeQc",
        "genomicsStrings.familyLabelAmrMlRoc",
        "genomicsStrings.familyLabelGenePhenotypeConcordance",
        "genomicsStrings.familyCaptionAstHeatmap",
        "genomicsStrings.familyCaptionMicDistribution",
        "genomicsStrings.familyCaptionAntibiogramStacked",
        "genomicsStrings.familyCaptionResistancePrevalence",
        "genomicsStrings.familyCaptionSurveillanceTrend",
        "genomicsStrings.familyCaptionGenomeQc",
        "genomicsStrings.familyCaptionAmrMlRoc",
        "genomicsStrings.familyCaptionGenePhenotypeConcordance",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the format tokens ride the
    # backend's own genomics-import vocabulary verbatim
    for token in (
        'value="amrfinder_tsv"',
        'value="resfinder_json"',
    ):
        assert token in region, f"the format token left: {token}"
    # the genome-upload accept list + the figure formats ride the
    # backend's own file vocabulary verbatim
    assert 'const GENOME_UPLOAD_ACCEPT = ".fasta,.fa,.fna,.gbk,.gb,.gbff";' in region
    assert 'const AMR_FIGURE_FORMATS = ["PNG", "SVG", "TIFF", "JPEG"] as const;' in region

    # the request vocabulary rides the backend's own shapes — the
    # import lane (the machine isolate id), the upload lane, the
    # figure route (the family token + format + surveillance rows)
    for request_pin in (
        'isolate_id: "ISO-000002"',
        "uploadGenome(isolateId, file)",
        "uploadGenome(first.isolate_id, file)",
        ".amrFigure(family, {",
        "surveillanceRows: rows ?? undefined",
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the report echoes, the option compositions, the provenance and
    # summary machine values stay machine (composed at render time
    # from the payloads, never frozen)
    for machine_pin in (
        "{iso.isolate_id} (tax {iso.tax_id})",
        "result.sha256.slice(0, 16) + \"…\"",
        "result.uploaded_at",
        "result.parser_version",
        "result.summary.records.toLocaleString()",
        "result.summary.total_bp.toLocaleString()",
        "result.summary.n50_bp.toLocaleString()",
        "result.summary.gc_percent.toFixed(2)",
        "result.summary.ambiguous_fraction * 100",
        "r.length_bp.toLocaleString()",
        "r.accession || \"—\"",
        "amrFigureHeadline(family, figure.meta)",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the stats-companion headline composer stays a machine
    # page-local literal (the MEASURED report rule) and the
    # handler-composed digest statuses stay machine
    for chart_pin in (
        "function amrFigureHeadline(",
        "NO_BREAKPOINT",
        "digest verified: ",
        "DIGEST MISMATCH \u2014 the downloaded bytes differ from the route's promise",
        "the route's X-Artifact-SHA256 was received",
        "the demo cohort registered no isolates",
        "the surveillance-trend family needs the imported surveillance records",
    ):
        assert chart_pin in region, f"the chart/composer pin left: {chart_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase)
    for refusal in (
        '"AMR genomics import"',
        "Paste an AMRFinderPlus result table",
        "Genotype calls are separate evidence",
        "stays OPEN for expert review",
        '"Tool output"',
        "Import against ISO-000002",
        '"Imported gene calls"',
        '"No gene calls parsed."',
        "Genotype\u2013phenotype discordance (open, never auto-resolved)",
        '"No discordance in the current evidence set."',
        '"Genome assembly upload (FASTA / GenBank)"',
        "Upload a real genome-assembly file for a selected isolate",
        "FASTQ is honestly refused",
        "No isolates registered in this session yet",
        '"Load the demo cohort (synthetic)"',
        '"Upload genome assembly"',
        "Duplicate flagged \u2014 identical to upload",
        "Both records are retained, nothing",
        '"Upload provenance"',
        '"Parsed assembly summary (normalized representation)"',
        '"Genome assembly QC figure"',
        "No uploads yet answers with the honest 422",
        '"Upload the demo synthetic assembly (first demo isolate)"',
        '"Gene\u2013phenotype concordance figure"',
        "the session concordance with its Wilson 95% CI",
        "the honest 422 \u2014 no fabricated panel",
        '"Import the demo AMRFinder panel (first demo isolate)"',
        '"Figure family"',
        '"Title (optional)"',
        "the engine's default title",
        '"Render figure"',
        "Seeded into this session",
        "appends its records again",
        "sha256 {figure.sha256.slice(0, 16)}",
        '"AST S/I/R heatmap"',
        '"MIC distribution"',
        '"Antibiogram (stacked)"',
        '"Resistance prevalence"',
        '"Surveillance trend"',
        '"Genome QC"',
        '"AMR ML ROC / PR"',
        '"Gene\u2013phenotype concordance"',
        "NO_BREAKPOINT drawn, never imputed",
        "exact and censored reports kept apart",
        "the stacked susceptible / increased-exposure / resistant antibiogram",
        "proportions among tested cells only",
        "no incidence derived",
        "never a fabricated curve from the aggregate AUROC",
        "expert-review candidates, never auto-resolved",
        "single-sided isolates stated, never dropped",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the busy labels, the small header/row labels),
    # plus the two code-shaped refusals the part26 R20/R22 comments
    # dodge legitimately (the bare route path and the bare caption
    # phrase live in those comments — the moved literals carry their
    # code shapes: the em-dash suffix and the parentheses)
    for refusal in (
        '"Importing\u2026"',
        '"Loading\u2026"',
        '"Uploading\u2026"',
        '"Rendering\u2026"',
        '"Seeding\u2026"',
        '"Format"',
        '"Isolate"',
        '"Select an isolate\u2026"',
        '"Gene"',
        '"Class"',
        '"Antimicrobial"',
        '"Phenotype"',
        '"Genotype"',
        '"Discordance"',
        '"Field"',
        '"Value"',
        '"Metric"',
        '"Records"',
        '"First 50 records"',
        '"N50"',
        '"Total length"',
        '"GC (unambiguous bases)"',
        '"Ambiguous fraction"',
        '"Record"',
        '"Length (bp)"',
        '"GC %"',
        '"Ambiguous"',
        '"Accession"',
        '"Upload id"',
        '"File"',
        '"Size"',
        '"sha256"',
        '"Parser"',
        '"Uploaded at"',
        '"Original retained"',
        "yes (immutable)",
        "NOT ASSESSED \u2014",
        "                Download\n",
        "POST /api/v1/amr/figures/{family} \u2014",
        "(every retained record drawn)",
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_genomics_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrGenomics`` branch with the
    identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    a real translation with the machine tokens (AMRFinderPlus,
    ResFinder, AST, OPEN, FASTA/FA/FNA, GenBank/GBK/GBFF, FASTQ,
    sha256, N50, GC, bp, 422, Wilson 95% CI, genome-qc,
    gene-phenotype-concordance, POST /api/v1/amr/figures/,
    viz/amr_plots.py) kept Latin inside the Persian prose — except
    the ``notAssessedTemplate`` machine status lead, kept verbatim
    Latin in BOTH locales (an honest exemption, not a translation
    miss)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrGenomics")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrGenomics")

    # the flat parser's letter-only key pattern drops the one
    # digit-keyed value (n50Label) — 88 letter-keyed entries stand,
    # identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 88

    # the digit-keyed value the flat parser drops: the EN raw line
    # pinned verbatim; the FA key present with the Latin N50 token
    # inside the Persian prose
    assert '    n50Label: "N50",' in _read(I18N / "en.ts")
    assert '    n50Label: "شاخصِ N50",' in _read(I18N / "fa.ts")

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["importTitle"] == "AMR genomics import"
    assert en_branch["importButtonTemplate"] == "Import against {0} (demo cohort)"
    assert en_branch["importingLabel"] == "Importing…"
    assert en_branch["uploadTitle"] == "Genome assembly upload (FASTA / GenBank)"
    assert en_branch["noIsolatesNote"] == (
        "No isolates registered in this session yet — the upload lane "
        "links every file to a selected isolate."
    )
    assert en_branch["duplicateFlaggedTemplate"] == (
        "Duplicate flagged — identical to upload {0} for the same "
        "isolate. Both records are retained, nothing was merged."
    )
    assert en_branch["bpTemplate"] == "{0} bp"
    assert en_branch["bytesTemplate"] == "{0} bytes"
    assert en_branch["artifactLineTemplate"] == (
        "{0} · {1} B · sha256 {2}… · artifact {3}"
    )
    assert en_branch["routeNoteTemplate"] == (
        "POST /api/v1/amr/figures/{0} — the REAL viz/amr_plots.py "
        "engine, the shared four-format export stack; the artifact "
        "download is digest-verified. {1}."
    )
    assert en_branch["concordanceDescription"] == (
        "The gene-phenotype-concordance family joins this session's "
        "imported gene-call sets (their resistance classes) to the "
        "called AST interpretations through the import lane's coarse "
        "class matching — concordant and discordant pairs per "
        "isolate, the session concordance with its Wilson 95% CI, "
        "and every single-sided isolate stated, never dropped. "
        "Available only when at least one isolate carries BOTH an "
        "imported gene-call set and a called interpretation; "
        "anything else answers with the honest 422 — no fabricated "
        "panel."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("AMRFinderPlus", "ResFinder", "AST", "OPEN"):
        assert token in fa_branch["importDescription"], (
            f"the {token} token left the Persian import description"
        )
    for token in ("FASTA/FA/FNA", "GenBank/GBK/GBFF", "sha256", "FASTQ"):
        assert token in fa_branch["uploadDescription"], (
            f"the {token} token left the Persian upload description"
        )
    for token in ("genome-qc", "N50", "GC", "422"):
        assert token in fa_branch["qcDescription"], (
            f"the {token} token left the Persian QC description"
        )
    assert "gene-phenotype-concordance" in fa_branch["concordanceDescription"]
    assert "Wilson 95% CI" in fa_branch["concordanceDescription"]
    assert "POST /api/v1/amr/figures/" in fa_branch["routeNoteTemplate"]
    assert "viz/amr_plots.py" in fa_branch["routeNoteTemplate"]

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters; the notAssessedTemplate machine lead
    # is exempt — it is the status token itself, identical in both
    # locales)
    for key, value in fa_branch.items():
        if key == "notAssessedTemplate":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    assert en_branch["notAssessedTemplate"] == fa_branch["notAssessedTemplate"]
    assert fa_branch["notAssessedTemplate"] == "NOT ASSESSED — {0}"


def test_the_amr_genomics_ride_is_pinned() -> None:
    """The Genomics stage lane's vitest twin carries the
    frozen-anchor, idle-state, import-drive, busy-label,
    upload-round-trip, duplicate-banner, error-path, figure
    round-trip, seed-drive, runtime-switch, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrGenomics.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine reports, the route note,
    # the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrGenomics.importTitle",
        "en.amrGenomics.importButtonTemplate",
        "en.amrGenomics.importingLabel",
        "en.amrGenomics.notAssessedTemplate",
        "en.amrGenomics.noIsolatesNote",
        "en.amrGenomics.duplicateFlaggedTemplate",
        "en.amrGenomics.bpTemplate",
        "en.amrGenomics.bytesTemplate",
        "en.amrGenomics.artifactLineTemplate",
        "en.amrGenomics.routeNoteTemplate",
        "en.amrGenomics.concordanceDescription",
        "fa.amrGenomics.importTitle",
        "fa.amrGenomics.importButtonTemplate",
        "fa.amrGenomics.uploadButton",
        "fa.amrGenomics.bpTemplate",
        "fa.amrGenomics.noIsolatesNote",
        "Object.keys(fa.amrGenomics)",
        "stageVocabulary",
        "amrfinder_tsv",
        "resfinder_json",
        "ISO-000002",
        "ISO-000001",
        "blaTEM-1",
        "BETA-LACTAM",
        "GU-000001",
        "Escherichia coli (tax 562)",
        "amr-genome-qc.png",
        "genome-qc",
        "2 uploads",
        "digest verified: ab12cd34ef56ab12…",
        "FASTQ is NOT accepted",
        "در حالِ درون‌ریزی…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r559 — the Visualization page-body's Variables stage lane,
# the thirty-rounds firing continuing): the configuration card, the stat
# family's six §6.4 kind notes, the scalar labels with their schema-anchored
# explanations, the interactive/express labels, the four title labels, the
# template label, the x/y log toggles, the table filename label, the report
# title/subtitle/theme templates with the section toggles and the mode pair,
# and the registered-dataset column bridge card (the ``vizVariables`` branch)
# — the machine VALUE (the chart kind vocabulary, the column names from the
# backend, the request keys, the backend's own route paths, the
# handler-composed bridge notes, the SuggestedValueInput's own tails) stays
# machine page-local.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there (reused, never
# redefined).

VIZ_PAGE = SRC / "features" / "visualization" / "VisualizationPage.tsx"


def _viz_variables_stage_region(src: str) -> str:
    """The stage-gated region of the Variables lane: from the
    ``stage === "variables"`` gate to the next stage gate
    (``stage === "generate"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage
    could legitimately carry — the family notes' own prose, the
    stage-1 paste-lane counters — stay out of scope)."""
    start = src.find('stage === "variables"')
    assert start != -1, "the variables stage gate left the page"
    end = src.find('stage === "generate"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_variables_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its Variables stage — the
    configuration card's title and description, the stat family's six
    §6.4 kind notes, the bins/whis/n_boot/seed/color scalar labels with
    their schema-anchored explanations, the interactive lane's source
    pair with its traces field and the express dataset/kind/column
    labels with the empty option, the four title labels, the template
    label, the x/y log toggles, the table filename label, the report
    title/subtitle/theme templates with the three section toggles and
    the two mode labels, and the registered-dataset column bridge card
    (title, description, the two aria labels, the two empty options,
    the three-slot option template, the empty state, the pull pair with
    its busy label, and the 500-row cap note) — through the
    ``vizVariables`` branch while every machine VALUE (the chart kind
    vocabulary, the column names from the backend, the request keys,
    the backend's own route paths, the handler-composed bridge notes,
    the SuggestedValueInput's own tails) stays machine — a re-frozen
    English literal in the stage is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizVariables" in src
    assert "variableStrings" in src, "the lane var left the page top"
    region = _viz_variables_stage_region(src)

    # the lookup render sites — one pin per key of the branch (53):
    # the 47 render-site lookups sit inside the stage region, and the
    # six §6.4 kind-note lookups sit in the component-top
    # machine-keyed record the region renders through
    for pin in (
        "variableStrings.configTitle",
        "variableStrings.configDescription",
        "variableStrings.statBinsLabel",
        "variableStrings.statBinsExplanation",
        "variableStrings.statWhisLabel",
        "variableStrings.statWhisExplanation",
        "variableStrings.statBootLabel",
        "variableStrings.statBootExplanation",
        "variableStrings.statSeedLabel",
        "variableStrings.statSeedExplanation",
        "variableStrings.statColorLabel",
        "variableStrings.statColorExplanation",
        "variableStrings.interactiveTracesOption",
        "variableStrings.interactiveExpressOption",
        "variableStrings.interactiveTracesFieldLabel",
        "variableStrings.expressDatasetLabel",
        "variableStrings.expressDatasetEmptyOption",
        "variableStrings.expressXColumnLabel",
        "variableStrings.expressYColumnLabel",
        "variableStrings.expressColorColumnLabel",
        "variableStrings.interactiveHtmlTitleLabel",
        "variableStrings.interactiveLayoutTitleLabel",
        "variableStrings.interactiveXTitleLabel",
        "variableStrings.interactiveYTitleLabel",
        "variableStrings.interactiveTemplateLabel",
        "variableStrings.interactiveXLogLabel",
        "variableStrings.interactiveYLogLabel",
        "variableStrings.tableFilenameLabel",
        "variableStrings.reportTitleLabel",
        "variableStrings.reportSubtitleLabel",
        "variableStrings.reportThemeLabelTemplate",
        "variableStrings.reportMetricsToggle",
        "variableStrings.reportTablesToggle",
        "variableStrings.reportStatToggle",
        "variableStrings.reportModeJobLabel",
        "variableStrings.reportModeSyncLabel",
        "variableStrings.bridgeTitle",
        "variableStrings.bridgeDescription",
        "variableStrings.bridgeDatasetAriaLabel",
        "variableStrings.bridgeDatasetEmptyOption",
        "variableStrings.bridgeDatasetOptionTemplate",
        "variableStrings.bridgeColumnAriaLabel",
        "variableStrings.bridgeColumnEmptyOption",
        "variableStrings.bridgeEmptyState",
        "variableStrings.bridgePullButton",
        "variableStrings.bridgePullingLabel",
        "variableStrings.bridgeCapNote",
    ):
        assert pin in region, f"the lane lookup left the variables stage: {pin}"

    # the six §6.4 notes ride a machine-keyed record at the component
    # top (the kind vocabulary stays the StatRequest union, never a
    # dictionary key by itself — the record's lookups sit at the
    # component top, next to the binding); the module-level English
    # notes map is gone for good
    for pin in (
        "variableStrings.statKindNoteBox",
        "variableStrings.statKindNoteHistogram",
        "variableStrings.statKindNoteEcdf",
        "variableStrings.statKindNoteRegression",
        "variableStrings.statKindNoteClustermap",
        "variableStrings.statKindNotePairgrid",
    ):
        assert pin in src, f"the kind-note lookup left the page top: {pin}"
    assert "const statKindNotes: Record<StatKind, string> = {" in src, (
        "the machine-keyed notes record left the component top"
    )
    assert "statKindNotes[statKind]" in region, (
        "the region render left the notes record"
    )
    assert "const STAT_KIND_NOTES" not in src, (
        "the module-level English notes map re-froze"
    )

    # the machine VALUE stays machine — the chart kind vocabulary rides
    # the backend's own StatRequest/express_figure unions verbatim
    for vocab in (
        '"box", "histogram", "ecdf", "regression",',
        '"clustermap", "pairgrid",',
        '(["scatter", "line", "bar", "histogram"] as const)',
        '(["PNG", "SVG"] as const)',
        '(["csv", "tsv", "xlsx", "md", "json", "html"] as const)',
        '(["plotly", "plotly_white", "ggplot2", "seaborn"] as const)',
        '(["job", "sync"] as const)',
    ):
        assert vocab in region, f"the machine vocabulary left the stage: {vocab}"
    # the backend's own column names ride the bridge option verbatim
    assert "{bridgeDataset.columns.map((column) => (" in region
    assert "catalog?.report_themes.join(\" / \") ?? \"auto\"" in region

    # the request vocabulary rides the backend's own StatRequest shape
    # (the generate-stage handlers — the shared scalar state this lane
    # edits) and the bridge's pull rides the bounded column() lane
    for request_pin in (
        'bins: statBins === "auto" ? "auto" : Number(statBins),',
        "whis: statWhis,",
        "seed: statSeed,",
        'color: statColor.trim() === "" ? null : statColor,',
        "format: statFormat,",
        "await datasetsApi.column(",
        "numericCell(value, index, bridgeColumn)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    # the handler-composed bridge note stays machine (the bounded view
    # never masquerades as the whole column)
    assert "the column bridge is bounded at 500 rows" in src

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "The configuration",
        "The scalar fields carry the route",
        "Tukey five-number summary",
        "Counts the values into bins to expose",
        "Plots the fraction of values below each point",
        "Ordinary-least-squares line over the (x, y) pairs",
        "Hierarchically clusters the matrix rows",
        "All pairwise scatter panels across the descriptor columns",
        "Histogram bin count",
        "Box-kind Tukey fences",
        "Resample count behind the regression kind",
        "Fixes the bootstrap",
        "A matplotlib color for the figure elements",
        "pasted traces (scatter / bar / heatmap)",
        "express over a registered dataset",
        "the engine validates each",
        "Registered dataset column bridge",
        "A registered dataset's own numeric column",
        "No datasets registered yet",
        "import one in the Datasets workspace to plot its columns",
        "Managed job (default)",
        "the column rides the bounded bridge",
        '"bins (auto or int)"',
        '"whis (whisker span)"',
        '"n_boot (bootstrap replicates)"',
        '"the registered dataset"',
        '"the dataset column"',
        '"select a registered dataset…"',
        '"select the column…"',
        '"— pick a registered dataset —"',
        '"html page title"',
        '"layout title"',
        '"x title"',
        '"y title"',
        '"template"',
        '"dataset"',
        '"x column"',
        '"y column"',
        '"color column (optional)"',
        '"x log"',
        '"y log"',
        '"color (optional)"',
        '"seed"',
        '"filename"',
        '"title"',
        '"subtitle (optional)"',
        '"stat figure"',
        '"metrics (from the last stat run)"',
        '"tables (the pasted series + values)"',
        '"theme ({0})"',
        '"Pull column"',
        '"Pulling column…"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the option template's rows/columns counts;
    # the family notes' own prose carries "stat figure" unquoted)
    for refusal in (
        "{0} · {1} rows · {2} columns",
        "stat figure",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the variables stage region: {refusal!r}"
        )


def test_the_viz_variables_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizVariables`` branch with the
    identical flat key inventory (53 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX entities normalized
    to the rendered characters — the frozen anchors); the Persian is
    a real translation with the machine tokens (StatRequest, bins,
    auto, numpy, Freedman–Diaconis, Sturges, whis·IQR, n_boot,
    regression, heatmap, matplotlib, traces, JSON, hovertext, x, y,
    color, html, seed, metrics, tables, stat, column(), VIZ-1, 422,
    500, Datasets) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "vizVariables")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizVariables")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 53

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["configTitle"] == "The configuration"
    assert en_branch["statBinsLabel"] == "bins (auto or int)"
    assert en_branch["statWhisLabel"] == "whis (whisker span)"
    assert en_branch["statKindNoteBox"] == (
        "Tukey five-number summary of one variable — median, hinges and"
        " whisker fences at q1/q3 ± whis·IQR; points beyond the fences"
        " are the outliers."
    )
    assert en_branch["interactiveTracesOption"] == (
        "pasted traces (scatter / bar / heatmap)"
    )
    assert en_branch["reportThemeLabelTemplate"] == "theme ({0})"
    assert en_branch["reportModeJobLabel"] == "Managed job (default)"
    assert en_branch["reportModeSyncLabel"] == "Synchronous"
    assert en_branch["bridgeTitle"] == "Registered dataset column bridge"
    assert en_branch["bridgeDatasetOptionTemplate"] == (
        "{0} · {1} rows · {2} columns"
    )
    assert en_branch["bridgePullButton"] == "Pull column"
    assert en_branch["bridgePullingLabel"] == "Pulling column…"
    assert en_branch["statBinsExplanation"] == (
        'Histogram bin count — an integer fixes the width; "auto" uses'
        " numpy's max(Freedman–Diaconis, Sturges) rule."
    )
    assert en_branch["bridgeEmptyState"] == (
        "No datasets registered yet — import one in the Datasets"
        " workspace to plot its columns."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("bins", "auto", "numpy", "Freedman–Diaconis", "Sturges"):
        assert token in fa_branch["statBinsExplanation"], (
            f"the {token} token left the Persian bins explanation"
        )
    assert "StatRequest" in fa_branch["configDescription"]
    assert "whis" in fa_branch["statWhisExplanation"]
    assert "whis·IQR" in fa_branch["statKindNoteBox"]
    assert "q1/q3" in fa_branch["statKindNoteBox"]
    assert "n_boot" in fa_branch["statBootExplanation"]
    assert "regression" in fa_branch["statBootExplanation"]
    assert "matplotlib" in fa_branch["statColorExplanation"]
    assert "heatmap" in fa_branch["statKindNoteClustermap"]
    assert "JSON" in fa_branch["interactiveTracesFieldLabel"]
    assert "hovertext" in fa_branch["interactiveTracesFieldLabel"]
    assert "column()" in fa_branch["bridgeDescription"]
    assert "VIZ-1" in fa_branch["bridgeDescription"]
    assert "422" in fa_branch["bridgeDescription"]
    assert "500" in fa_branch["bridgeCapNote"]
    assert "Datasets" in fa_branch["bridgeEmptyState"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_variables_ride_is_pinned() -> None:
    """The Visualization Variables stage lane's vitest twin carries the
    frozen-anchor, kind-click-drive, family-branch, busy-label,
    request-payload, machine-note, runtime-switch, Persian-from-start,
    and data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizVariables.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine vocabularies, the busy pair, the request pin, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.vizVariables.configTitle",
        "en.vizVariables.configDescription",
        "en.vizVariables.statKindNoteHistogram",
        "en.vizVariables.statKindNoteEcdf",
        "en.vizVariables.statWhisLabel",
        "en.vizVariables.interactiveTracesOption",
        "en.vizVariables.reportThemeLabelTemplate",
        "en.vizVariables.bridgeDatasetOptionTemplate",
        "en.vizVariables.bridgePullButton",
        "en.vizVariables.bridgeEmptyState",
        "fa.vizVariables.configTitle",
        "fa.vizVariables.statKindNoteEcdf",
        "fa.vizVariables.bridgePullingLabel",
        "Object.keys(fa.vizVariables)",
        "fmtN",
        "clustermap",
        "pairgrid",
        "plotly_white",
        "seaborn",
        "ds-solubility",
        "the column bridge is bounded at 500 rows",
        "در حالِ کشیدنِ ستون…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.variables.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# part27 Phase 6 (r544 — the thirty-rounds firing continuing, the
# Docking page-body's Define Binding Site/Grid stage lane guards):
# the ``dockingBindingSiteGrid`` branch, the twin, and the ride.
# Staged for tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND already exist there (reused,
# never redefined). The lane's own constants are defined fresh here
# (no other guard has claimed them yet).

DOCKING_PAGE = SRC / "features" / "docking" / "DockingPage.tsx"
DOCKING_CLIENT = SRC / "services" / "docking" / "client.ts"
DOCKING_GRIDSITE = SRC / "services" / "docking" / "gridSite.ts"


def _binding_site_region(src: str) -> str:
    """The Define Binding Site/Grid stage region — from its stage gate
    to the engine stage's gate (the biggest single region on the
    page); region-scoped refusals fail exactly when a literal returns
    to THIS stage's region (the neighboring stages' own copies are
    untouched until their own lanes land)."""
    start = src.index('{stage === "binding-site-grid"')
    end = src.index('{stage === "engine"')
    return src[start:end]


def test_the_docking_binding_site_grid_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Define Binding Site/Grid stage —
    the manual grid box card's title + description, the six axis
    fields' label/explanation templates, the grid provenance readout's
    lead, the DOCKSTRING target box card (title, description, search
    placeholder, table headers, the catalog's loading/failed/no-match
    empty states, the fetching note, the filled-grid template), the
    auto-grid card (title + description, the three source-input labels
    with the ligand placeholder, the margin/scan-step/max-pockets
    fields, the preview pair with its busy label, the needs-receptor
    note, the ambiguity and no-candidates templates, the apply pair
    with its aria template, the candidate dl terms, and the notes
    summary) — through the ``dockingBindingSiteGrid`` branch while
    every machine VALUE (the GRID_SITE_METHODS engine/grid vocabulary,
    the six numbers + suggestions + units, the DOCKSTRING rows and
    the six-key config text, the provenance state, the
    coverage/confidence numbers, the honesty notes, the request keys,
    the backend's own route paths) stays machine — a re-frozen
    English literal in the binding-site stage region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _binding_site_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingBindingSiteGrid" in src
    assert "bindingSiteStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (48)
    for pin in (
        "bindingSiteStrings.manualBoxTitle",
        "bindingSiteStrings.manualBoxDescription",
        "bindingSiteStrings.centerAxisLabelTemplate",
        "bindingSiteStrings.centerAxisExplanationTemplate",
        "bindingSiteStrings.sizeAxisLabelTemplate",
        "bindingSiteStrings.sizeAxisExplanationTemplate",
        "bindingSiteStrings.provenanceLead",
        "bindingSiteStrings.dockstringTitle",
        "bindingSiteStrings.dockstringDescription",
        "bindingSiteStrings.targetSearchPlaceholder",
        "bindingSiteStrings.targetHeader",
        "bindingSiteStrings.targetCenterHeader",
        "bindingSiteStrings.targetSizeHeader",
        "bindingSiteStrings.targetCatalogLoading",
        "bindingSiteStrings.targetCatalogFailed",
        "bindingSiteStrings.targetNoMatch",
        "bindingSiteStrings.targetFetchingBox",
        "bindingSiteStrings.targetFilledTemplate",
        "bindingSiteStrings.autoGridTitle",
        "bindingSiteStrings.autoGridDescription",
        "bindingSiteStrings.referenceLigandLabel",
        "bindingSiteStrings.referenceLigandPlaceholder",
        "bindingSiteStrings.ligandCoordinatesLabel",
        "bindingSiteStrings.siteResiduesLabel",
        "bindingSiteStrings.marginLabel",
        "bindingSiteStrings.marginExplanation",
        "bindingSiteStrings.scanStepLabel",
        "bindingSiteStrings.scanStepExplanation",
        "bindingSiteStrings.maxPocketsLabel",
        "bindingSiteStrings.maxPocketsExplanation",
        "bindingSiteStrings.previewButton",
        "bindingSiteStrings.detectingLabel",
        "bindingSiteStrings.needsReceptorNote",
        "bindingSiteStrings.ambiguityNoteTemplate",
        "bindingSiteStrings.noCandidatesTemplate",
        "bindingSiteStrings.applyButton",
        "bindingSiteStrings.appliedButton",
        "bindingSiteStrings.applyAriaTemplate",
        "bindingSiteStrings.candidateCenterTerm",
        "bindingSiteStrings.candidateSizeTerm",
        "bindingSiteStrings.candidateMarginTerm",
        "bindingSiteStrings.candidateChainTerm",
        "bindingSiteStrings.candidateConfidenceTerm",
        "bindingSiteStrings.candidateAtomsInBoxTerm",
        "bindingSiteStrings.candidateLiningResiduesTerm",
        "bindingSiteStrings.candidateBuriedCellsTerm",
        "bindingSiteStrings.candidateCavityVolumeTerm",
        "bindingSiteStrings.candidateNotesSummary",
    ):
        assert pin in region, f"the lane lookup left the binding-site stage: {pin}"

    # the machine VALUE stays machine — the two sr-only aria-labels
    # are pinned page-local by the part25 drift guard
    # (test_frontend_docking_grid_site.py) and stay verbatim
    for machine_pin in (
        'aria-label="grid provenance"',
        'aria-label="auto grid source"',
        "GRID_SITE_METHODS.map((entry)",
        'unit="Å"',
        "{targetView.config}",
        "formatValue(row.center_x)",
        "candidate.confidence.toFixed(2)",
        "candidate.atomCoverage.receptorAtomsInBox",
        "autoPreview.honestyNotes[0]",
        'placeholder="A:972, A:976, A:992"',
        'placeholder={"1.5 2.0 3.5\\n2.5 2.0 4.0"}',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"
    # the six manual edits keep their provenance downgrades + the
    # honest suggestion lists stay the route's own numbers
    assert region.count("markManual();") == 6, (
        "a manual grid input lost its provenance downgrade"
    )
    assert region.count("suggestions={[0]}") == 3
    assert region.count("suggestions={[18, 22.5, 30]}") == 3
    assert "suggestions={[4, 6, 8]}" in region
    assert "suggestions={[0.375, 0.5, 1]}" in region
    assert "suggestions={[3, 5, 8]}" in region

    # the request vocabulary rides the backend's own GridSiteRequest /
    # dockstring shapes (the page's handler lanes serialize the
    # machine option names; the client serializes the wire keys)
    for request_pin in (
        "dockingApi.gridSitePreview({",
        "receptorPdbqt: receptorText,",
        "method: autoMethod,",
        "padding: autoPadding,",
        "scanStep: autoScanStep,",
        "maxPockets: autoMaxPockets,",
        "dockingApi.dockstringTarget(name)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "receptor_pdbqt: options.receptorPdbqt,",
        "scan_step: options.scanStep,",
        "max_pockets: options.maxPockets,",
        '"/api/v1/docking/dockstring/targets"',
        "`/api/v1/docking/dockstring/targets/${encodeURIComponent(name)}`",
        '"/api/v1/docking/grid-site/preview"',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the four-source picker's own engine/grid vocabulary stays the
    # gridSite service module's machine list (never localized)
    grid_site = _read(DOCKING_GRIDSITE)
    for label_pin in (
        '"Co-crystal / reference ligand"',
        '"Known ligand coordinates"',
        '"Selected residues"',
        '"Pocket scan (documented detector)"',
        "never the centroid",
    ):
        assert label_pin in grid_site, f"the source vocabulary left: {label_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        '"Manual grid box"',
        "The search space the engine explores",
        "too tight and poses clip the wall",
        "its defaults, verbatim, are center",
        '"DOCKSTRING target box"',
        "The 58-target catalog",
        '"search the target catalog\u2026"',
        "the catalog failed to load",
        '"no target matches the search"',
        '"fetching the target box\u2026"',
        "the box filled the manual grid inputs",
        '"Auto grid \u2014 the four valid sources"',
        "A previewable box with a real source and a scientific basis",
        "the co-crystal ligand's experimental position",
        "documented pocket detector",
        "curated site residues",
        "Grid provenance (rides the dock run)",
        '"Center x"',
        '"Center y"',
        '"Center z"',
        '"Size x"',
        '"Size y"',
        '"Size z"',
        "search box's center along the receptor's",
        "edge length: it must enclose the ligand",
        "The symmetric margin added around",
        "The pocket detector's lattice spacing",
        "The candidate cap \u2014 pockets are ranked",
        '"Preview the box"',
        '"Detecting\u2026"',
        "candidate pockets were found \u2014 pick one to apply",
        '"Co-crystal ligand records"',
        "the reference ligand's own ATOM/HETATM records",
        "one \u201cx, y, z\u201d row per line",
        "the candidate's own notes (method",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the stage region ("Apply" and
    # "Applied" may ride other stages' lanes; the handler's own
    # needs-receptor error and "the coverage census" phrase live in
    # the page's handler section outside this region)
    for refusal in (
        '"Apply"',
        '"Applied"',
        '["Target", "Center (x, y, z)", "Size (x, y, z)"]',
        "needs the receptor (stage 3)",
        "the coverage census and the",
        '"loading the target catalog\u2026"',
        "Center (\u00c5)",
        "Size x/y/z (\u00c5)",
        "Lining residues",
        "Buried cells",
        "Cavity volume (\u00c5\xb3)",
        "Atoms in box",
        "the ambiguity is yours to resolve",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the binding-site region: {refusal}"
        )


def test_the_docking_binding_site_grid_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingBindingSiteGrid`` branch
    with the identical flat key inventory (48 keys); the English
    values are the ride's pre-flight literals verbatim (the frozen
    anchors, the JSX entities normalized to the rendered
    characters); the Persian is a real translation with the machine
    tokens (DOCKSTRING, PDB/PDBQT, HETATM, x, y, z,
    <chain>:<number>, \u00c5, \u00c5\u00b3, 58, 422, apo, 22.5,
    0.375-1) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingBindingSiteGrid")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingBindingSiteGrid")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 48

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["manualBoxTitle"] == "Manual grid box"
    assert en_branch["dockstringTitle"] == "DOCKSTRING target box"
    assert en_branch["autoGridTitle"] == "Auto grid \u2014 the four valid sources"
    assert en_branch["previewButton"] == "Preview the box"
    assert en_branch["detectingLabel"] == "Detecting\u2026"
    assert en_branch["applyButton"] == "Apply"
    assert en_branch["appliedButton"] == "Applied"
    assert en_branch["applyAriaTemplate"] == "apply {0}"
    assert en_branch["centerAxisLabelTemplate"] == "Center {0}"
    assert en_branch["sizeAxisLabelTemplate"] == "Size {0}"
    assert en_branch["noCandidatesTemplate"] == "No candidates \u2014 {0}"
    assert en_branch["needsReceptorNote"] == (
        "needs the receptor (stage 3) \u2014 the coverage census and the "
        "pocket scan read its atoms"
    )
    assert en_branch["targetFilledTemplate"] == (
        "{0} \u2014 the box filled the manual grid inputs above; the "
        "six-key config text below is the target's own:"
    )
    assert en_branch["siteResiduesLabel"] == (
        "Site residues \u2014 <chain>:<number> ids, comma-separated"
    )
    assert en_branch["ligandCoordinatesLabel"] == (
        "Known ligand coordinates \u2014 one \u201cx, y, z\u201d row per line "
        "(\u00c5, the receptor's frame)"
    )
    assert en_branch["candidateCavityVolumeTerm"] == "Cavity volume (\u00c5\xb3)"
    assert en_branch["autoGridDescription"] == (
        "A previewable box with a real source and a scientific basis: "
        "the co-crystal ligand's experimental position, known ligand "
        "coordinates, curated site residues, or the documented pocket "
        "detector. The protein centroid of an apo structure is never "
        "offered \u2014 it is a geometric average, not a pocket."
    )
    assert en_branch["manualBoxDescription"] == (
        "The search space the engine explores: center the box on the "
        "pocket and size each edge to hold the ligand plus a few \u00c5 of "
        "padding \u2014 too tight and poses clip the wall, too loose and the "
        "search budget spreads over bulk solvent. The route declares no "
        "numeric bounds on either (any finite \u00c5 value is accepted); its "
        "defaults, verbatim, are center 0, 0, 0 and size 22.5, 22.5, 22.5."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "DOCKSTRING" in fa_branch["dockstringTitle"]
    assert "58" in fa_branch["dockstringDescription"]
    assert "422" in fa_branch["dockstringDescription"]
    assert "22.5" in fa_branch["manualBoxDescription"]
    assert "PDB/PDBQT" in fa_branch["referenceLigandLabel"]
    assert "HETATM" in fa_branch["referenceLigandPlaceholder"]
    assert "x, y, z" in fa_branch["ligandCoordinatesLabel"]
    assert "\u00c5" in fa_branch["ligandCoordinatesLabel"]
    assert "<chain>:<number>" in fa_branch["siteResiduesLabel"]
    assert "x, y, z" in fa_branch["targetCenterHeader"]
    # the live Persian transliterates the apo term (آپو) — the
    # concurrent writer's translation choice, trued here
    assert "آپو" in fa_branch["autoGridDescription"]
    assert "0.375-1" in fa_branch["scanStepExplanation"]
    assert "\u00c5\xb3" in fa_branch["candidateCavityVolumeTerm"]
    assert "{0}" in fa_branch["centerAxisLabelTemplate"]
    assert "{0}" in fa_branch["applyAriaTemplate"]
    assert "{0}" in fa_branch["targetFilledTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["detectingLabel"] == "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0634\u06a9\u0627\u0631\u0633\u0627\u0632\u06cc\u2026"


def test_the_docking_binding_site_grid_ride_is_pinned() -> None:
    """The Define Binding Site/Grid stage lane's vitest twin carries
    the frozen-anchor, empty-catalog, dockstring-pick, request-
    payload, machine-candidate, apply-lane, busy-label, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingBindingSiteGrid.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payload, the machine candidates, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingBindingSiteGrid.manualBoxTitle",
        "en.dockingBindingSiteGrid.manualBoxDescription",
        "en.dockingBindingSiteGrid.dockstringTitle",
        "en.dockingBindingSiteGrid.autoGridDescription",
        "en.dockingBindingSiteGrid.previewButton",
        "en.dockingBindingSiteGrid.detectingLabel",
        "en.dockingBindingSiteGrid.needsReceptorNote",
        "en.dockingBindingSiteGrid.targetFilledTemplate",
        "en.dockingBindingSiteGrid.ambiguityNoteTemplate",
        "en.dockingBindingSiteGrid.applyAriaTemplate",
        "fa.dockingBindingSiteGrid.manualBoxTitle",
        "fa.dockingBindingSiteGrid.previewButton",
        "fa.dockingBindingSiteGrid.autoGridDescription",
        "Object.keys(fa.dockingBindingSiteGrid)",
        "receptorPdbqt: RECEPTOR_PDBQT",
        'method: "pocket_scan",',
        "scanStep: 1,",
        "maxPockets: 5,",
        "42/128",
        "pocket-1",
        "dockstring_target",
        "the DOCKSTRING target 1bra's own box",
        "Pocket scan (documented detector)",
        "never the centroid",
        "auto grid source",
        "grid provenance",
        "the auto grid needs the receptor (stage 3)",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0634\u06a9\u0627\u0631\u0633\u0627\u0632\u06cc\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary[\"molecular-docking\"]",
        "renderAtStage",
        "gotoStage",
        "1bra",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r548 — the thirty-rounds firing continuing, the
# Molecular Dynamics page-body's Select Analysis stage lane, the page's
# second lane): the stage's configuration chrome — the analysis catalog
# card (title, GET /api/v1/md/catalog description, loading state, the
# eight analysis-selection buttons), the enm/pca/study configuration
# bodies, the MD-1 H-bond / salt-bridge selections card, the MD-2 PLIF
# card, the MD-3 CV declarations card, and the MD-4 structure-selections
# card (93 keys) and the page ride (the stage region in MDPage.tsx,
# ~lines 2879-3431) are staged by this wave-2 agent for the main
# session's merge; the vitest twin ``MDSelectAnalysis.i18n.test.tsx`` is
# the runtime half of the verification layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant MD_PAGE (defined by the r547 Inspect lane below) is reused
# as-is — no redefinition.


def _md_select_analysis_region(src: str) -> str:
    """The stage-gated region of the Select Analysis lane: from the
    JSX gate ``{stage === "select-analysis" && (`` to the next stage
    gate (``{stage === "execute" && (``) — the slice the
    region-scoped re-frozen-literal refusals police (phrases a
    neighboring stage, a page-level doc comment, a machine error
    string, or an in-region JSX comment legitimately carries stay out
    of scope; the full JSX gate form is the anchor so a flight comment
    naming the stage id never widens the slice)."""
    start = src.find('{stage === "select-analysis" && (')
    assert start != -1, "the select-analysis stage gate left the page"
    end = src.find('{stage === "execute" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_pkpd_configure_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Configure Parameters stage — the
    model-parameter card's six model titles with its value-bounds
    description, the shared grid trio with its unusable note and
    grid-points template, the per-model scalar labels (c0, dose per
    volume, tau, the PBPK route label with the physiology set, the PD
    concentration grid with e0 and the Hill coefficient's label and
    explanation, the population omega hint with its mode label and the
    job-default note), and the parameter-sensitivity card's chrome
    (title/description, the model/pk_parameter labels with their aria,
    the optional-F pair, the run pair with its busy label, the
    supported-parameters template, the verdict meta line, the
    tornado's axis templates and aria, the ranking table's headers,
    the cumulative-0.9 template, and the registry's show/hide pair
    with its table headers) — through the ``pkpdConfigure`` branch
    while every machine VALUE (the parameter names — the CL/V/ka-class
    keys, the theta[0..2] keys, omega_diag, n_subjects/seed/
    n_profiles, sigma_add/prop, n_doses, dose_mg, bw, CLint, emax/
    ec50, the pk_parameter/dose labels, the model names iv-bolus/
    bateman and the iv/oral route tokens, the job/sync mode tokens,
    the request vocabulary, the backend's own route paths, and the
    answer's own rows/registry) stays machine — a re-frozen English
    literal in the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdConfigure" in src
    assert "configureStrings" in src, "the lane var left the page top"
    start = src.find('stage === "configure"')
    assert start != -1, "the configure stage gate left the page"
    end = src.find('stage === "fit"', start)
    assert end != -1, "the following stage gate left the page"
    region = src[start:end]

    # the lookup render sites — one pin per key of the branch (55)
    for key in (
        "titleIvBolus",
        "titleBateman",
        "titleSuperposition",
        "titlePbpk",
        "titlePd",
        "titlePopulation",
        "description",
        "gridStartLabel",
        "gridStopLabel",
        "gridStepLabel",
        "gridUnusableNote",
        "gridPointsTemplate",
        "initialConcLabel",
        "dosePerVolumeLabel",
        "tauLabel",
        "routeLabel",
        "kaOralLabel",
        "fBioavailabilityLabel",
        "fuLabel",
        "bpLabel",
        "kpLungLabel",
        "kpLiverLabel",
        "kpKidneyLabel",
        "kpRestLabel",
        "pdGridLabel",
        "baselineLabel",
        "hillLabel",
        "hillExplanation",
        "omegaHint",
        "modeLabel",
        "popModeNote",
        "sensTitle",
        "sensDescription",
        "sensModelLabel",
        "sensModelAria",
        "sensPkParameterAria",
        "fOptionalLabel",
        "fHint",
        "sensRunButton",
        "sensRunningLabel",
        "sensSupportedTemplate",
        "sensMetaTemplate",
        "sensXAxisTemplate",
        "sensYAxisLabel",
        "sensTornadoAriaTemplate",
        "sensTableHeaderParameter",
        "sensTableHeaderPkParameter",
        "sensTableHeaderValue",
        "cumulativeTemplate",
        "registryHideButton",
        "registryShowTemplate",
        "registryHeaderName",
        "registryHeaderDisplayName",
        "registryHeaderMode",
        "registryHeaderDimension",
    ):
        assert f"configureStrings.{key}" in region, (
            f"the lane lookup left the Configure Parameters stage region: {key}"
        )

    # the machine VALUE stays machine: the parameter-name labels the
    # stage keeps page-local ride the route's own vocabulary verbatim
    # (never localized)
    for label in (
        'label="ke (1/h)"',
        'label="ka (1/h)"',
        'label="theta[0] dose_per_volume"',
        'label="theta[1] ka (1/h)"',
        'label="theta[2] ke (1/h)"',
        'label="n_doses"',
        'label="dose_mg"',
        'label="bw (kg)"',
        'label="CLint (L/h)"',
        'label="emax"',
        'label="ec50"',
        'label="omega_diag[0] (IIV var)"',
        'label="n_subjects"',
        'label="seed"',
        'label="n_profiles"',
        'label="sigma_add"',
        'label="sigma_prop"',
        'label="dose"',
        'label="CL (L/h)"',
        'label="V (L)"',
        'label="ka (1/h, bateman)"',
    ):
        assert label in region, f"the machine parameter label left: {label}"
    # the model/route option tokens ride the backend's own unions
    # verbatim; the pk_parameter label text node is the request key's
    # own name; the pop-mode radios render the job/sync tokens
    for option in (
        '<option value="iv-bolus">iv-bolus</option>',
        '<option value="bateman">bateman</option>',
        '<option value="iv">iv</option>',
        '<option value="oral">oral</option>',
    ):
        assert option in region, f"the option token left: {option}"
    assert "                pk_parameter\n" in region, (
        "the pk_parameter label text node left the region"
    )
    assert '(["job", "sync"] as const)' in region, (
        "the pop-mode token pair left the region"
    )
    assert 'setPbRoute(event.target.value === "oral" ? "oral" : "iv")' in region, (
        "the pbpk route union left the handler"
    )

    # the request vocabulary rides the backend's own SensitivityRequest
    # shape (the handler sits above the region, at the component top)
    for request_pin in (
        "pkpdApi.sensitivity({",
        "model: sensModel,",
        "const params: Record<string, number> = { CL: cl, V: v };",
        "pkParameter: sensPkParameter,",
        "variationRange: 0.1,",
        "numberOfSteps: 2,",
        'setSensPkParameter("AUC_inf")',
        'useState<"iv-bolus" | "bateman">("iv-bolus")',
        'useState<"job" | "sync">("job")',
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the machine report cells stay machine verbatim (the engine's own
    # rows and registry, composed at render time — never localized,
    # never re-frozen)
    for machine_pin in (
        "{row.Parameter}",
        "{row.PKParameter}",
        "formatValue(row.Value)",
        "{row.name}",
        "{row.displayName}",
        "{row.mode}",
        "{row.dimension}",
        "SENSITIVITY_METRICS[sensModel].map((name) => (",
        "SENSITIVITY_METRICS[sensModel].length",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; region-scoped where a neighboring lane, a stage-5
    # handler, or the binding's own flight comment legitimately
    # carries the same phrase)
    for refusal in (
        '"IV bolus parameters"',
        '"Bateman parameters"',
        '"Superposition parameters"',
        '"Minimal PBPK parameters"',
        '"Sigmoid Emax parameters"',
        '"Population simulation parameters"',
        "The value bounds are the backend's own honest 422s",
        '"grid start (h)"',
        '"grid stop (h)"',
        '"grid step (h)"',
        "(the shared simulation grid)",
        '"c0 (initial conc)"',
        '"dose per volume"',
        '"tau (dosing interval)"',
        '"ka (oral, 1/h)"',
        '"f (bioavailability)"',
        '"fu (unbound fraction)"',
        '"bp (blood:plasma)"',
        '"Kp lung"',
        '"Kp liver"',
        '"Kp kidney"',
        '"Kp rest"',
        "concentration grid (whitespace separated)",
        '"e0 (baseline)"',
        '"Hill coefficient"',
        "The sigmoidicity exponent of the Emax curve",
        "the route's own 422 otherwise",
        "job is the default — the COMPLETED job's REST result",
        '"Parameter sensitivity"',
        "the REAL OSP-Suite sensitivity workflow",
        '"the sensitivity model"',
        '"the sensitivity PK parameter"',
        '"F (optional)"',
        "blank = the route's own 1.0 default",
        '"Run sensitivity"',
        "supported PK parameters",
        "the registry rides the answer",
        "d ln(p) — dimensionless",
        'text: "parameter"',
        "signed elasticity on X",
        "zero baseline at 0",
        "the cumulative-0.9 filter keeps",
        '"Hide the PK-parameter registry"',
        "Show the PK-parameter registry (",
        ">Parameter</th>",
        ">PKParameter</th>",
        ">Value (elasticity)</th>",
        ">name</th>",
        ">displayName</th>",
        ">mode</th>",
        ">dimension</th>",
        ">mode:</span>",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the population handler's own honest
    # grid error (stage 5) carries the unusable-grid phrase; the
    # Inspect/Fit stages' busy labels carry the quoted "running…";
    # the binding's flight comment names the route path as a Latin
    # machine token; the route/model label text nodes left the region
    for refusal in (
        "the time grid is not usable",
        '"running\u2026"',
        "POST /api/v1/pkpd/sensitivity",
        "                  route\n",
        "                model\n",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Configure Parameters stage region: {refusal}"
        )


def test_the_pkpd_configure_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdConfigure`` branch with the
    identical flat key inventory (55 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;`/`&lt;`/
    `&gt;` entities normalized to the rendered characters — the
    frozen anchors); the Persian is a real translation with the
    machine tokens (IV bolus, Bateman, Superposition, PBPK, Emax, c0,
    tau, ka, f, fu, bp, Kp, e0, Hill, job, COMPLETED, REST, 422,
    AUC_inf, OSP-Suite, sa.csv, cumulative-0.9, ±10%,
    d ln(PK)/d ln(p), d ln({0}) / d ln(p), X, displayName and POST
    /api/v1/pkpd/sensitivity) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdConfigure")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdConfigure")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 55

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["titleIvBolus"] == "IV bolus parameters"
    assert en_branch["titlePopulation"] == "Population simulation parameters"
    assert en_branch["description"] == (
        "The value bounds are the backend's own honest 422s — a"
        " scientific verdict, surfaced verbatim, never a client-side"
        " guess."
    )
    assert en_branch["gridUnusableNote"] == (
        "the time grid is not usable — start < stop and step > 0"
    )
    assert en_branch["gridPointsTemplate"] == (
        "{0} grid points (the shared simulation grid)"
    )
    assert en_branch["hillExplanation"] == (
        "The sigmoidicity exponent of the Emax curve — 1 is the plain"
        " hyperbola, higher values steepen the switch (the route"
        " accepts up to 20)."
    )
    assert en_branch["popModeNote"] == (
        "job is the default — the COMPLETED job's REST result is"
        " authoritative"
    )
    assert en_branch["sensTitle"] == "Parameter sensitivity"
    assert en_branch["sensRunButton"] == "Run sensitivity"
    assert en_branch["sensRunningLabel"] == "running\u2026"
    assert en_branch["sensSupportedTemplate"] == (
        "{0} supported PK parameters for {1} · the registry rides the"
        " answer"
    )
    assert en_branch["sensMetaTemplate"] == (
        "{0} · {1} parameters · output {2} · POST"
        " /api/v1/pkpd/sensitivity"
    )
    assert en_branch["sensXAxisTemplate"] == (
        "elasticity d ln({0}) / d ln(p) — dimensionless"
    )
    assert en_branch["sensTornadoAriaTemplate"] == (
        "the {0} sensitivity tornado over {1} parameters (signed"
        " elasticity on X, zero baseline at 0)"
    )
    assert en_branch["cumulativeTemplate"] == (
        "the cumulative-0.9 filter keeps {0} of {1} rows: {2}"
    )
    assert en_branch["registryShowTemplate"] == (
        "Show the PK-parameter registry ({0} entries)"
    )
    assert en_branch["registryHideButton"] == "Hide the PK-parameter registry"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    # (the model names ride the Persian titles verbatim)
    assert "IV bolus" in fa_branch["titleIvBolus"]
    assert "Bateman" in fa_branch["titleBateman"]
    assert "Superposition" in fa_branch["titleSuperposition"]
    assert "PBPK" in fa_branch["titlePbpk"]
    assert "Emax" in fa_branch["titlePd"]
    assert "422" in fa_branch["description"]
    assert "c0" in fa_branch["initialConcLabel"]
    assert "tau" in fa_branch["tauLabel"]
    assert "ka" in fa_branch["kaOralLabel"]
    assert "1/h" in fa_branch["kaOralLabel"]
    assert "fu" in fa_branch["fuLabel"]
    assert "bp" in fa_branch["bpLabel"]
    assert "Kp" in fa_branch["kpLungLabel"]
    assert "e0" in fa_branch["baselineLabel"]
    assert "Hill" in fa_branch["hillLabel"]
    assert "Emax" in fa_branch["hillExplanation"]
    assert "422" in fa_branch["omegaHint"]
    assert "job" in fa_branch["popModeNote"]
    assert "COMPLETED" in fa_branch["popModeNote"]
    assert "REST" in fa_branch["popModeNote"]
    for token in (
        "POST /api/v1/pkpd/sensitivity",
        "OSP-Suite",
        "sa.csv",
        "cumulative-0.9",
        "d ln(PK)/d ln(p)",
        "422",
    ):
        assert token in fa_branch["sensDescription"], (
            f"the {token} token left the Persian sensitivity description"
        )
    assert "d ln({0}) / d ln(p)" in fa_branch["sensXAxisTemplate"]
    assert "X" in fa_branch["sensTornadoAriaTemplate"]
    assert "cumulative-0.9" in fa_branch["cumulativeTemplate"]
    assert "POST /api/v1/pkpd/sensitivity" in fa_branch["sensMetaTemplate"]
    assert "displayName" in fa_branch["registryHeaderDisplayName"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_configure_ride_is_pinned() -> None:
    """The Configure Parameters stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, six-model drive, per-model parameter
    labels, unusable-grid note, sensitivity run with its request
    payload pins and the verdict templates, the optional-F pair, the
    busy label, the error path, the registry round-trip, the
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpConfigure.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine verdicts, the axis templates, the
    # registry rows, the runtime switch, the Persian drive, the data
    # guards)
    for pin in (
        "en.pkpdConfigure.titleBateman",
        "en.pkpdConfigure.description",
        "en.pkpdConfigure.gridStartLabel",
        "en.pkpdConfigure.gridPointsTemplate",
        "en.pkpdConfigure.gridUnusableNote",
        "en.pkpdConfigure.initialConcLabel",
        "en.pkpdConfigure.tauLabel",
        "en.pkpdConfigure.routeLabel",
        "en.pkpdConfigure.hillLabel",
        "en.pkpdConfigure.sensTitle",
        "en.pkpdConfigure.sensModelAria",
        "en.pkpdConfigure.sensPkParameterAria",
        "en.pkpdConfigure.sensRunButton",
        "en.pkpdConfigure.sensRunningLabel",
        "en.pkpdConfigure.sensSupportedTemplate",
        "en.pkpdConfigure.sensMetaTemplate",
        "en.pkpdConfigure.sensXAxisTemplate",
        "en.pkpdConfigure.sensTornadoAriaTemplate",
        "en.pkpdConfigure.cumulativeTemplate",
        "en.pkpdConfigure.registryShowTemplate",
        "en.pkpdConfigure.registryHideButton",
        "en.pkpdConfigure.sensTableHeaderParameter",
        "fa.pkpdConfigure.titleBateman",
        "fa.pkpdConfigure.description",
        "fa.pkpdConfigure.sensModelAria",
        "fa.pkpdConfigure.sensRunButton",
        "fa.pkpdConfigure.sensMetaTemplate",
        "Object.keys(fa.pkpdConfigure)",
        "iv-bolus",
        "bateman",
        "AUC_inf",
        "CL",
        "V",
        "Organism|PeripheralVenousBlood|Drug",
        'pkParameter: "AUC_inf",',
        "variationRange: 0.1,",
        "numberOfSteps: 2,",
        "params: { CL: 5, V: 20 },",
        "theta[0] dose_per_volume",
        "omega_diag[0] (IIV var)",
        "ka (1/h, bateman)",
        "sensitivity verdict failed: engine offline",
        "Volume per body weight",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u062c\u0631\u0627\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.configure.label",
        "4 · Configure Parameters",
        "renderAndOpen",
        "gotoConfigure",
        "selectModel",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

"""r557 — the Bacteriology & AMR ML stage lane guards (the ``amrMl``
branch, the twin, and the ride). Staged by the batch-C wave-2 authoring
agent for the main session to land; expects the main file's existing
``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` / ``FRONTEND`` helpers
to be in scope — reused, never redefined — and reuses the ``AMR_PAGE``
constant the r556 guards already defined (never redefined here)."""


def _amr_ml_stage_region(src: str) -> str:
    """The ML stage's own slice of the Bacteriology page — from the
    stage function's gate to the Reports stage's gate (the region
    carries the amr-ml-roc figure card's call site at its tail)."""
    start = src.find("function MlStage()")
    assert start != -1, "the ML stage gate left the page"
    end = src.find("function ReportsStage()", start)
    assert end != -1, "the reports stage gate left the page"
    return src[start:end]


def test_the_md_select_analysis_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Select Analysis stage
    — the analysis catalog card with its eight selection buttons, the
    enm/pca/study configuration bodies, the H-bond / salt-bridge
    selections card with its cutoff fields, the PLIF typed-selection
    card, the CV declarations card, and the MD-4 structure-selections
    card — through the ``mdSelectAnalysis`` branch while every machine
    VALUE (the analysis names, the catalog's own group/routes/backend
    rows, the trajectory vocabulary, the request keys, the JSON spec
    example, the backend error strings) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_select_analysis_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdSelectAnalysis" in src
    assert "analysisStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (93)
    for pin in (
        "analysisStrings.catalogTitle",
        "analysisStrings.catalogDescription",
        "analysisStrings.catalogLoading",
        "analysisStrings.analysisTrajectoryMetricsLabel",
        "analysisStrings.analysisXvgStatsLabel",
        "analysisStrings.analysisEnmLabel",
        "analysisStrings.analysisPcaLabel",
        "analysisStrings.analysisHbondLabel",
        "analysisStrings.analysisPlifLabel",
        "analysisStrings.analysisCvLabel",
        "analysisStrings.analysisStudyLabel",
        "analysisStrings.enmCoordsPlaceholder",
        "analysisStrings.enmCutoffLabel",
        "analysisStrings.enmCutoffExplanation",
        "analysisStrings.enmGammaLabel",
        "analysisStrings.enmGammaExplanation",
        "analysisStrings.pcaComponentsLabel",
        "analysisStrings.pcaComponentsExplanation",
        "analysisStrings.studyTitleLabel",
        "analysisStrings.studyModeJobLabel",
        "analysisStrings.studyModeSyncLabel",
        "analysisStrings.hbondCardTitle",
        "analysisStrings.hbondCardDescription",
        "analysisStrings.hbondTimelineCheckLabel",
        "analysisStrings.hbondTimelineCheckAria",
        "analysisStrings.saltTimelineCheckLabel",
        "analysisStrings.saltTimelineCheckAria",
        "analysisStrings.hbondDonorsLabel",
        "analysisStrings.hbondDonorsAria",
        "analysisStrings.hbondDonorsPlaceholder",
        "analysisStrings.hbondAcceptorsLabel",
        "analysisStrings.hbondAcceptorsAria",
        "analysisStrings.hbondAcceptorsPlaceholder",
        "analysisStrings.saltPositiveLabel",
        "analysisStrings.saltPositiveAria",
        "analysisStrings.saltPositivePlaceholder",
        "analysisStrings.saltNegativeLabel",
        "analysisStrings.saltNegativeAria",
        "analysisStrings.saltNegativePlaceholder",
        "analysisStrings.hbondDistanceCutoffLabel",
        "analysisStrings.hbondDistanceCutoffExplanation",
        "analysisStrings.hbondAngleCutoffLabel",
        "analysisStrings.hbondAngleCutoffExplanation",
        "analysisStrings.saltCutoffLabel",
        "analysisStrings.saltCutoffExplanation",
        "analysisStrings.hbondDemoButton",
        "analysisStrings.hbondDemoNote",
        "analysisStrings.hbondUncheckedNote",
        "analysisStrings.plifCardTitle",
        "analysisStrings.plifCardDescription",
        "analysisStrings.plifLigandLabel",
        "analysisStrings.plifLigandAria",
        "analysisStrings.plifLigandPlaceholder",
        "analysisStrings.plifProteinLabel",
        "analysisStrings.plifProteinAria",
        "analysisStrings.plifProteinPlaceholder",
        "analysisStrings.plifDemoButton",
        "analysisStrings.plifDemoNote",
        "analysisStrings.plifAnswerNote",
        "analysisStrings.cvCardTitle",
        "analysisStrings.cvDescriptionLead",
        "analysisStrings.cvDescriptionMid",
        "analysisStrings.cvDescriptionTail",
        "analysisStrings.cvModePlumedLabel",
        "analysisStrings.cvModeStructuredLabel",
        "analysisStrings.cvDefinitionsAria",
        "analysisStrings.cvDefinitionsPlaceholder",
        "analysisStrings.cvSpecsAria",
        "analysisStrings.cvDemoButton",
        "analysisStrings.cvDemoNote",
        "analysisStrings.structureCardTitle",
        "analysisStrings.structureDescriptionLead",
        "analysisStrings.structureDescriptionMid1",
        "analysisStrings.structureDescriptionMid2",
        "analysisStrings.structureDescriptionMid3",
        "analysisStrings.structureDescriptionTail",
        "analysisStrings.rdfIncludeCheckLabel",
        "analysisStrings.rdfIncludeCheckAria",
        "analysisStrings.dihedralsIncludeCheckLabel",
        "analysisStrings.dihedralsIncludeCheckAria",
        "analysisStrings.rdfGroupALabel",
        "analysisStrings.rdfGroupAAria",
        "analysisStrings.rdfGroupBLabel",
        "analysisStrings.rdfGroupBAria",
        "analysisStrings.rdfRMaxLabel",
        "analysisStrings.rdfRMaxExplanation",
        "analysisStrings.rdfBinsLabel",
        "analysisStrings.rdfBinsExplanation",
        "analysisStrings.dihedralBinsLabel",
        "analysisStrings.dihedralBinsExplanation",
        "analysisStrings.dihedralQuadruplesLabel",
        "analysisStrings.dihedralQuadruplesAria",
        "analysisStrings.rdfNormalizationNote",
    ):
        assert pin in region, f"the lane lookup left the select-analysis stage: {pin}"

    # the machine VALUE stays machine — the catalog's own column names
    # (the response's own JSON keys), the two code-interleaved
    # descriptions' machine request tokens, and the pure-value
    # placeholders ride verbatim
    for machine_pin in (
        '<th className="px-2 py-1 text-left font-medium">group</th>',
        '<th className="px-2 py-1 text-left font-medium">routes</th>',
        '<th className="px-2 py-1 text-left font-medium">backend</th>',
        "<code>md/cv</code>",
        "<code>plumed.dat</code>",
        "<code>include</code>",
        "<code>rdf</code>",
        "<code>radial_distribution_function</code>",
        "<code>dihedrals</code>",
        "placeholder={'[{\"name\": \"d\", \"action\": \"DISTANCE\", \"atoms\": [0, 1]}]'}",
        'placeholder={"0, 1, 2, 3"}',
        'analysisKey === "trajectory-metrics" || analysisKey === "study"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the stage's own machine selections feed the requests verbatim
    # (the fixture loaders' own values, the engine's own cutoff
    # constants) — page-level state, never localized
    for state_pin in (
        'setHbondDonorsText("0:1, 3:4")',
        'setPlifLigandText("0:HBD, 1:PI, 4:POS, 6:HYD")',
        "String(HBOND_DISTANCE_CUTOFF)",
    ):
        assert state_pin in src, f"the machine state pin left: {state_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Analysis catalog"',
        "loading the catalog…",
        "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)",
        "`.xvg` series stats + moving average",
        "Elastic-network ANM fluctuations",
        "Standalone trajectory PCA",
        "H-bond / salt-bridge timeline (interactions)",
        "Protein–ligand interaction fingerprint (PLIF)",
        "Collective variables (PLUMED-style)",
        "Full study job (metrics + 2 figure artifacts)",
        "one x y z triple per line (a single frame)",
        "Cα pairs within this distance",
        "Uniform network spring constant",
        "kT/γ units",
        "Components projected from the coordinate covariance",
        "Managed job (default)",
        "Synchronous",
        "the REAL `gmx hbond`",
        "charged-atom lists for the salt lane",
        "Maximum donor–acceptor distance",
        "donor–H···acceptor angle",
        "4 Å is the classic criterion",
        "Load the MD-1 demo fixture",
        "Load the MD-2 demo fixture",
        "Load the MD-3 demo fixture",
        "fail-first fixture rides the inline source",
        "expected timeline [2, 2, 2, 1, 1, 1]",
        "sends an empty selection",
        "ProLIF-style typed-geometry",
        "frames-with-any totals",
        "1-based PLUMED atom numbering",
        "PLUMED definitions paste (1-based)",
        "Structured specs JSON (0-based)",
        "label: ACTION KEY=VALUE ... (one per line)",
        "radius-of-gyration CV over the seeded demo stack",
        "Structure selections (g(r) + dihedrals)",
        "time-averaged g(r) curve over two atom groups",
        "zero-distance self pairs honestly included",
        "praxeolitic dihedral engine",
        "regression clause",
        "Outer radius of the g(r) shells",
        "−180°…180° torsion range",
        "dihedral quadruples — one per line (four indices each)",
        "V_sphere/V_box",
        "ideal-gas level",
        "finite-system convention",
        "group A (indices)",
        "group B (indices)",
        "e.g. 0:1, 3:4",
        "e.g. 2, 5",
        "e.g. 6",
        "e.g. 7",
        "the H-bond donor pairs",
        "the H-bond acceptor indices",
        "the salt-bridge positive charged-atom indices",
        "the salt-bridge negative charged-atom indices",
        "positive charged atoms (the salt lane)",
        "negative charged atoms (the salt lane)",
        "g(r) curve (rdf)",
        "dihedral distributions",
        "36 bins gives 10° per bin",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage, a
    # page-level doc comment, or a machine error string legitimately
    # carries (the page-top catalog comment's "six groups", the donors
    # parser's machine "donor:hydrogen"/"the donor pairs" errors, the
    # validate stage's own 422 prose, the r_max bound error, the
    # inspect stage's machine chart annotation, the parser comment's
    # PCA scatter prose, the comma/space grammar comments) — so only
    # this stage's re-freezes refuse
    for region_refusal in (
        "six groups, each row naming",
        "comma/space separated",
        "H-bond timeline",
        "honest 422s",
        "surfaced verbatim",
        "g(r) r_max",
        "donor:hydrogen",
        "donor≠hydrogen rule",
        "the PC1 × PC2 scatter needs at least two",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the select-analysis stage: {region_refusal}"
        )


def test_the_md_select_analysis_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdSelectAnalysis`` branch with the
    identical flat key inventory (93 keys — 90 letter-keyed entries the
    flat parser reads, plus the three digit-keyed structure-description
    segments pinned as raw lines); the English values are the
    pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters, the two
    code-interleaved descriptions split around their machine ``<code>``
    tokens with each segment's own leading/trailing spaces); the
    Persian is a real translation with the machine tokens (the
    analysis names, the route paths, gmx hbond, gmx rdf, donor:hydrogen,
    index:TYPE, HBD/HBA/HYD/POS/NEG/PI, PLUMED, CV, g(r), r_max, Cα,
    kT/γ, praxeolitic, MD-1/MD-2/MD-3/MD-4, V_sphere/V_box, CVTable,
    COLVAR, PRINT) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mdSelectAnalysis")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdSelectAnalysis")

    # the flat parser's letter-only key pattern drops the three
    # digit-keyed structure-description segments (Mid1/Mid2/Mid3) —
    # 90 letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 90

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["catalogTitle"] == "Analysis catalog"
    assert en_branch["catalogDescription"] == (
        "GET /api/v1/md/catalog — six groups, each row naming the backend "
        "functions it wraps; the selection below only picks which of THOSE "
        "routes the Execute stage calls."
    )
    assert en_branch["catalogLoading"] == "loading the catalog…"
    assert en_branch["analysisTrajectoryMetricsLabel"] == (
        "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)"
    )
    assert en_branch["analysisXvgStatsLabel"] == (
        "`.xvg` series stats + moving average"
    )
    assert en_branch["hbondCardDescription"] == (
        "POST /api/v1/md/hbond — the REAL `gmx hbond` criterion (the "
        "donor–acceptor distance + the angle at the hydrogen) per frame over "
        "the SAME trajectory source stage one loaded: the donor pairs as "
        "`donor:hydrogen`, the acceptor indices, the charged-atom lists for "
        "the salt lane (both or neither), and the three cutoffs at the "
        "engine's own defaults. The index ranges and the donor≠hydrogen "
        "rule stay the engine's own honest 422s — surfaced verbatim."
    )
    assert en_branch["hbondDemoNote"] == (
        "the roadmap's fail-first fixture rides the inline source: six "
        "frames of eight atoms — the persistent triple (0/1/2), the "
        "decaying triple (3/4/5), the salt pair (6/7); expected timeline "
        "[2, 2, 2, 1, 1, 1]"
    )
    assert en_branch["studyTitleLabel"] == "title"
    assert en_branch["studyModeJobLabel"] == "Managed job (default)"
    assert en_branch["studyModeSyncLabel"] == "Synchronous"
    assert en_branch["cvDescriptionLead"] == "POST /api/v1/md/cv — the REAL "
    assert en_branch["cvDescriptionMid"] == (
        " engine over the SAME trajectory source stage one loaded: the CVs "
        "come EITHER as a pasted "
    )
    assert en_branch["structureDescriptionLead"] == "MD-4 — the "
    assert en_branch["structureDescriptionTail"] == (
        " the per-dihedral series + histogram (the REAL praxeolitic "
        "dihedral engine). Both unchecked keeps the answer byte-identical "
        "to the pre-MD-4 bundle — the roadmap's own regression clause."
    )
    assert en_branch["rdfRMaxLabel"] == "g(r) r_max"
    assert en_branch["dihedralBinsExplanation"] == (
        "Histogram bins over the −180°…180° torsion range; 36 bins gives "
        "10° per bin."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "GET /api/v1/md/catalog" in fa_branch["catalogDescription"]
    assert "RMSD/RMSF/Rg/Q/PCA" in fa_branch["analysisTrajectoryMetricsLabel"]
    assert "`.xvg`" in fa_branch["analysisXvgStatsLabel"]
    assert "ANM" in fa_branch["analysisEnmLabel"]
    assert "PCA" in fa_branch["analysisPcaLabel"]
    assert "PLIF" in fa_branch["analysisPlifLabel"]
    assert "PLUMED" in fa_branch["analysisCvLabel"]
    for token in ("POST /api/v1/md/hbond", "gmx hbond", "donor:hydrogen"):
        assert token in fa_branch["hbondCardDescription"], (
            f"the {token} token left the Persian hbond description"
        )
    assert "H-bond" in fa_branch["hbondTimelineCheckLabel"]
    assert "salt-bridge" in fa_branch["saltTimelineCheckLabel"]
    assert "donor:hydrogen" in fa_branch["hbondDonorsLabel"]
    assert "gmx hbond" in fa_branch["hbondDistanceCutoffExplanation"]
    assert "HBD/HBA/HYD/POS/NEG/PI" in fa_branch["plifCardDescription"]
    assert "index:TYPE" in fa_branch["plifLigandLabel"]
    assert "0:HBD" in fa_branch["plifLigandPlaceholder"]
    assert "PLUMED" in fa_branch["cvCardTitle"]
    assert "POST /api/v1/md/cv" in fa_branch["cvDescriptionLead"]
    assert "PLUMED" in fa_branch["cvModePlumedLabel"]
    assert "JSON" in fa_branch["cvModeStructuredLabel"]
    assert "label: ACTION KEY=VALUE" in fa_branch["cvDefinitionsPlaceholder"]
    assert "CVTable" in fa_branch["cvDemoNote"]
    assert "COLVAR" in fa_branch["cvDemoNote"]
    assert "g(r)" in fa_branch["structureCardTitle"]
    assert "dihedrals" in fa_branch["structureCardTitle"]
    assert "MD-4" in fa_branch["structureDescriptionLead"]
    assert "praxeolitic" in fa_branch["structureDescriptionTail"]
    assert "MD-4" in fa_branch["structureDescriptionTail"]
    assert "r_max" in fa_branch["rdfRMaxLabel"]
    assert "r_max" in fa_branch["rdfBinsExplanation"]
    for token in ("r_max", "V_sphere/V_box"):
        assert token in fa_branch["rdfNormalizationNote"], (
            f"the {token} token left the Persian normalization note"
        )
    assert "ProDy" in fa_branch["enmCutoffExplanation"]
    assert "kT/γ" in fa_branch["enmGammaExplanation"]
    assert "PC1 × PC2" in fa_branch["pcaComponentsExplanation"]
    assert "[2, 2, 2, 1, 1, 1]" in fa_branch["hbondDemoNote"]
    assert "H-bond" in fa_branch["hbondDonorsAria"]
    assert "salt-bridge" in fa_branch["saltPositiveAria"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # the three digit-keyed segments the flat parser drops: the EN raw
    # lines pinned verbatim (the segments around the machine <code>
    # tokens); the FA keys present with the route path Latin inside
    for raw_pin in (
        '    structureDescriptionMid1: " selections on POST /api/v1/md/analyze (and the study job): ",',
        '    structureDescriptionMid2: " adds the time-averaged g(r) curve over two atom groups (the REAL",',
        '    structureDescriptionMid3: " engine; the groups may overlap — a self g(r) is the gmx rdf default, its zero-distance self pairs honestly included),",',
    ):
        assert raw_pin in _read(I18N / "en.ts"), raw_pin
    fa_raw = _read(I18N / "fa.ts")
    assert '    structureDescriptionMid1: " رویِ POST /api/v1/md/analyze (و کارِ مطالعه): ",' in fa_raw
    assert '    structureDescriptionMid2: " منحنیِ g(r)' in fa_raw
    assert '    structureDescriptionMid3: "؛' in fa_raw


def test_the_md_select_analysis_ride_is_pinned() -> None:
    """The MD Select Analysis stage lane's vitest twin carries the
    frozen-anchor, catalog-row, loading/error-state, machine-selection,
    request-payload, runtime-switch, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDSelectAnalysis.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdSelectAnalysis.catalogTitle",
        "en.mdSelectAnalysis.catalogDescription",
        "en.mdSelectAnalysis.hbondCardDescription",
        "en.mdSelectAnalysis.structureDescriptionLead",
        "en.mdSelectAnalysis.hbondDemoNote",
        "fa.mdSelectAnalysis.catalogTitle",
        "fa.mdSelectAnalysis.hbondDonorsLabel",
        "fa.mdSelectAnalysis.rdfBinsLabel",
        "fa.mdSelectAnalysis.hbondUncheckedNote",
        "Object.keys(fa.mdSelectAnalysis)",
        "toHaveLength(93)",
        "the catalog route refused the GET",
        '[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}]',
        "0:1, 3:4",
        "12.045, 1.209, 1.542",
        '["rdf", "dihedrals"]',
        "trajectory",
        "pharmaml.md.trajectory + pharmaml.md.metrics",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-dynamics"]["select-analysis"]',
        "renderAtStage",
        "gotoStage",
        "mdMocks.hbond",
        "mdMocks.enm",
        "mdMocks.analyze",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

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

"""r554 — the PK/PD Configure Parameters stage lane guards (the
``pkpdConfigure`` branch, the twin, and the ride). Staged by the
batch-C wave-2 authoring agent for the main session to land; expects
the main file's existing ``_read`` / ``_ts_branch`` / ``SRC`` /
``I18N`` / ``FRONTEND`` helpers to be in scope — reused, never
redefined. The ``PKPD_PAGE`` constant re-asserts the r553 Diagnostics
guard's own definition (the identical value, a safe re-binding)."""

PKPD_PAGE = SRC / "features" / "pkpd" / "PKPDPage.tsx"


def _amr_ml_stage_region(src: str) -> str:
    """The ML stage's own slice of the Bacteriology page — from the
    stage function's gate to the Reports stage's gate (the region
    carries the amr-ml-roc figure card's call site at its tail)."""
    start = src.find("function MlStage()")
    assert start != -1, "the ML stage gate left the page"
    end = src.find("function ReportsStage()", start)
    assert end != -1, "the reports stage gate left the page"
    return src[start:end]


def test_the_amr_ml_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its ML stage — the leakage-
    controlled training card (the title, the description, the task
    label, the features lead with its machine gene list, the
    generate/train button pairs with their busy labels, the loaded-
    cohort headline with its five subject-count labels, the per-split
    metrics table's caption, seven headers and empty state, the seven-
    slot leakage-report template with its six verdict wordings, and the
    amr-ml-roc figure card's call-site title, description and seed
    label) — through the ``amrMl`` branch while every machine VALUE
    (the task registry's organism + antimicrobial names and feature
    gene symbols, the split names, the measured metrics, the subject
    counts and train-calibrated threshold, the backend's own note and
    caveat strings, the ml/cohort/train request payloads, and the POST
    /api/v1/amr/figures/{family} family token) stays machine — a
    re-frozen English literal in the region is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrMl" in src
    assert "mlStrings" in src, "the lane var left the region top"
    region = _amr_ml_stage_region(src)

    # the lookup render sites — one pin per key of the branch (33)
    for pin in (
        "mlStrings.title",
        "mlStrings.description",
        "mlStrings.taskLabel",
        "mlStrings.featuresTemplate",
        "mlStrings.generatingLabel",
        "mlStrings.generateCohortButton",
        "mlStrings.trainingLabel",
        "mlStrings.trainButton",
        "mlStrings.cohortLoadedTemplate",
        "mlStrings.isolatesLabel",
        "mlStrings.subjectsLabel",
        "mlStrings.internalLabel",
        "mlStrings.externalLabel",
        "mlStrings.discordantLabel",
        "mlStrings.metricsCaption",
        "mlStrings.splitHeader",
        "mlStrings.isolatesHeader",
        "mlStrings.accuracyHeader",
        "mlStrings.balancedAccHeader",
        "mlStrings.sensHeader",
        "mlStrings.specHeader",
        "mlStrings.aurocHeader",
        "mlStrings.metricsEmpty",
        "mlStrings.leakageReportTemplate",
        "mlStrings.overlapNone",
        "mlStrings.overlapLeaked",
        "mlStrings.externalYesLeak",
        "mlStrings.externalNoHeldOut",
        "mlStrings.repeatYesVerified",
        "mlStrings.repeatNo",
        "mlStrings.rocTitle",
        "mlStrings.rocDescription",
        "mlStrings.rocSeedLabel",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the task pair, the registry
    # request, and the seed's own request payload ride the backend's
    # shapes verbatim
    for request_pin in (
        ".mlTasks()",
        "generateMlCohort({",
        "tax_id: task.tax_id",
        "antimicrobial: task.antimicrobial",
        "trainMl({ organism: task.organism, antimicrobial: task.antimicrobial })",
        'families={["amr-ml-roc"]}',
        "tax_id: 562,",
        'antimicrobial: "ceftriaxone",',
        "n_subjects: 40,",
        'organism: "Escherichia coli",',
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the report echoes and the measured machine values stay machine
    # (composed at render time from the payloads, never frozen)
    for machine_pin in (
        "{t.organism} + {t.antimicrobial}",
        'task.feature_genes.join(", ")',
        "m.split",
        "m.accuracy.toFixed(3)",
        'm.auroc === null ? "\u2014" : m.auroc.toFixed(3)',
        "cohort.note",
        "run.caveat",
        "run.decision_threshold.toFixed(3)",
        "String(run.leakage_report.n_train_subjects)",
        "String(run.leakage_report.n_holdout_subjects)",
        "String(run.leakage_report.n_external_subjects)",
        "subject_overlap_empty",
        "external_in_train",
        "repeat_isolates_grouped",
        'setBusy("cohort")',
        'setBusy("train")',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the shared figure card's own chrome is the r556 lane's
    # and never re-froze here)
    for refusal in (
        "AMR machine learning \u2014 leakage-controlled training",
        "The organism-gated genotype",
        "repeat isolates never span sides",
        "Generate the synthetic cohort",
        "Train the model</Button>",
        "SYNTHETIC cohort loaded",
        "Per-split model metrics (train / holdout / external site-B)",
        "Leakage report \u2014 train/holdout subject overlap",
        "decision threshold (train-calibrated)",
        "AMR ML ROC / PR figure",
        "The amr-ml-roc family over this session's latest training run",
        "No trained run yet answers with the honest 422",
        "Train the demo model (Escherichia coli + ceftriaxone, synthetic)",
        "features: {task.feature_genes.join(",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the busy labels, the small header/row labels,
    # the verdict wordings)
    for refusal in (
        '"Generating\u2026"',
        '"Training\u2026"',
        "            Task\n",
        '"Isolates"',
        '"Subjects"',
        '"Internal"',
        '"External"',
        '"Discordant"',
        '"Split"',
        '"Accuracy"',
        '"Balanced acc."',
        '"Sens."',
        '"Spec."',
        '"AUROC"',
        'empty="no metrics"',
        '"none (verified)"',
        '"LEAKED"',
        '"yes (LEAK)"',
        '"no (held out)"',
        '"yes (verified)"',
        '"no"',
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_ml_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrMl`` branch with the identical
    flat key inventory (33 letter-keyed entries — no digit-keyed
    drops); the English values are the pre-flight literals verbatim
    (the frozen anchors); the Persian is a real translation with the
    machine tokens (SYNTHETIC, site-B, train, holdout, external site-B,
    external, AUROC, ROC/PR, amr-ml-roc, 422, Escherichia coli,
    ceftriaxone) kept Latin inside the Persian prose — every Persian
    value carries Arabic-script characters (no exemptions: the verdict
    wordings and the subject-count labels are this page's own chrome,
    and the lone metric token rides Latin inside its Persian header,
    the ``amrGenomics`` N50 pattern)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrMl")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrMl")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 33

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "AMR machine learning \u2014 leakage-controlled training"
    assert en_branch["description"] == (
        "The organism-gated genotype\u2192phenotype prediction lane: the "
        "split is grouped by subject (repeat isolates never span sides), "
        "the external site-B cohort is held out of training, and the "
        "decision threshold is calibrated on the training split only. "
        "Cohorts are clearly-labelled SYNTHETIC demo data \u2014 no "
        "clinical claim."
    )
    assert en_branch["featuresTemplate"] == "features: {0}"
    assert en_branch["generatingLabel"] == "Generating\u2026"
    assert en_branch["generateCohortButton"] == "Generate the synthetic cohort"
    assert en_branch["trainingLabel"] == "Training\u2026"
    assert en_branch["trainButton"] == "Train the model"
    assert en_branch["cohortLoadedTemplate"] == "{0} \u2014 SYNTHETIC cohort loaded"
    assert en_branch["metricsCaption"] == (
        "Per-split model metrics (train / holdout / external site-B)"
    )
    assert en_branch["metricsEmpty"] == "no metrics"
    assert en_branch["leakageReportTemplate"] == (
        "Leakage report \u2014 train/holdout subject overlap: {0}; "
        "external site in training: {1}; repeat isolates grouped: {2}; "
        "subjects train/holdout/external: {3}/{4}/{5}; decision "
        "threshold (train-calibrated): {6}."
    )
    assert en_branch["overlapNone"] == "none (verified)"
    assert en_branch["overlapLeaked"] == "LEAKED"
    assert en_branch["externalYesLeak"] == "yes (LEAK)"
    assert en_branch["externalNoHeldOut"] == "no (held out)"
    assert en_branch["repeatYesVerified"] == "yes (verified)"
    assert en_branch["repeatNo"] == "no"
    assert en_branch["rocTitle"] == "AMR ML ROC / PR figure"
    assert en_branch["rocSeedLabel"] == (
        "Train the demo model (Escherichia coli + ceftriaxone, synthetic)"
    )
    assert en_branch["rocDescription"] == (
        "The amr-ml-roc family over this session's latest training run: "
        "the ROC and precision-recall curves plus the calibration "
        "context, drawn from the run's REAL per-row evaluation scores "
        "(holdout + external site-B \u2014 train rows are deliberately "
        "not an evaluation surface). No trained run yet answers with "
        "the honest 422; the demo seed below generates the synthetic "
        "cohort and trains the model."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("site-B", "SYNTHETIC"):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    assert "SYNTHETIC" in fa_branch["cohortLoadedTemplate"]
    assert "train / holdout / external site-B" in fa_branch["metricsCaption"]
    assert "train/holdout" in fa_branch["leakageReportTemplate"]
    assert "train/holdout/external" in fa_branch["leakageReportTemplate"]
    assert "AUROC" in fa_branch["aurocHeader"]
    for token in ("amr-ml-roc", "422", "holdout", "external site-B", "train"):
        assert token in fa_branch["rocDescription"], (
            f"the {token} token left the Persian ROC description"
        )
    for token in ("Escherichia coli", "ceftriaxone"):
        assert token in fa_branch["rocSeedLabel"], (
            f"the {token} token left the Persian seed label"
        )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters — no exemptions in this branch)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_amr_ml_ride_is_pinned() -> None:
    """The ML stage lane's vitest twin carries the frozen-anchor,
    idle-state, cohort-drive, training-drive, empty-state, busy-label,
    error-path-with-retry, figure round-trip, seed-drive, runtime-
    switch, Persian-from-start, and data-guard assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrMl.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine task registry, the machine request payloads, the machine
    # reports, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrMl.title",
        "en.amrMl.description",
        "en.amrMl.taskLabel",
        "en.amrMl.featuresTemplate",
        "en.amrMl.generatingLabel",
        "en.amrMl.generateCohortButton",
        "en.amrMl.trainingLabel",
        "en.amrMl.trainButton",
        "en.amrMl.cohortLoadedTemplate",
        "en.amrMl.metricsEmpty",
        "en.amrMl.leakageReportTemplate",
        "en.amrMl.rocTitle",
        "en.amrMl.rocDescription",
        "en.amrMl.rocSeedLabel",
        "fa.amrMl.title",
        "fa.amrMl.generateCohortButton",
        "fa.amrMl.cohortLoadedTemplate",
        "fa.amrMl.featuresTemplate",
        "fa.amrMl.leakageReportTemplate",
        "Object.keys(fa.amrMl)",
        "stageVocabulary",
        "mlTasks",
        "Escherichia coli + ceftriaxone",
        "Enterococcus faecalis + vancomycin",
        "blaCTX-M, blaSHV, blaTEM",
        "vanA, vanB",
        "external-site-B",
        "0.900",
        "0.500",
        "amr-ml-roc",
        "tax_id: 562",
        "n_subjects: 40",
        "SYNTHETIC ML cohort \u2014 deterministic",
        "no supported ML task",
        "holdout: n=14, AUROC=0.929",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0648\u0632\u0634\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "digest verified: ab12cd34ef56ab12\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# r545 (the thirty-rounds firing continuing — the docking completion
# pass; the ``dockingLigands`` + ``dockingReceptor`` branch + page ride
# landed by the concurrent authoring session, THIS is the verification
# layer) — the Docking page-body's two opening lanes' guards: the
# Select Ligands + Prepare Ligands stages lane (the ``dockingLigands``
# branch, the DockingLigands twin, and the ride) and the Prepare
# Receptor stage lane (the ``dockingReceptor`` branch, the
# DockingReceptorGrid twin, and the ride). Staged for
# tests/test_frontend_i18n.py — the module constants _read, _ts_branch,
# SRC, I18N, FRONTEND, DOCKING_PAGE and DOCKING_CLIENT already exist
# there (reused, never redefined). The lanes' own constants are defined
# fresh here (no other guard has claimed them yet).

DOCKING_LIGANDS_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "docking"
    / "__tests__"
    / "DockingLigands.i18n.test.tsx"
)
DOCKING_RECEPTOR_TWIN = (
    FRONTEND
    / "src"
    / "features"
    / "docking"
    / "__tests__"
    / "DockingReceptorGrid.i18n.test.tsx"
)


def _ligands_region(src: str) -> str:
    """The Select Ligands + Prepare Ligands stages' region — the lane's
    two opening stages, from the ligand stage's gate to the receptor
    stage's gate; region-scoped refusals fail exactly when a literal
    returns to THIS lane's stages (the neighboring stages' own copies
    are theirs until their own lanes land)."""
    start = src.index('{stage === "ligands"')
    end = src.index('{stage === "receptor"')
    return src[start:end]


def _receptor_region(src: str) -> str:
    """The Prepare Receptor stage's region — from its stage gate to the
    binding-site-grid stage's gate; region-scoped refusals fail exactly
    when a literal returns to THIS stage (the neighboring stages' own
    copies are theirs until their own lanes land)."""
    start = src.index('{stage === "receptor"')
    end = src.index('{stage === "binding-site-grid"')
    return src[start:end]


def test_the_docking_ligands_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its two opening stages — the ligand
    list card (title, description, the textarea's aria label, the three
    count badges' templates, the request-cap note) and the ligand PDBQT
    card (title with its route-bounds description, the ligand picker
    with its empty option, the name/charge/seed labels, the prepare pair
    with its busy label, the route note, and the artifact card's
    empty-state pair with the download action) — through the
    ``dockingLigands`` branch while every machine VALUE (the SMILES
    lines and the parsed counts inside the badge slots, the artifact
    identity line, the ethanol/0 example placeholders, the digest span,
    the request keys) stays machine — a re-frozen English literal in
    the ligands lane's stage region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _ligands_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingLigands" in src
    assert "ligandStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (20)
    for pin in (
        "ligandStrings.ligandListTitle",
        "ligandStrings.ligandListDescription",
        "ligandStrings.ligandListAria",
        "ligandStrings.rowsBadgeTemplate",
        "ligandStrings.uniqueBadgeTemplate",
        "ligandStrings.duplicatesBadgeTemplate",
        "ligandStrings.capNote",
        "ligandStrings.ligandPdbqtTitle",
        "ligandStrings.ligandPdbqtDescription",
        "ligandStrings.ligandToPrepareLabel",
        "ligandStrings.pasteFirstOption",
        "ligandStrings.nameLabel",
        "ligandStrings.chargeLabel",
        "ligandStrings.seedLabel",
        "ligandStrings.embeddingLabel",
        "ligandStrings.prepareLigandButton",
        "ligandStrings.ligandRouteNote",
        "ligandStrings.downloadButton",
        "ligandStrings.ligandArtifactTitle",
        "ligandStrings.ligandArtifactDescription",
    ):
        assert pin in region, f"the lane lookup left the ligands stage: {pin}"

    # the machine VALUE stays machine — the SMILES textarea, the
    # picker's own SMILES options, the ethanol/0 example placeholders,
    # the artifact identity line + digest span, and the prepare
    # disarm all ride the machine state
    for machine_pin in (
        'placeholder="ethanol"',
        'placeholder="0"',
        "min={0}",
        "value={ligandText}",
        "value={smiles}",
        'disabled={ligandBusy || selectedSmiles === ""}',
        "ligandResult.artifact.filename",
        "ligandResult.smiles} \u00b7 {ligandResult.size_bytes} B",
        "sha256.slice(0, 16)",
        "ligandResult.artifact.artifact_id",
        "{ligandDigest}",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request the service receives rides the backend's own
    # LigandPdbqtRequest field names (the page's handler lane
    # serializes the machine option names)
    for request_pin in (
        "dockingApi.ligandPdbqt({",
        "smiles: selectedSmiles,",
        'name: ligName.trim() === "" ? null : ligName.trim(),',
        "charge: chargeValue,",
        "seed: ligSeed,",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "smiles: options.smiles,",
        "name: options.name,",
        "charge: options.charge,",
        "seed: options.seed,",
        '"/api/v1/docking/ligand/pdbqt",',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        '"Ligand list"',
        "One SMILES per row. Duplicates collapse",
        '"the ligand SMILES list"',
        "the route caps the request at 2000 SMILES",
        "The `LigandPdbqtRequest` bounds, verbatim from the route",
        "paste ligands above first\u2026",
        "name (blank = route default)",
        "charge (blank = auto)",
        '"Prepare ligand PDBQT"',
        "an invalid SMILES is the route's own honest 422",
        "The prepared ligand PDBQT registers here",
        "The ligand artifact",
        "the ligand to prepare",
        '"embedding\u2026"',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the lane's stage region (the
    # download action may ride the neighboring lanes' own branches;
    # "seed"/"Download" as bare quoted literals only re-freeze inside
    # this lane's stages)
    for refusal in (
        '"Download"',
        '"seed"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the ligands stage region: {refusal}"
        )


def test_the_docking_ligands_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingLigands`` branch with the
    identical flat key inventory (20 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors); the
    Persian is a real translation with the machine tokens (SMILES,
    PDBQT, LigandPdbqtRequest, sha256, POST
    /api/v1/docking/ligand/pdbqt, \u2264 80, \u221210\u202610,
    0\u20262\u00b3\u00b9\u22121) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingLigands")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingLigands")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 20

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["ligandListTitle"] == "Ligand list"
    assert en_branch["ligandListAria"] == "the ligand SMILES list"
    assert en_branch["rowsBadgeTemplate"] == "{0} rows"
    assert en_branch["pasteFirstOption"] == "paste ligands above first\u2026"
    assert en_branch["ligandArtifactTitle"] == "The ligand artifact"
    assert en_branch["prepareLigandButton"] == "Prepare ligand PDBQT"
    assert en_branch["capNote"] == (
        "\u2014 the route caps the request at 2000 SMILES, its own bound."
    )
    assert en_branch["ligandPdbqtDescription"] == (
        "The `LigandPdbqtRequest` bounds, verbatim from the route "
        "(name \u2264 80 chars, charge \u221210\u202610, seed "
        "0\u20262\u00b3\u00b9\u22121)."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "SMILES" in fa_branch["capNote"]
    assert "POST /api/v1/docking/ligand/pdbqt" in fa_branch["ligandRouteNote"]
    assert "LigandPdbqtRequest" in fa_branch["ligandPdbqtDescription"]
    assert "\u2264 80" in fa_branch["ligandPdbqtDescription"]
    assert "2\u00b3\u00b9\u22121" in fa_branch["ligandPdbqtDescription"]
    assert "sha256" in fa_branch["ligandArtifactDescription"]
    # identical slot sets both locales (the three badge templates)
    for key in (
        "rowsBadgeTemplate",
        "uniqueBadgeTemplate",
        "duplicatesBadgeTemplate",
    ):
        assert "{0}" in en_branch[key]
        assert "{0}" in fa_branch[key]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["embeddingLabel"] == (
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026"
    )


def test_the_docking_ligands_ride_is_pinned() -> None:
    """The Select Ligands + Prepare Ligands stages lane's vitest twin
    carries the frozen-anchor, badge-machine, prepare-click,
    request-payload, machine-artifact, busy-label, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(DOCKING_LIGANDS_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # badges, the machine request payload, the machine artifact, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingLigands.ligandListTitle",
        "en.dockingLigands.ligandListDescription",
        "en.dockingLigands.ligandListAria",
        "en.dockingLigands.prepareLigandButton",
        "en.dockingLigands.ligandArtifactTitle",
        "en.dockingLigands.embeddingLabel",
        "fa.dockingLigands.ligandRouteNote",
        "fa.dockingLigands.ligandPdbqtTitle",
        "fa.dockingLigands.prepareLigandButton",
        "fa.dockingLigands.ligandListTitle",
        "fa.dockingLigands.ligandArtifactDescription",
        "Object.keys(fa.dockingLigands)",
        '"Select Ligands"',
        "5 rows",
        "4 unique",
        "1 duplicates",
        "5 \u0631\u062f\u06cc\u0641",
        'smiles: "CCO",',
        "seed: 0,",
        "ethanol.pdbqt",
        "POST /api/v1/docking/ligand/pdbqt",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]',
        "renderAtStage",
        "gotoStage",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0647\u0645\u200c\u06af\u0630\u0627\u0631\u06cc\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_docking_receptor_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Prepare Receptor stage — the Import
    files card (title, description, the two drop-zone labels, the
    import pair with its busy label, the route note, the two note aria
    labels, the rejected-rows toggle's lead/noun/template composed
    through countedNoun), the receptor paste card (title,
    description, the textarea's aria label, the filename/format/chain
    labels, the pdbqt/pdb format options, the three cleanup
    checkboxes, the audited bad-residue checkbox with its two
    conditional tooltips, the prepare pair with its busy label, the
    route note), the near-site confirmation block (title, the {0}-slot
    body, the confirm/cancel pair), and the report card's empty-state
    pair — through the ``dockingReceptor`` branch while every machine
    VALUE (the PDBQT/PDB example text, the chain example, the report
    lines, the bad-residue records and their NEAR-the-site verdicts,
    the staged-file line, the digest span, the request keys) stays
    machine — a re-frozen English literal in the receptor stage region
    is a red test."""
    src = _read(DOCKING_PAGE)
    region = _receptor_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingReceptor" in src
    assert "receptorStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (38)
    for pin in (
        "receptorStrings.importFilesTitle",
        "receptorStrings.importFilesDescription",
        "receptorStrings.receptorStructureLabel",
        "receptorStrings.ligandStructuresLabel",
        "receptorStrings.importingLabel",
        "receptorStrings.importStructuresButton",
        "receptorStrings.importRouteNote",
        "receptorStrings.receptorImportNoteAria",
        "receptorStrings.ligandImportNoteAria",
        "receptorStrings.rejectedShowLead",
        "receptorStrings.rejectedHideLead",
        "receptorStrings.rejectedRowNoun",
        "receptorStrings.rejectedRowsTemplate",
        "receptorStrings.receptorPdbqtTitle",
        "receptorStrings.receptorPdbqtDescription",
        "receptorStrings.receptorTextAria",
        "receptorStrings.filenameLabel",
        "receptorStrings.formatLabel",
        "receptorStrings.receptorFormatAria",
        "receptorStrings.formatOptionPdbqt",
        "receptorStrings.formatOptionPdb",
        "receptorStrings.chainLabel",
        "receptorStrings.removeWatersCheck",
        "receptorStrings.keepHetatmCheck",
        "receptorStrings.stripHydrogensCheck",
        "receptorStrings.badResiduesCheck",
        "receptorStrings.badResiduesTooltipPdb",
        "receptorStrings.badResiduesTooltipOther",
        "receptorStrings.preparingLabel",
        "receptorStrings.prepareReceptorButton",
        "receptorStrings.receptorRouteNote",
        "receptorStrings.badResConfirmTitle",
        "receptorStrings.badResConfirmBodyTemplate",
        "receptorStrings.badResConfirmButton",
        "receptorStrings.cancelButton",
        "receptorStrings.downloadButton",
        "receptorStrings.receptorArtifactTitle",
        "receptorStrings.receptorArtifactDescription",
    ):
        assert pin in region, f"the lane lookup left the receptor stage: {pin}"

    # the machine VALUE stays machine — the import suffix whitelists,
    # the PDBQT example text, the chain example, the reject rows, the
    # report lines with their NEAR-the-site verdicts, the countedNoun
    # composition, and the pdbqt/pdb option values
    for machine_pin in (
        'accept=".pdb,.pdbqt,.cif,.mmcif"',
        'accept=".sdf,.mol,.smi,.smiles"',
        'placeholder="REMARK  Name = receptor&#10;ATOM      1  CA  ALA A   1 ..."',
        'placeholder="A"',
        "value={receptorText}",
        "row {row.row}",
        "\u2014 {row.input}: {row.reason}",
        'value="pdbqt"',
        'value="pdb"',
        "mode {receptorResult.report.mode}",
        "input_atoms} input atoms",
        "output_atoms} output atoms",
        "waters removed",
        "hydrogens_removed} hydrogens",
        "\u2014 NEAR the binding site",
        "bad_residue_atoms[rid]",
        "bad_residues_near_site.includes(rid)",
        "countedNoun(",
        "bad_residues_removed} bad",
        'chains.join(", ") || "\u2014"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the requests the services receive ride the backend's own
    # ReceptorPrepareRequest field names + the multipart import parts
    # (the page's handler lanes serialize the machine option names; the
    # near-site confirmation gate rides the route's own 422 shape)
    for request_pin in (
        "dockingApi.receptorPrepare({",
        "pdbqtText: receptorText,",
        "format: receptorFormat,",
        'filename: receptorFilename.trim() === "" ? "receptor.pdbqt" : receptorFilename.trim(),',
        "removeWaters,",
        "keepHetatm,",
        'chain: receptorChain.trim() === "" ? null : receptorChain.trim(),',
        "stripHydrogens,",
        'allowBadRes: receptorFormat === "pdb" && allowBadRes,',
        "bindingSite: {",
        "confirmBadRes,",
        "badResConfirmation(error)",
        "dockingApi.importStructures({",
        "receptor: receptorImport !== null ? receptorImport.file : null,",
        "ligand: ligandImport !== null ? ligandImport.file : null,",
        "unsupported file type",
        "imported from file:",
        "the mmCIF lane the paste toggle does not carry",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "pdbqt_text: options.pdbqtText,",
        "remove_waters: options.removeWaters,",
        "keep_hetatm: options.keepHetatm,",
        "strip_hydrogens: options.stripHydrogens,",
        "allow_bad_res: options.allowBadRes,",
        "confirm_bad_res: options.confirmBadRes === true,",
        '"/api/v1/docking/receptor/prepare",',
        'form.append("receptor", options.receptor, options.receptor.name);',
        'form.append("ligand", options.ligand, options.ligand.name);',
        '"/api/v1/docking/import",',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        "and ligand (.sdf / .mol / .smi) files, uploaded and validated server-side",
        '"receptor structure"',
        '"ligand structures"',
        '"importing\u2026"',
        '"Import structures"',
        "sync by design; a wrong suffix is the route's own 415",
        "an unparseable molecule its 422",
        '"Receptor PDBQT text"',
        "Paste the receptor PDBQT; the preparation runs server-side",
        '"the pasted receptor text"',
        '"pdbqt \u2014 passthrough re-filter"',
        '"pdb \u2014 the Meeko lane"',
        "chain (blank = all)",
        '"remove waters"',
        '"keep HETATM"',
        '"strip hydrogens"',
        '"auto-remove bad residues (audited)"',
        "residues Meeko's templates cannot match",
        "every removal is named and atom-counted in the report",
        "removals near the stage-4 grid center require an explicit confirmation",
        '"Only the pdb (Meeko) lane can hit broken residue templates"',
        '"preparing\u2026"',
        '"Prepare receptor"',
        "the request fields are the route's own `ReceptorPrepareRequest` fields",
        '"Confirm removal near the binding site"',
        "The bad-residue fallback would remove residues",
        "Deleting structure inside the docking site changes the physics",
        '"Confirm removal and prepare"',
        '"The receptor report + artifact"',
        "The preparation audit (input/output atoms, removed waters/hydrogens, chains)",
        "the cleaned receptor artifact register here",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the stage region (the page's
    # own top comment carries an "Import files" mention, and the
    # download/cancel/toggle nouns may ride the neighboring lanes' own
    # branches — a quoted literal only re-freezes inside this stage)
    for refusal in (
        '"Import files"',
        '"Cancel"',
        '"Download"',
        '"Show"',
        '"Hide"',
        '"row"',
        '"filename"',
        '"format"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the receptor stage region: {refusal}"
        )


def test_the_docking_receptor_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingReceptor`` branch with the
    identical flat key inventory (38 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (pdbqt, pdb, Meeko,
    HETATM, AD4, Gasteiger, prepare_protein, RDKit, SMILES, POST
    /api/v1/docking/import, POST /api/v1/docking/receptor/prepare,
    part25, ReceptorPrepareRequest) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingReceptor")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingReceptor")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 38

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["importFilesTitle"] == "Import files"
    assert en_branch["importStructuresButton"] == "Import structures"
    assert en_branch["receptorTextAria"] == "the pasted receptor text"
    assert en_branch["rejectedRowsTemplate"] == "the {0} rejected {1}"
    assert en_branch["rejectedRowNoun"] == "row"
    assert en_branch["formatOptionPdbqt"] == "pdbqt \u2014 passthrough re-filter"
    assert en_branch["badResiduesCheck"] == "auto-remove bad residues (audited)"
    assert en_branch["badResConfirmTitle"] == (
        "Confirm removal near the binding site"
    )
    assert en_branch["badResConfirmButton"] == "Confirm removal and prepare"
    assert en_branch["cancelButton"] == "Cancel"
    assert en_branch["downloadButton"] == "Download"
    assert en_branch["receptorArtifactTitle"] == "The receptor report + artifact"
    assert en_branch["badResiduesTooltipOther"] == (
        "Only the pdb (Meeko) lane can hit broken residue templates."
    )
    assert en_branch["badResConfirmBodyTemplate"] == (
        "The bad-residue fallback would remove residues whose centroid "
        "falls inside the stage-4 grid box ({0}). Deleting structure "
        "inside the docking site changes the physics of every pose "
        "scored there."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "POST /api/v1/docking/import" in fa_branch["importRouteNote"]
    assert "prepare_protein" in fa_branch["importFilesDescription"]
    assert "RDKit" in fa_branch["importFilesDescription"]
    assert "Meeko" in fa_branch["formatOptionPdb"]
    assert "Meeko" in fa_branch["badResiduesTooltipPdb"]
    assert "part25" in fa_branch["badResiduesTooltipPdb"]
    assert "HETATM" in fa_branch["keepHetatmCheck"]
    assert "ReceptorPrepareRequest" in fa_branch["receptorRouteNote"]
    assert "POST /api/v1/docking/receptor/prepare" in fa_branch["receptorRouteNote"]
    assert "Gasteiger" in fa_branch["receptorRouteNote"]
    # identical slot sets both locales (the toggle + confirmation
    # templates — the counted noun fills the {1} slot)
    assert "{0}" in en_branch["rejectedRowsTemplate"]
    assert "{1}" in en_branch["rejectedRowsTemplate"]
    assert "{0}" in fa_branch["rejectedRowsTemplate"]
    assert "{1}" in fa_branch["rejectedRowsTemplate"]
    assert "{0}" in en_branch["badResConfirmBodyTemplate"]
    assert "{0}" in fa_branch["badResConfirmBodyTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["preparingLabel"] == (
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0627\u062f\u0647\u200c\u0633\u0627\u0632\u06cc\u2026"
    )


def test_the_docking_receptor_ride_is_pinned() -> None:
    """The Prepare Receptor stage lane's vitest twin (named
    DockingReceptorGrid — it also carries the absorbed binding-site
    grid stage's dictionary-ride assertions) carries the
    frozen-anchor, import-drive, rejected-rows-toggle, runtime-switch,
    Persian-from-start, near-site-template, and data-guard assertions
    so the ride cannot silently regress to page-local literals."""
    twin = _read(DOCKING_RECEPTOR_TWIN)
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine import + reject rows, the countedNoun composition, the
    # runtime switch, the Persian drive, the grid stage's absorbed
    # assertions, the data guards)
    for pin in (
        "en.dockingReceptor.importFilesTitle",
        "en.dockingReceptor.importFilesDescription",
        "en.dockingReceptor.receptorStructureLabel",
        "en.dockingReceptor.ligandStructuresLabel",
        "en.dockingReceptor.importStructuresButton",
        "en.dockingReceptor.importRouteNote",
        "en.dockingReceptor.receptorPdbqtTitle",
        "en.dockingReceptor.receptorTextAria",
        "en.dockingReceptor.formatOptionPdbqt",
        "en.dockingReceptor.badResiduesCheck",
        "en.dockingReceptor.receptorArtifactTitle",
        "en.dockingReceptor.badResConfirmBodyTemplate",
        "fa.dockingReceptor.importFilesTitle",
        "fa.dockingReceptor.receptorPdbqtTitle",
        "fa.dockingReceptor.badResiduesCheck",
        "fa.dockingReceptor.receptorRouteNote",
        "fa.dockingReceptor.rejectedRowsTemplate",
        "fa.dockingReceptor.rejectedRowNoun",
        '"Prepare Receptor"',
        '"Define Binding Site/Grid"',
        "Show the 2 rejected rows",
        "row 3",
        "broken_record",
        "ligand structures file",
        "receptor.pdbqt",
        "POST /api/v1/docking/import",
        "countedNoun",
        "grid provenance",
        "auto grid source",
        "en.dockingBindingSiteGrid.manualBoxTitle",
        "Object.keys(fa[branch])",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]',
        "renderAtStage",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0627\u062f\u0647\u200c\u0633\u0627\u0632\u06cc\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r546 — the thirty-rounds firing continuing, the docking
# completion pass) — the two remaining Docking page-body lanes' six i18n
# drift guards. The lanes' dictionary branches (``dockingEngineDock`` — 58
# keys, the Configure Engine + Run Docking stages — and
# ``dockingResultsExport`` — 83 keys, the four closing stages) and the page
# rides (the stage regions in DockingPage.tsx) were landed by the concurrent
# authoring session; this staging file is the verification layer. The vitest
# twins ``DockingEngineDock.i18n.test.tsx`` and
# ``DockingResultsExport.i18n.test.tsx`` are the runtime halves.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND, DOCKING_PAGE and DOCKING_CLIENT already
# exist there (claimed by the r544 binding-site guards; reused, never
# redefined). The lanes' two region helpers are defined fresh below (no
# other guard has claimed them yet).


def _engine_dock_region(src: str) -> str:
    """The Configure Engine + Run Docking stages' region — from the engine
    stage's gate to the Inspect Poses stage's gate (the two stages the
    ``dockingEngineDock`` branch serves); region-scoped refusals fail
    exactly when a pre-flight literal returns to THESE two stages' region
    (the neighboring stages' own copies are untouched by this lane)."""
    start = src.index('{stage === "engine" && (')
    end = src.index('{stage === "poses" && (')
    return src[start:end]


def _results_export_region(src: str) -> str:
    """The four closing stages' region — from the Inspect Poses stage's
    gate to the shell's closing tag (the poses, interactions, visualize and
    export stages the ``dockingResultsExport`` branch serves); the slice
    the region-scoped re-frozen-literal refusals police."""
    start = src.index('{stage === "poses" && (')
    end = src.index("</WorkflowShell>")
    return src[start:end]


def test_the_docking_engine_dock_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Configure Engine + Run Docking stages
    — the engine catalog table with its five column headers and its
    loading/empty states, the benchmark objective evaluator card (title,
    description, the three field labels, the busy/button pair, the route
    note), the no-engine boundary note (lead + body over the un-launchable
    catalog), the docking-parameters card (title, description, the
    engine/mode labels with their prose-bearing options, the spacing field
    with its aria + suggested lead + classic title + set template + npts
    note, the five SuggestedValueInput pairs, the dock pair with its busy
    label, the spacing-blocked pointer, the job-mode honesty paragraph,
    the relay label, the progress empty note, the needs-inputs pointer)
    and the durable-campaign card (title, description, the id label +
    aria, the ligand-blocks label split around the machine marker span,
    the blocks' aria, the skip-existing checkbox, the submit/census pair
    with its busy label, the heuristic note, the relay label) — through
    the ``dockingEngineDock`` branch while every machine VALUE (the
    engine names and boundary notes, the vina/autodock4 and job/sync
    option tokens, the yes/no cells, the platform · DOCKSTRING ·
    objectives line, the box/route report lines, the job.progress envelope
    line, the census and result lines, the campaign table headers, the
    sample campaign marker, and the request payloads) stays machine — a
    re-frozen English literal in the two stages' region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _engine_dock_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingEngineDock" in src
    assert "engineDockStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (58)
    for pin in (
        "engineDockStrings.headerEngine",
        "engineDockStrings.headerBundled",
        "engineDockStrings.headerBinary",
        "engineDockStrings.headerLaunchable",
        "engineDockStrings.headerBoundaryNote",
        "engineDockStrings.enginesCatalogLoading",
        "engineDockStrings.enginesCatalogEmpty",
        "engineDockStrings.objectiveTitle",
        "engineDockStrings.objectiveDescription",
        "engineDockStrings.objectiveLabel",
        "engineDockStrings.objectiveScoresLabel",
        "engineDockStrings.objectiveQedLabel",
        "engineDockStrings.evaluatingLabel",
        "engineDockStrings.objectiveButton",
        "engineDockStrings.objectiveRouteNote",
        "engineDockStrings.noEngineLead",
        "engineDockStrings.noEngineBody",
        "engineDockStrings.dockParamsTitle",
        "engineDockStrings.dockParamsDescription",
        "engineDockStrings.engineLabel",
        "engineDockStrings.modeLabel",
        "engineDockStrings.modeOptionJob",
        "engineDockStrings.modeOptionSync",
        "engineDockStrings.spacingLabel",
        "engineDockStrings.spacingAria",
        "engineDockStrings.suggestedLead",
        "engineDockStrings.spacingClassicTitle",
        "engineDockStrings.spacingSetTitleTemplate",
        "engineDockStrings.nptsNote",
        "engineDockStrings.exhaustivenessLabel",
        "engineDockStrings.exhaustivenessExplanation",
        "engineDockStrings.numModesLabel",
        "engineDockStrings.numModesExplanation",
        "engineDockStrings.workersLabel",
        "engineDockStrings.workersExplanation",
        "engineDockStrings.seedLabel",
        "engineDockStrings.seedExplanation",
        "engineDockStrings.timeoutLabel",
        "engineDockStrings.timeoutExplanation",
        "engineDockStrings.runningLabel",
        "engineDockStrings.dockButton",
        "engineDockStrings.spacingBlockedNote",
        "engineDockStrings.jobModeNote",
        "engineDockStrings.dockRelayLabel",
        "engineDockStrings.progressEmptyNote",
        "engineDockStrings.dockNeedsNote",
        "engineDockStrings.campaignTitle",
        "engineDockStrings.campaignDescription",
        "engineDockStrings.campaignIdLabel",
        "engineDockStrings.campaignIdAria",
        "engineDockStrings.campaignLigandsLead",
        "engineDockStrings.campaignLigandsTail",
        "engineDockStrings.campaignLigandsAria",
        "engineDockStrings.campaignSkipExistingCheck",
        "engineDockStrings.campaignButton",
        "engineDockStrings.campaignCensusButton",
        "engineDockStrings.campaignNote",
        "engineDockStrings.campaignRelayLabel",
    ):
        assert pin in region, f"the lane lookup left the stage region: {pin}"

    # the machine VALUE stays machine — the engine option tokens, the
    # yes/no verdict cells (two), the em-dash binary fallback, the
    # platform · DOCKSTRING · objectives line, the dock route span, the
    # job.progress envelope line, the machine row/campaign table headers,
    # the census and result lines, the sample campaign marker, and the
    # five suggestion lists (the route's own declarations mirrored
    # verbatim)
    for machine_pin in (
        '<option value="vina">vina</option>',
        '<option value="autodock4">autodock4</option>',
        '{entry.binary ?? "\u2014"}',
        "platform {enginesCatalog.platform} \u00b7 DOCKSTRING",
        "POST /api/v1/docking/dock \u2014 {ligands.length} ligands",
        "{dockProgress.length} job.progress envelopes",
        "dockRowColumns.map((header)",
        '["log", "ok", "skipped", "seconds", "error"]',
        "the census: {campaignCensus.total} ligands",
        "(the resume lane)",
        'placeholder={"=== lig1 ===',
        "SUGGESTED_SPACINGS.map((value)",
        "suggestions={[8, 16, 32, 64]}",
        "suggestions={[1, 9, 20]}",
        "suggestions={[1, 2, 4]}",
        "suggestions={[0, 42, 123]}",
        "suggestions={[600, 1800, 3600]}",
        'data-testid="campaign-submit"',
        'data-testid="campaign-census-read"',
        "formatValue(row[column])",
        "{dockRowsView.n_ligands} ligands \u00b7 {dockRowsView.n_ok} ok \u00b7",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"
    assert region.count('? "yes" : "no"') == 2, (
        "a yes/no verdict cell left the catalog"
    )

    # the request vocabulary rides the backend's own DockRequest /
    # campaign shapes (the page's handler lanes serialize the machine
    # option names; the client serializes the wire keys)
    for request_pin in (
        "dockingApi.dock({",
        "smiles: ligands,",
        "receptorPdbqt: receptorText,",
        "engine: dockEngine,",
        "mode: dockMode,",
        "gridProvenance,",
        "dockingApi.campaignSubmit({",
        "skipExisting: campaignSkipExisting,",
        "dockingApi.campaignCensus(",
        "dockingApi.dockstringObjective({",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "receptor_pdbqt: options.receptorPdbqt,",
        "exhaustiveness: options.exhaustiveness,",
        "num_modes: options.numModes,",
        "skip_existing: options.skipExisting,",
        '"/api/v1/docking/dock"',
        '"/api/v1/docking/campaign"',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that moved
    # into the dictionary (the distinctive forms, scoped to the two
    # stages' region: the objective card, the boundary note, the
    # parameters card, the five explanations, the mode options' prose,
    # the spacing lane, the honesty notes, and the campaign card)
    for refusal in (
        "Benchmark objective evaluator",
        "The DOCKSTRING original objectives over precomputed docking scores",
        "the objective's own required score keys",
        "scores \u2014 one KEY value per line",
        "stays fully usable whatever the engine boundary says",
        "No docking engine launches on this host.",
        "The catalog's own boundary notes, verbatim from the engines endpoint",
        "A docking result is never faked",
        "Docking parameters",
        "The engine, search depth, and run limits for one dock request",
        "job (tracked)",
        "sync (direct answer)",
        "spacing (\u00c5) \u2014 AutoDock4 grids",
        "the AutoGrid classic default",
        "set spacing to {0} \u00c5",
        "npts = round(size / spacing) + 1 per axis",
        "How many independent docking searches run per ligand",
        "Docking poses to keep per ligand",
        "Parallel dock processes",
        "The docking RNG seed",
        "Wall-clock ceiling per dock run",
        "the dock request is blocked until the grid spacing is valid",
        "Job mode is the default",
        ("the backend's own progress callback drives one job.progress "
         "envelope per finished ligand"),
        "The dock lane needs the ligand list (stage 1)",
        "The durable, resumable campaign (DOCK-2)",
        "the REAL run_vina_batch with skip-existing resume",
        "skip existing (the resume lane)",
        "Run the campaign",
        "read the census",
        "campaign id (blank = mint a new durable campaign)",
        "the campaign ligands (one",
        "marked PDBQT block per ligand)",
        "The campaign rides the same box + spacing the dock lane carries",
        "its stated caveat",
        "loading the engine catalog\u2026",
        "the engine catalog carried no entries",
        "the campaign result relay",
        "the dock rows relay",
        "evaluating\u2026",
        "running\u2026",
        "Dock ligands",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the engine/dock region: {refusal}"
        )


def test_the_docking_engine_dock_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingEngineDock`` branch with the
    identical flat key inventory (58 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    &apos; entity normalized to the rendered apostrophe); the Persian is
    a real translation with the machine tokens (DOCKSTRING, Vina,
    AutoDock4, AutoGrid, kcal/mol, npts, Å, 422, DOCK-2, job.progress,
    COMPLETED, CANCELLED, run_vina_batch, campaign_id, DockRequest, POST
    /api/v1/docking/...) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingEngineDock")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingEngineDock")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 58

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["dockParamsTitle"] == "Docking parameters"
    assert en_branch["objectiveTitle"] == "Benchmark objective evaluator"
    assert en_branch["objectiveButton"] == "Evaluate objective"
    assert en_branch["objectiveScoresLabel"] == (
        "scores \u2014 one KEY value per line (e.g. F2 -9.5)"
    )
    assert en_branch["evaluatingLabel"] == "evaluating\u2026"
    assert en_branch["runningLabel"] == "running\u2026"
    assert en_branch["noEngineLead"] == "No docking engine launches on this host."
    assert en_branch["modeOptionJob"] == "job (tracked)"
    assert en_branch["modeOptionSync"] == "sync (direct answer)"
    assert en_branch["spacingLabel"] == "spacing (\u00c5) \u2014 AutoDock4 grids"
    assert en_branch["spacingClassicTitle"] == "the AutoGrid classic default"
    assert en_branch["spacingSetTitleTemplate"] == "set spacing to {0} \u00c5"
    assert en_branch["nptsNote"] == (
        "npts = round(size / spacing) + 1 per axis \u2014 vina ignores "
        "this (its box is sized in \u00c5 directly)"
    )
    assert en_branch["dockButton"] == "Dock ligands"
    assert en_branch["campaignTitle"] == "The durable, resumable campaign (DOCK-2)"
    assert en_branch["campaignButton"] == "Run the campaign"
    assert en_branch["campaignCensusButton"] == "read the census"
    assert en_branch["campaignSkipExistingCheck"] == "skip existing (the resume lane)"
    assert en_branch["dockRelayLabel"] == "the dock rows relay"
    assert en_branch["campaignRelayLabel"] == "the campaign result relay"
    assert en_branch["dockNeedsNote"] == (
        "The dock lane needs the ligand list (stage 1) and the receptor "
        "PDBQT text (stage 3) \u2014 the box comes from stage 4 and the "
        "engine from stage 5."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "DOCKSTRING" in fa_branch["objectiveDescription"]
    assert "422" in fa_branch["objectiveDescription"]
    assert "POST /api/v1/docking/dockstring/objective" in fa_branch["objectiveRouteNote"]
    assert "422" in fa_branch["noEngineBody"]
    assert "kcal/mol" in fa_branch["dockParamsDescription"]
    assert "AutoDock4" in fa_branch["dockParamsDescription"]
    assert "Vina" in fa_branch["dockParamsDescription"]
    assert "DockRequest" in fa_branch["dockParamsDescription"]
    assert "job.progress" in fa_branch["jobModeNote"]
    assert "COMPLETED" in fa_branch["jobModeNote"]
    assert "CANCELLED" in fa_branch["jobModeNote"]
    assert "DOCK-2" in fa_branch["campaignTitle"]
    assert "POST /api/v1/docking/campaign" in fa_branch["campaignDescription"]
    assert "run_vina_batch" in fa_branch["campaignDescription"]
    assert "campaign_id" in fa_branch["campaignDescription"]
    assert "Vina" in fa_branch["campaignNote"]
    assert "\u00c5" in fa_branch["spacingLabel"]
    assert "AutoGrid" in fa_branch["spacingClassicTitle"]
    assert "npts" in fa_branch["nptsNote"]
    assert "{0}" in fa_branch["spacingSetTitleTemplate"]
    assert "{0}" in en_branch["spacingSetTitleTemplate"]
    assert fa_branch["modeOptionJob"] == "job (\u0631\u062f\u06cc\u0627\u0628\u06cc\u200c\u0634\u062f\u0647)"
    assert fa_branch["modeOptionSync"] == "sync (\u067e\u0627\u0633\u062e\u0650 \u0645\u0633\u062a\u0642\u06cc\u0645)"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the dock button)
    assert fa_branch["dockButton"] == "\u0627\u062a\u0635\u0627\u0644\u0650 \u0644\u06cc\u06af\u0627\u0646\u062f\u0647\u0627"


def test_the_docking_engine_dock_ride_is_pinned() -> None:
    """The Configure Engine + Run Docking stages lane's vitest twin
    carries the frozen-anchor, catalog-cells, sync-submit-payload,
    machine-rows, campaign-marker, runtime-switch, Persian-from-start,
    error-path and data-guard assertions so the ride cannot silently
    regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingEngineDock.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # request payload, the machine report line and cells, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingEngineDock.headerEngine",
        "en.dockingEngineDock.objectiveTitle",
        "en.dockingEngineDock.objectiveScoresLabel",
        "en.dockingEngineDock.objectiveButton",
        "en.dockingEngineDock.objectiveRouteNote",
        "en.dockingEngineDock.dockParamsTitle",
        "en.dockingEngineDock.dockParamsDescription",
        "en.dockingEngineDock.modeOptionJob",
        "en.dockingEngineDock.spacingLabel",
        "en.dockingEngineDock.spacingAria",
        "en.dockingEngineDock.nptsNote",
        "en.dockingEngineDock.exhaustivenessLabel",
        "en.dockingEngineDock.dockButton",
        "en.dockingEngineDock.campaignTitle",
        "en.dockingEngineDock.campaignDescription",
        "en.dockingEngineDock.campaignButton",
        "en.dockingEngineDock.campaignCensusButton",
        "fa.dockingEngineDock.dockParamsTitle",
        "fa.dockingEngineDock.dockButton",
        "fa.dockingEngineDock.jobModeNote",
        "fa.dockingEngineDock.noEngineLead",
        "fa.dockingEngineDock.noEngineBody",
        "fa.dockingEngineDock.dockNeedsNote",
        "fa.dockingEngineDock.modeOptionJob",
        "fa.dockingEngineDock.campaignButton",
        "Object.keys(fa.dockingEngineDock)",
        'smiles: ["CCO"],',
        'receptorPdbqt: "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",',
        'engine: "vina",',
        'mode: "sync",',
        "dockingMocks.dock.mock.calls[0]?.[0]",
        "/1 ligands \u00b7 1 ok \u00b7 0 failed/",
        '"-6.3000"',
        '"=== name ==="',
        "autodock4",
        "not bundled on this host",
        "no docking engine is launchable on this host",
        "dockstringTargets",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]["engine"].label',
        'fa.stageVocabulary["molecular-docking"]["dock"].label',
        "renderAtStage",
        "gotoStage",
        "spacingSetTitleTemplate",
        "COMPLETED",
        "job.progress",
        "\u0627\u062a\u0635\u0627\u0644\u0650 \u0644\u06cc\u06af\u0627\u0646\u062f\u0647\u0627",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_docking_results_export_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its four closing stages — the Inspect
    Poses stage (the Vina-log card with its title, description, the parse
    pair with its busy label, the sample loader, the pose-scores caption,
    the energy-figure pair, the figure-format label + aria, the route
    note, and the poses-vs-control lane with its three labels + aria
    names + placeholders, the plot pair, the route note; the AutoDock4
    DLG card with its title, description, the parse pair, the sample
    loader), the Analyze Interactions stage (the contact-atoms card
    with its title, description, the two CSV labels with their parse
    pairs and sample loaders, the two editor labels, the cutoff label,
    the compute pair, the route note, the PLIF caption, the two figure
    buttons, the figures route note; the RMSD card with its title,
    description, the two labels, the compute pair; the ligand-efficiency
    card with its title, description, the affinity/heavy-atoms labels,
    the use-best/compute pair; the consensus card with its title,
    description, the three table headers, the direction options, the
    weights label, the score pair, the route note), the Visualize stage
    (the format label, the register pair, the route note, the empty
    note, the 3D lane's load pair, notes, empty notes and titles), and
    the Export stage (the rows/format labels with their option prose,
    the export pair, the route template, the empty note, the workflow
    artifacts card title) — through the ``dockingResultsExport`` branch
    while every machine VALUE (the engine-log examples, the mode/
    affinity/rmsd_ub/rmsd_lb and rank/lowest_energy/mean_energy/
    num_in_cluster headers, the serial/residue/atom contact columns, the
    PLIF matrix headers, the SMILES label, the e.g. 1, 1 example, the
    artifact identity lines, the digest spans, the bare-route spans, and
    the csv/tsv/xlsx format tokens) stays machine — a re-frozen English
    literal in the four stages' region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _results_export_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingResultsExport" in src
    assert "resultsExportStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (83)
    for pin in (
        "resultsExportStrings.vinaLogTitle",
        "resultsExportStrings.vinaLogDescription",
        "resultsExportStrings.parsingLabel",
        "resultsExportStrings.parseVinaButton",
        "resultsExportStrings.loadSampleButton",
        "resultsExportStrings.poseScoresCaption",
        "resultsExportStrings.energyButton",
        "resultsExportStrings.renderingLabel",
        "resultsExportStrings.figureFormatLabel",
        "resultsExportStrings.figuresFormatAria",
        "resultsExportStrings.energyRouteNote",
        "resultsExportStrings.posesLigandLabel",
        "resultsExportStrings.posesLigandAria",
        "resultsExportStrings.controlScoreLabel",
        "resultsExportStrings.controlScoreAria",
        "resultsExportStrings.controlScorePlaceholder",
        "resultsExportStrings.controlSourceLabel",
        "resultsExportStrings.controlSourceAria",
        "resultsExportStrings.controlSourcePlaceholder",
        "resultsExportStrings.posesControlButton",
        "resultsExportStrings.posesControlRouteNote",
        "resultsExportStrings.dlgLogTitle",
        "resultsExportStrings.dlgLogDescription",
        "resultsExportStrings.parseDlgButton",
        "resultsExportStrings.contactsTitle",
        "resultsExportStrings.contactsDescription",
        "resultsExportStrings.ligandAtomsLabel",
        "resultsExportStrings.parseLigandRowsButton",
        "resultsExportStrings.ligandEditorLabel",
        "resultsExportStrings.receptorAtomsLabel",
        "resultsExportStrings.parseReceptorRowsButton",
        "resultsExportStrings.receptorEditorLabel",
        "resultsExportStrings.cutoffLabel",
        "resultsExportStrings.computingLabel",
        "resultsExportStrings.contactsButton",
        "resultsExportStrings.contactsRouteNote",
        "resultsExportStrings.plifCaption",
        "resultsExportStrings.contactMapButton",
        "resultsExportStrings.plifHeatmapButton",
        "resultsExportStrings.contactsFigureRouteNote",
        "resultsExportStrings.rmsdTitle",
        "resultsExportStrings.rmsdDescription",
        "resultsExportStrings.rmsdRefLabel",
        "resultsExportStrings.rmsdPosesLabel",
        "resultsExportStrings.rmsdButton",
        "resultsExportStrings.leTitle",
        "resultsExportStrings.leDescription",
        "resultsExportStrings.leAffinityLabel",
        "resultsExportStrings.leHeavyAtomsLabel",
        "resultsExportStrings.useBestButton",
        "resultsExportStrings.leButton",
        "resultsExportStrings.consensusTitle",
        "resultsExportStrings.consensusDescription",
        "resultsExportStrings.consensusHeaderColumn",
        "resultsExportStrings.consensusHeaderInclude",
        "resultsExportStrings.consensusHeaderDirection",
        "resultsExportStrings.consensusLowerOption",
        "resultsExportStrings.consensusHigherOption",
        "resultsExportStrings.consensusWeightsLabel",
        "resultsExportStrings.scoringLabel",
        "resultsExportStrings.consensusButton",
        "resultsExportStrings.consensusRouteNote",
        "resultsExportStrings.visualizeFormatLabel",
        "resultsExportStrings.poseFigureButton",
        "resultsExportStrings.figureRouteNote",
        "resultsExportStrings.poseFigureEmptyNote",
        "resultsExportStrings.downloadButton",
        "resultsExportStrings.ligand3dLoadButton",
        "resultsExportStrings.loadingLabel",
        "resultsExportStrings.ligand3dNote",
        "resultsExportStrings.ligand3dEmptyNote",
        "resultsExportStrings.ligand3dTitle",
        "resultsExportStrings.receptor3dEmptyNote",
        "resultsExportStrings.receptor3dTitle",
        "resultsExportStrings.exportRowsLabel",
        "resultsExportStrings.exportOptionPoses",
        "resultsExportStrings.exportOptionDockRows",
        "resultsExportStrings.exportFormatLabel",
        "resultsExportStrings.exportingLabel",
        "resultsExportStrings.exportButton",
        "resultsExportStrings.exportRouteTemplate",
        "resultsExportStrings.exportEmptyNote",
        "resultsExportStrings.artifactsCardTitle",
    ):
        assert pin in region, f"the lane lookup left the stage region: {pin}"

    # the machine VALUE stays machine — the two log placeholders, the
    # parser's own pose/cluster table headers, the contact and PLIF
    # columns, the consensus columns, the four sample payloads, the
    # figure/export format tokens, the weights example, the bare-route
    # spans, the report lines, and the digest-verified artifact lanes
    for machine_pin in (
        'placeholder="mode | affinity | dist from best mode"',
        'placeholder="CLUSTERING HISTOGRAM"',
        '["mode", "affinity", "rmsd_ub", "rmsd_lb"]',
        '"rank",',
        '"lowest_energy",',
        '"mean_energy",',
        '"num_in_cluster",',
        '"ligand_serial",',
        '"receptor_residue",',
        '"total",',
        "POSE_COLUMNS.map((column)",
        "SAMPLE_VINA_LOG",
        "SAMPLE_DLG_LOG",
        "SAMPLE_LIGAND_ATOMS_CSV",
        "SAMPLE_RECEPTOR_ATOMS_CSV",
        '(["PNG", "SVG", "TIFF", "JPEG"] as const)',
        '(["csv", "tsv", "xlsx"] as const)',
        'placeholder="e.g. 1, 1"',
        "SMILES",
        "POST /api/v1/docking/pose-rmsd",
        "POST /api/v1/docking/scoring/ligand-efficiency",
        "sha256 {posesFigure.sha256.slice(0, 16)}",
        "exportArtifact.sha256.slice(0, 16)",
        "{vinaResult.n_poses} poses parsed",
        "{dlgResult.summary.n_clusters} clusters",
        "{contactsResult.n_contacts} contacts within",
        "RMSD (\u00c5):",
        "kcal/mol per heavy atom",
        "{consensusResult.n_rows} rows",
        "dockingFigureFormat",
        'handleContactsFigure("contact-map")',
        'handleContactsFigure("plif-heatmap")',
        'value="vina-poses"',
        'value="dock-rows"',
        'workflow="docking"',
        "PoseScoresFigure",
        "PlifHeatmapFigure",
        "Molecule3D",
        "DOCKING_3D_BOND_NOTE",
        "handleParseLigandCsv",
        "handleParseReceptorCsv",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request vocabulary rides the backend's own parse/scoring/
    # contacts/figures/export shapes (the page's handler lanes serialize
    # the machine option names; the client serializes the wire keys —
    # and the export carries the route's own 5000-row cap mirrored
    # client-side)
    for request_pin in (
        "dockingApi.parseVina(vinaText)",
        "dockingApi.parseDlg(dlgText)",
        "dockingApi.contacts({",
        'dockingApi.dockingFigure("energy-distribution",',
        'dockingApi.dockingFigure("poses-vs-control",',
        "dockingApi.poseRmsd({",
        "dockingApi.ligandEfficiency(affinity, heavyAtoms)",
        "dockingApi.consensus({",
        "dockingApi.exportTable({",
        "TABLE_EXPORT_MAX_ROWS = 5000",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        '"/api/v1/docking/parse/vina"',
        '"/api/v1/docking/parse/dlg"',
        '"/api/v1/docking/scoring/consensus"',
        "higher_is_better: options.higherIsBetter,",
        "affinity_kcal_mol: affinityKcalMol,",
        "num_heavy_atoms: numHeavyAtoms,",
        '"/api/v1/docking/scoring/ligand-efficiency"',
        "cutoff: options.cutoff,",
        '"/api/v1/docking/contacts"',
        "coords_ref: options.coordsRef.map(",
        '"/api/v1/docking/pose-rmsd"',
        "`/api/v1/docking/figures/${family}`",
        '"/api/v1/visualization/table"',
        "format: options.format,",
        "filename: options.filename,",
        'throw new Error("the export carries no rows");',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that moved
    # into the dictionary (the distinctive forms, scoped to the four
    # closing stages' region: the two log cards, the poses-vs-control
    # lane, the contacts card, the RMSD/efficiency/consensus cards, the
    # Visualize + Export stages' prose and the 3D lane)
    for refusal in (
        "Vina log",
        "Paste a Vina output log (or output PDBQT REMARKs)",
        "a log with no pose table is the route's honest 422",
        "Parse Vina log",
        '"Load sample"',
        "pose scores \u2014 affinity per mode (kcal/mol)",
        "Plot energy distribution",
        "the poses-vs-control ligand label",
        "control score (kcal/mol)",
        "control ligand / run id",
        "Plot poses vs control",
        ("a ligand is \u201cbetter\u201d only when its best score is "
         "strictly lower"),
        "AutoDock4 DLG log",
        "a run that stopped before clustering 422s honestly",
        "Parse DLG log",
        "Contact atoms (CSV)",
        "the parsed rows stay editable below",
        "Compute contacts + PLIF",
        ("the interaction classes legend and the PLIF matrix are the "
         "backend's own"),
        "Plot contact map",
        "Plot PLIF heatmap",
        "Compute pose RMSD",
        "every pose must carry the reference's atom count",
        "Ligand efficiency",
        "affinity \u00f7 heavy atoms",
        "Use best parsed affinity",
        "Compute ligand efficiency",
        "Consensus scoring",
        "lower is better",
        "higher is better",
        "weights (blank = none; must align with the columns)",
        "Score consensus",
        "Register pose figure",
        "one bar per parsed mode",
        "Export rows",
        "the backend's own 5000-row cap mirrored client-side",
        "the artifact downloads through the token-header lane",
        "Docking workflow artifacts",
        "Load the prepared ligand in 3D",
        "ball-and-stick, click an atom to inspect it",
        "never from a guessed structure",
        "paste ATOM/HETATM records",
        '"Ligand structure (3D)"',
        '"Receptor structure (3D)"',
        "the format is the page-level choice for every docking figure",
        "rendering\u2026",
        "parsing\u2026",
        "computing\u2026",
        "scoring\u2026",
        "exporting\u2026",
        "loading\u2026",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the closing-stages region: {refusal}"
        )


def test_the_docking_results_export_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingResultsExport`` branch with
    the identical flat key inventory (83 keys — 77 through the shared
    flat-line extractor plus the six digit-carrying 3D keys pinned
    directly against the source lines); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (Vina, AutoDock4, DLG,
    PDBQT, PLIF, RMSD, kcal/mol, CSV, CLUSTERING, REMARK, ATOM/HETATM,
    ContactAtomSpec, ligand_efficiency, consensus_breakdown, digest,
    422, §17, DOCK-4, POST /api/v1/...) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingResultsExport")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingResultsExport")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 77

    # the six 3D keys carry digits in their names — the shared
    # flat-line extractor stops at ASCII letters, so they ride direct
    # source-line pins (both locales, the exact LIVE values)
    en_src = _read(I18N / "en.ts")
    fa_src = _read(I18N / "fa.ts")
    for line_pin in (
        'ligand3dTitle: "Ligand structure (3D)",',
        'receptor3dTitle: "Receptor structure (3D)",',
        'ligand3dLoadButton: "Load the prepared ligand in 3D",',
        'ligand3dNote: "the stage-2 ligand PDBQT artifact',
        'ligand3dEmptyNote: "The ligand 3D view draws only after',
        'receptor3dEmptyNote: "The receptor 3D view renders the pasted',
    ):
        assert line_pin in en_src, f"the English 3D line left: {line_pin}"
    for digit_key in (
        "ligand3dLoadButton",
        "ligand3dNote",
        "ligand3dEmptyNote",
        "ligand3dTitle",
        "receptor3dEmptyNote",
        "receptor3dTitle",
    ):
        fa_line = ""
        for candidate in fa_src.splitlines():
            if candidate.strip().startswith(f"{digit_key}: "):
                fa_line = candidate
                break
        assert fa_line != "", f"the Persian 3D key left: {digit_key}"
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_line), digit_key
    assert 'ligand3dTitle: "ساختارِ لیگاند (سه‌بعدی)",' in fa_src

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["vinaLogTitle"] == "Vina log"
    assert en_branch["parseVinaButton"] == "Parse Vina log"
    assert en_branch["parseDlgButton"] == "Parse DLG log"
    assert en_branch["loadSampleButton"] == "Load sample"
    assert en_branch["poseScoresCaption"] == (
        "pose scores \u2014 affinity per mode (kcal/mol)"
    )
    assert en_branch["contactsButton"] == "Compute contacts + PLIF"
    assert en_branch["contactMapButton"] == "Plot contact map"
    assert en_branch["plifHeatmapButton"] == "Plot PLIF heatmap"
    assert en_branch["rmsdButton"] == "Compute pose RMSD"
    assert en_branch["useBestButton"] == "Use best parsed affinity"
    assert en_branch["leButton"] == "Compute ligand efficiency"
    assert en_branch["posesControlButton"] == "Plot poses vs control"
    assert en_branch["dlgLogTitle"] == "AutoDock4 DLG log"
    assert en_branch["contactsTitle"] == "Contact atoms (CSV)"
    assert en_branch["cutoffLabel"] == "cutoff \u00c5 (0\u201320)"
    assert en_branch["consensusLowerOption"] == "lower is better"
    assert en_branch["consensusHigherOption"] == "higher is better"
    assert en_branch["consensusWeightsLabel"] == (
        "weights (blank = none; must align with the columns)"
    )
    assert en_branch["exportButton"] == "Export rows"
    assert en_branch["exportRouteTemplate"] == (
        "POST /api/v1/visualization/table \u2014 {0} rows \u00b7 the "
        "backend's own 5000-row cap mirrored client-side"
    )
    assert en_branch["artifactsCardTitle"] == "Docking workflow artifacts"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "Vina" in fa_branch["parseVinaButton"]
    assert "PDBQT" in fa_branch["vinaLogDescription"]
    assert "422" in fa_branch["vinaLogDescription"]
    assert "AutoDock4" in fa_branch["dlgLogTitle"]
    assert "CLUSTERING" in fa_branch["dlgLogDescription"]
    assert "422" in fa_branch["dlgLogDescription"]
    assert "CSV" in fa_branch["contactsTitle"]
    assert "ContactAtomSpec" in fa_branch["contactsDescription"]
    assert "kcal/mol" in fa_branch["poseScoresCaption"]
    assert "POST /api/v1/docking/figures/energy-distribution" in fa_branch["energyRouteNote"]
    assert "viz/docking_plots.py" in fa_branch["energyRouteNote"]
    assert "DOCK-4" in fa_branch["energyRouteNote"]
    assert "POST /api/v1/docking/figures/poses-vs-control" in fa_branch["posesControlRouteNote"]
    assert "R17" in fa_branch["posesControlRouteNote"]
    assert "POST /api/v1/docking/contacts" in fa_branch["contactsRouteNote"]
    assert "PLIF" in fa_branch["contactsRouteNote"]
    assert "PLIF" in fa_branch["plifCaption"]
    assert "POST /api/v1/docking/figures/contact-map" in fa_branch["contactsFigureRouteNote"]
    assert "plif-heatmap" in fa_branch["contactsFigureRouteNote"]
    assert "RMSD" in fa_branch["rmsdTitle"]
    assert "ligand_efficiency" in fa_branch["leDescription"]
    assert "kcal/mol" in fa_branch["leAffinityLabel"]
    assert "1\u2013500" in fa_branch["leHeavyAtomsLabel"]
    assert "consensus_breakdown" in fa_branch["consensusDescription"]
    assert "Vina" in fa_branch["consensusDescription"]
    assert "422" in fa_branch["consensusDescription"]
    assert "POST /api/v1/docking/scoring/consensus" in fa_branch["consensusRouteNote"]
    assert "POST /api/v1/artifacts/figure" in fa_branch["figureRouteNote"]
    assert "\u00a717" in fa_branch["figureRouteNote"]
    assert "Vina" in fa_branch["exportOptionPoses"]
    assert "POST /api/v1/visualization/table" in fa_branch["exportRouteTemplate"]
    assert "5000" in fa_branch["exportRouteTemplate"]
    assert "digest" in fa_branch["exportEmptyNote"]
    assert "\u00c5" in fa_branch["cutoffLabel"]
    assert "0\u201320" in fa_branch["cutoffLabel"]
    assert "{0}" in en_branch["exportRouteTemplate"]
    assert "{0}" in fa_branch["exportRouteTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the parse button)
    assert fa_branch["parseVinaButton"] == "تجزیهٔ گزارشِ Vina"


def test_the_docking_results_export_ride_is_pinned() -> None:
    """The four closing stages lane's vitest twin carries the
    frozen-anchor, parse-drive, machine-payload, machine-headers,
    runtime-switch, Persian-from-start, error-path and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingResultsExport.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # request payload, the machine headers and cells, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingResultsExport.vinaLogTitle",
        "en.dockingResultsExport.vinaLogDescription",
        "en.dockingResultsExport.dlgLogTitle",
        "en.dockingResultsExport.parseVinaButton",
        "en.dockingResultsExport.parseDlgButton",
        "en.dockingResultsExport.loadSampleButton",
        "en.dockingResultsExport.figureFormatLabel",
        "en.dockingResultsExport.figuresFormatAria",
        "en.dockingResultsExport.energyButton",
        "en.dockingResultsExport.energyRouteNote",
        "en.dockingResultsExport.poseScoresCaption",
        "en.dockingResultsExport.contactsTitle",
        "en.dockingResultsExport.contactsDescription",
        "en.dockingResultsExport.contactsButton",
        "en.dockingResultsExport.rmsdTitle",
        "en.dockingResultsExport.useBestButton",
        "en.dockingResultsExport.consensusHeaderColumn",
        "en.dockingResultsExport.consensusLowerOption",
        "en.dockingResultsExport.consensusHigherOption",
        "en.dockingResultsExport.exportButton",
        "en.dockingResultsExport.exportRouteTemplate",
        "fa.dockingResultsExport.vinaLogTitle",
        "fa.dockingResultsExport.parseVinaButton",
        "fa.dockingResultsExport.contactsTitle",
        "fa.dockingResultsExport.consensusDescription",
        "fa.dockingResultsExport.posesControlRouteNote",
        "fa.dockingResultsExport.poseFigureButton",
        "fa.dockingResultsExport.ligand3dLoadButton",
        "fa.dockingResultsExport.exportButton",
        "fa.dockingResultsExport.artifactsCardTitle",
        "Object.keys(fa.dockingResultsExport)",
        '"mode | affinity | dist from best mode"',
        '"CLUSTERING HISTOGRAM"',
        '"rmsd_ub"',
        '"rmsd_lb"',
        "n_poses: 2,",
        "/2 poses parsed/",
        '"-6.3000"',
        '"1.8000"',
        '"SMILES"',
        '"POST /api/v1/docking/pose-rmsd"',
        '"POST /api/v1/docking/scoring/ligand-efficiency"',
        '"e.g. 1, 1"',
        '"the pasted log carries no pose table"',
        "VINA_PARSE",
        "dockingMocks.parseVina",
        "plotly-stub",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]["poses"].label',
        'fa.stageVocabulary["molecular-docking"]["visualize"].label',
        'fa.stageVocabulary["molecular-docking"]["export"].label',
        "renderAtStage",
        "gotoStage",
        "تجزیهٔ گزارشِ Vina",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r549 — the Molecular Dynamics page-body's Load
# Topology/Trajectory stage lane, the thirty-rounds firing continuing):
# the stage's three source bodies — the seeded-demo generator lane
# (its five SuggestedValueInput/explanation fields, the seed paste,
# the flexible-residues selection), the inline coordinate stack (the
# textarea paste + the masses row), and the MD-5 real-file lane (the
# honest-degrade note, the topology/trajectory multipart pair, the
# session-trajectory line) — plus the `.xvg` series lane, the Load &
# validate / Load samples buttons, and the loaded-template prefix ride
# the live locale through the ``mdLoadTopology`` branch (32 keys) and
# the page ride (the stage region in MDPage.tsx, ~lines 2587-2811) are
# staged by this wave-3 agent for the main session's merge; the vitest
# twin ``MDLoadTopology.i18n.test.tsx`` is the runtime half of the
# verification layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant MD_PAGE (defined by the r547 Inspect lane above) is reused
# as-is — no redefinition.


def _md_load_topology_region(src: str) -> str:
    """The stage-gated region of the Load Topology lane: from the JSX
    gate ``{stage === "load-topology-trajectory" && (`` to the next
    stage gate (``{stage === "validate" && (``) — the slice the
    region-scoped re-frozen-literal refusals police (phrases a
    page-level comment, the upload handler's own machine verdict, or
    a neighboring stage's prose legitimately carries stay out of
    scope; the full JSX gate form is the anchor so a flight comment
    naming the stage id never widens the slice)."""
    start = src.find('{stage === "load-topology-trajectory" && (')
    assert start != -1, "the load-topology-trajectory stage gate left the page"
    end = src.find('{stage === "validate" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_md_load_topology_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Load Topology/Trajectory
    stage — the trajectory-source card with its three-route
    description, the three source chips, the synthetic lane's five
    generator fields, the MD-5 file lane with its honest-degrade note
    and multipart pair, the inline coordinate stack with its masses
    paste, the `.xvg` series lane with its moving-average window, the
    stage-level buttons, and the loaded-template prefix — through the
    ``mdLoadTopology`` branch while every machine VALUE (the
    topology/trajectory formats, the QC vocabulary, the engine's own
    suggestion numbers and defaults, the sample pastes, the accept
    whitelists, the session id and counts) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_load_topology_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdLoadTopology" in src
    assert "loadStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (32)
    for pin in (
        "loadStrings.title",
        "loadStrings.description",
        "loadStrings.sourceSyntheticLabel",
        "loadStrings.sourceInlineLabel",
        "loadStrings.sourceFileLabel",
        "loadStrings.framesLabel",
        "loadStrings.framesExplanation",
        "loadStrings.seedLabel",
        "loadStrings.residuesLabel",
        "loadStrings.residuesExplanation",
        "loadStrings.noiseLabel",
        "loadStrings.noiseExplanation",
        "loadStrings.driftLabel",
        "loadStrings.driftExplanation",
        "loadStrings.flexibleLabel",
        "loadStrings.flexiblePlaceholder",
        "loadStrings.fileNote",
        "loadStrings.topologyFileLabel",
        "loadStrings.topologyFileAria",
        "loadStrings.trajectoryFileLabel",
        "loadStrings.trajectoryFileAria",
        "loadStrings.uploadButton",
        "loadStrings.uploadBusyLabel",
        "loadStrings.uploadResultTemplate",
        "loadStrings.coordsPlaceholder",
        "loadStrings.massesLabel",
        "loadStrings.xvgLaneTitle",
        "loadStrings.windowLabel",
        "loadStrings.windowExplanation",
        "loadStrings.loadValidateButton",
        "loadStrings.loadSamplesButton",
        "loadStrings.loadedTemplate",
    ):
        assert pin in region, f"the lane lookup left the load stage: {pin}"

    # the machine VALUE stays machine — the accept whitelists, the
    # sample pastes, the suggestion arrays, the unit spans, and the
    # bound numeric-field plumbing
    for machine_pin in (
        'accept=".pdb,.gro,.psf,.tpr"',
        'accept=".xtc,.dcd,.trr,.pdb"',
        'placeholder="12.0 12.0 14.0 14.0 …"',
        'placeholder={"# GROMACS\\n@ s0 legend \\"RMSD\\"\\n0.0 0.05\\n…"}',
        "suggestions={[80, 200, 1000]}",
        "suggestions={[10, 12, 20]}",
        "suggestions={[0, 0.25, 1]}",
        "suggestions={[0, 0.05, 0.5]}",
        "suggestions={[1, 3, 5, 11, 21]}",
        'unit="Å"',
        'unit="rad"',
        "numericFieldValue(synFrames)",
        "numericFieldValue(synResidues)",
        "numericFieldValue(synNoise)",
        "numericFieldValue(synDrift)",
        "numericFieldValue(xvgWindow)",
        "value={synSeed}",
        "value={synFlexible}",
        "loadResult.trajectory_id",
        "loadResult.meta.n_frames",
        "loadResult.meta.n_atoms",
        "SAMPLE_COORDS",
        "SAMPLE_XVG",
        "SAMPLE_ENM_COORDS",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the upload handler's own multipart call stays the request
    # vocabulary (it lives above the region in the component body)
    assert "mdApi.loadTrajectory({" in src, "the route call pin left"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Trajectory source"',
        "One trajectory source feeds every analysis lane",
        "pick the seeded demo to explore",
        "reads the seeded demo trajectory",
        "a blank line between frames",
        "own parsers stay the authority",
        '"Seeded demo trajectory"',
        '"Inline coordinate stack"',
        '"Trajectory file (MD-5)"',
        "Conformers the seeded generator emits",
        "alpha-helix with a flexible loop",
        "seed (0…2³¹−1)",
        "Chain length of the synthetic helix",
        "three backbone atoms per residue",
        "Per-atom Gaussian positional noise",
        "amplified on the flexible-loop residues",
        "Rigid-body rotation about z",
        "0 keeps the helix stationary",
        "flexible residues (optional",
        '"e.g. 4, 5, 6"',
        "decoded server-side by the OPTIONAL",
        "the honest 422 with the pip hint",
        "never a silent failure",
        "the probe rides /api/v1/system/diagnostics",
        '"loading…"',
        '"Load and analyze"',
        "session trajectory {loadResult",
        "re-analyze it via the file source",
        "blank line = next frame",
        "masses (optional",
        "The `.xvg` series lane",
        "stages four and six",
        "Centered moving average over the pasted series",
        "window 1 keeps the raw values",
        "Load & validate",
        "Load &amp; validate",
        "Load samples",
        "loaded: {loadedShape}",
    ):
        assert refusal not in region, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases the page-level MD-5 comment
    # (the upload handler's own prose above the region) or the
    # handler's machine verdict legitimately carry outside this slice,
    # so only this stage's re-freezes refuse
    for region_refusal in (
        "topology file",
        "trajectory file",
        "a multi-model .pdb",
        "topology + trajectory pair",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the load stage: {region_refusal}"
        )


def test_the_md_load_topology_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdLoadTopology`` branch with the
    identical flat key inventory (32 keys); the English values are
    the pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters); the Persian is
    a real translation with the machine tokens (POST
    /api/v1/md/synthetic, /analyze, /xvg, /load, the topology/
    trajectory formats .pdb / .gro / .psf / .tpr / .xtc / .dcd /
    .trr, MDAnalysis, 64 MiB, 415, 422, pip,
    /api/v1/system/diagnostics, MD-5, hbond / PLIF / CV, x y z,
    x/y/z, N, CA, C, Å, 0…2³¹−1) kept Latin inside the Persian prose,
    and every multi-slot template carries every positional placeholder
    in both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "mdLoadTopology")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdLoadTopology")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 32

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Trajectory source"
    assert en_branch["description"] == (
        "One trajectory source feeds every analysis lane below — pick the "
        "seeded demo to explore, an inline stack or `.xvg` paste for exact "
        "control, or a real trajectory file (MD-5). POST "
        "/api/v1/md/synthetic reads the seeded demo trajectory; POST "
        "/api/v1/md/analyze reads the inline `frames x atoms x 3` stack "
        "(one x/y/z triple per line, a blank line between frames); POST "
        "/api/v1/md/xvg reads the pasted `.xvg` text — the backend's own "
        "parsers stay the authority."
    )
    assert en_branch["sourceSyntheticLabel"] == "Seeded demo trajectory"
    assert en_branch["sourceInlineLabel"] == "Inline coordinate stack"
    assert en_branch["sourceFileLabel"] == "Trajectory file (MD-5)"
    assert en_branch["seedLabel"] == "seed (0…2³¹−1)"
    assert en_branch["flexibleLabel"] == (
        "flexible residues (optional, comma/space separated)"
    )
    assert en_branch["flexiblePlaceholder"] == "e.g. 4, 5, 6"
    assert en_branch["fileNote"] == (
        "POST /api/v1/md/load (MD-5): a multi-model .pdb alone, or an "
        ".xtc / .dcd / .trr WITH its topology file (.pdb / .gro / .psf / "
        ".tpr) — decoded server-side by the OPTIONAL MDAnalysis wheel (the "
        "datasets lane's own 64 MiB cap and the 415 whitelist rule). "
        "Without the wheel the lane answers the honest 422 with the pip "
        "hint — never a silent failure; the probe rides "
        "/api/v1/system/diagnostics."
    )
    assert en_branch["topologyFileAria"] == "the trajectory topology file"
    assert en_branch["trajectoryFileLabel"] == (
        "trajectory file (optional for a multi-model .pdb)"
    )
    assert en_branch["trajectoryFileAria"] == "the trajectory coordinate file"
    assert en_branch["uploadButton"] == "Load and analyze"
    assert en_branch["uploadBusyLabel"] == "loading…"
    assert en_branch["uploadResultTemplate"] == (
        "session trajectory {0} · {1} frame(s) · {2} atoms — the hbond / "
        "PLIF / CV lanes re-analyze it via the file source (stage four)"
    )
    assert en_branch["coordsPlaceholder"] == (
        "x y z\nx y z\n\n(blank line = next frame)"
    )
    assert en_branch["xvgLaneTitle"] == (
        "The `.xvg` series lane (stages four and six both read it)"
    )
    assert en_branch["loadValidateButton"] == "Load & validate"
    assert en_branch["loadSamplesButton"] == "Load samples"
    assert en_branch["loadedTemplate"] == "loaded: {0}"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/md/synthetic",
        "POST /api/v1/md/analyze",
        "POST /api/v1/md/xvg",
        "`frames x atoms x 3`",
        "x/y/z",
        "`.xvg`",
        "MD-5",
    ):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in (
        "POST /api/v1/md/load",
        "MD-5",
        ".pdb",
        ".xtc / .dcd / .trr",
        ".pdb / .gro / .psf / .tpr",
        "MDAnalysis",
        "64 MiB",
        "415",
        "422",
        "pip",
        "/api/v1/system/diagnostics",
    ):
        assert token in fa_branch["fileNote"], (
            f"the {token} token left the Persian file note"
        )
    assert "0…2³¹−1" in fa_branch["seedLabel"]
    assert "MD-5" in fa_branch["sourceFileLabel"]
    assert "N, CA, C" in fa_branch["residuesExplanation"]
    assert "Å" in fa_branch["noiseExplanation"]
    assert "z" in fa_branch["driftExplanation"]
    assert "4, 5, 6" in fa_branch["flexiblePlaceholder"]
    assert "hbond / PLIF / CV" in fa_branch["uploadResultTemplate"]
    assert "`.xvg`" in fa_branch["xvgLaneTitle"]
    assert "x y z" in fa_branch["coordsPlaceholder"]

    # every multi-slot template carries every positional placeholder in
    # BOTH locales (the Persian reorders freely around them)
    for key, slots in (
        ("uploadResultTemplate", 3),
        ("loadedTemplate", 1),
    ):
        for index in range(slots):
            slot = "{" + str(index) + "}"
            assert slot in en_branch[key], f"the {slot} slot left the en {key}"
            assert slot in fa_branch[key], (
                f"the {slot} slot left the Persian {key}"
            )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["uploadBusyLabel"] == "در حالِ بارگیری…"


def test_the_md_load_topology_ride_is_pinned() -> None:
    """The MD Load Topology stage lane's vitest twin carries the
    frozen-anchor, source-chip, machine-default, shape-composition,
    Load-samples, multipart-payload, session-template, busy-label,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDLoadTopology.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdLoadTopology.title",
        "en.mdLoadTopology.description",
        "en.mdLoadTopology.fileNote",
        "en.mdLoadTopology.sourceSyntheticLabel",
        "en.mdLoadTopology.sourceInlineLabel",
        "en.mdLoadTopology.sourceFileLabel",
        "en.mdLoadTopology.seedLabel",
        "en.mdLoadTopology.uploadResultTemplate",
        "en.mdLoadTopology.loadedTemplate",
        "fa.mdLoadTopology.title",
        "fa.mdLoadTopology.description",
        "fa.mdLoadTopology.fileNote",
        "fa.mdLoadTopology.seedLabel",
        "fa.mdLoadTopology.uploadBusyLabel",
        "Object.keys(fa.mdLoadTopology)",
        '".pdb,.gro,.psf,.tpr"',
        '".xtc,.dcd,.trr,.pdb"',
        '"12.0 12.0 14.0 14.0 …"',
        "'# GROMACS\\n@ s0 legend \"RMSD\"\\n0.0 0.05\\n…'",
        '"3 frames × 4 atoms × 3 coordinates"',
        ('"the seeded demo trajectory — 80 frames over 12 residues '
         '(flexible: none)"'),
        "mdtraj-1a2b3c4d5e6f",
        "options.topology",
        "options.trajectory",
        "choose a trajectory file first",
        "mdMocks.loadTrajectory",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r552 — the thirty-rounds firing continuing, batch C wave
# 3) — the Generative page-body's Validate stage lane guards (the
# ``generativeValidate`` branch, the ride, and the twin): the blank-SMILES
# accounting note, the validate pair with its busy label and the
# descriptor route note, the job relay's result label, the valid/invalid
# verdict cards with their count templates and descriptions, the verdict
# empty state, the MOSES generation metrics card with its description and
# the reference-corpus select, the compute pair, the working-set count
# note, the novelty not-measured note, the IntDiv truncation note, the
# property-shifts title with the four table headers, the reference lead
# with its none-supplied note, and the metrics empty state (29 keys).
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant GENERATIVE_PAGE (defined by the r550 generate-lane guards
# above) is reused as-is — no redefinition.


def _generative_validate_stage_region(src: str) -> str:
    """The stage-gated region of the Validate lane: from the JSX gate
    ``{stage === "validate" && (`` to the next stage gate
    (``{stage === "properties" && (``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases the page-top doc
    comments, the shared PropertyShiftFigure helper's own chart
    instrumentation, or the Calculate Properties stage's prose
    legitimately carry stay out of scope)."""
    start = src.find('{stage === "validate" && (')
    assert start != -1, "the validate stage gate left the page"
    end = src.find('{stage === "properties" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_generative_validate_lane_consumes_the_dictionary() -> None:
    """The Generative page renders its Validate stage — the blank-SMILES
    accounting note, the validate pair with its busy label and the
    descriptor route note, the job relay's result label, the valid/invalid
    verdict cards with their count templates and descriptions, the verdict
    empty state, the MOSES generation metrics card with its description,
    the reference-corpus label with its three options, the compute pair
    with its busy label, the working-set count note, the novelty
    not-measured note, the IntDiv truncation note, the property-shifts
    title with the property-shift table's four headers, the reference
    lead with its none-supplied note, and the metrics empty state —
    through the ``generativeValidate`` branch while every machine VALUE
    (the MOSES validity/uniqueness/novelty/IntDiv1/scaffold-diversity
    headline labels, the QED/SA-class property rows, the SMILES tokens,
    the computed percentages and counts, the reference select's
    machine values, the aria labels, the descriptor.progress telemetry,
    and the backend's own route paths) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeValidate" in src
    assert "validateStrings" in src, "the lane var left the page top"
    region = _generative_validate_stage_region(src)

    # the lookup render sites — one pin per key of the branch (29)
    for pin in (
        "validateStrings.blankCountNoteTemplate",
        "validateStrings.validatingBusyLabel",
        "validateStrings.validateButton",
        "validateStrings.descriptorRouteNote",
        "validateStrings.descriptorResultLabel",
        "validateStrings.validCardTitleTemplate",
        "validateStrings.validCardDescription",
        "validateStrings.invalidCardTitleTemplate",
        "validateStrings.invalidCardDescription",
        "validateStrings.verdictEmptyState",
        "validateStrings.metricsCardTitle",
        "validateStrings.metricsCardDescription",
        "validateStrings.referenceCorpusLabel",
        "validateStrings.referenceNoneOption",
        "validateStrings.referenceInlineOptionTemplate",
        "validateStrings.referenceDatasetOption",
        "validateStrings.auditingBusyLabel",
        "validateStrings.computeMetricsButton",
        "validateStrings.workingSetCountNote",
        "validateStrings.noveltyNotMeasuredNote",
        "validateStrings.pairwiseTruncatedNote",
        "validateStrings.propertyShiftsTitle",
        "validateStrings.propertyHeader",
        "validateStrings.generatedMeanHeader",
        "validateStrings.referenceMeanHeader",
        "validateStrings.shiftHeader",
        "validateStrings.referenceLead",
        "validateStrings.referenceNoneNote",
        "validateStrings.metricsEmptyState",
    ):
        assert pin in region, f"the lane lookup left the validate stage: {pin}"

    # the machine VALUE stays machine — the MOSES headline labels (the
    # validity/QED/SA-class vocabulary), the descriptor.progress
    # telemetry line, and the select's machine values + arias
    for machine_pin in (
        'label: "validity"',
        'label: "uniqueness"',
        'label: "novelty"',
        'label: "IntDiv1"',
        'label: "scaffold diversity"',
        "descriptor.progress: {descriptorProgress}",
        'aria-label="metrics reference source"',
        'aria-label="moses headline metrics"',
        'aria-label="moses property shifts"',
        'event.target.value as "none" | "inline" | "dataset"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the measured report values stay machine (composed at render time
    # from the backend's own numbers, never frozen into the dictionary)
    for report_pin in (
        "`${(metricsResult.valid_fraction * 100).toFixed(1)}% (${metricsResult.n_valid}/${metricsResult.n_generated})`",
        "`${(metricsResult.unique_fraction * 100).toFixed(1)}% (${metricsResult.n_unique}/${metricsResult.n_valid})`",
        "`${(metricsResult.novel_fraction * 100).toFixed(1)}% (${metricsResult.n_novel}/${metricsResult.n_unique})`",
        "metricsResult.internal_diversity_1.toFixed(3)",
        "`${metricsResult.scaffold_diversity.toFixed(3)} (${metricsResult.n_scaffolds} scaffolds)`",
        "`${metricsResult.reference.source} (${metricsResult.reference.n} SMILES)`",
        '{row.generated_mean === null ? "—" : row.generated_mean.toFixed(3)}',
        '{row.reference_mean === null ? "—" : row.reference_mean.toFixed(3)}',
        '{row.shift === null ? "—" : row.shift.toFixed(3)}',
        '` (${workingSetLabel})`',
    ):
        assert report_pin in region, f"the report pin left: {report_pin}"

    # the request vocabulary rides the backend's own shapes (the
    # descriptor + metrics call sites and the blank-dropping request
    # list, with the chemistry engine's own cap mirrored client-side)
    for request_pin in (
        "chemistryApi.descriptors(",
        "descriptorRequest.map((entry) => entry.row.smiles),",
        '{ descriptorSet: "rdkit_all" }',
        "generativeApi.metrics({",
        "generated: workingSet.map((row) => row.smiles),",
        "inlineCorpus.slice(0, 200)",
        'metricsReference === "dataset" ? selectedDatasetId : null',
        "const blankCount = workingSet.length - descriptorRequest.length;",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the template fills ride the runtime fmt helper (the slots are
    # positional; the values stay machine)
    for fill_pin in (
        "fmt(validateStrings.blankCountNoteTemplate, String(blankCount))",
        "fmt(validateStrings.validCardTitleTemplate, String(validity.valid.length))",
        "fmt(validateStrings.invalidCardTitleTemplate, String(validity.invalid.length))",
        "String(inlineCorpus.length),",
        "String(workingSet.length),",
    ):
        assert fill_pin in region, f"the fill pin left: {fill_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the JSX entity and rendered forms both refused)
    for refusal in (
        '"validating…"',
        '"Validate generated molecules"',
        '"auditing…"',
        '"Compute MOSES metrics"',
        "the descriptor frame relay",
        "the molecules the descriptor engine actually parsed",
        "stated, never hidden",
        "The verdict arrives with the descriptor frame",
        "MOSES generation metrics",
        "How good the generated set is",
        "none (novelty not measured)",
        "the inline starting molecules",
        "the selected dataset column",
        "molecules in the working set",
        "not measured (no reference)",
        "the IntDiv loops ran on the first 2000",
        "property shifts — generated vs reference means",
        "none supplied — novelty and the reference means are honestly not measured",
        "The metrics card rides the working set from Generate",
        "blank sampled SMILES",
        "blank-as-invalid",
        "non-empty-string validator",
        "novelty vs your reference corpus",
        "needs a working set from Generate",
        "the engine's own null",
        "never a fake 1.0",
        "Valid — {validity.valid.length}",
        "Invalid — {validity.invalid.length}",
        "the reference:",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # region-scoped where a page comment, the shared chart helper, or
    # the neighbor stage could legitimately carry the phrase (the
    # page-top doc comment carries the route note's own verdict prose
    # and "client-side guess"; the handler comments carry "never
    # hidden" and "reference corpus"; the GEN-2 in-region comment
    # carries "reference corpus" and the honest "not measured" prose;
    # the shared PropertyShiftFigure carries the chart's own
    # "generated mean"/"reference mean" trace names)
    for region_refusal in (
        "client-side guess",
        "never hidden",
        "never a client-side",
        '{["property", "generated mean", "reference mean", "shift"].map((header) => (',
        "reference corpus\n                <select",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the validate stage: {region_refusal}"
        )


def test_the_generative_validate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeValidate`` branch with the
    identical flat key inventory (29 keys); the English values are the
    pre-flight literals verbatim (the frozen anchors, the JSX entities
    normalized to the rendered characters, the blank note's typographic
    apostrophes kept as typed); the Persian is a real translation with
    the machine tokens (the backend's own route paths POST
    /api/v1/chemistry/descriptors, rdkit_all, chemistry.py, MOSES,
    IntDiv1, SMILES, none, null, and the {0} slot markers) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeValidate")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeValidate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 29

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["validateButton"] == "Validate generated molecules"
    assert en_branch["validatingBusyLabel"] == "validating…"
    assert en_branch["auditingBusyLabel"] == "auditing…"
    assert en_branch["descriptorResultLabel"] == "the descriptor frame relay"
    assert en_branch["validCardTitleTemplate"] == "Valid — {0}"
    assert en_branch["invalidCardTitleTemplate"] == "Invalid — {0}"
    assert en_branch["referenceCorpusLabel"] == "reference corpus"
    assert en_branch["referenceNoneOption"] == "none (novelty not measured)"
    assert en_branch["referenceInlineOptionTemplate"] == (
        "the inline starting molecules ({0})"
    )
    assert en_branch["noveltyNotMeasuredNote"] == "not measured (no reference)"
    assert en_branch["propertyShiftsTitle"] == (
        "property shifts — generated vs reference means"
    )
    assert en_branch["propertyHeader"] == "property"
    assert en_branch["generatedMeanHeader"] == "generated mean"
    assert en_branch["referenceMeanHeader"] == "reference mean"
    assert en_branch["shiftHeader"] == "shift"
    assert en_branch["referenceLead"] == "the reference:"
    assert en_branch["descriptorRouteNote"] == (
        "POST /api/v1/chemistry/descriptors (rdkit_all) over the working "
        "set — the backend drops every SMILES it cannot parse, so the "
        "frame's own index is the validity verdict, never a client-side "
        "guess"
    )
    assert en_branch["validCardDescription"] == (
        "the molecules the descriptor engine actually parsed"
    )
    assert en_branch["invalidCardDescription"] == (
        "dropped by the backend's own parse — stated, never hidden"
    )
    assert en_branch["verdictEmptyState"] == (
        "The verdict arrives with the descriptor frame — run the lane "
        "above (needs a working set from Generate)."
    )
    assert en_branch["metricsCardTitle"] == "MOSES generation metrics"
    assert en_branch["metricsCardDescription"] == (
        "How good the generated set is, the MOSES way — validity, "
        "uniqueness, internal diversity, and property shifts against a "
        "chosen reference corpus. Novelty needs that reference; without "
        'one it renders the honest "not measured", never a fake 1.0.'
    )
    assert en_branch["workingSetCountNote"] == "{0} molecules in the working set"
    assert en_branch["pairwiseTruncatedNote"] == (
        "the IntDiv loops ran on the first 2000 canonical-sorted unique "
        "molecules (the engine's own deterministic head, flagged honestly)"
    )
    assert en_branch["referenceNoneNote"] == (
        "none supplied — novelty and the reference means are honestly not "
        "measured (the engine's own null, never a fake 1.0)"
    )
    assert en_branch["metricsEmptyState"] == (
        "The metrics card rides the working set from Generate — validity "
        "confirmed against the parse verdict, uniqueness, novelty vs your "
        "reference corpus, the internal diversity and the property-shift "
        "table."
    )
    assert en_branch["blankCountNoteTemplate"] == (
        "{0} blank sampled SMILES — the descriptor request\u2019s own "
        "contract (chemistry.py\u2019s non-empty-string validator) drops "
        "them before the request fires; they count in the invalid lane "
        "below, the backend\u2019s own blank-as-invalid verdict, never "
        "hidden."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/chemistry/descriptors",
        "rdkit_all",
        "SMILES",
    ):
        assert token in fa_branch["descriptorRouteNote"], (
            f"the {token} token left the Persian route note"
        )
    for token in ("chemistry.py", "SMILES", "{0}"):
        assert token in fa_branch["blankCountNoteTemplate"], (
            f"the {token} token left the Persian blank note"
        )
    assert "MOSES" in fa_branch["metricsCardTitle"]
    assert "MOSES" in fa_branch["computeMetricsButton"]
    assert "MOSES" in fa_branch["metricsCardDescription"]
    assert "IntDiv" in fa_branch["pairwiseTruncatedNote"]
    assert "2000" in fa_branch["pairwiseTruncatedNote"]
    assert "none" in fa_branch["referenceNoneOption"]
    assert "null" in fa_branch["referenceNoneNote"]
    assert "1.0" in fa_branch["referenceNoneNote"]
    assert "1.0" in fa_branch["metricsCardDescription"]
    assert "{0}" in fa_branch["validCardTitleTemplate"]
    assert "{0}" in fa_branch["invalidCardTitleTemplate"]
    assert "{0}" in fa_branch["workingSetCountNote"]
    assert "{0}" in fa_branch["referenceInlineOptionTemplate"]
    assert " — " in fa_branch["validCardTitleTemplate"]
    assert fa_branch["referenceLead"].endswith(":")

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_generative_validate_ride_is_pinned() -> None:
    """The Validate stage lane's vitest twin carries the frozen-anchor,
    pre-run-disarm, payload-pin, verdict-card, blank-accounting,
    metrics-cell, property-shift-table, busy-label, error-path,
    job-relay, runtime-switch, Persian-from-start (the validate lane
    driven end-to-end under the Persian chrome), and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeValidate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the busy labels, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.generativeValidate.validateButton",
        "en.generativeValidate.descriptorRouteNote",
        "en.generativeValidate.verdictEmptyState",
        "en.generativeValidate.metricsEmptyState",
        "en.generativeValidate.blankCountNoteTemplate",
        "en.generativeValidate.metricsCardDescription",
        "en.generativeValidate.referenceNoneOption",
        "en.generativeValidate.referenceInlineOptionTemplate",
        "en.generativeValidate.noveltyNotMeasuredNote",
        "en.generativeValidate.pairwiseTruncatedNote",
        "en.generativeValidate.propertyShiftsTitle",
        "en.generativeValidate.referenceNoneNote",
        "fa.generativeValidate.validateButton",
        "fa.generativeValidate.validCardTitleTemplate",
        "fa.generativeValidate.metricsCardTitle",
        "fa.generativeValidate.propertyHeader",
        "fa.stageVocabulary",
        "Object.keys(fa.generativeValidate)",
        "toHaveLength(29)",
        "POST /api/v1/chemistry/descriptors",
        "rdkit_all",
        "chemistry.py",
        "در حالِ اعتبارسنجی…",
        "Request failed:",
        "descriptors failed: engine offline",
        "no dataset selected — pick one in the Define Starting Molecules stage",
        "60.0% (3/5)",
        "100.0% (3/3)",
        "0.812",
        "0.667 (2 scaffolds)",
        "66.7% (2/3)",
        '"CCO", "CCN"',
        '"CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"',
        "inline (5 SMILES)",
        "20 sampled SMILES off smiles-prior (sync lane)",
        "chemistry.descriptors",
        "job-r552-desc",
        "COMPLETED",
        "the MOSES property shifts as generated-versus-reference mean bars",
        "metrics reference source",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "armWorkingSet",
        "chemistryMocks.descriptors",
        "generativeMocks.metrics",
        "plotly-stub",
        "descriptor.progress",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

"""r555 — the PK/PD Fit/Simulate stage lane guards (the ``pkpdFit``
branch, the twin, and the ride). Staged by the batch-C wave-3 authoring
agent for the main session to land; expects the main file's existing
``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` / ``FRONTEND`` helpers
and the r553 Diagnostics guard's own ``PKPD_PAGE`` constant to be in
scope — all reused, never redefined."""


def _pkpd_fit_stage_region(src: str) -> str:
    """The Fit/Simulate stage's own render region — from its stage gate
    to the Diagnostics stage's gate, so refusals for phrases that
    legitimately live in a neighbor stage's region (the Inspect
    stage's own busy labels, the Visualization stage's own axis
    labels, the binding's own flight comment naming the Latin route
    paths and machine tokens) stay region-scoped."""
    start = src.index('{stage === "fit"')
    end = src.index('{stage === "diagnostics"')
    return src[start:end]


def test_the_pkpd_fit_lane_consumes_the_dictionary() -> None:
    """The PK/PD page renders its Fit/Simulate stage — the run-model
    card's title with its three model-branch descriptions (the
    population lane, the PD effect_table, the analytic template), the
    simulate pair with its busy label, the population mode/grid-point
    meta templates, the population job relay's label with its progress
    template and idle note, the five analytic lanes' report templates
    (IV bolus, bateman, superposition, PBPK, PD) with the population
    report template and its p5/p95-envelope + subject-profile headers,
    the seven CurveFigure call-sites' axis labels, the PBPK frame
    table's headers with the population summary table's, and the PK-2
    custom compartmental card's chrome (its title and description, the
    model-source and event-list labels with their arias, the NCA-column
    label with its aria, the run pair with its busy label, the grid
    note, the states/outputs/points report leads, and the NCA
    readout's lead) — through the ``pkpdFit`` branch while every
    machine VALUE (the parameter names — the c0/ka/ke/dose/V/τ class,
    e0/emax/ec50/hill, the measured report values; the model names
    iv-bolus/bateman/superposition/pbpk/pd/population and the iv/oral
    route tokens; the response's own column names — the PBPK
    compartments, C_plasma, the ODE states/outputs and the NCA
    summary's metric keys, the population summary's mean/p5/p95 series
    names; the request vocabulary and the backend's own route paths
    POST /api/v1/pkpd/…) stays machine — a re-frozen English literal in
    the stage region is a red test."""
    src = _read(PKPD_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdFit" in src
    assert "fitStrings" in src, "the lane var left the page top"
    region = _pkpd_fit_stage_region(src)

    # the lookup render sites — one pin per key of the branch (45)
    for key in (
        "title",
        "descriptionPopulation",
        "descriptionPd",
        "descriptionAnalyticTemplate",
        "simulateButton",
        "runningLabel",
        "popMetaTemplate",
        "gridPointsTemplate",
        "popRelayLabel",
        "popProgressTemplate",
        "popProgressIdleNote",
        "ivReportTemplate",
        "batReportTemplate",
        "supReportTemplate",
        "pbReportTemplate",
        "pdReportTemplate",
        "popReportTemplate",
        "xTimeLabel",
        "concLabel",
        "yCplasmaLabel",
        "yEffectLabel",
        "ySubjectOneConcLabel",
        "yModelUnitsTemplate",
        "tableHeaderTime",
        "tableHeaderCPlasma",
        "popEnvelopeHeader",
        "tableHeaderP5",
        "tableHeaderMean",
        "tableHeaderP95",
        "subjectProfilesTemplate",
        "odeTitle",
        "odeDescription",
        "odeModelLabel",
        "odeModelAria",
        "odeEventsLabel",
        "odeEventsAria",
        "odeNcaLabel",
        "odeNcaAria",
        "odeRunButton",
        "odeSimulatingLabel",
        "odeGridTemplate",
        "odeStatesLeadTemplate",
        "odeOutputsSuffixTemplate",
        "odePointsSuffixTemplate",
        "ncaLeadTemplate",
    ):
        assert f"fitStrings.{key}" in region, (
            f"the lane lookup left the Fit/Simulate stage region: {key}"
        )

    # the machine VALUE stays machine: the population envelope's series
    # names ride the response's own summary keys verbatim, the PBPK
    # frame's compartment columns and the ODE engine's own sample/
    # column tokens stay page-local (never localized)
    for machine_pin in (
        'name: "mean",',
        'name: "p5",',
        'name: "p95",',
        '{c}</th>',
        'placeholder="C2"',
        'row["C_plasma"]',
        "pbResult.compartments.join(\" \")",
        "odeResult.states.join(\" · \")",
        "Object.keys(odeResult.outputs).join(\" · \")",
        "`${k} ${typeof v === \"number\" ? formatValue(v) : v}`",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request vocabulary rides the backend's own request shapes
    # (the handlers sit above the region, at the component top)
    for request_pin in (
        "setIvResult(await pkpdApi.ivBolus({ c0, ke, times: grid }));",
        "await pkpdApi.bateman({ dosePerVolume: dose, ka, ke, times: grid }),",
        "await pkpdApi.superposition({",
        "nDoses: doses,",
        "await pkpdApi.pbpk({",
        "route: pbRoute,",
        "await pkpdApi.pd({",
        "hill: pdHill,",
        "await pkpdApi.population({",
        "omegaDiag: [omega],",
        "nSubjects: subjects,",
        "mode: popMode,",
        "await pkpdApi.ode({",
        'ncaColumn: odeNcaColumn.trim() === "" ? null : odeNcaColumn.trim(),',
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage, a stage-5
    # handler, or the binding's own flight comment legitimately
    # carries the same phrase)
    for refusal in (
        '"Run the model"',
        "the seeded simulate_population with IIV on ka",
        ("the sigmoid Emax effect_table (the response curve is the"
         " engine's own verdict)."),
        "the analytical model curve over the configured grid",
        '"Simulate"',
        '"the population body relay"',
        "job.progress envelopes · last:",
        "the backend's own progress callback drives one",
        "the backend&apos;s own progress callback drives one",
        "one-compartment IV bolus",
        "one-compartment oral (bateman)",
        "oral superposition · τ",
        "minimal PBPK (",
        "sigmoid Emax · e0",
        "population simulation · ",
        "subject profiles (",
        "the p5/p95 envelope (the first/last third of the grid)",
        '"Custom compartmental model"',
        "the REAL `ODEModel`",
        "`solve_ode` engines",
        "the model source (the engine's own grammar)",
        "the model source (the engine&apos;s own grammar)",
        "the dosing event list (one record per line: time amt",
        '"NCA column (blank = none)"',
        '"the ODE model source"',
        '"the ODE dosing event list"',
        '"the ODE NCA column"',
        '"Simulate ODE"',
        "the grid rides the stage-4 time grid",
        "NCA over {odeResult.nca.column}",
        '` · outputs ${Object.keys(odeResult.outputs)',
        '>C_plasma</th>',
        ">p5</th>",
        ">mean</th>",
        ">p95</th>",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the Inspect stage's own busy labels
    # carry the quoted "running…"; the Visualization stage's own figure
    # call-sites carry the same axis-label attributes; the binding's
    # own flight comment names the Latin route paths and the machine
    # tokens as Latin-in-Persian rules
    for refusal in (
        '"running\u2026"',
        '"simulating\u2026"',
        'xLabel="time (h)"',
        'yLabel="concentration (mg/L)"',
        'yLabel="C_plasma (mg/L)"',
        'xLabel="concentration (mg/L)"',
        'yLabel="effect (model units)"',
        'yLabel="subject 1 concentration (mg/L)"',
        "time (h) \u2192 concentration (mg/L)",
        "time (h) \u2192 C_plasma (mg/L)",
        "concentration (mg/L) \u2192 effect (model units)",
        ">time</th>",
        "POST /api/v1/pkpd/",
        "RK4",
        "· outputs",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the Fit/Simulate stage region: {refusal}"
        )


def test_the_pkpd_fit_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdFit`` branch with the
    identical flat key inventory (45 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;` entity and
    the multi-line prose normalized to the rendered characters — the
    frozen anchors); the Persian is a real translation with the
    machine tokens (IV bolus, bateman, superposition, PBPK, Emax, c0,
    ka, ke, e0, emax, ec50, hill, τ, dose/V, C_plasma, job.progress,
    simulate_population, IIV, CANCELLED, FAILED, effect_table, mean,
    p5, p95, seed, RK4, NCA, ODE, ODEModel, solve_ode, d/dt(...), ii,
    addl, amt, rate, cmt, mg/L, 1/h, (h), (model units) and the POST
    /api/v1/pkpd/* route paths) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdFit")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdFit")

    # 43 = the letter-only flat parser's count (the branch's two
    # digit-keyed entries ride outside _ts_branch's key class — the
    # descriptor-generation precedent)
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 43

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Run the model"
    assert en_branch["simulateButton"] == "Simulate"
    assert en_branch["runningLabel"] == "running\u2026"
    assert en_branch["descriptionPopulation"] == (
        "POST /api/v1/pkpd/population \u2014 the seeded"
        " simulate_population with IIV on ka; job mode batches 50"
        " subjects per progress envelope, cancelling is native"
        " (CANCELLED, never FAILED)."
    )
    assert en_branch["descriptionPd"] == (
        "POST /api/v1/pkpd/pd \u2014 the sigmoid Emax effect_table (the"
        " response curve is the engine's own verdict)."
    )
    assert en_branch["descriptionAnalyticTemplate"] == (
        "POST /api/v1/pkpd/{0} \u2014 the analytical model curve over"
        " the configured grid."
    )
    assert en_branch["popMetaTemplate"] == "{0} subjects · {1} mode"
    assert en_branch["gridPointsTemplate"] == "{0} grid points"
    assert en_branch["popRelayLabel"] == "the population body relay"
    assert en_branch["popProgressTemplate"] == (
        "{0} job.progress envelopes · last: {1}% · {2}"
    )
    assert en_branch["popProgressIdleNote"] == (
        "the backend's own progress callback drives one job.progress"
        " envelope per 50-subject batch"
    )
    assert en_branch["ivReportTemplate"] == (
        "one-compartment IV bolus · c0 {0} mg/L · ke {1} 1/h · {2}"
        " points · time (h) \u2192 concentration (mg/L) · POST"
        " /api/v1/pkpd/iv-bolus"
    )
    assert en_branch["batReportTemplate"] == (
        "one-compartment oral (bateman) · dose/V {0} mg/L · ka {1} 1/h"
        " · ke {2} 1/h · {3} points · time (h) \u2192 concentration"
        " (mg/L) · POST /api/v1/pkpd/bateman"
    )
    assert en_branch["supReportTemplate"] == (
        "oral superposition · τ {0} h · {1} doses · {2} points · time"
        " (h) \u2192 concentration (mg/L) · POST /api/v1/pkpd/superposition"
    )
    assert en_branch["pbReportTemplate"] == (
        "minimal PBPK ({0}) · {1} mg · {2} + C_plasma · {3} rows ·"
        " time (h) \u2192 C_plasma (mg/L) · POST /api/v1/pkpd/pbpk"
    )
    assert en_branch["pdReportTemplate"] == (
        "sigmoid Emax · e0 {0} · emax {1} · ec50 {2} · hill {3} · {4}"
        " points · concentration (mg/L) \u2192 effect (model units) ·"
        " POST /api/v1/pkpd/pd"
    )
    assert en_branch["popReportTemplate"] == (
        "population simulation · {0} subjects · {1} grid points ·"
        " seed {2} · mean/p5/p95 + {3} subject profiles · time (h)"
        " \u2192 concentration (mg/L)"
    )
    assert en_branch["xTimeLabel"] == "time (h)"
    assert en_branch["concLabel"] == "concentration (mg/L)"
    assert en_branch["yCplasmaLabel"] == "C_plasma (mg/L)"
    assert en_branch["yEffectLabel"] == "effect (model units)"
    assert en_branch["ySubjectOneConcLabel"] == (
        "subject 1 concentration (mg/L)"
    )
    assert en_branch["yModelUnitsTemplate"] == "{0} (model units)"
    assert en_branch["tableHeaderTime"] == "time"
    assert en_branch["tableHeaderCPlasma"] == "C_plasma"
    assert en_branch["popEnvelopeHeader"] == (
        "the p5/p95 envelope (the first/last third of the grid)"
    )
    # (the two digit-bearing table headers ride outside the flat
    # parser's key class — pinned raw against the en/fa sources, the
    # descriptor-generation precedent)
    _en_raw = (I18N / "en.ts").read_text(encoding="utf-8")
    _fa_raw = (I18N / "fa.ts").read_text(encoding="utf-8")
    assert 'tableHeaderP5: "p5",' in _en_raw
    assert 'tableHeaderP95: "p95",' in _en_raw
    assert "tableHeaderP5" in _fa_raw and "صدکِ p5" in _fa_raw
    assert "tableHeaderP95" in _fa_raw and "صدکِ p95" in _fa_raw
    assert en_branch["tableHeaderMean"] == "mean"
    assert en_branch["subjectProfilesTemplate"] == "subject profiles ({0} shown)"
    assert en_branch["odeTitle"] == "Custom compartmental model"
    assert en_branch["odeDescription"] == (
        "POST /api/v1/pkpd/ode \u2014 the REAL `ODEModel` + `solve_ode`"
        " engines over the engine's own model grammar (`d/dt(...)`"
        " lines, parameter assignments, declared outputs) and its event"
        " table (bolus, infusion, `ii`/`addl` regimens, missed doses as"
        " zero-`amt` rows); the NCA-on-top rides the column you name."
    )
    assert en_branch["odeModelLabel"] == (
        "the model source (the engine's own grammar)"
    )
    assert en_branch["odeModelAria"] == "the ODE model source"
    assert en_branch["odeEventsLabel"] == (
        "the dosing event list (one record per line: time amt [rate="
        " cmt= ii= addl=])"
    )
    assert en_branch["odeEventsAria"] == "the ODE dosing event list"
    assert en_branch["odeNcaLabel"] == "NCA column (blank = none)"
    assert en_branch["odeNcaAria"] == "the ODE NCA column"
    assert en_branch["odeRunButton"] == "Simulate ODE"
    assert en_branch["odeSimulatingLabel"] == "simulating\u2026"
    assert en_branch["odeGridTemplate"] == (
        "the grid rides the stage-4 time grid ({0} points) · RK4"
    )
    assert en_branch["odeStatesLeadTemplate"] == "states {0}"
    assert en_branch["odeOutputsSuffixTemplate"] == " · outputs {0}"
    assert en_branch["odePointsSuffixTemplate"] == (
        "· {0} points · POST /api/v1/pkpd/ode"
    )
    assert en_branch["ncaLeadTemplate"] == "NCA over {0} \u2014 "

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/pkpd/population",
        "simulate_population",
        "IIV",
        "ka",
        "job",
        "CANCELLED",
        "FAILED",
    ):
        assert token in fa_branch["descriptionPopulation"], (
            f"the {token} token left the Persian population description"
        )
    for token in ("POST /api/v1/pkpd/pd", "effect_table", "Emax"):
        assert token in fa_branch["descriptionPd"], (
            f"the {token} token left the Persian PD description"
        )
    assert "POST /api/v1/pkpd/{0}" in fa_branch["descriptionAnalyticTemplate"]
    assert "job.progress" in fa_branch["popProgressTemplate"]
    assert "job.progress" in fa_branch["popProgressIdleNote"]
    for token in ("c0", "ke", "mg/L", "1/h", "POST /api/v1/pkpd/iv-bolus"):
        assert token in fa_branch["ivReportTemplate"], (
            f"the {token} token left the Persian IV report"
        )
    for token in ("dose/V", "ka", "ke", "bateman", "POST /api/v1/pkpd/bateman"):
        assert token in fa_branch["batReportTemplate"], (
            f"the {token} token left the Persian bateman report"
        )
    for token in ("τ", "POST /api/v1/pkpd/superposition"):
        assert token in fa_branch["supReportTemplate"], (
            f"the {token} token left the Persian superposition report"
        )
    for token in ("PBPK", "C_plasma", "mg", "POST /api/v1/pkpd/pbpk"):
        assert token in fa_branch["pbReportTemplate"], (
            f"the {token} token left the Persian PBPK report"
        )
    for token in ("Emax", "e0", "emax", "ec50", "hill", "mg/L", "POST /api/v1/pkpd/pd"):
        assert token in fa_branch["pdReportTemplate"], (
            f"the {token} token left the Persian PD report"
        )
    for token in ("mean/p5/p95", "seed"):
        assert token in fa_branch["popReportTemplate"], (
            f"the {token} token left the Persian population report"
        )
    assert "mg/L" in fa_branch["concLabel"]
    assert "C_plasma" in fa_branch["yCplasmaLabel"]
    assert "mg/L" in fa_branch["yCplasmaLabel"]
    assert "p5/p95" in fa_branch["popEnvelopeHeader"]
    # (the digit-bearing headers ride the raw-source pins above — the
    # Persian values صدکِ p5 / صدکِ p95 carry the Latin tokens)
    assert "mean" in fa_branch["tableHeaderMean"]
    assert "C_plasma" in fa_branch["tableHeaderCPlasma"]
    for token in (
        "POST /api/v1/pkpd/ode",
        "ODEModel",
        "solve_ode",
        "d/dt(...)",
        "ii",
        "addl",
        "amt",
        "NCA",
    ):
        assert token in fa_branch["odeDescription"], (
            f"the {token} token left the Persian ODE description"
        )
    assert "ODE" in fa_branch["odeModelAria"]
    assert "ODE" in fa_branch["odeEventsAria"]
    assert "time amt [rate= cmt= ii= addl=]" in fa_branch["odeEventsLabel"]
    assert "NCA" in fa_branch["odeNcaAria"]
    # (the en/fa labels are the NCA column line — the ODE context lives
    # in the neighboring keys, so the honest Latin token pin is NCA)
    assert "NCA" in fa_branch["odeNcaLabel"]
    assert "ODE" in fa_branch["odeRunButton"]
    assert "RK4" in fa_branch["odeGridTemplate"]
    assert "POST /api/v1/pkpd/ode" in fa_branch["odePointsSuffixTemplate"]
    assert "NCA" in fa_branch["ncaLeadTemplate"]
    assert "1" in fa_branch["ySubjectOneConcLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_pkpd_fit_ride_is_pinned() -> None:
    """The Fit/Simulate stage lane's vitest twin carries the
    frozen-anchor, idle-chrome, model-branch-description, analytic-run
    with its request-payload pin and report templates, the axis-label
    probes, the population job lane (request pin, relay, idle note,
    progress template), the PBPK frame table, the ODE run with its
    request pins and NCA readout, the busy-pair, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpFit.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # request payloads, the machine reports, the axis labels, the
    # population job relay, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.pkpdFit.title",
        "en.pkpdFit.descriptionPopulation",
        "en.pkpdFit.descriptionAnalyticTemplate",
        "en.pkpdFit.simulateButton",
        "en.pkpdFit.runningLabel",
        "en.pkpdFit.gridPointsTemplate",
        "en.pkpdFit.popMetaTemplate",
        "en.pkpdFit.popRelayLabel",
        "en.pkpdFit.popProgressIdleNote",
        "en.pkpdFit.popProgressTemplate",
        "en.pkpdFit.ivReportTemplate",
        "en.pkpdFit.batReportTemplate",
        "en.pkpdFit.supReportTemplate",
        "en.pkpdFit.pbReportTemplate",
        "en.pkpdFit.pdReportTemplate",
        "en.pkpdFit.popReportTemplate",
        "en.pkpdFit.xTimeLabel",
        "en.pkpdFit.concLabel",
        "en.pkpdFit.yCplasmaLabel",
        "en.pkpdFit.yEffectLabel",
        "en.pkpdFit.ySubjectOneConcLabel",
        "en.pkpdFit.yModelUnitsTemplate",
        "en.pkpdFit.tableHeaderTime",
        "en.pkpdFit.tableHeaderCPlasma",
        "en.pkpdFit.popEnvelopeHeader",
        "en.pkpdFit.tableHeaderP5",
        "en.pkpdFit.tableHeaderMean",
        "en.pkpdFit.tableHeaderP95",
        "en.pkpdFit.subjectProfilesTemplate",
        "en.pkpdFit.odeTitle",
        "en.pkpdFit.odeDescription",
        "en.pkpdFit.odeModelAria",
        "en.pkpdFit.odeEventsAria",
        "en.pkpdFit.odeNcaLabel",
        "en.pkpdFit.odeRunButton",
        "en.pkpdFit.odeSimulatingLabel",
        "en.pkpdFit.odeGridTemplate",
        "en.pkpdFit.odeStatesLeadTemplate",
        "en.pkpdFit.odeOutputsSuffixTemplate",
        "en.pkpdFit.odePointsSuffixTemplate",
        "en.pkpdFit.ncaLeadTemplate",
        "fa.pkpdFit.title",
        "fa.pkpdFit.simulateButton",
        "fa.pkpdFit.batReportTemplate",
        "fa.pkpdFit.odeModelAria",
        "Object.keys(fa.pkpdFit)",
        "bateman",
        "iv-bolus",
        "superposition",
        "pbpk",
        "d/dt(depot) = -KA * depot",
        "gut lung liver kidney rest",
        "C_plasma",
        "mean/p5/p95",
        "theta: [5, 1.5, 0.25],",
        "nSubjects: 120,",
        'mode: "job",',
        'expect(options.ncaColumn).toBe("C2")',
        "AUC",
        "t_half_terminal",
        "job-r555-pop",
        "bateman curve failed: engine offline",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0627\u062c\u0631\u0627\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.pkpd.fit.label",
        "5 · Fit/Simulate",
        "renderAndOpen",
        "gotoFit",
        "selectModel",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

"""r558 — the Bacteriology & AMR Organisms stage lane guards (the
``amrOrganisms`` branch, the twin, and the ride). Staged by the batch-C
wave-3 authoring agent for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` helpers to be in scope — reused, never redefined — and
reuses the ``AMR_PAGE`` constant the r556 guards already defined
(never redefined here)."""


def _amr_organisms_stage_region(src: str) -> str:
    """The Organisms stage's own slice of the Bacteriology page — from
    the stage function's gate to the Isolates stage's gate (the slice
    the region-scoped re-frozen-literal refusals police; the taxonomy
    import/history cards the stage renders are defined outside it — a
    neighboring lane, not this one's to ride)."""
    start = src.find("function OrganismsStage()")
    assert start != -1, "the organisms stage gate left the page"
    end = src.find("function IsolatesStage()", start)
    assert end != -1, "the isolates stage gate left the page"
    return src[start:end]


def test_the_amr_organisms_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its Organisms stage — the catalog
    card (the title, the description), the search lane (the sr-only
    search label, the placeholder with its Latin species examples, the
    search button, the busy loading label, the result-count caption
    template, the six column headers, and the empty state), the
    seed-catalog note, and the r426 detail drill-down (the title, the
    GET /api/v1/amr/organisms/{tax_id} route note, the TaxID label and
    placeholder, the read pair with its busy label, the numeric-TaxID
    guard wording, the detail record's eight field labels, and the two
    provenance tails) — through the ``amrOrganisms`` branch while every
    machine VALUE (the organism/species vocabulary — the scientific
    names, the synonyms, the lineage and morphology metadata, the
    gram/oxygen/group values, the WHO BPPL tier with its context — the
    tax_id tokens, the provenance block values, the honest dashes, and
    the backend's own route paths) stays machine — a re-frozen English
    literal in the region is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrOrganisms" in src
    assert "organismsStrings" in src, "the lane var left the region top"
    region = _amr_organisms_stage_region(src)

    # the lookup render sites — one pin per key of the branch (32)
    for pin in (
        "organismsStrings.title",
        "organismsStrings.description",
        "organismsStrings.searchLabel",
        "organismsStrings.searchPlaceholder",
        "organismsStrings.searchButton",
        "organismsStrings.loadingLabel",
        "organismsStrings.catalogCaptionTemplate",
        "organismsStrings.scientificNameHeader",
        "organismsStrings.taxIdHeader",
        "organismsStrings.gramHeader",
        "organismsStrings.oxygenHeader",
        "organismsStrings.groupHeader",
        "organismsStrings.bpplHeader",
        "organismsStrings.catalogEmpty",
        "organismsStrings.seedNote",
        "organismsStrings.detailTitle",
        "organismsStrings.detailRouteNote",
        "organismsStrings.detailTaxIdLabel",
        "organismsStrings.detailTaxIdPlaceholder",
        "organismsStrings.detailButton",
        "organismsStrings.detailBusyLabel",
        "organismsStrings.numericTaxIdFirst",
        "organismsStrings.detailScientificNameLabel",
        "organismsStrings.detailTaxIdField",
        "organismsStrings.detailLineageLabel",
        "organismsStrings.detailMorphologyLabel",
        "organismsStrings.detailBpplLabel",
        "organismsStrings.detailSynonymsLabel",
        "organismsStrings.detailSourceLabel",
        "organismsStrings.detailProvenanceLabel",
        "organismsStrings.detailDemoTail",
        "organismsStrings.detailLicensedTail",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the request vocabulary rides the backend's own shapes — the
    # catalog search (the typed query string), the detail lane (the
    # numeric TaxID coerced from the trimmed input)
    for request_pin in (
        ".organisms(q)",
        ".organismDetail(taxId)",
        "Number(detailTaxId.trim())",
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the machine VALUE stays machine — the catalog cells, the honest
    # dashes, the detail record's compositions (never frozen)
    for machine_pin in (
        "String(o.tax_id)",
        'o.organism_group || "\u2014"',
        'o.bppl_tier === "not_listed"',
        'o.synonyms.join(", ")',
        "{detail.family} / {detail.genus} / {detail.species}",
        "{detail.gram_stain} \u00b7 {detail.oxygen_requirement}",
        "{detail.morphology}",
        'detail.synonyms.join(", ")',
        "detail.taxonomy_source",
        "detail.provenance.provider",
        "detail.provenance.synthetic_demo",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase — the taxonomy import/history
    # cards below the stage's body still carry their own part25
    # chrome, a neighboring lane's to ride, never re-frozen here)
    for refusal in (
        "Organism &amp; taxonomy catalog",
        "Searchable seed catalog (part24",
        "never an isolate susceptibility result",
        "e.g. aureus, Enterobacterales, gonorrhoeae",
        "Loading the organism catalog\u2026",
        "Organism catalog \u2014 ${rows.length} result(s)",
        "No organisms matched",
        "Seed summary catalog",
        "re-verifies against NCBI",
        "Not an exhaustive taxonomy",
        "Read one organism&rsquo;s record",
        "GET /api/v1/amr/organisms/&#123;tax_id&#125;",
        "the authoritative single-organism read",
        "name a numeric NCBI TaxID first",
        "e.g. 1280 (Staphylococcus aureus)",
        '"Read the detail lane"',
        "\u00b7 synthetic demo row",
        "\u00b7 licensed import",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the small header/row labels, the busy label
    # the sibling cards share, the machine-field label)
    for refusal in (
        '"Search"',
        '"Search organisms"',
        '"Scientific name"',
        '"TaxID"',
        '"Gram"',
        '"Oxygen"',
        '"Group"',
        '"BPPL tier"',
        '"Reading\u2026"',
        '"scientific name"',
        '"tax_id"',
        '"family / genus / species"',
        '"gram \u00b7 oxygen \u00b7 morphology"',
        '"WHO BPPL tier"',
        '"synonyms"',
        '"taxonomy source"',
        '"provenance"',
        '"The NCBI TaxID to read"',
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_organisms_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrOrganisms`` branch with the
    identical flat key inventory (32 letter-keyed entries — no
    digit-keyed drops); the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (NCBI, TaxID, WHO BPPL,
    part24 §2.2, NCBI Taxonomy, BacDive, aureus, Enterobacterales,
    gonorrhoeae, 1280, Staphylococcus aureus, tax_id, and the GET
    /api/v1/amr/organisms/{tax_id} route) kept Latin inside the
    Persian prose — every Persian value carries Arabic-script
    characters (no exemptions in this branch)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrOrganisms")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrOrganisms")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 32

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Organism & taxonomy catalog"
    assert en_branch["description"] == (
        "Searchable seed catalog (part24 \u00a72.2 families) \u2014 every row "
        "carries NCBI TaxID, lineage, gram/morphology metadata and "
        "provenance. The WHO BPPL tier is a public-health priority "
        "label, never an isolate susceptibility result."
    )
    assert en_branch["searchPlaceholder"] == (
        "e.g. aureus, Enterobacterales, gonorrhoeae"
    )
    assert en_branch["catalogCaptionTemplate"] == (
        "Organism catalog \u2014 {0} result(s)"
    )
    assert en_branch["catalogEmpty"] == (
        "No organisms matched \u2014 try a shorter query."
    )
    assert en_branch["seedNote"] == (
        "Seed summary catalog \u2014 every row is provenance-tagged; the "
        "data-driven import lane below re-verifies against NCBI "
        "Taxonomy / BacDive extracts. Not an exhaustive taxonomy."
    )
    assert en_branch["detailTitle"] == (
        "Read one organism\u2019s record (the detail lane)"
    )
    assert en_branch["detailRouteNote"] == (
        "GET /api/v1/amr/organisms/{tax_id} \u2014 the authoritative "
        "single-organism read: the full lineage (family / genus / "
        "species), the morphology and oxygen metadata, the synonyms, "
        "the WHO BPPL tier with its context, and the provenance block "
        "(provider, license, attribution, checksum)."
    )
    assert en_branch["detailTaxIdPlaceholder"] == (
        "e.g. 1280 (Staphylococcus aureus)"
    )
    assert en_branch["numericTaxIdFirst"] == (
        "name a numeric NCBI TaxID first (the rows above carry them)"
    )
    assert en_branch["detailDemoTail"] == "\u00b7 synthetic demo row"
    assert en_branch["detailLicensedTail"] == "\u00b7 licensed import"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("NCBI", "TaxID", "WHO BPPL", "part24 \u00a72.2"):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in ("NCBI Taxonomy", "BacDive"):
        assert token in fa_branch["seedNote"], (
            f"the {token} token left the Persian seed note"
        )
    for token in ("aureus", "Enterobacterales", "gonorrhoeae"):
        assert token in fa_branch["searchPlaceholder"], (
            f"the {token} token left the Persian search placeholder"
        )
    assert "GET /api/v1/amr/organisms/{tax_id}" in fa_branch["detailRouteNote"]
    for token in ("1280", "Staphylococcus aureus"):
        assert token in fa_branch["detailTaxIdPlaceholder"], (
            f"the {token} token left the Persian TaxID placeholder"
        )
    assert "tax_id" in fa_branch["detailTaxIdField"]
    # (the Persian word order splits the token pair — the machine
    # tokens stay Latin, each pinned on its own)
    assert "NCBI" in fa_branch["numericTaxIdFirst"]
    assert "TaxID" in fa_branch["numericTaxIdFirst"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters — no exemptions in this branch)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_amr_organisms_ride_is_pinned() -> None:
    """The Organisms stage lane's vitest twin carries the
    frozen-anchor, idle-state, loading-label, search-drive,
    empty-state, detail round-trip, busy-label, numeric-guard,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrOrganisms.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine catalog rows and detail
    # records, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrOrganisms.title",
        "en.amrOrganisms.description",
        "en.amrOrganisms.searchLabel",
        "en.amrOrganisms.searchPlaceholder",
        "en.amrOrganisms.searchButton",
        "en.amrOrganisms.loadingLabel",
        "en.amrOrganisms.catalogCaptionTemplate",
        "en.amrOrganisms.catalogEmpty",
        "en.amrOrganisms.seedNote",
        "en.amrOrganisms.detailTitle",
        "en.amrOrganisms.detailRouteNote",
        "en.amrOrganisms.detailTaxIdLabel",
        "en.amrOrganisms.detailTaxIdPlaceholder",
        "en.amrOrganisms.detailButton",
        "en.amrOrganisms.detailBusyLabel",
        "en.amrOrganisms.numericTaxIdFirst",
        "en.amrOrganisms.detailDemoTail",
        "en.amrOrganisms.detailLicensedTail",
        "fa.amrOrganisms.title",
        "fa.amrOrganisms.searchButton",
        "fa.amrOrganisms.catalogCaptionTemplate",
        "fa.amrOrganisms.catalogEmpty",
        "fa.amrOrganisms.detailRouteNote",
        "fa.amrOrganisms.detailTaxIdField",
        "Object.keys(fa.amrOrganisms)",
        "stageVocabulary",
        "aureus",
        "Enterobacterales",
        "gonorrhoeae",
        "Escherichia coli",
        "Staphylococcus aureus",
        "Neisseria gonorrhoeae",
        "Staphylococcaceae / Staphylococcus / aureus",
        "Neisseriaceae / Neisseria / gonorrhoeae",
        "1280",
        "562",
        "485",
        "facultative_anaerobe",
        "obligate_aerobe",
        "pharmaml-seed 1 (internal seed)",
        "ncbi-taxonomy 2 (public domain)",
        "tax_id 9999 is not in the catalog",
        "organismsMock",
        "detailMock",
        "در حالِ خواندن…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# ---------------------------------------------------------------------------
# part27 Phase 6 (r560 — the Visualization page-body's Compare stage lane,
# the thirty-rounds firing continuing): the Filter/compare card, the
# cross-workflow rollup with its comparison-only gate, the per-workflow
# pickers and the comparison view (the ``vizCompare`` branch) — the machine
# VALUE (the registry's own artifact kinds, the producing workflow ids and
# their owned row values, the ownership token, the request keys (unowned,
# workflow, limit), the handler-composed refusal and verdict prose, and the
# backend's own route paths) stays machine page-local.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there (reused, never
# redefined), and the page constant VIZ_PAGE is the r559 guards' own —
# reused here, never redefined.


def _viz_compare_stage_region(src: str) -> str:
    """The stage-gated region of the Compare lane: from the
    ``stage === "compare"`` gate to the next stage gate
    (``stage === "export"``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases the neighboring stages
    legitimately carry — the select stage's own view-record row labels,
    the choose stage's own catalog table headers, the stage registry's
    own ``Compare`` label, the ArtifactRow's own Select button — stay
    out of scope)."""
    start = src.find('stage === "compare"')
    assert start != -1, "the compare stage gate left the page"
    end = src.find('stage === "export"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_compare_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its folded Compare stage — the
    Filter/compare card's title and description, the kind-filter chips
    (the "all" chip with its count, the per-kind chip template, the
    refresh button), the compare pair's latest/previous header template
    with the four record-field row labels and the digest-verified
    download button, the two honest empty states, and the Cross-workflow
    card (title and description, the empty state, the sr-only caption,
    the six table headers, the unowned row template over the machine
    ownership token, the select/deselect pair with the aria template and
    the two button labels, the comparison-set heading with the two-slot
    gate note, the per-workflow picker with its busy and no-rows notes,
    its label and aria template, the empty option and the filename/kind
    option template, the compare button, the build-a-set empty state,
    and the comparison view's two-slot heading and record-caption
    templates with the nine field row labels and the not-stated
    fallback) — through the ``vizCompare`` branch while every machine
    VALUE (the registry's own artifact kinds, the producing workflow
    ids and their owned row values, the ownership token, the request
    keys, the handler-composed refusal and verdict prose, and the
    backend's own route paths) stays machine — a re-frozen English
    literal in the stage is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizCompare" in src
    assert "compareStrings" in src, "the lane var left the page top"
    region = _viz_compare_stage_region(src)

    # the lookup render sites — one pin per key of the branch (50)
    for pin in (
        "compareStrings.filterCompareTitle",
        "compareStrings.filterCompareDescription",
        "compareStrings.allKindsChipTemplate",
        "compareStrings.kindChipTemplate",
        "compareStrings.refreshButton",
        "compareStrings.latestLabel",
        "compareStrings.previousLabel",
        "compareStrings.pairRoleKindTemplate",
        "compareStrings.filenameLabel",
        "compareStrings.sizeLabel",
        "compareStrings.shaRowLabel",
        "compareStrings.createdLabel",
        "compareStrings.downloadVerifiedButton",
        "compareStrings.needOneMoreEmptyState",
        "compareStrings.needTwoEmptyState",
        "compareStrings.crossWorkflowTitle",
        "compareStrings.crossWorkflowDescription",
        "compareStrings.noWorkflowArtifactsEmptyState",
        "compareStrings.rollupCaption",
        "compareStrings.headerWorkflow",
        "compareStrings.headerArtifacts",
        "compareStrings.headerKinds",
        "compareStrings.headerBytes",
        "compareStrings.headerNewest",
        "compareStrings.headerCompare",
        "compareStrings.unownedRowTemplate",
        "compareStrings.selectWord",
        "compareStrings.deselectWord",
        "compareStrings.selectWorkflowAriaTemplate",
        "compareStrings.selectButton",
        "compareStrings.selectedButton",
        "compareStrings.comparisonSetHeading",
        "compareStrings.gateNoteTemplate",
        "compareStrings.loadingWorkflowArtifactsLabel",
        "compareStrings.noRowsLoadedNote",
        "compareStrings.workflowOwnsNothingNote",
        "compareStrings.artifactToCompareLabel",
        "compareStrings.artifactToCompareAriaTemplate",
        "compareStrings.pickOneOption",
        "compareStrings.artifactOptionTemplate",
        "compareStrings.compareAcrossWorkflowsButton",
        "compareStrings.buildSetEmptyState",
        "compareStrings.comparisonHeadingTemplate",
        "compareStrings.comparisonRecordCaptionTemplate",
        "compareStrings.sourceIdLabel",
        "compareStrings.runIdLabel",
        "compareStrings.kindLabel",
        "compareStrings.familyLabel",
        "compareStrings.unitsLabel",
        "compareStrings.notStatedLabel",
    ):
        assert pin in region, f"the lane lookup left the compare stage: {pin}"

    # the machine VALUE stays machine — the ownership token rides the
    # unowned row template and the two unowned fallbacks verbatim, the
    # kinds ×n cell stays the machine composition, and the honest dash
    # stays the machine placeholder
    for machine_pin in (
        'fmt(compareStrings.unownedRowTemplate, "unowned")',
        'artifactWorkflow(row) ?? "unowned"',
        "`${kind} ×${n}`",
        '"—"',
    ):
        assert machine_pin in region, (
            f"the machine value left the stage: {machine_pin}"
        )

    # the request vocabulary rides the backend's own filter lanes (the
    # mount's unowned pull, the picker's bounded workflow pull, and the
    # rollup's own workflow-summary lane)
    for request_pin in (
        "list({ unowned: true })",
        "list({ workflow, limit: 20 })",
        "workflowSummary()",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    # the handler-composed refusal and compatibility verdict stay machine
    # (the comparison-only gate's own prose, never a dictionary lookup)
    for handler_pin in (
        "Comparison refused — the generic Visualization surface compares only ACROSS workflows",
        "different artifact kinds (",
        "format-compatible side by side",
    ):
        assert handler_pin in src, f"the handler pin left: {handler_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "Filter &amp; compare",
        "Filter & compare",
        "This pane compares THIS page",
        "the registry filter narrows the",
        "all ({registry",
        "{kind} (",
        "generate one more artifact to compare (two are needed)",
        "generate artifacts first — the compare pane needs two",
        "Cross-workflow comparison",
        "this rollup compares them across",
        "no workflow-owned artifacts yet",
        "The cross-workflow artifact rollup",
        "unowned (this page)",
        "The comparison set — one artifact per selected workflow",
        "the gate: ",
        "loading this workflow's artifacts",
        "no rows loaded (deselect and reselect to retry)",
        "this workflow owns no registered artifacts yet",
        "the artifact to compare",
        "— pick one —",
        "Compare across workflows",
        "select one or more workflows in the table above",
        "The comparison — {compareView.length} artifacts across",
        "comparison record",
        '"not stated"',
        "the cross-workflow comparison",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases the neighboring stages
    # legitimately carry (the select stage's own view-record row labels
    # and the choose stage's catalog header, the stage registry's own
    # Compare label, the ArtifactRow's own Select button)
    for refusal in (
        "Refresh",
        ">filename</td>",
        ">size</td>",
        ">sha256</td>",
        ">created</td>",
        ">source id</td>",
        ">run id</td>",
        ">kind</td>",
        ">family</td>",
        ">units</td>",
        ">Workflow</th>",
        ">Artifacts</th>",
        ">Kinds</th>",
        ">Bytes</th>",
        ">Newest</th>",
        ">Compare</th>",
        '"latest"',
        '"previous"',
        '"deselect"',
        '"select"',
        '"Selected"',
        '"Select"',
    ):
        assert refusal not in region, (
            f"the literal re-froze into the compare stage region: {refusal!r}"
        )


def test_the_viz_compare_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizCompare`` branch with the
    identical flat key inventory (50 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX entities normalized
    to the rendered characters — the frozen anchors); the Persian is a
    real translation with the machine tokens (unowned, sha256, ML,
    deep-learning, docking, MD, dock, trajectory, digest, and the
    {0}/{1} slots riding the machine kinds, workflow ids and counts)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "vizCompare")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizCompare")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 50

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["filterCompareTitle"] == "Filter & compare"
    assert en_branch["crossWorkflowTitle"] == "Cross-workflow comparison"
    assert en_branch["selectWorkflowAriaTemplate"] == (
        "{0} the {1} workflow for comparison"
    )
    assert en_branch["gateNoteTemplate"] == (
        "the gate: {0} artifact(s) picked across {1} workflow(s) — the"
        " comparison requires artifacts from at least TWO distinct"
        " workflow IDs"
    )
    assert en_branch["comparisonHeadingTemplate"] == (
        "The comparison — {0} artifacts across {1} workflows"
    )
    assert en_branch["comparisonRecordCaptionTemplate"] == (
        "The {0} comparison record"
    )
    assert en_branch["unownedRowTemplate"] == "{0} (this page)"
    assert en_branch["pickOneOption"] == "— pick one —"
    assert en_branch["downloadVerifiedButton"] == "Download (digest-verified)"
    assert en_branch["compareAcrossWorkflowsButton"] == (
        "Compare across workflows"
    )
    assert en_branch["loadingWorkflowArtifactsLabel"] == (
        "loading this workflow's artifacts…"
    )
    assert en_branch["needTwoEmptyState"] == (
        "generate artifacts first — the compare pane needs two"
    )
    assert en_branch["notStatedLabel"] == "not stated"
    assert en_branch["crossWorkflowDescription"] == (
        "Workflow-owned artifacts live under their producing workflows'"
        " result cards (the ML, deep-learning, docking and MD pages);"
        " this rollup compares them across families. Unowned artifacts"
        " (this page's own outputs) roll up under \"unowned\" and are"
        " never classified as cross-workflow. The comparison requires"
        " artifacts from at least TWO distinct workflow IDs — select"
        " workflows in the table, pick one artifact each, and compare."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("unowned", "sha256"):
        assert token in fa_branch["filterCompareDescription"], (
            f"the {token} token left the Persian filter description"
        )
    for token in ("unowned", "ML", "deep-learning", "docking", "MD"):
        assert token in fa_branch["crossWorkflowDescription"], (
            f"the {token} token left the Persian cross-workflow description"
        )
    for token in ("dock", "trajectory"):
        assert token in fa_branch["noWorkflowArtifactsEmptyState"], (
            f"the {token} token left the Persian empty state"
        )
    assert "digest" in fa_branch["downloadVerifiedButton"]
    assert "sha256" in fa_branch["shaRowLabel"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_compare_ride_is_pinned() -> None:
    """The Visualization Compare stage lane's vitest twin carries the
    frozen-anchor, filter-chip, pair-card-generate-drive,
    cross-workflow-compare-drive, refusal, busy-label, request-payload,
    machine-verdict, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizCompare.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # values, the busy label, the request pins, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.vizCompare.filterCompareTitle",
        "en.vizCompare.crossWorkflowTitle",
        "en.vizCompare.selectWorkflowAriaTemplate",
        "en.vizCompare.gateNoteTemplate",
        "en.vizCompare.comparisonHeadingTemplate",
        "en.vizCompare.unownedRowTemplate",
        "en.vizCompare.downloadVerifiedButton",
        "en.vizCompare.loadingWorkflowArtifactsLabel",
        "en.vizCompare.needTwoEmptyState",
        "en.vizCompare.notStatedLabel",
        "en.vizCompare.compareAcrossWorkflowsButton",
        "fa.vizCompare.crossWorkflowTitle",
        "fa.vizCompare.loadingWorkflowArtifactsLabel",
        "fa.vizCompare.pairRoleKindTemplate",
        "Object.keys(fa.vizCompare)",
        "fmtN",
        "figure",
        "table",
        "art-ml-1",
        "art-dock-1",
        "run-ml-1",
        "job-dock-9",
        "figure ×1, table ×1",
        "Comparison refused",
        "same artifact kind \\(figure\\) — format-compatible",
        "در حالِ بارگیریِ مصنوع‌هایِ این گردش‌کار…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.compare.label",
        'workflow: "ml"',
        "limit: 20",
        "{ unowned: true }",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"

# part27 Phase 6 (r561 — the thirty-rounds firing continuing, the
# firing's final lane) — the Visualization page-body's Inspect stage
# lane guards (the ``vizInspect`` branch, the twin, and the ride).
# Staged for tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND already exist there (reused,
# never redefined), and the VIZ_PAGE constant the r559 guards already
# defined is reused as-is (never redefined here).


def _viz_inspect_stage_region(src: str) -> str:
    """The stage-gated region of the Inspect lane: from the
    ``stage === "inspect"`` gate to the compare stage's gate — the
    slice the lane-lookup pins and the region-scoped re-frozen-literal
    refusals police (phrases a neighboring stage could legitimately
    carry — the count-word tails a sibling summary line could own —
    stay out of the page-wide set)."""
    start = src.find('{stage === "inspect"')
    assert start != -1, "the inspect stage gate left the page"
    end = src.find('{stage === "compare"', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_viz_inspect_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its Inspect stage — the verdict
    card's title and description, the stat verdict's two-slot summary
    template, the VIZ-4 echo's one-slot aria template, the interactive
    branch's three-slot summary template with the sha256 digest
    template, the express row-cap note and the exported-figure aria,
    the table branch's one-slot summary template, the report branch's
    title/figures summary template with the stages template, and the
    honest empty state — through the ``vizInspect`` branch while every
    machine VALUE (the figure/trace vocabulary — the stat kind, the
    trace_types, the traces/express source; the stats dict's own keys
    and numbers — the column names from the backend; the sha256
    fingerprint and byte count; the 5000-row cap number; the report's
    own title, stages and figure count; the request keys and the
    backend's own route paths) stays machine — a re-frozen English
    literal in the inspect stage region is a red test."""
    src = _read(VIZ_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizInspect" in src
    assert "inspectStrings" in src, "the lane var left the page top"
    region = _viz_inspect_stage_region(src)

    # the lookup render sites — one pin per key of the branch (12)
    for pin in (
        "inspectStrings.resultTitle",
        "inspectStrings.resultDescription",
        "inspectStrings.statSummaryTemplate",
        "inspectStrings.statEchoAriaTemplate",
        "inspectStrings.interactiveSummaryTemplate",
        "inspectStrings.interactiveDigestTemplate",
        "inspectStrings.rowCapNote",
        "inspectStrings.interactiveExportAria",
        "inspectStrings.tableSummaryTemplate",
        "inspectStrings.reportSummaryTemplate",
        "inspectStrings.reportStagesTemplate",
        "inspectStrings.emptyState",
    ):
        assert pin in region, f"the lane lookup left the inspect stage: {pin}"

    # the machine VALUE stays machine — the figure/trace vocabulary,
    # the stats dict's own keys and numbers, the fingerprint and the
    # counts ride the backend's own shapes verbatim, composed into the
    # templates' slots (never frozen back into the prose)
    for machine_pin in (
        "fmtN(inspectStrings.statSummaryTemplate, [",
        "statResult.kind,",
        "String(statResult.n_points),",
        "statsEntries(statResult.stats)",
        "formatValue(value)",
        "statEchoTraces(statResult)",
        'layout={{ hovermode: "closest" }}',
        "ariaLabel={fmt(",
        "String(interactiveResult.n_traces),",
        'interactiveResult.trace_types.join(", "),',
        "interactiveResult.source,",
        "interactiveResult.html_sha256.slice(0, 16),",
        "String(interactiveResult.html_bytes),",
        "interactiveResult.row_cap_applied",
        "interactiveTraces(interactiveResult)",
        "interactivePlotLayout(",
        "interactiveResult.figure.layout,",
        "String(tableResult.rows),",
        "reportBody.title,",
        "String(reportBody.figures),",
        'reportBody.stages.join(" · "),',
        "onDownload={handleDownload}",
        "statResult === null && interactiveResult === null &&",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the digest-verified download lane the stage's result rows ride
    # (the §15 token-header raw lane) stays the typed client's own
    # shape — the request pin
    for request_pin in (
        "const download = await artifactsApi.download(artifact.artifact_id);",
        "verifiedDownload(artifact)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the re-frozen-literal refusals — the distinctive pre-flight
    # literals that moved into the dictionary (page-wide)
    for refusal in (
        "The result",
        "Every number below",
        "statplots stats dict (type-aware, bounded)",
        "Nothing is client-side imputed",
        "own stages and figure count",
        "{statResult.kind} stats — {statResult.n_points} points",
        "figure's own arrays, inline",
        "interactive figure — {interactiveResult.n_traces} trace(s)",
        "{interactiveResult.source} lane",
        "byte-identical across identical requests",
        "the engine's determinism pin",
        "the express lane capped the frame at 5000 rows",
        "the exported interactive figure's own traces, inline",
        "table — {tableResult.rows} rows",
        "report “{reportBody.title}” · {reportBody.figures} figures",
        'stages: {reportBody.stages.join(" · ")}',
        "generate a figure first (stage four)",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — count-word tails and summary
    # fragments a neighboring stage's own prose could legitimately
    # carry (the export stage's last-table-export line, the compare
    # stage's registry cells, the inter-gate fold comment's own
    # "lane" wording), refused only inside THIS stage's region
    for refusal in (
        " stats — ",
        " points",
        " rows",
        " figures",
        "stages: ",
        "trace(s)",
        " · the express lane capped",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the inspect stage region: {refusal!r}"
        )


def test_the_viz_inspect_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``vizInspect`` branch with the
    identical flat key inventory (12 keys); the English values are the
    stage's pre-flight literals verbatim (the JSX `&apos;` entities
    and the multi-line prose normalized to the rendered characters —
    the frozen anchors); the Persian is a real translation with the
    machine tokens (statplots, sha256, B, express, 5000, trace(s),
    trace) kept Latin inside the Persian prose — every Persian value
    carries Arabic-script characters."""
    en_branch = _ts_branch(I18N / "en.ts", "vizInspect")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizInspect")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 12

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["resultTitle"] == "The result"
    assert en_branch["resultDescription"] == (
        "Every number below is the backend's own verdict — the statplots"
        " stats dict (type-aware, bounded), the report's own stages and"
        " figure count. Nothing is client-side imputed."
    )
    assert en_branch["statSummaryTemplate"] == "{0} stats — {1} points"
    assert en_branch["statEchoAriaTemplate"] == (
        "the {0} figure's own arrays, inline"
    )
    assert en_branch["interactiveSummaryTemplate"] == (
        "interactive figure — {0} trace(s) · {1} · {2} lane"
    )
    assert en_branch["interactiveDigestTemplate"] == (
        "sha256 {0}… · {1} B — byte-identical across identical requests"
        " (the engine's determinism pin)"
    )
    assert en_branch["rowCapNote"] == (
        " · the express lane capped the frame at 5000 rows"
    )
    assert en_branch["interactiveExportAria"] == (
        "the exported interactive figure's own traces, inline"
    )
    assert en_branch["tableSummaryTemplate"] == "table — {0} rows"
    assert en_branch["reportSummaryTemplate"] == (
        "report “{0}” · {1} figures"
    )
    assert en_branch["reportStagesTemplate"] == "stages: {0}"
    assert en_branch["emptyState"] == "generate a figure first (stage four)"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "statplots" in fa_branch["resultDescription"]
    assert "sha256" in fa_branch["interactiveDigestTemplate"]
    assert "B" in fa_branch["interactiveDigestTemplate"]
    assert "express" in fa_branch["rowCapNote"]
    assert "5000" in fa_branch["rowCapNote"]
    assert "trace(s)" in fa_branch["interactiveSummaryTemplate"]
    assert "trace" in fa_branch["interactiveExportAria"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_viz_inspect_ride_is_pinned() -> None:
    """The Visualization Inspect stage lane's vitest twin carries the
    frozen-anchor, stat-drive, interactive-drive, table/report-drive,
    download-click, request-payload, machine-values, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizInspect.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # composed templates, the machine vocabularies, the request pins,
    # the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.vizInspect.resultTitle",
        "en.vizInspect.resultDescription",
        "en.vizInspect.statSummaryTemplate",
        "en.vizInspect.statEchoAriaTemplate",
        "en.vizInspect.interactiveSummaryTemplate",
        "en.vizInspect.interactiveDigestTemplate",
        "en.vizInspect.rowCapNote",
        "en.vizInspect.interactiveExportAria",
        "en.vizInspect.tableSummaryTemplate",
        "en.vizInspect.reportSummaryTemplate",
        "en.vizInspect.reportStagesTemplate",
        "en.vizInspect.emptyState",
        "fa.vizInspect.resultTitle",
        "fa.vizInspect.resultDescription",
        "fa.vizInspect.statSummaryTemplate",
        "fa.vizInspect.emptyState",
        "Object.keys(fa.vizInspect)",
        "fmtN",
        "fmt(",
        "histogram",
        "bar, scatter",
        "780eaf507ffadc3b",
        "4244 B",
        "5000 rows",
        "12.5000",
        "mean",
        "interactive-figure.html",
        "visualization-table.csv",
        "report.html",
        "digest verified: aaaaaaaaaaaaaaaa…",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary.visualization.inspect.label",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
