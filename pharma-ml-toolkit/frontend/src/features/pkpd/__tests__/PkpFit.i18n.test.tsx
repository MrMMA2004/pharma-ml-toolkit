import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r555 — the thirty-rounds firing continuing) — the
 * PK/PD page-body's Fit/Simulate stage lane rides the live locale
 * through the ``pkpdFit`` branch: the run-model card's title with its
 * three model-branch descriptions (the population lane, the PD
 * effect_table, the analytic template), the simulate pair with its
 * busy label, the population mode/grid-point meta templates, the
 * population job relay's label with its progress template and idle
 * note, the five analytic lanes' report templates (IV bolus, bateman,
 * superposition, PBPK, PD) with the population report template and
 * its p5/p95-envelope + subject-profile headers, the seven
 * CurveFigure call-sites' axis labels (time, concentration, C_plasma,
 * effect, the subject-1 profile, the ODE column template), the PBPK
 * frame table's headers with the population summary table's, and the
 * PK-2 custom compartmental card's chrome (its title and description,
 * the model-source and event-list labels with their arias, the
 * NCA-column label with its aria, the run pair with its busy label,
 * the grid note, the states/outputs/points report leads, and the NCA
 * readout's lead) — while every VALUE stays machine: the parameter
 * names (the c0/ka/ke/dose/V/τ class, e0/emax/ec50/hill), the model
 * names (iv-bolus/bateman/superposition/pbpk/pd/population and the
 * iv/oral route tokens), the response's own column names (the PBPK
 * compartments gut/lung/liver/kidney/rest, C_plasma, the ODE
 * states/outputs depot/centr/C2 and the NCA summary's metric keys
 * AUC/AUMC/Cmax/MRT/Tmax/t_half_terminal, the population summary's
 * mean/p5/p95 series names, seed 42), the request vocabulary, the
 * measured report values, and the backend's own route paths (POST
 * /api/v1/pkpd/iv-bolus, /bateman, /superposition, /pbpk, /pd,
 * /population, /ode) — so only the chrome localizes. The English
 * values are byte-identical to the stage's pre-flight literals; the
 * Persian is a real translation under the flight-1 rules (the
 * machine tokens stay Latin inside the Persian prose). Services are
 * mocked at the network boundary only; the page, its state machines,
 * and the DOM are the real ones.
 *
 * The stage drive is the user's own: the shell's number-prefixed nav
 * button ("5 · Fit/Simulate" — the stageVocabulary label under the
 * live locale), and the model lanes arrive through the Select Model
 * stage's own radios exactly the way a user drives them. The
 * population job lane rides the mocked useJob snapshot + the jobs REST
 * relay (the §13 contract — never the WS event payload), and the one
 * job.progress envelope arrives through the mocked event stream the
 * page itself subscribes to.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const streamState = vi.hoisted(() => ({
  listeners: [] as ((envelope: unknown) => void)[],
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (listener: (envelope: unknown) => void) => {
      streamState.listeners.push(listener);
      return () => undefined;
    },
    onStateChange: () => () => undefined,
  }),
}));

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  ivBolus: vi.fn(),
  bateman: vi.fn(),
  superposition: vi.fn(),
  pbpk: vi.fn(),
  pd: vi.fn(),
  population: vi.fn(),
  ode: vi.fn(),
}));

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  // the real module keeps its types + validators; only the networked
  // calls the lane rides are mocked (the catalog every mount
  // consumes, the seven simulation routes this stage owns)
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      ivBolus: pkpdMocks.ivBolus,
      bateman: pkpdMocks.bateman,
      superposition: pkpdMocks.superposition,
      pbpk: pkpdMocks.pbpk,
      pd: pkpdMocks.pd,
      population: pkpdMocks.population,
      ode: pkpdMocks.ode,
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

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

// the shared PlotlyFigure stubbed at the component boundary (the
// PkpConfigure twin's convention) — the attribute probes expose the
// real layout/aria the page's CurveFigure feeds it, so the fit
// figures' axis labels and arias pin source-level
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly unknown[];
    readonly layout?: {
      readonly xaxis?: { readonly title?: { readonly text?: string } };
      readonly yaxis?: { readonly title?: { readonly text?: string } };
    };
    readonly ariaLabel: string;
  }) => (
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-trace-count={String(props.data.length)}
      data-xaxis-title={props.layout?.xaxis?.title?.text ?? ""}
      data-yaxis-title={props.layout?.yaxis?.title?.text ?? ""}
    />
  ),
}));

/** The stage-4 shared grid (0…24 h, step 0.5 — 49 points), exactly the
 *  honest linear grid the page's own memo carves. */
const GRID_TIMES = Array.from({ length: 49 }, (_, i) => i * 0.5);

/** The IV bolus lane's answer (the route's own c0/ke echo + grid). */
const IV_ANSWER = {
  c0: 10,
  ke: 0.35,
  n_points: 49,
  times: GRID_TIMES,
  concentration: GRID_TIMES.map((t) => 10 * Math.exp(-0.35 * t)),
};

/** The bateman lane's answer (the defaults the Configure stage
 *  seeds: dose/V 5, ka 1.5, ke 0.25). */
const BATEMAN_ANSWER = {
  dose_per_volume: 5,
  ka: 1.5,
  ke: 0.25,
  n_points: 49,
  times: GRID_TIMES,
  concentration: GRID_TIMES.map((t) =>
    5 * (Math.exp(-0.25 * t) - Math.exp(-1.5 * t)),
  ),
};

/** The superposition lane's answer (τ 6, 8 doses). */
const SUPERPOSITION_ANSWER = {
  tau: 6,
  n_doses: 8,
  n_points: 49,
  times: GRID_TIMES,
  concentration: GRID_TIMES.map((t) => 1 + Math.exp(-0.25 * t)),
};

/** The PBPK lane's answer: the frame's own five compartments + the
 *  derived C_plasma column, one row per hour (25 rows). */
const PBPK_ANSWER = {
  route: "iv",
  dose_mg: 100,
  compartments: ["gut", "lung", "liver", "kidney", "rest"],
  n_points: 25,
  rows: Array.from({ length: 25 }, (_, i) => ({
    time: i,
    gut: 100 * Math.exp(-1.2 * i),
    lung: 0.5 + i * 0.01,
    liver: 2 + i * 0.05,
    kidney: 0.3,
    rest: 1.5,
    C_plasma: 0.8 + i * 0.02,
  })),
};

/** The PD lane's answer (the sigmoid Emax table over the route's own
 *  8-point concentration grid). */
const PD_ANSWER = {
  e0: 0,
  emax: 100,
  ec50: 10,
  hill: 1,
  n_points: 8,
  concentration: [0.01, 0.1, 0.3, 1, 3, 10, 30, 100],
  effect: [0.099, 0.909, 2.913, 9.091, 23.077, 50, 75, 90.909],
};

/** The population body — the shape BOTH lanes return (the sync answer
 *  and the COMPLETED job's REST result payload). */
const POPULATION_BODY = {
  n_subjects: 120,
  n_times: 49,
  seed: 42,
  times: GRID_TIMES,
  summary: {
    mean: GRID_TIMES.map((t) => 5 * Math.exp(-0.25 * t)),
    p5: GRID_TIMES.map((t) => 3 * Math.exp(-0.25 * t)),
    p95: GRID_TIMES.map((t) => 8 * Math.exp(-0.25 * t)),
  },
  subject_profiles: [
    GRID_TIMES.map((t) => 4 * Math.exp(-0.25 * t)),
    GRID_TIMES.map((t) => 5.5 * Math.exp(-0.25 * t)),
    GRID_TIMES.map((t) => 6.5 * Math.exp(-0.25 * t)),
  ],
};

/** The ODE lane's answer (the OdeModelCard test's own fixture): two
 *  states, the declared C2 output, and the NCA-on-top over C2. */
const ODE_ANSWER = {
  states: ["depot", "centr"],
  n_points: 49,
  times: GRID_TIMES,
  profiles: {
    depot: GRID_TIMES.map((t) => 100 * Math.exp(-1.0 * t)),
    centr: GRID_TIMES.map(() => 5),
  },
  outputs: {
    C2: GRID_TIMES.map(() => 0.5),
  },
  nca: {
    column: "C2",
    summary: {
      AUC: 24.5,
      AUMC: 240.1,
      Cmax: 0.5,
      MRT: 9.8,
      Tmax: 0,
      t_half_terminal: 2.31,
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca", "/steady-state"], backend: "pk" },
      { group: "models", routes: ["/iv-bolus", "/bateman", "/ode"], backend: "odesim" },
      { group: "pd", routes: ["/pd"], backend: "pd" },
      { group: "population", routes: ["/population"], backend: "population" },
    ],
  });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  pkpdMocks.ivBolus.mockReset();
  pkpdMocks.bateman.mockReset();
  pkpdMocks.superposition.mockReset();
  pkpdMocks.pbpk.mockReset();
  pkpdMocks.pd.mockReset();
  pkpdMocks.population.mockReset();
  pkpdMocks.ode.mockReset();
  jobsMocks.result.mockReset();
  jobState.snapshots = {};
  streamState.listeners = [];
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the stage the way a user does: the number-prefixed nav
 *  button, under the live locale's stageVocabulary label. */
async function gotoFit(label = "Fit/Simulate"): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: `5 · ${label}` }));
}

/** Render the page and open the Fit/Simulate stage (English; the
 *  bateman card is the default model). */
async function renderAndOpen(): Promise<void> {
  render(<PKPDPage />);
  await gotoFit("Fit/Simulate");
}

/** Swap the model the way a user does: the Select Model stage's own
 *  radio, then back into the Fit/Simulate stage. */
async function selectModel(radioLabel: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", { name: "3 · Select Model" }),
  );
  await userEvent.click(screen.getByLabelText(radioLabel));
  await gotoFit("Fit/Simulate");
}

describe("the Fit/Simulate stage lane under the live locale (phase 6 r555)", () => {
  it("renders the two cards' chrome from the dictionary with the engine's own samples", async () => {
    await renderAndOpen();

    // the run-model card rides the dictionary (the bateman card is
    // the default model; the English values are the pre-flight
    // literals verbatim)
    expect(screen.getByText(en.pkpdFit.title)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.pkpdFit.descriptionAnalyticTemplate, "bateman")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    ).toBeEnabled();
    expect(
      screen.getByText(fmt(en.pkpdFit.gridPointsTemplate, "49")),
    ).toBeInTheDocument();

    // the PK-2 card rides the dictionary: the title + description,
    // both labels with their arias over the engine's own seeded
    // grammar and event sample, the NCA column's machine default
    expect(screen.getByText(en.pkpdFit.odeTitle)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdFit.odeDescription)).toBeInTheDocument();
    const modelText = screen.getByLabelText(en.pkpdFit.odeModelAria);
    expect((modelText as HTMLTextAreaElement).value).toContain(
      "d/dt(depot) = -KA * depot",
    );
    expect(screen.getByText(en.pkpdFit.odeModelLabel)).toBeInTheDocument();
    const eventsText = screen.getByLabelText(en.pkpdFit.odeEventsAria);
    expect((eventsText as HTMLTextAreaElement).value).toContain(
      "0 100 cmt=depot ii=12 addl=2",
    );
    expect(screen.getByText(en.pkpdFit.odeEventsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdFit.odeNcaLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.pkpdFit.odeNcaAria)).toHaveValue("C2");
    expect(
      screen.getByRole("button", { name: en.pkpdFit.odeRunButton }),
    ).toBeEnabled();
    expect(
      screen.getByText(fmt(en.pkpdFit.odeGridTemplate, "49")),
    ).toBeInTheDocument();

    // no request yet — the lane never fires un-armed
    expect(pkpdMocks.bateman).not.toHaveBeenCalled();
    expect(pkpdMocks.ode).not.toHaveBeenCalled();
  });

  it("rides the population and PD model-branch descriptions through the user's own stage-3 drive", async () => {
    await renderAndOpen();

    // the population lane's own description + meta template with the
    // machine mode token
    await selectModel("Population simulation (IIV on ka)");
    expect(
      screen.getByText(en.pkpdFit.descriptionPopulation),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(en.pkpdFit.popMetaTemplate, ["120", "job"])),
    ).toBeInTheDocument();

    // the PD lane's own description
    await selectModel("Pharmacodynamic (sigmoid Emax)");
    expect(screen.getByText(en.pkpdFit.descriptionPd)).toBeInTheDocument();
  });

  it("drives the bateman simulate: the request payload pin and the report + axis templates", async () => {
    pkpdMocks.bateman.mockResolvedValue(BATEMAN_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    // the request rides the backend's own BatemanRequest shape with
    // the Configure stage's seeded defaults + the shared grid
    await waitFor(() => {
      expect(pkpdMocks.bateman).toHaveBeenCalledWith({
        dosePerVolume: 5,
        ka: 1.5,
        ke: 0.25,
        times: GRID_TIMES,
      });
    });

    // the report template rides the dictionary with the measured
    // values (dose/V 5 · ka 1.5 · ke 0.25 · 49 points)
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.batReportTemplate, ["5", "1.5000", "0.2500", "49"]),
      ),
    ).toBeInTheDocument();

    // the figure's axis labels ride the dictionary (the stub's
    // probes); the single trace + the machine-composed aria
    const stub = screen.getByTestId("plotly-stub");
    expect(stub).toHaveAttribute("data-trace-count", "1");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.xTimeLabel,
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      en.pkpdFit.concLabel,
    );
    expect(stub.getAttribute("data-aria-label")).toBe(
      `${en.pkpdFit.concLabel} versus ${en.pkpdFit.xTimeLabel} curve over 49 real points`,
    );
  });

  it("drives the iv-bolus, superposition, pbpk, and pd lanes: their reports, axis labels, and the PBPK frame table", async () => {
    pkpdMocks.ivBolus.mockResolvedValue(IV_ANSWER);
    pkpdMocks.superposition.mockResolvedValue(SUPERPOSITION_ANSWER);
    pkpdMocks.pbpk.mockResolvedValue(PBPK_ANSWER);
    pkpdMocks.pd.mockResolvedValue(PD_ANSWER);
    await renderAndOpen();

    // iv-bolus: c0 10 / ke 0.35 report, both axis labels
    await selectModel("IV bolus (1-compartment)");
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.ivReportTemplate, ["10", "0.3500", "49"]),
      ),
    ).toBeInTheDocument();
    let stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.xTimeLabel,
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(en.pkpdFit.concLabel);

    // superposition: the τ report with the machine doses/points
    await selectModel("Repeat-dose superposition");
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.supReportTemplate, ["6", "8", "49"]),
      ),
    ).toBeInTheDocument();

    // pbpk: the route/dose/compartments report, the C_plasma y-axis
    // label, and the frame table's headers + machine columns
    await selectModel("Minimal PBPK (5-compartment)");
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.pbReportTemplate, [
          "iv",
          "100",
          "gut lung liver kidney rest",
          "25",
        ]),
      ),
    ).toBeInTheDocument();
    stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      en.pkpdFit.yCplasmaLabel,
    );
    const frameTable = screen.getByRole("table");
    expect(
      within(frameTable).getByText(en.pkpdFit.tableHeaderTime),
    ).toBeInTheDocument();
    expect(
      within(frameTable).getByText(en.pkpdFit.tableHeaderCPlasma),
    ).toBeInTheDocument();
    // the response's own compartment columns stay machine verbatim
    expect(within(frameTable).getByText("gut")).toBeInTheDocument();
    expect(within(frameTable).getByText("kidney")).toBeInTheDocument();

    // pd: the e0/emax/ec50/hill report with both axis labels
    await selectModel("Pharmacodynamic (sigmoid Emax)");
    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.pdReportTemplate, ["0", "100", "10", "1", "8"]),
      ),
    ).toBeInTheDocument();
    stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.concLabel,
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      en.pkpdFit.yEffectLabel,
    );
  });

  it("drives the population job lane: the request pin, the REST relay, the idle note, the progress template", async () => {
    pkpdMocks.population.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-r555-pop" },
    });
    jobsMocks.result.mockResolvedValue({ result: POPULATION_BODY });
    jobState.snapshots["job-r555-pop"] = {
      view: {
        job_id: "job-r555-pop",
        operation: "pkpd.population",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    await renderAndOpen();
    await selectModel("Population simulation (IIV on ka)");

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    // the request rides the backend's own PopulationRequest shape
    // with the Configure stage's seeded population defaults
    await waitFor(() => {
      expect(pkpdMocks.population).toHaveBeenCalledWith({
        theta: [5, 1.5, 0.25],
        omegaDiag: [0.09],
        times: GRID_TIMES,
        nSubjects: 120,
        seed: 42,
        sigmaAdd: 0,
        sigmaProp: 0,
        nProfiles: 3,
        mode: "job",
      });
    });

    // the job relay's label rides the dictionary; the COMPLETED
    // job's REST result relays the population body (§13)
    expect(
      await screen.findByText(en.pkpdFit.popRelayLabel, { exact: false }),
    ).toBeInTheDocument();
    expect(jobsMocks.result).toHaveBeenCalledWith("job-r555-pop");
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.popReportTemplate, ["120", "49", "42", "3"]),
      ),
    ).toBeInTheDocument();

    // the idle note rides the dictionary (no envelope arrived yet)
    expect(
      screen.getByText(en.pkpdFit.popProgressIdleNote),
    ).toBeInTheDocument();

    // the envelope's summary tables + figure ride the dictionary
    // with the machine series names
    expect(screen.getByText(en.pkpdFit.popEnvelopeHeader)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.pkpdFit.subjectProfilesTemplate, "3")),
    ).toBeInTheDocument();
    const envelopeTable = screen.getByRole("table");
    expect(
      within(envelopeTable).getByText(en.pkpdFit.tableHeaderTime),
    ).toBeInTheDocument();
    expect(
      within(envelopeTable).getByText(en.pkpdFit.tableHeaderP5),
    ).toBeInTheDocument();
    expect(
      within(envelopeTable).getByText(en.pkpdFit.tableHeaderMean),
    ).toBeInTheDocument();
    expect(
      within(envelopeTable).getByText(en.pkpdFit.tableHeaderP95),
    ).toBeInTheDocument();
    const stubs = screen.getAllByTestId("plotly-stub");
    const stub = (i: number) => stubs[i] as HTMLElement;
    // the envelope figure: the machine mean/p5/p95 series names over
    // the dictionary axis labels
    expect(stub(0)).toHaveAttribute("data-trace-count", "3");
    expect(stub(0).getAttribute("data-aria-label")).toBe(
      `mean/p5/p95 versus ${en.pkpdFit.xTimeLabel} curve over 49 real points`,
    );
    expect(stub(0).getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.xTimeLabel,
    );
    expect(stub(0).getAttribute("data-yaxis-title")).toBe(
      en.pkpdFit.concLabel,
    );
    // the subject-1 profile figure rides its own axis label
    expect(stub(1)).toHaveAttribute("data-trace-count", "1");
    expect(stub(1).getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.xTimeLabel,
    );
    expect(stub(1).getAttribute("data-yaxis-title")).toBe(
      en.pkpdFit.ySubjectOneConcLabel,
    );

    // one job.progress envelope arrives over the stream the page
    // itself subscribes to — the progress template follows
    await act(async () => {
      streamState.listeners[streamState.listeners.length - 1]?.({
        job_id: "job-r555-pop",
        event_type: "job.progress",
        payload: { progress: 42, stage: "batch 2/3" },
      });
    });
    expect(
      screen.getByText(
        fmtN(en.pkpdFit.popProgressTemplate, ["1", "42", "batch 2/3"]),
      ),
    ).toBeInTheDocument();
  });

  it("rides the busy labels from the dictionary while the simulations run", async () => {
    pkpdMocks.bateman.mockImplementation(() => new Promise(() => undefined));
    pkpdMocks.ode.mockImplementation(() => new Promise(() => undefined));
    await renderAndOpen();

    // the run-model pair disarms itself behind the busy label
    const button = screen.getByRole("button", {
      name: en.pkpdFit.simulateButton,
    });
    await userEvent.click(button);
    expect(screen.getByText(en.pkpdFit.runningLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    expect(pkpdMocks.bateman).toHaveBeenCalledTimes(1);

    // the ODE pair does the same
    const odeButton = screen.getByRole("button", {
      name: en.pkpdFit.odeRunButton,
    });
    await userEvent.click(odeButton);
    expect(screen.getByText(en.pkpdFit.odeSimulatingLabel)).toBeInTheDocument();
    expect(odeButton).toBeDisabled();
    expect(pkpdMocks.ode).toHaveBeenCalledTimes(1);
    // no report yet — the machine payload has not landed
    expect(screen.queryByTestId("plotly-stub")).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    pkpdMocks.bateman.mockRejectedValue(
      new Error("bateman curve failed: engine offline"),
    );
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );

    // the backend's own error string stays machine, verbatim
    // trued r785: the a11y absorption's per-field validation hints also
    // carry role="alert" -- disambiguate to the banner among them
    const alerts = await screen.findAllByRole("alert");
    const alert = alerts.find((node) =>
      node.textContent?.includes("Request failed: bateman curve failed: engine offline"),
    );
    expect(alert).toBeDefined();
    expect(
      screen.getByText("bateman curve failed: engine offline"),
    ).toBeInTheDocument();
  });

  it("drives the ODE simulate: the request payload pins and the states/outputs/NCA readouts", async () => {
    pkpdMocks.ode.mockResolvedValue(ODE_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.odeRunButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.ode).toHaveBeenCalledTimes(1);
    });
    const options = pkpdMocks.ode.mock.calls[0]![0] as {
      model: string;
      events: {
        time: number;
        amt: number;
        cmt?: string;
        ii?: number;
        addl?: number;
      }[];
      times: number[];
      ncaColumn: string | null;
    };
    // the model source rides verbatim; the one sample row expands
    // into the route's own vocabulary; the stage-4 grid + NCA column
    expect(options.model).toContain("d/dt(depot) = -KA * depot");
    expect(options.events).toEqual([
      { time: 0, amt: 100, cmt: "depot", ii: 12, addl: 2 },
    ]);
    expect(options.times).toHaveLength(49);
    expect(options.ncaColumn).toBe("C2");

    // the states/outputs/points report rides the dictionary's leads
    // with the machine state/output names
    expect(
      await screen.findByText(
        fmt(en.pkpdFit.odeStatesLeadTemplate, "depot · centr") +
          fmt(en.pkpdFit.odeOutputsSuffixTemplate, "C2") +
          " " +
          fmt(en.pkpdFit.odePointsSuffixTemplate, "49"),
      ),
    ).toBeInTheDocument();

    // the figure's y-axis rides the ODE column template with the
    // machine NCA column name
    const stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      en.pkpdFit.xTimeLabel,
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      fmt(en.pkpdFit.yModelUnitsTemplate, "C2"),
    );

    // the NCA readout rides the lead template with the engine's own
    // metric keys verbatim
    expect(
      screen.getByText(
        fmt(en.pkpdFit.ncaLeadTemplate, "C2") +
          "AUC 24.5000 · AUMC 240.1000 · Cmax 0.5000 · MRT 9.8000" +
          " · Tmax 0 · t_half_terminal 2.3100",
      ),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    pkpdMocks.bateman.mockResolvedValue(BATEMAN_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdFit.simulateButton }),
    );
    expect(
      await screen.findByText(
        fmtN(en.pkpdFit.batReportTemplate, ["5", "1.5000", "0.2500", "49"]),
      ),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.pkpdFit.title)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.pkpdFit.descriptionAnalyticTemplate, "bateman")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.pkpdFit.simulateButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.pkpdFit.gridPointsTemplate, "49")),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdFit.odeTitle)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.pkpdFit.odeModelAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.pkpdFit.odeRunButton }),
    ).toBeInTheDocument();
    // the bateman report rides the Persian template with the
    // machine values (the Latin tokens stay Latin)
    expect(
      screen.getByText(
        fmtN(fa.pkpdFit.batReportTemplate, ["5", "1.5000", "0.2500", "49"]),
      ),
    ).toHaveTextContent("dose/V 5 mg/L");
    expect(
      screen.getByText(
        fmtN(fa.pkpdFit.batReportTemplate, ["5", "1.5000", "0.2500", "49"]),
      ),
    ).toHaveTextContent("POST /api/v1/pkpd/bateman");
    // the figure's axis titles follow the live locale
    const stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(fa.pkpdFit.xTimeLabel);
    expect(stub.getAttribute("data-yaxis-title")).toBe(fa.pkpdFit.concLabel);
    // the English chrome is gone
    expect(screen.queryByText(en.pkpdFit.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.pkpdFit.simulateButton }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the chrome, the simulate, the report", async () => {
    pkpdMocks.bateman.mockResolvedValue(BATEMAN_ANSWER);
    render(<PKPDPage />);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoFit(fa.stageVocabulary.pkpd.fit.label);

    // the run-model card rides the Persian with the machine model
    // token kept Latin inside the Persian prose
    expect(screen.getByText(fa.pkpdFit.title)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.pkpdFit.descriptionAnalyticTemplate, "bateman")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.pkpdFit.gridPointsTemplate, "49")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.pkpdFit.odeGridTemplate, "49")),
    ).toBeInTheDocument();

    // the Persian simulate drive — the request is the same machine
    // payload the English lane fires
    await userEvent.click(
      screen.getByRole("button", { name: fa.pkpdFit.simulateButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.bateman).toHaveBeenCalledWith({
        dosePerVolume: 5,
        ka: 1.5,
        ke: 0.25,
        times: GRID_TIMES,
      });
    });

    // the report rides the Persian template with the machine values
    expect(
      await screen.findByText(
        fmtN(fa.pkpdFit.batReportTemplate, ["5", "1.5000", "0.2500", "49"]),
      ),
    ).toBeInTheDocument();
    const stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(fa.pkpdFit.xTimeLabel);
    expect(stub.getAttribute("data-yaxis-title")).toBe(fa.pkpdFit.concLabel);
    // the English chrome never rendered in this drive
    expect(screen.queryByText(en.pkpdFit.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.pkpdFit.simulateButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r555 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.pkpdFit).sort()).toEqual(
      Object.keys(en.pkpdFit).sort(),
    );
    expect(Object.keys(en.pkpdFit)).toHaveLength(46);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.pkpdFit.title).toBe("Run the model");
    expect(en.pkpdFit.simulateButton).toBe("Simulate");
    expect(en.pkpdFit.runningLabel).toBe("running…");
    expect(en.pkpdFit.popRelayLabel).toBe("the population body relay");
    expect(en.pkpdFit.gridPointsTemplate).toBe("{0} grid points");
    expect(en.pkpdFit.popMetaTemplate).toBe("{0} subjects · {1} mode");
    expect(en.pkpdFit.popProgressTemplate).toBe(
      "{0} job.progress envelopes · last: {1}% · {2}",
    );
    expect(en.pkpdFit.popProgressIdleNote).toBe(
      "the backend's own progress callback drives one job.progress envelope per 50-subject batch",
    );
    expect(en.pkpdFit.descriptionPopulation).toBe(
      "POST /api/v1/pkpd/population — the seeded simulate_population with IIV on ka; job mode batches 50 subjects per progress envelope, cancelling is native (CANCELLED, never FAILED).",
    );
    expect(en.pkpdFit.ivReportTemplate).toBe(
      "one-compartment IV bolus · c0 {0} mg/L · ke {1} 1/h · {2} points · time (h) → concentration (mg/L) · POST /api/v1/pkpd/iv-bolus",
    );
    expect(en.pkpdFit.pbReportTemplate).toBe(
      "minimal PBPK ({0}) · {1} mg · {2} + C_plasma · {3} rows · time (h) → C_plasma (mg/L) · POST /api/v1/pkpd/pbpk",
    );
    expect(en.pkpdFit.popReportTemplate).toBe(
      "population simulation · {0} subjects · {1} grid points · seed {2} · mean/p5/p95 + {3} subject profiles · time (h) → concentration (mg/L)",
    );
    expect(en.pkpdFit.xTimeLabel).toBe("time (h)");
    expect(en.pkpdFit.concLabel).toBe("concentration (mg/L)");
    expect(en.pkpdFit.yCplasmaLabel).toBe("C_plasma (mg/L)");
    expect(en.pkpdFit.ySubjectOneConcLabel).toBe(
      "subject 1 concentration (mg/L)",
    );
    expect(en.pkpdFit.yModelUnitsTemplate).toBe("{0} (model units)");
    expect(en.pkpdFit.tableHeaderTime).toBe("time");
    expect(en.pkpdFit.tableHeaderCPlasma).toBe("C_plasma");
    expect(en.pkpdFit.tableHeaderP5).toBe("p5");
    expect(en.pkpdFit.popEnvelopeHeader).toBe(
      "the p5/p95 envelope (the first/last third of the grid)",
    );
    expect(en.pkpdFit.subjectProfilesTemplate).toBe(
      "subject profiles ({0} shown)",
    );
    expect(en.pkpdFit.odeTitle).toBe("Custom compartmental model");
    expect(en.pkpdFit.odeDescription).toBe(
      "POST /api/v1/pkpd/ode — the REAL `ODEModel` + `solve_ode` engines over the engine's own model grammar (`d/dt(...)` lines, parameter assignments, declared outputs) and its event table (bolus, infusion, `ii`/`addl` regimens, missed doses as zero-`amt` rows); the NCA-on-top rides the column you name.",
    );
    expect(en.pkpdFit.odeModelLabel).toBe(
      "the model source (the engine's own grammar)",
    );
    expect(en.pkpdFit.odeEventsLabel).toBe(
      "the dosing event list (one record per line: time amt [rate= cmt= ii= addl=])",
    );
    expect(en.pkpdFit.odeRunButton).toBe("Simulate ODE");
    expect(en.pkpdFit.odeSimulatingLabel).toBe("simulating…");
    expect(en.pkpdFit.odeGridTemplate).toBe(
      "the grid rides the stage-4 time grid ({0} points) · RK4",
    );
    expect(en.pkpdFit.odeOutputsSuffixTemplate).toBe(" · outputs {0}");
    expect(en.pkpdFit.odePointsSuffixTemplate).toBe(
      "· {0} points · POST /api/v1/pkpd/ode",
    );
    expect(en.pkpdFit.ncaLeadTemplate).toBe("NCA over {0} — ");

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.pkpdFit.descriptionPopulation).toContain(
      "POST /api/v1/pkpd/population",
    );
    expect(fa.pkpdFit.descriptionPopulation).toContain(
      "simulate_population",
    );
    expect(fa.pkpdFit.descriptionPopulation).toContain("IIV");
    expect(fa.pkpdFit.descriptionPopulation).toContain("CANCELLED");
    expect(fa.pkpdFit.descriptionPd).toContain("effect_table");
    expect(fa.pkpdFit.descriptionPd).toContain("Emax");
    expect(fa.pkpdFit.descriptionAnalyticTemplate).toContain(
      "POST /api/v1/pkpd/{0}",
    );
    expect(fa.pkpdFit.ivReportTemplate).toContain("c0");
    expect(fa.pkpdFit.ivReportTemplate).toContain("ke");
    expect(fa.pkpdFit.ivReportTemplate).toContain("mg/L");
    expect(fa.pkpdFit.ivReportTemplate).toContain("1/h");
    expect(fa.pkpdFit.ivReportTemplate).toContain(
      "POST /api/v1/pkpd/iv-bolus",
    );
    expect(fa.pkpdFit.batReportTemplate).toContain("dose/V");
    expect(fa.pkpdFit.batReportTemplate).toContain("ka");
    expect(fa.pkpdFit.batReportTemplate).toContain(
      "POST /api/v1/pkpd/bateman",
    );
    expect(fa.pkpdFit.supReportTemplate).toContain("τ");
    expect(fa.pkpdFit.supReportTemplate).toContain(
      "POST /api/v1/pkpd/superposition",
    );
    expect(fa.pkpdFit.pbReportTemplate).toContain("PBPK");
    expect(fa.pkpdFit.pbReportTemplate).toContain("C_plasma");
    expect(fa.pkpdFit.pbReportTemplate).toContain(
      "POST /api/v1/pkpd/pbpk",
    );
    expect(fa.pkpdFit.pdReportTemplate).toContain("Emax");
    expect(fa.pkpdFit.pdReportTemplate).toContain("e0");
    expect(fa.pkpdFit.pdReportTemplate).toContain("emax");
    expect(fa.pkpdFit.pdReportTemplate).toContain("ec50");
    expect(fa.pkpdFit.pdReportTemplate).toContain("hill");
    expect(fa.pkpdFit.pdReportTemplate).toContain("POST /api/v1/pkpd/pd");
    expect(fa.pkpdFit.popReportTemplate).toContain("mean/p5/p95");
    expect(fa.pkpdFit.popReportTemplate).toContain("seed");
    expect(fa.pkpdFit.popProgressTemplate).toContain("job.progress");
    expect(fa.pkpdFit.popProgressIdleNote).toContain("job.progress");
    expect(fa.pkpdFit.concLabel).toContain("mg/L");
    expect(fa.pkpdFit.yCplasmaLabel).toContain("C_plasma");
    expect(fa.pkpdFit.yCplasmaLabel).toContain("mg/L");
    expect(fa.pkpdFit.yModelUnitsTemplate).toContain("{0}");
    expect(fa.pkpdFit.popEnvelopeHeader).toContain("p5/p95");
    expect(fa.pkpdFit.tableHeaderP5).toContain("p5");
    expect(fa.pkpdFit.tableHeaderMean).toContain("mean");
    expect(fa.pkpdFit.tableHeaderP95).toContain("p95");
    expect(fa.pkpdFit.tableHeaderCPlasma).toContain("C_plasma");
    expect(fa.pkpdFit.odeDescription).toContain("ODEModel");
    expect(fa.pkpdFit.odeDescription).toContain("solve_ode");
    expect(fa.pkpdFit.odeDescription).toContain("d/dt(...)");
    expect(fa.pkpdFit.odeDescription).toContain("`ii`/`addl`");
    expect(fa.pkpdFit.odeDescription).toContain("`amt`");
    expect(fa.pkpdFit.odeDescription).toContain("NCA");
    expect(fa.pkpdFit.odeEventsLabel).toContain(
      "time amt [rate= cmt= ii= addl=]",
    );
    expect(fa.pkpdFit.odeRunButton).toContain("ODE");
    expect(fa.pkpdFit.odeGridTemplate).toContain("RK4");
    expect(fa.pkpdFit.odePointsSuffixTemplate).toContain(
      "POST /api/v1/pkpd/ode",
    );
    expect(fa.pkpdFit.ncaLeadTemplate).toContain("NCA");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.pkpdFit)) {
      expect(
        fa.pkpdFit[key as keyof typeof fa.pkpdFit],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.pkpdFit.runningLabel).toBe("در حالِ اجرا…");
  });
});
