import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";
import type {
  DdiResponse,
  NlmeFitSyncResponse,
  PoppkDiagnosticsView,
} from "@/services/pkpd/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r553 — the thirty-rounds firing continuing) — the
 * PK/PD page-body's Diagnostics stage lane rides the live locale
 * through the ``pkpdDiagnostics`` branch: the model-diagnostics
 * card's title/description/empty state with the terminal-phase
 * regression pair and the steady-state/population templates, the DDI
 * risk-assessment card's mode/sample/scalar chrome with the assess
 * pair, the inhibition + qualification verdict templates and the
 * network table's headers, and the NLME estimation card's source/
 * mode/demo-knob/records chrome with the fit verdict's templates, the
 * poppk sub-card and its computed line — while every VALUE stays
 * machine: the model names (NLME, Adam), the AIC/BIC-class metric
 * keys (ofv, AIC, BIC, GMFE, eta_ka, eta_cl, eta_v, Ω condition
 * number, PRED/IPRED/CWRES, theta), the backend's own route paths
 * (POST /api/v1/pkpd/ddi, POST /api/v1/pkpd/nlme/fit, POST
 * /api/v1/pkpd/nlme/diagnostics) and plot vocabulary, the option
 * tokens (inhibition, qualification, demo, records, job, sync), the
 * classification strings, the ki_source verdicts, and the network's
 * own perpetrator/route rows and counts — so only the chrome
 * localizes. The English values are byte-identical to the stage's
 * pre-flight literals; the Persian is a real translation under the
 * flight-1 rules (the machine tokens stay Latin inside the Persian
 * prose). Services are mocked at the network boundary only; the
 * page, its state machines, and the DOM are the real ones.
 *
 * The stage drive is the user's own: the shell's number-prefixed nav
 * button ("6 · Diagnostics" — the stageVocabulary label under the
 * live locale).
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  ddi: vi.fn(),
  nlmeFit: vi.fn(),
  nlmeDiagnostics: vi.fn(),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  // the real module keeps its types + validators (the page narrows
  // through the REAL parse helpers); only the four networked calls
  // the stage rides are mocked
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      ddi: pkpdMocks.ddi,
    },
    pkpdNlmeApi: {
      ...actual.pkpdNlmeApi,
      nlmeFit: pkpdMocks.nlmeFit,
      nlmeDiagnostics: pkpdMocks.nlmeDiagnostics,
    },
  };
});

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

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

/** The inhibition lane's verdict, as the route answers the
 *  strong-inhibition sample (ki 1 · [I] 10 · the observed anchor 11):
 *  the engine's own FDA-2020 answer with the Guest window + the
 *  observed anchor's own category. */
const INHIBITION_ANSWER = {
  mode: "inhibition",
  ki: 1,
  ki_source: "direct",
  inhibitor_conc: 10,
  fm: 1,
  r_inhibition: 11,
  clint_multiplier: 0.0909,
  auc_ratio: 11,
  classification: "strong inhibitor",
  observed: {
    ratio: 11,
    guest_limits: { lower: 8.9525, upper: 11.6125 },
    within_guest: true,
    within_twofold: true,
    classification: "strong inhibitor",
    qualification: {
      n: 1,
      gmfe: 0.05,
      fraction_within_twofold: 1,
      fraction_within_guest: 1,
    },
  },
  network: null,
} as unknown as DdiResponse;

/** The include-network variant: the real 34-record digoxin P-gp
 *  table with one full row and one honest absent-ratio row. */
const NETWORK_ANSWER = {
  ...INHIBITION_ANSWER,
  network: {
    victim: "digoxin",
    n_records: 34,
    groups: [
      {
        perpetrator: "amiodarone",
        route: "oral",
        n: 8,
        median_auc_ratio: 2.5,
        min_auc_ratio: 1.8,
        max_auc_ratio: 3.2,
        median_cmax_ratio: 1.4,
      },
      {
        perpetrator: "clarithromycin",
        route: "oral",
        n: 6,
        median_auc_ratio: null,
        min_auc_ratio: null,
        max_auc_ratio: null,
        median_cmax_ratio: 1.9,
      },
    ],
  },
} as unknown as DdiResponse;

/** The qualification lane's answer: the GMFE scorecard over three
 *  pasted ratio pairs. */
const QUALIFICATION_ANSWER = {
  mode: "qualification",
  n_pairs: 3,
  metrics: {
    n: 3,
    gmfe: 0.1802,
    fraction_within_twofold: 0.6667,
    fraction_within_guest: 0.8889,
  },
  network: null,
} as unknown as DdiResponse;

/** The demo lane's sync fit verdict, as the route answers it (seed
 *  42, 8 subjects, 300 Adam steps). */
const NLME_ANSWER = {
  mode: "sync",
  fit: {
    theta: { tka: 0.14, tcl: 1.71, tv: 3.98 },
    omega: { ka: 0.08, cl: 0.06, v: 0.03 },
    sigma: { add: 0.001, prop: 0.098 },
    ofv: 512.3,
    n_iterations: 300,
    history: [880.2, 640.5, 512.3],
    n_subjects: 8,
    n_observations: 80,
    n_parameters: 8,
    aic: 528.3,
    bic: 547.9,
  },
  diagnostics: {
    eta_shrinkage_pct: { eta_ka: 12.5, eta_cl: 8.3, eta_v: 19.1 },
    omega_condition_number: 2.41,
    gof: { rmse: 0.11, mean_error: 0.002 },
  },
  truth: { tka: 0.0, tcl: 1.609, tv: 3.912 },
  recovery: { tka: 0.14, tcl: 0.096, tv: 0.072 },
  etas: [
    { ID: 1, eta_ka: 0.12, eta_cl: -0.09, eta_v: 0.03 },
    { ID: 2, eta_ka: -0.05, eta_cl: 0.14, eta_v: -0.02 },
  ],
  predictions: [
    { ID: 1, TIME: 0.5, DV: 4.2, PRED: 4.1, IPRED: 4.15, CWRES: 0.12 },
  ],
} as unknown as NlmeFitSyncResponse;

/** The poppk diagnostics answer: the eta/epsilon shrinkage blocks the
 *  pasted parameter tables earn. */
const POPPK_ANSWER = {
  computed: ["eta_shrinkage", "omega_condition_number", "epsilon_shrinkage"],
  eta_shrinkage_pct: { eta_ka: 22.5, eta_cl: 4.2 },
  condition_number: 3.14,
  gof: { rmse: 0.21 },
  epsilon_shrinkage_pct: 7.8,
} as unknown as PoppkDiagnosticsView;

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca"], backend: "pk" },
      {
        group: "estimation",
        routes: ["/nlme/fit", "/nlme/diagnostics"],
        backend: "nlme",
      },
    ],
  });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset();
  datasetsMocks.column.mockReset();
  pkpdMocks.ddi.mockReset();
  pkpdMocks.nlmeFit.mockReset();
  pkpdMocks.nlmeDiagnostics.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the stage the way a user does: the number-prefixed nav
 *  button, under the live locale's stageVocabulary label. */
async function gotoDiagnostics(label = "Diagnostics"): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: `6 · ${label}` }));
}

/** Render the page and open the Diagnostics stage (English). */
async function renderAndOpen(): Promise<void> {
  render(<PKPDPage />);
  await gotoDiagnostics("Diagnostics");
}

/** The scalar-param labels render their hint INSIDE the <label> (the
 *  ParamInput pattern), so the label's full text carries the hint — the
 *  exact-string getByLabelText misses. The DdiVerdictCard precedent's
 *  regex form, built from the dictionary value so the pin rides. */
function labelRe(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

describe("the Diagnostics stage lane under the live locale (phase 6 r553)", () => {
  it("renders the three cards' chrome from the dictionary with the idle empty states", async () => {
    await renderAndOpen();

    // the model-diagnostics card rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(screen.getByText(en.pkpdDiagnostics.title)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.description)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.emptyState)).toBeInTheDocument();

    // the DDI card's chrome: the mode select with its machine
    // option tokens, the sample pair, the scalar labels + hints
    const modeSelect = screen.getByLabelText(en.pkpdDiagnostics.ddiModeAria);
    expect(modeSelect).toHaveValue("inhibition");
    for (const token of ["inhibition", "qualification"]) {
      expect(within(modeSelect).getByText(token)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", {
        name: en.pkpdDiagnostics.ddiSampleButton,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.ddiSampleNote)).toBeInTheDocument();
    expect(screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiKiLabel))).toHaveValue(null);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiInhibitorConcLabel)),
    ).toHaveValue(null);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiFmLabel)),
    ).toHaveValue(1);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiIcLabel)),
    ).toHaveValue(null);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiSubstrateLabel)),
    ).toHaveValue(null);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiKmLabel)),
    ).toHaveValue(null);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiObservedRatioLabel)),
    ).toHaveValue(null);
    for (const hint of [
      en.pkpdDiagnostics.ddiKiHint,
      en.pkpdDiagnostics.ddiFmHint,
      en.pkpdDiagnostics.ddiIcHint,
      en.pkpdDiagnostics.ddiObservedRatioHint,
    ]) {
      expect(screen.getByText(hint)).toBeInTheDocument();
    }
    const networkToggle = screen.getByLabelText(
      en.pkpdDiagnostics.ddiIncludeNetworkAria,
    );
    expect(networkToggle).not.toBeChecked();
    expect(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    ).toBeEnabled();
    expect(screen.getByText(en.pkpdDiagnostics.ddiInhibitionModeNote)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.ddiTitle)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.ddiDescription)).toBeInTheDocument();

    // the NLME card's chrome: the selects with their options (the
    // sync option token stays machine), the three demo knobs, the
    // run pair, the cancellation note, and the pre-run empty state
    const sourceSelect = screen.getByLabelText(en.pkpdDiagnostics.nlmeSourceAria);
    expect(sourceSelect).toHaveValue("demo");
    expect(
      within(sourceSelect).getByText(en.pkpdDiagnostics.nlmeSourceDemoOption),
    ).toBeInTheDocument();
    expect(
      within(sourceSelect).getByText(en.pkpdDiagnostics.nlmeSourceRecordsOption),
    ).toBeInTheDocument();
    const nlmeModeSelect = screen.getByLabelText(en.pkpdDiagnostics.nlmeModeAria);
    expect(nlmeModeSelect).toHaveValue("job");
    expect(within(nlmeModeSelect).getByText(en.pkpdDiagnostics.nlmeModeJobOption)).toBeInTheDocument();
    expect(within(nlmeModeSelect).getByText("sync")).toBeInTheDocument();
    expect(screen.getByLabelText(en.pkpdDiagnostics.nlmeSeedLabel)).toHaveValue("42");
    expect(screen.getByLabelText(en.pkpdDiagnostics.nlmeSubjectsLabel)).toHaveValue("8");
    expect(screen.getByLabelText(en.pkpdDiagnostics.nlmeIterationsLabel)).toHaveValue("300");
    expect(
      screen.getByText(en.pkpdDiagnostics.nlmeSeedExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.pkpdDiagnostics.nlmeSubjectsExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.pkpdDiagnostics.nlmeIterationsExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.nlmeTitle)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.nlmeDescription)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.nlmeCancelNote)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.nlmeEmptyState)).toBeInTheDocument();

    // the poppk sub-card's chrome rides the dictionary
    expect(screen.getByText(en.pkpdDiagnostics.poppkTitle)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.poppkEtasLabel)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.poppkOmegaLabel)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdDiagnostics.poppkListsLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.pkpdDiagnostics.poppkEtasAria)).toBeInTheDocument();
    expect(screen.getByLabelText(en.pkpdDiagnostics.poppkObservedAria)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.pkpdDiagnostics.poppkComputeButton }),
    ).toBeEnabled();

    // no request yet — the lane never fires un-armed
    expect(pkpdMocks.ddi).not.toHaveBeenCalled();
    expect(pkpdMocks.nlmeFit).not.toHaveBeenCalled();
    expect(pkpdMocks.nlmeDiagnostics).not.toHaveBeenCalled();
  });

  it("drives the strong-inhibition sample: the request payload pins and the inhibition verdict templates", async () => {
    pkpdMocks.ddi.mockResolvedValue(INHIBITION_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiSampleButton }),
    );
    // the sample loads the scalars: ki 1 · [I] 10 · the anchor 11
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiKiLabel)),
    ).toHaveValue(1);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiInhibitorConcLabel)),
    ).toHaveValue(10);
    expect(
      screen.getByLabelText(labelRe(en.pkpdDiagnostics.ddiObservedRatioLabel)),
    ).toHaveValue(11);

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    );
    // the request rides the backend's own DdiRequest shape
    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledWith({
        mode: "inhibition",
        ki: 1,
        ic50: null,
        substrateConc: null,
        km: null,
        inhibitorConc: 10,
        fm: 1,
        observedRatio: 11,
        includeNetwork: false,
      });
    });

    // the verdict: the AUC lead template + the machine classification
    const auc = screen.getByText(/the predicted AUC ratio 11 —/);
    expect(auc).toHaveTextContent("strong inhibitor");
    // the R line rides the dictionary with every machine value
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.ddiRLineTemplate, [
          "11",
          "0.0909",
          "1",
          en.pkpdDiagnostics.ddiKiDirectNote,
          "10",
          "1",
        ]),
      ),
    ).toBeInTheDocument();
    // the Guest window + the 2-fold band ride the conditional keys
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.ddiGuestWindowTemplate, [
          "11",
          "8.9525",
          "11.6125",
          en.pkpdDiagnostics.ddiGuestInsideNote,
          en.pkpdDiagnostics.ddiTwofoldWithinNote,
        ]),
      ),
    ).toBeInTheDocument();
    // the observed anchor's own category lead + the machine category
    const category = screen.getByText(/the observed anchor's own category:/);
    expect(category).toHaveTextContent("strong inhibitor");
    // the model-diagnostics empty state is still the honest pre-run
    expect(screen.getByText(en.pkpdDiagnostics.emptyState)).toBeInTheDocument();
    // no network was asked for — no table rides the answer
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("drives the include-network block: the real digoxin table with its machine rows", async () => {
    pkpdMocks.ddi.mockResolvedValue(NETWORK_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiSampleButton }),
    );
    await userEvent.click(
      screen.getByLabelText(en.pkpdDiagnostics.ddiIncludeNetworkAria),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledWith(
        expect.objectContaining({ includeNetwork: true }),
      );
    });

    // the network lead rides the dictionary with the machine counts
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.ddiNetworkLeadTemplate, [
          "34",
          "digoxin",
          "2",
        ]),
      ),
    ).toBeInTheDocument();
    // the table's seven headers ride the dictionary; the rows stay
    // the engine's own perpetrator/route/count values verbatim
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(en.pkpdDiagnostics.ddiNetworkHeaderPerpetrator),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdDiagnostics.ddiNetworkHeaderRoute),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdDiagnostics.ddiNetworkHeaderMedianAuc),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdDiagnostics.ddiNetworkHeaderMedianCmax),
    ).toBeInTheDocument();
    expect(within(table).getByText("amiodarone")).toBeInTheDocument();
    expect(within(table).getByText("clarithromycin")).toBeInTheDocument();
    expect(within(table).getAllByText("oral")).toHaveLength(2);
    expect(within(table).getByText("8")).toBeInTheDocument();
    expect(within(table).getByText("2.5000")).toBeInTheDocument();
    expect(within(table).getByText("1.4000")).toBeInTheDocument();
    // the absent-ratio row is honest: three null cells render the
    // em-dash placeholder, never a fabricated zero
    expect(within(table).getAllByText("—")).toHaveLength(3);
  });

  it("drives the qualification lane: the pasted ratio lists and the GMFE scorecard", async () => {
    pkpdMocks.ddi.mockResolvedValue(QUALIFICATION_ANSWER);
    await renderAndOpen();

    await userEvent.selectOptions(
      screen.getByLabelText(en.pkpdDiagnostics.ddiModeAria),
      "qualification",
    );
    // the paste lanes replace the scalar grid; the note follows the mode
    expect(
      screen.getByText(en.pkpdDiagnostics.ddiQualificationModeNote),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.pkpdDiagnostics.ddiObservedListLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.pkpdDiagnostics.ddiPredictedListLabel),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(en.pkpdDiagnostics.ddiObservedListAria), {
      target: { value: "1.34\n1.12\n1.05" },
    });
    fireEvent.change(
      screen.getByLabelText(en.pkpdDiagnostics.ddiPredictedListAria),
      { target: { value: "1.29\n1.40\n0.98" } },
    );

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledWith({
        mode: "qualification",
        observed: [1.34, 1.12, 1.05],
        predicted: [1.29, 1.4, 0.98],
        includeNetwork: false,
      });
    });

    // the scorecard + GMFE line ride the dictionary with the
    // machine counts and metric values
    expect(
      screen.getByText(fmt(en.pkpdDiagnostics.ddiScorecardTemplate, "3")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.ddiGmfeTemplate, [
          "0.1802",
          "0.6667",
          "0.8889",
        ]),
      ),
    ).toBeInTheDocument();
    // the inhibition verdict never rendered in this lane
    expect(screen.queryByText(/the predicted AUC ratio/)).not.toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the DDI verdict runs", async () => {
    pkpdMocks.ddi.mockImplementation(() => new Promise(() => undefined));
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiSampleButton }),
    );
    const button = screen.getByRole("button", {
      name: en.pkpdDiagnostics.ddiAssessButton,
    });
    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(screen.getByText(en.pkpdDiagnostics.ddiAssessingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no verdict yet — the machine payload has not landed
    expect(screen.queryByText(/the predicted AUC ratio/)).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    pkpdMocks.ddi.mockRejectedValue(
      new Error("ddi verdict failed: engine offline"),
    );
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiSampleButton }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    );

    // the backend's own error string stays machine, verbatim
    // trued r785: the a11y absorption's per-field validation hints also
    // carry role="alert" -- disambiguate to the banner among them
    const alerts = await screen.findAllByRole("alert");
    const alert = alerts.find((node) =>
      node.textContent?.includes("Request failed: ddi verdict failed: engine offline"),
    );
    expect(alert).toBeDefined();
    expect(screen.getByText("ddi verdict failed: engine offline")).toBeInTheDocument();
  });

  it("drives the NLME demo fit: the payload pins and the verdict templates", async () => {
    pkpdMocks.nlmeFit.mockResolvedValue(NLME_ANSWER);
    await renderAndOpen();

    // the mode defaults to job — the sync lane answers inline
    await userEvent.selectOptions(
      screen.getByLabelText(en.pkpdDiagnostics.nlmeModeAria),
      "sync",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.nlmeRunButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.nlmeFit).toHaveBeenCalledWith({
        source: "demo",
        seed: 42,
        nSubjects: 8,
        records: null,
        iterations: 300,
        lr: 0.08,
        mode: "sync",
      });
    });

    // the fit header / eta-shrinkage / counts templates ride the
    // dictionary with the machine metric values
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.nlmeFitHeaderTemplate, [
          "512.3000",
          "528.3000",
          "547.9000",
          "300",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.nlmeEtaShrinkageTemplate, [
          "12.5000",
          "8.3000",
          "19.1000",
          "2.4100",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.pkpdDiagnostics.nlmeCountsTemplate, ["8", "80", "1"]),
      ),
    ).toBeInTheDocument();
    // the theta table's headers ride the dictionary; the parameter
    // rows + the truth/recovery columns stay machine
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(en.pkpdDiagnostics.nlmeTableHeaderTheta),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdDiagnostics.nlmeTableHeaderTruth),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdDiagnostics.nlmeTableHeaderDelta),
    ).toBeInTheDocument();
    expect(within(table).getByText("tka")).toBeInTheDocument();
    expect(within(table).getByText("tcl")).toBeInTheDocument();
    expect(within(table).getAllByText("0.1400")).not.toHaveLength(0);
    expect(within(table).getByText("0.0960")).toBeInTheDocument();
    // the empty state is gone — the verdict replaced it
    expect(
      screen.queryByText(en.pkpdDiagnostics.nlmeEmptyState),
    ).not.toBeInTheDocument();
  });

  it("rides the estimating busy label while the fit runs", async () => {
    pkpdMocks.nlmeFit.mockImplementation(() => new Promise(() => undefined));
    await renderAndOpen();

    await userEvent.selectOptions(
      screen.getByLabelText(en.pkpdDiagnostics.nlmeModeAria),
      "sync",
    );
    const button = screen.getByRole("button", {
      name: en.pkpdDiagnostics.nlmeRunButton,
    });
    await userEvent.click(button);
    expect(screen.getByText(en.pkpdDiagnostics.nlmeEstimatingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    expect(pkpdMocks.nlmeFit).toHaveBeenCalledTimes(1);
  });

  it("drives the poppk diagnostics paste: the busy pair and the computed line", async () => {
    let resolveDiag: ((value: PoppkDiagnosticsView) => void) | undefined;
    pkpdMocks.nlmeDiagnostics.mockImplementation(
      () =>
        new Promise<PoppkDiagnosticsView>((resolve) => {
          resolveDiag = resolve;
        }),
    );
    await renderAndOpen();

    fireEvent.change(screen.getByLabelText(en.pkpdDiagnostics.poppkEtasAria), {
      target: { value: "0.1 -0.2\n0.3 0.4" },
    });
    fireEvent.change(screen.getByLabelText(en.pkpdDiagnostics.poppkOmegaAria), {
      target: { value: "0.01 0.02" },
    });
    const button = screen.getByRole("button", {
      name: en.pkpdDiagnostics.poppkComputeButton,
    });
    await userEvent.click(button);

    // the busy pair rides the dictionary while the route runs
    expect(screen.getByText(en.pkpdDiagnostics.poppkComputingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();

    await act(async () => {
      resolveDiag?.(POPPK_ANSWER);
    });
    // the computed line: the lead + the machine computed list + the
    // two shrinkage suffix templates with their machine values
    const computed =
      en.pkpdDiagnostics.poppkComputedLead +
      "eta_shrinkage, omega_condition_number, epsilon_shrinkage" +
      fmt(
        en.pkpdDiagnostics.poppkEtaSuffixTemplate,
        "eta_ka 22.5000% · eta_cl 4.2000%",
      ) +
      fmt(en.pkpdDiagnostics.poppkEpsilonSuffixTemplate, "7.8000");
    expect(await screen.findByText(computed)).toBeInTheDocument();

    // the request rides the backend's own diagnostics shape
    expect(pkpdMocks.nlmeDiagnostics).toHaveBeenCalledWith({
      etas: [
        [0.1, -0.2],
        [0.3, 0.4],
      ],
      omegaVariances: [0.01, 0.02],
      covariance: null,
      observed: null,
      predicted: null,
      iwres: null,
    });
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    pkpdMocks.ddi.mockResolvedValue(NETWORK_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiSampleButton }),
    );
    await userEvent.click(
      screen.getByLabelText(en.pkpdDiagnostics.ddiIncludeNetworkAria),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdDiagnostics.ddiAssessButton }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmtN(en.pkpdDiagnostics.ddiNetworkLeadTemplate, [
            "34",
            "digoxin",
            "2",
          ]),
        ),
      ).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.pkpdDiagnostics.title)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdDiagnostics.ddiTitle)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.pkpdDiagnostics.ddiModeAria)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.pkpdDiagnostics.ddiAssessButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdDiagnostics.nlmeTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.pkpdDiagnostics.poppkComputeButton }),
    ).toBeInTheDocument();
    // the verdict templates ride the Persian with the machine values
    expect(
      screen.getByText(
        fmtN(fa.pkpdDiagnostics.ddiRLineTemplate, [
          "11",
          "0.0909",
          "1",
          fa.pkpdDiagnostics.ddiKiDirectNote,
          "10",
          "1",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.pkpdDiagnostics.ddiNetworkLeadTemplate, [
          "34",
          "digoxin",
          "2",
        ]),
      ),
    ).toBeInTheDocument();
    // the machine table rows survive the switch verbatim
    const table = screen.getByRole("table");
    expect(within(table).getByText("amiodarone")).toBeInTheDocument();
    expect(within(table).getByText("clarithromycin")).toBeInTheDocument();
    expect(within(table).getAllByText("oral")).toHaveLength(2);
    // the network headers ride the Persian
    expect(
      within(table).getByText(fa.pkpdDiagnostics.ddiNetworkHeaderPerpetrator),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(screen.queryByText(en.pkpdDiagnostics.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.pkpdDiagnostics.ddiAssessButton,
      }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty states, the sample, the verdict", async () => {
    pkpdMocks.ddi.mockResolvedValue(INHIBITION_ANSWER);
    render(<PKPDPage />);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoDiagnostics(fa.stageVocabulary.pkpd.diagnostics.label);

    // the empty states ride the Persian with the machine tokens kept
    // Latin inside the Persian prose
    const empty = screen.getByText(fa.pkpdDiagnostics.emptyState);
    expect(empty).toHaveTextContent("NCA");
    expect(screen.getByText(fa.pkpdDiagnostics.ddiDescription)).toHaveTextContent(
      "POST /api/v1/pkpd/ddi",
    );
    expect(screen.getByText(fa.pkpdDiagnostics.nlmeEmptyState)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdDiagnostics.poppkTitle)).toBeInTheDocument();

    // the mode select rides the Persian aria with the machine tokens
    const modeSelect = screen.getByLabelText(fa.pkpdDiagnostics.ddiModeAria);
    expect(within(modeSelect).getByText("inhibition")).toBeInTheDocument();
    expect(within(modeSelect).getByText("qualification")).toBeInTheDocument();

    // the Persian sample + assess drive
    await userEvent.click(
      screen.getByRole("button", { name: fa.pkpdDiagnostics.ddiSampleButton }),
    );
    expect(
      screen.getByLabelText(labelRe(fa.pkpdDiagnostics.ddiKiLabel)),
    ).toHaveValue(1);
    await userEvent.click(
      screen.getByRole("button", { name: fa.pkpdDiagnostics.ddiAssessButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.ddi).toHaveBeenCalledWith({
        mode: "inhibition",
        ki: 1,
        ic50: null,
        substrateConc: null,
        km: null,
        inhibitorConc: 10,
        fm: 1,
        observedRatio: 11,
        includeNetwork: false,
      });
    });

    // the verdict rides the Persian templates with the machine values
    expect(
      screen.queryByText(/the predicted AUC ratio/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.pkpdDiagnostics.ddiGuestWindowTemplate, [
          "11",
          "8.9525",
          "11.6125",
          fa.pkpdDiagnostics.ddiGuestInsideNote,
          fa.pkpdDiagnostics.ddiTwofoldWithinNote,
        ]),
      ),
    ).toBeInTheDocument();
    // the machine classification stays verbatim under the Persian
    expect(screen.getAllByText(/strong inhibitor/).length).toBeGreaterThanOrEqual(2);
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.pkpdDiagnostics.emptyState),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.pkpdDiagnostics.ddiAssessButton,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the r553 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.pkpdDiagnostics).sort()).toEqual(
      Object.keys(en.pkpdDiagnostics).sort(),
    );
    expect(Object.keys(en.pkpdDiagnostics)).toHaveLength(106);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim)
    expect(en.pkpdDiagnostics.title).toBe("Model diagnostics");
    expect(en.pkpdDiagnostics.emptyState).toBe(
      "run the NCA (stage two), the steady-state lane or the population simulation — the diagnostics are their own honest outputs, nothing is invented here.",
    );
    expect(en.pkpdDiagnostics.terminalFitTemplate).toBe(
      "r² {0} (adjusted {1}) over {2} tail points — the backend's own fit, method {3}",
    );
    expect(en.pkpdDiagnostics.spanLowNote).toBe(
      "— SPAN_LOW: the tail covers under one half-life (the backend's own warning, rendered verbatim)",
    );
    expect(en.pkpdDiagnostics.ddiTitle).toBe("DDI risk assessment");
    expect(en.pkpdDiagnostics.ddiAssessButton).toBe("Assess DDI");
    expect(en.pkpdDiagnostics.ddiAssessingLabel).toBe("assessing…");
    expect(en.pkpdDiagnostics.ddiAucLeadTemplate).toBe(
      "the predicted AUC ratio {0} — ",
    );
    expect(en.pkpdDiagnostics.ddiGuestInsideNote).toBe(
      "the prediction lands INSIDE the Guest window",
    );
    expect(en.pkpdDiagnostics.ddiGmfeTemplate).toBe(
      "GMFE {0} · {1} within the 2-fold band · {2} within the Guest window — the engine's own `qualification_metrics` scorecard",
    );
    expect(en.pkpdDiagnostics.nlmeRunButton).toBe("Run estimation");
    expect(en.pkpdDiagnostics.nlmeEstimatingLabel).toBe("estimating…");
    expect(en.pkpdDiagnostics.nlmeEtaShrinkageTemplate).toBe(
      "η-shrinkage: eta_ka {0}% · eta_cl {1}% · eta_v {2}% · Ω condition number {3}",
    );
    expect(en.pkpdDiagnostics.poppkComputeButton).toBe("Compute diagnostics");
    expect(en.pkpdDiagnostics.poppkComputingLabel).toBe("computing…");
    expect(en.pkpdDiagnostics.poppkComputedLead).toBe("computed: ");
    expect(en.pkpdDiagnostics.poppkEpsilonSuffixTemplate).toBe(
      " · ε-shrinkage {0}%",
    );
    expect(en.pkpdDiagnostics.ddiDescription).toBe(
      "POST /api/v1/pkpd/ddi — the REAL DDI stack: the inhibition lane answers the FDA-2020 basic-model AUC ratio 1/(fm/R + 1 - fm) over the engine's own R = 1 + I/Ki (Ki direct, or derived through the Cheng-Prusoff triple) with the FDA classification and — against an optional observed ratio — the Guest et al. window verdict; the qualification lane answers the GMFE scorecard over the pasted ratio pairs; include-network serves the real 34-record digoxin P-gp group table. The either/or Ki conflict and the missing scalars are the route's own honest 422s.",
    );
    expect(en.pkpdDiagnostics.nlmeEmptyState).toBe(
      "run the estimation — the demo lane answers the ground truth + the measured recovery (the pre-registered acceptance), the paste lane fits your rows with no fabricated truth.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.pkpdDiagnostics.ddiDescription).toContain("POST /api/v1/pkpd/ddi");
    expect(fa.pkpdDiagnostics.ddiDescription).toContain("FDA-2020");
    expect(fa.pkpdDiagnostics.ddiDescription).toContain("GMFE");
    expect(fa.pkpdDiagnostics.ddiDescription).toContain("Cheng-Prusoff");
    expect(fa.pkpdDiagnostics.spanLowNote).toContain("SPAN_LOW");
    expect(fa.pkpdDiagnostics.description).toContain("span_half_lives");
    expect(fa.pkpdDiagnostics.description).toContain("span_low");
    expect(fa.pkpdDiagnostics.ddiAucLeadTemplate).toContain("AUC");
    expect(fa.pkpdDiagnostics.ddiRLineTemplate).toContain("R = 1 + I/Ki");
    expect(fa.pkpdDiagnostics.ssMetricsTemplate).toContain("fluctuation");
    expect(fa.pkpdDiagnostics.ssMetricsTemplate).toContain("swing");
    expect(fa.pkpdDiagnostics.rAccumNote).toContain("lambda_z");
    expect(fa.pkpdDiagnostics.nlmeFitHeaderTemplate).toContain("ofv");
    expect(fa.pkpdDiagnostics.nlmeFitHeaderTemplate).toContain("AIC");
    expect(fa.pkpdDiagnostics.nlmeFitHeaderTemplate).toContain("BIC");
    expect(fa.pkpdDiagnostics.nlmeEtaShrinkageTemplate).toContain("eta_ka");
    expect(fa.pkpdDiagnostics.nlmeEtaShrinkageTemplate).toContain("eta_cl");
    expect(fa.pkpdDiagnostics.nlmeEtaShrinkageTemplate).toContain("eta_v");
    expect(fa.pkpdDiagnostics.nlmeCountsTemplate).toContain(
      "PRED/IPRED/CWRES",
    );
    expect(fa.pkpdDiagnostics.nlmeRecordsLabel).toContain(
      "ID, TIME_H, CONC_MG_L, DOSE_MG, WEIGHT_KG",
    );
    expect(fa.pkpdDiagnostics.emptyState).toContain("NCA");
    expect(fa.pkpdDiagnostics.nlmeDescription).toContain(
      "POST /api/v1/pkpd/nlme/fit",
    );
    expect(fa.pkpdDiagnostics.nlmeTableHeaderTheta).toContain("theta");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.pkpdDiagnostics)) {
      expect(
        fa.pkpdDiagnostics[key as keyof typeof fa.pkpdDiagnostics],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.pkpdDiagnostics.ddiAssessingLabel).toBe("در حالِ ارزیابی…");
  });
});
