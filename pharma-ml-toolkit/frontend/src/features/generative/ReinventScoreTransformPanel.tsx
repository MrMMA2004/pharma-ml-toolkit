import { useMemo, useState, type ChangeEvent } from "react";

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
  generativeApi,
  type ScoreTransformPreviewResult,
} from "@/services/generative/client";

const SAMPLE_SMILES = [
  "CCO",
  "CC(=O)Oc1ccccc1C(=O)O",
  "CC(=O)[O-].[Na+]",
  "O=C1C=CC(=O)C=C1",
  "Cc1ccc([N+](=O)[O-])cc1",
].join("\n");

const DEFAULT_COMPONENTS = [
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

const TRANSFORM_DEFAULTS: Readonly<Record<string, string>> = {
  Sigmoid: '{"low": 0, "high": 1, "k": 1}',
  ReverseSigmoid: '{"low": 0, "high": 1, "k": 1}',
  DoubleSigmoid: '{"low": 100, "high": 300, "k": 100}',
  Step: '{"low": 0, "high": 1}',
  LeftStep: '{"low": 1}',
  RightStep: '{"high": 1}',
  ExponentialDecay: '{"k": 1}',
};

function splitSmiles(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function numberText(value: number | null): string {
  return value === null || !Number.isFinite(value)
    ? "—"
    : Number(value.toPrecision(6)).toString();
}

/**
 * Explicit REINVENT4 raw-component -> score-transform preview.
 *
 * The transform math, RDKit descriptors, custom-alert objective and
 * molecule standardization all run in the production Python engine.
 * This panel only collects bounded inputs and renders its response.
 */
export function ReinventScoreTransformPanel() {
  const [smilesText, setSmilesText] = useState(SAMPLE_SMILES);
  const [component, setComponent] = useState("molecular_weight");
  const [transform, setTransform] = useState("DoubleSigmoid");
  const [paramsText, setParamsText] = useState(TRANSFORM_DEFAULTS.DoubleSigmoid ?? "{}");
  const [alertsText, setAlertsText] = useState("O=C1C=CC(=O)C=C1\n[N+](=O)[O-]");
  const [result, setResult] = useState<ScoreTransformPreviewResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const smiles = useMemo(() => splitSmiles(smilesText), [smilesText]);
  const paramsResult = useMemo(() => {
    try {
      const parsed: unknown = JSON.parse(paramsText || "{}");
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return { value: null, error: "Transform parameters must be a JSON object." };
      }
      const values = parsed as Record<string, unknown>;
      if (
        Object.values(values).some(
          (value) => typeof value !== "number" || !Number.isFinite(value),
        )
      ) {
        return { value: null, error: "Every transform parameter must be a finite JSON number." };
      }
      return { value: values as Record<string, number>, error: null };
    } catch {
      return { value: null, error: "Transform parameters contain invalid JSON." };
    }
  }, [paramsText]);

  const inputError =
    smiles.length === 0
      ? "Enter at least one SMILES string."
      : smiles.length > 50
        ? "The score-transform preview accepts at most 50 SMILES."
        : smiles.some((value) => value.length > 4096)
          ? "Each SMILES entry is limited to 4096 characters."
          : paramsResult.error;

  const componentOptions = result?.components.map((entry) => entry.key) ?? DEFAULT_COMPONENTS;

  const runPreview = async () => {
    if (inputError !== null || paramsResult.value === null) {
      setError(inputError ?? "Transform parameters are invalid.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const preview = await generativeApi.scoreTransformPreview({
        smiles,
        component,
        transform,
        params: paramsResult.value,
        alerts: alertsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
      });
      setResult(preview);
      if (!preview.components.some((entry) => entry.key === component)) {
        setComponent(preview.components[0]?.key ?? component);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const downloadCsv = async () => {
    if (result === null) return;
    setSaveBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveArtifact({
        artifact_id: result.artifact.artifact_id,
        filename: result.artifact.filename,
        sha256: result.artifact.sha256,
      });
      setNotice(
        saved.saved
          ? `Saved ${saved.filename}${saved.path ? ` to ${saved.path}` : ""}. Digest verification: ${saved.digest_verified === true ? "passed" : "not available"}.`
          : "The CSV save dialog was cancelled; no file was written.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaveBusy(false);
    }
  };

  const onTransformChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    setTransform(next);
    setParamsText(TRANSFORM_DEFAULTS[next] ?? "{}");
    setResult(null);
  };

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">REINVENT score transforms and standardization</CardTitle>
        <CardDescription>
          Preview the same numeric RDKit component and REINVENT4 score-transform objects used by the generative optimizers. Custom-alert SMARTS and molecule standardization are reported separately; they do not silently alter the scored input molecule.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            SMILES (one per line; maximum 50)
            <textarea
              aria-label="Score transform SMILES"
              value={smilesText}
              onChange={(event) => { setSmilesText(event.target.value); setResult(null); }}
              spellCheck={false}
              className="mt-1 min-h-28 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            Custom alert SMARTS (one per line; optional)
            <textarea
              aria-label="Custom alert SMARTS"
              value={alertsText}
              onChange={(event) => { setAlertsText(event.target.value); setResult(null); }}
              spellCheck={false}
              className="mt-1 min-h-28 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            Raw component
            <select
              aria-label="Raw RDKit component"
              value={component}
              onChange={(event) => {
                setComponent(event.target.value);
                setResult(null);
              }}
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
            >
              {componentOptions.map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            REINVENT numeric transform
            <select
              aria-label="REINVENT score transform"
              value={transform}
              onChange={onTransformChange}
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]"
            >
              {Object.keys(TRANSFORM_DEFAULTS).map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            Transform parameters (JSON)
            <input
              aria-label="Score transform parameters JSON"
              value={paramsText}
              onChange={(event) => { setParamsText(event.target.value); setResult(null); }}
              spellCheck={false}
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 font-mono text-xs text-[var(--color-foreground)]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void runPreview()} disabled={busy || inputError !== null}>
            {busy ? "Scoring…" : "Score and standardize"}
          </Button>
          {result !== null ? (
            <Button variant="outline" onClick={() => void downloadCsv()} disabled={saveBusy}>
              {saveBusy ? "Preparing verified CSV…" : "Download CSV"}
            </Button>
          ) : null}
          {result !== null ? (
            <span className="text-xs text-[var(--color-muted-foreground)]">
<<<<<<< HEAD
              <span>RDKit {result.rdkitVersion}</span> · {result.rows.filter((row) => row.ok).length} valid of {result.rows.length}
=======
              <span>RDKit {result.rdkitVersion}</span>
              <span> · {result.rows.filter((row) => row.ok).length} valid of {result.rows.length}</span>
>>>>>>> origin/feat/windows-md-gromacs-multiligand-import-2026-12-30
            </span>
          ) : null}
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
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Component</div>
                <div className="mt-1 text-sm font-semibold">{result.component_label} ({result.component_unit || "unitless"})</div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Transform</div>
                <div className="mt-1 text-sm font-semibold">{result.transform}</div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Custom alerts</div>
                <div className="mt-1 text-sm font-semibold">{result.alerts.length}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
              <table className="min-w-full text-xs">
                <thead className="bg-[var(--color-muted)]/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Input SMILES</th>
                    <th className="px-3 py-2 text-right">Raw</th>
                    <th className="px-3 py-2 text-right">Score</th>
                    <th className="px-3 py-2 text-left">Standardized SMILES</th>
                    <th className="px-3 py-2 text-left">Alerts</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.index} className="border-t border-[var(--color-border)] align-top">
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.smiles}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{numberText(row.raw)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{numberText(row.score)}</td>
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.standardized ?? "—"}</td>
                      <td className="max-w-44 break-all px-3 py-2">{row.alerts.length ? row.alerts.join(" · ") : "—"}</td>
                      <td className="px-3 py-2">
                        {row.ok ? (row.changed ? "Valid · standardized" : "Valid") : (row.error ?? "Invalid")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {result.scientific_note}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
