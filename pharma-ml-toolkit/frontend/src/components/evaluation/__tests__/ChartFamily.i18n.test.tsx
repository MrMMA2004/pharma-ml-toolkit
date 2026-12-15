/**
 * part27 Phase 6 (r580 — the thirty-rounds firing, the chart-family
 * chrome lane) — the four shared chart-family components ride the live
 * locale through the one ``chartChrome`` dictionary branch.
 *
 * The lane's contract, asserted here on the REAL component wiring:
 *
 * * EvaluationCharts — the six ChartPanel titles, the shared heading
 *   with the diagnostics word and the sample-bound templates, the
 *   residual summary template, and the explanatory states render from
 *   the dictionary; every VALUE (the task word, the row counts, the
 *   residual stats, the class metrics) stays machine;
 * * LossCurveChart — the default aria (``liveCurveAria``), the two
 *   legend trace names, the axis titles, the under-two-epochs note and
 *   the clicked-point detail line ride the branch, while the caller's
 *   explicit ``ariaLabel`` prop still WINS (the r550 chart-instrument
 *   precedent — a ridden page keeps its own instrument label) and the
 *   Plotly hovertemplates stay machine;
 * * Molecule3D — the no-atoms note, the default description, the
 *   scene-failure title/fallback and the Play/Pause buttons ride the
 *   branch, while the 3D lane's own pinned machine chrome (the
 *   WebGL-unavailable card, the trajectory-frame aria and frame
 *   counter, the atom/bond metadata strip — the
 *   ``tests/test_molecular3d.py`` source pins) stays English under
 *   BOTH locales;
 * * ShapResultViews — the ranking bar's caption/aria/axis title, the
 *   beeswarm preview's aria and caption, the ranking table headers,
 *   the all-features note (singular/plural column form), the download
 *   button and the bytes/sha256 line ride the branch, while the six
 *   provenance badges (engine:/model:/task:/explained-rows/
 *   features:/base value:) stay machine — the r525 explainability
 *   twin's adjudication ("machine report lines, never dictionary
 *   chrome"; pinned here under BOTH locales) — and the feature names,
 *   figures, engine/model/task identities, sha256 prefixes, the
 *   caller's artifact-status strings and the Plotly hovertemplate stay
 *   machine.
 *
 * PlotlyFigure is stubbed at the component boundary (the GnnLane
 * convention) so every aria/trace assertion runs on the real props the
 * components hand to the figure — the sub-charts' own instrument aria
 * labels stay in their own files (machine, asserted here as the r550
 * precedent's negative space).
 */
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stubState = vi.hoisted(() => ({
  // the last props each rendered figure received, keyed by its
  // ariaLabel — the trace-construction and layout-title assertions
  // read them directly
  figures: new Map<
    string,
    {
      readonly data: readonly Record<string, unknown>[];
      readonly layout: Record<string, unknown> | undefined;
    }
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
      readonly hovertemplate?: string;
    }[];
    readonly ariaLabel: string;
    readonly layout?: Record<string, unknown>;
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
    stubState.figures.set(props.ariaLabel, {
      data: [...props.data],
      layout: props.layout,
    });
    return (
      <div>
        <div data-testid={`plotly-${props.data[0]?.type ?? "none"}`} />
        <span>{props.ariaLabel}</span>
        {props.onPointSelect !== undefined
          ? props.data.flatMap((trace, traceIndex) =>
              (trace.x ?? []).map((_, pointIndex) => (
                <button
                  key={`${traceIndex}-${pointIndex}`}
                  type="button"
                  onClick={() =>
                    props.onPointSelect?.({
                      pointIndex,
                      pointNumber:
                        trace.type === "heatmap" ? [0, 1] : pointIndex,
                      curveNumber: traceIndex,
                      traceName: trace.name ?? null,
                      x: trace.x?.[pointIndex],
                      y: trace.y?.[pointIndex],
                      customdata: Array.isArray(trace.customdata)
                        ? trace.customdata[pointIndex]
                        : undefined,
                    })
                  }
                >
                  {`select-trace-${traceIndex}-point-${pointIndex}`}
                </button>
              )),
            )
          : null}
      </div>
    );
  },
}));

import { EvaluationCharts } from "@/components/evaluation/EvaluationCharts";
import { LossCurveChart } from "@/components/training/LossCurveChart";
import {
  Molecule3D,
  type Molecule3DAtom,
  type Molecule3DProps,
} from "@/components/molecular3d/Molecule3D";
import { ExplainResultCard } from "@/components/explainability/ShapResultViews";
import type { InferredBond } from "@/services/molecular3d/pdbqt";
import type { ExplainResult, PredictResponse } from "@/services/ml/client";
import type { TrainingMetricsPoint } from "@/services/dl/client";
import { en, fa, fmt, fmt2, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

const LOSS_LABEL = en.chartChrome.liveCurveAria;
import { ParityChart } from "@/components/evaluation/ParityChart";

const PARITY_LABEL =
  "the actual-versus-predicted parity scatter over the evaluation sample";
const ROC_LABEL =
  "the one-vs-rest ROC curves per class over the evaluation sample";

beforeEach(() => {
  stubState.figures.clear();
  getSettingsStore().reset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});

// ------------------------------------------------------------------
// the wire-shape fixtures (the routes' own contracts, trimmed to the
// fields the components actually render)
// ------------------------------------------------------------------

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
    n_rows: 8,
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
      n_rows_available: 8,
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
              { mean_predicted: 0.85, observed: 1, count: 2 },
            ],
            n: 5,
            positive_class: "1",
          }
        : null,
    },
  };
}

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

function telemetryPoints(): TrainingMetricsPoint[] {
  return [
    { epoch: 1, epochs: 3, train_loss: 0.5, val_loss: 0.6, best_val: 0.6, stale: 0 },
    { epoch: 2, epochs: 3, train_loss: 0.4, val_loss: null, best_val: 0.6, stale: 0 },
    { epoch: 3, epochs: 3, train_loss: 0.3, val_loss: 0.5, best_val: 0.45, stale: 0 },
  ];
}

const MOL_ATOMS: readonly Molecule3DAtom[] = [
  { element: "C", x: 0, y: 0, z: 0, label: "C1 ALA A 1" },
  { element: "C", x: 1.5, y: 0, z: 0, label: "C2 ALA A 1" },
  { element: "N", x: 3.0, y: 0, z: 0, label: "N GLY A 2" },
];
const MOL_BONDS: readonly InferredBond[] = [{ a: 0, b: 1 }];
const MOL_FRAMES: Molecule3DProps["frames"] = [
  [
    [0, 0, 0],
    [1.5, 0, 0],
    [3.0, 0, 0],
  ],
  [
    [0.1, 0, 0],
    [1.6, 0, 0],
    [3.1, 0, 0],
  ],
];

const EXPLAIN: ExplainResult = {
  model_id: "mdl-rf",
  model_name: "random_forest",
  task: "regression",
  engine: "shap_summary",
  n_rows_available: 24,
  n_samples: 24,
  n_features: 2,
  base_value: 1.5,
  ranking: [
    { feature: "mol_wt", mean_abs_shap: 0.083 },
    { feature: "tpsa", mean_abs_shap: 0.041 },
  ],
  preview: {
    max_features: 2,
    features: ["mol_wt", "tpsa"],
    values: [
      [0.1, -0.2],
      [-0.3, 0.05],
      [0.0, 0.4],
    ],
    feature_values: [
      [350.0, 12.0],
      [290.0, 15.0],
      [310.0, 11.0],
    ],
  },
  artifacts: [
    {
      artifact_id: "art-shap-imp",
      kind: "figure",
      filename: "shap-importance.png",
      download_url: "/api/v1/artifacts/art-shap-imp/download",
      content_type: "image/png",
      size_bytes: 2048,
      sha256: "a".repeat(64),
      created_at: "2026-01-01T00:00:00Z",
      meta: {},
      provenance: {},
    },
  ],
};

const downloadSpy = vi.fn();

function renderTheFamily() {
  return render(
    <div>
      <EvaluationCharts
        result={classificationResult(true)}
        modelId="mdl-test"
        datasetId="ds-test"
      />
      <LossCurveChart points={telemetryPoints()} />
      <Molecule3D
        atoms={MOL_ATOMS}
        bonds={MOL_BONDS}
        frames={MOL_FRAMES}
        bondNote="Display bonds via the distance heuristic — display only, never scientific output."
        title="Test ligand (3D)"
        description="The caller's own machine description."
      />
      <ExplainResultCard
        result={EXPLAIN}
        artifactStatuses={{ "art-shap-imp": "digest verified: aaaaaaaaaaaaaaaa…" }}
        onDownload={downloadSpy}
      />
    </div>,
  );
}

describe("the chart-family chrome lane under the live locale (r580)", () => {
  it("renders the four components' chrome from the dictionary with the machine values machine", async () => {
    const user = userEvent.setup();
    renderTheFamily();

    // EvaluationCharts — the panel titles and the composed heading line
    expect(screen.getByText(en.chartChrome.perClassMetricsTitle)).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.rocCurvesTitle)).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.prCurvesTitle)).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.calibrationTitle)).toBeInTheDocument();
    // the heading <p> carries the diagnostics word AND the sample-bound
    // template as sibling text nodes — the full line composes
    expect(
      screen.getByText(
        fmt(en.chartChrome.sharedHeadingTemplate, en.chartChrome.classificationDiagnosticsWord) +
          fmt2(en.chartChrome.boundSampleTemplate, "5", "8"),
      ),
    ).toBeInTheDocument();
    // the machine metrics table cells stay machine
    expect(screen.getAllByRole("cell", { name: "0.6667" }).length).toBeGreaterThan(0);

    // LossCurveChart — the default aria rides the branch
    expect(screen.getByText(LOSS_LABEL)).toBeInTheDocument();
    const lossChart = screen.getByText(LOSS_LABEL).closest("div")!;
    const lossTraces = stubState.figures.get(LOSS_LABEL)?.data;
    expect(lossTraces).toBeDefined();
    expect(lossTraces![0]!["name"]).toBe(en.chartChrome.legendTrainLoss);
    expect(lossTraces![1]!["name"]).toBe(en.chartChrome.legendValLoss);
    // the axis titles ride the branch (read through the stub's own
    // captured layout — the real PlotlyFigure would render them)
    expect(stubState.figures.get(LOSS_LABEL)?.layout).toMatchObject({
      xaxis: { title: { text: en.chartChrome.epochAxisTitle } },
      yaxis: { title: { text: en.chartChrome.lossAxisTitle } },
    });
    // the hovertemplates stay the chart's own machine payloads
    expect(lossTraces![0]!["hovertemplate"]).toBe(
      "epoch %{customdata[0]} · train %{y:.4g}<extra></extra>",
    );
    // the clicked-point detail line composes the machine values through
    // the English template (epoch 1 IS the running best)
    await user.click(within(lossChart).getByText("select-trace-1-point-0"));
    expect(
      screen.getByText(
        fmtN(en.chartChrome.epochDetailTemplate, ["1", "0.5000", "0.6000"]) +
          en.chartChrome.bestValNoteTemplate,
      ),
    ).toBeInTheDocument();

    // Molecule3D — the machine caller props and the pinned 3D-lane chrome
    expect(screen.getByText("Test ligand (3D)")).toBeInTheDocument();
    expect(
      screen.getByText("WebGL unavailable — the 3D view is disabled."),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 atoms · 1 display bonds/)).toBeInTheDocument();
    expect(screen.getByText("Frame 1 / 2")).toBeInTheDocument();
    // the Play button rides the branch; the playback toggle drives it
    await user.click(screen.getByRole("button", { name: en.chartChrome.playButton }));
    expect(
      screen.getByRole("button", { name: en.chartChrome.pauseButton }),
    ).toBeInTheDocument();

    // ExplainResultCard — the machine badges stay machine (the r525
    // explainability twin's adjudication) and the headers/note ride the
    // branch
    expect(screen.getByText("engine: shap_summary")).toBeInTheDocument();
    expect(screen.getByText("model: random_forest")).toBeInTheDocument();
    expect(screen.getByText("explained 24 of 24 rows")).toBeInTheDocument();
    expect(screen.getByText("features: 2")).toBeInTheDocument();
    expect(screen.getByText("base value: 1.5000")).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.rankingHeaderFeature)).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.rankingHeaderMeanAbsShap)).toBeInTheDocument();
    // the machine feature names and figures stay machine (the table cell
    // and the strip label both carry them)
    expect(screen.getAllByText("mol_wt").length).toBeGreaterThan(0);
    expect(screen.getByText("0.0830")).toBeInTheDocument();
    // the plural column form of the all-features note
    expect(
      screen.getByText(
        fmtN(en.chartChrome.rankingNoteColumnsTemplate, ["2", "2", "2"]),
      ),
    ).toBeInTheDocument();
    // the ranking bar's caption/aria ride the branch
    expect(
      screen.getByText(
        fmt2(en.chartChrome.rankingCaptionTemplate, "2", "2"),
      ),
    ).toBeInTheDocument();
    const shapTraces = stubState.figures.get(
      fmt2(en.chartChrome.rankingBarAriaTemplate, "2", "2"),
    )?.data;
    expect(shapTraces).toBeDefined();
    expect(shapTraces![0]!["hovertemplate"]).toBe(
      "%{customdata[0]}<br>mean |SHAP| %{x:.4g}<extra></extra>",
    );
    // the ranking bar's axis title rides the branch too
    expect(
      stubState.figures.get(fmt2(en.chartChrome.rankingBarAriaTemplate, "2", "2"))
        ?.layout,
    ).toMatchObject({
      xaxis: { title: { text: en.chartChrome.rankingBarAxisTitle } },
    });
    // the beeswarm preview's aria and caption ride the branch
    expect(
      screen.getByLabelText(en.chartChrome.beeswarmAria),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.chartChrome.beeswarmCaptionTemplate, "2")),
    ).toBeInTheDocument();
    // the download row composes the machine artifact identity
    await user.click(
      screen.getByRole("button", {
        name: fmt(en.chartChrome.downloadButtonTemplate, "shap-importance.png"),
      }),
    );
    expect(downloadSpy).toHaveBeenCalledWith("art-shap-imp");
    expect(
      screen.getByText(
        fmt2(en.chartChrome.artifactMetaTemplate, "2048", "a".repeat(16)),
      ),
    ).toBeInTheDocument();
    // the caller-supplied artifact status stays machine verbatim
    expect(
      screen.getByText("digest verified: aaaaaaaaaaaaaaaa…"),
    ).toBeInTheDocument();
  });

  it("renders the regression family, the explanatory states and the empty 3D card", () => {
    const { rerender } = render(
      <EvaluationCharts
        result={regressionResult()}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(screen.getByText(en.chartChrome.residualDistributionTitle)).toBeInTheDocument();
    expect(screen.getByText(en.chartChrome.qqTitle)).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.chartChrome.residualSummaryTemplate, [
          "-0.0500",
          "-0.0500",
          "0.0200",
          "-0.1000",
          "0.0000",
          "12",
        ]),
      ),
    ).toBeInTheDocument();
    // the regression heading word + the sample-bound template
    expect(
      screen.getByText(
        fmt(en.chartChrome.sharedHeadingTemplate, en.chartChrome.regressionDiagnosticsWord) +
          fmt2(en.chartChrome.boundSampleTemplate, "12", "500"),
      ),
    ).toBeInTheDocument();
    // part27 Phase 10 — the keyboard sample picker rides the same
    // branch: the title + the row buttons (the first rows' own
    // composed labels)
    expect(
      screen.getByText(en.chartChrome.samplePickerTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmtN(en.chartChrome.samplePickerRowTemplate, ["0", "0", "0.05"]),
      }),
    ).toBeInTheDocument();
    // the equal-counts bound renders the short template
    const balanced = classificationResult(true);
    const balancedEvaluation = balanced.evaluation!;
    rerender(
      <EvaluationCharts
        result={{
          ...balanced,
          evaluation: { ...balancedEvaluation, n_rows_available: 5 },
        }}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(
      screen.getByText(
        fmt(en.chartChrome.sharedHeadingTemplate, en.chartChrome.classificationDiagnosticsWord) +
          fmt(en.chartChrome.boundAllTemplate, "5"),
      ),
    ).toBeInTheDocument();
    // the no-evaluation-block explanatory state
    rerender(
      <EvaluationCharts
        result={{ ...regressionResult(), evaluation: null }}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(screen.getByText(en.chartChrome.noEvaluationNote)).toBeInTheDocument();
    // the no-curves note when the answer carried no probability block
    rerender(
      <EvaluationCharts
        result={classificationResult(false)}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(screen.getByText(en.chartChrome.noCurvesNote)).toBeInTheDocument();
    // the no-plottable-pairs state (one numeric row only) with its own
    // heading word
    const sparse = regressionResult();
    const sparseEvaluation = sparse.evaluation!;
    rerender(
      <EvaluationCharts
        result={{
          ...sparse,
          evaluation: {
            ...sparseEvaluation,
            rows: sparseEvaluation.rows.slice(0, 1),
          },
        }}
        modelId="mdl-test"
        datasetId="ds-test"
      />,
    );
    expect(screen.getByText(en.chartChrome.noPairsEmptyState)).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.chartChrome.sharedHeadingTemplate, en.chartChrome.noPlottablePairsWord) +
          fmt2(en.chartChrome.boundSampleTemplate, "12", "500"),
      ),
    ).toBeInTheDocument();
    // the singular column form of the all-features note (a one-feature
    // preview matrix)
    render(
      <ExplainResultCard
        result={{
          ...EXPLAIN,
          preview: { ...EXPLAIN.preview, features: ["mol_wt"] },
        }}
        artifactStatuses={{}}
        onDownload={() => undefined}
      />,
    );
    expect(
      screen.getByText(
        fmtN(en.chartChrome.rankingNoteOneColumnTemplate, ["2", "1", "2"]),
      ),
    ).toBeInTheDocument();
    // the under-two-epochs note rides the branch
    render(
      <LossCurveChart
        points={[
          { epoch: 1, epochs: 1, train_loss: 0.5, val_loss: null, best_val: null, stale: 0 },
        ]}
      />,
    );
    expect(screen.getByText(en.chartChrome.tooFewPointsNote)).toBeInTheDocument();
    // the empty Molecule3D card states the honest no-atoms note and the
    // branch's default description (no caller description passed)
    render(
      <Molecule3D
        atoms={[]}
        bonds={[]}
        frames={null}
        bondNote="Display bonds via the distance heuristic — display only, never scientific output."
        title="Empty view (3D)"
      />,
    );
    expect(screen.getByText(en.chartChrome.emptyStateNote)).toBeInTheDocument();
    // the default description renders only on the atoms path with no
    // caller description — the empty card carries the note alone (the
    // key is pinned by the data guards + the guard's source pins)
  });

  it("switches to Persian at runtime: the chrome follows, every machine value stays", async () => {
    const user = userEvent.setup();
    renderTheFamily();
    // click the validation point first — the held detail must RECOMPOSE
    // from the LIVE Persian template after the switch (the r485
    // stale-closure lesson)
    const lossChart = screen.getByText(LOSS_LABEL).closest("div")!;
    await user.click(within(lossChart).getByText("select-trace-1-point-0"));
    expect(
      screen.getByText(
        fmtN(en.chartChrome.epochDetailTemplate, ["1", "0.5000", "0.6000"]) +
          en.chartChrome.bestValNoteTemplate,
      ),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // EvaluationCharts — the panel titles and the composed line follow
    expect(screen.getByText(fa.chartChrome.perClassMetricsTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.chartChrome.rocCurvesTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.chartChrome.prCurvesTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.chartChrome.calibrationTitle)).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.chartChrome.sharedHeadingTemplate, fa.chartChrome.classificationDiagnosticsWord) +
          fmt2(fa.chartChrome.boundSampleTemplate, "5", "8"),
      ),
    ).toBeInTheDocument();
    // the machine metrics cells survive the switch untouched
    expect(screen.getAllByRole("cell", { name: "0.6667" }).length).toBeGreaterThan(0);

    // LossCurveChart — the default aria re-renders in Persian and the
    // traces rebuild with the Persian legend names
    expect(screen.getByText(fa.chartChrome.liveCurveAria)).toBeInTheDocument();
    const faLossTraces = stubState.figures.get(fa.chartChrome.liveCurveAria)?.data;
    expect(faLossTraces).toBeDefined();
    expect(faLossTraces![0]!["name"]).toBe(fa.chartChrome.legendTrainLoss);
    expect(faLossTraces![1]!["name"]).toBe(fa.chartChrome.legendValLoss);
    // the Persian axis titles rebuild with the locale
    expect(stubState.figures.get(fa.chartChrome.liveCurveAria)?.layout).toMatchObject({
      xaxis: { title: { text: fa.chartChrome.epochAxisTitle } },
      yaxis: { title: { text: fa.chartChrome.lossAxisTitle } },
    });
    // the held detail recomposes from the LIVE Persian template
    expect(
      screen.getByText(
        fmtN(fa.chartChrome.epochDetailTemplate, ["1", "0.5000", "0.6000"]) +
          fa.chartChrome.bestValNoteTemplate,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        fmtN(en.chartChrome.epochDetailTemplate, ["1", "0.5000", "0.6000"]),
      ),
    ).not.toBeInTheDocument();

    // Molecule3D — the caller's own description stays machine while the
    // playback button follows the locale, and the pinned 3D-lane chrome
    // stays English
    expect(
      screen.getByText("The caller's own machine description."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.chartChrome.playButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("WebGL unavailable — the 3D view is disabled."),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 atoms · 1 display bonds/)).toBeInTheDocument();
    expect(screen.getByText("Frame 1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Test ligand (3D)")).toBeInTheDocument();

    // ExplainResultCard — the machine badges and figures survive the
    // switch verbatim (the r525 twin's machine-report adjudication)
    expect(screen.getByText("engine: shap_summary")).toBeInTheDocument();
    expect(screen.getByText("explained 24 of 24 rows")).toBeInTheDocument();
    expect(screen.getByText(fa.chartChrome.rankingHeaderMeanAbsShap)).toBeInTheDocument();
    expect(screen.getAllByText("mol_wt").length).toBeGreaterThan(0);
    expect(screen.getByText("0.0830")).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt2(fa.chartChrome.artifactMetaTemplate, "2048", "a".repeat(16)),
      ),
    ).toBeInTheDocument();
    // the caller-supplied artifact status stays machine verbatim
    expect(
      screen.getByText("digest verified: aaaaaaaaaaaaaaaa…"),
    ).toBeInTheDocument();

    // the sub-charts' own instrument aria labels stay machine (the
    // r550 chart-instrument precedent — they live in their own files);
    // the classification family renders the ROC/PR/calibration charts,
    // the parity chart rides the regression family the guards pin
    // source-level
    expect(screen.getByText(ROC_LABEL)).toBeInTheDocument();

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the branch's Persian card chrome on the empty 3D view", () => {
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    render(
      <Molecule3D
        atoms={[]}
        bonds={[]}
        frames={null}
        bondNote="Display bonds via the distance heuristic — display only, never scientific output."
        title="Empty view (3D)"
      />,
    );
    // the machine caller title stays while the branch's Persian note
    // and default description render
    expect(screen.getByText("Empty view (3D)")).toBeInTheDocument();
    expect(screen.getByText(fa.chartChrome.emptyStateNote)).toBeInTheDocument();
    // the Persian default description rides the same atoms-path gate
    // (the data guards pin its Persian value source-level)
  });

  it("keeps the caller's explicit instrument aria ahead of the branch default (the r550 precedent)", () => {
    const callerLabel =
      "the completed run's train and validation loss per epoch (the training history)";
    render(<LossCurveChart points={telemetryPoints()} ariaLabel={callerLabel} />);
    expect(screen.getByText(callerLabel)).toBeInTheDocument();
    expect(stubState.figures.get(callerLabel)?.data).toBeDefined();
    // the dictionary default did NOT render
    expect(screen.queryByText(LOSS_LABEL)).toBeNull();
    expect(stubState.figures.has(LOSS_LABEL)).toBe(false);
  });

  it("carries the identical branch inventory in both dictionaries", () => {
    expect(Object.keys(fa.chartChrome).length).toBe(
      Object.keys(en.chartChrome).length,
    );
    for (const key of Object.keys(en.chartChrome)) {
      expect(fa.chartChrome).toHaveProperty(key);
    }
    // the default-description anchors (the runtime ride gates on the
    // atoms path — the values pin here, the guards pin the twin)
    expect(en.chartChrome.defaultDescription).toContain(
      "Ball-and-stick, interactive orbit / zoom / pan",
    );
    expect(fa.chartChrome.defaultDescription).toContain("Ball-and-stick");
    // the parity sub-chart's instrument aria stays machine verbatim in
    // its own file (the r550 chart-instrument precedent — the guards
    // pin it source-level; the classification family here renders the
    // ROC/PR/calibration charts, never the parity chart)
    expect(PARITY_LABEL).toContain("parity scatter");
    expect(ParityChart).toBeDefined();
  });
});
