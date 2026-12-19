"use client";

import { useState } from "react";
import { Dna, Loader2, Sparkles, TrendingUp, TriangleAlert } from "lucide-react";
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

interface GenRow {
  smiles: string;
  score: number | null;
  breakdown: Record<string, number> | null;
}

interface GenResponse {
  best: string;
  bestScore: number | null;
  nMolecules: number;
  history: Array<Record<string, unknown>>;
  metadata: Record<string, unknown>;
  rows: GenRow[];
  elapsedSeconds: number;
  operatorStats?: Record<string, unknown> | null;
}

const OBJECTIVES = [
  { id: "qed", label: "QED drug-likeness" },
  { id: "sa", label: "Synthetic accessibility (lower better)" },
  { id: "logp", label: "LogP band" },
  { id: "mw", label: "Molecular-weight band" },
  { id: "tpsa", label: "TPSA band" },
];

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function GenResult({ result }: { result: GenResponse }) {
  const history = result.history.slice(-30);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-md border bg-muted/40 px-3 py-2">
          <p className="text-[11px] uppercase text-muted-foreground">best score</p>
          <p className="font-mono text-sm font-semibold tabular-nums">
            {result.bestScore === null ? "—" : result.bestScore.toFixed(4)}
          </p>
        </div>
        <div className="rounded-md border bg-muted/40 px-3 py-2 sm:col-span-2">
          <p className="text-[11px] uppercase text-muted-foreground">best molecule</p>
          <p className="truncate font-mono text-sm font-semibold" title={result.best}>{result.best || "—"}</p>
        </div>
        <div className="rounded-md border bg-muted/40 px-3 py-2">
          <p className="text-[11px] uppercase text-muted-foreground">returned / elapsed</p>
          <p className="font-mono text-sm font-semibold tabular-nums">
            {result.nMolecules} · {result.elapsedSeconds.toFixed(2)} s
          </p>
        </div>
      </div>

      {result.history.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs font-medium">Generation history</p>
          <div className="max-h-40 overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/95">
                <tr className="border-b text-left">
                  {Object.keys(result.history[0] ?? {}).slice(0, 7).map((key) => (
                    <th key={key} className="whitespace-nowrap px-2 py-1 font-medium">{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((entry, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {Object.keys(result.history[0] ?? {}).slice(0, 7).map((key) => {
                      const value = entry[key];
                      return (
                        <td key={key} className="whitespace-nowrap px-2 py-1 font-mono tabular-nums">
                          {typeof value === "number" ? (Number.isInteger(value) ? value : value.toFixed(4)) : String(value ?? "")}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="space-y-1">
        <p className="text-xs font-medium">Top molecules</p>
        <div className="max-h-56 overflow-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted/95">
              <tr className="border-b text-left">
                <th className="px-2 py-1 font-medium">#</th>
                <th className="px-2 py-1 font-medium">SMILES</th>
                <th className="px-2 py-1 text-right font-medium">score</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.slice(0, 20).map((row, i) => (
                <tr key={`${row.smiles}-${i}`} className="border-b last:border-0">
                  <td className="px-2 py-1 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="max-w-80 break-all px-2 py-1 font-mono">{row.smiles}</td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">
                    {row.score === null ? "—" : row.score.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {result.operatorStats ? (
        <details className="rounded-md border bg-muted/30 p-2 text-xs">
          <summary className="cursor-pointer font-medium">Adaptive operator statistics</summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
            {JSON.stringify(result.operatorStats, null, 2)}
          </pre>
        </details>
      ) : null}

      <details className="rounded-md border bg-muted/30 p-2 text-xs">
        <summary className="cursor-pointer font-medium">Run metadata</summary>
        <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
          {JSON.stringify(result.metadata, null, 2)}
        </pre>
      </details>
    </div>
  );
}

function downloadGenCsv(filename: string, result: GenResponse) {
  const lines = ["smiles,score"];
  for (const row of result.rows) {
    const scored = row.smiles.includes(",") ? `"${row.smiles.replace(/"/g, '""')}"` : row.smiles;
    lines.push(`${scored},${row.score ?? ""}`);
  }
  downloadText(filename, lines.join("\n"), "text/csv;charset=utf-8");
}

/* ------------------------------------------------------------------ */
/* Genetic optimizer                                                   */
/* ------------------------------------------------------------------ */

function GeneticCard() {
  const [objective, setObjective] = useState("qed");
  const [seeds, setSeeds] = useState("CCO\nCC(=O)Oc1ccccc1C(=O)O\nCC(C)Cc1ccc(O)cc1");
  const [populationSize, setPopulationSize] = useState("16");
  const [generations, setGenerations] = useState("4");
  const [seed, setSeed] = useState("42");
  const [mutation, setMutation] = useState("uniform");
  const [crossover, setCrossover] = useState("splice");
  const [operatorSelection, setOperatorSelection] = useState("adaptive");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<GenResponse>({
        action: "genetic",
        objective,
        seeds,
        populationSize: Number.parseInt(populationSize, 10),
        generations: Number.parseInt(generations, 10),
        seed: Number.parseInt(seed, 10),
        mutation,
        crossover,
        operatorSelection,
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
  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingUp className="size-4 shrink-0" aria-hidden />
          Genetic optimizer
        </CardTitle>
        <CardDescription>
          Population evolution over a QED / SA / property-band objective, with uniform or
          scaffold mutation, splice or scaffold-hop crossover, and adaptive operator selection.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="gen-ga-seeds" className="text-xs">Seed SMILES (one per line, optional)</Label>
          <Textarea
            id="gen-ga-seeds"
            value={seeds}
            onChange={(e) => setSeeds(e.target.value)}
            className="min-h-20 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="gen-ga-obj" className="text-xs">Objective</Label>
            <select id="gen-ga-obj" value={objective} onChange={(e) => setObjective(e.target.value)} className={field}>
              {OBJECTIVES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-mutation" className="text-xs">Mutation</Label>
            <select id="gen-ga-mutation" value={mutation} onChange={(e) => setMutation(e.target.value)} className={field}>
              <option value="uniform">uniform</option>
              <option value="scaffold">scaffold</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-crossover" className="text-xs">Crossover</Label>
            <select id="gen-ga-crossover" value={crossover} onChange={(e) => setCrossover(e.target.value)} className={field}>
              <option value="splice">splice</option>
              <option value="scaffold_hop">scaffold_hop</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-selection" className="text-xs">Operator selection</Label>
            <select id="gen-ga-selection" value={operatorSelection} onChange={(e) => setOperatorSelection(e.target.value)} className={field}>
              <option value="adaptive">adaptive</option>
              <option value="uniform">uniform</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-pop" className="text-xs">Population</Label>
            <Input id="gen-ga-pop" value={populationSize} onChange={(e) => setPopulationSize(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-gens" className="text-xs">Generations</Label>
            <Input id="gen-ga-gens" value={generations} onChange={(e) => setGenerations(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-ga-seed" className="text-xs">Seed</Label>
            <Input id="gen-ga-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <TrendingUp className="size-4" aria-hidden />}
            Run genetic optimizer
          </Button>
          {result ? (
            <Button variant="outline" onClick={() => downloadGenCsv("pharmaml-genetic.csv", result)} className="h-9">
              Download CSV
            </Button>
          ) : null}
        </div>
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>Genetic optimization failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? <GenResult result={result} /> : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Reinforcement-learning optimizer                                    */
/* ------------------------------------------------------------------ */

function RlCard() {
  const [objective, setObjective] = useState("qed");
  const [corpus, setCorpus] = useState(
    ["CCO", "CC(=O)Oc1ccccc1C(=O)O", "CCN", "c1ccccc1", "CC(=O)O", "CC(C)Cc1ccc(O)cc1"].join("\n"),
  );
  const [iterations, setIterations] = useState("4");
  const [batchSize, setBatchSize] = useState("12");
  const [priorEpochs, setPriorEpochs] = useState("2");
  const [seed, setSeed] = useState("42");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<GenResponse>({
        action: "rl",
        objective,
        corpus,
        iterations: Number.parseInt(iterations, 10),
        batchSize: Number.parseInt(batchSize, 10),
        priorEpochs: Number.parseInt(priorEpochs, 10),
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

  const field = "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";
  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 shrink-0" aria-hidden />
          Reinforcement-learning optimizer
        </CardTitle>
        <CardDescription>
          REINFORCE-style policy optimization over a SMILES RNN prior trained on the
          supplied corpus. Uses the toolkit PyTorch prior (the server reports a clear
          dependency message when torch is not installed).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="gen-rl-corpus" className="text-xs">Training corpus — one SMILES per line</Label>
          <Textarea
            id="gen-rl-corpus"
            value={corpus}
            onChange={(e) => setCorpus(e.target.value)}
            className="min-h-24 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="gen-rl-obj" className="text-xs">Objective</Label>
            <select id="gen-rl-obj" value={objective} onChange={(e) => setObjective(e.target.value)} className={field}>
              {OBJECTIVES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-rl-iters" className="text-xs">Iterations</Label>
            <Input id="gen-rl-iters" value={iterations} onChange={(e) => setIterations(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-rl-batch" className="text-xs">Batch size</Label>
            <Input id="gen-rl-batch" value={batchSize} onChange={(e) => setBatchSize(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-rl-epochs" className="text-xs">Prior epochs</Label>
            <Input id="gen-rl-epochs" value={priorEpochs} onChange={(e) => setPriorEpochs(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="gen-rl-seed" className="text-xs">Seed</Label>
            <Input id="gen-rl-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-9 font-mono text-xs" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Dna className="size-4" aria-hidden />}
            Run RL optimizer
          </Button>
          {result ? (
            <Button variant="outline" onClick={() => downloadGenCsv("pharmaml-rl.csv", result)} className="h-9">
              Download CSV
            </Button>
          ) : null}
        </div>
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>RL optimization failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? <GenResult result={result} /> : null}
      </CardContent>
    </Card>
  );
}

export function GenerativeExtras() {
  return (
    <div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
      <GeneticCard />
      <RlCard />
    </div>
  );
}
