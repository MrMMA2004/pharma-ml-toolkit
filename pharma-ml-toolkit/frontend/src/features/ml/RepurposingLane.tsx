/**
 * Focused lane extracted from MLPage (part35 Phase 3): the drug
 * repurposing screen over the synthetic seeded screen.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  mlApi,
  type RepurposingRegistryResponse,
  type RepurposingScreenResponse,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
import type { ParamSpec } from "@/features/ml/mlLaneParams";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

/** Shared numeric parameter-spec type (see mlLaneParams.ts). */

/** The repurposing screen's parameter block (the route's own defaults). */
type RepurposingParams = {
  n_cells: number;
  n_drugs: number;
  n_features: number;
  n_factors: number;
  lr: number;
  max_epochs: number;
  noise: number;
  observed: number;
  seed: number;
  top_k: number;
  profiles: number;
};

const REPURPOSING_DEFAULTS: RepurposingParams = {
  n_cells: 12,
  n_drugs: 8,
  n_features: 6,
  n_factors: 3,
  lr: 0.05,
  max_epochs: 200,
  noise: 0.3,
  observed: 0.8,
  seed: 42,
  top_k: 5,
  profiles: 3,
};

/**
 * part23 Stage D §6.3 — one parameter's full contract for the shared
 * SuggestedValueInput: sentence-case label, one-line scientific
 * explanation (§6.4), suggestion set, and the range mirrored from the
 * route's own pydantic schema (never invented here).
 */

const RP_FIELDS: readonly ParamSpec<
  keyof RepurposingParams,
  Dictionary["mlRepurposing"]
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
    suggestions: [4, 8, 16, 30],
    step: 1,
    min: 3,
    max: 30,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_features",
    labelKey: "nFeaturesLabel",
    explanationKey: "nFeaturesExplanation",
    suggestions: [4, 6, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 6,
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
    defaultValue: 0.05,
  },
  {
    key: "max_epochs",
    labelKey: "maxEpochsLabel",
    explanationKey: "maxEpochsExplanation",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "noise",
    labelKey: "noiseScaleLabel",
    explanationKey: "noiseScaleExplanation",
    suggestions: [0, 0.1, 0.3, 0.5, 1],
    step: 0.05,
    min: 0,
    max: 2,
    defaultValue: 0.3,
  },
  {
    key: "observed",
    labelKey: "observedShareLabel",
    explanationKey: "observedShareExplanation",
    suggestions: [0.3, 0.5, 0.8, 1],
    step: 0.05,
    min: 0.3,
    max: 1,
    defaultValue: 0.8,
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

export function RepurposingLane({
  rpRegistry,
  onResult,
}: {
  rpRegistry: RepurposingRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const repurposingStrings = t.mlRepurposing;

  // stage 12b: the drug repurposing lane (part13 Phase 5 — the
  // CaDRReS recommender + DeepResponse's ranking over the SYNTHETIC
  // seeded screen, dataset-free)
  const [rpParams, setRpParams] =
    useState<RepurposingParams>(REPURPOSING_DEFAULTS);
  const [rpError, setRpError] = useState<string | null>(null);
  const [rpBusy, setRpBusy] = useState(false);
  const [rpResult, setRpResult] = useState<RepurposingScreenResponse | null>(null);


  // stage 12b: the drug repurposing screen (sync light compute — one
  // button, client-side validation before any request; the backend's
  // own 422s surface verbatim; every value a labelled model estimate)
  // part23 §6.3 — the shared SuggestedValueInput fires null when a
  // field is emptied; the form always sends a number, so the null
  // retains the previous value (the payload contract is unchanged)
  const updateRpParam = useCallback(
    (key: keyof RepurposingParams, value: number | null) => {
      if (value !== null) {
        setRpParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handleRepurposingScreen = useCallback(async () => {
    const p = rpParams;
    const fail = (message: string) => {
      setRpResult(null);
      setRpError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every screen parameter must be a finite number");
      return;
    }
    if (p.n_cells < 4) {
      fail("the screen needs at least 4 cell lines (the backend's own bound)");
      return;
    }
    if (p.n_drugs < 3) {
      fail("the screen needs at least 3 drugs (the backend's own bound)");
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
      fail("the pharmacogenomic space is 1..10 factors");
      return;
    }
    if (p.lr < 0.001 || p.lr > 0.5) {
      fail("the learning rate must lie in 0.001..0.5");
      return;
    }
    if (p.max_epochs < 1 || p.max_epochs > 1000) {
      fail("the epoch ceiling is 1..1000 (the sync-light budget)");
      return;
    }
    if (p.observed < 0.3 || p.observed > 1.0) {
      fail("the observed fraction must lie in 0.3..1.0 (the backend's own bound)");
      return;
    }
    if (p.noise < 0 || p.noise > 2) {
      fail("the noise scale must lie in 0..2");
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
    setRpBusy(true);
    setRpError(null);
    try {
      const response = await mlApi.repurposingScreen({
        n_cells: p.n_cells,
        n_drugs: p.n_drugs,
        n_features: p.n_features,
        n_factors: p.n_factors,
        lr: p.lr,
        max_epochs: p.max_epochs,
        noise: p.noise,
        observed: p.observed,
        seed: p.seed,
        top_k: p.top_k,
        profiles: p.profiles,
      });
      setRpResult(response);
    } catch (error) {
      setRpResult(null);
      setRpError(describeError(error));
    } finally {
      setRpBusy(false);
    }
  }, [rpParams]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (rpResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = "Drug repurposing screen";
    rows.push({
      kind: "summary",
      n_cells: rpResult.screen.n_cells,
      n_drugs: rpResult.screen.n_drugs,
      n_observed: rpResult.screen.n_observed,
      epochs_run: rpResult.training.epochs_run,
      observed_rmse: rpResult.training.observed_rmse,
      metrics: JSON.stringify(rpResult.metrics),
    });
    for (const [cellLine, candidates] of Object.entries(
      rpResult.candidates.per_profile,
    )) {
      for (const row of candidates) {
        rows.push({
          kind: "candidate",
          cell_line: cellLine,
          rank: row.rank,
          drug: row.drug,
          predicted_ic50: row.predicted_ic50,
        });
      }
    }
    onResult({ title, rows });
  }, [rpResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {repurposingStrings.introNote}
              {rpRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(repurposingStrings.registryLineTemplate, [
                    rpRegistry.split_strategies.within_table.join(" · "),
                    String(rpRegistry.metrics.keys.length),
                    String(rpRegistry.metrics.threshold),
                    rpRegistry.repurposing.schema.join(" / "),
                    rpRegistry.repurposing.ordering,
                  ])}
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the params table rides the
                shared SuggestedValueInput: every field carries its
                label, its one-line scientific explanation, the
                route's own pydantic bounds mirrored as the range hint,
                and a suggestion set anchored on the schema's own
                defaults (see RP_FIELDS above for the provenance). The
                input stays freely typeable — the suggestions never
                constrain. */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {RP_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={repurposingStrings[field.labelKey]}
                  explanation={repurposingStrings[field.explanationKey]}
                  value={rpParams[field.key]}
                  onChange={(value) => updateRpParam(field.key, value)}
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
                onClick={() => void handleRepurposingScreen()}
                disabled={rpBusy}
              >
                {rpBusy
                  ? repurposingStrings.fittingLabel
                  : repurposingStrings.runScreenButton}
              </Button>
            </div>
            {rpError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={rpError} />
              </div>
            ) : null}
            {rpResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(repurposingStrings.resultLineTemplate, [
                    String(rpResult.screen.n_cells),
                    String(rpResult.screen.n_drugs),
                    String(rpResult.screen.n_observed),
                    String(rpResult.screen.n_entries),
                    (rpResult.screen.observed_fraction * 100).toFixed(0),
                    String(rpResult.training.epochs_run),
                    String(rpResult.training.max_epochs),
                    rpResult.training.observed_rmse?.toFixed(3) ?? "n/a",
                    rpResult.training.stopped_early
                      ? repurposingStrings.stoppedEarlySuffix
                      : "",
                    rpResult.metrics.rmse?.toFixed(3) ?? "null",
                    rpResult.metrics.accuracy?.toFixed(3) ?? "null",
                  ])}
                </p>
                {Object.entries(rpResult.candidates.per_profile).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {fmtN(repurposingStrings.profileHeaderTemplate, [
                          cellLine,
                          String(rows.length),
                          String(rpResult.screen.n_drugs),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {repurposingStrings.headerRank}
                            </th>
                            <th className="text-left font-normal">
                              {repurposingStrings.headerDrug}
                            </th>
                            <th className="text-right font-normal">
                              {repurposingStrings.headerPredicted}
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
                                {row.predicted_ic50.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(repurposingStrings.provenanceLineTemplate, [
                    rpResult.provenance.backend,
                    String(rpResult.provenance.shipped_checkpoints),
                    rpResult.provenance.screen,
                    rpResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
