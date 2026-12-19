import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const runMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/quality/client", () => ({
  qualityApi: { run: runMock },
}));

import { DataQualityCard } from "@/components/quality/DataQualityCard";
import type { DataQualityReport } from "@/services/quality/types";
import { countedNoun, en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r582 — the shared-cards lane, the thirty-rounds
 * firing r562-r591): the Data Quality card rides the live
 * ``dataQualityCard`` branch (14 keys) — the title and description,
 * the scan button with its aria and busy label, the no-dataset note,
 * the "Scan failed:" prefix over the machine backend error, the
 * report chrome (the rows × columns chip template, the target/SMILES
 * labels, the clean state, the executed-checks summary template, the
 * not-scanned-yet state, the finding row's columns label). Every
 * MEASURED VALUE (the severity vocabulary and counts, the pinned
 * rule codes, the finding messages/categories/columns, the executed
 * check labels and details, the advisory line, the backend error
 * string) stays machine; the severity chip's plural morphology rides
 * countedNoun with the machine severity word as the noun slot.
 *
 * The quality service is mocked at the module boundary only; the
 * card, its state machine, and the DOM are the real ones.
 */

function report(
  overrides: Partial<DataQualityReport> = {},
): DataQualityReport {
  return {
    rows: 10,
    columns: 3,
    target: "activity",
    smiles_column: "smiles",
    checks: [
      {
        check: "smiles_validation",
        label: "SMILES validation",
        status: "executed",
        detail: "over column 'smiles'",
      },
      {
        check: "molecular_structure_validation",
        label: "Molecular structure validation",
        status: "skipped",
        detail: "skipped: no SMILES column detected",
      },
    ],
    findings: [
      {
        code: "invalid_smiles",
        severity: "error",
        category: "chemistry",
        message: "1 of 10 SMILES values failed the grammar parse.",
        columns: ["smiles"],
        evidence: { invalid_count: 1 },
      },
      {
        code: "class_imbalance",
        severity: "warning",
        category: "distribution",
        message: "Target 'activity': the dominant class holds 90.0%.",
        columns: ["activity"],
        evidence: { majority_fraction: 0.9 },
      },
    ],
    counts: { error: 1, warning: 1, info: 0 },
    read_only: true,
    advisory:
      "Advisory report only -- PharmaML never modifies user-provided scientific data.",
    ...overrides,
  };
}

beforeEach(() => {
  runMock.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("DataQualityCard under the live locale (r582 — the shared-cards lane)", () => {
  it("renders the pre-scan chrome from the dictionary and disables without a dataset", () => {
    render(<DataQualityCard datasetId={null} />);

    expect(
      screen.getByRole("heading", { name: en.dataQualityCard.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.dataQualityCard.description)).toBeInTheDocument();
    // the button carries the branch's aria and label, honestly disabled
    const button = screen.getByRole("button", { name: en.dataQualityCard.scanAria });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent(en.dataQualityCard.scanButton);
    // the no-dataset note and the honest pre-scan line ride the branch
    expect(screen.getByText(en.dataQualityCard.selectDatasetFirst)).toBeInTheDocument();
    expect(screen.getByText(en.dataQualityCard.notScannedYet)).toBeInTheDocument();
  });

  it("runs the scan and renders the report chrome with the MEASURED lines machine", async () => {
    runMock.mockResolvedValue(report());
    render(<DataQualityCard datasetId="ds-001" target="activity" />);

    await userEvent.click(
      screen.getByRole("button", { name: en.dataQualityCard.scanAria }),
    );
    await waitFor(() => {
      expect(runMock).toHaveBeenCalledWith("ds-001", { target: "activity" });
    });
    // the rows × columns chip composes the machine counts
    expect(
      await screen.findByText(
        fmtN(en.dataQualityCard.rowsColumnsTemplate, ["10", "3"]),
      ),
    ).toBeInTheDocument();
    // the target/SMILES labels ride the branch; the values stay machine
    expect(screen.getByText(en.dataQualityCard.targetLabel)).toBeInTheDocument();
    expect(screen.getAllByText("activity").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(en.dataQualityCard.smilesLabel)).toBeInTheDocument();
    expect(screen.getAllByText("smiles").length).toBeGreaterThanOrEqual(2);
    // the severity chips: countedNoun pluralizes the MACHINE severity word
    expect(screen.getByText("1 error")).toBeInTheDocument();
    expect(screen.getByText("1 warning")).toBeInTheDocument();
    expect(screen.getByText("0 infos")).toBeInTheDocument();
    // the executed-checks summary composes the machine count
    expect(
      screen.getByText(fmt(en.dataQualityCard.executedChecksTemplate, "2")),
    ).toBeInTheDocument();
    // every MEASURED line stays machine end-to-end
    expect(await screen.findByText(/1 of 10 SMILES values failed/i)).toBeInTheDocument();
    expect(screen.getByText("invalid_smiles")).toBeInTheDocument();
    expect(screen.getByText("class_imbalance")).toBeInTheDocument();
    expect(screen.getByText(/dominant class holds 90\.0%/)).toBeInTheDocument();
    expect(
      screen.getAllByText(en.dataQualityCard.columnsLabel).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("SMILES validation")).toBeInTheDocument();
    expect(screen.getByText("over column 'smiles'")).toBeInTheDocument();
    expect(
      screen.getByText(/never modifies user-provided scientific data/i),
    ).toBeInTheDocument();
  });

  it("states the busy label from the branch while the scan pends", async () => {
    let resolveScan: (value: unknown) => void = () => {};
    runMock.mockImplementation(
      () => new Promise((resolve) => { resolveScan = resolve; }),
    );
    render(<DataQualityCard datasetId="ds-001" />);

    await userEvent.click(
      screen.getByRole("button", { name: en.dataQualityCard.scanAria }),
    );
    expect(await screen.findByText(en.dataQualityCard.scanning)).toBeInTheDocument();
    resolveScan(report());
    expect(
      await screen.findByText(
        fmtN(en.dataQualityCard.rowsColumnsTemplate, ["10", "3"]),
      ),
    ).toBeInTheDocument();
  });

  it("surfaces a rejected scan through the branch's failure prefix with the machine error", async () => {
    runMock.mockRejectedValue(new Error("network unreachable"));
    render(<DataQualityCard datasetId="ds-001" />);

    await userEvent.click(
      screen.getByRole("button", { name: en.dataQualityCard.scanAria }),
    );
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain(en.dataQualityCard.scanFailedPrefix);
    expect(banner.textContent).toContain("network unreachable");
  });

  it("renders the honest clean state on a zero-finding scan", async () => {
    runMock.mockResolvedValue(
      report({ findings: [], counts: { error: 0, warning: 0, info: 0 } }),
    );
    render(<DataQualityCard datasetId="ds-001" />);

    await userEvent.click(
      screen.getByRole("button", { name: en.dataQualityCard.scanAria }),
    );
    expect(await screen.findByText(en.dataQualityCard.cleanState)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the MEASURED lines stay machine", async () => {
    runMock.mockResolvedValue(report());
    render(<DataQualityCard datasetId="ds-001" />);
    await userEvent.click(
      screen.getByRole("button", { name: en.dataQualityCard.scanAria }),
    );
    await screen.findByText("invalid_smiles");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the card chrome localizes
    expect(
      screen.getByRole("heading", { name: fa.dataQualityCard.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.dataQualityCard.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dataQualityCard.scanAria }),
    ).toHaveTextContent(fa.dataQualityCard.scanButton);
    // the report chrome localizes around the machine values
    expect(
      screen.getByText(fmtN(fa.dataQualityCard.rowsColumnsTemplate, ["10", "3"])),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.dataQualityCard.targetLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.dataQualityCard.smilesLabel)).toBeInTheDocument();
    // countedNoun in Persian: no plural suffix on the machine noun
    expect(screen.getByText("1 error")).toBeInTheDocument();
    expect(screen.getByText("0 info")).toBeInTheDocument();
    expect(screen.queryByText("0 infos")).toBeNull();
    // the MEASURED lines survive the switch untouched
    expect(screen.getByText("invalid_smiles")).toBeInTheDocument();
    expect(screen.getByText(/1 of 10 SMILES values failed/i)).toBeInTheDocument();
    expect(
      screen.getByText(/never modifies user-provided scientific data/i),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the dataQualityCard dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales (14 keys)", () => {
    expect(Object.keys(fa.dataQualityCard).sort()).toEqual(
      Object.keys(en.dataQualityCard).sort(),
    );
    expect(Object.keys(en.dataQualityCard)).toHaveLength(14);
  });

  it("keeps the machine tokens Latin inside the Persian prose and the placeholders alive", () => {
    expect(fa.dataQualityCard.description).toContain("پویشِ فقط‌خواندنی");
    expect(fa.dataQualityCard.description).toContain("SMILES");
    expect(fa.dataQualityCard.smilesLabel).toBe("SMILES:");
    expect(fa.dataQualityCard.cleanState).toContain("بررسیِ اجراشده");
    expect(fa.dataQualityCard.notScannedYet).toContain("گزارش");
    // the positional slots survive verbatim in both locales
    for (const key of ["rowsColumnsTemplate", "executedChecksTemplate"] as const) {
      expect(en.dataQualityCard[key]).toMatch(/\{0\}/);
      expect(fa.dataQualityCard[key]).toMatch(/\{0\}/);
    }
    expect(en.dataQualityCard.rowsColumnsTemplate).toContain("{1}");
    expect(fa.dataQualityCard.rowsColumnsTemplate).toContain("{1}");
    // the plural morphology contract: countedNoun pluralizes the
    // MACHINE severity word in English, never in Persian
    expect(countedNoun("en", "info", 0)).toBe("infos");
    expect(countedNoun("en", "info", 1)).toBe("info");
    expect(countedNoun("fa", "info", 0)).toBe("info");
    // the Persian is real Persian (every value carries Arabic-script —
    // except the machine-token-only smilesLabel, Latin by the
    // mixed-script rule)
    for (const [key, value] of Object.entries(fa.dataQualityCard)) {
      if (key === "smilesLabel") {
        expect(value).toBe("SMILES:");
        continue;
      }
      expect(value, key).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
