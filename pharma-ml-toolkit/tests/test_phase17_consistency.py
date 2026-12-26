"""part27 Phase 17 (r654-r658) — the Performance Monitoring consistency
guards.

The Phase-17 completion rests on the honest rename + the honest sensor
lanes; these guards pin the invariants so the phase's rules hold by
construction:

* the rename is WHOLE: the panel title, the aria labels, the settings
  section and the app-shell entry all read "Performance monitoring"
  from the dictionary — a re-introduced hardcoded "Resource monitor"
  literal anywhere in the panel/source surface is a regression;
* the visible header labels: BOTH header entries (the monitor + the
  settings gear) carry their visible text labels, never icon-only
  affordances;
* the honest CPU temperature: the backend block carries a real sensor
  reading or the provider's own reason (the stdlib fallback's own
  honest-unavailable shape), skips kernel sentinel readings (absolute
  zero / non-finite values), and the panel renders the row only from
  the parsed DTO — never an estimate;
* the user-set warning thresholds: the shipped defaults are null
  (off), the validation range is enforced, and the panel's markers are
  labeled as the user's own — never a hardware or vendor claim;
* both locales carry the new keys (the rename + the temperature + the
  thresholds), so no mixed-language chrome can appear at runtime.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "frontend" / "src"
SRC = REPO / "src" / "pharmaml"


def _read(relative: str) -> str:
    return (FRONTEND / relative).read_text(encoding="utf-8")


def _py(relative: str) -> str:
    return (SRC / relative).read_text(encoding="utf-8")


class TestTheRenameIsWhole:
    def test_the_panel_title_rides_the_dictionary(self):
        """The visible title renders from ``t.resourceMonitor.title`` —
        the hardcoded English literal is the regression class (the
        Persian panel would show English chrome)."""
        src = _read("components/system/ResourceMonitor.tsx")
        assert "{monitor.title}" in src, "the title left the dictionary"
        assert ">Resource monitor<" not in src.replace(" ", "")
        assert "Resource monitor" not in src, (
            "a hardcoded 'Resource monitor' literal survives in the panel"
        )

    def test_the_old_name_left_the_dictionaries(self):
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        for doc in (en, fa):
            assert '"Resource monitor"' not in doc, (
                "the old title literal survives in a dictionary"
            )
            assert "Close resource monitor" not in doc
        assert 'panelAria: "Performance monitoring"' in en
        assert 'closeAria: "Close performance monitoring"' in en
        assert 'title: "Performance monitoring"' in en

    def test_the_settings_section_carries_the_new_name(self):
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        assert 'title: "Performance monitoring"' in en.split("diagnostics")[0]
        # the Persian twin is real Persian, not a copy of English
        monitor_fa = fa.split("diagnostics")[0]
        assert "پایشِ کارایی" in monitor_fa

    def test_the_app_shell_entry_and_tests_agree(self):
        """The app-shell host button's aria-label rides the renamed
        panelAria, and the test files pin the renamed vocabulary (an
        old pin would mask a rename regression)."""
        src = _read("components/system/ResourceMonitor.tsx")
        assert "aria-label={t.resourceMonitor.panelAria}" in src
        tests = _read("components/system/__tests__/ResourceMonitor.test.tsx")
        assert '"Performance monitoring"' in tests
        assert '"Resource monitor"' not in tests


class TestTheVisibleHeaderLabels:
    def test_both_header_entries_carry_visible_text(self):
        """Phase 17's exit gate: every header icon has a visible,
        accessible text label — the monitor and the settings entry
        both render their label spans (icon-only is the regression)."""
        monitor = _read("components/system/ResourceMonitor.tsx")
        settings = _read("components/settings/SettingsEntry.tsx")
        for src, label in (
            (monitor, "{t.resourceMonitor.title}"),
            (settings, "{t.settings.button}"),
        ):
            assert label in src, (
                "the header entry lost its visible text label"
            )


class TestTheHonestCpuTemperature:
    def test_the_backend_block_is_real_or_explained(self):
        """The block's vocabulary: available/celsius/label/reason — a
        real reading carries the sensor family's own label; every
        unavailable answer carries a reason (silent unavailable is the
        dishonesty class). part29 Phase E: the implementation moved to
        the runtime adapter (``runtime/cpu_temperature.py``) — the
        route keeps the thin delegate."""
        route = _py("api/routes/system.py")
        assert "def _cpu_temperature_block" in route
        adapter = _py("runtime/cpu_temperature.py")
        assert "NotImplementedError" in adapter, (
            "the Windows platform statement must surface verbatim"
        )
        # never an estimate: no synthesised number anywhere in the probe
        assert "estimate" not in adapter.lower()
        assert "available" in adapter and "celsius" in adapter
        assert "reason" in adapter

    def test_the_kernel_sentinel_reading_is_skipped_at_source(self):
        """A kernel thermal zone may report absolute zero (-273.15 °C)
        as an unreadable-sensor sentinel (the GitHub Actions runner's
        acpitz family). The adapter must skip non-finite and
        implausibly low readings and answer honest unavailable when
        none is left — never return the sentinel as a temperature."""
        adapter = _py("runtime/cpu_temperature.py")
        assert "math.isfinite(celsius)" in adapter, (
            "the sentinel guard must reject non-finite readings"
        )
        assert "_MIN_PLAUSIBLE_CELSIUS = -30.0" in adapter, (
            "the sentinel guard must reject implausibly low readings"
        )
        assert "no usable CPU reading" in adapter

    def test_the_stdlib_fallback_answers_honest_unavailable(self):
        route = _py("api/routes/system.py")
        fallback = route.split("def _stdlib_system")[1].split(
            "def _process_block"
        )[0]
        assert '"cpu_temperature"' in fallback
        assert "never estimated" in fallback

    def test_the_panel_renders_only_the_parsed_dto(self):
        """The row renders from ``system?.cpu_temperature`` (the parsed
        DTO), the unavailable note rides the dictionary's honest
        template, and no number is ever fabricated for a null celsius."""
        src = _read("components/system/ResourceMonitor.tsx")
        assert "system?.cpu_temperature" in src
        assert "rows.cpuTemperatureUnavailable" in src
        assert "monitor.cpuTemperatureUnavailable" not in src, (
            "the wrong i18n path (the r656 catch class) must not return"
        )


class TestTheUserSetThresholds:
    def test_the_shipped_defaults_are_off(self):
        types_src = _read("services/settings/types.ts")
        assert "cpuThresholdPercent: null" in types_src
        assert "memoryThresholdPercent: null" in types_src

    def test_the_validation_range_is_enforced(self):
        store = _read("services/settings/store.ts")
        assert '"monitor-threshold-range"' in store
        assert "cpuThresholdPercent" in store
        assert "memoryThresholdPercent" in store

    def test_the_markers_are_labeled_as_user_set(self):
        """The marker carries the user's-own label and the badge the
        'above your threshold' template — never a hardware claim
        vocabulary (TJmax, thermal limit, vendor data)."""
        panel = _read("components/system/ResourceMonitor.tsx")
        assert "thresholdMarkerLabel" in panel
        assert "aboveYourThreshold" in panel
        for forbidden in ("tjmax", "TjMax", "thermal limit", "vendor"):
            assert forbidden not in panel, (
                f"the hardware-claim vocabulary '{forbidden}' leaked in"
            )

    def test_both_locales_carry_the_threshold_keys(self):
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        for doc in (en, fa):
            assert "cpuThreshold:" in doc
            assert "memoryThreshold:" in doc
            assert "aboveYourThreshold:" in doc
            assert "thresholdHint:" in doc


class TestTheLocaleCompleteness:
    def test_the_temperature_keys_exist_in_both_locales(self):
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        for doc in (en, fa):
            assert "cpuTemperature:" in doc
            # trued r763 (the Windows Release lane catch): the r762
            # neutral-rendering lane renamed the plain unavailable key
            # to the Host pair -- the component renders
            # rows.cpuTemperatureUnavailableHost /
            # .HostTemplate and the vitest suite pins both -- so the
            # completeness contract carries the two shipped names.
            assert "cpuTemperatureUnavailableHost:" in doc
            assert "cpuTemperatureUnavailableHostTemplate:" in doc

    def test_the_settings_error_code_carries_both_messages(self):
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        assert '"monitor-threshold-range"' in en
        assert '"monitor-threshold-range"' in fa
