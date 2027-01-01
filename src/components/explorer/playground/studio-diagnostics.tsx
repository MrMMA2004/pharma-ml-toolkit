"use client";

import { useState } from "react";
import {
  BadgeCheck,
  Download,
  FileJson,
  FlaskConical,
  Gauge,
  Loader2,
  RefreshCcw,
  TriangleAlert,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadText, postStudio } from "@/lib/studio-bridge";

function makeRegressionCsv(): string {
  const lines = ["id,x1,x2,y,group"];
  for (let i = 0; i < 36; i++) {
    const x1 = (i % 12) / 11;
    const x2 = Math.floor(i / 12) / 2;
    const y = 1.2 * x1 - 0.4 * x2 + ((i * 7) % 5) / 100;
    lines.push(`r${i},${x1.toFixed(3)},${x2.toFixed(3)},${y.toFixed(4)},g${i % 4}`);
  }
  return lines.join("\n");
}

function makeClassificationCsv(): string {
  const lines = ["id,x1,x2,label,group"];
  for (let i = 0; i < 40; i++) {
    const x1 = (i % 20) / 19;
    const x2 = Math.floor(i / 20);
    const label = i % 2 === 0 ? "active" : "inactive";
    lines.push(`c${i},${x1.toFixed(3)},${x2.toFixed(3)},${label},g${i % 4}`);
  }
  return lines.join("\n");
}

function makePartitionCsv(prefix: string, count: number, offset: number): string {
  const lines = ["id,x1,x2,y"];
  for (let i = 0; i < count; i++) {
    const x1 = (i + offset) / 20;
    const x2 = ((i * 3) % 7) / 7;
    const y = 1.4 * x1 + 0.3 * x2;
    lines.push(`${prefix}${i},${x1.toFixed(3)},${x2.toFixed(3)},${y.toFixed(4)}`);
  }
  return lines.join("\n");
}

function makeClassificationPartition(prefix: string, count: number, offset: number): string {
  const lines = ["id,x1,x2,label"];
  for (let i = 0; i < count; i++) {
    const x1 = (i + offset) / 20;
    const x2 = ((i * 3) % 7) / 7;
    const label = (i + offset) % 2 === 0 ? "active" : "inactive";
    lines.push(`${prefix}${i},${x1.toFixed(3)},${x2.toFixed(3)},${label}`);
  }
  return lines.join("\n");
}

const REG_CSV = makeRegressionCsv();
const CLS_CSV = makeClassificationCsv();
const UNC_REG = {
  train: makePartitionCsv("tr", 24, 0),
  calibration: makePartitionCsv("ca", 12, 24),
  test: makePartitionCsv("te", 12, 36),
};
const UNC_CLS = {
  train: makeClassificationPartition("tr", 24, 0),
  calibration: makeClassificationPartition("ca", 12, 24),
  test: makeClassificationPartition("te", 12, 36),
};
const SAMPLE_MANIFEST_CSV = ["id,ic50_nM,split", "1,250, train", "2,1250,train", "3,80,test", "4,600,test"].join("\n");

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(4);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.map((v) => displayValue(v)).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function ErrorBox({ title, message }: { title: string; message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <TriangleAlert className="size-4" aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate font-mono text-sm font-semibold tabular-nums" title={value}>{value}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nested validation                                                   */
/* ------------------------------------------------------------------ */

function ValidationCard() {
  const [task, setTask] = useState<"regression" | "classification">("regression");
  const [csv, setCsv] = useState(REG_CSV);
  const [features, setFeatures] = useState("x1,x2");
  const [target, setTarget] = useState("y");
  const [group, setGroup] = useState("");
  const [outerFolds, setOuterFolds] = useState("3");
  const [innerFolds, setInnerFolds] = useState("2");
  const [seed, setSeed] = useState("42");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  function changeTask(next: "regression" | "classification") {
    setTask(next);
    setCsv(next === "classification" ? CLS_CSV : REG_CSV);
    setFeatures("x1,x2");
    setTarget(next === "classification" ? "label" : "y");
    setResult(null);
    setError(null);
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<Record<string, unknown>>({
        action: "validation",
        task,
        csv,
        features: features.split(/[,\s]+/).map((v) => v.trim()).filter(Boolean),
        target: target.trim(),
        group: group.trim() || undefined,
        outerFolds: Number.parseInt(outerFolds, 10),
        innerFolds: Number.parseInt(innerFolds, 10),
        seed: Number.parseInt(seed, 10),
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const folds = Array.isArray(result?.folds)
    ? (result.folds as Array<Record<string, unknown>>)
    : [];
  const foldColumns = folds[0] ? Object.keys(folds[0]) : [];
  const meanKey = result
    ? Object.keys(result).find((key) => key.startsWith("mean_"))
    : undefined;
  const scoreKey = task === "classification" ? "balanced_accuracy" : "mae";
  const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          Nested validation
        </CardTitle>
        <CardDescription>
          Nested CV for a fixed tuning procedure (ridge α grid or logistic C grid), with
          preprocessing inside every fold. Add a group column for disjoint leakage-unit
          folds; row folds alone do not prevent related-compound leakage.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
          <div className="space-y-1">
            <Label htmlFor="val-csv" className="text-xs">Dataset CSV</Label>
            <Textarea
              id="val-csv"
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              className="min-h-32 font-mono text-[11px]"
              spellCheck={false}
            />
          </div>
          <div className="grid grid-cols-2 content-start gap-2">
            <div className="space-y-1">
              <Label htmlFor="val-task" className="text-xs">Task</Label>
              <select id="val-task" value={task} onChange={(e) => changeTask(e.target.value as "regression" | "classification")} className={field}>
                <option value="regression">Regression (ridge)</option>
                <option value="classification">Classification (logistic)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-group" className="text-xs">Group column (optional)</Label>
              <Input id="val-group" value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 font-mono text-xs" placeholder="e.g. group" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-features" className="text-xs">Features (comma separated)</Label>
              <Input id="val-features" value={features} onChange={(e) => setFeatures(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-target" className="text-xs">Target column</Label>
              <Input id="val-target" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-outer" className="text-xs">Outer folds</Label>
              <Input id="val-outer" value={outerFolds} onChange={(e) => setOuterFolds(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-inner" className="text-xs">Inner folds</Label>
              <Input id="val-inner" value={innerFolds} onChange={(e) => setInnerFolds(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="val-seed" className="text-xs">Seed</Label>
              <Input id="val-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
          </div>
        </div>
        <Button onClick={run} disabled={busy} className="h-9 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FlaskConical className="size-4" aria-hidden />}
          Run nested validation
        </Button>
        <ErrorBox title="Nested validation failed" message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="model" value={String(result.model ?? task)} />
              <Stat label={meanKey ?? "mean score"} value={meanKey ? displayValue(result[meanKey]) : "—"} />
              <Stat label="outer / inner folds" value={`${String(result.outer_folds ?? outerFolds)} / ${String(result.inner_folds ?? innerFolds)}`} />
              <Stat label="task" value={String(result.task ?? task)} />
            </div>
            {folds.length > 0 ? (
              <div className="overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/95">
                    <tr className="border-b text-left">
                      {foldColumns.map((col) => <th key={col} className="px-2 py-1 font-medium">{col}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {folds.map((fold, i) => (
                      <tr key={i} className="border-b last:border-0">
                        {foldColumns.map((col) => {
                          const value = fold[col];
                          const num = typeof value === "number" && col === scoreKey ? value.toFixed(4) : displayValue(value);
                          return <td key={col} className="whitespace-nowrap px-2 py-1 font-mono tabular-nums">{num}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {typeof result.limitations === "string" ? (
              <p className="text-[11px] text-muted-foreground">{result.limitations}</p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Held-out uncertainty                                                */
/* ------------------------------------------------------------------ */

function UncertaintyCard() {
  const [task, setTask] = useState<"regression" | "classification">("regression");
  const [trainCsv, setTrainCsv] = useState(UNC_REG.train);
  const [calibrationCsv, setCalibrationCsv] = useState(UNC_REG.calibration);
  const [testCsv, setTestCsv] = useState(UNC_REG.test);
  const [features, setFeatures] = useState("x1,x2");
  const [target, setTarget] = useState("y");
  const [key, setKey] = useState("id");
  const [group, setGroup] = useState("");
  const [alpha, setAlpha] = useState("0.1");
  const [diagnostics, setDiagnostics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  function changeTask(next: "regression" | "classification") {
    setTask(next);
    const src = next === "classification" ? UNC_CLS : UNC_REG;
    setTrainCsv(src.train);
    setCalibrationCsv(src.calibration);
    setTestCsv(src.test);
    setFeatures("x1,x2");
    setTarget(next === "classification" ? "label" : "y");
    setResult(null);
    setError(null);
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<Record<string, unknown>>({
        action: "uncertainty",
        task,
        trainCsv,
        calibrationCsv,
        testCsv,
        features: features.split(/[,\s]+/).map((v) => v.trim()).filter(Boolean),
        target: target.trim(),
        key: key.trim(),
        group: group.trim() || undefined,
        alpha: Number.parseFloat(alpha),
        diagnostics,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";
  const provenance = asRecord(result?.provenance);
  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gauge className="size-4 shrink-0" aria-hidden />
          Held-out uncertainty
        </CardTitle>
        <CardDescription>
          Fit on train only, calibrate split-conformal quantiles on a separate
          calibration file, then evaluate empirical coverage on an independent test
          partition. Exact key overlap is refused; marginal coverage assumes
          exchangeability and is not a subgroup guarantee.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 lg:grid-cols-3 [&>*]:min-w-0">
          {([
            ["unc-train", "Train CSV", trainCsv, setTrainCsv],
            ["unc-cal", "Calibration CSV", calibrationCsv, setCalibrationCsv],
            ["unc-test", "Test CSV", testCsv, setTestCsv],
          ] as const).map(([id, label, value, setter]) => (
            <div key={id} className="space-y-1">
              <Label htmlFor={id} className="text-xs">{label}</Label>
              <Textarea
                id={id}
                value={value}
                onChange={(e) => setter(e.target.value)}
                className="min-h-24 font-mono text-[10px]"
                spellCheck={false}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1">
            <Label htmlFor="unc-task" className="text-xs">Task</Label>
            <select id="unc-task" value={task} onChange={(e) => changeTask(e.target.value as "regression" | "classification")} className={field}>
              <option value="regression">Regression</option>
              <option value="classification">Classification</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="unc-features" className="text-xs">Features</Label>
            <Input id="unc-features" value={features} onChange={(e) => setFeatures(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="unc-target" className="text-xs">Target</Label>
            <Input id="unc-target" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="unc-key" className="text-xs">Leakage-unit key</Label>
            <Input id="unc-key" value={key} onChange={(e) => setKey(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="unc-group" className="text-xs">Subgroup (optional)</Label>
            <Input id="unc-group" value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="unc-alpha" className="text-xs">Alpha</Label>
            <Input id="unc-alpha" value={alpha} onChange={(e) => setAlpha(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Gauge className="size-4" aria-hidden />}
            Evaluate partitions
          </Button>
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={diagnostics} onChange={(e) => setDiagnostics(e.target.checked)} className="size-4 accent-primary" />
            Include kNN distance / probability diagnostics
          </label>
          <span className="text-[11px] text-muted-foreground">IDs must be disjoint across the three files.</span>
        </div>
        <ErrorBox title="Uncertainty evaluation failed" message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="model" value={String(result.model ?? "—")} />
              <Stat label="coverage" value={displayValue(result.coverage)} />
              <Stat
                label={task === "classification" ? "mean set size" : "mean width"}
                value={displayValue(task === "classification" ? result.mean_set_size : result.mean_width)}
              />
              <Stat label="n train / cal / test" value={`${displayValue(result.n_train)} / ${displayValue(result.n_calibration)} / ${displayValue(result.n_test)}`} />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <Stat label="alpha" value={displayValue(result.alpha)} />
              <Stat label="radius / n empty sets" value={task === "classification" ? displayValue(result.n_empty_sets) : displayValue(result.radius)} />
              <Stat label="n covered" value={displayValue(result.n_covered)} />
            </div>
            {typeof result.limitations === "string" ? (
              <p className="text-[11px] text-muted-foreground">{result.limitations}</p>
            ) : null}
            {provenance ? (
              <details className="rounded-md border bg-muted/30 p-2 text-xs">
                <summary className="cursor-pointer font-medium">Provenance</summary>
                <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                  {JSON.stringify(provenance, null, 2)}
                </pre>
              </details>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Reproducibility environment                                         */
/* ------------------------------------------------------------------ */

function EnvironmentCard() {
  const [seed, setSeed] = useState("42");
  const [configText, setConfigText] = useState('{"model": "ridge", "alpha": 1.0, "features": ["x1", "x2"]}');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      let config: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(configText || "{}");
        const record = asRecord(parsed);
        if (!record) throw new Error("config must be a JSON object");
        config = record;
      } catch (err) {
        throw new Error(`Config JSON is invalid: ${errText(err)}`);
      }
      const data = await postStudio<Record<string, unknown>>({
        action: "environment",
        seed: Number.parseInt(seed, 10),
        config,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const packages = asRecord(result?.packages);
  const gpu = asRecord(result?.gpu);
  const python = asRecord(result?.python);
  const platform = asRecord(result?.platform);
  const snapshot = asRecord(result?.snapshot);

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BadgeCheck className="size-4 shrink-0" aria-hidden />
          Reproducibility environment
        </CardTitle>
        <CardDescription>
          Read-only environment card from the toolkit: app version, Python, OS, CPU,
          GPU capability, pinned packages, numeric thread settings, seed and the
          canonical SHA-256 hash of the declared config. No secrets or hostnames.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-[7rem_1fr] [&>*]:min-w-0">
          <div className="space-y-1">
            <Label htmlFor="env-seed" className="text-xs">Seed</Label>
            <Input id="env-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="env-config" className="text-xs">Declared config JSON (hashed)</Label>
            <Input id="env-config" value={configText} onChange={(e) => setConfigText(e.target.value)} className="h-9 font-mono text-xs" spellCheck={false} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCcw className="size-4" aria-hidden />}
            Collect environment card
          </Button>
          {result ? (
            <Button
              variant="outline"
              onClick={() => downloadText("pharmaml-environment.json", JSON.stringify(result, null, 2), "application/json")}
              className="h-9 gap-1.5"
            >
              <Download className="size-4" aria-hidden />
              Download JSON
            </Button>
          ) : null}
        </div>
        <ErrorBox title="Environment snapshot failed" message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="app version" value={String(result.app_version ?? "—")} />
              <Stat label="python" value={python ? `${String(python.version ?? "—")} (${String(python.implementation ?? "—")})` : "—"} />
              <Stat label="platform" value={platform ? `${String(platform.system ?? "")} ${String(platform.machine ?? "")}` : "—"} />
              <Stat label="seed / CPU count" value={`${String(result.seed ?? "—")} / ${displayValue(asRecord(result.cpu)?.count)}`} />
            </div>
            <div className="rounded-md border bg-muted/30 p-2 text-xs">
              <p className="font-medium">Config hash</p>
              <p className="break-all font-mono text-[11px]">{String(result.config_hash ?? "—")}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                GPU available: {gpu ? displayValue(gpu.available) : "—"}
                {gpu?.note ? ` · ${String(gpu.note)}` : ""}
                {" · "}collected {String(result.collected_at ?? "—")}
              </p>
            </div>
            {packages ? (
              <div className="max-h-44 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/95">
                    <tr className="border-b text-left">
                      <th className="px-2 py-1 font-medium">package</th>
                      <th className="px-2 py-1 font-medium">version</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(packages).map(([name, version]) => (
                      <tr key={name} className="border-b last:border-0">
                        <td className="px-2 py-1 font-mono">{name}</td>
                        <td className="px-2 py-1 font-mono text-muted-foreground">{displayValue(version)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {snapshot ? (
              <details className="rounded-md border bg-muted/30 p-2 text-xs">
                <summary className="cursor-pointer font-medium">Raw environment snapshot</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                  {JSON.stringify(snapshot, null, 2)}
                </pre>
              </details>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Declared manifest build & compare                                   */
/* ------------------------------------------------------------------ */

function ManifestCard() {
  const [csv, setCsv] = useState(SAMPLE_MANIFEST_CSV);
  const [splitStrategy, setSplitStrategy] = useState("random stratified 80/20");
  const [paramsText, setParamsText] = useState('{"model": "ridge", "target": "ic50_nM", "seed": "42"}');
  const [built, setBuilt] = useState("");
  const [firstText, setFirstText] = useState("");
  const [secondText, setSecondText] = useState("");
  const [busy, setBusy] = useState<"build" | "compare" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<Record<string, unknown> | null>(null);

  async function build() {
    setBusy("build");
    setError(null);
    try {
      let params: Record<string, string> = {};
      try {
        const parsed: unknown = JSON.parse(paramsText || "{}");
        const record = asRecord(parsed);
        if (!record) throw new Error("parameters must be a JSON object");
        for (const [key, value] of Object.entries(record)) {
          params[key] = String(value);
        }
      } catch (err) {
        throw new Error(`Parameters JSON is invalid: ${errText(err)}`);
      }
      const data = await postStudio<{ manifest: Record<string, unknown> }>({
        action: "manifest",
        mode: "build",
        csv,
        splitStrategy,
        parameters: params,
      });
      setBuilt(JSON.stringify(data.manifest, null, 2));
      setComparison(null);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(null);
    }
  }

  async function compare() {
    setBusy("compare");
    setError(null);
    try {
      const data = await postStudio<Record<string, unknown>>({
        action: "manifest",
        mode: "compare",
        first: firstText,
        second: secondText,
      });
      setComparison(data);
    } catch (err) {
      setComparison(null);
      setError(errText(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileJson className="size-4 shrink-0" aria-hidden />
          Declared manifest compare
        </CardTitle>
        <CardDescription>
          Build an experiment manifest (dataset byte fingerprint + declared parameters
          + split strategy + environment) and compare two manifests field by field.
          Declared metadata is not proof of what was trained or evaluated.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="manifest-csv" className="text-xs">Dataset CSV to fingerprint</Label>
          <Textarea
            id="manifest-csv"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="min-h-20 font-mono text-[11px]"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="manifest-split" className="text-xs">Split strategy</Label>
            <Input id="manifest-split" value={splitStrategy} onChange={(e) => setSplitStrategy(e.target.value)} className="h-9 text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="manifest-params" className="text-xs">Declared parameters (JSON object)</Label>
            <Input id="manifest-params" value={paramsText} onChange={(e) => setParamsText(e.target.value)} className="h-9 font-mono text-xs" spellCheck={false} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={build} disabled={busy !== null} className="h-9 gap-2">
            {busy === "build" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileJson className="size-4" aria-hidden />}
            Build manifest
          </Button>
          {built ? (
            <>
              <Button variant="outline" onClick={() => setFirstText(built)} className="h-9 text-xs">
                Use built manifest as first
              </Button>
              <Button
                variant="outline"
                onClick={() => downloadText("pharmaml-experiment-manifest.json", built, "application/json")}
                className="h-9 gap-1.5 text-xs"
              >
                <Download className="size-3.5" aria-hidden />
                Download manifest
              </Button>
            </>
          ) : null}
        </div>
        {built ? (
          <Textarea
            value={built}
            readOnly
            className="max-h-40 font-mono text-[10px]"
            aria-label="Built experiment manifest JSON"
          />
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2 [&>*]:min-w-0">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="manifest-first" className="text-xs">First manifest JSON</Label>
            <Textarea
              id="manifest-first"
              value={firstText}
              onChange={(e) => setFirstText(e.target.value)}
              className="min-h-28 min-w-0 font-mono text-[10px]"
              placeholder='{"schema": "pharmaml-experiment-manifest/1", ...}'
              spellCheck={false}
            />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="manifest-second" className="text-xs">Second manifest JSON</Label>
            <Textarea
              id="manifest-second"
              value={secondText}
              onChange={(e) => setSecondText(e.target.value)}
              className="min-h-28 min-w-0 font-mono text-[10px]"
              placeholder='{"schema": "pharmaml-experiment-manifest/1", ...}'
              spellCheck={false}
            />
          </div>
        </div>
        <Button onClick={compare} disabled={busy !== null} variant="outline" className="h-9 gap-2">
          {busy === "compare" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <BadgeCheck className="size-4" aria-hidden />}
          Compare manifests
        </Button>
        <ErrorBox title="Manifest request failed" message={error} />
        {comparison ? (
          <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-xs">
            <div className="flex flex-wrap gap-2">
              {Object.entries(comparison)
                .filter(([, value]) => typeof value === "boolean")
                .map(([key, value]) => (
                  <span
                    key={key}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[11px] ${
                      value ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {key}: {String(value)}
                  </span>
                ))}
            </div>
            {typeof comparison.notice === "string" ? (
              <p className="text-[11px] text-muted-foreground">{comparison.notice}</p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function StudioDiagnostics() {
  return (
    <div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
      <ValidationCard />
      <UncertaintyCard />
      <EnvironmentCard />
      <ManifestCard />
    </div>
  );
}
