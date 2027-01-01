import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 39 — the ML page-body's Applicability Domain
 * lane, the thirty-rounds firing continuing) — the stage's five
 * analyze cards ride the live locale through the new
 * ``mlApplicabilityDomain`` branch: the no-model empty-state pointer;
 * the ensemble analyze card (the assemble button, the model line, the
 * assembly line with its truncated/skipped suffixes, the two toggles,
 * the analyze button with its busy label, the analyze note with the
 * {0} machine feature cap); the leverage/Williams lane (the header,
 * the badge, the not-regression note, the residual_limit label, the
 * button, the note with its two over-phrase slots); the distance-only
 * kNN lane (the header, the badge, the two matrix labels, the button,
 * the note, the result-line template, the inside/outside verdicts);
 * the domain-box check (the header, the badge, the two labels, the
 * bridge label with its none option, the dataset-option template, the
 * two buttons, the policy note, the not-checked/outside templates,
 * the below/above leads); and the drift lane (the header, the badge,
 * the five labels with their options, the button, the note with its
 * thresholds vocabulary, the headline templates, the chart title, the
 * empty note, and the reference line templates).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the k/percentile/n_models/
 * metric field labels (bare request tokens, page-local — the n_jobs
 * precedent), the matrices, the kNN frame's own column names, the
 * drift table's payload headers, the box reason, the drift summary's
 * own first line, the JobRunCard labels, and the plot aria/hover
 * chrome. The machine tokens (x_test, kNN, plot_applicability_domain,
 * Bemis–Murcko, PSI, POST /api/v1/...) stay Latin inside the Persian
 * prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: jobId === null ? vi.fn() : vi.fn(),
    refresh: jobId === null ? vi.fn() : vi.fn(),
  }),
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

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  trainedView: vi.fn(),
  knnDomain: vi.fn(),
  domainBoxCheck: vi.fn(),
  drift: vi.fn(),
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
      trainedView: mlMocks.trainedView,
      knnDomain: mlMocks.knnDomain,
      domainBoxCheck: mlMocks.domainBoxCheck,
      drift: mlMocks.drift,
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
  name: "ad-fixture.csv",
  source_filename: "ad-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const CURRENT: DatasetView = {
  ...DATASET,
  dataset_id: "ds-cur",
  name: "fresh-batch.csv",
};

/** The session's one trained regression model — arming the analyze
 * card and the Williams lane (the classification-only refusal stays
 * its own machine answer). */
const TRAINED = {
  model_id: "tm-ad",
  name: "random_forest",
  task: "regression",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 8,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.02,
  created_at: "2026-11-28T00:00:00Z",
};

const IMPORTED_TRAINED = {
  ...TRAINED,
  dataset_id: null,
  target: null,
  n_train_rows: 0,
};

const KNN_ANSWER = {
  k: 5,
  percentile: 95,
  distance_threshold: 1.204,
  train_knn_mean: 0.612,
  n_train: 12,
  n_test: 3,
  n_inside: 2,
  frame: [
    { name: "compound_0", knn_distance: 0.31, inside_ad: true },
    { name: "compound_1", knn_distance: 0.44, inside_ad: true },
    { name: "compound_2", knn_distance: 9.7, inside_ad: false },
  ],
};

const BOX_ANSWER = {
  checked: true,
  n_rows: 3,
  n_out: 1,
  fraction_out: 0.333333,
  below: { molwt: 1 },
  above: { logp: 1 },
  reason: null,
};

const DRIFT_ANSWER = {
  mode: "sync",
  reference: {
    kind: "dataset",
    model_id: null,
    name: "ad-fixture.csv",
    dataset_id: "ds-1",
    n_reference_rows: 400,
  },
  current: {
    dataset_id: "ds-cur",
    name: "fresh-batch.csv",
    n_rows: 400,
  },
  warn_psi: 0.1,
  shift_psi: 0.2,
  n_features: 3,
  n_drifted: 1,
  drift_share: 0.333333,
  features: [
    {
      feature: "molwt",
      psi: 1.742,
      ks_statistic: 0.83,
      ks_pvalue: 3.1e-131,
      reference_mean: 300.1,
      current_mean: 455.2,
      mean_direction: "up",
      verdict: "shifted",
    },
    {
      feature: "logp",
      psi: 0.146,
      ks_statistic: 0.19,
      ks_pvalue: 0.0007,
      reference_mean: 2.4,
      current_mean: 2.9,
      mean_direction: "up",
      verdict: "moderate",
    },
    {
      feature: "tpsa",
      psi: 0.021,
      ks_statistic: 0.06,
      ks_pvalue: 0.42,
      reference_mean: 74.1,
      current_mean: 74.4,
      mean_direction: "flat",
      verdict: "stable",
    },
  ],
  drifted: [],
  summary:
    "drift: 1/3 feature(s) shifted vs the training frame (PSI >= 0.2)\n  molwt (PSI 1.742, mean up)",
};

beforeEach(() => {
  jobState.snapshots = {};
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({
    datasets: [DATASET, CURRENT],
  });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  datasetsMocks.column.mockReset();
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.knnDomain.mockReset();
  mlMocks.domainBoxCheck.mockReset();
  mlMocks.drift.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Applicability Domain stage with the session's one trained
 * regression model selected (the Compare row click drives the
 * selection exactly the way a user does). */
async function openAdWithModel(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await userEvent.click(screen.getByRole("button", { name: /Compare/ }));
  await waitFor(() => {
    expect(screen.getByText("tm-ad")).toBeInTheDocument();
  });
  await userEvent.click(screen.getByText("tm-ad"));
  await waitFor(() => {
    expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-ad");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Applicability Domain/ }),
  );
}

describe("the ML Applicability Domain lane under the live locale (phase 6 flight 39)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Applicability Domain");

    // the no-model empty-state pointer rides the branch
    expect(screen.getByText(en.mlApplicabilityDomain.emptyState)).toBeInTheDocument();

    // the kNN sub-lane rides the branch (the header, the badge, the
    // two matrix labels, the button, the note)
    for (const key of ["knnHeader", "knnBadge", "knnTrainLabel", "knnTestLabel", "knnNote"] as const) {
      expect(
        screen.getByText(en.mlApplicabilityDomain[key]),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.knnButton }),
    ).toBeInTheDocument();

    // the seeded matrix samples stand machine (the textareas' own
    // values, never localized)
    const trainArea = screen.getByLabelText(
      en.mlApplicabilityDomain.knnTrainLabel,
    ) as HTMLTextAreaElement;
    expect(trainArea.value).toContain("1.2 0.4 38.5");

    // the bare request tokens stay machine page-local (the n_jobs
    // precedent — k, percentile, metric, x_train/x_test keys)
    expect(screen.getByText("k")).toBeInTheDocument();
    expect(screen.getByText("percentile")).toBeInTheDocument();
    expect(screen.getByText("metric")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "euclidean" }),
    ).toBeInTheDocument();

    // the box sub-lane rides the branch
    for (const key of ["boxHeader", "boxBadge", "boxMetadataLabel", "boxRowsLabel", "boxBridgeLabel", "boxNote"] as const) {
      expect(
        screen.getByText(en.mlApplicabilityDomain[key]),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("option", { name: en.mlApplicabilityDomain.boxBridgeNoneOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.boxBridgeButton }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.boxButton }),
    ).toBeInTheDocument();

    // the drift sub-lane rides the branch with the default
    // thresholds vocabulary (no result yet)
    for (const key of ["driftHeader", "driftBadge", "driftReferenceLabel", "driftModelLabel", "driftCurrentLabel"] as const) {
      expect(
        screen.getByText(en.mlApplicabilityDomain[key]),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("option", { name: en.mlApplicabilityDomain.driftRefModelOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlApplicabilityDomain.driftNoModelOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.driftButton }),
    ).toBeInTheDocument();
    const note = screen.getByText(/POST \/api\/v1\/ml\/drift/);
    expect(note.textContent ?? "").toContain(
      "PSI < 0.1 stable · 0.1–0.2 moderate · ≥ 0.2 shifted",
    );

    // the dataset options compose the registry's own machine values —
    // the registry lists its datasets in BOTH the box-bridge select
    // and the drift current-dataset select, so the option rides twice
    expect(
      screen.getAllByRole("option", { name: "fresh-batch.csv · 12 rows" })
        .length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Applicability Domain");

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the empty-state pointer + the three sub-lane headers follow
    expect(
      screen.getByText(fa.mlApplicabilityDomain.emptyState),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlApplicabilityDomain.knnHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlApplicabilityDomain.boxHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlApplicabilityDomain.driftHeader),
    ).toBeInTheDocument();

    // the notes follow with the POST tokens staying Latin
    const knnNote = screen.getByText(/POST \/api\/v1\/applicability-domain\/knn/);
    expect(knnNote.textContent ?? "").toContain("StandardScaler");
    const boxNote = screen.getByText(/POST \/api\/v1\/applicability-domain\/domain-box/);
    expect(boxNote.textContent ?? "").toContain("feature_ranges");
    expect(boxNote.textContent ?? "").toContain("checked: false");
    const driftNote = screen.getByText(/POST \/api\/v1\/ml\/drift/);
    expect(driftNote.textContent ?? "").toContain("PSI");
    expect(
      screen.queryByText(en.mlApplicabilityDomain.knnNote),
    ).not.toBeInTheDocument();

    // the machine field labels survive page-local (the bare request
    // tokens, never dictionary chrome); the aria-labelled selects now
    // follow the locale too (the r562-591 aria long-tail class)
    expect(screen.getByText("k")).toBeInTheDocument();
    expect(screen.getByText("percentile")).toBeInTheDocument();
    expect(screen.getByText("metric")).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.driftReferenceKindAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.knnTrainMatrixAria),
    ).toBeInTheDocument();

    // the seeded machine matrices survive the switch
    const trainArea = screen.getByLabelText(
      fa.mlApplicabilityDomain.knnTrainLabel,
    ) as HTMLTextAreaElement;
    expect(trainArea.value).toContain("1.2 0.4 38.5");
  });

  it("the distance-only kNN drive: the verdict line + the per-row table ride the templates with the machine values standing", async () => {
    mlMocks.knnDomain.mockResolvedValueOnce(KNN_ANSWER);
    await renderAtStage("Applicability Domain");

    // the English button label stands verbatim (the frozen anchor)
    expect(
      screen.getByRole("button", { name: "Run the distance-only AD" }),
    ).toBeEnabled();
    await userEvent.click(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.knnButton }),
    );
    await waitFor(() => {
      expect(mlMocks.knnDomain).toHaveBeenCalledTimes(1);
    });

    // the machine payload rides the wire (the seeded matrices, the
    // machine knobs at their defaults)
    const options = (mlMocks.knnDomain.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(options["k"]).toBe(5);
    expect(options["metric"]).toBe("euclidean");

    // the verdict line rides the template with the machine slots (the
    // full frozen line with every machine value in its slot)
    await waitFor(() => {
      expect(
        screen.getByText(
          "k 5 · percentile 95 · threshold 1.2040 · train mean 0.6120 · inside 2/3 of 12+3 rows",
        ),
      ).toBeInTheDocument();
    });

    // the frame's own column names stay machine and the verdicts ride
    // the branch
    expect(
      screen.getByRole("columnheader", { name: "knn_distance" }),
    ).toBeInTheDocument();
    // the seeded frame carries TWO inside rows — the verdict cell
    // rides once per row, outside stays single
    expect(screen.getAllByText("inside").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("outside")).toBeInTheDocument();
    expect(screen.getByText("compound_2")).toBeInTheDocument();

    // the runtime switch — the verdict line follows the Persian
    // template with the machine values surviving; the verdicts follow
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    await waitFor(() => {
      expect(screen.getByText(/k 5 · صدک 95/)).toBeInTheDocument();
    });
    const line = screen.getByText(/k 5 · صدک 95/);
    expect(line.textContent ?? "").toContain("آستانه 1.2040");
    expect(line.textContent ?? "").toContain("میانگینِ آموزش 0.6120");
    // the Persian verdicts follow the same two-inside-rows rule
    expect(
      screen.getAllByText(fa.mlApplicabilityDomain.insideVerdict).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(fa.mlApplicabilityDomain.outsideVerdict)).toBeInTheDocument();
    // the machine frame columns + row names survive
    expect(
      screen.getByRole("columnheader", { name: "knn_distance" }),
    ).toBeInTheDocument();
    expect(screen.getByText("compound_2")).toBeInTheDocument();
  });

  it("the trained-model lanes render from the branch: the analyze card + the Williams regression lane", async () => {
    await openAdWithModel();

    // the analyze card rides the branch with the machine line
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.assembleButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/model random_forest · 1 features · dataset ds-1/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlApplicabilityDomain.uncertaintyToggleLabel),
    ).toBeInTheDocument();
    // the figure-artifact label rides the branch in BOTH places (the
    // analyze card's toggle + the Williams lane's toggle)
    expect(
      screen.getAllByText(en.mlApplicabilityDomain.figureToggleLabel).length,
    ).toBe(2);
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.analyzeButton }),
    ).toBeDisabled();
    const analyzeNote = screen.getByText(/the kNN distance domain/);
    expect(analyzeNote.textContent ?? "").toContain("plot_applicability_domain");
    // the {0} slot carries the engine's own machine cap
    expect(analyzeNote.textContent ?? "").toContain("50");

    // the Williams lane arms for the regression model
    expect(
      screen.getByText(en.mlApplicabilityDomain.williamsHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlApplicabilityDomain.williamsBadge),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlApplicabilityDomain.residualLimitLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.williamsButton }),
    ).toBeEnabled();
    const williamsNote = screen.getByText(/The hat-matrix leverage/);
    expect(williamsNote.textContent ?? "").toContain("h* = 3(p+1)/n");
    expect(williamsNote.textContent ?? "").toContain("±3 band");
    expect(williamsNote.textContent ?? "").toContain(
      "the training set only (assemble x_test above to add the query extrapolation view)",
    );
    expect(williamsNote.textContent ?? "").toContain("plot_williams");
  });

  it("keeps multi-response bundles out of the scalar estimator AD and Williams routes", async () => {
    const multiresponseModel = {
      ...TRAINED,
      task: "multiresponse-regression",
      target: null,
      n_train_rows: 0,
    };
    mlMocks.trained.mockResolvedValue({ models: [multiresponseModel] });
    mlMocks.trainedView.mockResolvedValue(multiresponseModel);
    await openAdWithModel();

    expect(
      screen.getByText(en.mlApplicabilityDomain.adUnsupportedModelNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.assembleButton }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.analyzeButton }),
    ).toBeDisabled();
    expect(
      screen.getByText(en.mlApplicabilityDomain.williamsNotRegressionNote),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.mlApplicabilityDomain.williamsButton }),
    ).not.toBeInTheDocument();
  });

  it("does not substitute a prediction batch for an imported model's missing training baseline", async () => {
    mlMocks.trained.mockResolvedValue({ models: [IMPORTED_TRAINED] });
    mlMocks.trainedView.mockResolvedValue(IMPORTED_TRAINED);
    await openAdWithModel();

    expect(screen.getByText(/model random_forest · 1 features · dataset —/)).toBeInTheDocument();
    expect(screen.getByText(en.mlApplicabilityDomain.unpairedModelNote)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.assembleButton }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.analyzeButton }),
    ).toBeDisabled();

    expect(
      screen.getByText(en.mlApplicabilityDomain.williamsNoTrainingDatasetNote),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.mlApplicabilityDomain.williamsButton }),
    ).not.toBeInTheDocument();

    const driftModelSelect = screen.getByLabelText(
      en.mlApplicabilityDomain.driftReferenceModelAria,
    );
    expect(
      within(driftModelSelect).queryByRole("option", {
        name: /random_forest/,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(en.mlApplicabilityDomain.driftImportedModelNote),
    ).toBeInTheDocument();
  });

  it("the box check + the drift score drives render their verdicts from the templates with the machine payloads standing", async () => {
    mlMocks.domainBoxCheck.mockResolvedValueOnce(BOX_ANSWER);
    mlMocks.drift.mockResolvedValueOnce(DRIFT_ANSWER);
    await renderAtStage("Applicability Domain");

    // the box check drive (the seeded metadata + rows samples POST
    // verbatim)
    await userEvent.click(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.boxButton }),
    );
    await waitFor(() => {
      expect(mlMocks.domainBoxCheck).toHaveBeenCalledTimes(1);
    });
    const [metadata, rows] = mlMocks.domainBoxCheck.mock.calls[0] as unknown[];
    expect(metadata).toHaveProperty("feature_ranges");
    expect(Array.isArray(rows)).toBe(true);

    // the checked verdict rides the templates with the machine counts
    await waitFor(() => {
      expect(screen.getByText(/1 of 3 rows outside the box/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/1 of 3 rows outside the box/).textContent ?? "",
    ).toContain("(33.3333%)");
    // the below/above leads ride the branch with the machine feature
    // names + counts
    expect(
      screen.getByText(/below the training minimum: molwt ×1/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/above the training maximum: logp ×1/),
    ).toBeInTheDocument();

    // the drift drive (the dataset reference kind + both datasets)
    await userEvent.selectOptions(
      screen.getByLabelText("the drift reference kind"),
      "dataset",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("the drift reference dataset"),
      "ds-1",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("the drift current dataset"),
      "ds-cur",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mlApplicabilityDomain.driftButton }),
    );
    await waitFor(() => {
      expect(mlMocks.drift).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.drift).toHaveBeenCalledWith({
      modelId: null,
      datasetId: "ds-1",
      newDatasetId: "ds-cur",
    });

    // the headline rides the templates with the machine share and the
    // engine's own first summary line standing verbatim — the query
    // pins the PARAGRAPH through the share suffix (the span alone
    // carries only the shifted template; the paragraph carries the
    // composed line: the span + the suffix + the summary's first line)
    await waitFor(() => {
      expect(screen.getByText("1 of 3 feature(s) shifted")).toBeInTheDocument();
    });
    const headline = screen.getByText(/share 33\.3333%/);
    expect(headline.textContent ?? "").toContain("1 of 3 feature(s) shifted");
    expect(headline.textContent ?? "").toContain("(share 33.3333%)");
    expect(headline.textContent ?? "").toContain(
      "drift: 1/3 feature(s) shifted vs the training frame (PSI >= 0.2)",
    );

    // the chart title + the reference line ride the branch with the
    // machine names
    expect(
      screen.getByText(en.mlApplicabilityDomain.driftPsiChartTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "reference: dataset ad-fixture.csv (400 rows) · current: fresh-batch.csv (400 rows)",
      ),
    ).toBeInTheDocument();

    // the runtime switch — the drift chrome follows while the
    // machine summary line + verdicts survive (the Persian headline
    // rides the PARAGRAPH through the share suffix, the same
    // direct-text-node rule as the English query above)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianHeadline = screen.getByText(/سهم 33\.3333/);
    expect(persianHeadline.textContent ?? "").toContain("رانش یافت");
    expect(persianHeadline.textContent ?? "").toContain("(سهم 33.3333%)");
    expect(persianHeadline.textContent ?? "").toContain(
      "drift: 1/3 feature(s) shifted",
    );
    expect(
      screen.getByText(fa.mlApplicabilityDomain.driftPsiChartTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlApplicabilityDomain.driftPsiChartTitle),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage — the exact
    // number-prefixed accessible name pins the stage-10 nav itself
    // (the stage-29 annex nav label also carries the bare label)
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "10 · دامنهٔ کاربرد" }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine field labels standing page-local
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlApplicabilityDomain.emptyState),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlApplicabilityDomain.knnHeader)).toBeInTheDocument();
    expect(screen.getByText(fa.mlApplicabilityDomain.boxHeader)).toBeInTheDocument();
    expect(screen.getByText(fa.mlApplicabilityDomain.driftHeader)).toBeInTheDocument();
    expect(screen.getByText("k")).toBeInTheDocument();
    expect(screen.getByText("percentile")).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlApplicabilityDomain.emptyState),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlApplicabilityDomain).sort()).toEqual(
      Object.keys(en.mlApplicabilityDomain).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "emptyState": "Select a trained model in Evaluate or Compare — the AD analysis runs over that model's own training dataset and its feature list.",
      "assembleButton": "Assemble x_test",
      "modelLineTemplate": "model {0} · {1} features · dataset {2}",
      "unpairedModelNote": "This imported model has no attached training dataset. AD analysis needs the original training frame as its reference; selecting a new prediction batch is not a valid substitute.",
      "adUnsupportedModelNote": "This model does not expose the scalar tabular estimator contract required by this AD lane. Use the model's dedicated inference workflow instead.",
      "williamsNoTrainingDatasetNote": "Williams leverage and residual bands require a scalar regression model with its registered training dataset and tabular feature schema; this model does not satisfy that contract, so the analysis is unavailable.",
      "driftImportedModelNote": "Imported models have no attached training dataset and cannot be used as a model-based drift reference. Choose the original registered training dataset explicitly instead.",
      "assemblyLineTemplate": "{0} of {1} dataset rows assembled server-side from the registered dataset (exact model feature order preserved; no 500-row cap)",
      "uncertaintyToggleLabel": "bootstrap uncertainty",
      "figureToggleLabel": "figure artifact",
      "analyzeButton": "Run the AD analysis",
      "submittingLabel": "Submitting…",
      "williamsHeader": "Leverage / Williams lane",
      "williamsBadge": "scalar regression models only",
      "williamsNotRegressionNote": "Williams leverage and residual bands require a scalar regression estimator with a tabular feature schema. Classification, multi-response and specialist models do not satisfy that contract; use the model's dedicated analysis workflow.",
      "residualLimitLabel": "residual_limit (± band)",
      "williamsNoteTemplate": "The hat-matrix leverage of every training row against the warning cut-off h* = 3(p+1)/n, with the standardized-residual ±{0} band — over {1}. The figure toggle registers the real plot_williams artifact.",
      "williamsOverTrainOnly": "the training set only (assemble x_test above to add the query extrapolation view)",
      "knnHeader": "Distance-only AD (kNN)",
      "knnTrainLabel": "x_train (≥10 rows, one per line)",
      "knnNote": "POST /api/v1/applicability-domain/knn — StandardScaler + the kNN mean neighbour distance (each training point's own self-match excluded), the threshold cut at the percentile of the training rows' own distances; the same lane serves the analyze stage's distance half without a trained model.",
      "knnResultLineTemplate": "k {0} · percentile {1} · threshold {2} · train mean {3} · inside {4}/{5} of {6}+{7} rows",
      "insideVerdict": "inside",
      "outsideVerdict": "outside",
      "boxHeader": "Domain-box check",
      "boxMetadataLabel": "the persisted bundle's metadata JSON (the sidecar save_model writes)",
      "boxNotCheckedTemplate": "not checked — {0} ({1} rows submitted)",
      "boxOutsideTemplate": "{0} of {1} rows outside the box ({2}%)",
      "boxBelowLead": "below the training minimum: ",
      "driftHeader": "Data-drift check (PSI + KS)",
      "driftNoteTemplate": "POST /api/v1/ml/drift — the batch-level companion the applicability box cannot answer (a thousand rows can each sit inside the box while the distribution moves): per-feature PSI over the reference's own decile bins + the two-sample KS, the credit-risk verdicts ({0}), the drifted list worst-first.",
      "driftThresholdsDefault": "PSI < 0.1 stable · 0.1–0.2 moderate · ≥ 0.2 shifted",
      "driftShiftedTemplate": "{0} of {1} feature(s) shifted",
      "driftReferenceLineTemplate": "reference: {0} · current: {1} ({2} rows)",
    })) {
      expect(
        (en.mlApplicabilityDomain as Record<string, string>)[key],
      ).toBe(literal);
    }

    // the machine tokens stay Latin inside the Persian prose
    for (const [key, token] of Object.entries({
      "assembleButton": "x_test",
      "analyzeNoteTemplate": "plot_applicability_domain",
      "williamsHeader": "Leverage",
      "williamsNoteTemplate": "h* = 3(p+1)/n",
      "williamsOverTrainOnly": "x_test",
      "knnHeader": "kNN",
      "knnTrainLabel": "x_train",
      "knnNote": "StandardScaler",
      "boxNote": "feature_ranges",
      "boxNotCheckedTemplate": "—",
      "driftHeader": "PSI + KS",
      "driftNoteTemplate": "POST /api/v1/ml/drift",
      "driftThresholdsDefault": "PSI",
    })) {
      expect(
        (fa.mlApplicabilityDomain as Record<string, string>)[key],
      ).toContain(token);
    }
    expect(fa.mlApplicabilityDomain.analyzeNoteTemplate).toContain("kNN");
    expect(fa.mlApplicabilityDomain.analyzeNoteTemplate).toContain("n_models");
    expect(fa.mlApplicabilityDomain.knnResultLineTemplate).toMatch(/^k /);
    expect(fa.mlApplicabilityDomain.boxNote).toContain("checked: false");
    expect(fa.mlApplicabilityDomain.driftNoteTemplate).toContain(
      "POST /api/v1/ml/drift",
    );

    // The historical translated chrome remains covered. New model
    // compatibility notices and this scalar-only qualification are
    // deliberately English-only under the Studio UI policy.
    const englishOnlyKeys = new Set([
      "modelLineTemplate",
      "unpairedModelNote",
      "adUnsupportedModelNote",
      "williamsNoTrainingDatasetNote",
      "williamsNotRegressionNote",
      "driftImportedModelNote",
    ]);
    for (const [key, value] of Object.entries(fa.mlApplicabilityDomain)) {
      if (englishOnlyKeys.has(key)) {
        expect(value).toBe(en.mlApplicabilityDomain[key as keyof typeof en.mlApplicabilityDomain]);
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
