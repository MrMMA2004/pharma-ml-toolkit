import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCircuit, Database, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { DatasetView } from "@/services/datasets/client";
import {
  bestOfMlApi,
  type BestOfMlResult,
} from "@/services/ml/bestOfMl";

type ToolKind =
  | "privacy"
  | "recommender"
  | "ann"
  | "adversarial"
  | "timeseries"
  | "association";

const TOOL_LABELS: Readonly<Record<ToolKind, string>> = {
  privacy: "Differential Privacy",
  recommender: "Recommender Systems",
  ann: "Vector Search (LSH)",
  adversarial: "Adversarial Robustness",
  timeseries: "Time-Series Analysis",
  association: "Association Rules",
};

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

function splitColumns(text: string): string[] {
  return text.split(",").map((part) => part.trim()).filter(Boolean);
}

function finiteNumber(value: string, label: string, minimum?: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (minimum !== undefined && parsed < minimum)) {
    throw new Error(`${label} must be a finite number${minimum === undefined ? "" : ` ≥ ${minimum}`}.`);
  }
  return parsed;
}

function objectValue(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function resultRows(result: BestOfMlResult): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const [section, value] of Object.entries(result)) {
    if (Array.isArray(value)) {
      value.forEach((entry, index) => {
        rows.push({ section, index, ...objectValue(entry) });
      });
    } else if (typeof value === "object" && value !== null) {
      rows.push({ section, value: JSON.stringify(value) });
    } else {
      rows.push({ section, value });
    }
  }
  return rows;
}

function resultFigures(kind: ToolKind, result: BestOfMlResult) {
  const figures: NonNullable<StageResultPayload["figures"]>[number][] = [];
  if (kind === "privacy") {
    const bins = Array.isArray(result["histogram"]) ? result["histogram"].map(objectValue) : [];
    if (bins.length > 0) {
      figures.push({
        id: "bestofml-dp-histogram",
        label: "Noisy histogram",
        description: "Only differentially private bin counts are returned.",
        plotly: {
          data: [{
            type: "bar",
            x: bins.map((bin) => `[${String(bin["lower"])}, ${String(bin["upper"])})`),
            y: bins.map((bin) => numberValue(bin["dp_count"]) ?? 0),
            name: "DP count",
          }],
          layout: { title: { text: "Differentially private histogram" }, xaxis: { title: { text: "Public-bound bin" } }, yaxis: { title: { text: "Noisy count" } } },
        },
      });
    }
  } else if (kind === "recommender") {
    const evaluation = objectValue(result["evaluation"]);
    figures.push({
      id: "bestofml-recommender-baseline",
      label: "Leave-one-out recommendation hits",
      plotly: {
        data: [{
          type: "bar",
          x: ["Collaborative filtering", "Popularity baseline"],
          y: [numberValue(evaluation["hit_rate_cf"]) ?? 0, numberValue(evaluation["hit_rate_popularity"]) ?? 0],
          name: "Hit rate",
        }],
        layout: { title: { text: "Hit-rate comparison" }, yaxis: { title: { text: "Hit rate" }, range: [0, 1] } },
      },
    });
  } else if (kind === "ann") {
    const reports = Array.isArray(result["reports"]) ? result["reports"].map(objectValue) : [];
    figures.push({
      id: "bestofml-ann-recall",
      label: "LSH recall / candidate trade-off",
      plotly: {
        data: [
          { type: "scatter", mode: "lines+markers", name: "Recall@k", x: reports.map((row) => numberValue(row["n_planes"]) ?? 0), y: reports.map((row) => numberValue(row["recall_at_k"]) ?? 0) },
          { type: "scatter", mode: "lines+markers", name: "Candidate ratio", x: reports.map((row) => numberValue(row["n_planes"]) ?? 0), y: reports.map((row) => numberValue(row["candidate_ratio"]) ?? 0) },
        ],
        layout: { title: { text: "Approximate recall vs candidates touched" }, xaxis: { title: { text: "Hash hyperplanes" } }, yaxis: { title: { text: "Fraction" }, range: [0, 1] } },
      },
    });
  } else if (kind === "adversarial") {
    const audit = objectValue(result["audit"]);
    const radii = Array.isArray(audit["radii_results"]) ? audit["radii_results"].map(objectValue) : [];
    figures.push({
      id: "bestofml-adversarial-curve",
      label: "Held-out adversarial broken-rate curve",
      plotly: {
        data: [{ type: "scatter", mode: "lines+markers", name: "Broken rate", x: radii.map((row) => numberValue(row["radius"]) ?? 0), y: radii.map((row) => numberValue(row["broken_rate"]) ?? 0) }],
        layout: { title: { text: "Held-out robustness audit" }, xaxis: { title: { text: "L∞ radius (feature standard deviations)" } }, yaxis: { title: { text: "Broken rate" }, range: [0, 1] } },
      },
    });
  } else if (kind === "timeseries") {
    const acf = objectValue(result["acf"]);
    const pacf = objectValue(result["pacf"]);
    const decomposition = objectValue(result["decomposition"]);
    const spectrum = objectValue(result["spectrum"]);
    const acfValues = Array.isArray(acf["values"]) ? acf["values"].map(numberValue) : [];
    const pacfValues = Array.isArray(pacf["values"]) ? pacf["values"].map(numberValue) : [];
    const trend = Array.isArray(decomposition["trend"]) ? decomposition["trend"].map(numberValue) : [];
    const seasonal = Array.isArray(decomposition["seasonal"]) ? decomposition["seasonal"].map(numberValue) : [];
    const remainder = Array.isArray(decomposition["remainder"]) ? decomposition["remainder"].map(numberValue) : [];
    const frequencies = Array.isArray(spectrum["frequencies"]) ? spectrum["frequencies"].map(numberValue) : [];
    const powers = Array.isArray(spectrum["powers"]) ? spectrum["powers"].map(numberValue) : [];
    figures.push({
      id: "bestofml-timeseries-acf",
      label: "Autocorrelation",
      plotly: { data: [{ type: "bar", x: acfValues.map((_, index) => index), y: acfValues.map((value) => value ?? 0), name: "ACF" }], layout: { title: { text: "Autocorrelation function" }, xaxis: { title: { text: "Lag" } }, yaxis: { title: { text: "Correlation" } } } },
    });
    figures.push({
      id: "bestofml-timeseries-pacf",
      label: "Partial autocorrelation",
      plotly: { data: [{ type: "bar", x: pacfValues.map((_, index) => index), y: pacfValues.map((value) => value ?? 0), name: "PACF" }], layout: { title: { text: "Partial autocorrelation function" }, xaxis: { title: { text: "Lag" } }, yaxis: { title: { text: "Partial correlation" } } } },
    });
    figures.push({
      id: "bestofml-timeseries-decomposition",
      label: "Additive decomposition",
      plotly: { data: [
        { type: "scatter", mode: "lines", name: "Trend", x: trend.map((_, index) => index), y: trend.map((value) => value ?? 0) },
        { type: "scatter", mode: "lines", name: "Seasonal", x: seasonal.map((_, index) => index), y: seasonal.map((value) => value ?? 0) },
        { type: "scatter", mode: "lines", name: "Remainder", x: remainder.map((_, index) => index), y: remainder.map((value) => value ?? 0) },
      ], layout: { title: { text: "Classical additive decomposition" }, xaxis: { title: { text: "Ordered observation" } } } },
    });
    figures.push({
      id: "bestofml-timeseries-spectrum",
      label: "Power spectrum",
      plotly: { data: [{ type: "scatter", mode: "lines", name: "Power", x: frequencies.map((value) => value ?? 0), y: powers.map((value) => value ?? 0) }], layout: { title: { text: "One-sided power spectrum" }, xaxis: { title: { text: "Frequency (cycles / sample)" } }, yaxis: { title: { text: "Power" } } } },
    });
  } else if (kind === "association") {
    const rules = Array.isArray(result["rules"]) ? result["rules"].map(objectValue) : [];
    const top = rules.slice(0, 20);
    figures.push({
      id: "bestofml-association-lift",
      label: "Association rules by lift",
      plotly: {
        data: [{
          type: "bar",
          x: top.map((row) => `${Array.isArray(row["antecedent"]) ? row["antecedent"].join(", ") : ""} → ${Array.isArray(row["consequent"]) ? row["consequent"].join(", ") : ""}`),
          y: top.map((row) => numberValue(row["lift"]) ?? 0),
          name: "Lift",
        }],
        layout: { title: { text: "Top association rules by lift" }, xaxis: { tickangle: -30 }, yaxis: { title: { text: "Lift" } } },
      },
    });
  }
  return figures;
}

export function BestOfMLPanel({
  selected,
  onResult,
}: {
  readonly selected: DatasetView | null;
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const [tool, setTool] = useState<ToolKind>("privacy");
  const [column, setColumn] = useState("");
  const [epsilon, setEpsilon] = useState("1");
  const [privacyBudgetId, setPrivacyBudgetId] = useState("");
  const [privacyBudgetLimit, setPrivacyBudgetLimit] = useState("10");
  const [privacyRequestKey, setPrivacyRequestKey] = useState(() => crypto.randomUUID());
  const [lowerBound, setLowerBound] = useState("0");
  const [upperBound, setUpperBound] = useState("10");
  const [histogramBins, setHistogramBins] = useState("8");
  const [accountantEpsilon, setAccountantEpsilon] = useState("4");
  const [delta, setDelta] = useState("0.00001");
  const [steps, setSteps] = useState("1500");
  const [userColumn, setUserColumn] = useState("");
  const [itemColumn, setItemColumn] = useState("");
  const [ratingColumn, setRatingColumn] = useState("");
  const [method, setMethod] = useState<"user" | "item">("item");
  const [neighbours, setNeighbours] = useState("8");
  const [topN, setTopN] = useState("5");
  const [userId, setUserId] = useState("");
  const [featuresText, setFeaturesText] = useState("");
  const [probes, setProbes] = useState<1 | 2>(2);
  const [k, setK] = useState("5");
  const [queries, setQueries] = useState("30");
  const [target, setTarget] = useState("");
  const [task, setTask] = useState<"classification" | "regression">("classification");
  const [testFraction, setTestFraction] = useState("0.25");
  const [tolerance, setTolerance] = useState("1");
  const [orderBy, setOrderBy] = useState("");
  const [period, setPeriod] = useState("24");
  const [maxLag, setMaxLag] = useState("30");
  const [seriesAlpha, setSeriesAlpha] = useState("0.05");
  const [transactionsText, setTransactionsText] = useState("aspirin, metformin\naspirin, statin\naspirin, metformin, statin\nmetformin\naspirin, metformin");
  const [support, setSupport] = useState("0.3");
  const [confidence, setConfidence] = useState("0.4");
  const [maxLength, setMaxLength] = useState("4");
  const [result, setResult] = useState<BestOfMlResult | null>(null);
  const [resultTool, setResultTool] = useState<ToolKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(selected?.dataset_id ?? null);

  const columns = selected?.columns ?? [];
  const numericColumns = useMemo(
    () => columns.filter((name) => {
      const knownNumeric = selected?.dropped_columns?.includes(name) === false
        ? selected?.feature_names?.includes(name) ?? false
        : false;
      return knownNumeric || name === selected?.target || name.toLowerCase().includes("ic50");
    }),
    [columns, selected],
  );
  const selectedId = selected?.dataset_id ?? null;

  const resetResult = () => {
    setResult(null);
    setResultTool(null);
    setError(null);
    onResult(null);
  };

  const run = async () => {
    if (selected === null) {
      setError("Select a registered dataset in the ML workflow before running this tool.");
      return;
    }
    const datasetId = selected.dataset_id;
    setBusy(true);
    setError(null);
    try {
      let response: BestOfMlResult;
      switch (tool) {
        case "privacy":
          if (!column) throw new Error("Select the numeric column to privatise.");
          if (!privacyBudgetId.trim()) throw new Error("Enter a stable privacy budget ID for this protected cohort.");
          response = await bestOfMlApi.privacy({
            dataset_id: datasetId,
            column,
            budget_id: privacyBudgetId.trim(),
            epsilon_limit: finiteNumber(privacyBudgetLimit, "Total epsilon limit", 0.0001),
            idempotency_key: privacyRequestKey,
            epsilon: finiteNumber(epsilon, "Epsilon", 0.0001),
            lower_bound: finiteNumber(lowerBound, "Lower bound"),
            upper_bound: finiteNumber(upperBound, "Upper bound"),
            histogram_bins: Math.round(finiteNumber(histogramBins, "Histogram bins", 0)),
            accountant_epsilon: finiteNumber(accountantEpsilon, "Accountant epsilon", 0.0001),
            delta: finiteNumber(delta, "Delta", 0.000000001),
            steps: Math.round(finiteNumber(steps, "DP-SGD steps", 1)),
          });
          setPrivacyRequestKey(crypto.randomUUID());
          break;
        case "recommender":
          if (!userColumn || !itemColumn || !ratingColumn) throw new Error("Choose user, item and rating columns.");
          response = await bestOfMlApi.recommender({
            dataset_id: datasetId, user_column: userColumn, item_column: itemColumn, rating_column: ratingColumn,
            method, neighbours: Math.round(finiteNumber(neighbours, "Neighbours", 1)),
            top_n: Math.round(finiteNumber(topN, "Top N", 1)), user_id: userId.trim() || null,
          });
          break;
        case "ann":
          response = await bestOfMlApi.annSearch({
            dataset_id: datasetId, features: splitColumns(featuresText), probes,
            k: Math.round(finiteNumber(k, "k", 1)), n_queries: Math.round(finiteNumber(queries, "Queries", 5)),
          });
          break;
        case "adversarial":
          if (!target) throw new Error("Select a target column.");
          response = await bestOfMlApi.adversarial({
            dataset_id: datasetId, features: splitColumns(featuresText), target, task,
            test_fraction: finiteNumber(testFraction, "Test fraction", 0.11),
            regression_tolerance: finiteNumber(tolerance, "Regression tolerance", 0.000001),
            seed: 42,
          });
          break;
        case "timeseries":
          if (!column) throw new Error("Select a numeric time-series column.");
          response = await bestOfMlApi.timeSeries({
            dataset_id: datasetId, column, order_by: orderBy || null,
            period: Math.round(finiteNumber(period, "Period", 2)),
            max_lag: Math.round(finiteNumber(maxLag, "Maximum lag", 1)),
            changepoint_alpha: finiteNumber(seriesAlpha, "Changepoint alpha", 0.000001),
          });
          break;
        case "association": {
          const transactions = transactionsText.split(/\r?\n/)
            .map((line) => line.split(",").map((item) => item.trim()).filter(Boolean))
            .filter((line) => line.length > 0);
          response = await bestOfMlApi.associationRules({
            transactions,
            min_support: finiteNumber(support, "Minimum support", 0.000001),
            min_confidence: finiteNumber(confidence, "Minimum confidence", 0),
            max_length: Math.round(finiteNumber(maxLength, "Maximum itemset length", 2)),
          });
          break;
        }
      }
      if (selectedIdRef.current !== datasetId) return;
      setResult(response);
      setResultTool(tool);
      const rows = resultRows(response);
      const figures = resultFigures(tool, response);
      onResult({
        title: `Best-of-ML — ${TOOL_LABELS[tool]}`,
        rows,
        figures,
      });
    } catch (caught) {
      setResult(null);
      setResultTool(null);
      onResult(null);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  // Keep the result producer tied to the selected dataset. An outstanding
  // request for a previous selection cannot publish stale results.
  useEffect(() => {
    selectedIdRef.current = selectedId;
    setResult(null);
    setResultTool(null);
    onResult(null);
  }, [selectedId, onResult]);

  const renderFields = () => {
    if (tool === "privacy") {
      return (
        <div className="grid gap-3 md:grid-cols-3">
          <label className={LABEL_CLASS}>Persistent privacy budget ID (same protected cohort)
            <input className={INPUT_CLASS} value={privacyBudgetId} onChange={(event) => setPrivacyBudgetId(event.target.value)} placeholder="study-cohort-01" />
          </label>
          <label className={LABEL_CLASS}>Total epsilon limit (fixed after first release)
            <input className={INPUT_CLASS} inputMode="decimal" value={privacyBudgetLimit} onChange={(event) => setPrivacyBudgetLimit(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Numeric column
            <select className={INPUT_CLASS} value={column} onChange={(event) => setColumn(event.target.value)}>
              <option value="">Select column</option>
              {numericColumns.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className={LABEL_CLASS}>Epsilon (statistics budget)
            <input className={INPUT_CLASS} inputMode="decimal" value={epsilon} onChange={(event) => setEpsilon(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Histogram bins
            <input className={INPUT_CLASS} inputMode="numeric" value={histogramBins} onChange={(event) => setHistogramBins(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Public lower bound
            <input className={INPUT_CLASS} inputMode="decimal" value={lowerBound} onChange={(event) => setLowerBound(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Public upper bound
            <input className={INPUT_CLASS} inputMode="decimal" value={upperBound} onChange={(event) => setUpperBound(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>DP-SGD accountant epsilon
            <input className={INPUT_CLASS} inputMode="decimal" value={accountantEpsilon} onChange={(event) => setAccountantEpsilon(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Delta
            <input className={INPUT_CLASS} inputMode="decimal" value={delta} onChange={(event) => setDelta(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>DP-SGD steps
            <input className={INPUT_CLASS} inputMode="numeric" value={steps} onChange={(event) => setSteps(event.target.value)} />
          </label>
          <p className="md:col-span-3 text-xs text-[var(--color-muted-foreground)]">
            Reuse the same budget ID for the same protected cohort across sessions. The first release creates a persistent local SQLite budget; its epsilon limit cannot be changed later. Failed or interrupted reservations remain charged. The local ledger is not tamper-proof or centrally administered. Public bounds are required. The DP-SGD RDP value is a planning preview, not a trained model.
          </p>
        </div>
      );
    }
    if (tool === "recommender") {
      return (
        <div className="grid gap-3 md:grid-cols-3">
          {([
            ["User identifier", userColumn, setUserColumn],
            ["Item identifier", itemColumn, setItemColumn],
            ["Rating value", ratingColumn, setRatingColumn],
          ] as const).map(([label, value, setter]) => (
            <label key={label} className={LABEL_CLASS}>{label}
              <select className={INPUT_CLASS} value={value} onChange={(event) => setter(event.target.value)}>
                <option value="">Select column</option>
                {columns.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          ))}
          <label className={LABEL_CLASS}>Neighbourhood method
            <select className={INPUT_CLASS} value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
              <option value="item">Item-based</option>
              <option value="user">User-based</option>
            </select>
          </label>
          <label className={LABEL_CLASS}>Neighbours (k)
            <input className={INPUT_CLASS} inputMode="numeric" value={neighbours} onChange={(event) => setNeighbours(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Top N
            <input className={INPUT_CLASS} inputMode="numeric" value={topN} onChange={(event) => setTopN(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>User ID (optional)
            <input className={INPUT_CLASS} value={userId} onChange={(event) => setUserId(event.target.value)} placeholder="Default: first user" />
          </label>
          <p className="md:col-span-3 text-xs text-[var(--color-muted-foreground)]">
            Duplicate user/item records are averaged. Evaluation uses leave-one-out against a popularity baseline; it is descriptive, not evidence that the rankings are validated for a deployment population.
          </p>
        </div>
      );
    }
    if (tool === "ann" || tool === "adversarial") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={LABEL_CLASS + " md:col-span-2"}>Numeric feature columns (comma-separated)
            <input className={INPUT_CLASS} value={featuresText} onChange={(event) => setFeaturesText(event.target.value)} placeholder="descriptor_1, descriptor_2, descriptor_3" />
          </label>
          {tool === "ann" ? (
            <>
              <label className={LABEL_CLASS}>Multi-probe search
                <select className={INPUT_CLASS} value={probes} onChange={(event) => setProbes(event.target.value === "1" ? 1 : 2)}>
                  <option value={1}>1 probe</option>
                  <option value={2}>2 probes</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>k neighbours
                <input className={INPUT_CLASS} inputMode="numeric" value={k} onChange={(event) => setK(event.target.value)} />
              </label>
              <label className={LABEL_CLASS}>Query count
                <input className={INPUT_CLASS} inputMode="numeric" value={queries} onChange={(event) => setQueries(event.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label className={LABEL_CLASS}>Target
                <select className={INPUT_CLASS} value={target} onChange={(event) => setTarget(event.target.value)}>
                  <option value="">Select target</option>
                  {columns.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label className={LABEL_CLASS}>Task
                <select className={INPUT_CLASS} value={task} onChange={(event) => setTask(event.target.value as typeof task)}>
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>Held-out test fraction
                <input className={INPUT_CLASS} inputMode="decimal" value={testFraction} onChange={(event) => setTestFraction(event.target.value)} />
              </label>
              {task === "regression" ? (
                <label className={LABEL_CLASS}>Regression tolerance
                  <input className={INPUT_CLASS} inputMode="decimal" value={tolerance} onChange={(event) => setTolerance(event.target.value)} />
                </label>
              ) : null}
              <p className="md:col-span-2 text-xs text-[var(--color-muted-foreground)]">
                Model fitting uses a training partition only; the sign-pattern attack family is evaluated on held-out rows. This is not a certified worst-case robustness guarantee.
              </p>
            </>
          )}
        </div>
      );
    }
    if (tool === "timeseries") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={LABEL_CLASS}>Numeric series
            <select className={INPUT_CLASS} value={column} onChange={(event) => setColumn(event.target.value)}>
              <option value="">Select series column</option>
              {columns.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className={LABEL_CLASS}>Order by (optional)
            <select className={INPUT_CLASS} value={orderBy} onChange={(event) => setOrderBy(event.target.value)}>
              <option value="">Existing row order</option>
              {columns.filter((name) => name !== column).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className={LABEL_CLASS}>Seasonal period
            <input className={INPUT_CLASS} inputMode="numeric" value={period} onChange={(event) => setPeriod(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Maximum lag
            <input className={INPUT_CLASS} inputMode="numeric" value={maxLag} onChange={(event) => setMaxLag(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Changepoint alpha
            <input className={INPUT_CLASS} inputMode="decimal" value={seriesAlpha} onChange={(event) => setSeriesAlpha(event.target.value)} />
          </label>
          <p className="md:col-span-2 text-xs text-[var(--color-muted-foreground)]">
            Use an explicit time/order column when source rows are not already chronologically ordered. Equal sampling intervals are not inferred.
          </p>
        </div>
      );
    }
    return (
      <div className="grid gap-3">
        <label className={LABEL_CLASS}>Transactions (one comma-separated basket per line)
          <textarea className={INPUT_CLASS + " min-h-32 font-mono"} value={transactionsText} onChange={(event) => setTransactionsText(event.target.value)} />
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          <label className={LABEL_CLASS}>Minimum support
            <input className={INPUT_CLASS} inputMode="decimal" value={support} onChange={(event) => setSupport(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Minimum confidence
            <input className={INPUT_CLASS} inputMode="decimal" value={confidence} onChange={(event) => setConfidence(event.target.value)} />
          </label>
          <label className={LABEL_CLASS}>Maximum itemset length
            <select className={INPUT_CLASS} value={maxLength} onChange={(event) => setMaxLength(event.target.value)}>
              <option value="2">2</option><option value="3">3</option><option value="4">4</option>
            </select>
          </label>
        </div>
      </div>
    );
  };

  const selectedLabel = selected === null
    ? "No dataset selected"
    : `${selected.name} · ${selected.shape[0].toLocaleString()} rows × ${selected.shape[1]} columns`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BrainCircuit aria-hidden className="h-4 w-4" />
          Best-of-ML workbench
        </CardTitle>
        <CardDescription>
          Restore the legacy privacy, recommender, vector search, adversarial, time-series and association-rule capabilities. Each analysis uses the selected registered dataset; synthetic fallbacks are disabled.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
          <Database aria-hidden className="mr-1 inline h-3.5 w-3.5" />
          {selectedLabel}
        </div>
        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Select a registered dataset in the ML workflow to use these tools.
          </p>
        ) : (
          <>
            <label className={LABEL_CLASS}>Capability
              <select
                className={INPUT_CLASS}
                value={tool}
                onChange={(event) => {
                  setTool(event.target.value as ToolKind);
                  resetResult();
                }}
              >
                {Object.entries(TOOL_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </label>
            {renderFields()}
            <Button size="sm" onClick={() => void run()} disabled={busy}>
              {busy ? "Analyzing…" : `Run ${TOOL_LABELS[tool]}`}
            </Button>
          </>
        )}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {result !== null && resultTool === tool ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {TOOL_LABELS[tool]} complete
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              The result table, figures and export controls are available in the ML stage result section.
            </p>
            {typeof result["summary"] === "string" ? (
              <p className="text-sm">{result["summary"]}</p>
            ) : null}
            {typeof result["method_note"] === "string" ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">{result["method_note"]}</p>
            ) : null}
            {typeof result["privacy_notice"] === "string" ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">{result["privacy_notice"]}</p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
