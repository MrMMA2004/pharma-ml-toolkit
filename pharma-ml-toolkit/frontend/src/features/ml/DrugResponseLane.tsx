/**
 * Focused lane extracted from MLPage (part35 Phase 3): the cancer
 * cell-line drug-response analysis over the synthetic seeded screen.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  mlApi,
  type DrugResponseAnalyzeResponse,
  type DrugResponseRegistryResponse,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
import type { ParamSpec } from "@/features/ml/mlLaneParams";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

/** The drug-response analyze's parameter block (the route's own defaults). */
type DrugResponseParams = {
  n_cells: number;
  n_drugs: number;
  n_features: number;
  n_factors: number;
  lr: number;
  epochs: number;
  l2: number;
  noise: number;
  observed: number;
  seed: number;
  top_k: number;
  profiles: number;
  n_folds: number;
};

const DRUG_RESPONSE_DEFAULTS: DrugResponseParams = {
  n_cells: 12,
  n_drugs: 4,
  n_features: 8,
  n_factors: 3,
  lr: 0.1,
  epochs: 200,
  l2: 0.001,
  noise: 0.05,
  observed: 0.85,
  seed: 42,
  top_k: 5,
  profiles: 3,
  n_folds: 3,
};

/**
 * The drug-response stage's numeric controls. Every bound mirrors
 * routes/drugresponse.py DrugResponseAnalyzeRequest verbatim:
 * n_cells `ge=4, le=40`, n_drugs `ge=2, le=30`, n_features
 * `ge=2, le=20`, n_factors `ge=1, le=10`, lr `ge=0.001, le=0.5`,
 * epochs `ge=1, le=1000`, l2 `ge=0.0, le=1.0`, noise `ge=0.0,
 * le=0.5`, observed `ge=0.5, le=1.0`, seed `ge=0, le=2147483647`,
 * top_k `ge=1, le=10`, profiles `ge=1, le=8`, n_folds `ge=2, le=5`.
 * The continuous knobs (lr, l2) carry log-spaced suggestion sets
 * anchored on the schema's own defaults.
 */

const DR_FIELDS: readonly ParamSpec<
  keyof DrugResponseParams,
  Dictionary["mlDrugResponse"]
>[] = [
  {
    key: "n_cells",
    labelKey: "nCellsLabel",
    explanationKey: "nCellsExplanation",
    suggestions: [8, 12, 24, 40],
    step: 1,
    min: 4,
    max: 40,
    integer: true,
    defaultValue: 12,
  },
  {
    key: "n_drugs",
    labelKey: "nDrugsLabel",
    explanationKey: "nDrugsExplanation",
    suggestions: [2, 4, 12, 30],
    step: 1,
    min: 2,
    max: 30,
    integer: true,
    defaultValue: 4,
  },
  {
    key: "n_features",
    labelKey: "nFeaturesLabel",
    explanationKey: "nFeaturesExplanation",
    suggestions: [4, 8, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_factors",
    labelKey: "nFactorsLabel",
    explanationKey: "nFactorsExplanation",
    suggestions: [3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "lr",
    labelKey: "learningRateLabel",
    explanationKey: "learningRateExplanation",
    suggestions: [0.001, 0.01, 0.05, 0.1],
    step: 0.001,
    min: 0.001,
    max: 0.5,
    defaultValue: 0.1,
  },
  {
    key: "epochs",
    labelKey: "epochsLabel",
    explanationKey: "epochsExplanation",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "l2",
    labelKey: "ridgePenaltyLabel",
    explanationKey: "ridgePenaltyExplanation",
    suggestions: [0, 0.0001, 0.001, 0.01, 0.1],
    step: 0.001,
    min: 0,
    max: 1,
    defaultValue: 0.001,
  },
  {
    key: "noise",
    labelKey: "noiseScaleLabel",
    explanationKey: "noiseScaleExplanation",
    suggestions: [0, 0.05, 0.1, 0.25, 0.5],
    step: 0.01,
    min: 0,
    max: 0.5,
    defaultValue: 0.05,
  },
  {
    key: "observed",
    labelKey: "observedShareLabel",
    explanationKey: "observedShareExplanation",
    suggestions: [0.5, 0.75, 0.85, 1],
    step: 0.05,
    min: 0.5,
    max: 1,
    defaultValue: 0.85,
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
    key: "top_k",
    labelKey: "topKPerProfileLabel",
    explanationKey: "topKPerProfileExplanation",
    suggestions: [1, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "profiles",
    labelKey: "profilesLabel",
    explanationKey: "profilesExplanation",
    suggestions: [1, 3, 8],
    step: 1,
    min: 1,
    max: 8,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "n_folds",
    labelKey: "cvFoldsLabel",
    explanationKey: "cvFoldsExplanation",
    suggestions: [2, 3, 5],
    step: 1,
    min: 2,
    max: 5,
    integer: true,
    defaultValue: 3,
  },
];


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

export function DrugResponseLane({
  drRegistry,
  onResult,
}: {
  drRegistry: DrugResponseRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const drugResponseStrings = t.mlDrugResponse;

  // stage 13b: the cancer cell-line drug-response lane (part13 Phase 5
  // — the bilinear CaDRReS-style model + the sensitivity ranking +
  // the biomarker readout + the cross-cell-line folds over the
  // SYNTHETIC seeded screen, dataset-free)
  const [drParams, setDrParams] =
    useState<DrugResponseParams>(DRUG_RESPONSE_DEFAULTS);
  const [drError, setDrError] = useState<string | null>(null);
  const [drBusy, setDrBusy] = useState(false);
  const [drResult, setDrResult] = useState<DrugResponseAnalyzeResponse | null>(null);


  // stage 13b: the cancer cell-line drug-response analyze (sync light
  // compute — one button, client-side validation before any request;
  // the backend's own 422s surface verbatim; every value a labelled
  // model estimate, one response scale only)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updateDrParam = useCallback(
    (key: keyof DrugResponseParams, value: number | null) => {
      if (value !== null) {
        setDrParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handleDrugResponseAnalyze = useCallback(async () => {
    const p = drParams;
    const fail = (message: string) => {
      setDrResult(null);
      setDrError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every analyze parameter must be a finite number");
      return;
    }
    if (p.n_cells < 4) {
      fail("the screen needs at least 4 cell lines (the backend's own bound)");
      return;
    }
    if (p.n_drugs < 2) {
      fail("the screen needs at least 2 drugs (the backend's own bound)");
      return;
    }
    if (p.n_features < 2) {
      fail("the screen needs at least 2 features (the backend's own bound)");
      return;
    }
    if (p.n_cells > 40 || p.n_drugs > 30 || p.n_features > 20) {
      fail("the route caps the screen at 40 cells × 30 drugs × 20 features (the sync-light budget)");
      return;
    }
    if (p.n_factors < 1 || p.n_factors > 10) {
      fail("the latent space is 1..10 factors");
      return;
    }
    if (p.lr < 0.001 || p.lr > 0.5) {
      fail("the learning rate must lie in 0.001..0.5");
      return;
    }
    if (p.epochs < 1 || p.epochs > 1000) {
      fail("the epoch ceiling is 1..1000 (the sync-light budget)");
      return;
    }
    if (p.l2 < 0 || p.l2 > 1) {
      fail("the L2 shrinkage must lie in 0..1");
      return;
    }
    if (p.noise < 0 || p.noise > 0.5) {
      fail("the noise scale must lie in 0..0.5");
      return;
    }
    if (p.observed < 0.5 || p.observed > 1.0) {
      fail("the observed fraction must lie in 0.5..1.0 (the backend's own bound)");
      return;
    }
    if (p.seed < 0) {
      fail("the seed must be non-negative");
      return;
    }
    if (p.top_k < 1 || p.top_k > 10) {
      fail("top-k per profile is 1..10");
      return;
    }
    if (p.profiles < 1 || p.profiles > 8) {
      fail("the answer carries 1..8 profiles");
      return;
    }
    if (p.n_folds < 2 || p.n_folds > 5) {
      fail("the cross-validation carries 2..5 folds");
      return;
    }
    if (p.n_folds > p.n_cells) {
      fail("the folds split cell lines — n_folds may not exceed the cell count (the backend's own 422)");
      return;
    }
    setDrBusy(true);
    setDrError(null);
    try {
      const response = await mlApi.drugResponseAnalyze({
        n_cells: p.n_cells,
        n_drugs: p.n_drugs,
        n_features: p.n_features,
        n_factors: p.n_factors,
        lr: p.lr,
        epochs: p.epochs,
        l2: p.l2,
        noise: p.noise,
        observed: p.observed,
        seed: p.seed,
        top_k: p.top_k,
        profiles: p.profiles,
        n_folds: p.n_folds,
      });
      setDrResult(response);
    } catch (error) {
      setDrResult(null);
      setDrError(describeError(error));
    } finally {
      setDrBusy(false);
    }
  }, [drParams]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (drResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = "Drug response analysis";
    rows.push({
      kind: "summary",
      n_cells: drResult.screen.n_cells,
      n_drugs: drResult.screen.n_drugs,
      n_observed: drResult.screen.n_observed,
      epochs_run: drResult.training.epochs_run,
      pearson_r: drResult.training.pearson_r,
      metrics: JSON.stringify(drResult.metrics),
      cv_summary: JSON.stringify(drResult.cross_validation.summary),
    });
    for (const [cellLine, ranked] of Object.entries(
      drResult.ranking.per_cell,
    )) {
      for (const row of ranked) {
        rows.push({
          kind: "ranking",
          cell_line: cellLine,
          rank: row.rank,
          drug: row.drug,
          predicted_score: row.predicted_score,
        });
      }
    }
    for (const [drug, biomarkers] of Object.entries(
      drResult.biomarkers.per_drug,
    )) {
      for (const biomarker of biomarkers) {
        rows.push({
          kind: "biomarker",
          drug,
          feature: biomarker.feature,
          weight: biomarker.weight,
        });
      }
    }
    onResult({ title, rows });
  }, [drResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {drugResponseStrings.introNote}
              {drRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(drugResponseStrings.registryLineTemplate, [
                    String(drRegistry.metrics.keys.length),
                    drRegistry.sensitivity_ranking.schema.join(" / "),
                    drRegistry.sensitivity_ranking.ordering,
                    drRegistry.cross_validation.rule,
                  ])}
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                as the repurposing table (see DR_FIELDS above for the
                schema provenance of every mirrored bound). */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {DR_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={drugResponseStrings[field.labelKey]}
                  explanation={drugResponseStrings[field.explanationKey]}
                  value={drParams[field.key]}
                  onChange={(value) => updateDrParam(field.key, value)}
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
                onClick={() => void handleDrugResponseAnalyze()}
                disabled={drBusy}
              >
                {drBusy
                  ? drugResponseStrings.fittingLabel
                  : drugResponseStrings.runAnalysisButton}
              </Button>
            </div>
            {drError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={drError} />
              </div>
            ) : null}
            {drResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(drugResponseStrings.resultLineTemplate, [
                    String(drResult.screen.n_cells),
                    String(drResult.screen.n_drugs),
                    String(drResult.screen.n_observed),
                    String(drResult.screen.n_entries),
                    (drResult.screen.observed_fraction * 100).toFixed(0),
                    String(drResult.training.epochs_run),
                    String(drResult.training.max_epochs),
                    drResult.training.final_loss?.toFixed(4) ?? "n/a",
                    drResult.training.pearson_r?.toFixed(3) ?? "null",
                    drResult.metrics.rmse?.toFixed(3) ?? "null",
                    String(drResult.cross_validation.n_folds),
                    drResult.cross_validation.summary.rmse?.toFixed(3) ??
                      "null",
                  ])}
                </p>
                {Object.entries(drResult.ranking.per_cell).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {fmtN(drugResponseStrings.profileHeaderTemplate, [
                          cellLine,
                          String(rows.length),
                          String(drResult.screen.n_drugs),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {drugResponseStrings.headerRank}
                            </th>
                            <th className="text-left font-normal">
                              {drugResponseStrings.headerDrug}
                            </th>
                            <th className="text-right font-normal">
                              {drugResponseStrings.headerPredicted}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={`${cellLine}-${row.drug}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="py-1">{row.rank}</td>
                              <td>{row.drug}</td>
                              <td className="text-right font-mono">
                                {row.predicted_score.toFixed(3)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                {Object.entries(drResult.biomarkers.per_drug).map(
                  ([drug, rows]) => (
                    <div key={drug} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {fmtN(drugResponseStrings.biomarkerHeaderTemplate, [
                          drug,
                          String(rows.length),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {drugResponseStrings.headerFeature}
                            </th>
                            <th className="text-right font-normal">
                              {drugResponseStrings.headerWeight}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={`${drug}-${row.feature}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="py-1">{row.feature}</td>
                              <td className="text-right font-mono">
                                {row.weight.toFixed(3)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(drugResponseStrings.provenanceLineTemplate, [
                    drResult.provenance.backend,
                    String(drResult.provenance.shipped_checkpoints),
                    drResult.provenance.screen,
                    drResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
