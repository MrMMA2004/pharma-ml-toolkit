"use client";

import { useMemo, useState } from "react";
import { Brain, Download, Loader2, TriangleAlert } from "lucide-react";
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

function makeSampleCsv(): string {
  const lines = ["x1,x2,x3,y"];
  for (let i = 0; i < 40; i++) {
    const x1 = (i % 10) / 10;
    const x2 = Math.floor(i / 10) / 4;
    const x3 = Math.sin(i * 0.7) * 0.5 + 0.5;
    const noise = ((i * 13) % 7) / 50 - 0.06;
    const y = 1.5 * x1 - 0.8 * x2 + 0.6 * x3 + noise;
    lines.push(`${x1.toFixed(3)},${x2.toFixed(3)},${x3.toFixed(3)},${y.toFixed(4)}`);
  }
  return lines.join("\n");
}

function makeClassificationSampleCsv(): string {
  const lines = ["x1,x2,x3,label"];
  for (let i = 0; i < 40; i++) {
    const x1 = (i % 10) / 10;
    const x2 = Math.floor(i / 10) / 4;
    const x3 = Math.sin(i * 0.7) * 0.5 + 0.5;
    const margin = x1 + 0.6 * x3 - x2 - 0.5;
    const label = margin > 0 ? "active" : "inactive";
    lines.push(`${x1.toFixed(3)},${x2.toFixed(3)},${x3.toFixed(3)},${label}`);
  }
  return lines.join("\n");
}

const SAMPLE_DL_CSV = makeSampleCsv();
const SAMPLE_DL_CLASS_CSV = makeClassificationSampleCsv();

interface DlHistoryPoint {
  epoch: number;
  train_loss: number | null;
  val_loss: number | null;
}

interface DlResponse {
  task: "regression" | "classification";
  engine: string;
  torchAvailable: boolean;
  model: string;
  hiddenLayers: number[];
  features: string[];
  target: string;
  nTotal: number;
  nTrain: number;
  nTest: number;
  epochsRun: number;
  bestEpoch: number | null;
  history: DlHistoryPoint[];
  metrics: Record<string, unknown>;
  predictions: Array<{ actual: unknown; predicted: unknown; probability?: number }>;
  elapsedSeconds: number;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function metricEntries(metrics: Record<string, unknown>): Array<[string, string]> {
  return Object.entries(metrics).map(([key, value]) => {
    if (Array.isArray(value)) return [key, value.map(String).join(", ")];
    if (typeof value === "number") return [key, Number.isInteger(value) ? String(value) : value.toFixed(4)];
    return [key, String(value)];
  });
}

function LossChart({ history }: { history: DlHistoryPoint[] }) {
  const geometry = useMemo(() => {
    if (history.length === 0) return null;
    const losses: number[] = [];
    for (const point of history) {
      if (typeof point.train_loss === "number" && Number.isFinite(point.train_loss)) losses.push(point.train_loss);
      if (typeof point.val_loss === "number" && Number.isFinite(point.val_loss)) losses.push(point.val_loss);
    }
    if (losses.length === 0) return null;
    const maxLoss = Math.max(...losses, 1e-9);
    const minLoss = Math.min(...losses, 0);
    const span = Math.max(maxLoss - minLoss, 1e-9);
    const x = (index: number) => 28 + (history.length <= 1 ? 0 : (index / (history.length - 1)) * 280);
    const y = (value: number) => 104 - ((value - minLoss) / span) * 86;
    const line = (key: "train_loss" | "val_loss") =>
      history
        .map((point, i) => ({ v: point[key], x: x(i) }))
        .filter((p): p is { v: number; x: number } => typeof p.v === "number" && Number.isFinite(p.v))
        .map((p) => `${p.x.toFixed(1)},${y(p.v).toFixed(1)}`)
        .join(" ");
    return {
      train: line("train_loss"),
      val: line("val_loss"),
      min: minLoss,
      max: maxLoss,
      labels: [history[0]?.epoch, history[history.length - 1]?.epoch],
    };
  }, [history]);

  if (!geometry) return <p className="text-xs text-muted-foreground">No epoch history returned.</p>;
  return (
    <div className="rounded-md border bg-background p-2">
      <svg viewBox="0 0 320 120" role="img" aria-label="Training and validation loss by epoch" className="h-36 w-full">
        <line x1="28" y1="104" x2="308" y2="104" className="stroke-border" strokeWidth="1" />
        <line x1="28" y1="18" x2="28" y2="104" className="stroke-border" strokeWidth="1" />
        {geometry.val ? (
          <polyline points={geometry.val} fill="none" className="stroke-amber-500" strokeWidth="1.8" />
        ) : null}
        {geometry.train ? (
          <polyline points={geometry.train} fill="none" className="stroke-primary" strokeWidth="1.8" />
        ) : null}
        <text x="30" y="14" fontSize="8" className="fill-muted-foreground">{geometry.max.toPrecision(3)}</text>
        <text x="30" y="112" fontSize="8" className="fill-muted-foreground">{geometry.min.toPrecision(3)}</text>
        <text x="28" y="118" fontSize="8" className="fill-muted-foreground">epoch {geometry.labels[0]}</text>
        <text x="308" y="118" fontSize="8" textAnchor="end" className="fill-muted-foreground">epoch {geometry.labels[1]}</text>
      </svg>
      <div className="flex gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-primary" /> train loss</span>
        <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-amber-500" /> validation loss</span>
      </div>
    </div>
  );
}

export function DeepLearningCard() {
  const [task, setTask] = useState<"regression" | "classification">("regression");
  const [model, setModel] = useState<"mlp" | "residual">("mlp");
  const [csv, setCsv] = useState(SAMPLE_DL_CSV);
  const [features, setFeatures] = useState("x1,x2,x3");
  const [target, setTarget] = useState("y");
  const [hiddenLayers, setHiddenLayers] = useState("32,16");
  const [activation, setActivation] = useState("relu");
  const [optimizer, setOptimizer] = useState("adam");
  const [learningRate, setLearningRate] = useState("0.02");
  const [weightDecay, setWeightDecay] = useState("0.0001");
  const [dropout, setDropout] = useState("0.05");
  const [batchSize, setBatchSize] = useState("16");
  const [epochs, setEpochs] = useState("60");
  const [patience, setPatience] = useState("12");
  const [valSplit, setValSplit] = useState("0.15");
  const [testSize, setTestSize] = useState("0.2");
  const [seed, setSeed] = useState("42");
  const [batchnorm, setBatchnorm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DlResponse | null>(null);

  function changeTask(next: "regression" | "classification") {
    setTask(next);
    if (next === "classification") {
      if (csv === SAMPLE_DL_CSV) setCsv(SAMPLE_DL_CLASS_CSV);
      if (target === "y") setTarget("label");
    } else {
      if (csv === SAMPLE_DL_CLASS_CSV) setCsv(SAMPLE_DL_CSV);
      if (target === "label") setTarget("y");
    }
    setResult(null);
    setError(null);
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const hidden = hiddenLayers
        .split(/[,\s]+/)
        .map((v) => Number.parseInt(v, 10))
        .filter((v) => Number.isFinite(v));
      const featureList = features.split(/[,\s]+/).map((v) => v.trim()).filter(Boolean);
      const data = await postStudio<DlResponse>({
        action: "dl_train",
        task,
        model,
        csv,
        features: featureList,
        target: target.trim(),
        hiddenLayers: hidden,
        activation,
        optimizer,
        learningRate: Number.parseFloat(learningRate),
        weightDecay: Number.parseFloat(weightDecay),
        dropout: Number.parseFloat(dropout),
        batchSize: Number.parseInt(batchSize, 10),
        epochs: Number.parseInt(epochs, 10),
        patience: Number.parseInt(patience, 10),
        valSplit: Number.parseFloat(valSplit),
        testSize: Number.parseFloat(testSize),
        seed: Number.parseInt(seed, 10),
        batchnorm,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadHistory() {
    if (!result) return;
    const lines = ["epoch,train_loss,val_loss"];
    for (const h of result.history) {
      lines.push(`${h.epoch},${h.train_loss ?? ""},${h.val_loss ?? ""}`);
    }
    downloadText("pharmaml-dl-history.csv", lines.join("\n"), "text/csv;charset=utf-8");
  }

  const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";
  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Brain className="size-4 shrink-0" aria-hidden />
          Deep Learning trainer
        </CardTitle>
        <CardDescription>
          Feed-forward MLP or residual network trained with Adam/AdamW, optional
          batch normalization, dropout, an early-stopping validation split, and
          per-epoch loss history. Uses the toolkit PyTorch estimator when torch is
          installed and falls back to the NumPy MLP otherwise.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
          <div className="space-y-1">
            <Label htmlFor="dl-csv" className="text-xs">Training CSV (header row, numeric features + target)</Label>
            <Textarea
              id="dl-csv"
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              className="min-h-32 font-mono text-[11px]"
              spellCheck={false}
            />
          </div>
          <div className="grid grid-cols-2 content-start gap-2">
            <div className="space-y-1">
              <Label htmlFor="dl-task" className="text-xs">Task</Label>
              <select id="dl-task" value={task} onChange={(e) => changeTask(e.target.value as "regression" | "classification")} className={field}>
                <option value="regression">Regression</option>
                <option value="classification">Classification</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-model" className="text-xs">Network</Label>
              <select id="dl-model" value={model} onChange={(e) => setModel(e.target.value as "mlp" | "residual")} className={field}>
                <option value="mlp">Feed-forward MLP</option>
                <option value="residual">Residual MLP (PyTorch)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-features" className="text-xs">Features (comma separated; blank = auto)</Label>
              <Input id="dl-features" value={features} onChange={(e) => setFeatures(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-target" className="text-xs">Target column</Label>
              <Input id="dl-target" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-hidden" className="text-xs">Hidden layers (widths)</Label>
              <Input id="dl-hidden" value={hiddenLayers} onChange={(e) => setHiddenLayers(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-activation" className="text-xs">Activation</Label>
              <select id="dl-activation" value={activation} onChange={(e) => setActivation(e.target.value)} className={field}>
                {["relu", "tanh", "sigmoid", "gelu"].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-optimizer" className="text-xs">Optimizer (NumPy fallback)</Label>
              <select id="dl-optimizer" value={optimizer} onChange={(e) => setOptimizer(e.target.value)} className={field}>
                {["adam", "adamw", "sgd", "rmsprop", "adagrad"].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-lr" className="text-xs">Learning rate</Label>
              <Input id="dl-lr" value={learningRate} onChange={(e) => setLearningRate(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-wd" className="text-xs">Weight decay</Label>
              <Input id="dl-wd" value={weightDecay} onChange={(e) => setWeightDecay(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-dropout" className="text-xs">Dropout</Label>
              <Input id="dl-dropout" value={dropout} onChange={(e) => setDropout(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-batch" className="text-xs">Batch size</Label>
              <Input id="dl-batch" value={batchSize} onChange={(e) => setBatchSize(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-epochs" className="text-xs">Max epochs</Label>
              <Input id="dl-epochs" value={epochs} onChange={(e) => setEpochs(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-patience" className="text-xs">Early-stop patience</Label>
              <Input id="dl-patience" value={patience} onChange={(e) => setPatience(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-valsplit" className="text-xs">Validation split</Label>
              <Input id="dl-valsplit" value={valSplit} onChange={(e) => setValSplit(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-testsize" className="text-xs">Test split</Label>
              <Input id="dl-testsize" value={testSize} onChange={(e) => setTestSize(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dl-seed" className="text-xs">Seed</Label>
              <Input id="dl-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={batchnorm} onChange={(e) => setBatchnorm(e.target.checked)} className="size-4 accent-primary" />
                Batch normalization
              </label>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Brain className="size-4" aria-hidden />}
            {busy ? "Training…" : "Train network"}
          </Button>
          {result && result.history.length > 0 ? (
            <Button variant="outline" onClick={downloadHistory} className="h-9 gap-1.5">
              <Download className="size-4" aria-hidden />
              Download history CSV
            </Button>
          ) : null}
        </div>
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>Deep learning training failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 font-mono">engine: {result.engine}</span>
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 font-mono">{result.model}</span>
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 font-mono">hidden {result.hiddenLayers.join("→")}</span>
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 font-mono">
                train {result.nTrain} · test {result.nTest}
              </span>
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 font-mono">
                epochs {result.epochsRun} · best {result.bestEpoch ?? "—"} · {result.elapsedSeconds.toFixed(2)} s
              </span>
            </div>
            <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
              <LossChart history={result.history} />
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {metricEntries(result.metrics).map(([key, value]) => (
                    <div key={key} className="rounded-md border bg-muted/40 px-3 py-2">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{key}</p>
                      <p className="truncate font-mono text-sm font-semibold" title={value}>{value}</p>
                    </div>
                  ))}
                </div>
                <div className="max-h-44 overflow-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-muted/95">
                      <tr className="border-b text-left">
                        <th className="px-2 py-1 font-medium">actual</th>
                        <th className="px-2 py-1 font-medium">predicted</th>
                        <th className="px-2 py-1 text-right font-medium">probability</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.predictions.slice(0, 12).map((row, i) => (
                        <tr key={i} className="border-b last:border-0">
                          <td className="px-2 py-1 font-mono">{String(row.actual)}</td>
                          <td className="px-2 py-1 font-mono">
                            {typeof row.predicted === "number" ? row.predicted.toFixed(4) : String(row.predicted)}
                          </td>
                          <td className="px-2 py-1 text-right font-mono tabular-nums">
                            {row.probability === undefined ? "—" : row.probability.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
