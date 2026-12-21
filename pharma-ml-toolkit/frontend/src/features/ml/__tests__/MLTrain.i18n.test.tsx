import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 29 — the ML page-body's Train lane, the
 * thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlTrain`` branch: the Train button with its busy
 * label, the result-relay note, the split-carve readout templates
 * (the summary line, the group-census suffix, the zero-shared carve
 * verdict with its scaffold/group suffixes and the cv tail, the
 * leakage verdict, the carve-sizes title), and the selection line's
 * display fragments (inferred / on / off / the two split suffixes —
 * the request-key lead itself stays machine, exactly the n_jobs
 * precedent).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the dataset/model/task ids,
 * the folds/seed counts, the carve's sides and group counts, the
 * TrainedModelCard's own machine report, and the JobRunCard's
 * page-local label. The machine tokens (best_params, fit_seconds,
 * Bemis–Murcko, cv) stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, the runtime parsers, and the
 * DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
    // typed as a plain rejecting-callable so tsc --noEmit (the CI
    // build gate) accepts the invocation below — a bare `vi.fn()`'s
    // Mock<Procedure | Constructable> union is NOT callable per the
    // TS2348 CI failure this fix closes
    cancelMock: (() => Promise<void>) | null;
  } = { snapshots: {}, cancelMock: null };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    // lazily delegating so a test can install a rejecting cancel AFTER
    // the card rendered; the return is always a Promise (the real hook
    // is async — the pre-fix harness returned undefined, which the
    // part29 cancel-catch fix surfaces as a TypeError)
    cancel:
      jobId === null
        ? vi.fn()
        : () => {
            const impl = jobState.cancelMock;
            return impl ? impl() : Promise.resolve();
          },
    refresh: jobId === null ? vi.fn() : vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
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
      train: mlMocks.train,
    },
  };
});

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
  name: "train-fixture.csv",
  source_filename: "train-fixture.csv",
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

const CATALOG = {
  models: [
    {
      name: "random_forest",
      task: "classification",
      available: true,
      requires: null,
      notes: "",
    },
  ],
};

const JOB = {
  job_id: "job-1",
  operation: "ml.train",
  workspace: "ml",
  state: "RUNNING",
  created_at: "2026-11-28T00:00:00Z",
  started_at: "2026-11-28T00:00:00Z",
  completed_at: null,
  progress: 5,
  stage: "queued",
  configuration: {},
  cancellation: "not_requested",
  error: null,
};

/** The completed train answer: the registered model view + the ML-3
 * scaffold carve (with its zero-shared census) the relay renders. */
const TRAIN_RESULT = {
  model: {
    model_id: "mdl-ml300000001",
    name: "random_forest",
    task: "classification",
    dataset_id: "ds-1",
    target: "y",
    features: ["x"],
    n_train_rows: 8,
    best_params: {},
    cv_scores: [1.0, 1.0],
    cv_mean: 1.0,
    cv_std: 0.0,
    fit_seconds: 0.02,
    created_at: "2026-11-28T00:00:01Z",
  },
  split: {
    strategy: "scaffold",
    smiles_column: "smiles",
    group_column: null,
    test_size: 0.25,
    random_state: 42,
    n_rows: 12,
    sides: { train: { rows: 8 }, heldout: { rows: 4 } },
    group_census: {
      train: { n_groups: 1, top_groups: [["c1ccccc1", 8]] },
      heldout: { n_groups: 1, top_groups: [["", 4]] },
      shared_groups: [],
    },
  },
};

beforeEach(() => {
  jobState.snapshots = {};
  jobState.cancelMock = null;
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  mlMocks.train.mockReset();
  jobsMocks.result.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Train stage with the fixture dataset + model selected
 * first (the row clicks at the Select Dataset / Select Algorithm
 * stages drive the selection exactly the way a user does). */
async function driveToTrainReady(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Select Algorithm/ }),
  );
  await waitFor(() => {
    expect(screen.getAllByText("random_forest").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getAllByText("random_forest")[0]!);
  await gotoStage("Train");
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: /Train the model/ }),
    ).toBeEnabled();
  });
}

describe("the ML Train lane under the live locale (phase 6 flight 29)", () => {
  it("renders the stage's chrome from the dictionary with the machine selection line standing", async () => {
    await driveToTrainReady();

    // the button + the result-relay note ride the branch (the English
    // values are the pre-flight literals verbatim)
    expect(
      screen.getByRole("button", { name: /Train the model/ }),
    ).toBeEnabled();
    expect(screen.getByText(en.mlTrain.trainButton)).toBeInTheDocument();
    expect(screen.getByText(en.mlTrain.resultRelayNote)).toBeInTheDocument();

    // the selection line stands machine (the request-key vocabulary
    // + the machine values at their defaults, with the branch's
    // display fragments filling in)
    const summary = screen.getByText(/dataset ds-1 · model random_forest/);
    expect(summary.textContent ?? "").toContain(
      "task classification · cv 5 · tune on · n_jobs 1 · seed 42 · split full frame",
    );
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive", async () => {
    await driveToTrainReady();

    // the English forms stand first
    expect(screen.getByText(en.mlTrain.trainButton)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the button + the relay note re-render from the LIVE dictionary
    // with the machine tokens staying Latin inside the Persian prose
    expect(screen.getByText(fa.mlTrain.trainButton)).toBeInTheDocument();
    const note = screen.getByText(/فروشگاهِ مدلِ نشست/);
    expect(note.textContent ?? "").toContain("best_params");
    expect(note.textContent ?? "").toContain("fit_seconds");
    expect(
      screen.queryByText(en.mlTrain.resultRelayNote),
    ).not.toBeInTheDocument();

    // the machine selection line survives with every VALUE machine
    // (the request-key lead stays page-local, never localized — only
    // the display fragments follow the branch)
    const summary = screen.getByText(/dataset ds-1 · model random_forest/);
    expect(summary.textContent ?? "").toContain("task classification");
    expect(summary.textContent ?? "").toContain("cv 5");
    expect(summary.textContent ?? "").toContain("tune روشن");
    expect(summary.textContent ?? "").toContain("n_jobs 1 · seed 42");
    expect(summary.textContent ?? "").toContain("split قابِ کامل");

    // the machine gate still arms the button (the VALUE never moved)
    expect(
      screen.getByRole("button", { name: fa.mlTrain.trainButton }),
    ).toBeEnabled();
  });

  it("the completed relay renders the carve from the templates with the machine sides standing", async () => {
    await driveToTrainReady();
    mlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
    jobState.snapshots["job-1"] = {
      view: {
        ...JOB,
        state: "COMPLETED",
        completed_at: "2026-11-28T00:00:02Z",
        progress: 100,
        stage: "completed",
        result_ready: true,
      },
    };
    jobsMocks.result.mockResolvedValue({ result: TRAIN_RESULT });

    await userEvent.click(
      screen.getByRole("button", { name: /Train the model/ }),
    );

    await waitFor(() => {
      expect(mlMocks.train).toHaveBeenCalledTimes(1);
    });
    const options = (mlMocks.train.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    // the machine payload rides the wire (mode job, the model id,
    // the none split)
    expect(options["mode"]).toBe("job");
    expect(options["model"]).toBe("random_forest");
    expect(options["split"]).toBeNull();

    // the carve readout rides the branch templates with the machine
    // values in their slots
    await waitFor(() => {
      expect(screen.getByText(/strategy=scaffold/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/train 8 of 12 rows · held-out 4/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/1 train groups · 1 held-out groups/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/0 shared groups across the sides/),
    ).toBeInTheDocument();
    const carve = screen.getByText(/the honest carve/);
    expect(carve.textContent ?? "").toContain(
      "Bemis–Murcko families kept whole over “smiles”",
    );
    expect(carve.textContent ?? "").toContain(
      ". The cv scores below are computed over the carved train side only.",
    );
    expect(screen.getByText(en.mlTrain.carveSizesTitle)).toBeInTheDocument();

    // the registered model's own machine report stands verbatim (the
    // TrainedModelCard never localizes)
    await waitFor(() => {
      expect(screen.getByText(/mdl-ml300000001/)).toBeInTheDocument();
    });
  });

  it("the carve and the relay note follow the Persian branch after the completed run", async () => {
    await driveToTrainReady();
    mlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
    jobState.snapshots["job-1"] = {
      view: {
        ...JOB,
        state: "COMPLETED",
        completed_at: "2026-11-28T00:00:02Z",
        progress: 100,
        stage: "completed",
        result_ready: true,
      },
    };
    jobsMocks.result.mockResolvedValue({ result: TRAIN_RESULT });

    await userEvent.click(
      screen.getByRole("button", { name: /Train the model/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(/strategy=scaffold/)).toBeInTheDocument();
    });

    // the runtime switch — the carve templates follow the branch
    // with every machine VALUE surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    await waitFor(() => {
      expect(screen.getByText(/strategy=scaffold/)).toBeInTheDocument();
    });
    const summary = screen.getByText(/strategy=scaffold/);
    expect(summary.textContent ?? "").toContain("seed 42");
    expect(summary.textContent ?? "").toContain("گروهِ آموزش");
    expect(summary.textContent ?? "").toContain("گروهِ کنارگذاشته");
    const carve = screen.getByText(/تراشِ صادقانه/);
    expect(carve.textContent ?? "").toContain("Bemis–Murcko");
    expect(carve.textContent ?? "").toContain("«smiles»");
    expect(screen.getByText(fa.mlTrain.carveSizesTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlTrain.carveSizesTitle),
    ).not.toBeInTheDocument();
    // the registered model's own machine report survives verbatim
    expect(screen.getByText(/mdl-ml300000001/)).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /آموزش/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine knobs standing (the Train button stays
    // disabled until a dataset + model are selected)
    await waitFor(() => {
      expect(screen.getByText(fa.mlTrain.trainButton)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: fa.mlTrain.trainButton }),
    ).toBeDisabled();
    expect(
      screen.queryByText(en.mlTrain.trainButton),
    ).not.toBeInTheDocument();
  });

  it("the live job card rides the localized chrome and a failed cancel click surfaces the banner (part29 Phase B r717)", async () => {
    await driveToTrainReady();
    mlMocks.train.mockResolvedValue({ mode: "job", job: JOB });
    // the RUNNING card (the live-job shape, no relay yet; an empty
    // stage exercises the localized queued-stage fallback)
    jobState.snapshots["job-1"] = { view: { ...JOB, stage: "" } };

    await userEvent.click(
      screen.getByRole("button", { name: /Train the model/ }),
    );

    // the card is up with the RUNNING state chip
    await waitFor(() => {
      expect(screen.getByText("RUNNING")).toBeInTheDocument();
    });

    // the runtime locale switch: the card's chrome follows the LIVE
    // dictionary — the cancel button label and the progress line ride
    // the same localized job-card keys the Datasets twin card uses
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: fa.datasetsImport.cancelJob }),
      ).toBeInTheDocument();
    });
    const progressLine = screen.getByText(/٪ · /);
    expect(progressLine.textContent ?? "").toContain(
      fa.datasetsImport.queuedStage,
    );

    // a failing cancel (the 409 race shape) surfaces through the card's
    // banner lane — pre-fix this click died as an unhandled rejection
    jobState.cancelMock = () => Promise.reject(new Error("cancel refused"));
    await userEvent.click(
      screen.getByRole("button", { name: fa.datasetsImport.cancelJob }),
    );
    await waitFor(() => {
      expect(screen.getByText(/cancel refused/)).toBeInTheDocument();
    });
    // and the localized error prefix rides the banner
    expect(
      screen.getByText(fa.mlSelectDataset.requestFailedPrefix),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlTrain).sort()).toEqual(
      Object.keys(en.mlTrain).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlTrain.taskInferred).toBe("inferred");
    expect(en.mlTrain.tuneOn).toBe("on");
    expect(en.mlTrain.tuneOff).toBe("off");
    expect(en.mlTrain.splitCarvedSuffixTemplate).toBe(
      " · split {0} (held-out {1})",
    );
    expect(en.mlTrain.splitFullFrameSuffix).toBe(" · split full frame");
    expect(en.mlTrain.submittingLabel).toBe("Submitting…");
    expect(en.mlTrain.trainButton).toBe("Train the model");
    expect(en.mlTrain.resultRelayNote).toBe(
      "The train job registers the fitted model in the session's model store and relays its view — name, cv scores, best_params, fit_seconds — through the authoritative REST result.",
    );
    expect(en.mlTrain.splitSummaryTemplate).toBe(
      "strategy={0} · held-out size {1} · seed {2} · train {3} of {4} rows · held-out {5}",
    );
    expect(en.mlTrain.groupCensusSuffixTemplate).toBe(
      " · {0} train groups · {1} held-out groups",
    );
    expect(en.mlTrain.carveZeroSharedLead).toBe(
      "0 shared groups across the sides — the honest carve",
    );
    expect(en.mlTrain.carveScaffoldSuffixTemplate).toBe(
      " (Bemis–Murcko families kept whole over “{0}”)",
    );
    expect(en.mlTrain.carveGroupSuffixTemplate).toBe(
      " (cohorts kept whole over “{0}”)",
    );
    expect(en.mlTrain.carveCvNoteTail).toBe(
      ". The cv scores below are computed over the carved train side only.",
    );
    expect(en.mlTrain.sharedGroupsLeakageTemplate).toBe(
      "{0} shared groups across the sides — a leakage verdict, not a warning.",
    );
    expect(en.mlTrain.carveSizesTitle).toBe(
      "carve sizes — train versus held-out rows",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlTrain.splitCarvedSuffixTemplate).toContain("split");
    expect(fa.mlTrain.splitFullFrameSuffix).toContain("split");
    expect(fa.mlTrain.resultRelayNote).toContain("best_params");
    expect(fa.mlTrain.resultRelayNote).toContain("fit_seconds");
    expect(fa.mlTrain.splitSummaryTemplate).toContain("strategy=");
    expect(fa.mlTrain.splitSummaryTemplate).toContain("seed");
    expect(fa.mlTrain.carveScaffoldSuffixTemplate).toContain("Bemis–Murcko");
    expect(fa.mlTrain.carveCvNoteTail).toContain("cv");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlTrain)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
