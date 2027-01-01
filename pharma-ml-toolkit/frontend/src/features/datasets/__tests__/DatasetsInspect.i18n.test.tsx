import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";
import {
  countedNoun,
  en,
  fa,
  fmt,
  fmt2,
  fmt3,
  fmtN,
} from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 14 — the Datasets page-body's Inspect/registry
 * lane) — the Inspect stage rides the live locale: the registry table's
 * chrome (the bulk sr-only header, the seven column headers), the row
 * action labels, the empty-registry lane, the honest deletion notices
 * (rendered from the MACHINE payload state at render time — the r488
 * lesson: the notice survives the runtime switch and re-renders from
 * the LIVE dictionary), the two-step delete gate (the name-carrying
 * title, the six-slot metadata line, the scope note), the trash view
 * (the counted title, the mode buttons, the trash headers), and the
 * shared BulkActionBar machinery (the ``bulkBar`` branch — the counted
 * noun slot, the select-all, the confirm panels, the per-ID outcomes).
 *
 * The English values are byte-identical to the page's and the
 * component's pre-flight literals; every VALUE stays machine — the
 * dataset names, the ids, the row/column counts, the created
 * timestamps, the target/task vocabulary, the 404 token, the action
 * tokens, the per-ID outcome tokens — so only the chrome localizes.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  upload: vi.fn(),
  view: vi.fn(),
  preview: vi.fn(),
  profile: vi.fn(),
  split: vi.fn(),
  column: vi.fn(),
  remove: vi.fn(),
  endpoint: vi.fn(),
  trash: vi.fn(),
  bulkDelete: vi.fn(),
  bulkRestore: vi.fn(),
  dependencies: vi.fn(),
}));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    upload: datasetsMocks.upload,
    view: datasetsMocks.view,
    preview: datasetsMocks.preview,
    profile: datasetsMocks.profile,
    split: datasetsMocks.split,
    column: datasetsMocks.column,
    remove: datasetsMocks.remove,
    endpoint: datasetsMocks.endpoint,
    trash: datasetsMocks.trash,
    bulkDelete: datasetsMocks.bulkDelete,
    bulkRestore: datasetsMocks.bulkRestore,
    dependencies: datasetsMocks.dependencies,
  },
}));

const chemistryMocks = vi.hoisted(() => ({
  descriptors: vi.fn(),
  fingerprints: vi.fn(),
  standardize: vi.fn(),
  registerFrames: vi.fn(),
  registerFeatureFrames: vi.fn(),
}));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  // the real module keeps its types + parsers; only the networked
  // chemistryApi surface is mocked
  const actual = await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      descriptors: chemistryMocks.descriptors,
      fingerprints: chemistryMocks.fingerprints,
      standardize: chemistryMocks.standardize,
      registerFrames: chemistryMocks.registerFrames,
      registerFeatureFrames: chemistryMocks.registerFeatureFrames,
    },
  };
});

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: vi.fn(async () => []) },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

const vizMocks = vi.hoisted(() => ({ chem: vi.fn() }));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return { ...actual, vizApi: { ...actual.vizApi, chem: vizMocks.chem } };
});

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "solubility.csv",
  source_filename: "solubility.csv",
  size_bytes: 2048,
  shape: [128, 6],
  columns: ["smiles", "solubility"],
  target: "solubility",
  task: "regression",
  n_features: 4,
  feature_names: ["molwt", "logp"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-21T00:00:00Z",
};

const DATASET_B: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "tox21.csv",
  shape: [64, 9],
};

const TRASHED: DatasetView = {
  ...DATASET,
  dataset_id: "ds-9",
  name: "old-assay.csv",
  deleted_at: "2026-12-01T10:00:00Z",
};

beforeEach(() => {
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
  datasetsMocks.remove.mockReset();
  datasetsMocks.trash.mockReset().mockResolvedValue([]);
  datasetsMocks.bulkDelete.mockReset();
  datasetsMocks.bulkRestore.mockReset();
  datasetsMocks.dependencies.mockReset();
  jobsMocks.result.mockReset();
  chemistryMocks.standardize.mockReset();
  chemistryMocks.registerFrames.mockReset();
  chemistryMocks.registerFeatureFrames.mockReset();
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  artifactsMocks.download.mockReset();
  datasetsMocks.endpoint.mockReset();
  vizMocks.chem.mockReset();
  datasetsMocks.split.mockReset();
  datasetsMocks.column.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Inspect/registry lane under the live locale (phase 6 flight 14)", () => {
  it("renders the registry table chrome from the dictionary with the machine rows", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    expect(screen.getByText(en.datasetsInspect.headerName)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerRows)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerColumns)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTarget)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTask)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerCreated)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerActions)).toBeInTheDocument();
    // the row action labels carry the machine name through the
    // templates
    expect(
      screen.getByLabelText(fmt(en.datasetsInspect.rowSelectTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    const deleteButton = screen.getByRole("button", {
      name: fmt(en.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
    });
    expect(deleteButton).toBeInTheDocument();
    // every VALUE stays machine: the registry cells render the
    // backend's own view verbatim
    expect(screen.getByText("solubility.csv")).toBeInTheDocument();
    expect(screen.getByText("128")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.getByText("regression")).toBeInTheDocument();
    // the bar's chrome rides the shared bulkBar branch
    expect(
      screen.getByText(
        fmt(en.bulkBar.noneSelectedTemplate, countedNoun("en", en.bulkBar.nouns.dataset, 0)),
      ),
    ).toBeInTheDocument();
  });

  it("renders the empty-registry lane from the dictionary", async () => {
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    expect(screen.getByText(en.datasetsInspect.emptyRegistry)).toBeInTheDocument();
  });

  it("renders the delete gate from the dictionary with the machine metadata riding the six slots", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
      }),
    );

    // the name-carrying title through the template
    expect(
      screen.getByText(fmt(en.datasetsInspect.deleteCardTitleTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    // the six-slot metadata line with the machine values
    expect(
      screen.getByText(
        fmtN(en.datasetsInspect.deleteCardMetaTemplate, [
          "128",
          "6",
          "solubility",
          "regression",
          "2026-11-21T00:00:00Z",
          "ds-1",
        ]),
      ),
    ).toBeInTheDocument();
    // the scope note through the template (the machine id mid-sentence)
    expect(
      screen.getByText(fmt(en.datasetsInspect.deleteCardBodyTemplate, "ds-1")),
    ).toBeInTheDocument();
    // the gate's chrome
    expect(screen.getByRole("button", { name: en.datasetsInspect.deleteCardCancel })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.datasetsInspect.deleteCardConfirm })).toBeInTheDocument();
    // no request yet — the gate only arms
    expect(datasetsMocks.remove).not.toHaveBeenCalled();
  });

  it("the honest notices render from the LIVE dictionary with the machine name", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.remove.mockResolvedValueOnce(undefined);
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsInspect.deleteCardConfirm }),
    );

    // the English success notice with the machine name
    expect(
      await screen.findByText(fmt(en.datasetsInspect.deletedNoticeTemplate, "solubility.csv")),
    ).toBeInTheDocument();

    // the runtime switch: the notice re-renders from the LIVE
    // dictionary (the r488 lesson — the machine payload rides in
    // state, the sentence composes at render time)
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByText(fmt(fa.datasetsInspect.deletedNoticeTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.datasetsInspect.deletedNoticeTemplate, "solubility.csv")),
    ).not.toBeInTheDocument();

    // the honest 404 lane under the same live locale: the registry
    // refreshes and the already-gone sentence rides the dictionary
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.remove.mockRejectedValueOnce(new ApiError(404, "Unknown dataset_id."));
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(fa.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.datasetsInspect.deleteCardConfirm }),
    );
    expect(
      await screen.findByText(
        fmt(fa.datasetsInspect.alreadyGoneNoticeTemplate, "solubility.csv"),
      ),
    ).toBeInTheDocument();

    // switching back re-renders the same machine payload in English
    act(() => {
      getSettingsStore().update({ language: "en" });
    });
    expect(
      screen.getByText(fmt(en.datasetsInspect.alreadyGoneNoticeTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(fa.datasetsInspect.alreadyGoneNoticeTemplate, "solubility.csv")),
    ).not.toBeInTheDocument();
  });

  it("renders the trash card from the dictionary with the counted title", async () => {
    datasetsMocks.trash.mockResolvedValue([TRASHED]);
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.trash).toHaveBeenCalled();
    });

    // the counted title rides the countedNoun morphology
    expect(
      screen.getByText(
        fmt2(
          en.datasetsInspect.trashTitleTemplate,
          "1",
          countedNoun("en", en.datasetsInspect.trashCountNoun, 1),
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.trashDescription)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.datasetsInspect.restoreModeButton })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.datasetsInspect.purgeModeButton })).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.trashHeaderDeleted)).toBeInTheDocument();
    // the trash row's action label carries the machine name
    expect(
      screen.getByLabelText(fmt(en.datasetsInspect.trashRowSelectTemplate, "old-assay.csv")),
    ).toBeInTheDocument();
    // the machine row cells stay verbatim
    expect(screen.getByText("old-assay.csv")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01 10:00:00")).toBeInTheDocument();
  });

  it("renders the empty trash lane from the dictionary", async () => {
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.trash).toHaveBeenCalled();
    });
    expect(screen.getByText(en.datasetsInspect.trashEmpty)).toBeInTheDocument();
  });

  it("rides the BulkActionBar chrome from the live dictionary with the machine outcomes", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET, DATASET_B] });
    datasetsMocks.bulkDelete.mockResolvedValue({
      outcomes: [
        { dataset_id: "ds-1", outcome: "deleted" },
        { dataset_id: "ds-2", outcome: "already deleted" },
      ],
      duplicates: [],
      summary: { "deleted": 1, "already deleted": 1 },
    });
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // select both rows through their checkboxes
    await userEvent.click(
      screen.getByLabelText(fmt(en.datasetsInspect.rowSelectTemplate, "solubility.csv")),
    );
    await userEvent.click(
      screen.getByLabelText(fmt(en.datasetsInspect.rowSelectTemplate, "tox21.csv")),
    );
    expect(
      screen.getByText(
        fmt3(en.bulkBar.selectedCountTemplate, "2", "2", countedNoun("en", en.bulkBar.nouns.dataset, 2)),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fmt2(en.bulkBar.selectAllAriaTemplate, "2", countedNoun("en", en.bulkBar.nouns.dataset, 2))),
    ).toBeInTheDocument();

    // the delete label carries the counted noun through the template
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt2(en.bulkBar.deleteLabelTemplate, "2", countedNoun("en", en.bulkBar.nouns.dataset, 2)),
      }),
    );
    expect(
      screen.getByText(
        fmt2(en.bulkBar.deleteConfirmTemplate, "2", countedNoun("en", en.bulkBar.nouns.dataset, 2)),
      ),
    ).toBeInTheDocument();
    expect(datasetsMocks.bulkDelete).not.toHaveBeenCalled();

    // the explicit confirmation fires the batch
    await userEvent.click(screen.getByRole("button", { name: en.bulkBar.moveToTrashButton }));
    expect(datasetsMocks.bulkDelete).toHaveBeenCalled();

    // the per-ID outcomes summary: the page's own composed machine
    // action token and the machine outcome tokens ride verbatim
    expect(
      await screen.findByText(fmt(en.bulkBar.resultsTitleTemplate, "bulk-delete (trash)")),
    ).toBeInTheDocument();
    expect(screen.getByText(/deleted: 1/)).toBeInTheDocument();
    expect(screen.getByText(/already deleted: 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.bulkBar.dismissAria })).toBeInTheDocument();
    expect(screen.getByText(en.bulkBar.dismissButton)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the registry chrome follows, the machine rows stay", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.datasetsInspect.headerName)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerRows)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerActions)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fmt(fa.datasetsInspect.rowSelectTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(fa.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
      }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(screen.queryByText(en.datasetsInspect.headerName)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(fmt(en.datasetsInspect.rowSelectTemplate, "solubility.csv")),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the registry cells survive verbatim
    expect(screen.getByText("solubility.csv")).toBeInTheDocument();
    expect(screen.getByText("128")).toBeInTheDocument();
    expect(screen.getByText("regression")).toBeInTheDocument();
    // the bar's chrome rides the Persian with the singular noun slot
    expect(
      screen.getByText(
        fmt(fa.bulkBar.noneSelectedTemplate, countedNoun("fa", fa.bulkBar.nouns.dataset, 0)),
      ),
    ).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("the Persian delete gate rides the six-slot template with the machine values", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(fa.datasetsInspect.rowDeleteTemplate, "solubility.csv"),
      }),
    );

    // the Persian gate with the machine name inside the guillemets
    expect(
      screen.getByText(fmt(fa.datasetsInspect.deleteCardTitleTemplate, "solubility.csv")),
    ).toBeInTheDocument();
    // the six-slot Persian metadata line, the machine values riding
    expect(
      screen.getByText(
        fmtN(fa.datasetsInspect.deleteCardMetaTemplate, [
          "128",
          "6",
          "solubility",
          "regression",
          "2026-11-21T00:00:00Z",
          "ds-1",
        ]),
      ),
    ).toBeInTheDocument();
    // the machine tokens stay Latin inside the Persian prose
    const body = screen.getByText(fmt(fa.datasetsInspect.deleteCardBodyTemplate, "ds-1"));
    expect(body).toHaveTextContent("dataset_id ds-1");
    // the English gate is gone
    expect(
      screen.queryByText(fmt(en.datasetsInspect.deleteCardTitleTemplate, "solubility.csv")),
    ).not.toBeInTheDocument();
  });
});

describe("the flight-14 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsInspect).sort()).toEqual(
      Object.keys(en.datasetsInspect).sort(),
    );
    expect(Object.keys(fa.bulkBar).sort()).toEqual(Object.keys(en.bulkBar).sort());
    expect(Object.keys(fa.bulkBar.nouns).sort()).toEqual(
      Object.keys(en.bulkBar.nouns).sort(),
    );
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.datasetsInspect.headerName).toBe("Name");
    expect(en.datasetsInspect.headerActions).toBe("Actions");
    expect(en.datasetsInspect.rowSelectTemplate).toBe("Select {0} for bulk actions");
    expect(en.datasetsInspect.rowDeleteTemplate).toBe("Delete dataset {0}");
    expect(en.datasetsInspect.emptyRegistry).toBe(
      "No datasets registered yet — import one above.",
    );
    expect(en.datasetsInspect.deletedNoticeTemplate).toBe(
      "Deleted \"{0}\" from the registry.",
    );
    expect(en.datasetsInspect.alreadyGoneNoticeTemplate).toBe(
      "\"{0}\" was already gone (404) — registry refreshed.",
    );
    expect(en.datasetsInspect.deleteCardTitleTemplate).toBe("Delete dataset “{0}”?");
    expect(en.datasetsInspect.deleteCardMetaTemplate).toBe(
      "{0} rows × {1} columns · target {2} · task {3} · created {4} · id {5}",
    );
    expect(en.datasetsInspect.deleteCardBodyTemplate).toContain(
      "never touches another record",
    );
    expect(en.datasetsInspect.trashTitleTemplate).toBe("Trash — {0} {1}");
    expect(en.datasetsInspect.trashCountNoun).toBe("dataset");
    expect(en.datasetsInspect.trashEmpty).toBe(
      "the trash is empty — bulk-deleted datasets appear here with their restore and purge actions.",
    );
    expect(en.bulkBar.noneSelectedTemplate).toBe("No {0} selected");
    expect(en.bulkBar.selectedCountTemplate).toBe("{0} of {1} {2} selected");
    expect(en.bulkBar.deleteLabelTemplate).toBe("Delete {0} {1} (to trash)");
    expect(en.bulkBar.deleteConfirmTemplate).toContain("Move {0} {1} to the trash?");
    expect(en.bulkBar.purgeConfirmBodyTemplate).toContain("SECOND confirmation");
    expect(en.bulkBar.resultsTitleTemplate).toBe("Bulk {0} — the per-ID outcomes");
    expect(en.bulkBar.duplicatesTemplate).toBe(" · duplicates collapsed: {0}");
    expect(en.bulkBar.nouns.analysisResult).toBe("analysis result");
    expect(en.bulkBar.nouns.trashedAnalysisResult).toBe("trashed analysis result");
  });

  it("keeps the Latin machine tokens and the placeholders through the Persian", () => {
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.datasetsInspect.deleteCardBodyTemplate).toContain("dataset_id");
    expect(fa.datasetsInspect.alreadyGoneNoticeTemplate).toContain("404");
    expect(fa.bulkBar.busyTemplate).toMatch(/\{0\}/);
    // the placeholders survive verbatim in both locales — every
    // template slot the English carries, the Persian carries too
    const templateKeys = (branch: Record<string, unknown>) =>
      Object.keys(branch).filter((key) => key.endsWith("Template"));
    const slots = (value: string) => new Set(value.match(/\{\d+\}/g) ?? []);
    const enInspect = en.datasetsInspect as unknown as Record<string, string>;
    const faInspect = fa.datasetsInspect as unknown as Record<string, string>;
    const enBar = en.bulkBar as unknown as Record<string, string>;
    const faBar = fa.bulkBar as unknown as Record<string, string>;
    for (const pair of [
      [enInspect, faInspect],
      [enBar, faBar],
    ] as const) {
      const [enBranch, faBranch] = pair;
      for (const key of templateKeys(enBranch)) {
        expect(slots(enBranch[key] ?? "").size).toBeGreaterThan(0);
        expect([...slots(faBranch[key] ?? "")].sort()).toEqual(
          [...slots(enBranch[key] ?? "")].sort(),
        );
      }
    }
    // the Persian is real Persian
    for (const key of Object.keys(fa.datasetsInspect)) {
      expect(fa.datasetsInspect[key as keyof typeof fa.datasetsInspect]).toMatch(
        /[\u0600-\u06FF]/,
      );
    }
    for (const key of Object.keys(fa.bulkBar.nouns)) {
      expect(fa.bulkBar.nouns[key as keyof typeof fa.bulkBar.nouns]).toMatch(
        /[\u0600-\u06FF]/,
      );
    }
  });
});
