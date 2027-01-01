/**
 * part27 Phase 6 (r578 — the thirty-rounds firing's wave-2 registry
 * lane, the ModelRegistry component lane) — the registry card's chrome
 * rides the live locale through the ``modelRegistry`` branch (the r490
 * BulkActionBar component precedent): the card's title and description,
 * the catalog heading/count/filter chrome with the show-unavailable
 * toggle, the two tables' aria-labels and their twelve column headers,
 * the availability badges with the honest requires lines, the detail
 * record's three section arias with its labels, the row action aria
 * templates, the busy/empty states, the delete-confirm label, the
 * action status lines (composed at render time from the MACHINE
 * payload state — the r488 lesson — the export/report digest verdicts,
 * the queued job line, the evicted line), the error banner prefix, and
 * the two footnotes. Every machine VALUE — the model ids and names,
 * the backend's task vocabulary, the requires tokens, the notes, the
 * metrics, the timestamps, the dataset ids, the filenames, the digest
 * verdict slots, the store bound, and the backend's own error
 * strings — stays machine.
 *
 * The aria keys this lane rides (the thirteen static aria-labels):
 * catalogSectionAria, catalogCountAria, catalogFilterAria,
 * showUnavailableAria, catalogTableAria, trainedCountAria, refreshAria,
 * trainedSectionAria, trainedBoundAria, trainedTableAria,
 * identitySectionAria, evaluationSectionAria, configurationSectionAria
 * — plus the four dynamic aria templates: trainedRowAriaTemplate,
 * reportAriaTemplate, exportAriaTemplate, deleteAriaTemplate.
 *
 * The services are mocked at the module boundary only; the component,
 * its state machine, and the DOM are the real ones.
 */

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mlMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  trained: vi.fn(),
  trainedView: vi.fn(),
  evictTrained: vi.fn(),
  exportTrained: vi.fn(),
  modelReport: vi.fn(),
}));
vi.mock("@/services/ml/client", () => ({
  mlApi: {
    catalog: mlMocks.catalog,
    trained: mlMocks.trained,
    trainedView: mlMocks.trainedView,
    evictTrained: mlMocks.evictTrained,
    exportTrained: mlMocks.exportTrained,
    modelReport: mlMocks.modelReport,
  },
}));
const downloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: downloadMock, list: vi.fn(async () => []) },
}));
// r762 — the registry card's apply lane fetches the dataset listing
// through the real datasets client; mocked at the module boundary so
// the render never depends on the live endpoint
const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

import { ModelRegistry } from "@/components/registry/ModelRegistry";
import type { TrainedModelView } from "@/services/ml/client";
import { en, fa, fmt, fmt2, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

const CATALOG = [
  {
    name: "logistic_regression",
    task: "classification",
    available: true,
    requires: null,
    notes: "the linear baseline",
    probability: "native",
  },
  {
    name: "ridge",
    task: "regression",
    available: true,
    requires: null,
    notes: "",
    probability: "none",
  },
  {
    name: "xgboost",
    task: "both",
    available: false,
    requires: "xgboost",
    notes: "the boosted lane",
    probability: "native",
  },
];

// the backend store's own contract: the listing is OLDEST-FIRST; the
// card re-renders newest first (the machine order, never restyled)
const TRAINED: TrainedModelView[] = [
  {
    model_id: "mdl-20250601-0001",
    name: "logistic_regression",
    task: "classification",
    dataset_id: "ds-20250601-0001",
    target: "activity",
    features: ["molwt", "logp", "tpsa"],
    n_train_rows: 96,
    best_params: { C: 1.0 },
    cv_scores: [0.9, 0.89],
    cv_mean: 0.895,
    cv_std: 0.02,
    fit_seconds: 0.19,
    created_at: "2025-06-01T10:00:03+00:00",
  },
  {
    model_id: "mdl-20250601-0002",
    name: "logistic_regression",
    task: "classification",
    dataset_id: "ds-20250601-0001",
    target: "activity",
    features: ["molwt", "logp", "tpsa"],
    n_train_rows: 96,
    best_params: { C: 0.5 },
    cv_scores: [0.91, 0.92],
    cv_mean: 0.915,
    cv_std: 0.01,
    fit_seconds: 0.21,
    created_at: "2025-06-01T10:00:04+00:00",
  },
];

const EXPORT_ARTIFACT = {
  artifact_id: "art-20250601-0001",
  kind: "model",
  filename: "logistic_regression-model.joblib",
  content_type: "application/octet-stream",
  size_bytes: 1837,
  sha256: "0f0f0f0f0f0f0f0f",
  created_at: "2025-06-01T10:01:00+00:00",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-20250601-0001/download",
};

const REPORT_ARTIFACT = {
  artifact_id: "art-20250601-0042",
  kind: "report",
  filename: "logistic_regression-report.pdf",
  content_type: "application/pdf",
  size_bytes: 48310,
  sha256: "1f1f1f1f1f1f1f1f",
  created_at: "2025-06-01T10:05:00+00:00",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-20250601-0042/download",
};

beforeEach(() => {
  mlMocks.catalog.mockReset();
  mlMocks.trained.mockReset();
  mlMocks.trainedView.mockReset();
  mlMocks.evictTrained.mockReset();
  mlMocks.exportTrained.mockReset();
  mlMocks.modelReport.mockReset();
  downloadMock.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:registry-i18n"),
      revokeObjectURL: vi.fn(),
    }),
  );
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

function primeListing() {
  mlMocks.catalog.mockResolvedValue({ models: [...CATALOG] });
  mlMocks.trained.mockResolvedValue({ models: [...TRAINED] });
}

describe("the Model registry card under the live locale (r578)", () => {
  it("renders the joined registry from the dictionary with the machine values machine", async () => {
    primeListing();
    render(<ModelRegistry />);

    // the card chrome rides the dictionary
    expect(await screen.findByText(en.modelRegistry.title)).toBeInTheDocument();
    expect(screen.getByText(en.modelRegistry.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.modelRegistry.refreshAria }),
    ).toBeInTheDocument();
    // the machine count form (numbers and the slash, no prose) stays machine
    expect(
      screen.getByLabelText(en.modelRegistry.trainedCountAria),
    ).toHaveTextContent("2 / 16");

    // the catalog section: the heading, the count template, the filters
    expect(
      screen.getByLabelText(en.modelRegistry.catalogSectionAria),
    ).toBeInTheDocument();
    expect(screen.getByText(en.modelRegistry.catalogHeading)).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.modelRegistry.catalogCountAria),
    ).toHaveTextContent(fmt2(en.modelRegistry.catalogCountTemplate, "3", "3"));
    expect(
      screen.getByLabelText(en.modelRegistry.catalogFilterAria),
    ).toBeInTheDocument();
    for (const label of [
      en.modelRegistry.filterAll,
      en.modelRegistry.filterClassification,
      en.modelRegistry.filterRegression,
      en.modelRegistry.filterDualTask,
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByLabelText(en.modelRegistry.showUnavailableAria),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.modelRegistry.showUnavailableLabel),
    ).toBeInTheDocument();

    // the catalog table: the aria and the four column headers
    const catalogTable = screen.getByLabelText(en.modelRegistry.catalogTableAria);
    for (const header of [
      en.modelRegistry.headerModel,
      en.modelRegistry.headerTask,
      en.modelRegistry.headerAvailable,
      en.modelRegistry.headerNotes,
    ]) {
      expect(
        within(catalogTable).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    // the machine rows: the names, the backend's task vocabulary, the
    // availability badges, the honest requires line with its machine token
    expect(
      within(catalogTable).getAllByText("logistic_regression").length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(catalogTable).getByText("ridge")).toBeInTheDocument();
    expect(within(catalogTable).getByText("xgboost")).toBeInTheDocument();
    expect(within(catalogTable).getAllByText("classification").length).toBeGreaterThanOrEqual(1);
    expect(within(catalogTable).getByText("regression")).toBeInTheDocument();
    expect(within(catalogTable).getByText("both")).toBeInTheDocument();
    expect(
      within(catalogTable).getAllByText(en.modelRegistry.availableBadge).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(catalogTable).getAllByText(
        fmt(en.modelRegistry.requiresTemplate, "xgboost"),
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(catalogTable).getByText("the linear baseline")).toBeInTheDocument();

    // the trained table: the aria, the eight column headers, the count
    // template against the machine store bound
    const trainedTable = screen.getByLabelText(en.modelRegistry.trainedTableAria);
    for (const header of [
      en.modelRegistry.headerVersion,
      en.modelRegistry.headerModel,
      en.modelRegistry.headerTask,
      en.modelRegistry.headerDataset,
      en.modelRegistry.headerCvMeanStd,
      en.modelRegistry.headerTrainRows,
      en.modelRegistry.headerCreated,
      en.modelRegistry.headerActions,
    ]) {
      expect(
        within(trainedTable).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByLabelText(en.modelRegistry.trainedBoundAria),
    ).toHaveTextContent(fmt2(en.modelRegistry.trainedCountTemplate, "2", "16"));
    // the version cell composes from the template with the machine numbers
    expect(
      within(trainedTable).getAllByText(
        fmt2(en.modelRegistry.versionCellTemplate, "2", "2"),
      ).length,
    ).toBeGreaterThanOrEqual(1);
    // the machine rows: the ids, the metrics, the timestamps
    expect(
      within(trainedTable).getByLabelText(
        fmt(en.modelRegistry.trainedRowAriaTemplate, "mdl-20250601-0002"),
      ),
    ).toBeInTheDocument();
    expect(
      within(trainedTable).getAllByText("ds-20250601-0001").length,
    ).toBe(2);
    expect(
      within(trainedTable).getByText("2025-06-01T10:00:04+00:00"),
    ).toBeInTheDocument();
    // the cv cell carries the machine metrics with its own ± composition
    expect(within(trainedTable).getByText("0.9150 ± 0.0100")).toBeInTheDocument();
    // the row action aria templates compose with the machine names
    expect(
      screen.getAllByRole("button", {
        name: fmt(en.modelRegistry.reportAriaTemplate, "logistic_regression"),
      }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("button", {
        name: fmt(en.modelRegistry.exportAriaTemplate, "logistic_regression"),
      }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("button", {
        name: fmt(en.modelRegistry.deleteAriaTemplate, "logistic_regression"),
      }).length,
    ).toBe(2);
    // the two footnotes ride the dictionary (the store bound as the slot)
    expect(screen.getByText(en.modelRegistry.catalogFootnote)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.modelRegistry.trainedFootnoteTemplate, "16")),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    primeListing();
    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale
    expect(screen.getByText(fa.modelRegistry.title)).toBeInTheDocument();
    expect(screen.getByText(fa.modelRegistry.description)).toBeInTheDocument();
    expect(screen.getByText(fa.modelRegistry.catalogHeading)).toBeInTheDocument();
    expect(screen.getByText(fa.modelRegistry.trainedHeading)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.modelRegistry.refreshAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.modelRegistry.catalogSectionAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.modelRegistry.trainedSectionAria),
    ).toBeInTheDocument();
    for (const label of [
      fa.modelRegistry.filterAll,
      fa.modelRegistry.filterClassification,
      fa.modelRegistry.filterRegression,
      fa.modelRegistry.filterDualTask,
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    // the tables' aria labels follow
    const catalogTable = screen.getByLabelText(fa.modelRegistry.catalogTableAria);
    const trainedTable = screen.getByLabelText(fa.modelRegistry.trainedTableAria);
    // the twelve column headers follow
    for (const header of [
      fa.modelRegistry.headerModel,
      fa.modelRegistry.headerTask,
      fa.modelRegistry.headerAvailable,
      fa.modelRegistry.headerNotes,
    ]) {
      expect(
        within(catalogTable).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    for (const header of [
      fa.modelRegistry.headerVersion,
      fa.modelRegistry.headerModel,
      fa.modelRegistry.headerTask,
      fa.modelRegistry.headerDataset,
      fa.modelRegistry.headerCvMeanStd,
      fa.modelRegistry.headerTrainRows,
      fa.modelRegistry.headerCreated,
      fa.modelRegistry.headerActions,
    ]) {
      expect(
        within(trainedTable).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    // the count templates compose in Persian with the machine numbers
    expect(
      screen.getByLabelText(fa.modelRegistry.catalogCountAria),
    ).toHaveTextContent(fmt2(fa.modelRegistry.catalogCountTemplate, "3", "3"));
    expect(
      screen.getByLabelText(fa.modelRegistry.trainedBoundAria),
    ).toHaveTextContent(fmt2(fa.modelRegistry.trainedCountTemplate, "2", "16"));
    // the machine count form and the machine rows survive untouched
    expect(screen.getByText("2 / 16")).toBeInTheDocument();
    expect(
      within(trainedTable).getAllByText("logistic_regression").length,
    ).toBe(2);
    expect(
      within(trainedTable).getAllByText("classification").length,
    ).toBe(2);
    expect(
      within(trainedTable).getAllByText("ds-20250601-0001").length,
    ).toBe(2);
    expect(
      within(trainedTable).getByText("2025-06-01T10:00:04+00:00"),
    ).toBeInTheDocument();
    expect(
      within(trainedTable).getByText(
        fmt2(fa.modelRegistry.versionCellTemplate, "2", "2"),
      ),
    ).toBeInTheDocument();
    // the machine catalog rows survive (the backend's own vocabulary)
    expect(within(catalogTable).getByText("ridge")).toBeInTheDocument();
    expect(within(catalogTable).getByText("xgboost")).toBeInTheDocument();
    expect(within(catalogTable).getByText("both")).toBeInTheDocument();
    // the row aria templates and the action arias compose in Persian
    // with the machine ids and names
    expect(
      within(trainedTable).getByLabelText(
        fmt(fa.modelRegistry.trainedRowAriaTemplate, "mdl-20250601-0002"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", {
        name: fmt(fa.modelRegistry.exportAriaTemplate, "logistic_regression"),
      }).length,
    ).toBe(2);
    // the availability badge and the requires line compose in Persian
    // with the machine token
    expect(
      within(catalogTable).getAllByText(fa.modelRegistry.availableBadge).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(catalogTable).getAllByText(
        fmt(fa.modelRegistry.requiresTemplate, "xgboost"),
      ).length,
    ).toBeGreaterThanOrEqual(1);
    // the footnotes follow (the machine store bound in the slot)
    expect(screen.getByText(fa.modelRegistry.catalogFootnote)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.modelRegistry.trainedFootnoteTemplate, "16")),
    ).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the catalog's task filter through the localized labels", async () => {
    primeListing();
    render(<ModelRegistry />);
    await screen.findByText("ridge");

    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.filterRegression }),
    );
    const catalogTable = screen.getByLabelText(en.modelRegistry.catalogTableAria);
    expect(within(catalogTable).queryByText("logistic_regression")).toBeNull();
    // the dual-task entry rides every task filter (the backend's own rule)
    expect(within(catalogTable).getByText("xgboost")).toBeInTheDocument();

    // after the runtime switch the localized filter button still filters
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await userEvent.click(
      screen.getByRole("button", { name: fa.modelRegistry.filterAll }),
    );
    expect(within(catalogTable).getByText("logistic_regression")).toBeInTheDocument();
    expect(within(catalogTable).getByText("ridge")).toBeInTheDocument();
  });

  it("renders the honest empty state from the dictionary when no model is trained yet", async () => {
    mlMocks.catalog.mockResolvedValue({ models: [...CATALOG] });
    mlMocks.trained.mockResolvedValue({ models: [] });

    render(<ModelRegistry />);
    expect(
      await screen.findByText(en.modelRegistry.trainedEmptyState),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fa.modelRegistry.trainedEmptyState),
    ).toBeInTheDocument();
    // the machine store bound still rides the Persian footnote's slot
    expect(
      screen.getByText(fmt(fa.modelRegistry.trainedFootnoteTemplate, "16")),
    ).toBeInTheDocument();
  });

  it("rides the export status from the LIVE dictionary at render time (never a frozen closure)", async () => {
    primeListing();
    mlMocks.exportTrained.mockResolvedValue(EXPORT_ARTIFACT);
    downloadMock.mockResolvedValue({
      blob: new Blob(["joblib-bytes"]),
      filename: "logistic_regression-model.joblib",
      sha256: "0f0f0f0f0f0f0f0f",
      actual_sha256: "0f0f0f0f0f0f0f0f",
      digest_verified: true,
    });

    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    const exportButtons = screen.getAllByRole("button", {
      name: fmt(en.modelRegistry.exportAriaTemplate, "logistic_regression"),
    });
    await userEvent.click(exportButtons[0]!);

    await waitFor(() => {
      expect(mlMocks.exportTrained).toHaveBeenCalledWith("mdl-20250601-0002");
    });
    expect(downloadMock).toHaveBeenCalledWith("art-20250601-0001");
    // the status sentence composes from the template with the machine
    // filename, byte count and digest verdict
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      fmtN(en.modelRegistry.exportStatusTemplate, [
        "logistic_regression-model.joblib",
        "1837",
        fmt(en.modelRegistry.digestVerifiedTemplate, "0f0f0f0f0f0f0f0f"),
      ]),
    );
    // the runtime switch re-renders the status from the LIVE dictionary
    // (the machine payload held in state, the template live — the r485
    // stale-closure lesson applied)
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianStatus = screen.getByRole("status");
    expect(persianStatus).toHaveTextContent(
      fmtN(fa.modelRegistry.exportStatusTemplate, [
        "logistic_regression-model.joblib",
        "1837",
        fmt(fa.modelRegistry.digestVerifiedTemplate, "0f0f0f0f0f0f0f0f"),
      ]),
    );
    expect(persianStatus.textContent ?? "").not.toContain("exported ");
    // the machine values ride the Persian template untouched
    expect(persianStatus).toHaveTextContent("1837 B");
    expect(persianStatus).toHaveTextContent("0f0f0f0f0f0f0f0f");
  });

  it("rides the two-click delete confirm and the evicted status through the live dictionary", async () => {
    primeListing();
    mlMocks.evictTrained.mockResolvedValue({
      evicted: "mdl-20250601-0002",
      remaining: 1,
    });

    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    const deleteButtons = screen.getAllByRole("button", {
      name: fmt(en.modelRegistry.deleteAriaTemplate, "logistic_regression"),
    });
    await userEvent.click(deleteButtons[0]!);
    // the armed confirm — the same button re-clicked executes
    expect(mlMocks.evictTrained).not.toHaveBeenCalled();
    expect(deleteButtons[0]!).toHaveTextContent(en.modelRegistry.confirmButton);
    await userEvent.click(deleteButtons[0]!);
    await waitFor(() => {
      expect(mlMocks.evictTrained).toHaveBeenCalledWith("mdl-20250601-0002");
    });
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        fmtN(en.modelRegistry.evictedStatusTemplate, [
          "logistic_regression",
          "mdl-20250601-0002",
          "1",
        ]),
      );
    });
    // the machine count form and the row leaving
    expect(screen.getByText("1 / 16")).toBeInTheDocument();
    const trainedTable = screen.getByLabelText(en.modelRegistry.trainedTableAria);
    expect(
      within(trainedTable).queryByLabelText(
        fmt(en.modelRegistry.trainedRowAriaTemplate, "mdl-20250601-0002"),
      ),
    ).toBeNull();

    // the runtime switch re-renders the evicted line from the LIVE
    // dictionary while the machine payload rides the slots untouched
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianStatus = screen.getByRole("status");
    expect(persianStatus).toHaveTextContent(
      fmtN(fa.modelRegistry.evictedStatusTemplate, [
        "logistic_regression",
        "mdl-20250601-0002",
        "1",
      ]),
    );
    expect(persianStatus.textContent ?? "").not.toContain("remaining");
  });

  it("rides the PDF report lane — the queued job status — through the live dictionary", async () => {
    primeListing();
    mlMocks.modelReport.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-20250601-0007" },
    });

    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    const reportButtons = screen.getAllByRole("button", {
      name: fmt(en.modelRegistry.reportAriaTemplate, "logistic_regression"),
    });
    await userEvent.click(reportButtons[0]!);
    await waitFor(() => {
      expect(mlMocks.modelReport).toHaveBeenCalledWith({
        modelId: "mdl-20250601-0002",
        datasetId: "ds-20250601-0001",
        mode: "sync",
      });
    });
    // the queued status sentence composes from the template with the
    // machine model name and job id
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      fmt2(
        en.modelRegistry.reportQueuedTemplate,
        "logistic_regression",
        "job-20250601-0007",
      ),
    );
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianStatus = screen.getByRole("status");
    expect(persianStatus).toHaveTextContent(
      fmt2(
        fa.modelRegistry.reportQueuedTemplate,
        "logistic_regression",
        "job-20250601-0007",
      ),
    );
    expect(downloadMock).not.toHaveBeenCalled();
  });

  it("rides the report's digest verdict through the live dictionary (the honest mismatch alarm)", async () => {
    primeListing();
    mlMocks.modelReport.mockResolvedValue({
      mode: "sync",
      artifact: REPORT_ARTIFACT,
      modelId: "mdl-20250601-0002",
    });
    downloadMock.mockResolvedValue({
      blob: new Blob(["%PDF-1.4"], { type: "application/pdf" }),
      filename: "logistic_regression-report.pdf",
      digest_verified: false,
      actual_sha256: "1f1f1f1f1f1f1f1f",
    });

    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    const reportButtons = screen.getAllByRole("button", {
      name: fmt(en.modelRegistry.reportAriaTemplate, "logistic_regression"),
    });
    await userEvent.click(reportButtons[0]!);

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      fmtN(en.modelRegistry.reportStatusTemplate, [
        "logistic_regression-report.pdf",
        "48310",
        en.modelRegistry.digestMismatch,
      ]),
    );
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianStatus = screen.getByRole("status");
    expect(persianStatus).toHaveTextContent(
      fmtN(fa.modelRegistry.reportStatusTemplate, [
        "logistic_regression-report.pdf",
        "48310",
        fa.modelRegistry.digestMismatch,
      ]),
    );
    expect(persianStatus.textContent ?? "").not.toContain("DIGEST MISMATCH");
  });

  it("expands the registry record on demand with the bilingual detail chrome", async () => {
    primeListing();
    mlMocks.trainedView.mockResolvedValue(TRAINED[0]!);

    render(<ModelRegistry />);
    await screen.findByText("2 / 16");

    const trainedTable = screen.getByLabelText(en.modelRegistry.trainedTableAria);
    const row = within(trainedTable).getByLabelText(
      fmt(en.modelRegistry.trainedRowAriaTemplate, "mdl-20250601-0002"),
    );
    await userEvent.click(row);

    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("mdl-20250601-0002");
    });
    // the detail chrome rides the dictionary (the three sections with
    // their labels; the best_params heading keeps its machine token)
    await waitFor(() => {
      expect(
        screen.getByText(en.modelRegistry.identityHeading),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(en.modelRegistry.evaluationHeading)).toBeInTheDocument();
    expect(
      screen.getByText(en.modelRegistry.configurationHeading),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.modelRegistry.detailTargetLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.modelRegistry.detailCvMeanLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.modelRegistry.detailCvScoresLabel),
    ).toBeInTheDocument();
    // the machine label and the machine values stay verbatim (the
    // table's own cells carry the same machine values beside the
    // detail's rows — the multiple matches ARE the machine surviving)
    expect(screen.getByText("model_id")).toBeInTheDocument();
    expect(screen.getByText("mdl-20250601-0001")).toBeInTheDocument();
    expect(
      screen.getAllByText("2025-06-01T10:00:03+00:00").length,
    ).toBe(2);
    expect(screen.getAllByText("96").length).toBe(3);

    // the runtime switch localizes the detail chrome; the machine
    // ``model_id`` label and the machine values stay
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByText(fa.modelRegistry.identityHeading)).toBeInTheDocument();
    expect(screen.getByText(fa.modelRegistry.evaluationHeading)).toBeInTheDocument();
    expect(
      screen.getByText(fa.modelRegistry.configurationHeading),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.modelRegistry.detailTargetLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.modelRegistry.detailCvMeanLabel),
    ).toBeInTheDocument();
    expect(screen.getByText("model_id")).toBeInTheDocument();
    expect(screen.getByText("mdl-20250601-0001")).toBeInTheDocument();
  });

  it("surfaces a rejected listing through the bilingual prefix with the machine error verbatim", async () => {
    mlMocks.catalog.mockRejectedValue(new Error("backend not booted"));
    mlMocks.trained.mockRejectedValue(new Error("backend not booted"));

    render(<ModelRegistry />);

    const banners = await screen.findAllByRole("alert");
    expect(banners.length).toBeGreaterThanOrEqual(2);
    for (const banner of banners) {
      expect(banner.textContent).toContain(en.modelRegistry.requestFailedPrefix);
      expect(banner.textContent).toContain("backend not booted");
    }
    // the switch re-renders the prefix from the live dictionary while
    // the machine error message stays verbatim
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianBanners = screen.getAllByRole("alert");
    for (const banner of persianBanners) {
      expect(banner.textContent).toContain("درخواست شکست خورد:");
      expect(banner.textContent).toContain("backend not booted");
      expect(banner.textContent).not.toContain("Request failed:");
    }
  });
});

describe("the modelRegistry dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.modelRegistry).sort()).toEqual(
      Object.keys(en.modelRegistry).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.modelRegistry.title).toBe("Model registry");
    expect(en.modelRegistry.requestFailedPrefix).toBe("Request failed:");
    expect(en.modelRegistry.description).toBe(
      "The registry joined in one view — the catalog of trainable models with their availability, and the session's trained models with the derived versions, the on-demand record, the joblib export and the evict lane.",
    );
    expect(en.modelRegistry.catalogTableAria).toBe("Model registry catalog");
    expect(en.modelRegistry.trainedTableAria).toBe("Trained models");
    expect(en.modelRegistry.headerCvMeanStd).toBe("CV mean ± std");
    expect(en.modelRegistry.trainedEmptyState).toBe(
      "No trained models in this session yet — train one in stage 7 and the registry holds it here.",
    );
    expect(en.modelRegistry.configurationHeading).toBe(
      "Training configuration (best_params)",
    );
    expect(en.modelRegistry.exportStatusTemplate).toBe("exported {0} ({1} B) — {2}");
    expect(en.modelRegistry.evictedStatusTemplate).toBe(
      "evicted {0} ({1}) — {2} remaining in the session registry",
    );
    expect(en.modelRegistry.digestVerifiedTemplate).toBe("digest verified: {0}…");
    expect(en.modelRegistry.digestMismatch).toBe(
      "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
    );
  });

  it("keeps the machine tokens Latin inside the Persian prose and the placeholders through the templates", () => {
    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.modelRegistry.catalogFootnote).toContain("GET /api/v1/ml/models");
    expect(fa.modelRegistry.configurationHeading).toContain("best_params");
    expect(fa.modelRegistry.exportAriaTemplate).toContain("joblib");
    expect(fa.modelRegistry.headerCvMeanStd).toContain("CV");
    expect(fa.modelRegistry.headerCvMeanStd).toContain("std");
    expect(fa.modelRegistry.digestLocalUnavailable).toContain("X-Artifact-SHA256");
    expect(fa.modelRegistry.digestLocalUnavailable).toContain("digest");
    expect(fa.modelRegistry.reportAriaTemplate).toContain("PDF");
    // the placeholders survive verbatim in both locales
    const templateKeys = [
      "catalogCountTemplate",
      "trainedCountTemplate",
      "requiresTemplate",
      "trainedRowAriaTemplate",
      "reportAriaTemplate",
      "exportAriaTemplate",
      "deleteAriaTemplate",
      "versionCellTemplate",
      "exportStatusTemplate",
      "reportStatusTemplate",
      "digestVerifiedTemplate",
      "reportQueuedTemplate",
      "evictedStatusTemplate",
      "trainedFootnoteTemplate",
    ] as const;
    for (const locale of [en, fa]) {
      for (const key of templateKeys) {
        expect(locale.modelRegistry[key]).toMatch(/\{0\}/);
      }
    }
    // the three-slot templates carry all three slots in both locales
    for (const locale of [en, fa]) {
      for (const key of ["exportStatusTemplate", "reportStatusTemplate", "evictedStatusTemplate"] as const) {
        expect(locale.modelRegistry[key]).toMatch(/\{2\}/);
      }
      expect(locale.modelRegistry.reportQueuedTemplate).toMatch(/\{1\}/);
    }
    // the Persian is real Persian
    for (const key of [
      "title",
      "description",
      "trainedHeading",
      "catalogFootnote",
      "trainedFootnoteTemplate",
      "confirmButton",
      "availableBadge",
    ] as const) {
      expect(fa.modelRegistry[key]).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
