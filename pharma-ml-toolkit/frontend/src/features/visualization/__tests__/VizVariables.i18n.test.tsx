import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./vizStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ColumnValues, DatasetView } from "@/services/datasets/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r559 — the Variables stage lane, the Visualization
 * page-body's first lane, the thirty-rounds firing continuing) — the
 * stage's own chrome rides the live locale through the
 * ``vizVariables`` branch: the configuration card's title and
 * description, the stat family's six §6.4 kind notes, the bins /
 * whis / n_boot / seed / color scalar labels with their
 * schema-anchored explanations, the interactive lane's source pair
 * with its traces field and the express dataset/kind/column labels
 * with the empty option, the four title labels, the template label,
 * the x/y log toggles, the table filename label, the report
 * title/subtitle/theme templates with the three section toggles and
 * the two mode labels, and the registered-dataset column bridge card
 * (title, description, the two aria labels, the two empty options,
 * the three-slot option template, the empty state, the pull pair
 * with its busy label, and the 500-row cap note) — while every VALUE
 * stays machine: the chart kind vocabulary (box/histogram/ecdf/
 * regression/clustermap/pairgrid and the express scatter/line/bar/
 * histogram), the column names from the backend, the request keys
 * (bins, whis, n_boot, seed, color, PNG/SVG, csv/tsv/xlsx/md/json/
 * html, job/sync, the plotly template tokens), the backend's own
 * route paths, the handler-composed bridge notes, and the
 * SuggestedValueInput's own machine tails — so only the chrome
 * localizes.
 *
 * PROVENANCE (the honest split of r559): the dictionary branch
 * (``vizVariables``) and the page ride were staged by this same
 * concurrent authoring session (batch C, wave 1, lane 1); this twin
 * is the lane's verification layer. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * `&apos;`/`&quot;`/`&#8211;` entities normalized to the rendered
 * characters — the frozen anchors below); the Persian is a real
 * translation under the flight-1 rules (machine tokens stay Latin
 * inside the Persian prose). Services are mocked at the network
 * boundary only; the page, its state machines, the stage-gated
 * render, and the DOM are the real ones.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  interactive: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression"],
      formats: ["PNG", "SVG"],
      backend: "matplotlib",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto", "light"],
};

/** The registered dataset the Datasets workflow would hold. */
const VIZ_DATASET: DatasetView = {
  dataset_id: "ds-solubility",
  name: "solubility.csv",
  source_filename: "solubility.csv",
  size_bytes: 2048,
  shape: [8, 4],
  columns: ["smiles", "molwt", "logp", "solubility"],
  target: "solubility",
  task: "regression",
  n_features: 3,
  feature_names: ["molwt", "logp"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

function columnPayload(
  column: string,
  values: (string | number | null)[],
  overrides: Partial<ColumnValues> = {},
): ColumnValues {
  return {
    column,
    dtype: "float64",
    n_rows: values.length,
    returned: values.length,
    truncated: false,
    values,
    ...overrides,
  };
}

const PULLED = [2.4, 2.9, 3.3, 3.7, 4.1, 4.4, 4.9, 5.2];

/** The bridge option's template fill (the machine dataset name and
 *  counts ride the dictionary's three-slot template). */
const EN_OPTION = fmtN(en.vizVariables.bridgeDatasetOptionTemplate, [
  "solubility.csv",
  "8",
  "4",
]);
const FA_OPTION = fmtN(fa.vizVariables.bridgeDatasetOptionTemplate, [
  "solubility.csv",
  "8",
  "4",
]);

beforeEach(() => {
  vi.clearAllMocks();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  artifactsMocks.list.mockReset().mockResolvedValue([]);
  artifactsMocks.view.mockReset();
  artifactsMocks.delete.mockReset();
  artifactsMocks.download.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [VIZ_DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(VIZ_DATASET);
  datasetsMocks.column.mockReset();
  vizMocks.stat.mockReset();
  vizMocks.interactive.mockReset();
  vizMocks.exportTable.mockReset();
  vizMocks.report.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Select the bridge dataset and its column the way a user does. */
async function driveBridgeSelection(): Promise<void> {
  await waitFor(() => {
    expect(
      screen.getByRole("option", { name: /solubility\.csv · 8 rows · 4 columns/ }),
    ).toBeInTheDocument();
  });
  await userEvent.selectOptions(
    screen.getByLabelText(en.vizVariables.bridgeDatasetAriaLabel),
    "ds-solubility",
  );
  await waitFor(() => {
    expect(
      screen.getByLabelText(en.vizVariables.bridgeColumnAriaLabel),
    ).toBeInTheDocument();
  });
  await userEvent.selectOptions(
    screen.getByLabelText(en.vizVariables.bridgeColumnAriaLabel),
    "logp",
  );
}

describe("the Visualization page-body's Variables stage lane under the live locale (phase 6 r559)", () => {
  it("renders the stat configuration chrome from the dictionary with the machine kind vocabulary", async () => {
    await renderAtStage("Variables");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the configuration card's title and description ride the
    // dictionary (the English values are the pre-flight literals)
    expect(screen.getByText(en.vizVariables.configTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.vizVariables.configDescription),
    ).toBeInTheDocument();
    // the kind buttons stay the machine StatRequest vocabulary
    for (const kind of [
      "box",
      "histogram",
      "ecdf",
      "regression",
      "clustermap",
      "pairgrid",
    ]) {
      expect(screen.getByRole("button", { name: kind })).toBeInTheDocument();
    }
    // the default kind's §6.4 note rides the dictionary
    expect(
      screen.getByText(en.vizVariables.statKindNoteHistogram),
    ).toBeInTheDocument();

    // the scalar labels ride the dictionary with their machine values
    const scalars: readonly [string, string][] = [
      [en.vizVariables.statBinsLabel, "auto"],
      [en.vizVariables.statWhisLabel, "1.5"],
      [en.vizVariables.statBootLabel, "200"],
      [en.vizVariables.statSeedLabel, "0"],
      [en.vizVariables.statColorLabel, ""],
    ];
    for (const [label, value] of scalars) {
      // the bins label wraps its explanation INSIDE the <label> (and the
      // SuggestedValueInput labels carry their explanation inside too) —
      // the regex form matches the label's leading text
      expect(
        screen.getByLabelText(
          new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!:)`),
        ),
      ).toHaveValue(value);
    }
    // the schema-anchored explanations ride the dictionary; the
    // shared component's own machine tails stay machine
    const whisExplanation = screen.getByText(en.vizVariables.statWhisExplanation, {
      exact: false,
    });
    expect(whisExplanation).toHaveTextContent("maximum 10");
    expect(whisExplanation).toHaveTextContent("default 1.5");
    expect(
      screen.getByText(en.vizVariables.statBootExplanation, { exact: false }),
    ).toHaveTextContent("valid range 0–2000");
    expect(
      screen.getByText(en.vizVariables.statSeedExplanation, { exact: false }),
    ).toHaveTextContent("default 0");
    for (const explanation of [
      en.vizVariables.statBinsExplanation,
      en.vizVariables.statColorExplanation,
    ]) {
      expect(screen.getByText(explanation)).toBeInTheDocument();
    }
    // the figure format buttons stay machine (the route's own tokens)
    expect(screen.getByRole("button", { name: "PNG" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SVG" })).toBeInTheDocument();

    // the bridge card rides the dictionary: title, description, the
    // aria labels, the empty options, and the three-slot option
    // template over the machine dataset name and counts
    expect(screen.getByText(en.vizVariables.bridgeTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.vizVariables.bridgeDescription),
    ).toBeInTheDocument();
    const bridgeSelect = screen.getByLabelText(
      en.vizVariables.bridgeDatasetAriaLabel,
    );
    expect(
      within(bridgeSelect).getByText(en.vizVariables.bridgeDatasetEmptyOption),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: EN_OPTION }),
    ).toBeInTheDocument();
    // the cap note rides the dictionary; the pull stays honestly
    // disarmed without a selection
    expect(
      screen.getByText(en.vizVariables.bridgeCapNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizVariables.bridgePullButton }),
    ).toBeDisabled();
    expect(datasetsMocks.column).not.toHaveBeenCalled();
  });

  it("drives the kind click: the §6.4 note swaps through the dictionary", async () => {
    await renderAtStage("Variables");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the machine kind button stays the click target (the chart kind
    // vocabulary is never localized) and the note follows the state
    await userEvent.click(screen.getByRole("button", { name: "ecdf" }));
    expect(
      screen.getByText(en.vizVariables.statKindNoteEcdf),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.vizVariables.statKindNoteHistogram),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "pairgrid" }));
    expect(
      screen.getByText(en.vizVariables.statKindNotePairgrid),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.vizVariables.statKindNoteEcdf),
    ).not.toBeInTheDocument();
  });

  it("renders the interactive, table and report branches through the dictionary", async () => {
    // the family chips ride the neighbor Choose Visualization stage
    // (their English literals are byte-stable through their own later
    // lane); the configuration bodies ride THIS lane
    await renderAtStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", { name: /Interactive figure \(traces \/ express/ }),
    );
    await gotoStage("Variables");

    // the interactive source pair + the traces field label
    expect(
      screen.getByRole("button", { name: en.vizVariables.interactiveTracesOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizVariables.interactiveExpressOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.vizVariables.interactiveTracesFieldLabel),
    ).toBeInTheDocument();

    // the express branch: the dataset label with the empty option and
    // the machine dataset option, the machine express kind buttons,
    // the column labels, the four title labels with their machine
    // defaults, the template select with machine tokens, and the
    // x/y log toggles
    await userEvent.click(
      screen.getByRole("button", { name: en.vizVariables.interactiveExpressOption }),
    );
    const expressSelect = screen.getByLabelText(en.vizVariables.expressDatasetLabel);
    expect(
      within(expressSelect).getByText(en.vizVariables.expressDatasetEmptyOption),
    ).toBeInTheDocument();
    expect(within(expressSelect).getByText("solubility.csv")).toBeInTheDocument();
    for (const kind of ["scatter", "line", "bar", "histogram"]) {
      expect(screen.getByRole("button", { name: kind })).toBeInTheDocument();
    }
    const titles: readonly [string, string][] = [
      [en.vizVariables.interactiveHtmlTitleLabel, "PharmaML interactive figure"],
      [en.vizVariables.interactiveLayoutTitleLabel, "Study 42"],
      [en.vizVariables.interactiveXTitleLabel, "dose"],
      [en.vizVariables.interactiveYTitleLabel, "response"],
    ];
    for (const [label, value] of titles) {
      expect(screen.getByLabelText(label)).toHaveValue(value);
    }
    for (const label of [
      en.vizVariables.expressXColumnLabel,
      en.vizVariables.expressYColumnLabel,
      en.vizVariables.expressColorColumnLabel,
      en.vizVariables.interactiveTemplateLabel,
      en.vizVariables.interactiveXLogLabel,
      en.vizVariables.interactiveYLogLabel,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    const templateSelect = screen.getByLabelText(
      en.vizVariables.interactiveTemplateLabel,
    );
    for (const token of ["plotly", "plotly_white", "ggplot2", "seaborn"]) {
      expect(within(templateSelect).getByText(token)).toBeInTheDocument();
    }

    // the table branch: the filename label with its machine default
    // and the six machine format tokens
    await gotoStage("Choose Visualization");
    await userEvent.click(screen.getByRole("button", { name: /Table export/ }));
    await gotoStage("Variables");
    expect(
      screen.getByLabelText(en.vizVariables.tableFilenameLabel),
    ).toHaveValue("visualization-table");
    for (const format of ["csv", "tsv", "xlsx", "md", "json", "html"]) {
      expect(screen.getByRole("button", { name: format })).toBeInTheDocument();
    }

    // the report branch: the title/subtitle labels with the machine
    // defaults, the theme template over the catalog's own machine
    // themes, the three section toggles, and the two mode labels
    await gotoStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", { name: /HTML report \(managed job\)/ }),
    );
    await gotoStage("Variables");
    expect(
      screen.getByLabelText(en.vizVariables.reportTitleLabel),
    ).toHaveValue("PharmaML results");
    expect(
      screen.getByLabelText(en.vizVariables.reportSubtitleLabel),
    ).toHaveValue("");
    expect(
      screen.getByText(fmt(en.vizVariables.reportThemeLabelTemplate, "auto / light")),
    ).toBeInTheDocument();
    // a click drive: the stat-figure section toggles on (the
    // variant flips — the state is real)
    const statToggle = screen.getByRole("button", {
      name: en.vizVariables.reportStatToggle,
    });
    await userEvent.click(statToggle);
    expect(statToggle).toHaveClass("bg-[var(--color-primary)]");
    expect(
      screen.getByRole("button", { name: en.vizVariables.reportMetricsToggle }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizVariables.reportTablesToggle }),
    ).toBeInTheDocument();
    // the mode pair rides the dictionary; job/sync stay machine keys
    expect(
      screen.getByRole("button", { name: en.vizVariables.reportModeJobLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizVariables.reportModeSyncLabel }),
    ).toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the column pull runs (the request pin)", async () => {
    datasetsMocks.column.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage("Variables");
    await driveBridgeSelection();
    const pull = screen.getByRole("button", {
      name: en.vizVariables.bridgePullButton,
    });

    await userEvent.click(pull);
    // the busy label rides the dictionary and the action disarms
    expect(
      screen.getByText(en.vizVariables.bridgePullingLabel),
    ).toBeInTheDocument();
    expect(pull).toBeDisabled();
    // the pull rides the SAME bounded column() lane the other
    // workspaces' bridges ride — the request pin
    await waitFor(() => {
      expect(datasetsMocks.column).toHaveBeenCalledWith("ds-solubility", "logp");
    });
  });

  it("renders the truncated pull's machine note verbatim and fills the values lane", async () => {
    datasetsMocks.column.mockResolvedValue(
      columnPayload("logp", PULLED, {
        n_rows: 640,
        returned: 8,
        truncated: true,
      }),
    );
    await renderAtStage("Variables");
    await driveBridgeSelection();
    await userEvent.click(
      screen.getByRole("button", { name: en.vizVariables.bridgePullButton }),
    );

    // the handler-composed note stays machine verbatim (the bounded
    // view never masquerades as the whole column)
    expect(
      await screen.findByText(
        /the column bridge is bounded at 500 rows .* the dataset's 640 rows/,
      ),
    ).toBeInTheDocument();
    // the pulled values fill the select-source stage's values
    // textarea verbatim (one code path, two entry points)
    await gotoStage("Select Dataset/Analysis Result");
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText(/one value per line/),
      ).toHaveValue(PULLED.map((value) => String(value)).join("\n"));
    });
  });

  it("renders the honest empty state when the registry holds no datasets", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    await renderAtStage("Variables");
    expect(
      await screen.findByText(en.vizVariables.bridgeEmptyState),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizVariables.bridgePullButton }),
    ).toBeDisabled();
    expect(datasetsMocks.column).not.toHaveBeenCalled();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    datasetsMocks.column.mockResolvedValue(
      columnPayload("logp", PULLED, {
        n_rows: 640,
        returned: 8,
        truncated: true,
      }),
    );
    await renderAtStage("Variables");
    await driveBridgeSelection();
    await userEvent.click(
      screen.getByRole("button", { name: en.vizVariables.bridgePullButton }),
    );
    expect(
      await screen.findByText(
        /the column bridge is bounded at 500 rows .* the dataset's 640 rows/,
      ),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stat configuration chrome follows the live locale
    expect(screen.getByText(fa.vizVariables.configTitle)).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizVariables.configDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizVariables.statKindNoteHistogram),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        new RegExp(
          `^${fa.vizVariables.statBinsLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!:)`,
        ),
      ),
    ).toHaveValue("auto");
    expect(
      screen.getByLabelText(
        new RegExp(
          `^${fa.vizVariables.statWhisLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!:)`,
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizVariables.statWhisExplanation, { exact: false }),
    ).toBeInTheDocument();
    // the bridge chrome follows
    expect(screen.getByText(fa.vizVariables.bridgeTitle)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.vizVariables.bridgeDatasetAriaLabel),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.vizVariables.bridgeCapNote)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.vizVariables.bridgePullButton }),
    ).toBeInTheDocument();

    // every VALUE stays machine: the kind vocabulary, the PNG/SVG
    // pair, the option's template fill, and the truncated-pull note
    // survive the switch
    expect(screen.getByRole("button", { name: "box" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "clustermap" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PNG" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SVG" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: FA_OPTION }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the column bridge is bounded at 500 rows/),
    ).toBeInTheDocument();

    // the English chrome is gone
    expect(
      screen.queryByText(en.vizVariables.configTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.vizVariables.statBinsLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.vizVariables.bridgePullButton }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the note swap and the bridge busy label", async () => {
    datasetsMocks.column.mockImplementation(() => new Promise(() => undefined));
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage-nav drive rides the shell's own Persian stage label
    await renderAtStage(fa.stageVocabulary.visualization.variables.label);

    // the configuration chrome rides the Persian
    expect(screen.getByText(fa.vizVariables.configTitle)).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizVariables.configDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizVariables.statKindNoteHistogram),
    ).toBeInTheDocument();

    // the machine kind button click under the Persian chrome — the
    // note swaps to the Persian dictionary value
    await userEvent.click(screen.getByRole("button", { name: "ecdf" }));
    expect(
      screen.getByText(fa.vizVariables.statKindNoteEcdf),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(fa.vizVariables.statKindNoteHistogram),
    ).not.toBeInTheDocument();

    // the bridge drive under the Persian chrome: the aria labels,
    // the machine option fill, the busy label, and the request pin
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: FA_OPTION }),
      ).toBeInTheDocument();
    });
    await userEvent.selectOptions(
      screen.getByLabelText(fa.vizVariables.bridgeDatasetAriaLabel),
      "ds-solubility",
    );
    await waitFor(() => {
      expect(
        screen.getByLabelText(fa.vizVariables.bridgeColumnAriaLabel),
      ).toBeInTheDocument();
    });
    // the column options stay the backend's own column names
    expect(
      within(
        screen.getByLabelText(fa.vizVariables.bridgeColumnAriaLabel),
      ).getByText("logp"),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText(fa.vizVariables.bridgeColumnAriaLabel),
      "logp",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.vizVariables.bridgePullButton }),
    );
    // the busy label rides the Persian dictionary; the request pin
    // is the same bounded column() lane
    expect(
      screen.getByText(fa.vizVariables.bridgePullingLabel),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(datasetsMocks.column).toHaveBeenCalledWith("ds-solubility", "logp");
    });
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.vizVariables.configTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.vizVariables.bridgePullButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r559 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.vizVariables).sort()).toEqual(
      Object.keys(en.vizVariables).sort(),
    );
    expect(Object.keys(en.vizVariables)).toHaveLength(67);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.vizVariables.configTitle).toBe("The configuration");
    expect(en.vizVariables.statBinsLabel).toBe("bins (auto or int)");
    expect(en.vizVariables.statBinsExplanation).toBe(
      'Histogram bin count — an integer fixes the width; "auto" uses numpy\'s max(Freedman–Diaconis, Sturges) rule.',
    );
    expect(en.vizVariables.statWhisLabel).toBe("whis (whisker span)");
    expect(en.vizVariables.statKindNoteBox).toBe(
      "Tukey five-number summary of one variable — median, hinges and whisker fences at q1/q3 ± whis·IQR; points beyond the fences are the outliers.",
    );
    expect(en.vizVariables.interactiveTracesOption).toBe(
      "pasted traces (scatter / bar / heatmap)",
    );
    expect(en.vizVariables.reportThemeLabelTemplate).toBe("theme ({0})");
    expect(en.vizVariables.reportModeJobLabel).toBe("Managed job (default)");
    expect(en.vizVariables.reportModeSyncLabel).toBe("Synchronous");
    expect(en.vizVariables.bridgeTitle).toBe("Registered dataset column bridge");
    expect(en.vizVariables.bridgeDatasetOptionTemplate).toBe(
      "{0} · {1} rows · {2} columns",
    );
    expect(en.vizVariables.bridgePullButton).toBe("Pull column");
    expect(en.vizVariables.bridgePullingLabel).toBe("Pulling column…");
    // part33 Phase 3.1 (VIZ-01): the aligned pair + matrix lanes' own
    // labels (one honest busy text per lane — never three identical ones)
    expect(en.vizVariables.bridgePairPullButton).toBe("Pull aligned x/y");
    expect(en.vizVariables.bridgePairPullingLabel).toBe(
      "Pulling aligned x/y…",
    );
    expect(en.vizVariables.bridgeMatrixPullButton).toBe(
      "Pull aligned matrix",
    );
    expect(en.vizVariables.bridgeMatrixPullingLabel).toBe(
      "Pulling aligned matrix…",
    );
    // part33 Phase 3.2 — the validation diagnostics disclosure's own
    // chrome (the lane/status/raw labels; the message itself stays
    // machine — the route's/engine's own words verbatim)
    expect(en.vizVariables.validationDiagnosticsSummary).toBe(
      "Validation diagnostics — the raw refusal detail",
    );
    expect(en.vizVariables.validationDiagnosticsLane).toBe("Blamed lane");
    expect(en.vizVariables.validationDiagnosticsStatus).toBe("HTTP status");
    expect(en.vizVariables.validationDiagnosticsRaw).toBe("Raw detail");
    expect(en.vizVariables.bridgeEmptyState).toBe(
      "No datasets registered yet — import one in the Datasets workspace to plot its columns.",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian
    // prose (the request keys, the chart kind vocabulary, the route
    // names, the numeric bounds)
    for (const [value, token] of [
      [fa.vizVariables.statBinsExplanation, "bins"],
      [fa.vizVariables.statBinsExplanation, "auto"],
      [fa.vizVariables.statBinsExplanation, "numpy"],
      [fa.vizVariables.statBinsExplanation, "Freedman–Diaconis"],
      [fa.vizVariables.statBinsExplanation, "Sturges"],
      [fa.vizVariables.statWhisExplanation, "whis"],
      [fa.vizVariables.statWhisExplanation, "IQR"],
      [fa.vizVariables.statBootExplanation, "n_boot"],
      [fa.vizVariables.statKindNoteBox, "q1/q3"],
      [fa.vizVariables.statKindNoteBox, "whis·IQR"],
      [fa.vizVariables.statKindNoteClustermap, "heatmap"],
      [fa.vizVariables.interactiveTracesFieldLabel, "JSON"],
      [fa.vizVariables.interactiveTracesFieldLabel, "hovertext"],
      [fa.vizVariables.bridgeDescription, "column()"],
      [fa.vizVariables.bridgeDescription, "VIZ-1"],
      [fa.vizVariables.bridgeDescription, "422"],
      [fa.vizVariables.bridgeCapNote, "500"],
      [fa.vizVariables.bridgeEmptyState, "Datasets"],
    ] as const) {
      expect(value).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.vizVariables)) {
      expect(
        fa.vizVariables[key as keyof typeof fa.vizVariables],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.vizVariables.bridgePullingLabel).toBe("در حالِ کشیدنِ ستون…");
  });
});
