import { useState } from "react";
import { Dna, GitBranch, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import {
  moleculeSurgeryApi,
  type RingTopologyResponse,
  type ScaffoldHopResponse,
} from "@/services/generative/surgery";

type SurgeryMode = "topology" | "breed";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

function stageResult(
  result: RingTopologyResponse | ScaffoldHopResponse,
): StageResultPayload {
  if (result.mode === "topology") {
    return {
      title: "Molecule surgery — ring topology",
      rows: result.mutants.map((smiles, index) => ({
        mode: "ring-topology",
        source: result.source,
        mutant: index + 1,
        smiles,
      })),
      figures: [{
        id: "molecule-surgery-topology-grid",
        label: "Ring topology structure grid",
        description: result.summary,
        artifact: result.artifact,
      }],
    };
  }
  return {
    title: "Molecule surgery — scaffold-hop crossover",
    rows: [
      { role: "parent A", smiles: result.parent_a },
      { role: "parent B", smiles: result.parent_b },
      ...result.litter.map((smiles, index) => ({
        role: "child",
        child: index + 1,
        viable: smiles !== null,
        smiles,
        seed: result.seed,
      })),
    ],
    figures: [{
      id: "molecule-surgery-scaffold-hop-grid",
      label: "Scaffold-hop parent and child grid",
      description: result.summary,
      artifact: result.artifact,
    }],
  };
}

/**
 * The local-first migration of the Web Console surgery cards. The current
 * RDKit topology and scaffold-hop engines are shared; output is attached
 * to the existing Generate stage result and its managed artifact download.
 */
export function MoleculeSurgeryPanel({
  onResult,
}: {
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const [mode, setMode] = useState<SurgeryMode>("topology");
  const [smiles, setSmiles] = useState("C1CCNCC1");
  const [parentA, setParentA] = useState("CC(=O)Oc1ccccc1C(=O)O");
  const [parentB, setParentB] = useState("NC(=O)c1ccccc1");
  const [children, setChildren] = useState("4");
  const [seed, setSeed] = useState("42");
  const [minRingSize, setMinRingSize] = useState("5");
  const [maxRingSize, setMaxRingSize] = useState("8");
  const [maxSmilesLength, setMaxSmilesLength] = useState("120");
  const [minHeavyAtoms, setMinHeavyAtoms] = useState("3");
  const [result, setResult] = useState<RingTopologyResponse | ScaffoldHopResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invalidate = () => {
    setResult(null);
    setError(null);
    onResult(null);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      let response: RingTopologyResponse | ScaffoldHopResponse;
      if (mode === "topology") {
        response = await moleculeSurgeryApi.topology({
          mode: "topology",
          smiles: smiles.trim(),
          min_ring_size: Number(minRingSize),
          max_ring_size: Number(maxRingSize),
        });
      } else {
        response = await moleculeSurgeryApi.breed({
          mode: "breed",
          parent_a: parentA.trim(),
          parent_b: parentB.trim(),
          children: Number(children),
          seed: Number(seed),
          max_smiles_length: Number(maxSmilesLength),
          min_heavy_atoms: Number(minHeavyAtoms),
        });
      }
      setResult(response);
      onResult(stageResult(response));
    } catch (caught) {
      setResult(null);
      onResult(null);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Dna aria-hidden className="h-4 w-4" />
          Molecule surgery
        </CardTitle>
        <CardDescription>
          Experimental ring-topology enumeration and seeded BREED-style scaffold-hop crossover. Both use the installed RDKit engines. Generated structures are hypotheses, not synthesis, activity, safety or clinical predictions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className={LABEL_CLASS}>Operation
          <select
            className={INPUT_CLASS}
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as SurgeryMode);
              invalidate();
            }}
          >
            <option value="topology">Ring topology moves</option>
            <option value="breed">Breed two molecules (scaffold hop)</option>
          </select>
        </label>
        {mode === "topology" ? (
          <div className="grid gap-3 md:grid-cols-3">
            <label className={LABEL_CLASS + " md:col-span-3"}>Source SMILES
              <input
                className={INPUT_CLASS + " font-mono"}
                value={smiles}
                maxLength={300}
                onChange={(event) => {
                  setSmiles(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Minimum ring size
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={minRingSize}
                onChange={(event) => {
                  setMinRingSize(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Maximum ring size
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={maxRingSize}
                onChange={(event) => {
                  setMaxRingSize(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <p className="self-end text-xs text-[var(--color-muted-foreground)]">
              Saturated non-fused ring operations only; aromatic and fused/spiro rings are excluded by the domain engine.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <label className={LABEL_CLASS}>Parent A SMILES
              <textarea
                className={INPUT_CLASS + " min-h-20 font-mono"}
                value={parentA}
                maxLength={300}
                onChange={(event) => {
                  setParentA(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Parent B SMILES
              <textarea
                className={INPUT_CLASS + " min-h-20 font-mono"}
                value={parentB}
                maxLength={300}
                onChange={(event) => {
                  setParentB(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Children (1–8)
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={children}
                onChange={(event) => {
                  setChildren(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Random seed (0–999999)
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={seed}
                onChange={(event) => {
                  setSeed(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Maximum SMILES length
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={maxSmilesLength}
                onChange={(event) => {
                  setMaxSmilesLength(event.target.value);
                  invalidate();
                }}
              />
            </label>
            <label className={LABEL_CLASS}>Minimum heavy atoms
              <input
                className={INPUT_CLASS}
                inputMode="numeric"
                value={minHeavyAtoms}
                onChange={(event) => {
                  setMinHeavyAtoms(event.target.value);
                  invalidate();
                }}
              />
            </label>
          </div>
        )}
        <Button size="sm" onClick={() => void run()} disabled={busy}>
          {mode === "topology" ? (
            <RefreshCw aria-hidden className="h-3.5 w-3.5" />
          ) : (
            <GitBranch aria-hidden className="h-3.5 w-3.5" />
          )}
          {busy ? "Running RDKit operation…" : mode === "topology" ? "Enumerate ring moves" : "Create scaffold-hop litter"}
        </Button>
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {result !== null ? (
          <div role="status" className="rounded-md border border-[var(--color-border)] p-3 text-xs">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
              {result.summary}
            </p>
            <p className="mt-1 text-[var(--color-muted-foreground)]">
              RDKit {result.rdkit_version} · {result.grid_panels} structure panel(s) · grid artifact {result.artifact.filename}
            </p>
            <p className="mt-1 text-[var(--color-muted-foreground)]">
              Structure grid and all returned SMILES are available in the Generate stage result and download section.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
