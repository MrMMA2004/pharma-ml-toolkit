/**
 * The part25 Phase-13 lane — the statistical distributions toolbox
 * over the REAL backend (`/api/v1/distributions`): the nine families
 * (seven continuous densities + two discrete masses), the PDF/PMF +
 * CDF evaluation, the PPF quantiles, the seeded sampling with its
 * goodness-of-fit diagnostics, and the honest-moment summary.
 *
 * The item-78 clause is the lane's own visual language: a continuous
 * family paints its values as a DENSITY (the badge, the column
 * header, the units line), a discrete family as a PROBABILITY MASS —
 * never the generic "probability" word.  A missing moment renders as
 * its own "not defined" state (the t with df<=1 has no mean), never
 * a fabricated 0; a backend 422 surfaces verbatim in the banner.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Sigma } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  distributionsApi,
  type DistributionEvaluateView,
  type DistributionQuantilesView,
  type DistributionSampleView,
  type DistributionSpecView,
  type DistributionSummaryView,
  type DistributionDiagnosticsView,
} from "@/services/ml/distributions";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const SELECT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";
const INPUT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function fmtNumber(value: number | null, digits = 4): string {
  if (value === null || !Number.isFinite(value)) {
    return "not defined";
  }
  return value.toFixed(digits);
}

/** Parse the comma-separated points/probabilities line. */
function parseList(text: string): number[] {
  return text
    .split(",")
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0)
    .map((piece) => Number(piece))
    .filter((value) => Number.isFinite(value));
}

// ---------------------------------------------------------------------------
// the lane
// ---------------------------------------------------------------------------

export function DistributionsLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
} = {}) {
  const [specs, setSpecs] = useState<Record<string, DistributionSpecView>>({});
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [kind, setKind] = useState<string>("normal");
  const [params, setParams] = useState<Record<string, string>>({
    mu: "0",
    sigma: "1",
  });
  const [pointsText, setPointsText] = useState("-1, 0, 1");
  const [probsText, setProbsText] = useState("0.025, 0.5, 0.975");
  const [size, setSize] = useState(200);
  const [seed, setSeed] = useState(0);
  const [evaluation, setEvaluation] = useState<DistributionEvaluateView | null>(
    null,
  );
  const [quantileResult, setQuantileResult] =
    useState<DistributionQuantilesView | null>(null);
  const [sampleResult, setSampleResult] =
    useState<DistributionSampleView | null>(null);
  const [summary, setSummary] = useState<DistributionSummaryView | null>(null);
  const [diagnostics, setDiagnostics] =
    useState<DistributionDiagnosticsView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (evaluation !== null) {
      evaluation.values.forEach((value, index) => {
        rows.push({
          kind: "evaluate",
          distribution: evaluation.kind,
          family: evaluation.family,
          measure: evaluation.measure,
          index,
          value,
          cdf: evaluation.cdf_values[index] ?? null,
          units: evaluation.units,
        });
      });
    }
    if (quantileResult !== null) {
      quantileResult.values.forEach((value, index) => {
        rows.push({
          kind: "quantile",
          distribution: quantileResult.kind,
          index,
          value,
        });
      });
    }
    if (sampleResult !== null) {
      rows.push({
        kind: "sample_summary",
        distribution: sampleResult.kind,
        size: sampleResult.size,
        seed: sampleResult.seed,
        population_mean: sampleResult.population_mean,
        population_std: sampleResult.population_std,
      });
      sampleResult.values.slice(0, 200).forEach((value, index) => {
        rows.push({ kind: "sample", distribution: sampleResult.kind, index, value });
      });
    }
    if (summary !== null) {
      rows.push({
        kind: "summary",
        distribution: summary.kind,
        mean: summary.mean,
        variance: summary.variance,
        std: summary.std,
        skewness: summary.skewness,
        excess_kurtosis: summary.excess_kurtosis,
        median: summary.median,
        support: summary.support.join(", "),
      });
    }
    if (diagnostics !== null) {
      rows.push({
        kind: "diagnostics",
        distribution: diagnostics.kind,
        n: diagnostics.n,
        sample_mean: diagnostics.sample_mean,
        sample_std: diagnostics.sample_std,
        population_mean: diagnostics.population_mean,
        population_std: diagnostics.population_std,
        test_name: diagnostics.test.name,
        statistic: diagnostics.test.statistic,
        p_value: diagnostics.test.p_value,
        verdict: diagnostics.test.verdict,
      });
    }
    if (rows.length === 0) {
      onResult(null);
      return;
    }
    onResult({ title: "Distribution result", rows });
  }, [evaluation, quantileResult, sampleResult, summary, diagnostics, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  // (part27 Phase 6, r532 — the thirty-rounds firing continuing) the ML
  // page-body's statistical-distributions lane rides the live locale
  // through the ``mlDistributions`` branch (the FeatureChips precedent
  // — the component itself binds the dictionary, so the MLPage mount at
  // the ``distributions`` stage needs no change): the card title with
  // its two-slot description, the family-kind select with its optgroup
  // labels, the item-78 family badge with the units lead, the gating
  // pointers, the buttons with their busy labels, the sr-only caption
  // with the item-78 measure words, and the moments/sample/GoF report
  // templates localize; the kind option tokens, the parameter keys with
  // their backend rules, the units strings, the math column headers (x,
  // CDF P(X ≤ x), P(X = x), f(x)  (density)), the q(·) quantile line,
  // the honest-null phrases ("not defined", "n/a", "no statistic"),
  // and every measured VALUE stay machine verbatim.
  const { t } = useTranslation();
  const distributionStrings = t.mlDistributions;

  useEffect(() => {
    let cancelled = false;
    distributionsApi
      .catalog()
      .then((catalog) => {
        if (!cancelled) {
          setSpecs(catalog.specs);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setCatalogError(describeError(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const spec = specs[kind] ?? null;
  const family = spec?.family ?? "continuous";

  /** The numeric params parsed from the text inputs. */
  const numericParams = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(params)) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        out[key] = parsed;
      }
    }
    return out;
  }, [params]);

  /** Reset the parameter inputs when the kind changes. */
  const onKindChange = useCallback(
    (next: string) => {
      setKind(next);
      setEvaluation(null);
      setQuantileResult(null);
      setSampleResult(null);
      setSummary(null);
      setDiagnostics(null);
      setError(null);
      const nextSpec = specs[next];
      const fresh: Record<string, string> = {};
      if (nextSpec) {
        for (const key of Object.keys(nextSpec.parameters)) {
          // the canonical defaults the backend itself applies
          fresh[key] = key === "p" ? "0.5" : key === "loc" ? "0" : "1";
        }
      }
      setParams(fresh);
    },
    [specs],
  );

  const runEvaluate = useCallback(async () => {
    const points = parseList(pointsText);
    if (points.length === 0) {
      setError(distributionStrings.needPointsError);
      return;
    }
    setBusy("evaluate");
    setError(null);
    try {
      const result = await distributionsApi.evaluate(
        kind,
        numericParams,
        points,
      );
      setEvaluation(result);
      setSummary(await distributionsApi.summary(kind, numericParams));
    } catch (cause: unknown) {
      setError(describeError(cause));
      setEvaluation(null);
    } finally {
      setBusy(null);
    }
  }, [kind, numericParams, pointsText]);

  const runQuantiles = useCallback(async () => {
    const probabilities = parseList(probsText);
    if (probabilities.length === 0) {
      setError(distributionStrings.needProbsError);
      return;
    }
    setBusy("quantiles");
    setError(null);
    try {
      setQuantileResult(
        await distributionsApi.quantiles(kind, numericParams, probabilities),
      );
    } catch (cause: unknown) {
      setError(describeError(cause));
      setQuantileResult(null);
    } finally {
      setBusy(null);
    }
  }, [kind, numericParams, probsText]);

  const runSample = useCallback(async () => {
    if (!Number.isInteger(size) || size < 2 || size > 100000) {
      setError(distributionStrings.sizeError);
      return;
    }
    if (!Number.isInteger(seed) || seed < 0) {
      setError(distributionStrings.seedError);
      return;
    }
    setBusy("sample");
    setError(null);
    try {
      const draw = await distributionsApi.sample(
        kind,
        numericParams,
        size,
        seed,
      );
      setSampleResult(draw);
      setDiagnostics(
        await distributionsApi.diagnostics(kind, numericParams, draw.values),
      );
    } catch (cause: unknown) {
      setError(describeError(cause));
      setSampleResult(null);
      setDiagnostics(null);
    } finally {
      setBusy(null);
    }
  }, [kind, numericParams, size, seed]);

  const continuousKinds = Object.values(specs)
    .filter((entry) => entry.family === "continuous")
    .map((entry) => entry.kind);
  const discreteKinds = Object.values(specs)
    .filter((entry) => entry.family === "discrete")
    .map((entry) => entry.kind);

  const measureWord =
    family === "discrete"
      ? distributionStrings.measureWordMass
      : distributionStrings.measureWordDensity;
  const valueColumn =
    family === "discrete" ? "P(X = x)" : "f(x)  (density)";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sigma className="size-4" aria-hidden="true" />
          {distributionStrings.title}
        </CardTitle>
        <CardDescription>
          {fmtN(distributionStrings.headerNoteTemplate, [
            String(continuousKinds.length),
            String(discreteKinds.length),
          ])}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {catalogError !== null ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
          >
            {fmtN(distributionStrings.catalogErrorTemplate, [catalogError])}
          </p>
        ) : null}

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-sm">
            <span className="font-medium">
              {distributionStrings.familyKindLabel}
            </span>
            <select
              className={SELECT_CLASS}
              value={kind}
              onChange={(event) => onKindChange(event.target.value)}
              aria-label={distributionStrings.familyKindAria}
            >
              <optgroup label={distributionStrings.continuousGroupLabel}>
                {continuousKinds.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </optgroup>
              <optgroup label={distributionStrings.discreteGroupLabel}>
                {discreteKinds.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {Object.keys(spec?.parameters ?? {}).map((key) => (
            <label key={key} className="space-y-1 text-sm">
              <span className="font-medium">{key}</span>
              <input
                className={INPUT_CLASS}
                inputMode="decimal"
                value={params[key] ?? ""}
                onChange={(event) =>
                  setParams((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))
                }
                aria-label={`${kind} parameter ${key}`}
              />
              <span className="block text-xs text-muted-foreground">
                {spec?.parameters[key]}
              </span>
            </label>
          ))}
        </div>

        {spec !== null ? (
          <p className="text-xs text-muted-foreground">
            <span
              className={
                family === "discrete"
                  ? "font-semibold text-[var(--color-status-warning)]"
                  : "font-semibold text-[var(--color-status-success)]"
              }
            >
              {family === "discrete"
                ? distributionStrings.familyBadgeDiscrete
                : distributionStrings.familyBadgeContinuous}
            </span>{" "}
            {fmtN(distributionStrings.unitsLeadTemplate, [spec.units])}
          </p>
        ) : null}

        {error !== null ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}

        {/* the evaluation */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 space-y-1 text-sm">
              <span className="font-medium">
                {distributionStrings.pointsLabel}
              </span>
              <input
                className={INPUT_CLASS}
                value={pointsText}
                onChange={(event) => setPointsText(event.target.value)}
                aria-label={distributionStrings.evaluationPointsAria}
              />
            </label>
            <Button
              size="sm"
              onClick={() => void runEvaluate()}
              disabled={busy !== null}
            >
              {busy === "evaluate"
                ? distributionStrings.evaluatingLabel
                : distributionStrings.evaluateButton}
            </Button>
          </div>
          {evaluation !== null ? (
            <div className="space-y-2">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  {fmtN(distributionStrings.captionTemplate, [measureWord])}
                </caption>
                <thead>
                  <tr className="border-b text-left">
                    <th scope="col" className="py-1 pr-2">x</th>
                    <th scope="col" className="py-1 pr-2">{valueColumn}</th>
                    <th scope="col" className="py-1">CDF P(X ≤ x)</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluation.values.map((value, index) => (
                    <tr key={index} className="border-b last:border-0">
                      <td className="py-1 pr-2 font-mono">
                        {parseList(pointsText)[index] ?? ""}
                      </td>
                      <td className="py-1 pr-2 font-mono">{value.toFixed(4)}</td>
                      <td className="py-1 font-mono">
                        {evaluation.cdf_values[index]?.toFixed(4) ?? ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {summary !== null ? (
                <p className="text-xs text-muted-foreground">
                  {fmtN(distributionStrings.momentsTemplate, [
                    fmtNumber(summary.mean),
                    fmtNumber(summary.std),
                    fmtNumber(summary.median),
                    fmtNumber(summary.skewness),
                    fmtNumber(summary.excess_kurtosis),
                  ])}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* the quantiles */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 space-y-1 text-sm">
              <span className="font-medium">
                {distributionStrings.probabilitiesLabel}
              </span>
              <input
                className={INPUT_CLASS}
                value={probsText}
                onChange={(event) => setProbsText(event.target.value)}
                aria-label={distributionStrings.quantileProbabilitiesAria}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void runQuantiles()}
              disabled={busy !== null}
            >
              {busy === "quantiles"
                ? distributionStrings.computingLabel
                : distributionStrings.quantilesButton}
            </Button>
          </div>
          {quantileResult !== null ? (
            <p className="text-sm font-mono">
              {parseList(probsText)
                .map(
                  (probability, index) =>
                    `q(${probability}) = ${
                      quantileResult.values[index]?.toFixed(4) ?? ""
                    }`,
                )
                .join("   ·   ")}
            </p>
          ) : null}
        </div>

        {/* the seeded sample + diagnostics */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">
                {distributionStrings.sampleSizeLabel}
              </span>
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={String(size)}
                onChange={(event) =>
                  setSize(Number(event.target.value) || 0)
                }
                aria-label={distributionStrings.sampleSizeAria}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">
                {distributionStrings.seedLabel}
              </span>
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={String(seed)}
                onChange={(event) => setSeed(Number(event.target.value) || 0)}
                aria-label={distributionStrings.randomSeedAria}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void runSample()}
              disabled={busy !== null}
            >
              {busy === "sample"
                ? distributionStrings.drawingLabel
                : distributionStrings.sampleButton}
            </Button>
          </div>
          {sampleResult !== null && diagnostics !== null ? (
            <div className="space-y-1 text-sm">
              <p className="font-mono text-xs">
                {fmtN(distributionStrings.sampleLineTemplate, [
                  String(sampleResult.size),
                  String(sampleResult.seed),
                  sampleResult.values
                    .slice(0, 12)
                    .map((value) => value.toFixed(2))
                    .join(", "),
                ])}
                {sampleResult.values.length > 12 ? ", …" : ""}
              </p>
              <p>
                {fmtN(distributionStrings.sampleMomentsTemplate, [
                  diagnostics.sample_mean.toFixed(4),
                  fmtNumber(diagnostics.population_mean),
                  diagnostics.sample_std.toFixed(4),
                  fmtNumber(diagnostics.population_std),
                ])}
              </p>
              <p data-verdict={diagnostics.test.verdict}>
                {fmtN(distributionStrings.goodnessOfFitTemplate, [
                  diagnostics.test.name,
                  diagnostics.test.statistic === null
                    ? "no statistic"
                    : diagnostics.test.statistic.toFixed(4),
                  diagnostics.test.p_value === null
                    ? "n/a"
                    : diagnostics.test.p_value.toFixed(4),
                  diagnostics.test.verdict,
                ])}
                {diagnostics.test.reason !== undefined
                  ? ` (${diagnostics.test.reason})`
                  : ""}
              </p>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
