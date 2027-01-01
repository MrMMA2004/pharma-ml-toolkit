import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r554 — the thirty-rounds firing continuing) — the
 * PK/PD page-body's Configure Parameters stage lane rides the live
 * locale through the ``pkpdConfigure`` branch: the model-parameter
 * card's six model titles with its value-bounds description, the
 * shared grid trio with its unusable note and grid-points template,
 * the per-model scalar labels (c0, dose per volume, tau, route, the
 * PBPK physiology set, the PD concentration grid with e0 and the
 * Hill coefficient's label/explanation, the population omega hint
 * with its mode label and job-default note), and the parameter-
 * sensitivity card's chrome (title/description, the model and
 * pk_parameter selects' labels with their aria, the optional-F pair,
 * the run pair with its busy label, the supported-parameters
 * template, the verdict meta line, the tornado's axis templates and
 * aria, the ranking table's headers, the cumulative-0.9 template, and
 * the registry's show/hide pair with its table headers) — while every
 * VALUE stays machine: the parameter names (the CL/V/ka-class keys,
 * the theta[0..2] keys, omega_diag, n_subjects/seed/n_profiles,
 * sigma_add/prop, n_doses, dose_mg, bw, CLint, emax/ec50, the
 * pk_parameter/dose labels), the model names (iv-bolus/bateman and
 * the iv/oral route tokens), the job/sync mode tokens, the request
 * vocabulary (model/params/pkParameter/dose, variationRange 0.1,
 * numberOfSteps 2), the backend's own route paths (POST
 * /api/v1/pkpd/sensitivity), and the answer's own rows/registry
 * (the parameter names, PKParameter, elasticities, output_path, the
 * registry's name/displayName/mode/dimension rows) — so only the
 * chrome localizes. The English values are byte-identical to the
 * stage's pre-flight literals; the Persian is a real translation
 * under the flight-1 rules (the machine tokens stay Latin inside the
 * Persian prose). Services are mocked at the network boundary only;
 * the page, its state machines, and the DOM are the real ones.
 *
 * The stage drive is the user's own: the shell's number-prefixed nav
 * button ("4 · Configure Parameters" — the stageVocabulary label
 * under the live locale), and the model cards arrive through the
 * Select Model stage's own radios exactly the way a user drives
 * them.
 */

const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  sensitivity: vi.fn(),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/services/pkpd/client", async (importOriginal) => {
  // the real module keeps its types + validators; only the two
  // networked calls the lane rides are mocked (the catalog every
  // mount consumes, the sensitivity run this stage owns)
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      sensitivity: pkpdMocks.sensitivity,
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

// the shared PlotlyFigure stubbed at the component boundary (the
// GnnLane/SensitivityTornadoCard convention) — the attribute probes
// expose the real layout/aria the page feeds it, so the tornado's
// axis templates and aria pin source-level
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

/** The route's own sensitivity answer (the existing card test's own
 *  fixture): two ranked rows, one thresholded survivor, and the
 *  three-entry registry slice the answer itself carries. */
const SENSITIVITY_ANSWER = {
  model: "iv-bolus",
  pk_parameter: "AUC_inf",
  dose: 100.0,
  params: { CL: 5.0, V: 20.0 },
  number_of_steps: 2,
  variation_range: 0.1,
  output_path: "Organism|PeripheralVenousBlood|Drug",
  rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "V",
      PKParameter: "AUC_inf",
      Value: 0.0,
    },
  ],
  thresholded_rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
  ],
  registry: [
    { name: "C_max", displayName: "C_max", mode: "Always", dimension: "Concentration (molar)" },
    { name: "AUC_inf", displayName: "AUC_inf", mode: "Single", dimension: "AUC (molar)" },
    { name: "Vss", displayName: "Vss", mode: "Single", dimension: "Volume per body weight" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca", "/steady-state"], backend: "pk" },
      {
        group: "estimation",
        routes: ["/nlme/fit", "/nlme/diagnostics"],
        backend: "nlme",
      },
    ],
  });
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  pkpdMocks.sensitivity.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the stage the way a user does: the number-prefixed nav
 *  button, under the live locale's stageVocabulary label. */
async function gotoConfigure(label = "Configure Parameters"): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: `4 · ${label}` }));
}

/** Render the page and open the Configure Parameters stage
 *  (English; the bateman card is the default model). */
async function renderAndOpen(): Promise<void> {
  render(<PKPDPage />);
  await gotoConfigure("Configure Parameters");
}

/** Swap the model the way a user does: the Select Model stage's own
 *  radio, then back into the Configure Parameters stage. */
async function selectModel(radioLabel: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", { name: "3 · Select Model" }),
  );
  await userEvent.click(screen.getByLabelText(radioLabel));
  await gotoConfigure("Configure Parameters");
}

/** The scalar-param labels that render their hint INSIDE the
 *  <label> (the ParamInput pattern) miss the exact-string
 *  getByLabelText — the regex form, built from the dictionary value
 *  so the pin rides. */
function labelRe(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

describe("the Configure Parameters stage lane under the live locale (phase 6 r554)", () => {
  it("renders the two cards' chrome from the dictionary with the machine values the stage carries", async () => {
    await renderAndOpen();

    // the model-parameter card rides the dictionary (the bateman
    // card is the default model; the English values are the
    // pre-flight literals verbatim)
    expect(screen.getByText(en.pkpdConfigure.titleBateman)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdConfigure.description)).toBeInTheDocument();

    // the grid trio with its live count template
    expect(screen.getByLabelText(en.pkpdConfigure.gridStartLabel)).toHaveValue(0);
    expect(screen.getByLabelText(en.pkpdConfigure.gridStopLabel)).toHaveValue(24);
    expect(screen.getByLabelText(en.pkpdConfigure.gridStepLabel)).toHaveValue(0.5);
    expect(
      screen.getByText(fmt(en.pkpdConfigure.gridPointsTemplate, "49")),
    ).toBeInTheDocument();

    // the bateman scalars: one chrome label, the ka/ke pair machine
    expect(
      screen.getByLabelText(en.pkpdConfigure.dosePerVolumeLabel),
    ).toHaveValue(5);
    expect(screen.getByLabelText("ka (1/h)")).toHaveValue(1.5);
    expect(screen.getByLabelText("ke (1/h)")).toHaveValue(0.25);
    // the population-only theta keys stay out of the bateman card
    expect(
      screen.queryByLabelText("theta[0] dose_per_volume"),
    ).not.toBeInTheDocument();

    // the sensitivity card's chrome: both selects' labels + aria,
    // the machine option tokens, the machine parameter labels, the
    // run pair, and the supported-parameters template
    expect(screen.getByText(en.pkpdConfigure.sensTitle)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdConfigure.sensDescription)).toBeInTheDocument();
    const modelSelect = screen.getByLabelText(en.pkpdConfigure.sensModelAria);
    expect(modelSelect).toHaveValue("iv-bolus");
    for (const token of ["iv-bolus", "bateman"]) {
      expect(within(modelSelect).getByText(token)).toBeInTheDocument();
    }
    expect(screen.getByLabelText(en.pkpdConfigure.sensModelLabel)).toBeInTheDocument();
    const pkParameterSelect = screen.getByLabelText(
      en.pkpdConfigure.sensPkParameterAria,
    );
    expect(pkParameterSelect).toHaveValue("AUC_inf");
    // the select's options ride the engine's own metric union
    expect(within(pkParameterSelect).getByText("AUC_inf")).toBeInTheDocument();
    expect(within(pkParameterSelect).getByText("C_max")).toBeInTheDocument();
    expect(screen.getByLabelText("pk_parameter")).toBeInTheDocument();
    expect(screen.getByLabelText("dose")).toHaveValue(100);
    expect(screen.getByLabelText("CL (L/h)")).toHaveValue(5);
    expect(screen.getByLabelText("V (L)")).toHaveValue(20);
    // the iv-bolus card keeps the bateman-only inputs out
    expect(
      screen.queryByLabelText("ka (1/h, bateman)"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.pkpdConfigure.sensRunButton }),
    ).toBeEnabled();
    expect(
      screen.getByText(
        fmtN(en.pkpdConfigure.sensSupportedTemplate, ["6", "iv-bolus"]),
      ),
    ).toBeInTheDocument();

    // no request yet — the lane never fires un-armed
    expect(pkpdMocks.sensitivity).not.toHaveBeenCalled();
  });

  it("rides all six model cards' titles through the user's own stage-3 drive", async () => {
    await renderAndOpen();
    expect(screen.getByText(en.pkpdConfigure.titleBateman)).toBeInTheDocument();

    const lanes: readonly [string, string][] = [
      ["IV bolus (1-compartment)", en.pkpdConfigure.titleIvBolus],
      ["Oral 1-compartment (Bateman)", en.pkpdConfigure.titleBateman],
      ["Repeat-dose superposition", en.pkpdConfigure.titleSuperposition],
      ["Minimal PBPK (5-compartment)", en.pkpdConfigure.titlePbpk],
      ["Pharmacodynamic (sigmoid Emax)", en.pkpdConfigure.titlePd],
      ["Population simulation (IIV on ka)", en.pkpdConfigure.titlePopulation],
    ];
    for (const [radioLabel, title] of lanes) {
      await selectModel(radioLabel);
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it("rides the per-model parameter chrome: iv-bolus, superposition, pbpk, pd, population", async () => {
    await renderAndOpen();

    // iv-bolus: the c0 chrome label + the machine ke
    await selectModel("IV bolus (1-compartment)");
    expect(screen.getByLabelText(en.pkpdConfigure.initialConcLabel)).toHaveValue(10);
    expect(screen.getByLabelText("ke (1/h)")).toHaveValue(0.35);

    // superposition: the tau chrome label + the machine n_doses
    await selectModel("Repeat-dose superposition");
    expect(screen.getByLabelText(en.pkpdConfigure.tauLabel)).toHaveValue(6);
    expect(screen.getByLabelText("n_doses")).toHaveValue(8);
    expect(
      screen.getByLabelText(en.pkpdConfigure.dosePerVolumeLabel),
    ).toHaveValue(5);

    // pbpk: the route chrome label over the machine route tokens,
    // the physiology set's chrome labels with the machine units
    await selectModel("Minimal PBPK (5-compartment)");
    expect(screen.getByLabelText("dose_mg")).toHaveValue(100);
    const routeSelect = screen.getByLabelText(en.pkpdConfigure.routeLabel);
    expect(routeSelect).toHaveValue("iv");
    expect(within(routeSelect).getByText("iv")).toBeInTheDocument();
    expect(within(routeSelect).getByText("oral")).toBeInTheDocument();
    expect(screen.getByLabelText(en.pkpdConfigure.kaOralLabel)).toHaveValue(1);
    expect(
      screen.getByLabelText(en.pkpdConfigure.fBioavailabilityLabel),
    ).toHaveValue(0.85);
    expect(screen.getByLabelText("bw (kg)")).toHaveValue(70);
    expect(screen.getByLabelText("CLint (L/h)")).toHaveValue(50);
    expect(screen.getByLabelText(en.pkpdConfigure.fuLabel)).toHaveValue(0.1);
    expect(screen.getByLabelText(en.pkpdConfigure.bpLabel)).toHaveValue(1.2);
    expect(screen.getByLabelText(en.pkpdConfigure.kpLungLabel)).toHaveValue(2);
    expect(screen.getByLabelText(en.pkpdConfigure.kpLiverLabel)).toHaveValue(5);
    expect(screen.getByLabelText(en.pkpdConfigure.kpKidneyLabel)).toHaveValue(3);
    expect(screen.getByLabelText(en.pkpdConfigure.kpRestLabel)).toHaveValue(1.5);

    // pd: the concentration-grid chrome label over the machine grid,
    // e0's chrome label, the machine emax/ec50, the Hill knob's pair
    await selectModel("Pharmacodynamic (sigmoid Emax)");
    expect(screen.getByLabelText(en.pkpdConfigure.pdGridLabel)).toHaveValue(
      "0.01 0.1 0.3 1 3 10 30 100",
    );
    expect(screen.getByLabelText(en.pkpdConfigure.baselineLabel)).toHaveValue(0);
    expect(screen.getByLabelText("emax")).toHaveValue(100);
    expect(screen.getByLabelText("ec50")).toHaveValue(10);
    expect(screen.getByLabelText(en.pkpdConfigure.hillLabel)).toHaveValue("1");
    expect(
      screen.getByText(en.pkpdConfigure.hillExplanation, { exact: false }),
    ).toBeInTheDocument();

    // population: the machine theta keys, the omega hint, the mode
    // label with its job/sync tokens and the job-default note
    await selectModel("Population simulation (IIV on ka)");
    expect(screen.getByLabelText("theta[0] dose_per_volume")).toHaveValue(5);
    expect(screen.getByLabelText("theta[1] ka (1/h)")).toHaveValue(1.5);
    expect(screen.getByLabelText("theta[2] ke (1/h)")).toHaveValue(0.25);
    expect(
      screen.getByLabelText(labelRe("omega_diag[0] (IIV var)")),
    ).toHaveValue(0.09);
    expect(screen.getByText(en.pkpdConfigure.omegaHint)).toBeInTheDocument();
    expect(screen.getByText(en.pkpdConfigure.modeLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("job")).toBeChecked();
    expect(screen.getByLabelText("sync")).not.toBeChecked();
    expect(screen.getByText(en.pkpdConfigure.popModeNote)).toBeInTheDocument();
    expect(screen.getByLabelText("n_subjects")).toHaveValue(120);
    expect(screen.getByLabelText("seed")).toHaveValue(42);
    expect(screen.getByLabelText("n_profiles")).toHaveValue(3);
  });

  it("rides the unusable-grid note when the shared grid is not usable", async () => {
    await renderAndOpen();

    // stop 0 ≤ start 0 — the honest null the note names
    fireEvent.change(screen.getByLabelText(en.pkpdConfigure.gridStopLabel), {
      target: { value: "0" },
    });
    expect(screen.getByText(en.pkpdConfigure.gridUnusableNote)).toBeInTheDocument();
    expect(
      screen.queryByText(fmt(en.pkpdConfigure.gridPointsTemplate, "49")),
    ).not.toBeInTheDocument();
  });

  it("drives the sensitivity run: the request payload pins and the verdict templates", async () => {
    pkpdMocks.sensitivity.mockResolvedValue(SENSITIVITY_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdConfigure.sensRunButton }),
    );
    // the request rides the backend's own SensitivityRequest shape
    // with the OSP defaults
    await waitFor(() => {
      expect(pkpdMocks.sensitivity).toHaveBeenCalledWith({
        model: "iv-bolus",
        params: { CL: 5, V: 20 },
        pkParameter: "AUC_inf",
        dose: 100,
        variationRange: 0.1,
        numberOfSteps: 2,
      });
    });

    // the verdict meta line rides the dictionary with the machine
    // model, count, and output path (awaited — the render follows the
    // resolved promise)
    expect(
      await screen.findByText(
        fmtN(en.pkpdConfigure.sensMetaTemplate, [
          "iv-bolus",
          "2",
          "Organism|PeripheralVenousBlood|Drug",
        ]),
      ),
    ).toBeInTheDocument();

    // the tornado's axis templates + aria ride the dictionary with
    // the machine pk_parameter and row count (the stub's probes)
    const stub = screen.getByTestId("plotly-stub");
    expect(stub).toHaveAttribute("data-trace-count", "2");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      fmt(en.pkpdConfigure.sensXAxisTemplate, "AUC_inf"),
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      en.pkpdConfigure.sensYAxisLabel,
    );
    expect(stub.getAttribute("data-aria-label")).toBe(
      fmtN(en.pkpdConfigure.sensTornadoAriaTemplate, ["AUC_inf", "2"]),
    );

    // the ranking table: the headers ride the dictionary, the rows
    // stay the engine's own machine values verbatim
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(en.pkpdConfigure.sensTableHeaderParameter),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdConfigure.sensTableHeaderPkParameter),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.pkpdConfigure.sensTableHeaderValue),
    ).toBeInTheDocument();
    expect(within(table).getByText("CL")).toBeInTheDocument();
    expect(within(table).getByText("V")).toBeInTheDocument();
    expect(within(table).getAllByText("AUC_inf").length).toBeGreaterThanOrEqual(2);
    expect(within(table).getByText("-1")).toBeInTheDocument();
    expect(within(table).getByText("0")).toBeInTheDocument();

    // the cumulative-0.9 template with the machine survivor row
    expect(
      screen.getByText(
        fmtN(en.pkpdConfigure.cumulativeTemplate, ["1", "2", "CL"]),
      ),
    ).toBeInTheDocument();

    // the registry rides behind its own toggle: the show template
    // with the machine count, the headers, the machine rows, then
    // the hide pair closes it
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.pkpdConfigure.registryShowTemplate, "3"),
      }),
    );
    const registryTable = screen.getAllByRole("table")[1] as HTMLElement;
    expect(
      within(registryTable).getByText(en.pkpdConfigure.registryHeaderName),
    ).toBeInTheDocument();
    expect(
      within(registryTable).getByText(en.pkpdConfigure.registryHeaderDisplayName),
    ).toBeInTheDocument();
    expect(
      within(registryTable).getByText(en.pkpdConfigure.registryHeaderMode),
    ).toBeInTheDocument();
    expect(
      within(registryTable).getByText(en.pkpdConfigure.registryHeaderDimension),
    ).toBeInTheDocument();
    // the registry rows: the name/displayName twins render twice each
    // (the engine's own registry carries both columns verbatim)
    expect(within(registryTable).getAllByText("C_max").length).toBeGreaterThanOrEqual(2);
    expect(within(registryTable).getAllByText("Vss").length).toBeGreaterThanOrEqual(2);
    expect(within(registryTable).getAllByText("AUC_inf").length).toBeGreaterThanOrEqual(2);
    expect(within(registryTable).getByText("Always")).toBeInTheDocument();
    expect(
      within(registryTable).getByText("Volume per body weight"),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.pkpdConfigure.registryHideButton,
      }),
    );
    expect(
      screen.queryByText("Volume per body weight"),
    ).not.toBeInTheDocument();
  });

  it("rides the bateman parameter set with the optional-F pair when the model swaps", async () => {
    await renderAndOpen();

    await userEvent.selectOptions(
      screen.getByLabelText(en.pkpdConfigure.sensModelAria),
      "bateman",
    );
    // the bateman set adds ka + the optional F with its hint
    expect(screen.getByLabelText("ka (1/h, bateman)")).toHaveValue(1.5);
    expect(
      screen.getByLabelText(labelRe(en.pkpdConfigure.fOptionalLabel)),
    ).toHaveValue(null);
    expect(screen.getByText(en.pkpdConfigure.fHint)).toBeInTheDocument();
    // the supported-parameters template follows the model
    expect(
      screen.getByText(
        fmtN(en.pkpdConfigure.sensSupportedTemplate, ["4", "bateman"]),
      ),
    ).toBeInTheDocument();
    // the pk_parameter select follows the model's own subset
    const pkParameterSelect = screen.getByLabelText(
      en.pkpdConfigure.sensPkParameterAria,
    );
    const choices = Array.from(
      (pkParameterSelect as HTMLSelectElement).options,
    ).map((o) => o.value);
    expect(choices).toEqual(["AUC_inf", "C_max", "t_max", "Thalf"]);
  });

  it("rides the busy label from the dictionary while the sensitivity run executes", async () => {
    pkpdMocks.sensitivity.mockImplementation(() => new Promise(() => undefined));
    await renderAndOpen();

    const button = screen.getByRole("button", {
      name: en.pkpdConfigure.sensRunButton,
    });
    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(screen.getByText(en.pkpdConfigure.sensRunningLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no verdict yet — the machine payload has not landed
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(pkpdMocks.sensitivity).toHaveBeenCalledTimes(1);
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    pkpdMocks.sensitivity.mockRejectedValue(
      new Error("sensitivity verdict failed: engine offline"),
    );
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdConfigure.sensRunButton }),
    );

    // the backend's own error string stays machine, verbatim
    // trued r785: the a11y absorption's per-field validation hints also
    // carry role="alert" -- disambiguate to the banner among them
    const alerts = await screen.findAllByRole("alert");
    const alert = alerts.find((node) =>
      node.textContent?.includes("Request failed: sensitivity verdict failed: engine offline"),
    );
    expect(alert).toBeDefined();
    expect(
      screen.getByText("sensitivity verdict failed: engine offline"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    pkpdMocks.sensitivity.mockResolvedValue(SENSITIVITY_ANSWER);
    await renderAndOpen();

    await userEvent.click(
      screen.getByRole("button", { name: en.pkpdConfigure.sensRunButton }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmtN(en.pkpdConfigure.sensMetaTemplate, [
            "iv-bolus",
            "2",
            "Organism|PeripheralVenousBlood|Drug",
          ]),
        ),
      ).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.pkpdConfigure.titleBateman)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdConfigure.description)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdConfigure.sensTitle)).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.pkpdConfigure.sensModelAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.pkpdConfigure.sensRunButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.pkpdConfigure.gridStartLabel),
    ).toHaveValue(0);
    expect(
      screen.getByLabelText(fa.pkpdConfigure.dosePerVolumeLabel),
    ).toHaveValue(5);
    // the verdict templates ride the Persian with the machine values
    expect(
      screen.getByText(
        fmtN(fa.pkpdConfigure.sensMetaTemplate, [
          "iv-bolus",
          "2",
          "Organism|PeripheralVenousBlood|Drug",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.pkpdConfigure.cumulativeTemplate, ["1", "2", "CL"]),
      ),
    ).toBeInTheDocument();
    const stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-xaxis-title")).toBe(
      fmt(fa.pkpdConfigure.sensXAxisTemplate, "AUC_inf"),
    );
    expect(stub.getAttribute("data-yaxis-title")).toBe(
      fa.pkpdConfigure.sensYAxisLabel,
    );
    // the machine table rows survive the switch verbatim; the
    // headers ride the Persian
    const table = screen.getByRole("table");
    expect(within(table).getByText("CL")).toBeInTheDocument();
    expect(within(table).getByText("V")).toBeInTheDocument();
    expect(
      within(table).getByText(fa.pkpdConfigure.sensTableHeaderParameter),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(fa.pkpdConfigure.sensTableHeaderPkParameter),
    ).toBeInTheDocument();
    // the registry toggle rides the Persian with the machine count
    expect(
      screen.getByRole("button", {
        name: fmt(fa.pkpdConfigure.registryShowTemplate, "3"),
      }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.pkpdConfigure.titleBateman),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.pkpdConfigure.sensRunButton,
      }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the chrome, the run, the verdict", async () => {
    pkpdMocks.sensitivity.mockResolvedValue(SENSITIVITY_ANSWER);
    render(<PKPDPage />);
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoConfigure(fa.stageVocabulary.pkpd.configure.label);

    // the model-parameter card rides the Persian with the machine
    // tokens kept Latin inside the Persian prose
    expect(screen.getByText(fa.pkpdConfigure.titleBateman)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdConfigure.description)).toHaveTextContent(
      "422",
    );
    expect(
      screen.getByLabelText(fa.pkpdConfigure.gridStartLabel),
    ).toHaveValue(0);
    expect(
      screen.getByText(fmt(fa.pkpdConfigure.gridPointsTemplate, "49")),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.pkpdConfigure.dosePerVolumeLabel),
    ).toHaveValue(5);

    // the sensitivity card's chrome rides the Persian with the
    // machine option tokens
    expect(screen.getByText(fa.pkpdConfigure.sensTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.pkpdConfigure.sensDescription)).toHaveTextContent(
      "POST /api/v1/pkpd/sensitivity",
    );
    const modelSelect = screen.getByLabelText(fa.pkpdConfigure.sensModelAria);
    expect(modelSelect).toHaveValue("iv-bolus");
    expect(within(modelSelect).getByText("iv-bolus")).toBeInTheDocument();
    expect(within(modelSelect).getByText("bateman")).toBeInTheDocument();
    expect(screen.getByLabelText("pk_parameter")).toBeInTheDocument();
    expect(screen.getByLabelText("CL (L/h)")).toHaveValue(5);
    expect(screen.getByLabelText("V (L)")).toHaveValue(20);
    expect(
      screen.getByText(
        fmtN(fa.pkpdConfigure.sensSupportedTemplate, ["6", "iv-bolus"]),
      ),
    ).toBeInTheDocument();

    // the Persian run drive
    await userEvent.click(
      screen.getByRole("button", { name: fa.pkpdConfigure.sensRunButton }),
    );
    await waitFor(() => {
      expect(pkpdMocks.sensitivity).toHaveBeenCalledWith({
        model: "iv-bolus",
        params: { CL: 5, V: 20 },
        pkParameter: "AUC_inf",
        dose: 100,
        variationRange: 0.1,
        numberOfSteps: 2,
      });
    });

    // the verdict rides the Persian templates with the machine values
    expect(
      await screen.findByText(
        fmtN(fa.pkpdConfigure.sensMetaTemplate, [
          "iv-bolus",
          "2",
          "Organism|PeripheralVenousBlood|Drug",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.pkpdConfigure.cumulativeTemplate, ["1", "2", "CL"]),
      ),
    ).toBeInTheDocument();
    const stub = screen.getByTestId("plotly-stub");
    expect(stub.getAttribute("data-aria-label")).toBe(
      fmtN(fa.pkpdConfigure.sensTornadoAriaTemplate, ["AUC_inf", "2"]),
    );
    // the machine rows stay verbatim under the Persian
    const table = screen.getByRole("table");
    expect(within(table).getByText("CL")).toBeInTheDocument();
    expect(within(table).getAllByText("AUC_inf").length).toBeGreaterThanOrEqual(2);
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.pkpdConfigure.titleBateman),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.pkpdConfigure.sensRunButton,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the r554 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.pkpdConfigure).sort()).toEqual(
      Object.keys(en.pkpdConfigure).sort(),
    );
    expect(Object.keys(en.pkpdConfigure)).toHaveLength(60);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.pkpdConfigure.titleIvBolus).toBe("IV bolus parameters");
    expect(en.pkpdConfigure.titlePopulation).toBe(
      "Population simulation parameters",
    );
    expect(en.pkpdConfigure.description).toBe(
      "The value bounds are the backend's own honest 422s — a scientific verdict, surfaced verbatim, never a client-side guess.",
    );
    expect(en.pkpdConfigure.gridUnusableNote).toBe(
      "the time grid is not usable — start < stop and step > 0",
    );
    expect(en.pkpdConfigure.gridPointsTemplate).toBe(
      "{0} grid points (the shared simulation grid)",
    );
    expect(en.pkpdConfigure.hillExplanation).toBe(
      "The sigmoidicity exponent of the Emax curve — 1 is the plain hyperbola, higher values steepen the switch (the route accepts up to 20).",
    );
    expect(en.pkpdConfigure.popModeNote).toBe(
      "job is the default — the COMPLETED job's REST result is authoritative",
    );
    expect(en.pkpdConfigure.sensTitle).toBe("Parameter sensitivity");
    expect(en.pkpdConfigure.sensRunButton).toBe("Run sensitivity");
    expect(en.pkpdConfigure.sensRunningLabel).toBe("running…");
    expect(en.pkpdConfigure.sensSupportedTemplate).toBe(
      "{0} supported PK parameters for {1} · the registry rides the answer",
    );
    expect(en.pkpdConfigure.sensMetaTemplate).toBe(
      "{0} · {1} parameters · output {2} · POST /api/v1/pkpd/sensitivity",
    );
    expect(en.pkpdConfigure.sensXAxisTemplate).toBe(
      "elasticity d ln({0}) / d ln(p) — dimensionless",
    );
    expect(en.pkpdConfigure.sensTornadoAriaTemplate).toBe(
      "the {0} sensitivity tornado over {1} parameters (signed elasticity on X, zero baseline at 0)",
    );
    expect(en.pkpdConfigure.cumulativeTemplate).toBe(
      "the cumulative-0.9 filter keeps {0} of {1} rows: {2}",
    );
    expect(en.pkpdConfigure.registryShowTemplate).toBe(
      "Show the PK-parameter registry ({0} entries)",
    );
    expect(en.pkpdConfigure.registryHideButton).toBe(
      "Hide the PK-parameter registry",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.pkpdConfigure.titleIvBolus).toContain("IV bolus");
    expect(fa.pkpdConfigure.titleBateman).toContain("Bateman");
    expect(fa.pkpdConfigure.titleSuperposition).toContain("Superposition");
    expect(fa.pkpdConfigure.titlePbpk).toContain("PBPK");
    expect(fa.pkpdConfigure.titlePd).toContain("Emax");
    expect(fa.pkpdConfigure.description).toContain("422");
    expect(fa.pkpdConfigure.initialConcLabel).toContain("c0");
    expect(fa.pkpdConfigure.tauLabel).toContain("tau");
    expect(fa.pkpdConfigure.kaOralLabel).toContain("ka");
    expect(fa.pkpdConfigure.kaOralLabel).toContain("1/h");
    expect(fa.pkpdConfigure.fBioavailabilityLabel).toContain("f");
    expect(fa.pkpdConfigure.fuLabel).toContain("fu");
    expect(fa.pkpdConfigure.bpLabel).toContain("bp");
    expect(fa.pkpdConfigure.kpLungLabel).toContain("Kp");
    expect(fa.pkpdConfigure.baselineLabel).toContain("e0");
    expect(fa.pkpdConfigure.hillLabel).toContain("Hill");
    expect(fa.pkpdConfigure.hillExplanation).toContain("Emax");
    expect(fa.pkpdConfigure.omegaHint).toContain("422");
    expect(fa.pkpdConfigure.popModeNote).toContain("job");
    expect(fa.pkpdConfigure.popModeNote).toContain("COMPLETED");
    expect(fa.pkpdConfigure.popModeNote).toContain("REST");
    expect(fa.pkpdConfigure.sensDescription).toContain(
      "POST /api/v1/pkpd/sensitivity",
    );
    expect(fa.pkpdConfigure.sensDescription).toContain("OSP-Suite");
    expect(fa.pkpdConfigure.sensDescription).toContain("sa.csv");
    expect(fa.pkpdConfigure.sensDescription).toContain("cumulative-0.9");
    expect(fa.pkpdConfigure.sensDescription).toContain("d ln(PK)/d ln(p)");
    expect(fa.pkpdConfigure.sensSupportedTemplate).toContain("PK");
    expect(fa.pkpdConfigure.sensMetaTemplate).toContain(
      "POST /api/v1/pkpd/sensitivity",
    );
    expect(fa.pkpdConfigure.sensXAxisTemplate).toContain("d ln({0}) / d ln(p)");
    expect(fa.pkpdConfigure.sensTornadoAriaTemplate).toContain("X");
    expect(fa.pkpdConfigure.cumulativeTemplate).toContain("cumulative-0.9");
    expect(fa.pkpdConfigure.registryShowTemplate).toContain("PK");
    expect(fa.pkpdConfigure.registryHeaderDisplayName).toContain(
      "displayName",
    );

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters) — except the three Latin-canonical
    // label keys (the r556 jobOptionLabel class) that stay Latin in
    // BOTH locales
    for (const key of Object.keys(fa.pkpdConfigure)) {
      if (key === "clintLabel" || key === "sensClLabel" || key === "sensVLabel") {
        continue;
      }
      expect(
        fa.pkpdConfigure[key as keyof typeof fa.pkpdConfigure],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.pkpdConfigure.sensRunningLabel).toBe("در حالِ اجرا…");
  });
});
