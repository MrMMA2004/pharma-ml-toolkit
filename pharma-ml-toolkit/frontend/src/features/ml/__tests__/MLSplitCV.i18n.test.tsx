import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 21 — the ML page-body's Split/CV configure
 * lane, the Machine Learning workspace continuing, the second round of
 * the four-rounds firing) — the lane rides the live locale through the
 * new ``mlSplitCV`` branch: the SuggestedValueInput labels and their
 * one-line explanations (CV folds, Random seed, Held-out size), the
 * tune toggle's label, the n_jobs policy note, the split-strategy
 * label with its none-option display, the conditional SMILES/group
 * column labels with their placeholder options, the group-required
 * note, and the closing policy note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; the strategy option NAMES and the n_jobs field label are
 * backend vocabulary and stay machine (page-local), and every VALUE —
 * the folds count, the seed, the held-out fraction, the strategy id,
 * the toggle state — stays machine. The machine tokens (n_jobs,
 * cv_mean, cv_std, TrainRequest, ml/splits, Bemis–Murcko) stay Latin
 * inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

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

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "split-fixture.csv",
  source_filename: "split-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 6, "1": 6 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  // the catalog fetch fires on the dataset selection (task-synced) —
  // the effect chains .then directly, so the mock must resolve
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Configure Split / CV stage with the fixture dataset
 * selected first (the row click at the Select Dataset stage drives
 * the selection exactly the way a user does). */
async function openSplitWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Configure Split \/ CV/ }),
  );
}

describe("the ML Split/CV lane under the live locale (phase 6 flight 21)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await openSplitWithSelection();

    // the SuggestedValueInput labels + explanations ride the branch
    // (the English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.mlSplitCV.cvFoldsLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/K-fold cross-validation refits the estimator k times/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlSplitCV.randomSeedLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/The RNG seed for the split and the estimator/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlSplitCV.tuneLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlSplitCV.nJobsNote)).toBeInTheDocument();
    expect(screen.getByText(en.mlSplitCV.policyNote)).toBeInTheDocument();

    // the machine knobs stand at their defaults (the payload the
    // route will receive, never localized)
    expect(screen.getByLabelText("CV folds")).toHaveValue("5");
    expect(screen.getByLabelText("Random seed")).toHaveValue("42");
    const strategy = screen.getByLabelText("split strategy") as HTMLSelectElement;
    expect(strategy).toHaveValue("none");

    // the none-option display rides the branch; the strategy option
    // NAMES are backend vocabulary and stay machine
    expect(
      screen.getByRole("option", { name: en.mlSplitCV.strategyNone }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "random" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "scaffold" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "temporal" })).toBeInTheDocument();

    // the held-out lane stays down under "none" (the conditional)
    expect(
      screen.queryByText(en.mlSplitCV.heldOutSizeLabel),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await openSplitWithSelection();

    // the English forms stand first
    expect(screen.getByText(en.mlSplitCV.cvFoldsLabel)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the labels and the notes re-render from the LIVE dictionary with
    // the canonical machine tokens staying Latin inside the Persian
    expect(
      screen.getByText(fa.mlSplitCV.cvFoldsLabel),
    ).toBeInTheDocument();
    const foldsExplanation = screen.getByText(/نمره‌های چینش‌های کنارگذاشته/);
    expect(foldsExplanation.textContent ?? "").toContain("cv_mean");
    expect(foldsExplanation.textContent ?? "").toContain("cv_std");
    const nJobsNote = screen.getByText(/کارگرهای موازی برای آموزش/);
    expect(nJobsNote.textContent ?? "").toContain("n_jobs");
    expect(nJobsNote.textContent ?? "").toContain("BLAS");
    const policyNote = screen.getByText(/واژه‌به‌واژه به پیکرِ TrainRequest/);
    expect(policyNote.textContent ?? "").toContain("TrainRequest");
    expect(policyNote.textContent ?? "").toContain("ml/splits");
    expect(policyNote.textContent ?? "").toContain("Bemis–Murcko");
    expect(
      screen.queryByText(en.mlSplitCV.policyNote),
    ).not.toBeInTheDocument();

    // the n_jobs field label stays machine (backend vocabulary,
    // page-local — never dictionary chrome)
    expect(screen.getByLabelText("n_jobs")).toBeInTheDocument();

    // the machine VALUES survive the switch
    expect(screen.getByLabelText(fa.mlSplitCV.cvFoldsLabel)).toHaveValue("5");
    expect(
      screen.getByLabelText(fa.mlSplitCV.randomSeedLabel),
    ).toHaveValue("42");
    const strategy = screen.getByLabelText(
      fa.mlSplitCV.splitStrategyLabel,
    ) as HTMLSelectElement;
    expect(strategy).toHaveValue("none");
    expect(
      screen.getByRole("option", { name: "random" }),
    ).toBeInTheDocument();
  });

  it("the tune toggle's VALUE stays machine: the click flips the state under both locales", async () => {
    await openSplitWithSelection();

    // the machine flip under the English branch (the shipped default)
    const box = screen.getByRole("checkbox");
    expect((box as HTMLInputElement).checked).toBe(true);
    await userEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(false);

    // the runtime switch — the VALUE is locale-independent chrome
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianBox = screen.getByRole("checkbox");
    expect((persianBox as HTMLInputElement).checked).toBe(false);
    await userEvent.click(persianBox);
    expect((persianBox as HTMLInputElement).checked).toBe(true);
  });

  it("the conditional strategy lanes: the SMILES/group column labels and the required note ride the branch", async () => {
    await openSplitWithSelection();

    // scaffold: the SMILES column lane appears with the auto-detect
    // placeholder riding the branch
    const strategy = screen.getByLabelText("split strategy");
    await userEvent.selectOptions(strategy, "scaffold");
    expect(
      screen.getByLabelText(en.mlSplitCV.smilesColumnLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlSplitCV.smilesAutoDetect }),
    ).toBeInTheDocument();

    // group: the group column lane appears with the select… placeholder
    // and the required note rides the branch
    await userEvent.selectOptions(strategy, "group");
    expect(
      screen.getByLabelText(en.mlSplitCV.groupColumnLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlSplitCV.groupColumnSelect }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlSplitCV.groupColumnRequiredNote),
    ).toBeInTheDocument();

    // the held-out size lane appears on a strategy-aware lane
    expect(screen.getByText(en.mlSplitCV.heldOutSizeLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/The held-out fraction used once for the final unbiased estimate/),
    ).toBeInTheDocument();

    // the runtime switch — the conditional labels and the required
    // note follow with the option ids staying machine
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByText(fa.mlSplitCV.groupColumnRequiredNote),
    ).toBeInTheDocument();
    // the dataset's own column names stay machine inside the select
    const groupSelect = screen.getByLabelText(
      fa.mlSplitCV.groupColumnLabel,
    ) as HTMLSelectElement;
    expect(
      within(groupSelect).getByRole("option", { name: "grp" }),
    ).toBeInTheDocument();
    // back on the scaffold strategy under Persian — the SMILES lane's
    // auto-detect placeholder rides the Persian branch
    const persianStrategy = screen.getByLabelText(
      fa.mlSplitCV.splitStrategyLabel,
    ) as HTMLSelectElement;
    await userEvent.selectOptions(persianStrategy, "scaffold");
    expect(
      screen.getByRole("option", { name: fa.mlSplitCV.smilesAutoDetect }),
    ).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پیکربندیِ تقسیم/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine knobs standing
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlSplitCV.cvFoldsLabel),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlSplitCV.nJobsNote)).toBeInTheDocument();
    expect(screen.getByText(fa.mlSplitCV.policyNote)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: fa.mlSplitCV.strategyNone }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlSplitCV.cvFoldsLabel),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("n_jobs")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlSplitCV).sort()).toEqual(
      Object.keys(en.mlSplitCV).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlSplitCV.cvFoldsLabel).toBe("CV folds");
    expect(en.mlSplitCV.tuneLabel).toBe("tune (hyperparameter search)");
    expect(en.mlSplitCV.splitStrategyLabel).toBe("split strategy");
    expect(en.mlSplitCV.strategyNone).toBe(
      "none (train on the full frame)",
    );
    expect(en.mlSplitCV.groupColumnSelect).toBe("select…");
    expect(en.mlSplitCV.groupColumnRequiredNote).toBe(
      "The group strategy needs an explicit group column — group labels are never guessed.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlSplitCV.tuneLabel).toContain("tune");
    expect(fa.mlSplitCV.strategyNone).toContain("none");
    for (const token of ["n_jobs", "BLAS", "-1"]) {
      expect(fa.mlSplitCV.nJobsNote).toContain(token);
    }
    for (const token of [
      "TrainRequest",
      "ml/splits",
      "Bemis–Murcko",
      "scaffold",
      "kennard_stone",
    ]) {
      expect(fa.mlSplitCV.policyNote).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlSplitCV)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
