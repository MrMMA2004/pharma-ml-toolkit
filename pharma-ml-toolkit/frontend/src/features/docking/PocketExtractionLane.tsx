import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  dockingApi,
  type PocketExtractionResponse,
} from "@/services/docking/client";

interface Props {
  readonly proteinPdbText: string;
  readonly onResult?: (result: PocketExtractionResponse | null) => void;
}

function parseCoordinates(text: string): number[][] {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const values = line.split(/[\s,]+/).map(Number);
      if (values.length !== 3 || !values.every(Number.isFinite)) {
        throw new Error(
          `Ligand coordinate row ${index + 1} must contain exactly three finite values: x y z (Å).`,
        );
      }
      return values;
    });
  if (rows.length === 0) {
    throw new Error("Enter at least one ligand coordinate row (x y z, Å).");
  }
  if (rows.length > 500) {
    throw new Error("At most 500 ligand coordinate rows are accepted.");
  }
  return rows;
}

function explainError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function PocketExtractionLane({ proteinPdbText, onResult }: Props) {
  const [ligandText, setLigandText] = useState("");
  const [cutoffText, setCutoffText] = useState("5");
  const [keepWholeChains, setKeepWholeChains] = useState(false);
  const [includeHetatm, setIncludeHetatm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PocketExtractionResponse | null>(null);

  const run = async () => {
    setError(null);
    setResult(null);
    onResult?.(null);
    if (!proteinPdbText.trim()) {
      setError("Paste or import a receptor PDB/PDBQT structure first.");
      return;
    }
    const cutoff = Number(cutoffText);
    if (!Number.isFinite(cutoff) || cutoff <= 0 || cutoff > 50) {
      setError("Residue cutoff must be greater than 0 and no more than 50 Å.");
      return;
    }
    let coords: number[][];
    try {
      coords = parseCoordinates(ligandText);
    } catch (caught) {
      setError(explainError(caught));
      return;
    }
    setBusy(true);
    try {
      const response = await dockingApi.extractPocket({
        proteinPdbText,
        ligandCoords: coords,
        residueCutoff: cutoff,
        keepWholeChains,
        includeHetatm,
      });
      setResult(response);
      onResult?.(response);
    } catch (caught) {
      setError(explainError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-testid="docking-pocket-extraction">
      <CardHeader>
        <CardTitle className="text-base">Pocket extraction (MOAD rule)</CardTitle>
        <CardDescription>
          Extract protein residues within a distance cutoff of any ligand atom.
          Choose pocket residues only or retain every residue in a qualifying
          chain. This is a structure crop, not an automatic binding-site score
          and not the Grid Site pocket scan above.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="block space-y-1 text-xs">
          <span className="font-medium">Ligand coordinates — x y z per line (Å)</span>
          <textarea
            aria-label="Pocket ligand coordinates"
            rows={4}
            spellCheck={false}
            value={ligandText}
            onChange={(event) => setLigandText(event.target.value)}
            placeholder={"1.5 2.0 3.5\n2.5 2.0 4.0"}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
          />
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            Use coordinates in the same frame as the receptor. They may come
            from a crystal ligand, a prepared ligand pose, or a docking pose.
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs">
            Residue cutoff (Å)
            <input
              aria-label="Pocket residue cutoff"
              type="number"
              min="0.001"
              max="50"
              step="0.5"
              value={cutoffText}
              onChange={(event) => setCutoffText(event.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={keepWholeChains}
              onChange={(event) => setKeepWholeChains(event.target.checked)}
            />
            Keep whole qualifying chains
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={includeHetatm}
              onChange={(event) => setIncludeHetatm(event.target.checked)}
            />
            Include HETATM records
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => void run()}
            disabled={busy || proteinPdbText.trim() === ""}
          >
            {busy ? "Extracting pocket…" : "Extract pocket PDB"}
          </Button>
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            Uses POST /api/v1/docking/pocket/extract.
          </span>
        </div>
        {error !== null ? (
          <p role="alert" className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-xs">
            {error}
          </p>
        ) : null}
        {result !== null ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3" data-testid="docking-pocket-result">
            <div className="grid gap-2 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-[var(--color-muted-foreground)]">Residues</div>
                <div className="text-lg font-semibold tabular-nums">{result.residues.length}</div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-muted-foreground)]">Chains</div>
                <div className="text-lg font-semibold">{result.chains.join(", ") || "—"}</div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-muted-foreground)]">Atoms retained</div>
                <div className="text-lg font-semibold tabular-nums">{result.n_atoms}</div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-muted-foreground)]">Closest ligand distance</div>
                <div className="text-lg font-semibold tabular-nums">{result.min_ligand_distance.toFixed(3)} Å</div>
              </div>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Residue IDs: {result.residues.map((row) => `${row[0] || "?"}:${row[1]}${row[2]}`).join(", ")}
            </p>
            <p className="text-xs">
              <span className="font-medium">Registered artifact:</span>{" "}
              {result.artifact.filename} · {result.artifact.size_bytes.toLocaleString("en-US")} bytes · SHA-256{" "}
              <span className="font-mono">{result.artifact.sha256.slice(0, 16)}…</span>
            </p>
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              The pocket PDB is attached to this Receptor stage's Visualization/Download result panel below.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
