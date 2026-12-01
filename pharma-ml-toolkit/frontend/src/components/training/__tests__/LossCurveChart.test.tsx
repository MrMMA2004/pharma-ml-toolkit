/**
 * part23 §5.3 — the shared training-history chart's interactive
 * point-inspection contract, as its first dedicated component test.
 *
 * LossCurveChart draws the REAL per-epoch telemetry points (two line
 * traces — train loss and validation loss — each carrying its epoch
 * in `customdata`), states the honest empty state below two epochs,
 * and answers a point click with the clicked epoch's COMPLETE record
 * (both losses plus the running-best marker the envelope's own
 * `best_val` carries).
 *
 * PlotlyFigure is stubbed at the component boundary (the GnnLane
 * convention) with an interactive probe that fires the real
 * `onPointSelect` payload per (trace, point), so the click assertions
 * run on the REAL component wiring.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TrainingMetricsPoint } from "@/services/dl/client";

const stubState = vi.hoisted(() => ({
  // the last props the rendered figure received — the trace
  // construction assertions read them directly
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
          ? props.data.flatMap((trace, traceIndex) =>
              (trace.x ?? []).map((_, pointIndex) => (
                <button
                  key={`${traceIndex}-${pointIndex}`}
                  type="button"
                  onClick={() =>
                    props.onPointSelect?.({
                      pointIndex,
                      pointNumber: pointIndex,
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

import { LossCurveChart } from "@/components/training/LossCurveChart";

const LOSS_LABEL = "the live train and validation loss per epoch";

/** Three epochs: the second carries no validation loss (honest skip). */
function telemetryPoints(): TrainingMetricsPoint[] {
  return [
    {
      epoch: 1,
      epochs: 3,
      train_loss: 0.5,
      val_loss: 0.6,
      best_val: 0.6,
      stale: 0,
    },
    {
      epoch: 2,
      epochs: 3,
      train_loss: 0.4,
      val_loss: null,
      best_val: 0.6,
      stale: 0,
    },
    {
      epoch: 3,
      epochs: 3,
      train_loss: 0.3,
      val_loss: 0.5,
      best_val: 0.45,
      stale: 0,
    },
  ];
}

beforeEach(() => {
  stubState.figures.clear();
});

describe("part23 §5.3 — LossCurveChart", () => {
  it("builds the two line traces with their own epoch customdata", () => {
    render(<LossCurveChart points={telemetryPoints()} />);
    const traces = stubState.figures.get(LOSS_LABEL)?.data;
    expect(traces).toBeDefined();
    expect(traces).toHaveLength(2);
    // the train trace: every epoch, its customdata the epoch itself
    expect(traces![0]!["name"]).toBe("train loss");
    expect(traces![0]!["x"]).toEqual([1, 2, 3]);
    expect(traces![0]!["y"]).toEqual([0.5, 0.4, 0.3]);
    expect(traces![0]!["customdata"]).toEqual([[1], [2], [3]]);
    // the validation trace: the null-loss epoch is SKIPPED — never
    // fabricated — and the customdata epochs stay aligned with x
    expect(traces![1]!["name"]).toBe("validation loss");
    expect(traces![1]!["x"]).toEqual([1, 3]);
    expect(traces![1]!["y"]).toEqual([0.6, 0.5]);
    expect(traces![1]!["customdata"]).toEqual([[1], [3]]);
    // both traces are scatter lines (no fabricated third series)
    expect(traces!.every((t) => t["type"] === "scatter")).toBe(true);
  });

  it("states the honest empty state below two epochs of telemetry", () => {
    render(
      <LossCurveChart
        points={[
          {
            epoch: 1,
            epochs: 1,
            train_loss: 0.5,
            val_loss: null,
            best_val: null,
            stale: 0,
          },
        ]}
      />,
    );
    expect(
      screen.getByText(/Waiting for at least two epochs of telemetry/),
    ).toBeInTheDocument();
    // no figure renders — nothing is fabricated from one point
    expect(stubState.figures.size).toBe(0);
    expect(screen.queryByText(LOSS_LABEL)).toBeNull();
  });

  it("answers a train-point click with the epoch's complete record", async () => {
    const user = userEvent.setup();
    render(<LossCurveChart points={telemetryPoints()} />);
    const chart = screen.getByText(LOSS_LABEL).closest("div")!;
    await user.click(within(chart).getByText("select-trace-0-point-2"));
    // epoch 3's own record: train 0.3, val 0.5 — NOT the running best
    // (best_val 0.45), so no best marker rides the line
    expect(
      screen.getByText("epoch 3 · train loss 0.3000 · val loss 0.5000"),
    ).toBeInTheDocument();
  });

  it("marks the best validation epoch when the clicked epoch set the running best", async () => {
    const user = userEvent.setup();
    render(<LossCurveChart points={telemetryPoints()} />);
    const chart = screen.getByText(LOSS_LABEL).closest("div")!;
    // the validation trace's first point: epoch 1, val 0.6 — the
    // envelope's own best_val is 0.6, so this epoch IS the best so far
    await user.click(within(chart).getByText("select-trace-1-point-0"));
    expect(
      screen.getByText(
        "epoch 1 · train loss 0.5000 · val loss 0.6000 · best validation loss so far (the envelope's own best_val)",
      ),
    ).toBeInTheDocument();
  });

  it("clears the epoch detail when new telemetry arrives", async () => {
    const user = userEvent.setup();
    const view = render(<LossCurveChart points={telemetryPoints()} />);
    const chart = screen.getByText(LOSS_LABEL).closest("div")!;
    await user.click(within(chart).getByText("select-trace-0-point-2"));
    expect(
      screen.getByText("epoch 3 · train loss 0.3000 · val loss 0.5000"),
    ).toBeInTheDocument();
    // a fresh telemetry set (a new run) clears the stale detail
    view.rerender(<LossCurveChart points={telemetryPoints()} />);
    expect(
      screen.queryByText("epoch 3 · train loss 0.3000 · val loss 0.5000"),
    ).toBeNull();
  });

  it("reports an honest missing series when the clicked epoch has no validation loss", async () => {
    const user = userEvent.setup();
    const points = telemetryPoints();
    // epoch 2's envelope publishes train loss only — the val loss is
    // a real null, never invented
    render(<LossCurveChart points={points} />);
    const chart = screen.getByText(LOSS_LABEL).closest("div")!;
    await user.click(within(chart).getByText("select-trace-0-point-1"));
    expect(
      screen.getByText("epoch 2 · train loss 0.4000 · val loss —"),
    ).toBeInTheDocument();
  });
});
