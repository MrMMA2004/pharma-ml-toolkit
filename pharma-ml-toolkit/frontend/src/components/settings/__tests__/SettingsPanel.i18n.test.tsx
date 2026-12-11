import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { SettingsEntry } from "@/components/settings/SettingsEntry";
import { localizeSettingError } from "@/components/settings/SettingsPanel";
import { getSettingsStore, SETTINGS_STORAGE_KEY, SETTINGS_VALIDATION_RANGES } from "@/services/settings/store";
import { fa } from "@/services/i18n";

/**
 * part27 Phase 6 (flight 1) — the Language section, through the real
 * popover surface.
 *
 * The phase's runtime-switch acceptance rule, pinned end-to-end: the
 * Language section is present on the panel, choosing Persian switches
 * the DOCUMENT to fa-IR + rtl, persists the choice through the
 * settings store, and the SAME panel re-renders its own chrome in
 * Persian live (a settings change re-renders every consumer — the
 * house useSyncExternalStore pattern, no page reload). The locale
 * option labels are self-named ("English" / "فارسی") so the switch
 * back is always reachable.
 */

describe("the Phase-6 Language section (runtime locale switching)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the Language section first, with the two self-named options", async () => {
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));

    expect(screen.getByRole("heading", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "فارسی" })).not.toBeChecked();
    expect(screen.getByText(/right-to-left/)).toBeInTheDocument();
  });

  it("switches the document to fa-IR + rtl, persists Persian, and re-renders the panel chrome live", async () => {
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));

    await user.click(screen.getByRole("radio", { name: "فارسی" }));

    // the document-level protocol (written once, by the store)
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
    // the persistence lane
    const persisted = JSON.parse(
      window.localStorage.getItem(SETTINGS_STORAGE_KEY)!,
    );
    expect(persisted.language).toBe("fa");
    // the LIVE re-render: the panel's own chrome is now Persian —
    // the section headings and the reset button flipped language
    expect(screen.getByRole("heading", { name: "زبان" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ظاهر" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "بازنشانی همهٔ تنظیمات به پیش‌فرض‌ها" }),
    ).toBeInTheDocument();
  });

  it("switches back to English at runtime and the panel follows", async () => {
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));

    await user.click(screen.getByRole("radio", { name: "فارسی" }));
    expect(document.documentElement.dir).toBe("rtl");

    // the English option keeps its self-name under the Persian chrome
    await user.click(screen.getByRole("radio", { name: "English" }));
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByRole("heading", { name: "Language" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset all settings to defaults" }),
    ).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// part27 Phase 6 flight 2 (the cut-off lane, completed) — the error lane

describe("the localized validation errors (flight 2)", () => {
  it("maps the machine codes onto the live locale's messages", () => {
    // the PERSIAN dictionary read directly — the mapping is a pure
    // function over (code, english, messages, ranges)
    const messages = fa.settingsErrors;
    // unknown-key: the quoted key templates out of the English string
    expect(
      localizeSettingError(
        "unknown-key",
        'unknown setting "evil" (rejected — no unsafe values)',
        messages,
        SETTINGS_VALIDATION_RANGES,
      ),
    ).toBe('تنظیمِ ناشناختهٔ «evil» (رد شد — بدون هیچ مقدارِ ناامن)');
    // the range codes template the contract constants
    expect(
      localizeSettingError(
        "parallelism-range",
        "execution.defaultParallelism must be an integer in -1..64",
        messages,
        SETTINGS_VALIDATION_RANGES,
      ),
    ).toBe("execution.defaultParallelism باید عددیِ صحیح در -1..64 باشد");
    // a static code renders its message as-is
    expect(
      localizeSettingError(
        "schema-version",
        "schemaVersion must be 1",
        messages,
        SETTINGS_VALIDATION_RANGES,
      ),
    ).toBe("schemaVersion باید 1 باشد");
  });

  it("falls back to the English machine string for an unknown code", () => {
    expect(
      localizeSettingError(
        "a-future-rule",
        "a future rule the dictionary has not met yet",
        fa.settingsErrors,
        SETTINGS_VALIDATION_RANGES,
      ),
    ).toBe("a future rule the dictionary has not met yet");
  });
});
