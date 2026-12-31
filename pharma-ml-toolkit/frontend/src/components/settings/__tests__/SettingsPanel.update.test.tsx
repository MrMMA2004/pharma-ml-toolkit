import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsEntry } from "@/components/settings/SettingsEntry";
import { getSettingsStore } from "@/services/settings/store";
import { APP_VERSION } from "@/lib/version";
import { checkForUpdate, type UpdateCheckResult } from "@/services/updateCheck";

/**
 * r782 — the opt-in software-update lane (brainstorm item 6).
 *
 * The pinned contract: the section renders under the Diagnostics
 * block with the app version, the check NEVER runs at mount (no
 * automatic network call — the offline promise holds until the user
 * presses the button), and every result variant renders honestly
 * (up-to-date / available with download rows / unavailable offline).
 */

vi.mock("@/services/updateCheck", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/updateCheck")>();
  return { ...actual, checkForUpdate: vi.fn() };
});

const mockedCheck = vi.mocked(checkForUpdate);

function manifestResult(overrides: Partial<Extract<UpdateCheckResult, { status: "update-available" }>> = {}): UpdateCheckResult {
  return {
    status: "update-available",
    currentVersion: APP_VERSION,
    latestVersion: "1.2.315",
    latestReleased: "2026-12-31",
    notesUrl: "https://github.com/MrMMA2004/pharma-ml-toolkit/releases/tag/v1.2.315",
    downloads: [
      {
        label: "Windows installer (EXE)",
        url: "https://example.invalid/Setup.exe",
        sha256: "a".repeat(64),
        sizeBytes: 653772925,
      },
    ],
    ...overrides,
  };
}

async function openSettings() {
  const user = userEvent.setup();
  render(<SettingsEntry />);
  await user.click(screen.getByRole("button", { name: "Settings" }));
  return user;
}

describe("the software-update section", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    delete document.documentElement.dataset.density;
    getSettingsStore().reset();
    window.localStorage.clear();
    mockedCheck.mockReset();
  });

  it("renders the section and never checks at mount", async () => {
    mockedCheck.mockImplementation(async () => {
      throw new Error("must not be called at mount");
    });
    await openSettings();

    expect(screen.getByText("Software updates")).toBeVisible();
    expect(screen.getByText(/Runs only when you press the button/)).toBeVisible();
    expect(mockedCheck).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders the up-to-date verdict after a user-triggered check", async () => {
    mockedCheck.mockResolvedValue({
      status: "up-to-date",
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      latestReleased: "2026-12-30",
    });
    const user = await openSettings();

    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(mockedCheck).toHaveBeenCalledWith(APP_VERSION);
    expect(screen.getByText("You are running the latest published release.")).toBeVisible();
  });

  it("renders the available update with its download row and release link", async () => {
    mockedCheck.mockResolvedValue(manifestResult());
    const user = await openSettings();

    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(screen.getByText("A newer release is available.")).toBeVisible();
    const download = screen.getByRole("link", { name: "Windows installer (EXE)" });
    expect(download).toHaveAttribute("href", "https://example.invalid/Setup.exe");
    expect(screen.getByText(/653,772,925 B/)).toBeVisible();
    const release = screen.getByRole("link", { name: "Open the release page" });
    expect(release).toHaveAttribute("href", expect.stringContaining("v1.2.315"));
  });

  it("renders the honest offline verdict when the manifest cannot be reached", async () => {
    mockedCheck.mockResolvedValue({
      status: "unavailable",
      reason: "NetworkError when attempting to fetch resource.",
    });
    const user = await openSettings();

    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(
      screen.getByText(/every scientific feature keeps working/),
    ).toBeVisible();
    expect(screen.getByText(/NetworkError/)).toBeVisible();
  });

  it("renders the invalid-manifest verdict without ever claiming an update", async () => {
    mockedCheck.mockResolvedValue({ status: "invalid", reason: "not a dotted-number string" });
    const user = await openSettings();

    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(screen.getByText(/The update manifest is not valid/)).toBeVisible();
    expect(screen.queryByText("A newer release is available.")).not.toBeInTheDocument();
  });
});
