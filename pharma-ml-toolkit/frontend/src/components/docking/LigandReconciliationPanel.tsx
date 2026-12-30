import { useState } from "react";
import { GitCompareArrows } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  reconcileLigandLibraries,
  type LigandLibraryRecord,
  type LigandReconciliationResult,
} from "@/services/docking/ligandIdentity";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs";

const SAMPLE_LEFT = [
  "c1ccccc1 benzene_reference",
  "CCO ethanol_reference",
  "N[C@@H](C)C(=O)O alanine_stereo_A",
].join("\n");
const SAMPLE_RIGHT = [
  "C1=CC=CC=C1 benzene_alt_smiles",
  "OCC ethanol_alt_smiles",
  "N[C@H](C)C(=O)O alanine_stereo_B",
  "C1CC broken_structure",
].join("\n");

function parseLibrary(text: string, side: string): LigandLibraryRecord[] {
  return text.split(/\r?\n/).flatMap((line, index) => {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return [];
    const separator = trimmed.search(/\s/);
    const smiles = separator === -1 ? trimmed : trimmed.slice(0, separator);
    const name = separator === -1 ? side + " row " + (index + 1) : trimmed.slice(separator).trim();
    return [{ smiles, name }];
  });
}

export function LigandReconciliationPanel() {
  const [leftText, setLeftText] = useState(SAMPLE_LEFT);
  const [rightText, setRightText] = useState(SAMPLE_RIGHT);
  const [result, setResult] = useState<LigandReconciliationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const left = parseLibrary(leftText, "left");
      const right = parseLibrary(rightText, "right");
      if (left.length === 0 || right.length === 0) {
        throw new Error("Provide at least one SMILES record in each library.");
      }
      setResult(await reconcileLigandLibraries(left, right));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GitCompareArrows aria-hidden className="h-4 w-4" />
          Canonical Ligand Reconciliation
        </CardTitle>
        <CardDescription>
          Compare two ligand libraries using exact RDKit Standard InChI 1S identity. Enter one SMILES per line, optionally followed by a display name. Names, file names and molecular formula are never used as identity keys; stereochemistry is retained where specified.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            Reference library
            <textarea className={INPUT_CLASS} rows={7} value={leftText} onChange={(event) => setLeftText(event.target.value)} />
          </label>
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            Incoming library
            <textarea className={INPUT_CLASS} rows={7} value={rightText} onChange={(event) => setRightText(event.target.value)} />
          </label>
        </div>
        <Button size="sm" onClick={() => void run()} disabled={busy}>
          <GitCompareArrows aria-hidden className="mr-1 h-3.5 w-3.5" />
          {busy ? "Canonicalizing and reconciling…" : "Reconcile exact molecular identities"}
        </Button>
        {error !== null ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">{error}</p>
        ) : null}
        {result !== null ? (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-4">
              {[
                ["Exact matches", result.counts.exact_matches],
                ["Reference only", result.counts.left_only],
                ["Incoming only", result.counts.right_only],
                ["Rejected rows", result.counts.rejected],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-md border border-[var(--color-border)] p-2">
                  <p className="text-[11px] text-[var(--color-muted-foreground)]">{label}</p>
                  <p className="text-lg font-semibold tabular-nums">{Number(value).toLocaleString()}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Identity basis: {result.identity_basis}. Formula and names are metadata only. Standard InChI normalization is applied; no extra salt stripping, neutralization, tautomer enumeration or similarity matching is performed.
            </p>
            {result.matched.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Exact matches</p>
                {result.matched.map((match) => (
                  <div key={match.standard_inchi} className="rounded-md border border-[var(--color-border)] p-2 text-xs">
                    <p className="font-semibold">{match.molecular_formula} · {match.standard_inchi_key}</p>
                    <p className="text-[var(--color-muted-foreground)]">Reference: {match.left_records.map((record) => record.name).join(", ")}</p>
                    <p className="text-[var(--color-muted-foreground)]">Incoming: {match.right_records.map((record) => record.name).join(", ")}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {result.left_only.length > 0 || result.right_only.length > 0 ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {[
                  ["Reference only", result.left_only],
                  ["Incoming only", result.right_only],
                ].map(([label, entries]) => (
                  <div key={String(label)} className="rounded-md border border-[var(--color-border)] p-2 text-xs">
                    <p className="mb-1 font-semibold">{String(label)}</p>
                    {(entries as LigandReconciliationResult["left_only"]).map((entry) => (
                      <p key={entry.standard_inchi_key} className="break-all text-[var(--color-muted-foreground)]">
                        {entry.molecular_formula} · {entry.standard_inchi_key} · {entry.records.map((record) => record.name).join(", ")}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
            {result.rejected.length > 0 ? (
              <div className="rounded-md border border-[var(--color-destructive)]/40 p-2 text-xs">
                <p className="mb-1 font-semibold text-[var(--color-destructive)]">Rejected SMILES — not assigned an identity</p>
                {result.rejected.map((row) => (
                  <p key={row.side + "-" + row.row} className="break-all">{row.side} row {row.row}: {row.name} · {row.error}</p>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
