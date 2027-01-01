/**
 * Focused lane extracted from MLPage (part35 Phase 3): the
 * multi-objective Pareto optimization lane.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import {
  mlApi,
  type MultiobjectiveOptimizeResponse,
  type MultiobjectiveRegistryResponse,
  type MultiobjectiveTrialRow,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
import type { ParamSpec } from "@/features/ml/mlLaneParams";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

/** The multiobjective optimize's parameter block (the route's own
 * defaults — the two default dimensions ride as editable integral
 * randint bounds). */
type MultiobjectiveParams = {
  model: string;
  task: "classification" | "regression";
  objectives: string[];
  sampler: "random" | "tpe";
  weight_mode: "spread" | "random";
  n_trials: number;
  cv: number;
  seed: number;
  n_weight_vectors: number;
  shortlist_keep: number;
  n_estimators_low: number;
  n_estimators_high: number;
  max_depth_low: number;
  max_depth_high: number;
};

const MULTIOBJECTIVE_DEFAULTS: MultiobjectiveParams = {
  model: "random_forest",
  task: "classification",
  objectives: ["score", "fit_seconds"],
  sampler: "tpe",
  weight_mode: "spread",
  n_trials: 20,
  cv: 3,
  seed: 42,
  n_weight_vectors: 8,
  shortlist_keep: 5,
  n_estimators_low: 10,
  n_estimators_high: 80,
  max_depth_low: 2,
  max_depth_high: 10,
};

/** The multiobjective lane's numeric keys (the four dimension-bound
 * rows ride as editable integral randint bounds). */
type MultiobjectiveNumberKey =
  | "n_trials"
  | "cv"
  | "seed"
  | "n_weight_vectors"
  | "shortlist_keep"
  | "n_estimators_low"
  | "n_estimators_high"
  | "max_depth_low"
  | "max_depth_high";

/**
 * The multiobjective stage's numeric controls. Bounds mirror
 * routes/multiobjective.py MultiObjectiveOptimizeRequest verbatim:
 * n_trials `ge=1, le=_MAX_TRIALS(60)`, cv `ge=2, le=_MAX_CV(5)`,
 * seed `ge=0, le=2147483647`, n_weight_vectors `ge=2, le=32`,
 * shortlist_keep `ge=1, le=10`. The four dimension-bound rows carry
 * NO min/max: SpaceDimension declares only `low < high` (an integral
 * rule, gated client-side) — no numeric bound exists to mirror, so
 * none is invented; the suggestions anchor on the schema's own
 * default dimensions (n_estimators 10..80, max_depth 2..10).
 */

const MO_FIELDS: readonly ParamSpec<
  MultiobjectiveNumberKey,
  Dictionary["mlMultiobjective"]
>[] = [
  {
    key: "n_trials",
    labelKey: "trialsLabel",
    explanationKey: "trialsExplanation",
    suggestions: [10, 20, 40, 60],
    step: 1,
    min: 1,
    max: 60,
    integer: true,
    defaultValue: 20,
  },
  {
    key: "cv",
    labelKey: "cvFoldsLabel",
    explanationKey: "cvFoldsExplanation",
    suggestions: [2, 3, 5],
    step: 1,
    min: 2,
    max: 5,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "seed",
    labelKey: "seedLabel",
    explanationKey: "seedExplanation",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "n_weight_vectors",
    labelKey: "weightVectorsLabel",
    explanationKey: "weightVectorsExplanation",
    suggestions: [4, 8, 16, 32],
    step: 1,
    min: 2,
    max: 32,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "shortlist_keep",
    labelKey: "shortlistKeepLabel",
    explanationKey: "shortlistKeepExplanation",
    suggestions: [1, 3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "n_estimators_low",
    labelKey: "nEstimatorsLowLabel",
    explanationKey: "nEstimatorsLowExplanation",
    suggestions: [10, 25, 50],
    step: 1,
    integer: true,
    defaultValue: 10,
  },
  {
    key: "n_estimators_high",
    labelKey: "nEstimatorsHighLabel",
    explanationKey: "nEstimatorsHighExplanation",
    suggestions: [50, 80, 200],
    step: 1,
    integer: true,
    defaultValue: 80,
  },
  {
    key: "max_depth_low",
    labelKey: "maxDepthLowLabel",
    explanationKey: "maxDepthLowExplanation",
    suggestions: [2, 3, 5],
    step: 1,
    integer: true,
    defaultValue: 2,
  },
  {
    key: "max_depth_high",
    labelKey: "maxDepthHighLabel",
    explanationKey: "maxDepthHighExplanation",
    suggestions: [6, 10, 20],
    step: 1,
    integer: true,
    defaultValue: 10,
  },
];


/** The tunable-objective checkboxes (the backend's own ledger keys). */
const MO_OBJECTIVES: readonly string[] = [
  "score",
  "fit_seconds",
  "score_seconds",
];

/** The multiobjective lane's trial table — the front and the
 * crowding-pruned shortlist share the same honest shape: the
 * objective-named value columns, the scalar, and the crowding cell
 * (boundary members carry the +inf extremes and read as
 * "boundary", an interior null reads as "null" — never a zero
 * spread). */
function MoTrialTable({
  rows,
  objectiveNames,
}: {
  rows: readonly MultiobjectiveTrialRow[];
  objectiveNames: readonly string[];
}) {
  return (
    <table className="mt-1 w-full text-xs">
      <thead>
        <tr className="text-[var(--color-muted-foreground)]">
          <th className="py-1 text-left font-normal">#</th>
          <th className="text-left font-normal">params</th>
          {objectiveNames.map((name) => (
            <th key={name} className="text-right font-normal">
              {name}
            </th>
          ))}
          <th className="text-right font-normal">scalar</th>
          <th className="text-right font-normal">crowding</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.number}
            className="border-t border-[var(--color-border)]"
          >
            <td className="py-1 font-mono">{row.number}</td>
            <td className="font-mono">
              {Object.entries(row.params)
                .map(([name, value]) => `${name}=${value}`)
                .join(", ")}
            </td>
            {row.values.map((value, i) => (
              <td key={i} className="text-right font-mono">
                {value.toFixed(3)}
              </td>
            ))}
            <td className="text-right font-mono">
              {row.scalar?.toFixed(3) ?? "null"}
            </td>
            <td className="text-right font-mono">
              {row.crowding_is_boundary
                ? "boundary"
                : (row.crowding?.toFixed(3) ?? "null")}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function ErrorBanner({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.mlSelectDataset.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

export function MultiobjectiveLane({
  moRegistry,
  onResult,
}: {
  moRegistry: MultiobjectiveRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const mooStrings = t.mlMultiobjective;

  // stage 15b: the multi-objective optimization lane (part13 Phase
  // 5's last remainder item — the Pareto HPO study over
  // ml/multiobjective.py, dataset-free)
  const [moParams, setMoParams] = useState<MultiobjectiveParams>(
    MULTIOBJECTIVE_DEFAULTS,
  );
  const [moResult, setMoResult] = useState<MultiobjectiveOptimizeResponse | null>(null);
  const [moError, setMoError] = useState<string | null>(null);
  const [moBusy, setMoBusy] = useState(false);


  // stage 15b: the multi-objective optimize (sync light compute —
  // one button, client-side validation before any request; the
  // backend's own 422s surface verbatim; every objective value a
  // labelled statistic over the synthetic frame)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updateMoParam = useCallback(
    (key: MultiobjectiveNumberKey, value: number | null) => {
      if (value !== null) {
        setMoParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const toggleMoObjective = useCallback((label: string, checked: boolean) => {
    setMoParams((prev) => ({
      ...prev,
      objectives: checked
        ? [...prev.objectives, label]
        : prev.objectives.filter((name) => name !== label),
    }));
  }, []);

  const handleMultiobjectiveOptimize = useCallback(async () => {
    const p = moParams;
    const fail = (message: string) => {
      setMoResult(null);
      setMoError(message);
    };
    if (p.model.trim().length === 0 || p.model.length > 64) {
      fail("the model name must be 1..64 characters (the route's own bound)");
      return;
    }
    if (p.objectives.length < 2 || p.objectives.length > 3) {
      fail("a Pareto study needs 2..3 distinct objectives (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.n_trials) || p.n_trials < 1 || p.n_trials > 60) {
      fail("n_trials must be an integer in [1, 60] (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.cv) || p.cv < 2 || p.cv > 5) {
      fail("cv must be an integer in [2, 5] (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.seed) || p.seed < 0 || p.seed > 2147483647) {
      fail("the seed must lie in 0..2147483647 (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.n_weight_vectors) ||
      p.n_weight_vectors < 2 ||
      p.n_weight_vectors > 32
    ) {
      fail("n_weight_vectors must be an integer in [2, 32] (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.shortlist_keep) ||
      p.shortlist_keep < 1 ||
      p.shortlist_keep > 10
    ) {
      fail("shortlist_keep must be an integer in [1, 10] (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.n_estimators_low) ||
      !Number.isInteger(p.n_estimators_high) ||
      p.n_estimators_low >= p.n_estimators_high
    ) {
      fail("n_estimators needs integral bounds with low < high (the route's own rule)");
      return;
    }
    if (
      !Number.isInteger(p.max_depth_low) ||
      !Number.isInteger(p.max_depth_high) ||
      p.max_depth_low >= p.max_depth_high
    ) {
      fail("max_depth needs integral bounds with low < high (the route's own rule)");
      return;
    }
    setMoBusy(true);
    setMoError(null);
    try {
      const response = await mlApi.multiobjectiveOptimize({
        model: p.model.trim(),
        task: p.task,
        objectives: p.objectives,
        dimensions: [
          {
            name: "n_estimators",
            kind: "randint",
            low: p.n_estimators_low,
            high: p.n_estimators_high,
          },
          {
            name: "max_depth",
            kind: "randint",
            low: p.max_depth_low,
            high: p.max_depth_high,
          },
        ],
        n_trials: p.n_trials,
        cv: p.cv,
        sampler: p.sampler,
        seed: p.seed,
        weight_mode: p.weight_mode,
        n_weight_vectors: p.n_weight_vectors,
        shortlist_keep: p.shortlist_keep,
      });
      setMoResult(response);
    } catch (error) {
      setMoResult(null);
      setMoError(describeError(error));
    } finally {
      setMoBusy(false);
    }
  }, [moParams]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (moResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = "Multi-objective optimization";
    const objectiveNames = moResult.study.objective_names;
    const addTrials = (
      set: string,
      trials: readonly MultiobjectiveTrialRow[],
    ) => {
      for (const trial of trials) {
        rows.push({
          set,
          trial: trial.number,
          params: JSON.stringify(trial.params),
          values: trial.values.join(", "),
          objectives: objectiveNames.join(", "),
          scalar: trial.scalar,
          crowding: trial.crowding_is_boundary
            ? "boundary"
            : trial.crowding,
        });
      }
    };
    addTrials("front", moResult.front);
    addTrials("shortlist", moResult.shortlist.trials);
    onResult({ title, rows });
  }, [moResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mooStrings.introNote}
              {moRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(mooStrings.registryLineTemplate, [
                    Object.keys(moRegistry.tunable_objectives.ledger).join(
                      " · ",
                    ),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mooStrings.modelLabel}
                <input
                  type="text"
                  value={moParams.model}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      model: event.target.value,
                    }))
                  }
                  aria-label={mooStrings.modelAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                task
                <select
                  value={moParams.task}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      task: event.target.value as MultiobjectiveParams["task"],
                    }))
                  }
                  aria-label={mooStrings.taskAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="classification">classification</option>
                  <option value="regression">regression</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                sampler
                <select
                  value={moParams.sampler}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      sampler: event.target.value as MultiobjectiveParams["sampler"],
                    }))
                  }
                  aria-label={mooStrings.samplerAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="tpe">tpe</option>
                  <option value="random">random</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                weights
                <select
                  value={moParams.weight_mode}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      weight_mode: event.target.value as MultiobjectiveParams["weight_mode"],
                    }))
                  }
                  aria-label={mooStrings.weightModeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="spread">spread</option>
                  <option value="random">random</option>
                </select>
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-3">
              {MO_OBJECTIVES.map((label) => (
                <label
                  key={label}
                  className="flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]"
                >
                  <input
                    type="checkbox"
                    checked={moParams.objectives.includes(label)}
                    onChange={(event) =>
                      toggleMoObjective(label, event.target.checked)
                    }
                    aria-label={fmtN(mooStrings.objectiveAriaTemplate, [label])}
                    className="h-4 w-4"
                  />
                  {label}
                </label>
              ))}
            </div>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                (see MO_FIELDS above: the dimension-bound rows mirror no
                numeric min/max because the schema declares none — only
                the integral low < high rule, gated on submit). */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MO_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={mooStrings[field.labelKey]}
                  explanation={mooStrings[field.explanationKey]}
                  value={moParams[field.key]}
                  onChange={(value) => updateMoParam(field.key, value)}
                  suggestions={field.suggestions}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  integer={field.integer}
                  defaultValue={field.defaultValue}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void handleMultiobjectiveOptimize()}
                disabled={moBusy}
              >
                {moBusy
                  ? mooStrings.optimizingLabel
                  : mooStrings.runStudyButton}
              </Button>
            </div>
            {moError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={moError} />
              </div>
            ) : null}
            {moResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(mooStrings.resultLineTemplate, [
                    String(moResult.study.n_trials),
                    String(moResult.dataset.n_samples),
                    String(moResult.dataset.n_features),
                    String(moResult.study.n_front),
                    moResult.study.objective_names.join(" vs "),
                    moResult.study.sampler,
                    moResult.study.weight_mode,
                    moResult.indicator.hypervolume?.toFixed(4) ?? "null",
                    moResult.indicator.ref !== null
                      ? fmtN(mooStrings.refSuffixTemplate, [
                          moResult.indicator.ref
                            .map((v) => v.toFixed(3))
                            .join(", "),
                        ])
                      : "",
                    String(moResult.indicator.hypervolume_curve.length),
                  ])}
                </p>
                {moResult.front.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.frontTitleTemplate, [
                        String(moResult.front.length),
                      ])}
                    </p>
                    <MoTrialTable
                      rows={moResult.front}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                {moResult.front.length > 0 &&
                moResult.study.objective_names.length >= 2 ? (
                  <div className="mt-3">
                    <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.paretoChartTitleTemplate, [
                        moResult.study.objective_names[0] ?? "",
                        moResult.study.objective_names[1] ?? "",
                        String(moResult.front.length),
                      ])}
                    </p>
                    <PlotlyFigure
                      height={260}
                      ariaLabel={fmtN(mooStrings.paretoChartTitleTemplate, [
                        moResult.study.objective_names[0] ?? "",
                        moResult.study.objective_names[1] ?? "",
                        String(moResult.front.length),
                      ])}
                      data={[
                        {
                          type: "scatter",
                          mode: "markers",
                          name: "front",
                          x: moResult.front.map(
                            (row) => row.values[0] ?? null,
                          ),
                          y: moResult.front.map(
                            (row) => row.values[1] ?? null,
                          ),
                          customdata: moResult.front.map((row) => [
                            row.number,
                            row.crowding ?? null,
                          ]),
                          hovertemplate:
                            "trial %{customdata[0]}<br>%{x:.4f} / %{y:.4f}<br>crowding %{customdata[1]}<extra></extra>",
                          marker: { size: 8 },
                        },
                      ]}
                      layout={{
                        xaxis: {
                          title: {
                            text: moResult.study.objective_names[0] ?? "",
                          },
                        },
                        yaxis: {
                          title: {
                            text: moResult.study.objective_names[1] ?? "",
                          },
                        },
                        margin: { l: 56, r: 12, t: 12, b: 44 },
                      }}
                    />
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {mooStrings.paretoChartAxisNote}
                    </p>
                  </div>
                ) : null}
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {mooStrings.cornersTitle}
                  </p>
                  {Object.entries(moResult.best_for).map(([name, row]) => (
                    <p
                      key={name}
                      className="mt-1 text-xs text-[var(--color-foreground)]"
                    >
                      {fmtN(mooStrings.bestForLineTemplate, [
                        name,
                        String(row.number),
                        Object.entries(row.params)
                          .map(([k, v]) => `${k}=${v}`)
                          .join(", "),
                        row.values.map((v) => v.toFixed(3)).join(" / "),
                      ])}
                    </p>
                  ))}
                </div>
                {moResult.shortlist.trials.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.shortlistTitleTemplate, [
                        String(moResult.shortlist.keep),
                        String(moResult.shortlist.trials.length),
                      ])}
                    </p>
                    <MoTrialTable
                      rows={moResult.shortlist.trials}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mooStrings.provenanceLineTemplate, [
                    moResult.provenance.backend,
                    String(moResult.provenance.shipped_checkpoints),
                    moResult.dataset.label,
                    moResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
