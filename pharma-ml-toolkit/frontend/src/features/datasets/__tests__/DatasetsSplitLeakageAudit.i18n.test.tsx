import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  DatasetSplitResponse,
  DatasetView,
  FramePreview,
} from "@/services/datasets/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r541 — the Split / Leakage Audit stage lane, the
 * thirty-rounds firing continuing) — the stage's own chrome rides the
 * live locale through the ``datasetsSplitLeakageAudit`` branch: the
 * strategy label with the scaffold/group-conditional column labels
 * and the auto-detect option, the three SuggestedValueInput labels
 * with their schema-anchored explanations, the stratify toggle with
 * its legacy-lane suffix, the run pair with its busy label, the
 * group-required pointer, the pre-run empty state, the side cards'
 * rows/groups templates, the diagnostics title with its balance
 * suffix, and the group-census verdict pair (the honest zero-shared
 * lead with its two strategy-carrying suffixes and the counted
 * leakage verdict) — while every VALUE stays machine: the strategy
 * option tokens (auto, random, stratified, scaffold, group,
 * kennard_stone, temporal), the column names, the side names
 * (train/test), the strategy=/stratified=/seed= echoes, the counts
 * and the target-balance chips, and the diagnostics aria/empty hints —
 * so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r541): the dictionary branch and
 * the page ride were landed by the concurrent authoring session
 * (flight 63); this twin is the lane's verification layer — the
 * missing half of the r541 completion, authored afterwards. The
 * English values are byte-identical to the stage's pre-flight
 * literals; the Persian is a real translation under the flight-1
 * rules (scaffold, kennard_stone, temporal, Bemis–Murcko, and ML
 * stay Latin inside the Persian prose). Services are mocked at the
 * network boundary only; the page, its state machines, and the DOM
 * are the real ones.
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

const FRAME: FramePreview = {
  columns: ["smiles", "solubility"],
  dtypes: { smiles: "object", solubility: "float64" },
  n_rows: 128,
  returned: 10,
  rows: [["CCO", -1.2], ["CCC", -0.4]],
};

/** The backend's own split answers (the machine payloads). The
 *  legacy auto lane: no strategy, the stratified echo, and the
 *  target-balance chips the diagnostics suffix rides on. */
const AUTO_REPORT: DatasetSplitResponse = {
  target: "solubility",
  stratified: true,
  random_state: 42,
  strategy: null,
  smiles_column: null,
  group_column: null,
  group_census: null,
  sides: {
    train: {
      rows: 102,
      columns: ["smiles", "solubility"],
      target_balance: { high: 51, low: 51 },
      preview: FRAME,
    },
    test: {
      rows: 26,
      columns: ["smiles", "solubility"],
      target_balance: { high: 13, low: 13 },
      preview: FRAME,
    },
  },
  n_rows: 128,
};

/** The scaffold lane's answer: the smiles column echo, the per-side
 *  cohort census, and the honest zero-shared verdict. */
const SCAFFOLD_REPORT: DatasetSplitResponse = {
  target: "solubility",
  stratified: false,
  random_state: 42,
  strategy: "scaffold",
  smiles_column: "smiles",
  group_column: null,
  group_census: {
    sides: {
      train: { n_groups: 5, top_groups: [["c1ccccc1", 40]] },
      test: { n_groups: 2, top_groups: [["c1ccnccc1", 10]] },
    },
    shared_groups: [],
  },
  sides: {
    train: { rows: 96, columns: ["smiles", "solubility"], preview: FRAME },
    test: { rows: 32, columns: ["smiles", "solubility"], preview: FRAME },
  },
  n_rows: 128,
};

/** The group lane's answer: the group column echo and the cohorts
 *  kept whole over the picked column. */
const GROUP_REPORT: DatasetSplitResponse = {
  target: "solubility",
  stratified: false,
  random_state: 42,
  strategy: "group",
  smiles_column: null,
  group_column: "smiles",
  group_census: {
    sides: {
      train: { n_groups: 7, top_groups: [["cohort-a", 12]] },
      test: { n_groups: 3, top_groups: [["cohort-a", 4]] },
    },
    shared_groups: [],
  },
  sides: {
    train: { rows: 96, columns: ["smiles", "solubility"], preview: FRAME },
    test: { rows: 32, columns: ["smiles", "solubility"], preview: FRAME },
  },
  n_rows: 128,
};

beforeEach(() => {
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
  datasetsMocks.profile.mockReset();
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

/** Select the dataset the way a user does: the registry row. */
async function selectTheDataset(): Promise<void> {
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  datasetsMocks.preview.mockResolvedValue(FRAME);
  await renderAtStage("Inspect");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText("solubility.csv"));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
}

describe("the Split / Leakage Audit stage lane under the live locale (phase 6 r541)", () => {
  it("renders the split chrome from the dictionary with the disabled idle state", async () => {
    await renderAtStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    const strategySelect = screen.getByLabelText(
      en.datasetsSplitLeakageAudit.strategyLabel,
    );
    expect(strategySelect).toHaveValue("auto");
    // the strategy option tokens stay machine (the backend's own
    // SplitStrategy vocabulary, never localized)
    for (const token of [
      "auto (stratify toggle)",
      "random",
      "stratified",
      "scaffold",
      "group",
      "kennard_stone",
      "temporal",
    ]) {
      expect(within(strategySelect).getByText(token)).toBeInTheDocument();
    }
    // the three SuggestedValueInput labels ride the dictionary with
    // their machine defaults
    expect(
      screen.getByLabelText(en.datasetsSplitLeakageAudit.testSizeLabel),
    ).toHaveValue("0.2");
    expect(
      screen.getByLabelText(en.datasetsSplitLeakageAudit.valSizeLabel),
    ).toHaveValue("");
    expect(
      screen.getByLabelText(en.datasetsSplitLeakageAudit.randomSeedLabel),
    ).toHaveValue("42");
    // the schema-anchored explanations ride the dictionary (the
    // appended "default" tails stay machine)
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.testSizeExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.valSizeExplanation),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.randomSeedExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the stratify toggle rides the dictionary (enabled in the auto
    // lane, checked by default)
    const stratify = screen.getByLabelText(
      en.datasetsSplitLeakageAudit.stratifyCheck,
    );
    expect(stratify).toBeEnabled();
    expect(stratify).toBeChecked();
    // no dataset selected — the run stays honestly disabled
    const button = screen.getByRole("button", {
      name: en.datasetsSplitLeakageAudit.splitButton,
    });
    expect(button).toBeDisabled();
    // the pre-run empty state rides the dictionary
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.emptyState),
    ).toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(datasetsMocks.split).not.toHaveBeenCalled();
  });

  it("drives the legacy auto split: the machine report renders under the dictionary templates", async () => {
    datasetsMocks.split.mockResolvedValueOnce(AUTO_REPORT);
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    const button = screen.getByRole("button", {
      name: en.datasetsSplitLeakageAudit.splitButton,
    });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    await userEvent.click(button);
    // the request rides the backend's own SplitRequest shape — the
    // auto lane sends no strategy
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith("ds-1", {
        target: null,
        test_size: 0.2,
        val_size: null,
        stratify: true,
        random_state: 42,
        mode: "sync",
      });
    });

    // every VALUE stays machine: the side names and the rows
    // templates' counts render verbatim
    expect(await screen.findByText("train")).toBeInTheDocument();
    expect(screen.getByText("test")).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.datasetsSplitLeakageAudit.sideRowsTemplate, "102")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.datasetsSplitLeakageAudit.sideRowsTemplate, "26")),
    ).toBeInTheDocument();
    // the target-balance chips ride the machine labels and counts
    expect(screen.getByText("high: 51")).toBeInTheDocument();
    expect(screen.getByText("low: 13")).toBeInTheDocument();
    // the echo line stays machine (stratified= / seed=) — one per
    // side card, verbatim
    expect(screen.getAllByText("stratified=true · seed=42")).toHaveLength(2);
    // the empty state is gone — the report replaced it
    expect(
      screen.queryByText(en.datasetsSplitLeakageAudit.emptyState),
    ).not.toBeInTheDocument();

    // the diagnostics title rides the dictionary; the balance suffix
    // rides it too (the report carries target balance → grouped traces)
    expect(
      screen.getByText(
        `${en.datasetsSplitLeakageAudit.diagnosticsTitle}${en.datasetsSplitLeakageAudit.diagnosticsBalanceSuffix}`,
      ),
    ).toBeInTheDocument();
    // the chart's aria label stays machine verbatim
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the split's side sizes in rows: train, test",
        ),
    ).toHaveLength(1);
  });

  it("drives the scaffold strategy: the SMILES column select, the census suffixes, and the verdict pair", async () => {
    datasetsMocks.split
      .mockResolvedValueOnce(SCAFFOLD_REPORT)
      .mockResolvedValueOnce({
        ...SCAFFOLD_REPORT,
        group_census: {
          sides: {
            train: { n_groups: 5, top_groups: [["c1ccccc1", 40]] },
            test: { n_groups: 2, top_groups: [["c1ccnccc1", 10]] },
          },
          shared_groups: ["c1ccccc1", "c1ccnccc1"],
        },
      });
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    const strategySelect = screen.getByLabelText(
      en.datasetsSplitLeakageAudit.strategyLabel,
    );

    // auto → scaffold: the SMILES column select appears
    await userEvent.selectOptions(strategySelect, "scaffold");
    const smilesSelect = screen.getAllByLabelText(
      en.datasetsSplitLeakageAudit.smilesColumnLabel,
    );
    expect(smilesSelect).toHaveLength(1);
    expect(smilesSelect[0] ?? null).toHaveValue(""); // the auto-detect default
    // the auto-detect option rides the dictionary; the column
    // options stay machine
    expect(
      within(smilesSelect[0]!).getByText(
        en.datasetsSplitLeakageAudit.smilesAutoDetect,
      ),
    ).toBeInTheDocument();
    expect(within(smilesSelect[0]!).getByText("smiles")).toBeInTheDocument();
    expect(
      within(smilesSelect[0]!).getByText("solubility"),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    );
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          strategy: "scaffold",
          test_size: 0.2,
          random_state: 42,
          mode: "sync",
        }),
      );
    });
    // the auto-detect lane sends no explicit smiles_column
    expect(
      (datasetsMocks.split.mock.calls[0]![1] as Record<string, unknown>)
        .smiles_column,
    ).toBeUndefined();

    // the per-side group counts ride the dictionary suffix template
    // with the machine counts
    expect(
      await screen.findByText(
        fmt(en.datasetsSplitLeakageAudit.sideGroupsSuffixTemplate, "5"),
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.datasetsSplitLeakageAudit.sideGroupsSuffixTemplate, "2"),
        { exact: false },
      ),
    ).toBeInTheDocument();
    // the echo line stays machine (strategy= / seed=) — one per
    // side card, verbatim
    expect(screen.getAllByText("strategy=scaffold · seed=42")).toHaveLength(2);
    // the honest zero-shared verdict with the scaffold suffix (the
    // Bemis–Murcko token stays Latin inside the localized prose)
    expect(
      screen.getByText(
        `${en.datasetsSplitLeakageAudit.sharedGroupsZeroLead}${fmt(
          en.datasetsSplitLeakageAudit.scaffoldHoldoutSuffixTemplate,
          "smiles",
        )}.`,
      ),
    ).toBeInTheDocument();

    // the second run leaks: the counted verdict replaces the honest
    // lead — the leakage template rides the dictionary, the count
    // stays machine
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    );
    expect(
      await screen.findByText(
        fmt(en.datasetsSplitLeakageAudit.sharedGroupsLeakTemplate, "2"),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/the honest holdout/)).not.toBeInTheDocument();
  });

  it("keeps the group strategy gated until a column is picked, then renders the cohorts-whole verdict", async () => {
    datasetsMocks.split.mockResolvedValueOnce(GROUP_REPORT);
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    const strategySelect = screen.getByLabelText(
      en.datasetsSplitLeakageAudit.strategyLabel,
    );

    // auto → group: the stratify toggle disarms and carries the
    // legacy-lane suffix from the dictionary
    await userEvent.selectOptions(strategySelect, "group");
    expect(
      screen.getByLabelText(
        `${en.datasetsSplitLeakageAudit.stratifyCheck}${en.datasetsSplitLeakageAudit.stratifyLegacySuffix}`,
      ),
    ).toBeDisabled();
    // the group column select appears; its empty option stays machine
    const groupSelect = screen.getByLabelText(
      en.datasetsSplitLeakageAudit.groupColumnLabel,
    );
    expect(within(groupSelect).getByText("select…")).toBeInTheDocument();
    // the run stays gated and the required note rides the dictionary
    const run = screen.getByRole("button", {
      name: en.datasetsSplitLeakageAudit.splitButton,
    });
    expect(run).toBeDisabled();
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.groupColumnRequiredNote),
    ).toBeInTheDocument();

    await userEvent.selectOptions(groupSelect, "smiles");
    await waitFor(() => {
      expect(run).toBeEnabled();
    });
    await userEvent.click(run);
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith("ds-1", {
        target: null,
        test_size: 0.2,
        val_size: null,
        stratify: true,
        random_state: 42,
        mode: "sync",
        strategy: "group",
        group_column: "smiles",
      });
    });

    // the honest verdict carries the group suffix (cohorts kept
    // whole over the picked column)
    expect(
      await screen.findByText(
        `${en.datasetsSplitLeakageAudit.sharedGroupsZeroLead}${fmt(
          en.datasetsSplitLeakageAudit.groupHoldoutSuffixTemplate,
          "smiles",
        )}.`,
      ),
    ).toBeInTheDocument();
    // the required note is gone once the column is picked
    expect(
      screen.queryByText(en.datasetsSplitLeakageAudit.groupColumnRequiredNote),
    ).not.toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the split runs", async () => {
    datasetsMocks.split.mockImplementation(
      () => new Promise(() => undefined),
    );
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    const button = screen.getByRole("button", {
      name: en.datasetsSplitLeakageAudit.splitButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsSplitLeakageAudit.splittingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no report yet — the machine payload has not landed
    expect(
      screen.queryByText(
        fmt(en.datasetsSplitLeakageAudit.sideRowsTemplate, "102"),
      ),
    ).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    datasetsMocks.split.mockRejectedValue(
      new Error("split failed: engine offline"),
    );
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: split failed: engine offline",
    );
    expect(
      screen.getByText("split failed: engine offline"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    datasetsMocks.split.mockResolvedValueOnce(AUTO_REPORT);
    await selectTheDataset();
    await gotoStage("Split / Leakage Audit");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmt(en.datasetsSplitLeakageAudit.sideRowsTemplate, "102"),
        ),
      ).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByLabelText(fa.datasetsSplitLeakageAudit.strategyLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsSplitLeakageAudit.testSizeLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsSplitLeakageAudit.valSizeLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsSplitLeakageAudit.randomSeedLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.datasetsSplitLeakageAudit.splitButton,
      }),
    ).toBeInTheDocument();
    // the strategy option tokens stay machine under the Persian chrome
    expect(
      within(
        screen.getByLabelText(fa.datasetsSplitLeakageAudit.strategyLabel),
      ).getByText("kennard_stone"),
    ).toBeInTheDocument();
    // the side rows template rides the Persian with the machine count
    expect(
      screen.getByText(fmt(fa.datasetsSplitLeakageAudit.sideRowsTemplate, "102")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.datasetsSplitLeakageAudit.sideRowsTemplate, "26")),
    ).toBeInTheDocument();
    // the diagnostics title and its balance suffix ride the Persian
    expect(
      screen.getByText(
        `${fa.datasetsSplitLeakageAudit.diagnosticsTitle}${fa.datasetsSplitLeakageAudit.diagnosticsBalanceSuffix}`,
      ),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByLabelText(en.datasetsSplitLeakageAudit.strategyLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        fmt(en.datasetsSplitLeakageAudit.sideRowsTemplate, "102"),
      ),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the side names, the echo lines
    // (one per side card), the balance chips, and the chart's aria
    // label survive the switch
    expect(screen.getByText("train")).toBeInTheDocument();
    expect(screen.getByText("test")).toBeInTheDocument();
    expect(screen.getAllByText("stratified=true · seed=42")).toHaveLength(2);
    expect(screen.getByText("high: 51")).toBeInTheDocument();
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the split's side sizes in rows: train, test",
        ),
    ).toHaveLength(1);
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the scaffold strategy, the verdict", async () => {
    datasetsMocks.split.mockResolvedValueOnce(SCAFFOLD_REPORT);
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets["split-leakage-audit"].label);

    // the pre-run empty state rides the Persian with the machine
    // tokens kept Latin inside the Persian prose
    const empty = screen.getByText(fa.datasetsSplitLeakageAudit.emptyState);
    for (const token of ["scaffold", "kennard_stone", "temporal", "Bemis–Murcko", "ML"]) {
      expect(empty).toHaveTextContent(token);
    }
    // the schema-anchored explanation rides the Persian (the machine
    // 0.2 / 80/20 convention stays Latin)
    expect(
      screen.getByText(fa.datasetsSplitLeakageAudit.testSizeExplanation, {
        exact: false,
      }),
    ).toHaveTextContent("0.2");
    expect(fa.datasetsSplitLeakageAudit.testSizeExplanation).toContain("80/20");

    // the scaffold drive under the Persian chrome
    const strategySelect = screen.getByLabelText(
      fa.datasetsSplitLeakageAudit.strategyLabel,
    );
    expect(within(strategySelect).getByText("kennard_stone")).toBeInTheDocument();
    await userEvent.selectOptions(strategySelect, "scaffold");
    const smilesSelect = screen.getByLabelText(
      fa.datasetsSplitLeakageAudit.smilesColumnLabel,
    );
    expect(smilesSelect).toHaveValue("");
    expect(
      within(smilesSelect).getByText(fa.datasetsSplitLeakageAudit.smilesAutoDetect),
    ).toBeInTheDocument();
    expect(within(smilesSelect).getByText("smiles")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", {
        name: fa.datasetsSplitLeakageAudit.splitButton,
      }),
    );
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({ strategy: "scaffold", mode: "sync" }),
      );
    });

    // the verdict pair rides the Persian templates with the machine
    // tokens kept Latin (Bemis–Murcko) and the column name machine
    expect(
      await screen.findByText(
        `${fa.datasetsSplitLeakageAudit.sharedGroupsZeroLead}${fmt(
          fa.datasetsSplitLeakageAudit.scaffoldHoldoutSuffixTemplate,
          "smiles",
        )}.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.datasetsSplitLeakageAudit.sideGroupsSuffixTemplate, "5"),
        { exact: false },
      ),
    ).toBeInTheDocument();
    // the machine payload rides verbatim under the Persian chrome
    expect(screen.getByText("train")).toBeInTheDocument();
    expect(screen.getByText("test")).toBeInTheDocument();
    expect(screen.getAllByText("strategy=scaffold · seed=42")).toHaveLength(2);
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsSplitLeakageAudit.emptyState),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.datasetsSplitLeakageAudit.splitButton,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the r541 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.datasetsSplitLeakageAudit).sort()).toEqual(
      Object.keys(en.datasetsSplitLeakageAudit).sort(),
    );
    expect(Object.keys(en.datasetsSplitLeakageAudit)).toHaveLength(24);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.datasetsSplitLeakageAudit.strategyLabel).toBe("strategy");
    expect(en.datasetsSplitLeakageAudit.splitButton).toBe("Run the split");
    expect(en.datasetsSplitLeakageAudit.splittingLabel).toBe("Splitting…");
    expect(en.datasetsSplitLeakageAudit.sideRowsTemplate).toBe("{0} rows");
    expect(en.datasetsSplitLeakageAudit.diagnosticsTitle).toBe(
      "The split diagnostics — side sizes in rows",
    );
    expect(en.datasetsSplitLeakageAudit.groupColumnRequiredNote).toBe(
      "The group strategy needs an explicit group column — group labels are never guessed.",
    );
    expect(en.datasetsSplitLeakageAudit.sharedGroupsLeakTemplate).toBe(
      "{0} shared groups across sides — a leakage verdict, not a warning.",
    );
    expect(en.datasetsSplitLeakageAudit.emptyState).toBe(
      "The backend's split engine reports each side's row count and target balance — the leakage-safe structure (a seeded holdout the ML workspace will train against). Pick a strategy for scaffold/group-honest sides: the scaffold lane holds Bemis–Murcko families whole, the group lane holds labeled cohorts whole, kennard_stone spreads the feature space, and temporal cuts in given order.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    for (const token of [
      "scaffold",
      "kennard_stone",
      "temporal",
      "Bemis–Murcko",
      "ML",
    ]) {
      expect(fa.datasetsSplitLeakageAudit.emptyState).toContain(token);
    }
    expect(fa.datasetsSplitLeakageAudit.testSizeExplanation).toContain("0.2");
    expect(fa.datasetsSplitLeakageAudit.testSizeExplanation).toContain("80/20");
    expect(fa.datasetsSplitLeakageAudit.smilesColumnLabel).toContain("SMILES");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsSplitLeakageAudit)) {
      expect(
        fa.datasetsSplitLeakageAudit[
          key as keyof typeof fa.datasetsSplitLeakageAudit
        ],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.datasetsSplitLeakageAudit.splittingLabel).toBe("در حالِ تقسیم…");
  });
});
