/**
 * part35 Phase 4 queue item 8 — the offline-first connector panel in
 * the Datasets Import stage.
 *
 * A local PubChem compound CSV dump is uploaded through
 * `POST /api/v1/connectors/pubchem/import`; the backend maps the
 * source columns with `pharmaml.connectors`, caches the mapped table
 * as a downloadable CSV artifact, and registers it as a dataset only
 * when a target column is chosen. The panel never calls a remote
 * service and never invents a target.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { saveArtifact } from "@/services/artifacts/download";
import { ApiError } from "@/services/api/client";
import {
  connectorsApi,
  type PubchemImportResult,
} from "@/services/connectors/client";
import { fmtN, useTranslation } from "@/services/i18n";

export interface ConnectorsPanelProps {
  /** Called with the new dataset id after a target-backed import. */
  readonly onImported?: (datasetId: string) => void;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function Cell({ value }: { readonly value: unknown }) {
  if (value === null || value === undefined || value === "") return <>—</>;
  if (typeof value === "number") {
    return <>{Number.isInteger(value) ? String(value) : value.toFixed(3)}</>;
  }
  return <>{String(value)}</>;
}

export function ConnectorsPanel({ onImported }: ConnectorsPanelProps) {
  const { t } = useTranslation();
  const s = t.datasetsConnectors;
  const [file, setFile] = useState<File | null>(null);
  const [smilesColumn, setSmilesColumn] = useState("SMILES");
  const [cidColumn, setCidColumn] = useState("CID");
  const [nameColumn, setNameColumn] = useState("IUPACName");
  const [formulaColumn, setFormulaColumn] = useState("MolecularFormula");
  const [weightColumn, setWeightColumn] = useState("MolecularWeight");
  const [inchiColumn, setInchiColumn] = useState("InChI");
  const [inchiKeyColumn, setInchiKeyColumn] = useState("InChIKey");
  const [target, setTarget] = useState("");
  const [task, setTask] = useState<"" | "classification" | "regression">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PubchemImportResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleImport = async () => {
    if (file === null) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setSaveError(null);
    try {
      const answer = await connectorsApi.importPubchemCsv(file, {
        smilesColumn,
        cidColumn,
        nameColumn,
        molecularFormulaColumn: formulaColumn,
        molecularWeightColumn: weightColumn,
        inchiColumn,
        inchiKeyColumn,
        target,
        task,
      });
      setResult(answer);
    } catch (caught: unknown) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    if (result === null) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveArtifact({
        artifact_id: result.artifact.artifact_id,
        filename: result.artifact.filename,
        sha256: result.artifact.sha256,
      });
    } catch (caught: unknown) {
      setSaveError(describeError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label={s.title}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">
        {s.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.methodNote}
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.fileLabel}
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-[var(--color-primary)] file:px-2 file:py-1 file:text-xs file:font-medium file:text-[var(--color-primary-foreground)]"
          />
        </label>
        <Button disabled={file === null || busy} onClick={() => void handleImport()}>
          {busy ? s.importingLabel : s.importButton}
        </Button>
      </div>

      <p className="mt-3 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.mappingNote}
      </p>
      <div className="mt-2 grid gap-2 md:grid-cols-4">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.smilesColumnLabel}
          <input
            value={smilesColumn}
            onChange={(event) => setSmilesColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.cidColumnLabel}
          <input
            value={cidColumn}
            onChange={(event) => setCidColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.nameColumnLabel}
          <input
            value={nameColumn}
            onChange={(event) => setNameColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.molecularFormulaColumnLabel}
          <input
            value={formulaColumn}
            onChange={(event) => setFormulaColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.molecularWeightColumnLabel}
          <input
            value={weightColumn}
            onChange={(event) => setWeightColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.inchiColumnLabel}
          <input
            value={inchiColumn}
            onChange={(event) => setInchiColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.inchiKeyColumnLabel}
          <input
            value={inchiKeyColumn}
            onChange={(event) => setInchiKeyColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.targetLabel}
          <input
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder={s.targetPlaceholder}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.taskLabel}
          <select
            value={task}
            onChange={(event) =>
              setTask(event.target.value as "" | "classification" | "regression")
            }
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.taskAutoOption}</option>
            <option value="classification">{s.taskClassificationOption}</option>
            <option value="regression">{s.taskRegressionOption}</option>
          </select>
        </label>
      </div>

      {error !== null ? (
        <div role="alert" className="mt-3">
          <p className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-xs text-[var(--color-destructive)]">
            {error}
          </p>
        </div>
      ) : null}

      {result !== null ? (
        <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p role="status" className="text-xs text-[var(--color-foreground)]">
            {fmtN(s.summaryTemplate, [
              String(result.rows_in),
              String(result.rows_out),
              String(result.rows_dropped_missing_smiles),
            ])}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            {s.mappedColumnsLabel}: {result.columns.join(", ")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {s.artifactLabel}: {result.artifact.filename} ({result.artifact.size_bytes} B)
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => void handleDownload()}
            >
              {saving ? s.downloadingLabel : s.downloadButton}
            </Button>
          </div>
          {saveError !== null ? (
            <p
              role="alert"
              className="mt-2 text-xs text-[var(--color-destructive)]"
            >
              {saveError}
            </p>
          ) : null}
          {result.dataset !== null ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {s.datasetLabel}: {result.dataset.name} ({result.dataset.dataset_id}) ·{" "}
                {result.dataset.shape[0]} × {result.dataset.shape[1]}
              </span>
              {onImported !== undefined ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImported(result.dataset!.dataset_id)}
                >
                  {s.selectDatasetButton}
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
              {s.noDatasetNote}
            </p>
          )}
          <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
            {s.previewTitle}
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr>
                  {result.columns.map((column) => (
                    <th
                      key={column}
                      className="border-b border-[var(--color-border)] px-2 py-1 font-medium text-[var(--color-muted-foreground)]"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.preview.map((row, index) => (
                  <tr key={index}>
                    {result.columns.map((column) => (
                      <td
                        key={column}
                        className="border-b border-[var(--color-border)]/50 px-2 py-1"
                      >
                        <Cell value={row[column]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
