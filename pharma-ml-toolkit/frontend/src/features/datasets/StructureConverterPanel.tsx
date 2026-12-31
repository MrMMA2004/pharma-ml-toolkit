import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { saveArtifact } from "@/services/artifacts/download";
import {
  chemistryApi,
  type StructureConvertResult,
} from "@/services/chemistry/client";

const SAMPLE_INPUT = [
  "CCO\tethanol",
  "CCN\tethylamine",
  "c1ccccc1\tbenzene",
  "C1(\tinvalid-example",
].join("\n");

type OutputMode = "smiles" | "tautomer" | "sdf3d";

interface ParsedInput {
  readonly smiles: string[];
  readonly names: string[];
}

function parseInput(text: string): ParsedInput {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  const parsed = rows.map((line, index) => {
    const parts = line.split(/\s+/);
    const smiles = parts[0] ?? "";
    const name = parts.slice(1).join(" ").trim() || "molecule_" + (index + 1);
    return { smiles, name };
  });
  return {
    smiles: parsed.map((row) => row.smiles),
    names: parsed.map((row) => row.name),
  };
}

/**
 * Dataset-owned canonical/tautomer/3D structure conversion.
 * No filesystem path is accepted: the Python engine registers the SMI/SDF
 * result as a SHA-256 artifact and the desktop save broker owns the file.
 */
export function StructureConverterPanel() {
  const [inputText, setInputText] = useState(SAMPLE_INPUT);
  const [output, setOutput] = useState<OutputMode>("smiles");
  const [numConfsText, setNumConfsText] = useState("3");
  const [canonicalize, setCanonicalize] = useState(true);
  const [seedText, setSeedText] = useState("65293");
  const [result, setResult] = useState<StructureConvertResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const parsed = useMemo(() => parseInput(inputText), [inputText]);
  const numConfs = Number(numConfsText);
  const seed = Number(seedText);
  const inputError =
    parsed.smiles.length === 0
      ? "Enter at least one SMILES record."
      : parsed.smiles.length > 30
        ? "The structure converter accepts at most 30 molecules."
        : parsed.smiles.some((smiles) => smiles.length > 4096)
          ? "Each SMILES entry is limited to 4,096 characters."
          : output === "sdf3d" &&
              (!Number.isInteger(numConfs) || numConfs < 1 || numConfs > 20)
            ? "Conformers per molecule must be an integer from 1 to 20."
            : output === "sdf3d" &&
                (!Number.isInteger(seed) || seed < 1 || seed > 2_147_483_647)
              ? "The random seed must be an integer from 1 to 2,147,483,647."
              : null;

  async function runConversion() {
    if (inputError !== null) {
      setError(inputError);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const converted = await chemistryApi.convertStructures({
        smiles: parsed.smiles,
        names: parsed.names,
        output,
        numConfs: output === "sdf3d" ? numConfs : 3,
        canonicalize,
        seed: output === "sdf3d" ? seed : 0xF00D,
      });
      setResult(converted);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function downloadOutput() {
    if (result?.artifact == null) return;
    const artifact = result.artifact;
    setSaveBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveArtifact({
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        sha256: artifact.sha256,
      });
      setNotice(
        saved.saved
          ? "Saved " + saved.filename + ". SHA-256 verification: " +
              (saved.digest_verified === true ? "passed" : "not available") + "."
          : "The Save As dialog was cancelled; no file was written.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaveBusy(false);
    }
  }

  return (
    <Card className="mt-4" data-testid="structure-converter-panel">
      <CardHeader>
        <CardTitle className="text-base">Molecular structure converter</CardTitle>
        <CardDescription>
          Convert a bounded SMILES list to canonical SMILES, canonical tautomers
          or deterministic 3D multi-conformer SDF. Use one molecule per line;
          an optional name may follow the SMILES. Invalid rows are reported.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
          SMILES list (maximum 30; optional molecule name after the SMILES)
          <textarea
            aria-label="Structure converter SMILES input"
            value={inputText}
            onChange={(event) => {
              setInputText(event.target.value);
              setResult(null);
              setError(null);
              setNotice(null);
            }}
            spellCheck={false}
            className="mt-1 min-h-32 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex min-w-0 flex-col gap-1 text-xs">
            Output format
            <select
              aria-label="Structure output format"
              value={output}
              onChange={(event) => {
                setOutput(event.target.value as OutputMode);
                setResult(null);
                setError(null);
              }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-sm"
            >
              <option value="smiles">Canonical SMILES (.smi)</option>
              <option value="tautomer">Canonical tautomer (.smi)</option>
              <option value="sdf3d">3D conformers (.sdf)</option>
            </select>
          </label>

          {output === "sdf3d" ? (
            <>
              <label className="flex min-w-0 flex-col gap-1 text-xs">
                Conformers per molecule
                <input
                  aria-label="Conformers per molecule"
                  type="number"
                  min={1}
                  max={20}
                  step={1}
                  value={numConfsText}
                  onChange={(event) => {
                    setNumConfsText(event.target.value);
                    setResult(null);
                  }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-sm"
                />
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-xs">
                <input
                  type="checkbox"
                  checked={canonicalize}
                  onChange={(event) => {
                    setCanonicalize(event.target.checked);
                    setResult(null);
                  }}
                  className="h-4 w-4 rounded border-[var(--color-border)]"
                />
                Canonicalize tautomer before embedding
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-xs">
                ETKDGv3 random seed
                <input
                  aria-label="ETKDGv3 random seed"
                  type="number"
                  min={1}
                  max={2_147_483_647}
                  step={1}
                  value={seedText}
                  onChange={(event) => {
                    setSeedText(event.target.value);
                    setResult(null);
                  }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-sm"
                />
              </label>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void runConversion()} disabled={busy || inputError !== null}>
            {busy ? "Converting…" : "Run structure conversion"}
          </Button>
          {result?.artifact != null ? (
            <Button variant="outline" onClick={() => void downloadOutput()} disabled={saveBusy}>
              {saveBusy ? "Preparing verified file…" : "Download " + result.artifact.filename}
            </Button>
          ) : null}
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {parsed.smiles.length}/30 records · RDKit-backed
          </span>
        </div>

        {inputError !== null ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">{inputError}</p>
        ) : null}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-3 py-2 text-sm">
            {error}
          </div>
        ) : null}
        {notice !== null ? (
          <div role="status" className="rounded-md border border-[var(--color-border)] px-3 py-2 text-sm">
            {notice}
          </div>
        ) : null}

        {result !== null ? (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Converted molecules</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">{result.nValid}/{result.nInput}</div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">3D models</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {result.output === "sdf3d" ? `${result.nModels}/30` : "Not applicable"}
                </div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Output</div>
                <div className="mt-1 text-sm font-semibold">{result.artifact?.filename ?? "No valid output file"}</div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">RDKit version</div>
                <div className="mt-1 text-sm font-semibold">{result.rdkitVersion}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
              <table className="min-w-full text-xs">
                <thead className="bg-[var(--color-muted)]/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Molecule</th>
                    <th className="px-3 py-2 text-left">Input SMILES</th>
                    <th className="px-3 py-2 text-left">Output / conformers</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.index} className="border-t border-[var(--color-border)] align-top">
                      <td className="px-3 py-2">{row.name}</td>
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.input}</td>
                      <td className="max-w-64 break-all px-3 py-2 font-mono">{row.output ?? "—"}</td>
                      <td className="max-w-64 px-3 py-2">
                        {row.ok ? "Converted" : (row.error ?? "Conversion failed")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.notes.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--color-muted-foreground)]">
                {result.notes.map((note, index) => <li key={index}>{note}</li>)}
              </ul>
            ) : null}
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {result.scientificNote}
            </p>
            {result.artifact !== null ? (
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                SHA-256 {result.artifact.sha256.slice(0, 16)}… · seed {result.seed}
              </p>
            ) : (
              <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
                No structure artifact was created because every input row failed conversion.
              </p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
