"use client";

import { useMemo, useState } from "react";
import {
  Boxes,
  Download,
  Loader2,
  MapPin,
  Play,
  ScanSearch,
  ShieldCheck,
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
import { downloadText, parseXyzRows, postStudio } from "@/lib/studio-bridge";

const SAMPLE_REF = "0 0 0\n1.5 0 0\n2.5 1 0";
const SAMPLE_POSES = [
  "0 0 0\n1.5 0 0\n2.5 1 0",
  "0.1 0 0\n1.6 0 0\n2.6 1 0",
  "9 0 0\n10.5 0 0\n11.5 1 0",
].join("\n\n");

const SAMPLE_POCKET_PDB = [
  "ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00  0.00           N",
  "ATOM      2  CA  GLY A   2       3.000   0.000   0.000  1.00  0.00           C",
  "ATOM      3  N   VAL B  10      50.000   0.000   0.000  1.00  0.00           N",
].join("\n");

const SAMPLE_RECEPTOR_PDB = [
  "ATOM      1  N   THR A   1      17.047  14.099   3.625  1.00 13.79           N",
  "ATOM      2  CA  THR A   1      16.967  12.784   4.338  1.00 10.80           C",
  "ATOM      3  C   THR A   1      15.685  12.755   5.133  1.00  9.19           C",
  "ATOM      4  O   THR A   1      15.268  13.825   5.594  1.00  9.85           O",
  "ATOM      5  CB  THR A   1      18.170  12.703   5.337  1.00 13.02           C",
  "ATOM      6  OG1 THR A   1      19.334  12.829   4.463  1.00 15.06           O",
  "ATOM      7  CG2 THR A   1      18.150  11.546   6.304  1.00 14.23           C",
  "ATOM      8  N   THR A   2      15.115  11.555   5.265  1.00  7.81           N",
  "ATOM      9  CA  THR A   2      13.856  11.469   6.066  1.00  8.31           C",
  "ATOM     10  C   THR A   2      14.164  10.785   7.379  1.00  5.80           C",
  "ATOM     11  O   THR A   2      14.993   9.862   7.443  1.00  6.94           O",
  "ATOM     12  CB  THR A   2      12.732  10.711   5.261  1.00 10.32           C",
  "ATOM     13  OG1 THR A   2      13.308   9.439   4.926  1.00 12.81           O",
  "ATOM     14  CG2 THR A   2      12.484  11.442   3.895  1.00 11.90           C",
  "ATOM     15  N   CYS A   3      13.488  11.241   8.417  1.00  5.24           N",
  "ATOM     16  CA  CYS A   3      13.660  10.707   9.787  1.00  5.39           C",
  "ATOM     17  C   CYS A   3      12.269  10.431  10.323  1.00  4.45           C",
  "ATOM     18  O   CYS A   3      11.393  11.308  10.185  1.00  6.54           O",
  "ATOM     19  CB  CYS A   3      14.368  11.748  10.691  1.00  5.99           C",
  "ATOM     20  SG  CYS A   3      15.885  12.426  10.016  1.00  7.01           S",
  "ATOM     21  N   CYS A   4      12.019   9.272  10.928  1.00  3.90           N",
  "ATOM     22  CA  CYS A   4      10.646   8.991  11.408  1.00  4.24           C",
  "ATOM     23  C   CYS A   4      10.654   8.793  12.919  1.00  3.72           C",
  "ATOM     24  O   CYS A   4      11.659   8.296  13.491  1.00  5.30           O",
  "ATOM     25  CB  CYS A   4      10.057   7.752  10.682  1.00  4.41           C",
  "ATOM     26  SG  CYS A   4       9.837   8.018   8.904  1.00  4.72           S",
].join("\n");

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="truncate font-mono text-sm font-semibold tabular-nums" title={value}>{value}</p>
    </div>
  );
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

function splitPoseBlocks(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*(?:---)?\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

/* ------------------------------------------------------------------ */
/* Pose RMSD & clustering                                              */
/* ------------------------------------------------------------------ */

interface PoseResponse {
  nPoses: number;
  rmsdMean: number;
  rmsdMedian: number;
  below2Fraction: number;
  below5Fraction: number;
  p25: number;
  p75: number;
  bestRmsd: number;
  centroidMean: number;
  centroidBelow2Fraction: number;
  minIntraDistance: number;
  selfClashFraction: number;
  clusters: number[][];
  clusterThreshold: number;
  rmsds: number[];
  summary: string;
}

function PoseRmsdCard() {
  const [smiles, setSmiles] = useState("CCO");
  const [refText, setRefText] = useState(SAMPLE_REF);
  const [posesText, setPosesText] = useState(SAMPLE_POSES);
  const [threshold, setThreshold] = useState("2.0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PoseResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const ref = parseXyzRows(refText, "Reference");
      const blocks = splitPoseBlocks(posesText);
      if (blocks.length === 0) throw new Error("Paste at least one pose (blocks separated by a blank line or ---).");
      const poses = blocks.map((block, i) => parseXyzRows(block, `Pose ${i + 1}`));
      const t = Number.parseFloat(threshold);
      const data = await postStudio<PoseResponse>({
        action: "pose_rmsd",
        smiles,
        ref,
        poses,
        threshold: Number.isFinite(t) ? t : 2.0,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="size-4 shrink-0" aria-hidden />
          Pose RMSD &amp; clustering
        </CardTitle>
        <CardDescription>
          DiffDock-style symmetry-corrected RMSD for N poses against a reference pose,
          with &lt;2 Å / &lt;5 Å success fractions, centroid distances, self-clash
          fraction and greedy RMSD clusters. Coordinates follow the SMILES heavy-atom order.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <div className="space-y-2">
            <div className="space-y-1">
              <Label htmlFor="pose-smiles" className="text-xs">Ligand SMILES</Label>
              <Input
                id="pose-smiles"
                value={smiles}
                onChange={(e) => setSmiles(e.target.value)}
                className="h-9 font-mono text-xs"
                spellCheck={false}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pose-threshold" className="text-xs">Cluster threshold (Å)</Label>
              <Input
                id="pose-threshold"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                inputMode="decimal"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="pose-ref" className="text-xs">Reference pose — x y z per line</Label>
            <Textarea
              id="pose-ref"
              value={refText}
              onChange={(e) => setRefText(e.target.value)}
              className="min-h-20 font-mono text-xs"
              spellCheck={false}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="pose-poses" className="text-xs">
            Poses — x y z per line; separate poses with a blank line or ---
          </Label>
          <Textarea
            id="pose-poses"
            value={posesText}
            onChange={(e) => setPosesText(e.target.value)}
            className="min-h-36 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <Button onClick={run} disabled={busy} className="h-9 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MapPin className="size-4" aria-hidden />}
          Evaluate poses
        </Button>
        <ErrorBox title="Pose evaluation failed" message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="poses" value={String(result.nPoses)} />
              <Stat label="RMSD mean / median" value={`${result.rmsdMean.toFixed(3)} / ${result.rmsdMedian.toFixed(3)} Å`} />
              <Stat label="best RMSD" value={`${result.bestRmsd.toFixed(3)} Å`} />
              <Stat label="RMSD <2 / <5 Å" value={`${(result.below2Fraction * 100).toFixed(0)}% / ${(result.below5Fraction * 100).toFixed(0)}%`} />
              <Stat label="p25 / p75" value={`${result.p25.toFixed(3)} / ${result.p75.toFixed(3)} Å`} />
              <Stat label="centroid mean" value={`${result.centroidMean.toFixed(3)} Å`} />
              <Stat label="min intra distance" value={`${result.minIntraDistance.toFixed(3)} Å`} />
              <Stat label="self-clash fraction" value={`${(result.selfClashFraction * 100).toFixed(0)}%`} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="max-h-48 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/95">
                    <tr className="border-b text-left">
                      <th className="px-2 py-1 font-medium">pose</th>
                      <th className="px-2 py-1 text-right font-medium">symmetry-corrected RMSD (Å)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rmsds.map((v, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="px-2 py-1 tabular-nums text-muted-foreground">{i + 1}</td>
                        <td className="px-2 py-1 text-right font-mono tabular-nums">{v.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-1 rounded-md border bg-muted/30 p-3 text-xs">
                <p className="font-medium">
                  Clusters at {result.clusterThreshold} Å ({result.clusters.length})
                </p>
                <ul className="space-y-1 font-mono text-[11px]">
                  {result.clusters.map((cluster, i) => (
                    <li key={i}>
                      cluster {i + 1}: pose {cluster.map((idx) => idx + 1).join(", ")} ({cluster.length})
                    </li>
                  ))}
                </ul>
                {result.clusters.length > 0 && result.clusters[0] ? (
                  <p className="text-[11px] text-muted-foreground">
                    Largest basin: {Math.max(...result.clusters.map((c) => c.length))} pose(s).
                  </p>
                ) : null}
              </div>
            </div>
            <pre className="overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[11px] whitespace-pre-wrap">
              {result.summary}
            </pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pocket extraction                                                   */
/* ------------------------------------------------------------------ */

interface PocketResponse {
  residues: string[][];
  chains: string[];
  nAtoms: number;
  minLigandDistance: number;
  pdbText: string;
  residueCutoff: number;
}

function PocketCard() {
  const [pdb, setPdb] = useState(SAMPLE_POCKET_PDB);
  const [ligandText, setLigandText] = useState("1 0 0");
  const [cutoff, setCutoff] = useState("5.0");
  const [keepWholeChains, setKeepWholeChains] = useState(false);
  const [includeHetatm, setIncludeHetatm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PocketResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const ligand = parseXyzRows(ligandText, "Ligand");
      const c = Number.parseFloat(cutoff);
      const data = await postStudio<PocketResponse>({
        action: "pocket",
        pdb,
        ligand,
        cutoff: Number.isFinite(c) ? c : 10,
        keepWholeChains,
        includeHetatm,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ScanSearch className="size-4 shrink-0" aria-hidden />
          Pocket extraction (MOAD rule)
        </CardTitle>
        <CardDescription>
          Carve the binding pocket from a pasted protein PDB: residues within the cutoff
          of the ligand coordinates, kept as whole chains (MOAD) or pocket residues only
          (closer to DiffDock <code className="font-mono">crop_beyond</code>).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="pocket-pdb" className="text-xs">Protein PDB — ATOM / HETATM records</Label>
          <Textarea
            id="pocket-pdb"
            value={pdb}
            onChange={(e) => setPdb(e.target.value)}
            className="min-h-24 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="pocket-ligand" className="text-xs">Ligand coordinates — x y z per line</Label>
            <Input
              id="pocket-ligand"
              value={ligandText}
              onChange={(e) => setLigandText(e.target.value)}
              className="h-9 font-mono text-xs"
              spellCheck={false}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pocket-cutoff" className="text-xs">Residue cutoff (Å)</Label>
            <Input id="pocket-cutoff" value={cutoff} onChange={(e) => setCutoff(e.target.value)} inputMode="decimal" className="h-9 font-mono text-xs" />
          </div>
          <div className="flex flex-col justify-end gap-1 pb-1">
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={keepWholeChains} onChange={(e) => setKeepWholeChains(e.target.checked)} className="size-4 accent-primary" />
              Keep whole chains
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={includeHetatm} onChange={(e) => setIncludeHetatm(e.target.checked)} className="size-4 accent-primary" />
              Include HETATM
            </label>
          </div>
        </div>
        <Button onClick={run} disabled={busy} className="h-9 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ScanSearch className="size-4" aria-hidden />}
          Extract pocket
        </Button>
        <ErrorBox title="Pocket extraction failed" message={error} />
        {result ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="residues" value={String(result.residues.length)} />
              <Stat label="chains" value={result.chains.join(", ") || "—"} />
              <Stat label="atoms kept" value={String(result.nAtoms)} />
              <Stat label="closest residue dist" value={`${result.minLigandDistance.toFixed(3)} Å`} />
            </div>
            <p className="text-xs text-muted-foreground">
              Residues ({result.residueCutoff} Å): {result.residues.map((r) => `${r[0]}:${r[1]}${r[2] ?? ""}`).join(", ") || "none"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadText("pocket.pdb", result.pdbText, "chemical/x-pdb")}
                disabled={!result.pdbText}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="size-3.5" aria-hidden />
                Download pocket PDB
              </Button>
              <span className="text-[11px] text-muted-foreground">{result.pdbText.split("\n").filter(Boolean).length} line(s)</span>
            </div>
            <Textarea value={result.pdbText} readOnly className="max-h-40 font-mono text-[11px]" aria-label="Extracted pocket PDB" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Receptor preparation                                                */
/* ------------------------------------------------------------------ */

interface ReceptorReport {
  mode?: string;
  input_atoms?: number;
  input_hetatms?: number;
  output_atoms?: number;
  residues?: number;
  chains?: string[];
  waters_removed?: number;
  hetatm_removed?: number;
  altloc_removed?: number;
  hydrogens_removed?: number;
  bad_residues_removed?: number;
  bad_residue_ids?: string[];
  atom_types?: Record<string, number>;
  charge_min?: number;
  charge_max?: number;
  charge_mean?: number;
  notes?: string[];
}

interface ReceptorResponse {
  report: ReceptorReport;
  pdbqtText: string;
}

function ReceptorCard() {
  const [pdbText, setPdbText] = useState(SAMPLE_RECEPTOR_PDB);
  const [filename, setFilename] = useState("receptor.pdb");
  const [chain, setChain] = useState("");
  const [removeWaters, setRemoveWaters] = useState(true);
  const [keepHetatm, setKeepHetatm] = useState(false);
  const [stripHydrogens, setStripHydrogens] = useState(true);
  const [allowBadRes, setAllowBadRes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReceptorResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<ReceptorResponse>({
        action: "receptor_prep",
        pdbText,
        filename,
        chain: chain.trim() || undefined,
        removeWaters,
        keepHetatm,
        stripHydrogens,
        allowBadRes,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const report = result?.report;
  const atomTypes = useMemo(
    () => Object.entries(report?.atom_types ?? {}).sort((a, b) => b[1] - a[1]),
    [report],
  );
  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          Receptor preparation
        </CardTitle>
        <CardDescription>
          Clean a pasted protein PDB and write a docking-ready receptor PDBQT through
          Meeko (AutoDock atom types, Gasteiger charges, polar hydrogens) with a full
          atom/removal audit. Water, HETATM, altloc and hydrogen rules mirror{" "}
          <code className="font-mono">prepare_protein</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="receptor-pdb" className="text-xs">Protein PDB text</Label>
          <Textarea
            id="receptor-pdb"
            value={pdbText}
            onChange={(e) => setPdbText(e.target.value)}
            className="min-h-28 font-mono text-[11px]"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="receptor-filename" className="text-xs">Input filename</Label>
            <Input id="receptor-filename" value={filename} onChange={(e) => setFilename(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="receptor-chain" className="text-xs">Keep chain (optional)</Label>
            <Input id="receptor-chain" value={chain} onChange={(e) => setChain(e.target.value)} className="h-9 font-mono text-xs" placeholder="all chains" />
          </div>
          <div className="grid grid-cols-2 content-end gap-1 text-xs">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={removeWaters} onChange={(e) => setRemoveWaters(e.target.checked)} className="size-4 accent-primary" />
              Remove waters
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={keepHetatm} onChange={(e) => setKeepHetatm(e.target.checked)} className="size-4 accent-primary" />
              Keep HETATM
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={stripHydrogens} onChange={(e) => setStripHydrogens(e.target.checked)} className="size-4 accent-primary" />
              Strip H
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={allowBadRes} onChange={(e) => setAllowBadRes(e.target.checked)} className="size-4 accent-primary" />
              Drop bad residues
            </label>
          </div>
        </div>
        <Button onClick={run} disabled={busy} className="h-9 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShieldCheck className="size-4" aria-hidden />}
          Prepare receptor
        </Button>
        <ErrorBox title="Receptor preparation failed" message={error} />
        {report && result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="mode" value={String(report.mode ?? "—")} />
              <Stat label="input / output atoms" value={`${report.input_atoms ?? 0} / ${report.output_atoms ?? 0}`} />
              <Stat label="residues / chains" value={`${report.residues ?? 0} / ${(report.chains ?? []).join(",") || "—"}`} />
              <Stat label="removed (water/het/alt/H)" value={`${report.waters_removed ?? 0}/${report.hetatm_removed ?? 0}/${report.altloc_removed ?? 0}/${report.hydrogens_removed ?? 0}`} />
            </div>
            {report.bad_residues_removed ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Removed {report.bad_residues_removed} bad residue(s): {(report.bad_residue_ids ?? []).join(", ")}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Atom types: {atomTypes.map(([type, count]) => `${type} ${count}`).join(" · ") || "—"} · charge mean{" "}
              {report.charge_mean === undefined ? "—" : report.charge_mean.toFixed(3)} (min {report.charge_min?.toFixed(3) ?? "—"}, max {report.charge_max?.toFixed(3) ?? "—"})
            </p>
            {report.notes && report.notes.length > 0 ? (
              <ul className="list-disc pl-4 text-[11px] text-muted-foreground">
                {report.notes.slice(0, 5).map((note, i) => <li key={i}>{note}</li>)}
              </ul>
            ) : null}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadText("receptor.pdbqt", result.pdbqtText)}
                disabled={!result.pdbqtText}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="size-3.5" aria-hidden />
                Download receptor PDBQT
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {result.pdbqtText.split("\n").length} line(s) · {(result.pdbqtText.length / 1024).toFixed(1)} KB
              </span>
            </div>
            <Textarea value={result.pdbqtText} readOnly className="max-h-40 font-mono text-[10px]" aria-label="Prepared receptor PDBQT" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Vina campaign wizard                                                */
/* ------------------------------------------------------------------ */

interface CampaignResponse {
  preview: {
    center_angstrom?: number[];
    size_angstrom?: number[];
    ligands?: number;
    matching_existing_pairs?: number;
    remaining_if_skip_existing?: number;
    output_name_collisions?: number;
    engine?: { status?: string; prefix?: string[] | null; reason?: string };
    warnings?: string[];
    other_config_directives?: Record<string, string>;
  };
  configText: string;
  ligandFiles: string[];
  commands: string[];
  executed: boolean;
  note: string;
}

function CampaignWizardCard() {
  const [ligandNames, setLigandNames] = useState("aspirin.pdbqt\ncaffeine.pdbqt\nibuprofen.pdbqt");
  const [centerX, setCenterX] = useState("0");
  const [centerY, setCenterY] = useState("0");
  const [centerZ, setCenterZ] = useState("0");
  const [sizeX, setSizeX] = useState("20");
  const [sizeY, setSizeY] = useState("20");
  const [sizeZ, setSizeZ] = useState("20");
  const [exhaustiveness, setExhaustiveness] = useState("8");
  const [numModes, setNumModes] = useState("9");
  const [seed, setSeed] = useState("42");
  const [cpu, setCpu] = useState("");
  const [vinaBin, setVinaBin] = useState("vina");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CampaignResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const data = await postStudio<CampaignResponse>({
        action: "campaign_plan",
        ligandNames,
        centerX: Number.parseFloat(centerX),
        centerY: Number.parseFloat(centerY),
        centerZ: Number.parseFloat(centerZ),
        sizeX: Number.parseFloat(sizeX),
        sizeY: Number.parseFloat(sizeY),
        sizeZ: Number.parseFloat(sizeZ),
        exhaustiveness,
        numModes,
        seed,
        cpu: cpu.trim() || undefined,
        vinaBin,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Play className="size-4 shrink-0" aria-hidden />
          Vina campaign wizard
        </CardTitle>
        <CardDescription>
          Review-then-launch wizard: set the search box and simple Vina options, paste the
          ligand file list, and get the toolkit campaign preview — box geometry, ligand
          count, name collisions, engine status, warnings, the generated config and the
          per-ligand command plan. The browser never executes the external engine.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-1">
            <Label htmlFor="campaign-ligands" className="text-xs">Ligand file names — one per line</Label>
            <Textarea
              id="campaign-ligands"
              value={ligandNames}
              onChange={(e) => setLigandNames(e.target.value)}
              className="min-h-32 font-mono text-xs"
              spellCheck={false}
            />
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label htmlFor="campaign-exh" className="text-xs">Exhaustiveness</Label>
                <Input id="campaign-exh" value={exhaustiveness} onChange={(e) => setExhaustiveness(e.target.value)} inputMode="numeric" className="h-8 font-mono text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="campaign-modes" className="text-xs">Num modes</Label>
                <Input id="campaign-modes" value={numModes} onChange={(e) => setNumModes(e.target.value)} inputMode="numeric" className="h-8 font-mono text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="campaign-seed" className="text-xs">Seed</Label>
                <Input id="campaign-seed" value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" className="h-8 font-mono text-xs" />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium">Search box</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["cx", "center X", centerX, setCenterX],
                ["cy", "center Y", centerY, setCenterY],
                ["cz", "center Z", centerZ, setCenterZ],
                ["sx", "size X", sizeX, setSizeX],
                ["sy", "size Y", sizeY, setSizeY],
                ["sz", "size Z", sizeZ, setSizeZ],
              ] as const).map(([id, label, value, setter]) => (
                <div key={id} className="space-y-1">
                  <Label htmlFor={`campaign-${id}`} className="text-[11px] text-muted-foreground">{label} (Å)</Label>
                  <Input id={`campaign-${id}`} value={value} onChange={(e) => setter(e.target.value)} inputMode="decimal" className="h-8 font-mono text-xs" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="campaign-bin" className="text-xs">Vina executable name</Label>
                <Input id="campaign-bin" value={vinaBin} onChange={(e) => setVinaBin(e.target.value)} className="h-8 font-mono text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="campaign-cpu" className="text-xs">CPU (optional)</Label>
                <Input id="campaign-cpu" value={cpu} onChange={(e) => setCpu(e.target.value)} className="h-8 font-mono text-xs" placeholder="auto" />
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Boxes className="size-4" aria-hidden />}
            Review campaign plan
          </Button>
          {result ? (
            <>
              <Button variant="outline" onClick={() => downloadText("vina-plan.json", JSON.stringify(result, null, 2), "application/json")} className="h-9 gap-1.5">
                <Download className="size-4" aria-hidden />
                Download plan JSON
              </Button>
              <Button variant="outline" onClick={() => downloadText("vina.conf", result.configText)} className="h-9">
                Download vina.conf
              </Button>
            </>
          ) : null}
          <span className="text-[11px] text-muted-foreground">Plan only · external execution stays in the CLI.</span>
        </div>
        <ErrorBox title="Campaign review failed" message={error} />
        {result ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="ligands" value={String(result.preview.ligands ?? result.ligandFiles.length)} />
              <Stat label="existing output pairs" value={String(result.preview.matching_existing_pairs ?? 0)} />
              <Stat label="name collisions" value={String(result.preview.output_name_collisions ?? 0)} />
              <Stat label="engine" value={result.preview.engine?.status ?? "unknown"} />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium">Vina config</p>
                <Textarea value={result.configText} readOnly className="min-h-32 font-mono text-xs" aria-label="Generated Vina config" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium">Command plan ({result.commands.length})</p>
                <Textarea value={result.commands.join("\n")} readOnly className="min-h-32 font-mono text-[11px]" aria-label="Campaign command plan" />
              </div>
            </div>
            {result.preview.engine?.reason ? (
              <Alert>
                <TriangleAlert className="size-4" aria-hidden />
                <AlertDescription className="text-xs">
                  Engine note: {result.preview.engine.reason}
                </AlertDescription>
              </Alert>
            ) : null}
            {result.preview.warnings && result.preview.warnings.length > 0 ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
                <p className="font-medium">Review warnings</p>
                <ul className="mt-1 list-disc pl-4 text-[11px] text-muted-foreground">
                  {result.preview.warnings.map((warning, i) => <li key={i}>{warning}</li>)}
                </ul>
              </div>
            ) : null}
            <p className="text-[11px] text-muted-foreground">
              Executed: {result.executed ? "yes" : "no"} · {result.note}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function DockingExtras() {
  return (
    <div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
      <PoseRmsdCard />
      <PocketCard />
      <ReceptorCard />
      <CampaignWizardCard />
    </div>
  );
}
