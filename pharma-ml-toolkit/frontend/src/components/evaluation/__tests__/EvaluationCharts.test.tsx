/**
 * part21 §4/§11.1 — the shared ML/DL evaluation-visualization layer
 * as a complete component-level contract test.
 *
 * The shared `EvaluationCharts` renders the SAME component both
 * workspaces serve: the regression family (parity + residual
 * histogram + Q–Q + the summary line), the classification family
 * (confusion raw/normalized + per-class metrics + ROC/PR/calibration),
 * the explanatory states (no evaluation block; no probability
 * curves), the sample-bound note, and the §22.5 click-through sample
 * inspector — the point's own metadata, never a plot position.
 *
 * part23 §5.3 — the interactive point-inspection contract: every
 * chart family answers a click with real content (the ROC threshold
 * line, the confusion class-pair panel with count + example row
 * identities), the reference traces are marked non-interactive (a
 * y=x click is never a sample), and a NEW evaluation result clears
 * the stale selection (no cross-answer leakage).
 *
 * PlotlyFigure is stubbed at the component boundary (the GnnLane
 * convention) with an interactive probe that exposes the real
 * `onPointSelect` contract (one button per trace, firing that trace's
 * own point 0 with the full part23 §5.3 payload) so the inspector's
 * identity assertion runs on the REAL component wiring.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stubState = vi.hoisted(() => ({
  // the last props each rendered figure received, keyed by its
  // ariaLabel — the trace-construction assertions read them directly
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type: string;
      readonly name?: string;
      readonly x?: readonly unknown[];
      readonly y?: readonly unknown[];
      readonly customdata?: readonly unknown[];
    }[];
    readonly ariaLabel: string;
    readonly onPointSelect?: (point: {
      pointIndex: number | null;
      pointNumber: number | readonly number[];
      curveNumber: number | null;
      traceName: string | null;
      x: unknown;
      y: unknown;
      customdata: unknown;
    }) => void;
  }) => {
    stubState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div>
        <div data-testid={`plotly-${props.data[0]?.type ?? "none"}`} />
        <span>{props.ariaLabel}</span>
        {props.onPointSelect !== undefined
          ? props.data.map((trace, i) => (
              <button
                key={i}
                type="button"
                onClick={() =>
                  props.onPointSelect?.({
                    pointIndex: 0,
                    // heatmap clicks deliver the [row, col] pair — the
                    // probe fires row 0, col 1 (a real off-diagonal
                    // cell); cartesian traces deliver the scalar
                    pointNumber: trace.type === "heatmap" ? [0, 1] : 0,
                    curveNumber: i,
                    traceName: trace.name ?? null,
                    x: trace.x?.[0],
                    y: trace.y?.[0],
                    customdata: Array.isArray(trace.customdata)
                      ? trace.customdata[0]
                      : undefined,
                  })
                }
              >
                {`select-trace-${i}-point-0`}
              </button>
            ))
          : null}
      </div>
    );
  },
}));

import { EvaluationCharts } from "@/components/evaluation/EvaluationCharts";
import { PrCurveChart } from "@/components/evaluation/PrCurveChart";
import { buildEvaluationExportRows, buildPredictionExportRows } from "@/components/evaluation/exportRows";
import type { PredictResponse, PrCurveSeries } from "@/services/ml/client";

// part27 Phase 10 — the inspector's structure lane rides the real
// chemistry client; the networked surface is mocked (the module keeps
// its types + the parser the inspector consumes)
const structureSvgMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      ...actual.chemistryApi,
      structureSvg: structureSvgMock,
    },
  };
});

const PARITY_LABEL =
  "the actual-versus-predicted parity scatter over the evaluation sample";
const ROC_LABEL =
  "the one-vs-rest ROC curves per class over the evaluation sample";
const CONFUSION_LABEL =
  "the confusion matrix heatmap over 5 evaluation rows and 3 classes";

beforeEach(() => {
  stubState.figures.clear();
  structureSvgMock.mockReset();
});

function regressionResult(): PredictResponse {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    name: i,
    actual: i * 1.1,
    predicted: i * 1.1 + 0.05,
    residual: -0.05,
    smiles: null,
  }));
  return {
    mode: "sync",
    model_id: "mdl-test",
    n_rows: 500,
    predictions: rows.map((r) => r.predicted),
    probabilities: null,
    evaluation: {
      target: "y",
      task: "regression",
      target_units: null,
      smiles_col: null,
      n_rows_available: 500,
      n_rows_evaluated: 12,
      rows,
      residual_diagnostics: {
        histogram: {
          bin_edges: [-0.1, -0.05, 0.0, 0.05, 0.1],
          counts: [2, 4, 4, 2],
        },
        stats: {
          mean: -0.05,
          median: -0.05,
          std: 0.02,
          min: -0.1,
          max: 0.0,
          n: 12,
        },
        qq: {
          theoretical: [-1.6, -1.0, -0.5, 0.0, 0.5, 1.0, 1.6],
          empirical: [-1.5, -1.1, -0.4, 0.0, 0.4, 1.1, 1.5],
        },
      },
      regression_metrics: {
        r2: 0.9998,
        rmse: 0.05,
        mae: 0.05,
        medae: 0.05,
        max_error: 0.05,
        n: 12,
      },
      class_metrics: null,
      roc_curves: null,
      pr_curves: null,
      calibration: null,
    },
  };
}

function classificationResult(withCurves: boolean): PredictResponse {
  const rows = [
    { name: 0, actual: 1, predicted: 1, residual: null, smiles: "CCO" },
    { name: 1, actual: 1, predicted: 1, residual: null, smiles: "CCC" },
    { name: 2, actual: 0, predicted: 0, residual: null, smiles: "CCN" },
    { name: 3, actual: 0, predicted: 1, residual: null, smiles: "CCCl" },
    { name: 4, actual: 2, predicted: 2, residual: null, smiles: "CCBr" },
  ];
  return {
    mode: "sync",
    model_id: "mdl-test",
    n_rows: 5,
    predictions: [1, 1, 0, 1, 2],
    probabilities: withCurves
      ? {
          classes: [0, 1, 2],
          rows: [
            [0.05, 0.9, 0.05],
            [0.05, 0.85, 0.1],
            [0.8, 0.1, 0.1],
            [0.3, 0.6, 0.1],
            [0.1, 0.1, 0.8],
          ],
        }
      : null,
    evaluation: {
      target: "y",
      task: "classification",
      target_units: null,
      smiles_col: "smiles",
      n_rows_available: 5,
      n_rows_evaluated: 5,
      rows,
      residual_diagnostics: null,
      regression_metrics: null,
      class_metrics: {
        rows: [
          { label: "0", precision: 1, recall: 0.5, f1: 0.6667, support: 2 },
          { label: "1", precision: 0.6667, recall: 1, f1: 0.8, support: 2 },
          { label: "2", precision: 1, recall: 1, f1: 1, support: 1 },
        ],
        macro: { precision: 0.8889, recall: 0.8333, f1: 0.8556 },
        weighted: { precision: 0.8667, recall: 0.8, f1: 0.7867 },
        accuracy: 0.8,
        balanced_accuracy: 0.8333,
        mcc: 0.735,
        confusion: {
          labels: ["0", "1", "2"],
          matrix: [
            [1, 1, 0],
            [0, 2, 0],
            [0, 0, 1],
          ],
        },
        class_distribution: {
          actual: [
            { label: "0", count: 2 },
            { label: "1", count: 2 },
            { label: "2", count: 1 },
          ],
          predicted: [
            { label: "0", count: 1 },
            { label: "1", count: 3 },
            { label: "2", count: 1 },
          ],
        },
        averaging: "macro (unweighted per-class mean) + support-weighted",
        n: 5,
      },
      roc_curves: withCurves
        ? [
            {
              label: "0",
              fpr: [0, 0.6, 1],
              tpr: [0, 0.5, 1],
              thresholds: [0.8, 0.3, 0.05],
              auc: 0.65,
              n_pos: 2,
              n_neg: 3,
            },
            {
              label: "1",
              fpr: [0, 0.5, 1],
              tpr: [0, 1, 1],
              thresholds: [0.9, 0.6, 0.05],
              auc: 0.9,
              n_pos: 2,
              n_neg: 3,
            },
            {
              label: "2",
              fpr: [0, 0.75, 1],
              tpr: [0, 1, 1],
              thresholds: [0.8, 0.1, 0.05],
              auc: 0.875,
              n_pos: 1,
              n_neg: 4,
            },
          ]
        : null,
      pr_curves: withCurves
        ? [
            {
              label: "0",
              recall: [0, 0.5, 1],
              precision: [1, 0.5, 0.4],
              thresholds: [0.8, 0.3, 0.05],
              average_precision: 0.55,
              prevalence: 0.4,
              n_pos: 2,
            },
          ]
        : null,
      calibration: withCurves
        ? {
            bins: [
              { mean_predicted: 0.1, observed: 0, count: 2 },
              { mean_predicted: 0, observed: 0, count: 0 },
              { mean_predicted: 0.85, observed: 1, count: 2 },
              { mean_predicted: 0.8, observed: 1, count: 1 },
            ],
            n: 5,
            positive_class: "1",
          }
        : null,
    },
  };
}

function renderCharts(result: PredictResponse) {
  return render(
    <EvaluationCharts
      result={result}
      modelId="mdl-test"
      datasetId="ds-test"
    />,
  );
}

/** The stub's root element for one chart, scoped by its ariaLabel. */
function chartRoot(label: string): HTMLElement {
  const span = screen.getByText(label);
  const root = span.closest("div");
  if (root === null) {
    throw new Error(`no stub root for ${label}`);
  }
  return root;
}

describe("part21 §3.1 — the shared evaluation charts (regression family)", () => {
  it("renders the parity scatter, the residual histogram, the Q–Q plot, and the summary", () => {
    renderCharts(regressionResult());
    // the parity scatter (the §22.5 extraction)
    expect(
      screen.getByText(/actual-versus-predicted parity scatter/),
    ).toBeInTheDocument();
    // the residual histogram + the Q–Q plot (the part21 additions)
    expect(screen.getByText(/Residual distribution/)).toBeInTheDocument();
    expect(screen.getByText(/Normal Q–Q of the residuals/)).toBeInTheDocument();
    // the residual summary line over the real stats
    expect(screen.getByText(/mean -0.0500/)).toBeInTheDocument();
    expect(screen.getByText(/12 numeric residuals/)).toBeInTheDocument();
  });

  it("reports the sample bound on the surface", () => {
    renderCharts(regressionResult());
    expect(
      screen.getByText(/12 of 500 rows plotted \(the route's own sample bound\)/),
    ).toBeInTheDocument();
  });

  it("clicks through to the point's own row metadata (§22.5's identity)", async () => {
    const user = userEvent.setup();
    renderCharts(regressionResult());
    // the parity chart's own probe button (scoped — the histogram and
    // the Q–Q plot carry their own inspection probes now too)
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    // the inspector shows the REAL row's own identity, never a position
    await waitFor(() => {
      expect(screen.getByText("Selected sample (the point's own metadata)")).toBeInTheDocument();
    });
    // actual 0 * 1.1 = 0 — the first row's actual value
    expect(screen.getByText("mdl-test")).toBeInTheDocument();
    expect(screen.getByText("ds-test")).toBeInTheDocument();
    expect(screen.getByText("regression")).toBeInTheDocument();
    // the regression answer carried no probability block: the field
    // stays hidden (an absent field never reads as a zero score)
    expect(screen.queryByText("class probabilities")).toBeNull();
  });

  it("shows the selected row's own class probabilities when the answer carried them", async () => {
    const user = userEvent.setup();
    // a contract-legal regression answer that also carried a
    // probability block (positionally aligned with the rows)
    const result = regressionResult();
    const withProbabilities: PredictResponse = {
      ...result,
      probabilities: {
        classes: [0, 1],
        rows: Array.from({ length: 12 }, (_, i) => [
          0.25 + i / 100,
          0.75 - i / 100,
        ]),
      },
    };
    renderCharts(withProbabilities);
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    // row 0's own vector — read through the row's position in the
    // evaluation rows, never a plot position
    expect(screen.getByText("class probabilities")).toBeInTheDocument();
    expect(screen.getByText("0=0.250 · 1=0.750")).toBeInTheDocument();
  });

  it("part27 Phase 10: the point-click inspector depicts the row's own SMILES — the real 2D drawing, the textual alternative, the unit labels, and the Escape lane", async () => {
    const user = userEvent.setup();
    const result = regressionResult();
    const evaluationBlock = result.evaluation!;
    // row 0 carries the SMILES; the answer carries units + the column
    const withSmiles: PredictResponse = {
      ...result,
      evaluation: {
        ...evaluationBlock,
        target_units: "log10 µM",
        smiles_col: "smiles",
        rows: evaluationBlock.rows.map((row, i) => ({
          ...row,
          smiles: i === 0 ? "CCO" : null,
        })),
      },
    };
    structureSvgMock.mockResolvedValue({
      svg: "<svg>ethanol</svg>",
      width: 300,
      height: 200,
    });
    renderCharts(withSmiles);
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    // the structure image renders the row's own SMILES depiction
    const img = await screen.findByTestId("eval-row-structure");
    expect(img.getAttribute("src")).toContain(
      encodeURIComponent("<svg>ethanol</svg>"),
    );
    // the textual alternative to the drawing: the SMILES itself
    // (the SMILES field carries it too — both are the honest text)
    expect(screen.getAllByText("CCO").length).toBeGreaterThanOrEqual(2);
    // the unit-labelled values + the structure provenance
    expect(screen.getByText("actual y (log10 µM)")).toBeInTheDocument();
    expect(screen.getByText("structures from")).toBeInTheDocument();
    // the Escape lane clears the modal (the open-attribute path)
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("eval-row-structure")).toBeNull();
  });

  it("part27 Phase 10: an absent SMILES answers the explicit unavailable state — never a blank box", async () => {
    const user = userEvent.setup();
    // every row lacks a SMILES: the explicit state, no depiction call
    renderCharts(regressionResult());
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    expect(
      screen.getByText(/no SMILES carried by this dataset — no structure available/),
    ).toBeInTheDocument();
    expect(structureSvgMock).not.toHaveBeenCalled();
  });

  it("part27 Phase 10: a refused depiction answers the explicit error state", async () => {
    const user = userEvent.setup();
    const result = regressionResult();
    const evaluationBlock = result.evaluation!;
    const withSmiles: PredictResponse = {
      ...result,
      evaluation: {
        ...evaluationBlock,
        rows: evaluationBlock.rows.map((row, i) => ({
          ...row,
          smiles: i === 0 ? "CCO" : null,
        })),
      },
    };
    structureSvgMock.mockRejectedValueOnce(
      new Error("unparseable SMILES 'CCO'"),
    );
    renderCharts(withSmiles);
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    expect(
      await screen.findByTestId("eval-row-structure-error"),
    ).toHaveTextContent(/structure unavailable: unparseable SMILES 'CCO'/);
    // the textual alternative stays visible through the failure
    expect(screen.getAllByText("CCO").length).toBeGreaterThanOrEqual(1);
  });


  it("part27 Phase 10: the keyboard sample picker opens the same inspector as the point click (the keyboard path to the same rows)", async () => {
    const user = userEvent.setup();
    renderCharts(regressionResult());
    // the picker's row buttons are focusable and select the same row
    const button = screen.getByRole("button", {
      name: "row 0 — actual 0 · predicted 0.05",
    });
    await user.click(button);
    await waitFor(() => {
      expect(screen.getByText("Selected sample (the point's own metadata)")).toBeInTheDocument();
    });
    expect(screen.getByText("mdl-test")).toBeInTheDocument();
    // the structure lane renders its absent-SMILES state (this
    // fixture's rows carry no SMILES)
    expect(
      screen.getByText(/no SMILES carried by this dataset — no structure available/),
    ).toBeInTheDocument();
  });

  it("marks the parity reference trace non-interactive (the multi-trace guard)", () => {
    renderCharts(regressionResult());
    const traces = stubState.figures.get(PARITY_LABEL)?.data;
    expect(traces).toBeDefined();
    expect(traces).toHaveLength(2);
    // the sample trace stays interactive (absent flag = interactive)
    expect(traces![0]!["name"]).toBe("samples");
    expect(traces![0]!["interactive"]).toBeUndefined();
    // the y = x reference line opts out — its two points can never
    // reach onPointSelect as sample rows
    expect(traces![1]!["name"]).toBe("y = x");
    expect(traces![1]!["interactive"]).toBe(false);
  });

  it("part27 Phase 10: the parity hover carries EXACTLY Actual and Predicted — never row IDs, SMILES or residual", () => {
    renderCharts(regressionResult());
    const traces = stubState.figures.get(PARITY_LABEL)?.data;
    expect(traces).toBeDefined();
    const samples = traces![0]! as {
      customdata?: readonly (readonly unknown[])[];
      hovertemplate?: string;
    };
    // customdata is trimmed to the actual/predicted pair — no other
    // field rides the wire where a template could print it
    expect(Array.isArray(samples.customdata)).toBe(true);
    expect(samples.customdata![0]).toHaveLength(2);
    expect(samples.customdata![0]![0]).toBe(0); // actual of row 0
    expect(samples.customdata![0]![1]).toBe(0.05); // predicted of row 0
    // the template prints exactly the two requested values
    const template = samples.hovertemplate ?? "";
    expect(template).toContain("actual %{customdata[0]");
    expect(template).toContain("predicted %{customdata[1]");
    // and nothing else leaks: no row identity, no SMILES, no residual
    expect(template).not.toContain("row");
    expect(template).not.toContain("residual");
    expect(template).not.toContain("%{customdata[2]");
  });

  it("never selects a sample from a reference-trace payload (belt and suspenders)", async () => {
    const user = userEvent.setup();
    renderCharts(regressionResult());
    const parity = chartRoot(PARITY_LABEL);
    // the stub fires the reference trace's own payload (curveNumber 1,
    // traceName "y = x") — the real PlotlyFigure would have dropped
    // it; ParityChart's guard rejects it regardless
    await user.click(within(parity).getByText("select-trace-1-point-0"));
    expect(
      screen.queryByText("Selected sample (the point's own metadata)"),
    ).toBeNull();
  });

  it("clears the selected row when a new evaluation result arrives (no stale selection)", async () => {
    const user = userEvent.setup();
    const first = renderCharts(regressionResult());
    const parity = chartRoot(PARITY_LABEL);
    await user.click(within(parity).getByText("select-trace-0-point-0"));
    expect(
      screen.getByText("Selected sample (the point's own metadata)"),
    ).toBeInTheDocument();

    // a fresh answer (new rows identity) resets the selection — the
    // inspector from the previous answer must not survive it
    first.rerender(
      <EvaluationCharts
        result={regressionResult()}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(
      screen.queryByText("Selected sample (the point's own metadata)"),
    ).toBeNull();
  });

  it("opens the residual-histogram bin detail on a bar click", async () => {
    const user = userEvent.setup();
    renderCharts(regressionResult());
    const histogram = chartRoot(
      "the residual distribution histogram over the evaluation sample",
    );
    await user.click(within(histogram).getByText("select-trace-0-point-0"));
    // the first bar's own customdata: edges [-0.1, -0.05), count 2
    expect(
      screen.getByText("bin [-0.1000, -0.0500): 2 samples"),
    ).toBeInTheDocument();
  });

  it("opens the Q–Q order-statistic detail on a point click", async () => {
    const user = userEvent.setup();
    renderCharts(regressionResult());
    const qq = chartRoot(
      "the normal quantile-quantile plot of the evaluation sample's residuals",
    );
    await user.click(within(qq).getByText("select-trace-0-point-0"));
    // the first ordered residual's own pair, 1-based order of 7
    expect(
      screen.getByText(
        "theoretical -1.6000 vs empirical -1.5000 (point 1 of 7)",
      ),
    ).toBeInTheDocument();
  });

  it("handles null residuals in the sample without fabricating diagnostics", () => {
    const result = regressionResult();
    const evaluation = result.evaluation!;
    const rows = evaluation!.rows.map((row) => ({
      ...row,
      residual: null,
    }));
    const bare: PredictResponse = {
      ...result,
      evaluation: {
        ...evaluation,
        rows,
        residual_diagnostics: null,
      },
    };
    renderCharts(bare);
    expect(screen.getByText(/parity: actual vs predicted|regression diagnostics/)).toBeInTheDocument();
    expect(screen.queryByText(/Residual distribution/)).toBeNull();
    expect(screen.queryByText(/Normal Q–Q/)).toBeNull();
  });

  it("builds the evaluation export rows (the shared §3.4 lane)", () => {
    const result = regressionResult();
    const built = buildEvaluationExportRows(result);
    expect(built.columns).toEqual([
      "row",
      "actual",
      "predicted",
      "residual",
      "smiles",
    ]);
    expect(built.rows).toHaveLength(12);
    expect(built.rows[0]).toMatchObject({ row: 0, actual: 0 });
    const preds = buildPredictionExportRows(result);
    expect(preds.columns).toEqual(["prediction"]);
    expect(preds.rows).toHaveLength(12);
  });
});

describe("part21 §3.1 — the shared evaluation charts (classification family)", () => {
  it("renders the confusion matrix, the metrics table, and every curve family", () => {
    renderCharts(classificationResult(true));
    expect(screen.getByText(/confusion matrix heatmap/)).toBeInTheDocument();
    expect(screen.getByText(/Per-class metrics over the sample/)).toBeInTheDocument();
    expect(screen.getByText(/ROC curves \(one-vs-rest, per class\)/)).toBeInTheDocument();
    expect(screen.getByText(/Precision–Recall curves \(one-vs-rest, per class\)/)).toBeInTheDocument();
    expect(screen.getByText(/Reliability diagram \(positive class\)/)).toBeInTheDocument();
    // the per-class metrics table's own rows (string labels, real supports)
    expect(screen.getAllByRole("cell", { name: "0.6667" })).toHaveLength(2);
    expect(screen.getAllByRole("cell", { name: "5" }).length).toBeGreaterThan(0);
  });

  it("toggles the confusion matrix between raw counts and the per-true-class normalized view", async () => {
    const user = userEvent.setup();
    renderCharts(classificationResult(true));
    await user.click(screen.getByText("Show normalized (per true class)"));
    expect(
      screen.getByText("Show raw counts"),
    ).toBeInTheDocument();
    // back again — the toggle is a control, not a one-way trip
    await user.click(screen.getByText("Show raw counts"));
    expect(
      screen.getByText("Show normalized (per true class)"),
    ).toBeInTheDocument();
  });

  it("opens the class-pair panel with the count and example identities on a cell click", async () => {
    const user = userEvent.setup();
    renderCharts(classificationResult(true));
    const confusion = chartRoot(CONFUSION_LABEL);
    // the probe fires the heatmap [0, 1] cell: actual "0" → predicted
    // "1" — one sample (row 3) of the two-row actual-"0" class
    await user.click(within(confusion).getByText("select-trace-0-point-0"));
    const panelLine = screen.getByText(
      "actual 0 → predicted 1: 1 sample (50.0% of row)",
    );
    expect(panelLine).toBeInTheDocument();
    // the example names the REAL row identity that landed in the cell
    expect(
      screen.getByText(/Examples \(up to 8, the rows' own identities\): 3/),
    ).toBeInTheDocument();
    // the panel clears on demand (keyboard-accessible dismiss)
    await user.click(
      within(panelLine.closest("div")!).getByRole("button", { name: "Clear" }),
    );
    expect(
      screen.queryByText("actual 0 → predicted 1: 1 sample (50.0% of row)"),
    ).toBeNull();
  });

  it("opens the ROC threshold detail on a curve-point click and clears it on new data", async () => {
    const user = userEvent.setup();
    const first = renderCharts(classificationResult(true));
    const roc = chartRoot(ROC_LABEL);
    // trace 0 is class "0"'s curve; point 0 carries its own customdata
    // [label, fpr, tpr, threshold] — the detail reports all of it plus
    // the curve's own AUC
    await user.click(within(roc).getByText("select-trace-0-point-0"));
    expect(
      screen.getByText(
        "label 0 · threshold 0.800 · FPR 0.000 · TPR 0.000 · AUC 0.650",
      ),
    ).toBeInTheDocument();
    // the chance diagonal is non-interactive: its trace opts out, so a
    // reference-line click can never pose as a threshold point
    const rocTraces = stubState.figures.get(ROC_LABEL)?.data;
    expect(rocTraces).toBeDefined();
    const chance = rocTraces!.find((t) => t["name"] === "chance");
    expect(chance).toBeDefined();
    expect(chance!["interactive"]).toBe(false);
    // a fresh answer clears the stale threshold detail
    first.rerender(
      <EvaluationCharts
        result={classificationResult(true)}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(
      screen.queryByText(
        "label 0 · threshold 0.800 · FPR 0.000 · TPR 0.000 · AUC 0.650",
      ),
    ).toBeNull();
  });

  it("opens the PR threshold detail on a curve-point click; the prevalence baseline opts out", async () => {
    const user = userEvent.setup();
    renderCharts(classificationResult(true));
    const pr = chartRoot(
      "the one-vs-rest precision-recall curves per class over the evaluation sample",
    );
    await user.click(within(pr).getByText("select-trace-0-point-0"));
    expect(
      screen.getByText(
        "label 0 · precision 1.000 · recall 0.000 · threshold 0.800 · AP 0.550 · prevalence 0.400",
      ),
    ).toBeInTheDocument();
    // the prevalence baseline (trace 1) is reference decoration
    const prTraces = stubState.figures.get(
      "the one-vs-rest precision-recall curves per class over the evaluation sample",
    )?.data;
    expect(prTraces).toBeDefined();
    expect(prTraces![1]!["name"]).toBe("0 prevalence");
    expect(prTraces![1]!["interactive"]).toBe(false);
  });

  it("opens the calibration bin detail on a bin click", async () => {
    const user = userEvent.setup();
    renderCharts(classificationResult(true));
    const calibration = chartRoot(
      "the reliability diagram of the positive-class probabilities over the evaluation sample",
    );
    await user.click(
      within(calibration).getByText("select-trace-0-point-0"),
    );
    // the first occupied bin: mean-predicted 0.1, observed 0, count 2
    expect(
      screen.getByText(
        "bin mean-predicted 0.1000 vs observed 0.0000 (count 2)",
      ),
    ).toBeInTheDocument();
  });

  it("renders the explanatory state when the answer carried no probability block", () => {
    renderCharts(classificationResult(false));
    // the confusion matrix + metrics stay (they need only aligned rows)
    expect(screen.getByText(/confusion matrix heatmap/)).toBeInTheDocument();
    expect(screen.getByText(/Per-class metrics over the sample/)).toBeInTheDocument();
    // the curves are absent — with the honest explanation
    expect(
      screen.getByText(/No ROC\/PR\/calibration charts/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ROC curves/)).toBeNull();
  });

  it("renders the no-evaluation explanatory state (inline-row answers)", () => {
    const result = classificationResult(true);
    const bare: PredictResponse = { ...result, evaluation: null };
    renderCharts(bare);
    expect(
      screen.getByText(/No evaluation block in this answer/),
    ).toBeInTheDocument();
  });

  it("renders non-numeric class labels in the metrics table verbatim", () => {
    const result = classificationResult(true);
    const evaluation = result.evaluation;
    const classMetrics = evaluation !== null && evaluation.class_metrics !== null
      ? {
          ...evaluation.class_metrics,
          rows: evaluation.class_metrics.rows.map((row) => ({
            ...row,
            label: `active-${row.label}`,
          })),
        }
      : null;
    const relabeled: PredictResponse =
      evaluation !== null
        ? { ...result, evaluation: { ...evaluation, class_metrics: classMetrics } }
        : result;
    renderCharts(relabeled);
    expect(screen.getByText("active-0")).toBeInTheDocument();
    expect(screen.getByText("active-2")).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// part27 Phase 7 (r594 — the thirty-rounds firing) — the multi-class
// series-differentiation contract on the REAL curve construction

describe("the PR curve family rides the series-differentiation engine (r594)", () => {
  const PR_LABEL =
    "the one-vs-rest precision-recall curves per class over the evaluation sample";

  function manyClasses(n: number): PrCurveSeries[] {
    // n one-vs-rest curves — the >5-category family the Phase-7 text
    // names; the walk itself is minimal (any monotone walk charts)
    return Array.from({ length: n }, (_, i) => ({
      label: `class-${i}`,
      recall: [0, 0.5, 1],
      precision: [1, 0.8, 0.6],
      thresholds: [1, 0.7, 0.4],
      average_precision: 0.5 + (i % 10) / 100,
      prevalence: 1 / n,
      n_pos: 1,
    }));
  }

  it("series 0-6 ride the seven-token set solid; series 7+ re-hue dashed", () => {
    render(
      <PrCurveChart curves={manyClasses(12)} />,
    );
    const traces = stubState.figures.get(PR_LABEL)?.data;
    expect(traces).toBeDefined();
    // 12 curves + 12 prevalence baselines = 24 traces, interleaved
    // curve, baseline, curve, baseline, ...
    expect(traces).toHaveLength(24);
    // series 0: chart-1, solid
    const s0 = traces![0]!["line"] as Record<string, unknown>;
    expect(s0["color"]).toBe("var(--chart-1)");
    expect(s0["dash"]).toBe("solid");
    // series 6: chart-7, still solid (the seventh token)
    const s6 = traces![12]!["line"] as Record<string, unknown>;
    expect(s6["color"]).toBe("var(--chart-7)");
    expect(s6["dash"]).toBe("solid");
    // series 7: the SECOND appearance of chart-1 — now dashed
    const s7 = traces![14]!["line"] as Record<string, unknown>;
    expect(s7["color"]).toBe("var(--chart-1)");
    expect(s7["dash"]).toBe("dash");
    // series 11: chart-5, dashed (the 12-class chart's last curve)
    const s11 = traces![22]!["line"] as Record<string, unknown>;
    expect(s11["color"]).toBe("var(--chart-5)");
    expect(s11["dash"]).toBe("dash");
  });

  it("the prevalence baselines keep their own dot rung (decoration, not data)", () => {
    render(
      <PrCurveChart curves={manyClasses(3)} />,
    );
    const traces = stubState.figures.get(PR_LABEL)?.data;
    expect(traces).toHaveLength(6);
    // every odd trace is the class's prevalence baseline: same hue as
    // its curve, width 1, the dot rung, non-interactive
    for (let i = 0; i < 3; i += 1) {
      const curve = traces![i * 2]!["line"] as Record<string, unknown>;
      const base = traces![i * 2 + 1]!["line"] as Record<string, unknown>;
      expect(base["color"]).toBe(curve["color"]);
      expect(base["dash"]).toBe("dot");
      expect(base["width"]).toBe(1);
      expect(traces![i * 2 + 1]!["interactive"]).toBe(false);
    }
  });

  it("the 28-series roof stays pairwise distinguishable in the chart", () => {
    // the engine's contract proven through the component: every
    // curve trace differs from every other on (color, dash)
    render(
      <PrCurveChart curves={manyClasses(28)} />,
    );
    const traces = stubState.figures.get(PR_LABEL)?.data;
    expect(traces).toHaveLength(56);
    const styles = new Set<string>();
    for (let i = 0; i < 28; i += 1) {
      const line = traces![i * 2]!["line"] as Record<string, unknown>;
      styles.add(`${line["color"]}|${line["dash"]}`);
    }
    // 28 distinct (hue, dash) pairs — no two curves share both axes
    expect(styles.size).toBe(28);
  });
});
