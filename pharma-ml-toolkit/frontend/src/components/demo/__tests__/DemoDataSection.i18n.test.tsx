import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DemoDataSection } from "@/components/demo/DemoDataSection";
import type { SampleView } from "@/services/samples/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r581 — the shared-cards lane, the thirty-rounds firing
 * r562-r591): the shared Demo Data section rides the live
 * ``demoDataSection`` branch (40 keys):
 *
 *   the card chrome   — the heading default, the split description
 *                      (A + the machine examples/data code token + B),
 *                      the refresh aria, the busy/empty catalog lines;
 *   the row chrome    — the four locale kind labels (the kind ids and
 *                      every catalog VALUE — titles, filenames,
 *                      descriptions, targets — stay machine), the
 *                      Preview/Hide toggle, the Load/Confirm/Cancel
 *                      gate, the per-kind confirm notes, the result
 *                      templates, the copy button, the clipboard
 *                      fallback;
 *   the preview       — the text/frame note templates (truncated and
 *                      plain) with the machine row/column counts and
 *                      the +N more header template;
 *   the failure lane  — the catalog/load/preview failure templates
 *                      wrapping the machine backend error strings.
 *
 * The samples service is mocked at the module boundary only; the
 * component, its state machine, and the DOM are the real ones.
 */

const samplesMocks = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const TABULAR: SampleView = {
  sample_id: "qsar-classification",
  title: "QSAR classification set",
  filename: "qsar_classification.csv",
  kind: "tabular",
  file_type: "csv",
  series_columns: null,
  library_columns: null,
  description: "Precomputed descriptors plus a binary activity label.",
  scientific_context: "Structure-activity screening.",
  workflows: ["datasets", "machine-learning"],
  target: "activity",
  task: "classification",
  size_bytes: 43883,
  sha256: "a".repeat(64),
  available: true,
  cleanup: "removable via the Datasets workspace",
};

const LOST_FILE: SampleView = {
  sample_id: "lost-file",
  title: "A sample whose file is missing",
  filename: "missing.csv",
  kind: "tabular",
  file_type: "csv",
  series_columns: null,
  library_columns: null,
  description: "The runtime guard marks this unavailable.",
  scientific_context: "n/a",
  workflows: ["datasets"],
  target: null,
  task: null,
  size_bytes: null,
  sha256: null,
  available: false,
  cleanup: "n/a",
};

const TEXT_SAMPLE: SampleView = {
  sample_id: "docking-log",
  title: "A docking log excerpt",
  filename: "docking_log.txt",
  kind: "text_file",
  file_type: "txt",
  series_columns: null,
  library_columns: null,
  description: "The raw log head for the paste lanes.",
  scientific_context: "n/a",
  workflows: ["molecular-docking"],
  target: null,
  task: null,
  size_bytes: 512,
  sha256: "c".repeat(64),
  available: true,
  cleanup: "nothing registered",
};

beforeEach(() => {
  samplesMocks.list.mockReset();
  samplesMocks.preview.mockReset();
  samplesMocks.load.mockReset();
  samplesMocks.list.mockResolvedValue({
    count: 2,
    workflow: "datasets",
    samples: [TABULAR, LOST_FILE],
  });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("DemoDataSection under the live locale (r581 — the shared-cards lane)", () => {
  it("renders the card chrome from the dictionary with the catalog VALUES machine", async () => {
    render(<DemoDataSection workflow="datasets" />);

    expect(samplesMocks.list).toHaveBeenCalledWith("datasets");
    // the heading default rides the branch (the caller passed none;
    // the refresh button sits INSIDE the h3, so the level pin + the
    // text-content pin is the deterministic form)
    expect(
      screen.getByRole("heading", { level: 3 }),
    ).toHaveTextContent(en.demoDataSection.headingDefault);
    // the description splits around the machine examples/data token
    expect(screen.getByText(en.demoDataSection.descriptionA, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/examples\/data/)).toBeInTheDocument();
    expect(screen.getByText(en.demoDataSection.descriptionB, { exact: false })).toBeInTheDocument();
    // the refresh button carries the branch aria
    expect(
      screen.getByRole("button", { name: en.demoDataSection.refreshAria }),
    ).toBeInTheDocument();

    // the row's catalog VALUES stay machine end-to-end
    const row = (await screen.findByText("QSAR classification set")).closest("li") as HTMLElement;
    expect(within(row).getByText(/qsar_classification\.csv · 42\.9 KiB/)).toBeVisible();
    // the target micro-label rides the branch with the machine value
    // (the meta line is one multi-segment <p>, so the substring form)
    expect(
      within(row).getByText(fmt(en.demoDataSection.targetTemplate, "activity"), {
        exact: false,
      }),
    ).toBeVisible();
    expect(within(row).getByText(TABULAR.description)).toBeVisible();
    // the locale's kind label rides the branch (the kind id machine;
    // the meta line is multi-segment, so the substring form)
    expect(
      within(row).getByText(en.demoDataSection.kindTabular, { exact: false }),
    ).toBeVisible();
    // the unavailable row keeps its machine-guard label, its button disabled
    const section = screen.getByRole("list");
    const unavailable = within(section).getByText(en.demoDataSection.unavailable);
    expect(unavailable.closest("button")).toBeDisabled();
  });

  it("previews through the frame templates with the machine counts, then hides", async () => {
    samplesMocks.preview.mockResolvedValue({
      sample_id: "qsar-classification",
      kind: "tabular",
      columns: [
        "descr_00",
        "descr_01",
        "descr_02",
        "descr_03",
        "descr_04",
        "descr_05",
        "descr_06",
        "activity",
      ],
      dtypes: { descr_00: "float64" },
      n_rows: 420,
      returned: 2,
      truncated: true,
      rows: [
        [1.5, 2.5, 1],
        [2.5, 3.5, 0],
      ],
    });
    render(<DemoDataSection workflow="datasets" />);

    const row = (await screen.findByText("QSAR classification set")).closest("li") as HTMLElement;
    await userEvent.click(within(row).getByText(en.demoDataSection.previewButton));
    expect(samplesMocks.preview).toHaveBeenCalledWith("qsar-classification", 8);
    // the truncated frame note composes the machine counts
    expect(
      screen.getByText(
        fmtN(en.demoDataSection.framePreviewTruncatedTemplate, ["420", "8", "2"]),
      ),
    ).toBeInTheDocument();
    // the machine column names ride the preview header verbatim
    expect(screen.getByRole("columnheader", { name: "descr_00" })).toBeVisible();
    // the +N more header template carries the machine overflow count
    expect(
      screen.getByText(fmt(en.demoDataSection.moreColumnsTemplate, "2")),
    ).toBeInTheDocument();
    // a preview never loads anything
    expect(samplesMocks.load).not.toHaveBeenCalled();
    // the toggle hides again
    await userEvent.click(within(row).getByText(en.demoDataSection.hidePreview));
    expect(screen.queryByRole("columnheader", { name: "descr_00" })).toBeNull();
  });

  it("previews a text sample through the truncated text-note template", async () => {
    samplesMocks.list.mockResolvedValue({
      count: 1,
      workflow: "molecular-docking",
      samples: [TEXT_SAMPLE],
    });
    samplesMocks.preview.mockResolvedValue({
      sample_id: "docking-log",
      kind: "text_file",
      n_rows: 420,
      returned: 8,
      truncated: true,
      lines: ["dock line 1", "dock line 2"],
    });
    render(<DemoDataSection workflow="molecular-docking" />);

    const row = (await screen.findByText("A docking log excerpt")).closest("li") as HTMLElement;
    expect(
      within(row).getByText(en.demoDataSection.kindTextFile, { exact: false }),
    ).toBeVisible();
    await userEvent.click(within(row).getByText(en.demoDataSection.previewButton));
    expect(
      screen.getByText(
        fmtN(en.demoDataSection.textPreviewTruncatedTemplate, ["420", "8"]),
      ),
    ).toBeInTheDocument();
    // the RAW payload stays machine
    expect(screen.getByText(/dock line 1/)).toBeInTheDocument();
  });

  it("gates the load behind the confirm note, then delivers the machine dataset id", async () => {
    let resolveLoad: (value: unknown) => void = () => {};
    samplesMocks.load.mockImplementation(
      () => new Promise((resolve) => { resolveLoad = resolve; }),
    );
    render(<DemoDataSection workflow="datasets" />);

    const row = (await screen.findByText("QSAR classification set")).closest("li") as HTMLElement;
    await userEvent.click(within(row).getByText(en.demoDataSection.loadDemo));
    // the confirm note states the no-replace semantics from the branch
    expect(screen.getByText(en.demoDataSection.confirmTabular)).toBeVisible();
    // nothing loaded yet — Confirm alone fires
    expect(samplesMocks.load).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText(en.demoDataSection.confirmLoad));
    // the busy label rides the branch while the promise pends
    expect(await screen.findByText(en.demoDataSection.loadingBusy)).toBeInTheDocument();
    resolveLoad({
      mode: "sync",
      kind: "tabular",
      sample_id: "qsar-classification",
      dataset: { dataset_id: "ds-demo123", shape: [420, 10] },
    });
    // the result composes the machine dataset id through the template
    expect(
      await screen.findByText(fmt(en.demoDataSection.resultTabularTemplate, "ds-demo123")),
    ).toBeInTheDocument();
    expect(samplesMocks.load).toHaveBeenCalledWith("qsar-classification");
  });

  it("delivers the text-file payload through its template and reports the clipboard fallback", async () => {
    samplesMocks.list.mockResolvedValue({
      count: 1,
      workflow: "molecular-docking",
      samples: [TEXT_SAMPLE],
    });
    samplesMocks.load.mockResolvedValue({
      mode: "sync",
      kind: "text_file",
      sample_id: "docking-log",
      file_type: "txt",
      size_bytes: 512,
      n_lines: 42,
      content: "dock line 1\ndock line 2",
    });
    const writeText = vi.fn(() => Promise.reject(new Error("no clipboard")));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<DemoDataSection workflow="molecular-docking" />);

    const row = (await screen.findByText("A docking log excerpt")).closest("li") as HTMLElement;
    await userEvent.click(within(row).getByText(en.demoDataSection.loadDemo));
    await userEvent.click(screen.getByText(en.demoDataSection.confirmLoad));
    // the three-slot result template carries the machine bytes/type/lines
    expect(
      await screen.findByText(
        fmtN(en.demoDataSection.resultTextFileTemplate, ["512 B", "txt", "42"]),
      ),
    ).toBeInTheDocument();
    // the copy button's label rides the branch; a failing clipboard
    // surfaces the branch's fallback line wrapped in the load-failed
    // template (the machine error stays out)
    await userEvent.click(screen.getByText(en.demoDataSection.copyContent));
    expect(
      await screen.findByText(
        fmt(en.demoDataSection.loadFailedTemplate, en.demoDataSection.clipboardUnavailable),
      ),
    ).toBeInTheDocument();
  });

  it("states the catalog busy line while the fetch pends, then the rows arrive", async () => {
    let resolveList: (value: unknown) => void = () => {};
    samplesMocks.list.mockImplementation(
      () => new Promise((resolve) => { resolveList = resolve; }),
    );
    render(<DemoDataSection workflow="datasets" />);

    // the busy line rides the branch while the catalog pends
    expect(await screen.findByText(en.demoDataSection.loadingCatalog)).toBeInTheDocument();
    resolveList({
      count: 2,
      workflow: "datasets",
      samples: [TABULAR, LOST_FILE],
    });
    expect(await screen.findByText("QSAR classification set")).toBeInTheDocument();
  });

  it("states the catalog failure and the no-data line through the branch templates", async () => {
    samplesMocks.list.mockRejectedValue(new Error("samples route unavailable"));
    render(<DemoDataSection workflow="datasets" />);

    // the failure template wraps the machine backend error verbatim
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      fmt(en.demoDataSection.catalogFailedTemplate, "samples route unavailable"),
    );
    // samples stayed null with the load done — the honest no-data line
    expect(screen.getByText(en.demoDataSection.noDemoData)).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toContain("loading the demo catalog");
  });

  it("states the workspace empty state when the catalog is empty", async () => {
    samplesMocks.list.mockResolvedValue({
      count: 0,
      workflow: "datasets",
      samples: [],
    });
    render(<DemoDataSection workflow="datasets" />);

    expect(await screen.findByText(en.demoDataSection.emptyWorkspace)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the VALUES stay machine", async () => {
    render(<DemoDataSection workflow="datasets" />);
    await screen.findByText("QSAR classification set");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the card chrome localizes (the h3 carries the button — the
    // level + text-content pin again)
    expect(
      screen.getByRole("heading", { level: 3 }),
    ).toHaveTextContent(fa.demoDataSection.headingDefault);
    expect(screen.getByText(fa.demoDataSection.descriptionA, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(fa.demoDataSection.descriptionB, { exact: false })).toBeInTheDocument();
    // the row chrome localizes (the kind label on the multi-segment
    // meta line; the unavailable guard on its own button)
    expect(
      screen.getAllByText(fa.demoDataSection.kindTabular, { exact: false }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(fa.demoDataSection.unavailable)).toBeInTheDocument();
    // the catalog VALUES survive the switch untouched
    expect(screen.getByText("QSAR classification set")).toBeInTheDocument();
    expect(screen.getByText(/qsar_classification\.csv · 42\.9 KiB/)).toBeInTheDocument();
    expect(screen.getByText(TABULAR.description)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the confirm gate in Persian with the machine id inside the template", async () => {
    samplesMocks.load.mockResolvedValue({
      mode: "sync",
      kind: "tabular",
      sample_id: "qsar-classification",
      dataset: { dataset_id: "ds-demo123", shape: [420, 10] },
    });
    render(<DemoDataSection workflow="datasets" />);
    const row = (await screen.findByText("QSAR classification set")).closest("li") as HTMLElement;

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    await userEvent.click(within(row).getByText(fa.demoDataSection.loadDemo));
    // the Persian confirm note states the no-replace semantics
    expect(screen.getByText(fa.demoDataSection.confirmTabular)).toBeInTheDocument();
    await userEvent.click(screen.getByText(fa.demoDataSection.confirmLoad));
    // the machine dataset id rides INSIDE the Persian template
    expect(
      await screen.findByText(fmt(fa.demoDataSection.resultTabularTemplate, "ds-demo123")),
    ).toBeInTheDocument();
    expect(screen.getByText("QSAR classification set")).toBeInTheDocument();
  });
});

describe("the demoDataSection dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales (40 keys)", () => {
    expect(Object.keys(fa.demoDataSection).sort()).toEqual(
      Object.keys(en.demoDataSection).sort(),
    );
    expect(Object.keys(en.demoDataSection)).toHaveLength(40);
  });

  it("keeps the machine tokens Latin inside the Persian prose and the placeholders alive", () => {
    // the machine tokens the Persian prose names stay Latin
    expect(fa.demoDataSection.kindSeries).toContain("PK/PD");
    expect(fa.demoDataSection.kindLibrary).toContain("SMILES");
    expect(fa.demoDataSection.confirmTextFile).toContain("sha256");
    expect(fa.demoDataSection.resultLibraryTemplate).toContain("SMILES");
    // every template keeps its positional slots in BOTH locales
    for (const key of [
      "catalogFailedTemplate",
      "loadFailedTemplate",
      "previewFailedTemplate",
      "resultTabularTemplate",
      "resultSeriesTemplate",
      "resultLibraryTemplate",
      "resultTextFileTemplate",
      "targetTemplate",
      "moreColumnsTemplate",
      "textPreviewTemplate",
      "textPreviewTruncatedTemplate",
      "framePreviewTemplate",
      "framePreviewTruncatedTemplate",
    ] as const) {
      expect(en.demoDataSection[key]).toMatch(/\{[0-9]\}/);
      expect(fa.demoDataSection[key]).toMatch(/\{[0-9]\}/);
      expect((fa.demoDataSection[key].match(/\{[0-9]\}/g) ?? []).sort()).toEqual(
        (en.demoDataSection[key].match(/\{[0-9]\}/g) ?? []).sort(),
      );
    }
    // the Persian is real Persian (every value carries Arabic-script)
    for (const [key, value] of Object.entries(fa.demoDataSection)) {
      expect(value, key).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
