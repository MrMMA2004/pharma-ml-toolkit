"use client";

import { useMemo, useState } from "react";
import { Atom, Dna, FlaskConical, Grid3X3, Layers, Loader2, TriangleAlert } from "lucide-react";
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

const SAMPLE_SMILES = [
  "CCO",
  "CCN",
  "CC(=O)Oc1ccccc1C(=O)O",
  "Cn1cnc2c1c(=O)n(C)c(=O)n2C",
  "CC(C)Cc1ccc(O)cc1",
  "CC(=O)[O-].[Na+]",
].join("\n");

const SAMPLE_SIMILARITY = [
  "CC(=O)Oc1ccccc1C(=O)O",
  "CC(=O)Oc1ccccc1C(=O)OC",
  "CC(=O)Nc1ccc(O)cc1",
  "CC(C)Cc1ccc(O)cc1",
  "CCO",
  "c1ccccc1",
].join("\n");

const SAMPLE_SCORING = [
  "CCO",
  "CC(=O)Oc1ccccc1C(=O)O",
  "CC(=O)[O-].[Na+]",
  "O=C1C=CC(=O)C=C1",
  "Cc1ccc([N+](=O)[O-])cc1",
].join("\n");

const TRANSFORM_DEFAULTS: Record<string, string> = {
  Sigmoid: '{"low": 0, "high": 1, "k": 1}',
  ReverseSigmoid: '{"low": 0, "high": 1, "k": 1}',
  DoubleSigmoid: '{"low": 100, "high": 300, "k": 100}',
  Step: '{"low": 0, "high": 1}',
  LeftStep: '{"low": 1}',
  RightStep: '{"high": 1}',
};

const COMPONENTS = [
  "qed",
  "molecular_weight",
  "logp",
  "tpsa",
  "h_bond_acceptors",
  "h_bond_donors",
  "rotatable_bonds",
  "heavy_atoms",
  "num_rings",
];

function splitSmiles(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive">
      <TriangleAlert className="size-4" aria-hidden />
      <AlertTitle>Request failed</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate font-mono text-sm font-semibold tabular-nums" title={value}>
        {value}
      </p>
    </div>
  );
}

function chemCsv(headers: string[], rows: Array<Array<string | number | boolean | null>>): string {
  const esc = (v: string | number | boolean | null) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}

/* ------------------------------------------------------------------ */
/* 1. Structure converter & 3D writer                                  */
/* ------------------------------------------------------------------ */

interface StructureRow {
  index: number;
  name: string;
  input: string;
  output?: string | null;
  ok: boolean;
  error: string | null;
  conformers?: number;
  atoms?: number;
}

interface StructureResponse {
  output: string;
  nInput: number;
  nValid: number;
  nModels: number;
  rows: StructureRow[];
  outputText: string;
}

function StructureCard() {
  const [input, setInput] = useState(
    ["CCO ethanol", "CC(=O)Oc1ccccc1C(=O)O aspirin", "CC(=O)[O-].[Na+] sodium acetate"].join("\n"),
  );
  const [output, setOutput] = useState<"smiles" | "tautomer" | "sdf3d">("smiles");
  const [numConfs, setNumConfs] = useState("3");
  const [canonicalize, setCanonicalize] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StructureResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const n = Number.parseInt(numConfs, 10);
      const data = await postStudio<StructureResponse>({
        action: "structures",
        data: input,
        output,
        numConfs: Number.isFinite(n) ? n : 3,
        canonicalize,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const ext = output === "sdf3d" ? "sdf" : "smi";
  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Layers className="size-4 shrink-0" aria-hidden />
          Structure converter &amp; 3D writer
        </CardTitle>
        <CardDescription>
          SDF / SMILES / CSV input to canonical SMILES, canonical tautomers, or an
          ETKDG + MMFF/UFF 3D multi-conformer SDF through RDKit.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="chem-struct-input" className="text-xs">
            Molecules — SDF text, SMILES lines, or CSV with a smiles column (max 30)
          </Label>
          <Textarea
            id="chem-struct-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-h-28 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="chem-struct-output" className="text-xs">Output</Label>
            <select
              id="chem-struct-output"
              value={output}
              onChange={(e) => setOutput(e.target.value as "smiles" | "tautomer" | "sdf3d")}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="smiles">Canonical SMILES</option>
              <option value="tautomer">Canonical tautomers</option>
              <option value="sdf3d">3D multi-conformer SDF</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="chem-struct-confs" className="text-xs">Conformers (SDF)</Label>
            <Input
              id="chem-struct-confs"
              value={numConfs}
              onChange={(e) => setNumConfs(e.target.value)}
              inputMode="numeric"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="flex items-end gap-2 pb-2">
            <input
              id="chem-struct-canon"
              type="checkbox"
              checked={canonicalize}
              onChange={(e) => setCanonicalize(e.target.checked)}
              className="size-4 accent-primary"
            />
            <Label htmlFor="chem-struct-canon" className="text-xs font-normal">
              Canonicalize tautomer (SDF)
            </Label>
          </div>
          <div className="flex items-end">
            <Button onClick={run} disabled={busy} className="h-9 w-full gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Atom className="size-4" aria-hidden />}
              Convert
            </Button>
          </div>
        </div>
        <ErrorBox message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="input" value={String(result.nInput)} />
              <Stat label="valid" value={String(result.nValid)} />
              <Stat
                label={output === "sdf3d" ? "SDF models" : "converted"}
                value={String(output === "sdf3d" ? result.nModels : result.nValid)}
              />
            </div>
            <div className="max-h-52 overflow-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/95">
                  <tr className="border-b text-left">
                    <th className="px-2 py-1 font-medium">#</th>
                    <th className="px-2 py-1 font-medium">name</th>
                    <th className="px-2 py-1 font-medium">result / error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.index} className="border-b last:border-0">
                      <td className="px-2 py-1 tabular-nums text-muted-foreground">{row.index + 1}</td>
                      <td className="max-w-24 truncate px-2 py-1 font-mono" title={row.name}>{row.name}</td>
                      <td className="px-2 py-1 font-mono">
                        {row.ok ? (
                          <span className="break-all">
                            {output === "sdf3d"
                              ? `${row.conformers} conformer(s), ${row.atoms} atoms`
                              : row.output}
                          </span>
                        ) : (
                          <span className="text-destructive">{row.error}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadText(`structures.${ext}`, result.outputText)}
                disabled={!result.outputText}
              >
                Download .{ext}
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {result.outputText.split("\n").length} line(s) in output
              </span>
            </div>
            <Textarea
              value={result.outputText}
              readOnly
              className="max-h-36 font-mono text-[11px]"
              aria-label="Converted structure output"
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Descriptor & fingerprint table                                   */
/* ------------------------------------------------------------------ */

interface DescriptorResponse {
  kind: "rdkit" | "maccs";
  nInput: number;
  nValid: number;
  nColumns: number;
  columns: string[];
  rows: Array<{ inputIndex: number; smiles: string; values: Array<number | null> }>;
  dropped: Array<{ index: number; smiles: string }>;
}

function DescriptorCard() {
  const [smilesText, setSmilesText] = useState(
    ["CCO", "CC(=O)Oc1ccccc1C(=O)O", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", "CC(C)Cc1ccc(O)cc1"].join("\n"),
  );
  const [kind, setKind] = useState<"rdkit" | "maccs">("rdkit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DescriptorResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<DescriptorResponse>({
        action: "descriptors",
        smiles: splitSmiles(smilesText),
        kind,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    if (!result) return;
    const csv = chemCsv(
      ["input_index", "smiles", ...result.columns],
      result.rows.map((r) => [r.inputIndex, r.smiles, ...r.values]),
    );
    downloadText(`pharmaml-${result.kind}-descriptors.csv`, csv, "text/csv;charset=utf-8");
  }

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          Descriptor &amp; fingerprint table
        </CardTitle>
        <CardDescription>
          Full RDKit 2D descriptor table or the 167-bit MACCS key table for every
          valid molecule (per-molecule matrix, not the top-K feature ranking).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1fr_14rem]">
          <div className="space-y-1">
            <Label htmlFor="chem-desc-smiles" className="text-xs">SMILES (one per line, max 30)</Label>
            <Textarea
              id="chem-desc-smiles"
              value={smilesText}
              onChange={(e) => setSmilesText(e.target.value)}
              className="min-h-24 font-mono text-xs"
              spellCheck={false}
            />
          </div>
          <div className="space-y-2">
            <div className="space-y-1">
              <Label htmlFor="chem-desc-kind" className="text-xs">Table</Label>
              <select
                id="chem-desc-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as "rdkit" | "maccs")}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="rdkit">RDKit 2D descriptors</option>
                <option value="maccs">MACCS keys (167 bits)</option>
              </select>
            </div>
            <Button onClick={run} disabled={busy} className="h-9 w-full gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Grid3X3 className="size-4" aria-hidden />}
              Compute table
            </Button>
            {result ? (
              <Button variant="outline" onClick={downloadCsv} className="h-9 w-full">
                Download CSV
              </Button>
            ) : null}
          </div>
        </div>
        <ErrorBox message={error} />
        {result ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="input" value={String(result.nInput)} />
              <Stat label="valid rows" value={String(result.nValid)} />
              <Stat label="columns" value={String(result.nColumns)} />
              <Stat label="dropped" value={String(result.dropped.length)} />
            </div>
            {result.dropped.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Dropped: {result.dropped.map((d) => `#${d.index + 1} ${d.smiles}`).join(", ")}
              </p>
            ) : null}
            <div className="max-h-80 overflow-auto rounded-md border">
              <table className="min-w-max text-[11px]">
                <thead className="sticky top-0 z-10 bg-muted/95">
                  <tr className="border-b text-left">
                    <th className="sticky left-0 bg-muted/95 px-2 py-1 font-medium">SMILES</th>
                    {result.columns.map((col) => (
                      <th key={col} className="px-2 py-1 text-right font-mono font-medium">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.inputIndex} className="border-b last:border-0">
                      <td className="sticky left-0 max-w-52 truncate bg-background px-2 py-1 font-mono" title={row.smiles}>
                        {row.smiles}
                      </td>
                      {row.values.map((v, idx) => (
                        <td key={idx} className="px-2 py-1 text-right font-mono tabular-nums">
                          {v === null ? "—" : Number.isInteger(v) ? v : v.toFixed(4)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Similarity matrix & threshold scan                               */
/* ------------------------------------------------------------------ */

interface SimilarityResponse {
  labels: string[];
  matrix: number[][];
  n: number;
  threshold: number;
  pairs: Array<{ i: number; j: number; a: string; b: string; similarity: number }>;
  nPairs: number;
  stats: { min: number; max: number; mean: number };
  dropped: Array<{ index: number; smiles: string }>;
}

function simColor(value: number): string {
  const v = Math.max(0, Math.min(1, value));
  // light -> deep blue, readable in both themes because text stays explicit
  const r = Math.round(240 - 190 * v);
  const g = Math.round(245 - 150 * v);
  const b = Math.round(250 - 50 * v);
  return `rgb(${r}, ${g}, ${b})`;
}

function SimilarityCard() {
  const [smilesText, setSmilesText] = useState(SAMPLE_SIMILARITY);
  const [threshold, setThreshold] = useState("0.5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimilarityResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const t = Number.parseFloat(threshold);
      const data = await postStudio<SimilarityResponse>({
        action: "similarity",
        smiles: splitSmiles(smilesText),
        threshold: Number.isFinite(t) ? t : 0.5,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadPairs() {
    if (!result) return;
    const csv = chemCsv(
      ["a", "b", "similarity"],
      result.pairs.map((p) => [p.a, p.b, p.similarity.toFixed(4)]),
    );
    downloadText("pharmaml-similarity-pairs.csv", csv, "text/csv;charset=utf-8");
  }

  const cell = (i: number, j: number) => result?.matrix[i]?.[j] ?? 0;
  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Grid3X3 className="size-4 shrink-0" aria-hidden />
          Similarity matrix &amp; threshold scan
        </CardTitle>
        <CardDescription>
          Morgan (radius 2, 2048-bit) Tanimoto all-vs-all matrix plus every pair at or
          above the threshold, computed with <code className="font-mono">pharmaml.chem.similarity</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="chem-sim-smiles" className="text-xs">SMILES (one per line, 2–60 molecules)</Label>
          <Textarea
            id="chem-sim-smiles"
            value={smilesText}
            onChange={(e) => setSmilesText(e.target.value)}
            className="min-h-24 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-28 space-y-1">
            <Label htmlFor="chem-sim-threshold" className="text-xs">Threshold</Label>
            <Input
              id="chem-sim-threshold"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              inputMode="decimal"
              className="h-9 font-mono text-xs"
            />
          </div>
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Grid3X3 className="size-4" aria-hidden />}
            Compute matrix
          </Button>
          {result ? (
            <Button variant="outline" onClick={downloadPairs} className="h-9">
              Download pairs
            </Button>
          ) : null}
        </div>
        <ErrorBox message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="molecules" value={String(result.n)} />
              <Stat label="min / mean / max" value={`${result.stats.min.toFixed(2)} / ${result.stats.mean.toFixed(2)} / ${result.stats.max.toFixed(2)}`} />
              <Stat label="pairs ≥ threshold" value={String(result.nPairs)} />
              <Stat label="dropped" value={String(result.dropped.length)} />
            </div>
            <div className="overflow-x-auto rounded-md border p-2">
              <div
                className="grid gap-0.5"
                style={{ gridTemplateColumns: `minmax(7rem, max-content) repeat(${result.n}, minmax(25px, 1fr))` }}
                role="img"
                aria-label="Tanimoto similarity heatmap"
              >
                <div />
                {result.labels.map((label, i) => (
                  <div key={`h-${i}`} className="truncate px-1 text-center font-mono text-[10px] text-muted-foreground" title={label}>
                    {i + 1}
                  </div>
                ))}
                {result.labels.map((rowLabel, i) => (
                  <div key={`row-${i}`} className="contents">
                    <div className="max-w-40 truncate pr-2 font-mono text-[10px]" title={rowLabel}>
                      {i + 1}. {rowLabel}
                    </div>
                    {result.labels.map((colLabel, j) => {
                      const v = cell(i, j);
                      return (
                        <div
                          key={`c-${i}-${j}`}
                          title={`${rowLabel} vs ${colLabel}: ${v.toFixed(4)}`}
                          className="flex h-6 items-center justify-center font-mono text-[9px] text-slate-900"
                          style={{ backgroundColor: simColor(v) }}
                        >
                          {v.toFixed(2)}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            {result.pairs.length > 0 ? (
              <div className="max-h-52 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/95">
                    <tr className="border-b text-left">
                      <th className="px-2 py-1 font-medium">first</th>
                      <th className="px-2 py-1 font-medium">second</th>
                      <th className="px-2 py-1 text-right font-medium">Tanimoto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pairs.map((p) => (
                      <tr key={`${p.i}-${p.j}`} className="border-b last:border-0">
                        <td className="max-w-48 truncate px-2 py-1 font-mono" title={p.a}>{p.a}</td>
                        <td className="max-w-48 truncate px-2 py-1 font-mono" title={p.b}>{p.b}</td>
                        <td className="px-2 py-1 text-right font-mono tabular-nums">{p.similarity.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No pairs reach the threshold; lower it to scan more pairs.</p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 4. SELFIES codec & audit                                            */
/* ------------------------------------------------------------------ */

interface SelfiesResponse {
  nInput: number;
  nEncoded: number;
  nFailed: number;
  rows: Array<{
    index: number;
    smiles: string;
    selfies: string | null;
    decoded: string | null;
    ok: boolean;
    error: string | null;
  }>;
  audit: {
    nInput: number;
    nParsed: number;
    nEncoded: number;
    nDecoded: number;
    nCanonicalMatch: number;
    fidelity: number;
    alphabetSize: number;
    maxSelfiesLen: number;
    meanSelfiesLen: number;
    encodeErrors: Array<[number, string, string]>;
    mismatchExamples: Array<[string, string]>;
  };
}

function SelfiesCard() {
  const [smilesText, setSmilesText] = useState(
    ["CCO", "CCN", "CC(=O)Oc1ccccc1C(=O)O", "c1ccccc1", "C1CC"].join("\n"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SelfiesResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<SelfiesResponse>({
        action: "selfies",
        smiles: splitSmiles(smilesText),
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    if (!result) return;
    const csv = chemCsv(
      ["index", "smiles", "selfies", "decoded", "ok", "error"],
      result.rows.map((r) => [r.index, r.smiles, r.selfies, r.decoded, r.ok, r.error]),
    );
    downloadText("pharmaml-selfies.csv", csv, "text/csv;charset=utf-8");
  }

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Dna className="size-4 shrink-0" aria-hidden />
          SELFIES codec &amp; round-trip audit
        </CardTitle>
        <CardDescription>
          Batch SMILES → SELFIES → SMILES with the toolkit codec and the canonical-SMILES
          round-trip fidelity audit (invalid rows stay listed, never dropped silently).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="chem-selfies-smiles" className="text-xs">SMILES (one per line, max 50)</Label>
          <Textarea
            id="chem-selfies-smiles"
            value={smilesText}
            onChange={(e) => setSmilesText(e.target.value)}
            className="min-h-24 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="flex gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Dna className="size-4" aria-hidden />}
            Run codec &amp; audit
          </Button>
          {result ? (
            <Button variant="outline" onClick={downloadCsv} className="h-9">
              Download CSV
            </Button>
          ) : null}
        </div>
        <ErrorBox message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="encoded" value={`${result.nEncoded}/${result.nInput}`} />
              <Stat label="round-trip fidelity" value={`${(result.audit.fidelity * 100).toFixed(1)}%`} />
              <Stat label="canonical match" value={`${result.audit.nCanonicalMatch}/${result.audit.nInput}`} />
              <Stat label="alphabet / mean len" value={`${result.audit.alphabetSize} / ${result.audit.meanSelfiesLen.toFixed(2)}`} />
            </div>
            <p className="text-xs text-muted-foreground">
              Funnel: {result.audit.nInput} input → {result.audit.nParsed} parsed → {result.audit.nEncoded} encoded → {result.audit.nDecoded} decoded → {result.audit.nCanonicalMatch} canonical-equal.
            </p>
            <div className="max-h-64 overflow-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/95">
                  <tr className="border-b text-left">
                    <th className="px-2 py-1 font-medium">#</th>
                    <th className="px-2 py-1 font-medium">SMILES</th>
                    <th className="px-2 py-1 font-medium">SELFIES</th>
                    <th className="px-2 py-1 font-medium">decoded</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.index} className="border-b last:border-0">
                      <td className="px-2 py-1 tabular-nums text-muted-foreground">{row.index + 1}</td>
                      <td className="max-w-40 break-all px-2 py-1 font-mono">{row.smiles}</td>
                      <td className="max-w-48 break-all px-2 py-1 font-mono">
                        {row.selfies ?? <span className="text-destructive">{row.error ?? "failed"}</span>}
                      </td>
                      <td className="max-w-40 break-all px-2 py-1 font-mono">{row.decoded ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.audit.mismatchExamples.length > 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Mismatch examples: {result.audit.mismatchExamples.map(([a, b]) => `${a} → ${b}`).join(" · ")}
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 5. REINVENT score transforms & standardization                      */
/* ------------------------------------------------------------------ */

interface ScoringResponse {
  component: string;
  transform: string;
  params: Record<string, number>;
  alerts: string[];
  rows: Array<{
    index: number;
    smiles: string;
    raw: number | null;
    score: number | null;
    standardized: string | null;
    changed: boolean;
    alerts: string[];
    alertScore: number | null;
    ok: boolean;
    error: string | null;
  }>;
  rdkitVersion: string | null;
}

function ScoringCard() {
  const [smilesText, setSmilesText] = useState(SAMPLE_SCORING);
  const [component, setComponent] = useState("molecular_weight");
  const [transform, setTransform] = useState("DoubleSigmoid");
  const [paramsText, setParamsText] = useState(TRANSFORM_DEFAULTS.DoubleSigmoid ?? "{}");
  const [alertsText, setAlertsText] = useState("O=C1C=CC(=O)C=C1\n[N+](=O)[O-]");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScoringResponse | null>(null);

  const parsedParams = useMemo(() => {
    try {
      const v: unknown = JSON.parse(paramsText || "{}");
      return typeof v === "object" && v !== null && !Array.isArray(v)
        ? (v as Record<string, number>)
        : null;
    } catch {
      return null;
    }
  }, [paramsText]);

  async function run() {
    if (!parsedParams) {
      setError("Transform parameters must be a JSON object, for example {\"low\": 0, \"high\": 1}.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<ScoringResponse>({
        action: "scoring",
        smiles: splitSmiles(smilesText),
        component,
        transform,
        params: parsedParams,
        alerts: alertsText,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  function downloadCsv() {
    if (!result) return;
    const csv = chemCsv(
      ["index", "smiles", "raw", "score", "standardized", "changed", "alerts", "error"],
      result.rows.map((r) => [r.index, r.smiles, r.raw, r.score, r.standardized, r.changed, r.alerts.join(" | "), r.error]),
    );
    downloadText("pharmaml-score-transforms.csv", csv, "text/csv;charset=utf-8");
  }

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Atom className="size-4 shrink-0" aria-hidden />
          REINVENT score transforms &amp; standardization
        </CardTitle>
        <CardDescription>
          Apply a REINVENT4 score transform to a raw RDKit component, flag custom-alert
          SMARTS hits, and standardize every input through the toolkit <code className="font-mono">reinvent_standardize_smiles</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="chem-score-smiles" className="text-xs">SMILES (one per line, max 50)</Label>
            <Textarea
              id="chem-score-smiles"
              value={smilesText}
              onChange={(e) => setSmilesText(e.target.value)}
              className="min-h-24 font-mono text-xs"
              spellCheck={false}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="chem-score-alerts" className="text-xs">Custom alert SMARTS (one per line, optional)</Label>
            <Textarea
              id="chem-score-alerts"
              value={alertsText}
              onChange={(e) => setAlertsText(e.target.value)}
              className="min-h-24 font-mono text-xs"
              spellCheck={false}
            />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="chem-score-component" className="text-xs">Raw component</Label>
            <select
              id="chem-score-component"
              value={component}
              onChange={(e) => setComponent(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
            >
              {COMPONENTS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="chem-score-transform" className="text-xs">Transform</Label>
            <select
              id="chem-score-transform"
              value={transform}
              onChange={(e) => {
                const next = e.target.value;
                setTransform(next);
                setParamsText(TRANSFORM_DEFAULTS[next] ?? "{}");
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
            >
              {Object.keys(TRANSFORM_DEFAULTS).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="chem-score-params" className="text-xs">Transform parameters (JSON)</Label>
            <Input
              id="chem-score-params"
              value={paramsText}
              onChange={(e) => setParamsText(e.target.value)}
              className="h-9 font-mono text-xs"
              spellCheck={false}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Atom className="size-4" aria-hidden />}
            Score &amp; standardize
          </Button>
          {result ? (
            <Button variant="outline" onClick={downloadCsv} className="h-9">
              Download CSV
            </Button>
          ) : null}
          {result?.rdkitVersion ? (
            <span className="self-center text-[11px] text-muted-foreground">RDKit {result.rdkitVersion}</span>
          ) : null}
        </div>
        <ErrorBox message={error} />
        {result ? (
          <div className="max-h-72 overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/95">
                <tr className="border-b text-left">
                  <th className="px-2 py-1 font-medium">SMILES</th>
                  <th className="px-2 py-1 text-right font-medium">raw</th>
                  <th className="px-2 py-1 text-right font-medium">score</th>
                  <th className="px-2 py-1 font-medium">standardized</th>
                  <th className="px-2 py-1 font-medium">alerts</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.index} className="border-b last:border-0">
                    <td className="max-w-48 break-all px-2 py-1 font-mono">{row.smiles}</td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">{row.raw === null ? "—" : row.raw.toFixed(3)}</td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">{row.score === null ? "—" : row.score.toFixed(3)}</td>
                    <td className="max-w-48 break-all px-2 py-1 font-mono">
                      {row.standardized ?? "—"}
                      {row.changed ? <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-400">changed</span> : null}
                    </td>
                    <td className="max-w-48 break-all px-2 py-1">
                      {row.alerts.length > 0 ? (
                        <span className="text-destructive">{row.alerts.join(" | ")}</span>
                      ) : (
                        <span className="text-muted-foreground">none</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ChemLab() {
  return (
    <div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
      <StructureCard />
      <DescriptorCard />
      <SimilarityCard />
      <SelfiesCard />
      <ScoringCard />
    </div>
  );
}
