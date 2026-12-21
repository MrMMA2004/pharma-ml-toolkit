import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacteriologyPage } from "@/features/bacteriology/BacteriologyPage";
import { amrApi } from "@/services/amr/client";
import { artifactsApi } from "@/services/artifacts/client";
import type { Dictionary } from "@/services/i18n";
import { en, fa, fmt, fmt2, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r557 — the thirty-rounds firing continuing) — the
 * Bacteriology & AMR page-body's ML stage lane, the ``amrMl`` branch:
 * the leakage-controlled training card (its title and description, the
 * task label over the machine task options, the features lead with its
 * machine gene list, the generate/train button pairs with their busy
 * labels, the loaded-cohort headline with its five subject-count
 * labels, the per-split metrics table's caption, seven headers and
 * empty state, the seven-slot leakage-report template with its six
 * verdict wordings, and the amr-ml-roc figure card's call-site title,
 * description and demo-seed label — the shared figure card's own
 * chrome keeps its ``amrGenomics`` ride from r556) — every chrome
 * surface rides the live locale, asserted from the LIVE dictionaries
 * with the English values byte-identical to the stage's pre-flight
 * literals (the frozen anchors below). Every VALUE stays machine: the
 * model/metric vocabulary (the task registry's organism +
 * antimicrobial names and feature gene symbols, the train/holdout/
 * external-site-B split names, the measured accuracy/balanced-
 * accuracy/sensitivity/specificity/AUROC numbers and the
 * train-calibrated decision threshold, the subject counts), the
 * honest queued-state wording the backend itself answers (the SYNTHETIC
 * cohort note, the run caveat, and the routes' own honest refusal
 * strings — verbatim), and the backend's own route paths (GET
 * /api/v1/amr/ml/tasks, POST /api/v1/amr/ml/cohort, POST
 * /api/v1/amr/ml/train, and POST /api/v1/amr/figures/{family} with the
 * amr-ml-roc family token) — so only the chrome localizes. Services
 * are mocked at the network boundary only; the page, its stage
 * machine, the lane components and the DOM are the real ones.
 */

const amrMocks = vi.hoisted(() => ({
  status: vi.fn(),
  mlTasks: vi.fn(),
  generateMlCohort: vi.fn(),
  trainMl: vi.fn(),
  amrFigure: vi.fn(),
}));
vi.mock("@/services/amr/client", () => ({
  amrApi: {
    status: amrMocks.status,
    mlTasks: amrMocks.mlTasks,
    generateMlCohort: amrMocks.generateMlCohort,
    trainMl: amrMocks.trainMl,
    amrFigure: amrMocks.amrFigure,
  },
}));

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: vi.fn(async () => []) },
}));

// r684: the figures' download rides the REAL save lane — the module
// mock answers the SavedArtifact shape directly
const saveMocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveMocks.save,
}));

const statusMock = vi.mocked(amrApi.status);
const tasksMock = vi.mocked(amrApi.mlTasks);
const cohortMock = vi.mocked(amrApi.generateMlCohort);
const trainMock = vi.mocked(amrApi.trainMl);
const figureMock = vi.mocked(amrApi.amrFigure);
const downloadMock = vi.mocked(artifactsApi.download);

const STATUS = {
  engine_version: "1.1.0-part26-phase12",
  modules: {},
  boundary: "research boundary",
};

/** The backend's own ML task registry (the machine payload): the
 *  supported organism × antimicrobial tasks with their feature-gene
 *  marker vocabulary and the deterministic label rules. */
const ML_TASKS = [
  {
    tax_id: 562,
    organism: "Escherichia coli",
    antimicrobial: "ceftriaxone",
    feature_genes: ["blaCTX-M", "blaSHV", "blaTEM"],
    label_rule:
      "any feature gene present -> non-susceptible (deterministic; every 13th isolate carries a documented discordance flip)",
  },
  {
    tax_id: 1372,
    organism: "Enterococcus faecalis",
    antimicrobial: "vancomycin",
    feature_genes: ["vanA", "vanB"],
    label_rule:
      "any feature gene present -> non-susceptible (deterministic; every 13th isolate carries a documented discordance flip)",
  },
];

/** The backend's own cohort answer (the machine payload): the task
 *  headline, the subject-site counts, and the honest SYNTHETIC note. */
const COHORT = {
  task: "Escherichia coli + ceftriaxone",
  tax_id: 562,
  antimicrobial: "ceftriaxone",
  feature_genes: ["blaCTX-M", "blaSHV", "blaTEM"],
  n_rows: 64,
  n_subjects: 40,
  n_internal_subjects: 30,
  n_external_subjects: 10,
  n_discordant: 5,
  seed: 20261202,
  synthetic: true,
  note: "SYNTHETIC ML cohort — deterministic (seeded), clearly labelled, for tests/demo mode only; no real patient or laboratory data, and no clinical claim rides any metric.",
};

/** The backend's own training-run answer (the machine payload): the
 *  three splits with their measured metrics (the external site-B AUROC
 *  honestly null), the leakage report's checked assertions, and the
 *  honest SYNTHETIC caveat. */
const RUN = {
  // the two optional-typing fields the view interface carries
  hyperparameters: { n_estimators: 400 },
  boundary:
    "research modeling only — never a clinical system",
  run_index: 1,
  decision_threshold: 0.5,
  metrics: [
    {
      split: "train",
      n_isolates: 42,
      n_subjects: 24,
      n_positive: 20,
      accuracy: 0.9,
      balanced_accuracy: 0.9,
      sensitivity: 0.933,
      specificity: 0.875,
      ppv: 0.9,
      npv: 0.9,
      auroc: 0.961,
    },
    {
      split: "holdout",
      n_isolates: 14,
      n_subjects: 6,
      n_positive: 7,
      accuracy: 0.857,
      balanced_accuracy: 0.857,
      sensitivity: 0.875,
      specificity: 0.833,
      ppv: 0.875,
      npv: 0.857,
      auroc: 0.929,
    },
    {
      split: "external-site-B",
      n_isolates: 8,
      n_subjects: 10,
      n_positive: 3,
      accuracy: 0.75,
      balanced_accuracy: 0.75,
      sensitivity: 0.667,
      specificity: 0.8,
      ppv: 0.667,
      npv: 0.75,
      auroc: null,
    },
  ],
  leakage_report: {
    n_train_subjects: 24,
    n_holdout_subjects: 6,
    n_external_subjects: 10,
    subject_overlap: [],
    subject_overlap_empty: true,
    external_in_train: false,
    repeat_isolates_grouped: true,
    n_discordant_rows: 5,
    split_policy: "subject-holdout",
    label_source: "known-phenotype",
    feature_set: "one-hot SNV matrix",
  },
  caveat:
    "SYNTHETIC cohort metrics — demo mode only; no clinical claim. The licensed-table known-answer suite remains the standing clinical-validation gate.",
};

/** The amr-ml-roc figure answer (the machine payload): the artifact
 *  metadata + the stats companion the route attaches (the per-split
 *  evaluation rows the headline composer renders — the external AUROC
 *  honestly absent). */
const ROC_ARTIFACT = {
  artifact_id: "ART-000007",
  kind: "figure",
  filename: "amr-ml-roc.png",
  content_type: "image/png",
  size_bytes: 24576,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab",
  created_at: "2026-12-09T12:00:00+00:00",
  meta: {
    family: "amr-ml-roc",
    splits: [
      { split: "holdout", n: 14, auroc: 0.929 },
      { split: "external-site-B", n: 8 },
    ],
  },
  provenance: { workflow: "bacteriology-amr" },
  download_url: "/api/v1/artifacts/ART-000007/download",
};

/** The stage's nav label from the LIVE stage vocabulary (the shell
 *  rides the live locale — the drive follows it in both locales). */
function stageLabel(dictionary: Dictionary): string {
  return dictionary.stageVocabulary["bacteriology-amr"].ml.label;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Click the shell nav button for a stage label ("8 · AMR ML"). */
async function gotoStage(label: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\d+ · ${escapeRegex(label)}$`),
    }),
  );
}

/** Render the page and open the ML stage. */
async function renderAtStage(label?: string): Promise<void> {
  render(<BacteriologyPage />);
  if (label !== undefined) {
    await gotoStage(label);
  }
}

beforeEach(() => {
  statusMock.mockReset().mockResolvedValue(STATUS);
  tasksMock.mockReset().mockResolvedValue(ML_TASKS);
  cohortMock.mockReset();
  trainMock.mockReset();
  figureMock.mockReset();
  downloadMock.mockReset();
  saveMocks.save.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:amr-figure");
  URL.revokeObjectURL = vi.fn();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the AMR ML stage lane under the live locale (phase 6 r557)", () => {
  it("renders the ML chrome from the dictionary with the idle states", async () => {
    await renderAtStage(stageLabel(en));
    await waitFor(() => {
      expect(tasksMock).toHaveBeenCalled();
    });

    // the training card's chrome rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(screen.getByText(en.amrMl.title)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.description)).toBeInTheDocument();
    // the task select rides the dictionary label; its options render
    // the MACHINE task names (the backend's own registry vocabulary)
    const taskSelect = screen.getByLabelText(en.amrMl.taskLabel);
    expect(taskSelect).toHaveValue("0");
    expect(
      within(taskSelect).getByText("Escherichia coli + ceftriaxone"),
    ).toBeInTheDocument();
    expect(
      within(taskSelect).getByText("Enterococcus faecalis + vancomycin"),
    ).toBeInTheDocument();
    // the features lead rides the dictionary template with the
    // machine gene list in its slot
    expect(
      screen.getByText(fmt(en.amrMl.featuresTemplate, "blaCTX-M, blaSHV, blaTEM")),
    ).toBeInTheDocument();
    // the generate pair is armed; the train pair waits for a cohort
    expect(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    ).toBeDisabled();

    // the ROC figure card's call-site chrome rides the dictionary;
    // the shared card's own chrome keeps its amrGenomics ride
    const rocCard = (
      screen.getByText(en.amrMl.rocTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    expect(
      within(rocCard).getByText(en.amrMl.rocDescription),
    ).toBeInTheDocument();
    expect(
      within(rocCard).getByRole("button", { name: en.amrMl.rocSeedLabel }),
    ).toBeInTheDocument();
    const familySelect = within(rocCard).getByLabelText(
      en.amrGenomics.figureFamilyLabel,
    );
    expect(familySelect).toHaveValue("amr-ml-roc"); // the machine family token
    expect(
      within(familySelect).getByText(en.amrGenomics.familyLabelAmrMlRoc),
    ).toBeInTheDocument();
    expect(
      within(rocCard).getByRole("button", {
        name: en.amrGenomics.renderButton,
      }),
    ).toBeEnabled();

    // no request yet — the lane never fires un-armed
    expect(cohortMock).not.toHaveBeenCalled();
    expect(trainMock).not.toHaveBeenCalled();
    expect(figureMock).not.toHaveBeenCalled();
  });

  it("drives the synthetic-cohort generation: the machine request, the loaded headline, the five counts, the honest note", async () => {
    cohortMock.mockResolvedValueOnce(COHORT);
    await renderAtStage(stageLabel(en));

    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    );

    // the request rides the backend's own shape — the machine task
    // pair from the selected registry row
    await waitFor(() => {
      expect(cohortMock).toHaveBeenCalledWith({
        tax_id: 562,
        antimicrobial: "ceftriaxone",
      });
    });

    // the loaded-cohort headline rides the dictionary template with
    // the machine task string in its slot
    expect(
      screen.getByText(
        fmt(en.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    // the five subject-count labels ride the dictionary; the counts
    // themselves stay machine
    for (const label of [
      en.amrMl.isolatesLabel,
      en.amrMl.subjectsLabel,
      en.amrMl.internalLabel,
      en.amrMl.externalLabel,
      en.amrMl.discordantLabel,
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("64")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    // the backend's own honest SYNTHETIC note stays machine, verbatim
    expect(screen.getByText(COHORT.note)).toBeInTheDocument();
    // the cohort gates the train pair open
    expect(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    ).toBeEnabled();
  });

  it("drives the training: the machine metrics table and the leakage report under the dictionary templates", async () => {
    cohortMock.mockResolvedValueOnce(COHORT);
    trainMock.mockResolvedValueOnce(RUN);
    await renderAtStage(stageLabel(en));

    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    );
    expect(
      await screen.findByText(
        fmt(en.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    );

    // the request rides the backend's own shape — the machine
    // organism/antimicrobial pair from the task row
    await waitFor(() => {
      expect(trainMock).toHaveBeenCalledWith({
        organism: "Escherichia coli",
        antimicrobial: "ceftriaxone",
      });
    });

    // the metrics table rides the dictionary caption + headers; the
    // split names and the measured numbers stay machine
    expect(screen.getByText(en.amrMl.metricsCaption)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.splitHeader)).toBeInTheDocument();
    expect(
      screen.getByText(en.amrMl.isolatesHeader, { selector: "th" }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.accuracyHeader)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.balancedAccHeader)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.sensHeader)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.specHeader)).toBeInTheDocument();
    expect(screen.getByText(en.amrMl.aurocHeader)).toBeInTheDocument();
    expect(screen.getByText("train")).toBeInTheDocument();
    expect(screen.getByText("holdout")).toBeInTheDocument();
    expect(screen.getByText("external-site-B")).toBeInTheDocument();
    expect(screen.getAllByText("0.900")).toHaveLength(2);
    expect(screen.getAllByText("0.857")).toHaveLength(2);
    expect(screen.getByText("0.929")).toBeInTheDocument();
    // the honestly-null external AUROC renders the em dash, machine
    expect(screen.getByText("—")).toBeInTheDocument();

    // the leakage report rides the seven-slot dictionary template with
    // the verdict wordings from the branch and the machine counts and
    // threshold in its slots
    expect(
      screen.getByText(
        fmtN(en.amrMl.leakageReportTemplate, [
          en.amrMl.overlapNone,
          en.amrMl.externalNoHeldOut,
          en.amrMl.repeatYesVerified,
          "24",
          "6",
          "10",
          "0.500",
        ]),
      ),
    ).toBeInTheDocument();
    // the backend's own honest caveat stays machine, verbatim
    expect(screen.getByText(RUN.caveat)).toBeInTheDocument();
    // the populated table never renders the empty state
    expect(screen.queryByText(en.amrMl.metricsEmpty)).not.toBeInTheDocument();
  });

  it("renders the empty state from the dictionary when the run carries no metrics", async () => {
    cohortMock.mockResolvedValueOnce(COHORT);
    trainMock.mockResolvedValueOnce({ ...RUN, metrics: [] });
    await renderAtStage(stageLabel(en));

    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    );
    expect(
      await screen.findByText(
        fmt(en.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    );

    // the honest empty state rides the dictionary
    expect(
      await screen.findByText(en.amrMl.metricsEmpty),
    ).toBeInTheDocument();
  });

  it("rides the busy labels from the dictionary while the lane runs", async () => {
    cohortMock.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage(stageLabel(en));
    const generateButton = screen.getByRole("button", {
      name: en.amrMl.generateCohortButton,
    });

    await userEvent.click(generateButton);
    // the busy label rides the dictionary; both actions disarm themselves
    expect(screen.getByText(en.amrMl.generatingLabel)).toBeInTheDocument();
    expect(generateButton).toBeDisabled();
    expect(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    ).toBeDisabled();
    // the never-resolved gate fired exactly one request
    expect(cohortMock).toHaveBeenCalledTimes(1);
  });

  it("renders the backend's honest refusal verbatim through the shared error surface, then retries", async () => {
    cohortMock.mockRejectedValue(
      new Error(
        "no supported ML task for tax_id 999 + 'ceftriaxone' — supported tasks: " +
          "Acinetobacter baumannii + meropenem; Enterococcus faecalis + vancomycin",
      ),
    );
    await renderAtStage(stageLabel(en));

    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    );

    // the backend's own error string stays machine, verbatim
    expect(
      await screen.findByText(/no supported ML task for tax_id 999/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/supported tasks:/i)).toBeInTheDocument();

    // the retry re-fires the same machine request
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(cohortMock).toHaveBeenCalledTimes(2);
    });
  });

  it("round-trips the amr-ml-roc figure: the request, the artifact line, the machine headline, the digest-verified download", async () => {
    figureMock.mockResolvedValueOnce(ROC_ARTIFACT);
    saveMocks.save.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "amr-ml-roc.png",
      path: null,
      size_bytes: 9,
      sha256: ROC_ARTIFACT.sha256,
      actual_sha256: ROC_ARTIFACT.sha256,
      digest_verified: true,
      read_back_verified: null,
      cancelled: false,
    });
    await renderAtStage(stageLabel(en));

    const rocCard = (
      screen.getByText(en.amrMl.rocTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(rocCard).getByRole("button", {
        name: en.amrGenomics.renderButton,
      }),
    );

    // the request rides the backend's own figure route shape with the
    // machine amr-ml-roc family token
    await waitFor(() => {
      expect(figureMock).toHaveBeenCalledWith(
        "amr-ml-roc",
        expect.objectContaining({ format: "PNG" }),
      );
    });
    // the artifact line rides the shared card's dictionary template
    // with the machine values carried through verbatim
    expect(
      await screen.findByText(
        fmtN(en.amrGenomics.artifactLineTemplate, [
          "amr-ml-roc.png",
          "24,576",
          "ab12cd34ef56ab12",
          "ART-000007",
        ]),
      ),
    ).toBeInTheDocument();
    // the stats companion's headline stays machine (the MEASURED
    // report rule — the per-split evaluation rows the route attaches)
    expect(
      screen.getByText("holdout: n=14, AUROC=0.929 · external-site-B: n=8, AUROC=—"),
    ).toBeInTheDocument();
    // the route note rides the shared card's dictionary template with
    // the machine family token and the localized caption
    expect(
      within(rocCard).getByText(
        fmt2(
          en.amrGenomics.routeNoteTemplate,
          "amr-ml-roc",
          en.amrGenomics.familyCaptionAmrMlRoc,
        ),
      ),
    ).toBeInTheDocument();

    // the digest-verified download (the handler-composed status
    // stays machine)
    await userEvent.click(
      within(rocCard).getByRole("button", {
        name: en.amrGenomics.downloadButton,
      }),
    );
    await waitFor(() => {
      expect(saveMocks.save).toHaveBeenCalledWith({
        artifact_id: "ART-000007",
        filename: "amr-ml-roc.png",
        sha256: ROC_ARTIFACT.sha256,
      });
    });
    expect(
      await screen.findByText(
        "downloaded amr-ml-roc.png (digest verified ab12cd34ef56ab12…)",
      ),
    ).toBeInTheDocument();
  });

  it("drives the demo seed: the real cohort + train requests fire, then the seeded note renders", async () => {
    cohortMock.mockResolvedValue(COHORT);
    trainMock.mockResolvedValue(RUN);
    await renderAtStage(stageLabel(en));

    const rocCard = (
      screen.getByText(en.amrMl.rocTitle)
    ).closest("div.rounded-lg") as HTMLElement;
    await userEvent.click(
      within(rocCard).getByRole("button", { name: en.amrMl.rocSeedLabel }),
    );

    // the seed runs the honest prep: the synthetic cohort for the
    // machine task pair (with the machine subject count), then the
    // training call
    await waitFor(() => {
      expect(cohortMock).toHaveBeenCalledWith({
        tax_id: 562,
        antimicrobial: "ceftriaxone",
        n_subjects: 40,
      });
      expect(trainMock).toHaveBeenCalledWith({
        organism: "Escherichia coli",
        antimicrobial: "ceftriaxone",
      });
    });
    // the seeded note rides the shared card's dictionary key
    expect(
      await screen.findByText(en.amrGenomics.seededNote),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    cohortMock.mockResolvedValueOnce(COHORT);
    trainMock.mockResolvedValueOnce(RUN);
    await renderAtStage(stageLabel(en));

    // run the cohort + training lanes
    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.generateCohortButton }),
    );
    expect(
      await screen.findByText(
        fmt(en.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.amrMl.trainButton }),
    );
    expect(screen.getAllByText("0.900")).toHaveLength(2);

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the chrome follows the live locale
    expect(screen.getByText(fa.amrMl.title)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.amrMl.taskLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrMl.generateCohortButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.amrMl.trainButton }),
    ).toBeInTheDocument();
    // the loaded-cohort headline rides the Persian template with the
    // machine task string in its slot
    expect(
      screen.getByText(
        fmt(fa.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    // the leakage report rides the Persian template with the Persian
    // verdict wordings and the machine counts + threshold
    expect(
      screen.getByText(
        fmtN(fa.amrMl.leakageReportTemplate, [
          fa.amrMl.overlapNone,
          fa.amrMl.externalNoHeldOut,
          fa.amrMl.repeatYesVerified,
          "24",
          "6",
          "10",
          "0.500",
        ]),
      ),
    ).toBeInTheDocument();
    // every VALUE stays machine: the split names, the measured
    // metrics, the null-AUROC dash, the honest caveat
    expect(screen.getByText("train")).toBeInTheDocument();
    expect(screen.getByText("external-site-B")).toBeInTheDocument();
    expect(screen.getAllByText("0.900")).toHaveLength(2);
    expect(screen.getByText("0.929")).toBeInTheDocument();
    expect(screen.getByText(RUN.caveat)).toBeInTheDocument();
    // the English chrome is gone
    expect(screen.queryByText(en.amrMl.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrMl.generateCohortButton }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the task registry, the task switch, the cohort drive", async () => {
    cohortMock.mockResolvedValueOnce(COHORT);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await renderAtStage(stageLabel(fa));

    // the Persian chrome renders from the start; the features lead
    // carries its machine gene list Latin inside the Persian prose
    expect(screen.getByText(fa.amrMl.title)).toBeInTheDocument();
    expect(screen.getByText(fa.amrMl.description)).toBeInTheDocument();
    const faTaskSelect = screen.getByLabelText(fa.amrMl.taskLabel);
    expect(
      within(faTaskSelect).getByText("Escherichia coli + ceftriaxone"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.amrMl.featuresTemplate, "blaCTX-M, blaSHV, blaTEM")),
    ).toBeInTheDocument();

    // the cohort drive under the Persian chrome: the request payload
    // is byte-for-byte the machine shape
    await userEvent.click(
      screen.getByRole("button", { name: fa.amrMl.generateCohortButton }),
    );
    await waitFor(() => {
      expect(cohortMock).toHaveBeenCalledWith({
        tax_id: 562,
        antimicrobial: "ceftriaxone",
      });
    });
    // the loaded headline rides the Persian template with the machine
    // task string; the honest note stays machine
    expect(
      await screen.findByText(
        fmt(fa.amrMl.cohortLoadedTemplate, "Escherichia coli + ceftriaxone"),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(COHORT.note)).toBeInTheDocument();

    // switching the task select follows the machine registry row: the
    // features lead re-renders the machine gene list
    await userEvent.selectOptions(faTaskSelect, "1");
    expect(
      screen.getByText(fmt(fa.amrMl.featuresTemplate, "vanA, vanB")),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(screen.queryByText(en.amrMl.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.amrMl.generateCohortButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r557 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.amrMl).sort()).toEqual(
      Object.keys(en.amrMl).sort(),
    );
    expect(Object.keys(en.amrMl)).toHaveLength(33);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.amrMl.title).toBe(
      "AMR machine learning — leakage-controlled training",
    );
    expect(en.amrMl.description).toBe(
      "The organism-gated genotype→phenotype prediction lane: the split is grouped by subject (repeat isolates never span sides), the external site-B cohort is held out of training, and the decision threshold is calibrated on the training split only. Cohorts are clearly-labelled SYNTHETIC demo data — no clinical claim.",
    );
    expect(en.amrMl.featuresTemplate).toBe("features: {0}");
    expect(en.amrMl.generatingLabel).toBe("Generating…");
    expect(en.amrMl.generateCohortButton).toBe("Generate the synthetic cohort");
    expect(en.amrMl.trainingLabel).toBe("Training…");
    expect(en.amrMl.trainButton).toBe("Train the model");
    expect(en.amrMl.cohortLoadedTemplate).toBe("{0} — SYNTHETIC cohort loaded");
    expect(en.amrMl.metricsCaption).toBe(
      "Per-split model metrics (train / holdout / external site-B)",
    );
    expect(en.amrMl.metricsEmpty).toBe("no metrics");
    expect(en.amrMl.leakageReportTemplate).toBe(
      "Leakage report — train/holdout subject overlap: {0}; external site in training: {1}; repeat isolates grouped: {2}; subjects train/holdout/external: {3}/{4}/{5}; decision threshold (train-calibrated): {6}.",
    );
    expect(en.amrMl.overlapNone).toBe("none (verified)");
    expect(en.amrMl.overlapLeaked).toBe("LEAKED");
    expect(en.amrMl.externalYesLeak).toBe("yes (LEAK)");
    expect(en.amrMl.externalNoHeldOut).toBe("no (held out)");
    expect(en.amrMl.repeatYesVerified).toBe("yes (verified)");
    expect(en.amrMl.repeatNo).toBe("no");
    expect(en.amrMl.rocTitle).toBe("AMR ML ROC / PR figure");
    expect(en.amrMl.rocDescription).toBe(
      "The amr-ml-roc family over this session's latest training run: the ROC and precision-recall curves plus the calibration context, drawn from the run's REAL per-row evaluation scores (holdout + external site-B — train rows are deliberately not an evaluation surface). No trained run yet answers with the honest 422; the demo seed below generates the synthetic cohort and trains the model.",
    );
    expect(en.amrMl.rocSeedLabel).toBe(
      "Train the demo model (Escherichia coli + ceftriaxone, synthetic)",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.amrMl.description).toContain("site-B");
    expect(fa.amrMl.description).toContain("SYNTHETIC");
    expect(fa.amrMl.cohortLoadedTemplate).toContain("SYNTHETIC");
    expect(fa.amrMl.metricsCaption).toContain("train / holdout / external site-B");
    expect(fa.amrMl.leakageReportTemplate).toContain("train/holdout");
    expect(fa.amrMl.leakageReportTemplate).toContain("train/holdout/external");
    expect(fa.amrMl.aurocHeader).toContain("AUROC");
    expect(fa.amrMl.rocDescription).toContain("amr-ml-roc");
    expect(fa.amrMl.rocDescription).toContain("422");
    expect(fa.amrMl.rocDescription).toContain("holdout");
    expect(fa.amrMl.rocDescription).toContain("external site-B");
    expect(fa.amrMl.rocDescription).toContain("train");
    expect(fa.amrMl.rocSeedLabel).toContain("Escherichia coli");
    expect(fa.amrMl.rocSeedLabel).toContain("ceftriaxone");

    // the Persian is real Persian (every value carries Arabic-script
    // characters — the metric token rides Latin inside its header)
    for (const key of Object.keys(fa.amrMl)) {
      expect(
        fa.amrMl[key as keyof typeof fa.amrMl],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the training busy label)
    expect(fa.amrMl.trainingLabel).toBe("در حالِ آموزش…");
  });
});
