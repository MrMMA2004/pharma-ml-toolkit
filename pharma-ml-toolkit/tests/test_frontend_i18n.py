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
