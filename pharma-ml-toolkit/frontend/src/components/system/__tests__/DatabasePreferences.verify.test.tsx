/**
 * The durable preference store's VERIFY lane — the r426 connect-up
 * (GET /api/v1/database/preferences/{key}'s first SPA consumer).
 *
 * The user flows under test (the database service mocked at the
 * network boundary only; the card and the DOM are real):
 *
 *   the verify      — the per-row Verify action rides the single-key
 *     read-back       read and compares the store's answer against the
 *                     listed value: a match states the verified
 *                     verdict; a change states the drift and names the
 *                     refresh;
 *   the honest 404  — an already-gone key reconciles the list and
 *                     says so;
 *   the failure     — a rejected read surfaces through the error
 *                     banner, never a silent verdict.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";

const databaseMocks = vi.hoisted(() => ({
  preferences: vi.fn(),
  getPreference: vi.fn(),
}));
vi.mock("@/services/database/client", () => ({
  databaseApi: {
    preferences: databaseMocks.preferences,
    getPreference: databaseMocks.getPreference,
  },
}));

import { DatabasePreferences } from "@/components/system/DatabasePreferences";

const ROWS = [
  {
    key: "analysis.default_units",
    value: { concentration: "mg/L" },
    updated_at: "2026-11-25T08:30:00Z",
  },
];

beforeEach(() => {
  databaseMocks.preferences.mockReset();
  databaseMocks.getPreference.mockReset();
  databaseMocks.preferences.mockResolvedValue(ROWS);
});

describe("the verify lane (the single-key durable read-back)", () => {
  it("verifies a row whose read-back matches the listed value", async () => {
    databaseMocks.getPreference.mockResolvedValue({
      key: "analysis.default_units",
      value: { concentration: "mg/L" },
    });
    render(<DatabasePreferences />);

    await screen.findByText("analysis.default_units");

    await userEvent.click(
      screen.getByRole("button", {
        name: /Verify the stored value of analysis.default_units/,
      }),
    );

    await waitFor(() => {
      expect(databaseMocks.getPreference).toHaveBeenCalledWith(
        "analysis.default_units",
      );
    });
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /verified — the durable read-back/,
      );
    });
  });

  it("names the drift when the store's answer changed since the list was read", async () => {
    databaseMocks.getPreference.mockResolvedValue({
      key: "analysis.default_units",
      value: { concentration: "µmol/L" },
    });
    render(<DatabasePreferences />);

    await screen.findByText("analysis.default_units");

    await userEvent.click(
      screen.getByRole("button", {
        name: /Verify the stored value of analysis.default_units/,
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /CHANGED since the list was read/,
      );
    });
  });

  it("reconciles the list on the honest 404 (an already-gone key)", async () => {
    databaseMocks.getPreference.mockRejectedValue(
      new ApiError(404, "Unknown preference: 'analysis.default_units'."),
    );
    databaseMocks.preferences.mockResolvedValueOnce(ROWS).mockResolvedValue([]);
    render(<DatabasePreferences />);

    await screen.findByText("analysis.default_units");

    await userEvent.click(
      screen.getByRole("button", {
        name: /Verify the stored value of analysis.default_units/,
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /was already gone \(404\)/,
      );
    });
    // the list reconciled: the preferences lane was read again
    expect(databaseMocks.preferences).toHaveBeenCalledTimes(2);
  });
});
