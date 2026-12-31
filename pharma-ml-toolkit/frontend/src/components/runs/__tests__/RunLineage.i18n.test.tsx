/**
 * part27 Phase 6 (r579 — the runs lineage's own lane, the thirty-
 * rounds firing continuing) — the Experiment log card's whole chrome
 * rides the live locale through the NEW ``runLineage`` branch:
 *
 *   the card header   — the title, the description, the counted-noun
 *                       count phrase (``cardTitle``, ``cardDescription``,
 *                       ``runCountAria``, ``runsCountNoun``) and the
 *                       refresh aria (``refreshAria``);
 *   the lineage table — the table aria (``tableAria``), the sr-only
 *                       bulk column + its visible twin
 *                       (``selectBulkColumnSr``, ``bulkColumn``), the
 *                       seven column headers (``headerStatus`` …
 *                       ``headerCreated``), the row aria + the checkbox
 *                       aria templates (``runRowAriaTemplate``,
 *                       ``selectRunAriaTemplate``), the busy state
 *                       (``loadingLogState``), the empty state
 *                       (``emptyState``) and the note (``tableNote``);
 *   the §15.2 record  — the nine section titles
 *                       (``datasetLineageTitle`` … ``jobReferenceTitle``),
 *                       the row labels (``labelName`` … ``labelHistory``),
 *                       the boolean words (``onWord``/``offWord``/
 *                       ``yesWord``/``noWord``), the n_jobs template
 *                       (``nJobsTemplate``) and the honest no-artifact
 *                       state (``noArtifactState``);
 *   the G-9 card      — the title, the description, the read-button
 *                       aria template and the busy/idle pair
 *                       (``envCardTitle``, ``envCardDescription``,
 *                       ``readEnvCardAriaTemplate``,
 *                       ``readEnvCardButton``, ``readingEnvCardLabel``);
 *   the G-7 compare   — the note template, the button + aria, the busy
 *                       label, the table aria, the two summary
 *                       templates + the word templates, the best-cv
 *                       chip and the five column headers;
 *   the trash lane    — the heading template + the counted noun
 *                       (``trashHeadingTemplate``,
 *                       ``analysisResultNoun``), the description, the
 *                       two mode buttons and the trash checkbox aria
 *                       template;
 *   the error banner  — the prefix (``requestFailedPrefix``).
 *
 * The English values are byte-identical to the card's pre-flight
 * literals (the JSX entities — &apos;, &#123;, &rsquo; — normalized to
 * the rendered characters); every VALUE stays machine — the run ids,
 * states, modes, timestamps and metric numbers, the backend's error
 * payloads, notices and comparison rows, the record's own lowercase
 * field-name labels (requested, best_params, n_jobs, model_id), the
 * sync-mode and unclamped fallback vocabularies, and the whole G-9
 * environment card's own field vocabulary (its dt labels and its
 * "— (not captured)" honest-absence markers). The machine tokens
 * (G-7, G-9, CV, Python, RUN, the backend's route) stay Latin inside
 * the Persian prose.
 *
 * The runs service is mocked at the module boundary only; the
 * component, its state machine, the shared BulkActionBar and the DOM
 * are the real ones.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const runsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  trash: vi.fn(),
  compare: vi.fn(),
  environmentCard: vi.fn(),
}));
vi.mock("@/services/runs/client", () => ({
  runsApi: {
    list: runsMocks.list,
    detail: runsMocks.detail,
    trash: runsMocks.trash,
    compare: runsMocks.compare,
    environmentCard: runsMocks.environmentCard,
  },
}));

import { RunLineage } from "@/components/runs/RunLineage";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import type { ExperimentRun, RunSummary } from "@/services/runs/types";

const SUMMARY: RunSummary = {
  run_id: "run-4f0a9c21b7d3",
  family: "ml.train",
  mode: "sync",
  status: "completed",
  job_id: null,
  dataset_id: "ds-20250601-0001",
  dataset_name: "Walkthrough classification",
  model_name: "logistic_regression",
  task: "classification",
  metric: 0.9123,
  cv_folds: 5,
  selection_score: null,
  score_role: null,
  random_seed: 42,
  created_at: "2025-06-01T10:00:00+00:00",
  started_at: "2025-06-01T10:00:01+00:00",
  completed_at: "2025-06-01T10:00:03+00:00",
  error: null,
};

/** A trashed analysis result — the trash lane's one row. */
const TRASHED: RunSummary = {
  ...SUMMARY,
  run_id: "run-9911aabbccdd",
  status: "failed",
  model_name: "random_forest",
  metric: null,
};

const FULL_RUN: ExperimentRun = {
  ...SUMMARY,
  schema: "pharmaml-experiment-run/1",
  dataset: {
    dataset_id: "ds-20250601-0001",
    name: "Walkthrough classification",
    source_filename: "walkthrough_classification.csv",
    size_bytes: 43883,
    shape: [120, 9],
    target: "activity",
    task: "classification",
    n_features: 8,
    created_at: "2025-06-01T09:00:00+00:00",
  },
  feature_configuration: {
    feature_names: ["molwt", "logp", "tpsa"],
    n_features: 8,
    target: "activity",
  },
  preprocessing: {
    enabled: true,
    pipeline:
      "median imputation -> StandardScaler (non-numeric columns: " +
      "most_frequent imputation + one-hot encoding, handle_unknown=ignore)",
  },
  algorithm: {
    name: "logistic_regression",
    task: "classification",
    toolkit_version: "1.2.240",
  },
  hyperparameters: {
    requested: { C: 0.5 },
    tuned: true,
    best_params: { C: 0.5 },
    hpo_report: null,
  },
  cross_validation: {
    cv_folds: 5,
    tuning: true,
    n_jobs_requested: 1,
    n_jobs_effective: 1,
    parallelism_advisory: null,
  },
  evaluation: {
    cv_scores: [0.91, 0.92, 0.9, 0.93, 0.89],
    cv_mean: 0.9123,
    cv_std: 0.0141,
    primary_metric: "roc_auc_ovo (balanced_accuracy without predict_proba)",
    selection_score: null,
    score_role: null,
    metric_name: null,
    metric_direction: null,
  },
  model_artifact: {
    model_id: "model-20250601-0001",
    name: "logistic_regression",
    task: "classification",
    n_train_rows: 96,
    fit_seconds: 0.21,
    created_at: "2025-06-01T10:00:03+00:00",
    fetch: "GET /api/v1/ml/trained/model-20250601-0001",
  },
  environment: {
    toolkit: "1.2.240",
    python: "3.11.9",
    platform: "Linux-6.5.0-x86_64",
    machine: "x86_64",
    packages: { numpy: "1.26.4", rdkit: null },
    numeric_environment: { OPENBLAS_NUM_THREADS: null },
  },
  logs: {
    job_id: null,
    stage: "completed",
    history: "sync mode (no job history)",
  },
};

/** The G-9 answer — app_version null so the card's own honest-absence
 * marker ("— (not captured)") renders too. */
const ENV_CARD = {
  run_id: "run-4f0a9c21b7d3",
  card: {
    schema: "pharmaml-environment-card/1",
    app_version: null,
    git_revision: null,
    python_version: "3.11.9",
    platform_string: "Linux-6.5.0-x86_64",
    machine: "x86_64",
    packages: { numpy: "1.26.4", rdkit: null },
    requirements_sha256: null,
    seed: 42,
    config_hash: "sha256:abcdef0123456789",
    numeric_environment: { OMP_NUM_THREADS: "4" },
    collected_at: "2025-06-01T10:00:03+00:00",
    source: "stored run record (not re-sampled)",
    derived_nulls:
      "cpu/gpu/requirements_sha256/frontend_version are null because the stored environment snapshot predates the card schema; the live builder carries them",
  },
};

const COMPARISON = {
  schema: "pharmaml-run-comparison/1",
  task: "classification",
  primary_metric: "roc_auc_ovo (balanced_accuracy without predict_proba)",
  metric_semantics: "higher is better (stored cv convention)",
  dataset_id: "ds-20250601-0001",
  dataset_shape: [120, 9],
  dataset_target: "activity",
  runs: [
    {
      run_id: "run-4f0a9c21b7d3",
      model_name: "logistic_regression",
      mode: "sync",
      random_seed: 42,
      cv_mean: 0.9123,
      cv_std: 0.0141,
      cv_scores: [0.91, 0.92],
      tuned: true,
      best_params: { C: 0.5 },
      preprocessing: "median imputation -> StandardScaler",
      created_at: "2025-06-01T10:00:03+00:00",
    },
    {
      run_id: "run-2",
      model_name: "random_forest",
      mode: "sync",
      random_seed: 7,
      cv_mean: 0.88,
      cv_std: 0.03,
      cv_scores: [0.85, 0.91],
      tuned: false,
      best_params: null,
      preprocessing: null,
      created_at: "2025-06-01T11:00:03+00:00",
    },
  ],
  best_run_id: "run-4f0a9c21b7d3",
  notice:
    "descriptive comparison only — identical metric names do not prove scientific superiority",
};

beforeEach(() => {
  runsMocks.list.mockReset();
  runsMocks.detail.mockReset();
  runsMocks.trash.mockReset();
  runsMocks.compare.mockReset();
  runsMocks.environmentCard.mockReset();
  runsMocks.trash.mockResolvedValue([]);
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the runs lineage card under the live locale (r579)", () => {
  it("renders the card's chrome from the dictionary with the machine rows standing", async () => {
    runsMocks.list.mockResolvedValue({
      runs: [
        SUMMARY,
        {
          ...SUMMARY,
          run_id: "run-2",
          mode: "job",
          status: "failed",
          model_name: "random_forest",
          metric: null,
        },
      ],
      count: 2,
    });
    render(<RunLineage />);

    // the card header: the title + the description from the branch
    expect(await screen.findByText(en.runLineage.cardTitle)).toBeInTheDocument();
    expect(screen.getByText(en.runLineage.cardDescription)).toBeInTheDocument();

    // the counted-noun count phrase: the machine count rides the slot,
    // the noun's morphology rides the locale (en appends the suffix)
    expect(screen.getByText("2 runs")).toBeInTheDocument();
    expect(screen.getByLabelText(en.runLineage.runCountAria)).toBeInTheDocument();

    // the refresh button's accessible name from the branch
    expect(
      screen.getByRole("button", { name: en.runLineage.refreshAria }),
    ).toBeInTheDocument();

    // the lineage table's aria + the sr-only bulk column + the seven
    // column headers, all from the branch
    const table = screen.getByRole("table", { name: en.runLineage.tableAria });
    expect(screen.getByText(en.runLineage.selectBulkColumnSr)).toBeInTheDocument();
    expect(screen.getByText(en.runLineage.bulkColumn)).toBeInTheDocument();
    for (const header of [
      en.runLineage.headerStatus,
      en.runLineage.headerModel,
      en.runLineage.headerDataset,
      en.runLineage.headerCvMean,
      en.runLineage.headerMode,
      en.runLineage.headerSeed,
      en.runLineage.headerCreated,
    ]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }

    // the row aria + the checkbox aria templates, filled with the
    // machine run_id (the pre-flight literals, byte-identical)
    expect(
      screen.getByRole("row", { name: "run run-4f0a9c21b7d3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: "Select run run-4f0a9c21b7d3 for bulk actions",
      }),
    ).toBeInTheDocument();

    // the machine rows: the statuses, the model/dataset identities,
    // the CV mean, the honest dash, the mode, the seed, the stamp
    expect(screen.getByText("completed")).toBeInTheDocument();
    expect(screen.getByText("logistic_regression")).toBeInTheDocument();
    expect(screen.getByText("random_forest")).toBeInTheDocument();
    expect(screen.getAllByText("Walkthrough classification")).toHaveLength(2);
    expect(screen.getByText("0.9123")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("sync")).toBeInTheDocument();
    expect(screen.getAllByText("42")).toHaveLength(2);
    expect(screen.getAllByText("2025-06-01T10:00:00+00:00")).toHaveLength(2);

    // the note under the table rides the branch
    expect(screen.getByText(en.runLineage.tableNote)).toBeInTheDocument();
  });

  it("renders the honest empty state from the dictionary — no fabricated table", async () => {
    runsMocks.list.mockResolvedValue({ runs: [], count: 0 });
    render(<RunLineage />);

    await screen.findByText(en.runLineage.emptyState);
    // the honest zero rides the counted-noun phrase
    expect(screen.getByText("0 runs")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("expands the §15.2 record: the section titles and row labels from the branch, the record values machine", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.detail.mockResolvedValue(FULL_RUN);
    render(<RunLineage />);

    await userEvent.click(
      await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" }),
    );
    expect(runsMocks.detail).toHaveBeenCalledWith("run-4f0a9c21b7d3");

    // the dataset lineage block: the section title + the labels from
    // the branch; the record's own values machine
    const dataset = await screen.findByRole("region", {
      name: en.runLineage.datasetLineageTitle,
    });
    expect(within(dataset).getByText(en.runLineage.labelName)).toBeInTheDocument();
    expect(within(dataset).getByText("Walkthrough classification")).toBeInTheDocument();
    expect(within(dataset).getByText(en.runLineage.labelShape)).toBeInTheDocument();
    expect(within(dataset).getByText("120 × 9")).toBeInTheDocument();
    expect(within(dataset).getByText(en.runLineage.labelSourceFile)).toBeInTheDocument();
    expect(within(dataset).getByText("walkthrough_classification.csv")).toBeInTheDocument();

    // the algorithm block
    const algorithm = screen.getByRole("region", {
      name: en.runLineage.algorithmTitle,
    });
    expect(within(algorithm).getByText(en.runLineage.labelTask)).toBeInTheDocument();
    expect(within(algorithm).getByText("1.2.240")).toBeInTheDocument();

    // the preprocessing block: the boolean word from the branch
    const preprocessing = screen.getByRole("region", {
      name: en.runLineage.preprocessingTitle,
    });
    expect(
      within(preprocessing).getByText(en.runLineage.labelEnabled),
    ).toBeInTheDocument();
    expect(within(preprocessing).getByText(en.runLineage.onWord)).toBeInTheDocument();

    // the hyperparameters block: the yes-word from the branch; the
    // lowercase field-name labels stay page-local machine
    const hyper = screen.getByRole("region", {
      name: en.runLineage.hyperparametersTitle,
    });
    expect(within(hyper).getByText(en.runLineage.labelTuned)).toBeInTheDocument();
    expect(within(hyper).getByText(en.runLineage.yesWord)).toBeInTheDocument();
    expect(within(hyper).getByText("requested")).toBeInTheDocument();
    expect(within(hyper).getByText("best_params")).toBeInTheDocument();

    // the cross-validation block: the labels from the branch; the
    // n_jobs request key machine, its template filled with the
    // machine numbers; the unclamped advisory fallback machine
    const cv = screen.getByRole("region", {
      name: en.runLineage.crossValidationTitle,
    });
    expect(within(cv).getByText(en.runLineage.labelRandomSeed)).toBeInTheDocument();
    expect(within(cv).getByText("42")).toBeInTheDocument();
    expect(within(cv).getByText(en.runLineage.labelParallelism)).toBeInTheDocument();
    expect(within(cv).getByText("unclamped")).toBeInTheDocument();
    expect(within(cv).getByText("1 requested → 1 effective")).toBeInTheDocument();

    // the evaluation block
    const evaluation = screen.getByRole("region", {
      name: en.runLineage.evaluationTitle,
    });
    expect(
      within(evaluation).getByText(en.runLineage.labelPrimaryMetric),
    ).toBeInTheDocument();

    // the model artifact block: the machine field label + the route
    const artifact = screen.getByRole("region", {
      name: en.runLineage.modelArtifactTitle,
    });
    expect(within(artifact).getByText("model_id")).toBeInTheDocument();
    expect(within(artifact).getByText(en.runLineage.labelFetch)).toBeInTheDocument();
    expect(
      within(artifact).getByText("GET /api/v1/ml/trained/model-20250601-0001"),
    ).toBeInTheDocument();

    // the environment block: the Python label carries its Latin token
    const environment = screen.getByRole("region", {
      name: en.runLineage.environmentTitle,
    });
    expect(
      within(environment).getByText(en.runLineage.labelPython),
    ).toBeInTheDocument();
    expect(within(environment).getByText("3.11.9")).toBeInTheDocument();

    // the job reference block: the sync-mode fallback machine
    const job = screen.getByRole("region", {
      name: en.runLineage.jobReferenceTitle,
    });
    expect(within(job).getByText(en.runLineage.labelHistory)).toBeInTheDocument();
    expect(within(job).getByText("sync mode (no job history)")).toBeInTheDocument();
    expect(within(job).getByText("sync mode")).toBeInTheDocument();
  });

  it("reads the G-9 environment card: the aria template + the description from the branch, the record's own field vocabulary machine", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.detail.mockResolvedValue(FULL_RUN);
    runsMocks.environmentCard.mockResolvedValue(ENV_CARD);
    render(<RunLineage />);

    await userEvent.click(
      await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" }),
    );

    // the card lane's title + description ride the branch (the route
    // and the RUN token stay Latin inside the Persian twin too)
    expect(screen.getByText(en.runLineage.envCardTitle)).toBeInTheDocument();
    expect(screen.getByText(en.runLineage.envCardDescription)).toBeInTheDocument();

    // the read action's accessible name: the template filled with the
    // machine run_id (byte-identical to the pre-flight aria)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Read the environment card for run run-4f0a9c21b7d3",
      }),
    );
    await waitFor(() => {
      expect(runsMocks.environmentCard).toHaveBeenCalledWith("run-4f0a9c21b7d3");
    });

    // the card itself stays the stored record's own register: the dt
    // field labels, the honest-absence marker and the derived-nulls
    // sentence all machine.  part30 Phase 12 — the queued part29
    // Phase-G refinement landed: the developer-jargon label "honest
    // nulls" is now the plain machine register "null fields" (the dd
    // sentence still explains why the fields are null).
    await waitFor(() => {
      expect(screen.getByText("pharmaml-environment-card/1")).toBeInTheDocument();
    });
    expect(screen.getByText("schema")).toBeInTheDocument();
    expect(screen.getByText("app version")).toBeInTheDocument();
    expect(screen.getByText("null fields")).toBeInTheDocument();
    expect(screen.queryByText("honest nulls")).not.toBeInTheDocument();
    expect(screen.getByText("— (not captured)")).toBeInTheDocument();
    expect(screen.getByText(/OMP_NUM_THREADS=4/)).toBeInTheDocument();
    expect(
      screen.getByText(/stored environment snapshot predates/),
    ).toBeInTheDocument();
  });

  it("compares the selected runs: the note and summary templates from the branch, the backend's answer machine", async () => {
    runsMocks.list.mockResolvedValue({
      runs: [SUMMARY, { ...SUMMARY, run_id: "run-2", model_name: "random_forest" }],
      count: 2,
    });
    runsMocks.compare.mockResolvedValue(COMPARISON);
    render(<RunLineage />);

    await screen.findByRole("row", { name: "run run-4f0a9c21b7d3" });
    // the note template with the machine selection count in its slot
    expect(
      screen.getByText("Compare the selected (0/8) — the G-7 cross-workflow comparison"),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Select run run-4f0a9c21b7d3 for bulk actions",
      }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select run run-2 for bulk actions" }),
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: en.runLineage.compareButtonAria,
      }),
    );
    await waitFor(() => {
      expect(runsMocks.compare).toHaveBeenCalledWith([
        "run-4f0a9c21b7d3",
        "run-2",
      ]);
    });

    // the summary line: the four-slot template filled with the
    // backend's own schema, count, task and metric
    await waitFor(() => {
      expect(screen.getByText(/2 runs · task classification/)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/dataset ds-20250601-0001 \(120×9\) · target activity/),
    ).toBeInTheDocument();

    // the comparison table: the aria + the five headers from the
    // branch; the best-cv-mean chip from the branch
    expect(
      screen.getByRole("table", { name: en.runLineage.comparisonTableAria }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.runLineage.bestCvMeanChip)).toBeInTheDocument();
    for (const header of [
      en.runLineage.comparisonHeaderRun,
      en.runLineage.comparisonHeaderModel,
      en.runLineage.comparisonHeaderCvMeanStd,
      en.runLineage.comparisonHeaderSeed,
      en.runLineage.comparisonHeaderTuned,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    // the tuned column's boolean words ride the branch
    expect(screen.getByText(en.runLineage.yesWord)).toBeInTheDocument();
    expect(screen.getByText(en.runLineage.noWord)).toBeInTheDocument();

    // the backend's own notice stays machine, verbatim
    expect(screen.getByText(/descriptive comparison only/)).toBeInTheDocument();
  });

  it("renders the trash lane: the heading template + the counted noun, the machine trash rows", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.trash.mockResolvedValue([TRASHED]);
    render(<RunLineage />);

    // the heading: the template with the machine count + the counted
    // noun (en appends the plural suffix only when it is due)
    await screen.findByText("Trash — 1 analysis result");

    // the description + the two mode buttons ride the branch
    expect(screen.getByText(en.runLineage.trashDescription)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.runLineage.restoreModeButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.runLineage.purgeModeButton }),
    ).toBeInTheDocument();

    // the trash checkbox aria template filled with the machine run_id
    expect(
      screen.getByRole("checkbox", { name: "Select trashed run run-9911aabbccdd" }),
    ).toBeInTheDocument();

    // the machine trash row: the model name · the status
    expect(screen.getByText(/random_forest · failed/)).toBeInTheDocument();
  });

  it("surfaces a listing failure through the dictionary prefix with the backend's message machine", async () => {
    runsMocks.list.mockRejectedValue(
      new Error("the backend endpoint is not configured yet"),
    );
    render(<RunLineage />);

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain(en.runLineage.requestFailedPrefix);
    expect(banner.textContent).toContain(
      "the backend endpoint is not configured yet",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows survive", async () => {
    runsMocks.list.mockResolvedValue({ runs: [SUMMARY], count: 1 });
    runsMocks.detail.mockResolvedValue(FULL_RUN);
    render(<RunLineage />);

    await screen.findByText(en.runLineage.cardTitle);

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the card header follows
    expect(screen.getByText(fa.runLineage.cardTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.runLineage.cardDescription)).toBeInTheDocument();
    // the counted-noun phrase: the machine numeral + the fa noun
    expect(screen.getByText("1 اجرا")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.runLineage.refreshAria }),
    ).toBeInTheDocument();

    // the table's aria + the headers follow
    const table = screen.getByRole("table", { name: fa.runLineage.tableAria });
    for (const header of [
      fa.runLineage.headerStatus,
      fa.runLineage.headerModel,
      fa.runLineage.headerDataset,
      fa.runLineage.headerCvMean,
      fa.runLineage.headerMode,
      fa.runLineage.headerSeed,
      fa.runLineage.headerCreated,
    ]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }

    // the row aria template follows, the machine run_id Latin inside
    // the Persian prose
    const faRowName = fa.runLineage.runRowAriaTemplate.replace(
      "{0}",
      SUMMARY.run_id,
    );
    expect(screen.getByRole("row", { name: faRowName })).toBeInTheDocument();
    expect(fa.runLineage.runRowAriaTemplate).toContain("{0}");
    expect(
      screen.getByRole("checkbox", {
        name: fa.runLineage.selectRunAriaTemplate.replace("{0}", SUMMARY.run_id),
      }),
    ).toBeInTheDocument();

    // the machine rows survive the switch
    expect(screen.getByText("logistic_regression")).toBeInTheDocument();
    expect(screen.getByText("completed")).toBeInTheDocument();
    expect(screen.getByText("0.9123")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("2025-06-01T10:00:00+00:00")).toBeInTheDocument();

    // the English names are gone (the switch is real, not additive)
    expect(
      screen.queryByRole("table", { name: en.runLineage.tableAria }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(en.runLineage.cardTitle)).not.toBeInTheDocument();

    // the §15.2 record expands in Persian: the section titles and the
    // labels follow, the record values stay machine
    await userEvent.click(screen.getByRole("row", { name: faRowName }));
    const dataset = await screen.findByRole("region", {
      name: fa.runLineage.datasetLineageTitle,
    });
    expect(within(dataset).getByText(fa.runLineage.labelShape)).toBeInTheDocument();
    expect(within(dataset).getByText("120 × 9")).toBeInTheDocument();
    expect(
      within(dataset).getByText("walkthrough_classification.csv"),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: fa.runLineage.jobReferenceTitle })).toBeInTheDocument();
    // the lowercase field-name labels stay machine page-local
    expect(screen.getByText("requested")).toBeInTheDocument();
    expect(screen.getByText("best_params")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the machine tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.runLineage).sort()).toEqual(
      Object.keys(en.runLineage).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX entities normalized to the rendered characters)
    for (const [key, literal] of Object.entries({
      cardTitle: "Experiment log",
      cardDescription:
        "Every training run's lineage record — the dataset, the configuration, the environment and the model artifact joined per run (the record writes itself when a model trains).",
      requestFailedPrefix: "Request failed:",
      runCountAria: "run count",
      refreshAria: "refresh the experiment log",
      loadingLogState: "loading the experiment log…",
      loadingRecordState: "loading the run record…",
      emptyState:
        "No runs recorded yet — train a model in stage 7 and the lineage records itself.",
      tableNote:
        "The lineage table (newest first) — select a row for the run's full record; failed runs carry their typed error, and the fit-only fields stay honestly absent.",
      tableAria: "Experiment runs",
      selectBulkColumnSr: "Select for bulk actions",
      bulkColumn: "Bulk",
      runRowAriaTemplate: "run {0}",
      selectRunAriaTemplate: "Select run {0} for bulk actions",
      selectTrashRunAriaTemplate: "Select trashed run {0}",
      onWord: "on",
      offWord: "off",
      yesWord: "yes",
      noWord: "no",
      datasetLineageTitle: "Dataset lineage",
      algorithmTitle: "Algorithm",
      preprocessingTitle: "Preprocessing",
      hyperparametersTitle: "Hyperparameters",
      crossValidationTitle: "Cross-validation",
      evaluationTitle: "Evaluation",
      modelArtifactTitle: "Model artifact",
      environmentTitle: "Environment",
      jobReferenceTitle: "Job reference",
      nJobsTemplate: "{0} requested → {1} effective",
      noArtifactState:
        "No model artifact — the run never produced one (never invented).",
      envCardTitle: "The G-9 environment card",
      envCardDescription:
        "GET /api/v1/runs/{run_id}/environment-card — provenance built FROM the stored record (the environment captured at training time, the seed, the hashed configuration echo): a card read years later describes the RUN’s environment, not the reader’s.",
      readEnvCardAriaTemplate: "Read the environment card for run {0}",
      readEnvCardButton: "Read the card",
      readingEnvCardLabel: "Reading…",
      compareSelectedNoteTemplate:
        "Compare the selected ({0}/8) — the G-7 cross-workflow comparison",
      compareButtonAria: "Compare the selected runs through the G-7 lane",
      compareButton: "Compare the selected",
      comparingLabel: "Comparing…",
      comparisonTableAria: "The G-7 run comparison",
      comparisonSummaryTemplate: "{0} — {1} runs · task {2} · metric {3}",
      comparisonDatasetPrefixTemplate: "dataset {0}",
      comparisonDatasetTargetTemplate: "target {0}",
      bestCvMeanChip: "best cv mean",
      comparisonHeaderRun: "run",
      comparisonHeaderModel: "model",
      comparisonHeaderCvMeanStd: "cv mean ± std",
      comparisonHeaderSeed: "seed",
      comparisonHeaderTuned: "tuned",
      trashHeadingTemplate: "Trash — {0} {1}",
      analysisResultNoun: "analysis result",
      trashDescription:
        "Bulk-deleted runs stay here, restorable; the permanent purge never touches the model artifact, the job history or the dataset they reference.",
      restoreModeButton: "Restore mode",
      purgeModeButton: "Permanently-delete mode",
    })) {
      expect((en.runLineage as Record<string, string>)[key]).toBe(literal);
    }

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.runLineage.envCardDescription).toContain(
      "GET /api/v1/runs/{run_id}/environment-card",
    );
    expect(fa.runLineage.envCardDescription).toContain("RUN");
    expect(fa.runLineage.envCardTitle).toContain("G-9");
    expect(fa.runLineage.compareSelectedNoteTemplate).toContain("G-7");
    expect(fa.runLineage.compareButtonAria).toContain("G-7");
    expect(fa.runLineage.comparisonTableAria).toContain("G-7");
    expect(fa.runLineage.headerCvMean).toContain("CV");
    expect(fa.runLineage.labelCvMean).toContain("CV");
    expect(fa.runLineage.bestCvMeanChip).toContain("CV");
    expect(fa.runLineage.labelPython).toContain("Python");

    // the templates keep their positional slots in both locales
    expect(fa.runLineage.comparisonSummaryTemplate).toContain("{0}");
    expect(fa.runLineage.comparisonSummaryTemplate).toContain("{3}");
    expect(fa.runLineage.trashHeadingTemplate).toContain("{1}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.runLineage)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
