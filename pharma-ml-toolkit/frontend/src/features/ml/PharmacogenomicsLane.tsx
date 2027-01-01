/**
 * Focused lane extracted from MLPage (part35 Phase 3): the
 * pharmacogenomics ANOVA association lane.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  mlApi,
  type PharmacogenomicsAnalyzeResponse,
  type PharmacogenomicsRegistryResponse,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
import type { ParamSpec } from "@/features/ml/mlLaneParams";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

/** The pharmacogenomics analyze's parameter block (the route's own defaults). */
type PharmacogenomicsParams = {
  seed: number;
  top_k: number;
};

const PHARMACOGENOMICS_DEFAULTS: PharmacogenomicsParams = {
  seed: 42,
  top_k: 5,
};

/**
 * The pharmacogenomics stage's numeric controls. Bounds mirror
 * routes/pharmacogenomics.py PharmacogenomicsAnalyzeRequest: seed
 * `ge=0, le=_MAX_SEED(2147483647)`, top_k `ge=1, le=_MAX_TOP_K(20)`.
 */

const PG_FIELDS: readonly ParamSpec<
  keyof PharmacogenomicsParams,
  Dictionary["mlPharmacogenomics"]
>[] = [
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
    labelKey: "topAssociationsLabel",
    explanationKey: "topAssociationsExplanation",
    suggestions: [5, 10, 20],
    step: 1,
    min: 1,
    max: 20,
    integer: true,
    defaultValue: 5,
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

export function PharmacogenomicsLane({
  pgRegistry,
  onResult,
}: {
  pgRegistry: PharmacogenomicsRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const pgxStrings = t.mlPharmacogenomics;

  // stage 14b: the pharmacogenomics lane (part13 Phase 5 — the
  // classic GDSC ANOVA over ml/pharmacogenomics.py)
  const [pgParams, setPgParams] = useState<PharmacogenomicsParams>(PHARMACOGENOMICS_DEFAULTS);
  const [pgResult, setPgResult] = useState<PharmacogenomicsAnalyzeResponse | null>(null);
  const [pgError, setPgError] = useState<string | null>(null);
  const [pgBusy, setPgBusy] = useState(false);


  // stage 14b: the pharmacogenomics analyze (sync light compute —
  // one button, client-side validation before any request; the
  // backend's own 422s surface verbatim; every p-value a labelled
  // statistic over the synthetic screen, one response scale only)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updatePgParam = useCallback(
    (key: keyof PharmacogenomicsParams, value: number | null) => {
      if (value !== null) {
        setPgParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handlePharmacogenomicsAnalyze = useCallback(async () => {
    const p = pgParams;
    const fail = (message: string) => {
      setPgResult(null);
      setPgError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every analyze parameter must be a finite number");
      return;
    }
    if (p.seed < 0 || p.seed > 2147483647) {
      fail("the seed must lie in 0..2147483647 (the route's own bound)");
      return;
    }
    if (p.top_k < 1 || p.top_k > 20) {
      fail("the answer carries 1..20 associations (the route's own bound)");
      return;
    }
    setPgBusy(true);
    setPgError(null);
    try {
      const response = await mlApi.pharmacogenomicsAnalyze({
        seed: p.seed,
        top_k: p.top_k,
      });
      setPgResult(response);
    } catch (error) {
      setPgResult(null);
      setPgError(describeError(error));
    } finally {
      setPgBusy(false);
    }
  }, [pgParams]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (pgResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = "Pharmacogenomics associations";
    rows.push({
      kind: "summary",
      n_rows: pgResult.associations.n_rows,
      n_drugs_tested: pgResult.associations.n_drugs_tested,
      n_features_tested: pgResult.associations.n_features_tested,
      top_k: pgResult.associations.top_k,
      ordering: pgResult.associations.ordering,
    });
    for (const row of pgResult.associations.top) {
      rows.push({
        kind: "association",
        drug: row.drug,
        feature: row.feature,
        n_pos: row.n_pos,
        n_neg: row.n_neg,
        mean_pos: row.mean_pos,
        mean_neg: row.mean_neg,
        delta_mean: row.delta_mean,
        effect_size: row.effect_size,
        t_pvalue: row.t_pvalue,
        pvalue: row.pvalue,
        qvalue: row.qvalue,
        fdr_percent: row.fdr_percent,
        verdict: row.verdict,
      });
    }
    onResult({ title, rows });
  }, [pgResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {pgxStrings.introNote}
              {pgRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(pgxStrings.registryLineTemplate, [
                    pgRegistry.multiple_testing.percent_convention,
                  ])}
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                (see PG_FIELDS above for the schema provenance). */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PG_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={pgxStrings[field.labelKey]}
                  explanation={pgxStrings[field.explanationKey]}
                  value={pgParams[field.key]}
                  onChange={(value) => updatePgParam(field.key, value)}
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
                onClick={() => void handlePharmacogenomicsAnalyze()}
                disabled={pgBusy}
              >
                {pgBusy
                  ? pgxStrings.analyzingLabel
                  : pgxStrings.runAnovaButton}
              </Button>
            </div>
            {pgError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={pgError} />
              </div>
            ) : null}
            {pgResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(pgxStrings.resultLineTemplate, [
                    String(pgResult.screen.n_cells),
                    String(pgResult.screen.n_drugs),
                    String(pgResult.screen.n_observed),
                    String(pgResult.screen.n_entries),
                    (pgResult.screen.observed_fraction * 100).toFixed(0),
                    String(pgResult.associations.n_rows),
                    String(pgResult.associations.n_drugs_tested),
                    String(pgResult.associations.n_features_tested),
                    String(pgResult.volcano.n_sensitive),
                    String(pgResult.volcano.n_resistant),
                    String(pgResult.volcano.n_not_significant),
                  ])}
                </p>
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {fmtN(pgxStrings.topTitleTemplate, [
                      String(pgResult.associations.top.length),
                    ])}
                  </p>
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">
                          {pgxStrings.headerDrug}
                        </th>
                        <th className="text-left font-normal">
                          {pgxStrings.headerFeature}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerCounts}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerDelta}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerSignedD}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerP}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerQ}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerFdr}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerVerdict}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pgResult.associations.top.map((row) => (
                        <tr
                          key={`${row.drug}-${row.feature}`}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="py-1">{row.drug}</td>
                          <td>{row.feature}</td>
                          <td className="text-right font-mono">
                            {row.n_pos} / {row.n_neg}
                          </td>
                          <td className="text-right font-mono">
                            {row.delta_mean?.toFixed(3) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.volcano_x?.toFixed(3) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.pvalue?.toFixed(5) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.qvalue?.toFixed(5) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.fdr_percent?.toFixed(2) ?? "null"}
                          </td>
                          <td className="text-right">{row.verdict ?? "n/a"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-[var(--color-foreground)]">
                  {fmtN(pgxStrings.rulerLineTemplate, [
                    pgResult.evaluation.guarded.pearson?.toFixed(3) ?? "null",
                    pgResult.evaluation.guarded.spearman?.toFixed(3) ?? "null",
                    pgResult.evaluation.guarded.kendall?.toFixed(3) ?? "null",
                    pgResult.evaluation.normalized_beyond_drug_mean.pearson?.toFixed(
                      3,
                    ) ?? "null",
                  ])}
                </p>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(pgxStrings.provenanceLineTemplate, [
                    pgResult.provenance.backend,
                    String(pgResult.provenance.shipped_tables),
                    String(pgResult.provenance.shipped_checkpoints),
                    pgResult.provenance.screen,
                    pgResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
