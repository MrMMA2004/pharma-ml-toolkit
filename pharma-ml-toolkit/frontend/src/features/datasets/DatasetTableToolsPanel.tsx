import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Calculator, Play, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  datasetsApi,
  type DatasetView,
  type TableReshapeOperation,
  type TableReshapePreview,
  type TableReshapeRequest,
} from "@/services/datasets/client";

type TableAggregation =
  | "mean"
  | "median"
  | "std"
  | "min"
  | "max"
  | "count"
  | "sum"
  | "nunique";

const AGGREGATION_OPTIONS: readonly TableAggregation[] = [
  "mean", "median", "std", "min", "max", "count", "sum", "nunique",
];

interface DatasetTableToolsPanelProps {
  readonly datasets: readonly DatasetView[];
  readonly selected: DatasetView | null;
  readonly onRegistered: (datasetId: string) => Promise<void> | void;
}

const fieldClass =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const labelClass = "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

function splitList(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function displayCell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/**
 * The migrated legacy Table Tools surface. Every operation calls the
 * backend's validated reshape engine; preview is read-only and dataset
 * registration is an explicit second action with a user-selected target.
 */
export function DatasetTableToolsPanel({
  datasets,
  selected,
  onRegistered,
}: DatasetTableToolsPanelProps) {
  const filterExpressionHelpId = useId();
  const [operation, setOperation] = useState<TableReshapeOperation>("filter");
  const [secondDatasetId, setSecondDatasetId] = useState("");
  const [axis, setAxis] = useState<0 | 1>(0);
  const [frameKeys, setFrameKeys] = useState("");
  const [mergeKey, setMergeKey] = useState("");
  const [mergeHow, setMergeHow] = useState<"inner" | "left" | "outer">("left");
  const [groupBy, setGroupBy] = useState("");
  const [groupValue, setGroupValue] = useState("");
  const [groupAggregations, setGroupAggregations] = useState("mean, std, min, max, count");
  const [pivotIndex, setPivotIndex] = useState("");
  const [pivotColumns, setPivotColumns] = useState("");
  const [pivotValues, setPivotValues] = useState("");
  const [pivotAggregation, setPivotAggregation] = useState<TableAggregation>("mean");
  const [textColumn, setTextColumn] = useState("");
  const [lowercase, setLowercase] = useState(false);
  const [uppercase, setUppercase] = useState(false);
  const [dropMissing, setDropMissing] = useState(false);
  const [timeColumn, setTimeColumn] = useState("");
  const [timeValues, setTimeValues] = useState("");
  const [timeRule, setTimeRule] = useState("1h");
  const [timeAggregation, setTimeAggregation] = useState<TableAggregation>("mean");
  const [rollingWindowSize, setRollingWindowSize] = useState("3");
  const [rollingMinPeriods, setRollingMinPeriods] = useState("1");
  const filterExpressionHelpId = useId();
  const [filterExpression, setFilterExpression] = useState("");
  const filterExpressionHelpId = useId();
  const [preview, setPreview] = useState<TableReshapePreview | null>(null);
  const [previewSignature, setPreviewSignature] = useState("");
  const [target, setTarget] = useState("");
  const [task, setTask] = useState<"" | "classification" | "regression">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const selectedIdRef = useRef(selected?.dataset_id ?? null);

  const columns = selected?.columns ?? [];
  const secondChoices = useMemo(
    () => datasets.filter((entry) => entry.dataset_id !== selected?.dataset_id),
    [datasets, selected?.dataset_id],
  );

  const buildRequest = (action: "preview" | "register"): TableReshapeRequest => {
    const request: Record<string, unknown> = { operation, action };
    if (operation === "combine" || operation === "merge") {
      request["second_dataset_id"] = secondDatasetId || null;
    }
    switch (operation) {
      case "combine": {
        request["axis"] = axis;
        const labels = splitList(frameKeys);
        request["keys"] = labels.length === 2 ? labels : null;
        break;
      }
      case "merge":
        request["on"] = mergeKey || null;
        request["how"] = mergeHow;
        break;
      case "groupby": {
        request["by"] = splitList(groupBy);
        const aggs = splitList(groupAggregations);
        request["aggregations"] =
          groupValue.trim() !== "" && aggs.length > 0
            ? { [groupValue]: aggs }
            : null;
        break;
      }
      case "pivot":
        request["index"] = splitList(pivotIndex);
        request["columns"] = pivotColumns || null;
        request["values"] = pivotValues || null;
        request["aggfunc"] = pivotAggregation;
        break;
      case "clean_strings":
        request["column"] = textColumn || null;
        request["strip"] = true;
        request["collapse_whitespace"] = true;
        request["lowercase"] = lowercase;
        request["uppercase"] = uppercase;
        request["drop_missing"] = dropMissing;
        break;
      case "resample":
        request["time_column"] = timeColumn || null;
        request["value_columns"] = splitList(timeValues);
        request["rule"] = timeRule || null;
        request["aggregation"] = timeAggregation;
        break;
      case "rolling":
        request["time_column"] = timeColumn || null;
        request["value_columns"] = splitList(timeValues);
        request["window"] = Number(rollingWindowSize);
        request["min_periods"] = Number(rollingMinPeriods);
        request["aggregation"] = timeAggregation;
        break;
      case "filter":
        request["expression"] = filterExpression || null;
        break;
    }
    if (action === "register") {
      request["target"] = target || null;
      request["task"] = task || null;
    }
    return request as unknown as TableReshapeRequest;
  };

  const currentSignature = JSON.stringify({ sourceDatasetId: selected?.dataset_id ?? null, request: buildRequest("preview") });
  const canRegister =
    preview !== null &&
    previewSignature === currentSignature &&
    target !== "" &&
    preview.preview.columns.includes(target);

  useEffect(() => {
    selectedIdRef.current = selected?.dataset_id ?? null;
    setPreview(null);
    setPreviewSignature("");
    setTarget("");
    setError(null);
    setNotice(null);
  }, [selected?.dataset_id]);

  const changeOperation = (next: TableReshapeOperation) => {
    setOperation(next);
    setPreview(null);
    setPreviewSignature("");
    setError(null);
    setNotice(null);
  };

  const runPreview = async () => {
    if (selected === null) {
      setError("Select a registered dataset in Inspect before running Table Tools.");
      return;
    }
    if (operation === "filter" && filterExpression.trim().length === 0) {
      setPreview(null);
      setPreviewSignature("");
      setError("Filter requires an expression.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await datasetsApi.reshape(
        selected.dataset_id,
        buildRequest("preview"),
      );
      if (result.mode !== "preview") {
        throw new Error("The Table Tools API returned an unexpected registration response.");
      }
      if (selectedIdRef.current !== selected.dataset_id) {
        return;
      }
      setPreview(result);
      setPreviewSignature(currentSignature);
      setTarget(
        result.suggested_target !== null &&
          result.preview.columns.includes(result.suggested_target)
          ? result.suggested_target
          : "",
      );
      setTask("");
    } catch (caught) {
      setPreview(null);
      setPreviewSignature("");
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const registerResult = async () => {
    if (selected === null || !canRegister) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await datasetsApi.reshape(
        selected.dataset_id,
        buildRequest("register"),
      );
      if (result.mode !== "registered") {
        throw new Error("The Table Tools API did not register the derived dataset.");
      }
      setNotice(
        `Registered ${result.dataset.name} (${result.dataset.shape[0].toLocaleString()} rows × ${result.dataset.shape[1]} columns).`,
      );
      setPreview(null);
      setPreviewSignature("");
      await onRegistered(result.dataset.dataset_id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const renderOperationFields = () => {
    if (operation === "combine") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>
            Second dataset
            <select className={fieldClass} value={secondDatasetId} onChange={(event) => setSecondDatasetId(event.target.value)}>
              <option value="">Select a second dataset</option>
              {secondChoices.map((entry) => <option key={entry.dataset_id} value={entry.dataset_id}>{entry.name} · {entry.shape[0]} rows</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Direction
            <select className={fieldClass} value={axis} onChange={(event) => setAxis(event.target.value === "1" ? 1 : 0)}>
              <option value={0}>Stack rows (append)</option>
              <option value={1}>Side-by-side (equal row counts)</option>
            </select>
          </label>
          <label className={labelClass + " md:col-span-2"}>
            Source labels (optional; exactly two, comma-separated)
            <input className={fieldClass} value={frameKeys} onChange={(event) => setFrameKeys(event.target.value)} placeholder="study_a, study_b" />
          </label>
        </div>
      );
    }
    if (operation === "merge") {
      return (
        <div className="grid gap-3 md:grid-cols-3">
          <label className={labelClass + " md:col-span-2"}>
            Second dataset
            <select className={fieldClass} value={secondDatasetId} onChange={(event) => setSecondDatasetId(event.target.value)}>
              <option value="">Select a second dataset</option>
              {secondChoices.map((entry) => <option key={entry.dataset_id} value={entry.dataset_id}>{entry.name} · {entry.shape[0]} rows</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Shared key
            <select className={fieldClass} value={mergeKey} onChange={(event) => setMergeKey(event.target.value)}>
              <option value="">Select key</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Join type
            <select className={fieldClass} value={mergeHow} onChange={(event) => setMergeHow(event.target.value as typeof mergeHow)}>
              <option value="left">Left · keep source rows</option>
              <option value="inner">Inner · shared rows</option>
              <option value="outer">Outer · keep all rows</option>
            </select>
          </label>
        </div>
      );
    }
    if (operation === "groupby") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>
            Grouping columns
            <input className={fieldClass} value={groupBy} onChange={(event) => setGroupBy(event.target.value)} placeholder="cell_line, treatment" />
          </label>
          <label className={labelClass}>
            Value column (optional; blank summarizes all numeric columns)
            <select className={fieldClass} value={groupValue} onChange={(event) => setGroupValue(event.target.value)}>
              <option value="">All numeric columns</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <label className={labelClass + " md:col-span-2"}>
            Statistics
            <input className={fieldClass} value={groupAggregations} onChange={(event) => setGroupAggregations(event.target.value)} placeholder="mean, std, min, max, count" />
          </label>
        </div>
      );
    }
    if (operation === "pivot") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>
            Row index column(s)
            <input className={fieldClass} value={pivotIndex} onChange={(event) => setPivotIndex(event.target.value)} placeholder="compound, batch" />
          </label>
          <label className={labelClass}>
            Pivot column
            <select className={fieldClass} value={pivotColumns} onChange={(event) => setPivotColumns(event.target.value)}>
              <option value="">Select column</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Values column
            <select className={fieldClass} value={pivotValues} onChange={(event) => setPivotValues(event.target.value)}>
              <option value="">Select values</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Aggregation
            <select className={fieldClass} value={pivotAggregation} onChange={(event) => setPivotAggregation(event.target.value as TableAggregation)}>
              {AGGREGATION_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
      );
    }
    if (operation === "clean_strings") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>
            Text column
            <select className={fieldClass} value={textColumn} onChange={(event) => setTextColumn(event.target.value)}>
              <option value="">Select column</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={lowercase} onChange={(event) => { setLowercase(event.target.checked); if (event.target.checked) setUppercase(false); }} /> Lowercase</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={uppercase} onChange={(event) => { setUppercase(event.target.checked); if (event.target.checked) setLowercase(false); }} /> Uppercase</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={dropMissing} onChange={(event) => setDropMissing(event.target.checked)} /> Drop missing rows</label>
          </div>
        </div>
      );
    }
    if (operation === "resample" || operation === "rolling") {
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>
            Time column
            <select className={fieldClass} value={timeColumn} onChange={(event) => setTimeColumn(event.target.value)}>
              <option value="">Select time column</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Numeric value columns (comma-separated)
            <input className={fieldClass} value={timeValues} onChange={(event) => setTimeValues(event.target.value)} placeholder="concentration, response" />
          </label>
          {operation === "resample" ? (
            <label className={labelClass}>
              Frequency
              <input className={fieldClass} value={timeRule} onChange={(event) => setTimeRule(event.target.value)} placeholder="1h, 1D, 15min" />
            </label>
          ) : (
            <label className={labelClass}>
              Window size (observations)
              <input className={fieldClass} inputMode="numeric" value={rollingWindowSize} onChange={(event) => setRollingWindowSize(event.target.value)} />
            </label>
          )}
          {operation === "rolling" ? (
            <label className={labelClass}>
              Minimum periods
              <input className={fieldClass} inputMode="numeric" value={rollingMinPeriods} onChange={(event) => setRollingMinPeriods(event.target.value)} />
            </label>
          ) : null}
          <label className={labelClass}>
            Aggregation
            <select className={fieldClass} value={timeAggregation} onChange={(event) => setTimeAggregation(event.target.value as TableAggregation)}>
              {AGGREGATION_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
      );
    }
    return (
<<<<<<< HEAD
<<<<<<< HEAD
=======
>>>>>>> origin/fix/part36-ci-nested-parser-and-api-types-2026-12-30
      <div className={labelClass}>
        <label>
          Safe filter expression
          <textarea
            className={fieldClass + " min-h-24 font-mono"}
            value={filterExpression}
            onChange={(event) => setFilterExpression(event.target.value)}
            placeholder={"pIC50 >= 6 and batch in ['b1', 'b2']"}
            aria-describedby={filterExpressionHelpId}
          />
        </label>
<<<<<<< HEAD
        <span id={filterExpressionHelpId} className="mt-1 block text-xs font-normal text-[var(--color-muted-foreground)]">
=======
      <label className={labelClass}>
        Safe filter expression
        <textarea
          aria-label="Safe filter expression"
          aria-describedby={filterExpressionHelpId}
          className={fieldClass + " min-h-24 font-mono"}
          value={filterExpression}
          onChange={(event) => setFilterExpression(event.target.value)}
          placeholder={"pIC50 >= 6 and batch in ['b1', 'b2']"}
        />
        <span id={filterExpressionHelpId} className="mt-1 block font-normal">
>>>>>>> origin/feat/windows-md-gromacs-multiligand-import-2026-12-30
=======
        <span id={filterExpressionHelpId} className="mt-1 block font-normal">
>>>>>>> origin/fix/part36-ci-nested-parser-and-api-types-2026-12-30
          Supports column comparisons, in-lists, and/or/not, parentheses, and backticks around column names with spaces. Function calls and arbitrary Python are rejected.
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calculator aria-hidden className="h-4 w-4" />
            Table Tools
          </CardTitle>
          <CardDescription>
            Combine, merge, summarize, pivot, clean text, resample, smooth, or safely filter registered datasets. The source record is never modified.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {selected === null ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              Select a registered dataset in Inspect before running Table Tools.
            </p>
          ) : (
            <>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
                Source: <strong className="text-[var(--color-foreground)]">{selected.name}</strong> · {selected.shape[0].toLocaleString()} rows × {selected.shape[1]} columns · target {selected.target ?? "not set"}
              </div>
              <label className={labelClass}>
                Operation
                <select
                  className={fieldClass}
                  value={operation}
                  onChange={(event) => changeOperation(event.target.value as TableReshapeOperation)}
                >
                  <option value="combine">Combine · stack or align two tables</option>
                  <option value="merge">Merge · key-based join</option>
                  <option value="groupby">GroupBy · aggregate statistics</option>
                  <option value="pivot">Pivot · long to wide</option>
                  <option value="clean_strings">Clean text · normalize string values</option>
                  <option value="resample">Resample · time-series aggregation</option>
                  <option value="rolling">Rolling · moving-window statistics</option>
                  <option value="filter">Filter · safe row expression</option>
                </select>
              </label>
              {renderOperationFields()}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => void runPreview()} disabled={busy}>
                  <Play aria-hidden className="h-3.5 w-3.5" />
                  {busy ? "Running…" : "Preview result"}
                </Button>
                {preview !== null ? (
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    Preview is read-only; registration creates a new derived dataset.
                  </span>
                ) : null}
              </div>
            </>
          )}
          {error !== null ? (
            <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
              {error}
            </div>
          ) : null}
          {notice !== null ? (
            <div role="status" className="rounded-md border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-foreground)]">
              {notice} Open the Export stage to download the registered dataset.
            </div>
          ) : null}
        </CardContent>
      </Card>

      {preview !== null ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Result preview</CardTitle>
            <CardDescription>
              <span>{preview.report.summary}</span> · {preview.preview.returned.toLocaleString()} of {preview.preview.n_rows.toLocaleString()} result rows shown
              {preview.preview.truncated ? " (preview truncated)" : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
              <table className="min-w-full text-xs">
                <thead className="bg-[var(--color-muted)]/40">
                  <tr>
                    {preview.preview.columns.map((column) => (
                      <th key={column} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.preview.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-t border-[var(--color-border)]">
                      {preview.preview.columns.map((column, columnIndex) => (
                        <td key={column} className="max-w-64 whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          <span className="block truncate">{displayCell(row[columnIndex])}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto] md:items-end">
              <label className={labelClass}>
                Target column for the derived dataset
                <select className={fieldClass} value={target} onChange={(event) => setTarget(event.target.value)}>
                  <option value="">Choose target explicitly</option>
                  {preview.preview.columns.map((column) => <option key={column} value={column}>{column}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                Task
                <select className={fieldClass} value={task} onChange={(event) => setTask(event.target.value as typeof task)}>
                  <option value="">Automatic inference</option>
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                </select>
              </label>
              <Button size="sm" onClick={() => void registerResult()} disabled={busy || !canRegister}>
                <Save aria-hidden className="h-3.5 w-3.5" />
                {busy ? "Registering…" : "Register derived dataset"}
              </Button>
            </div>
            {previewSignature !== currentSignature ? (
              <p className="text-xs text-[var(--color-destructive)]">
                Settings changed after this preview. Run Preview result again before registering.
              </p>
            ) : null}
            {preview.report.detail !== "" ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">{preview.report.detail}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
