import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  preferences: vi.fn(),
  getPreference: vi.fn(),
  setPreference: vi.fn(),
  deletePreference: vi.fn(),
}));
vi.mock("@/services/database/client", () => ({
  databaseApi: {
    preferences: dbMocks.preferences,
    getPreference: dbMocks.getPreference,
    setPreference: dbMocks.setPreference,
    deletePreference: dbMocks.deletePreference,
  },
}));

import { DatabasePreferences } from "@/components/system/DatabasePreferences";
import { ApiError } from "@/services/api/client";
import { en, fa, fmt, fmt3 } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 11 — the database-preferences lane) — the
 * Introduction workspace's durable user-preference manager rides the
 * live locale. The English values are byte-identical to the card's
 * pre-flight literals; every VALUE stays machine — the preference
 * keys, the JSON values, the updated_at timestamps — so only the
 * chrome localizes, with the positional templates carrying the
 * machine keys and values through untouched.
 */

const ROW = {
  key: "analysis.default_units",
  value: { units: "mg/L" },
  updated_at: "2026-12-12T09:00:00Z",
};

describe("the database-preferences lane under the live locale (phase 6 flight 11)", () => {
  beforeEach(() => {
    dbMocks.preferences.mockReset();
    dbMocks.getPreference.mockReset();
    dbMocks.setPreference.mockReset();
    dbMocks.deletePreference.mockReset();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the store chrome from the dictionary with the machine rows machine", async () => {
    dbMocks.preferences.mockResolvedValue([ROW]);
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText(en.databasePreferences.title)).toBeInTheDocument();
    });
    expect(screen.getByText(en.databasePreferences.description)).toBeInTheDocument();
    // the count template carries the machine number (one row -> singular)
    expect(
      screen.getByText(fmt(en.databasePreferences.countSingular, "1")),
    ).toBeInTheDocument();
    // the machine key, JSON value and timestamp stay machine
    expect(screen.getByText("analysis.default_units")).toBeInTheDocument();
    expect(screen.getByText(/"units":"mg\/L"/)).toBeInTheDocument();
    expect(screen.getByText(/2026-12-12 09:00:00/)).toBeInTheDocument();
    // the row's action arias ride the templates with the machine key
    expect(
      screen.getByRole("button", {
        name: fmt(en.databasePreferences.verifyAriaTemplate, ROW.key),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(en.databasePreferences.deleteAriaTemplate, ROW.key),
      }),
    ).toBeInTheDocument();
    // the write lane's chrome + the machine route note
    expect(screen.getByText(en.databasePreferences.writeTitle)).toBeInTheDocument();
    expect(
      screen.getByText(/PUT \/api\/v1\/database\/preferences\/\{key\}/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows stay", async () => {
    dbMocks.preferences.mockResolvedValue([ROW]);
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText("analysis.default_units")).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.databasePreferences.title)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.databasePreferences.countSingular, "1")),
    ).toBeInTheDocument();
    // the machine values survive the switch untouched
    expect(screen.getByText("analysis.default_units")).toBeInTheDocument();
    expect(screen.getByText(/"units":"mg\/L"/)).toBeInTheDocument();
    // the write lane labels follow the live locale
    expect(
      screen.getByRole("button", { name: fa.databasePreferences.save }),
    ).toBeInTheDocument();
    // the machine route stays Latin inside the Persian prose
    expect(
      screen.getByText(/PUT \/api\/v1\/database\/preferences\/\{key\}/),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("rides the refusal errors and the save notice through the LIVE-locale closures", async () => {
    dbMocks.preferences.mockResolvedValue([]);
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText(en.databasePreferences.empty)).toBeInTheDocument();
    });
    // the out-of-bound key refusal fires client-side in English (a key
    // beyond the backend's own 1-128 bound)
    const longKey = "k".repeat(130);
    await userEvent.type(
      screen.getByLabelText(en.databasePreferences.keyLabel),
      longKey,
    );
    fireEvent.click(screen.getByRole("button", { name: en.databasePreferences.save }));
    expect(dbMocks.setPreference).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.databasePreferences.keyBoundError.slice(0, 18),
    );
    // switch to Persian: the SAME refusal lane now answers in Persian
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await userEvent.clear(
      screen.getByLabelText(fa.databasePreferences.keyLabel),
    );
    fireEvent.click(screen.getByRole("button", { name: fa.databasePreferences.save }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      fa.databasePreferences.keyBoundError.slice(0, 10),
    );
    // a valid JSON value over the Persian chrome fires the typed write
    await userEvent.type(
      screen.getByLabelText(fa.databasePreferences.keyLabel),
      "units.pref",
    );
    await userEvent.type(
      screen.getByLabelText(fa.databasePreferences.valueLabel),
      "true",
    );
    dbMocks.setPreference.mockResolvedValue({ saved: true, key: "units.pref" });
    dbMocks.preferences.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: fa.databasePreferences.save }));
    await waitFor(() => {
      expect(dbMocks.setPreference).toHaveBeenCalledWith("units.pref", true);
    });
    await waitFor(() => {
      expect(
        screen.getByText(fmt(fa.databasePreferences.savedTemplate, "units.pref")),
      ).toBeInTheDocument();
    });
  });

  it("renders the verify verdicts through the Persian templates with the machine values", async () => {
    dbMocks.preferences.mockResolvedValue([ROW]);
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText("analysis.default_units")).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    dbMocks.getPreference.mockResolvedValue({
      key: ROW.key,
      value: { units: "mmol/L" },
      updated_at: ROW.updated_at,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(fa.databasePreferences.verifyAriaTemplate, ROW.key),
      }),
    );
    await waitFor(() => {
      expect(dbMocks.getPreference).toHaveBeenCalledWith(ROW.key);
    });
    // the CHANGED verdict carries the machine key + both machine values
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        fmt3(
          fa.databasePreferences.changedTemplate,
          ROW.key,
          '{"units":"mmol/L"}',
          '{"units":"mg/L"}',
        ).slice(0, 24),
      );
    });
  });

  it("renders the delete gate through the Persian templates with the machine meta", async () => {
    dbMocks.preferences.mockResolvedValue([ROW]);
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText("analysis.default_units")).toBeInTheDocument();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: fmt(fa.databasePreferences.deleteAriaTemplate, ROW.key),
      }),
    );
    // the armed gate: the title through the template, the meta machine
    // (the JSON value now renders twice: the row's own value line + the
    // gate's meta line — both carry the machine value verbatim)
    expect(
      screen.getByText(fmt(fa.databasePreferences.deleteConfirmTitle, ROW.key)),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/\{"units":"mg\/L"\}/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: fa.databasePreferences.keepIt })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.databasePreferences.deletePreference }),
    ).toBeInTheDocument();
    // disarm without a request
    fireEvent.click(screen.getByRole("button", { name: fa.databasePreferences.keepIt }));
    expect(dbMocks.deletePreference).not.toHaveBeenCalled();
  });

  it("renders the 409 ephemeral note from the live dictionary (never a frozen closure)", async () => {
    dbMocks.preferences.mockRejectedValue(
      new ApiError(
        409,
        "GET /api/v1/database/preferences",
        { detail: "persistence disabled" },
      ),
    );
    render(<DatabasePreferences />);
    await waitFor(() => {
      expect(screen.getByText(en.databasePreferences.ephemeralNote)).toBeInTheDocument();
    });
    // the runtime switch re-renders the note into the live locale
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.databasePreferences.ephemeralNote)).toBeInTheDocument();
  });
});

describe("the databasePreferences dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.databasePreferences).sort()).toEqual(
      Object.keys(en.databasePreferences).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.databasePreferences.title).toBe("The durable preference store");
    expect(en.databasePreferences.cardTitle).toBe("The stored preferences");
    expect(en.databasePreferences.countPlural).toBe(
      "{0} preferences in the durable store.",
    );
    expect(en.databasePreferences.deleteConfirmTitle).toBe(
      "Delete the preference “{0}”?",
    );
    expect(en.databasePreferences.keyBoundError).toBe(
      "the preference key must be 1–128 characters (the backend's own bound)",
    );
    expect(en.databasePreferences.ephemeralNote).toContain(
      "Non-durable instance",
    );
  });

  it("keeps the machine route and the placeholders through the Persian templates", () => {
    // the mixed-script rule: the machine route stays Latin in the Persian
    expect(fa.databasePreferences.writeNote).toContain(
      "PUT /api/v1/database/preferences/{key}",
    );
    // the machine example JSON stays verbatim inside the Persian placeholder
    expect(fa.databasePreferences.valuePlaceholder).toContain(
      '{"units": "mg/L"}',
    );
    // the placeholders survive verbatim in both locales
    const templateKeys = [
      "countSingular",
      "countPlural",
      "verifyAriaTemplate",
      "deleteAriaTemplate",
      "verifiedTemplate",
      "goneTemplate",
      "deleteConfirmTitle",
      "deleteConfirmMetaTemplate",
      "savedTemplate",
      "deletedTemplate",
    ] as const;
    for (const locale of [en, fa]) {
      for (const key of templateKeys) {
        expect(locale.databasePreferences[key]).toMatch(/\{0\}/);
      }
      expect(locale.databasePreferences.changedTemplate).toMatch(/\{0\}/);
      expect(locale.databasePreferences.changedTemplate).toMatch(/\{1\}/);
      expect(locale.databasePreferences.changedTemplate).toMatch(/\{2\}/);
      expect(locale.databasePreferences.deleteConfirmMetaTemplate).toMatch(/\{1\}/);
    }
    // the Persian is real Persian
    expect(fa.databasePreferences.title).toMatch(/[\u0600-\u06FF]/);
    expect(fa.databasePreferences.description).toMatch(/[\u0600-\u06FF]/);
    expect(fa.databasePreferences.deleteConfirmBody).toMatch(/[\u0600-\u06FF]/);
  });
});
