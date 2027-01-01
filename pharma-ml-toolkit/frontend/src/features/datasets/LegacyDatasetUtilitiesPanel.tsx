import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import type { DatasetView } from "@/services/datasets/client";
import {
  legacyDatasetToolsApi,
  type AnnotateSmilesResult,
  type ApprovedDrugsResult,
  type TableCompareResult,
} from "@/services/datasets/legacyTools";

type UtilityMode = "compare" | "annotate" | "approved";

const fieldClass =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";

function DownloadButton({ artifact }: { readonly artifact: ArtifactView }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleDownload = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const download = await artifactsApi.download(artifact.artifact_id);
      if (download.digest_verified === false) {
        throw new Error("The downloaded bytes did not match the registered SHA-256 digest; saving was refused.");
      }
      const outcome = await saveDownloadedBlob(download, artifact.filename, artifact);
      setMessage(outcome.saved ? `Saved ${outcome.filename}` : "Save cancelled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleDownload()}>
        {busy ? "Preparing download…" : `Download ${artifact.filename}`}
      </Button>
      {message !== null ? (
        <span className="text-[11px] text-[var(--color-muted-foreground)]" role="status">{message}</span>
      ) : null}
    </div>
  );
}

export function LegacyDatasetUtilitiesPanel({
  datasets,
  selected,
}: {
  readonly datasets: readonly DatasetView[];
  readonly selected: DatasetView | null;
}) {
  const [mode, setMode] = useState<UtilityMode>("compare");
  const [otherDatasetId, setOtherDatasetId] = useState("");
  const [firstColumn, setFirstColumn] = useState("");
  const [secondColumn, setSecondColumn] = useState("");
  const [referenceNameColumn, setReferenceNameColumn] = useState("");
  const [referenceSmilesColumn, setReferenceSmilesColumn] = useState("");
  const [nameColumnsText, setNameColumnsText] = useState("");
  const [drugColumn, setDrugColumn] = useState("");
  const [approvalColumn, setApprovalColumn] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("approved");
  const [normalize, setNormalize] = useState(true);
  const [stripExtension, setStripExtension] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<TableCompareResult | null>(null);
  const [annotation, setAnnotation] = useState<AnnotateSmilesResult | null>(null);
  const [approved, setApproved] = useState<ApprovedDrugsResult | null>(null);

  const otherOptions = useMemo(
    () => datasets.filter((dataset) => dataset.dataset_id !== selected?.dataset_id),
    [datasets, selected?.dataset_id],
  );
  const otherDataset = otherOptions.find((dataset) => dataset.dataset_id === otherDatasetId) ?? null;

  useEffect(() => {
    if (!otherOptions.some((dataset) => dataset.dataset_id === otherDatasetId)) {
      setOtherDatasetId(otherOptions[0]?.dataset_id ?? "");
    }
  }, [otherOptions, otherDatasetId]);

  useEffect(() => {
    const sourceColumns = selected?.columns ?? [];
    const referenceColumns = otherDataset?.columns ?? [];
    if (!sourceColumns.includes(firstColumn)) setFirstColumn(sourceColumns[0] ?? "");
    if (!sourceColumns.includes(drugColumn)) {
      setDrugColumn(sourceColumns.find((column) => /drug|compound|name/i.test(column)) ?? sourceColumns[0] ?? "");
    }
    if (!sourceColumns.includes(approvalColumn)) {
      setApprovalColumn(sourceColumns.find((column) => /approval|status|regulatory/i.test(column)) ?? sourceColumns[1] ?? "");
    }
    if (!referenceColumns.includes(secondColumn)) setSecondColumn(referenceColumns[0] ?? "");
    if (!referenceColumns.includes(referenceNameColumn)) {
      setReferenceNameColumn(referenceColumns.find((column) => /name|ligand|compound|drug/i.test(column)) ?? referenceColumns[0] ?? "");
    }
    if (!referenceColumns.includes(referenceSmilesColumn)) {
      setReferenceSmilesColumn(referenceColumns.find((column) => /smiles/i.test(column)) ?? referenceColumns[1] ?? "");
    }
  }, [
    selected?.dataset_id,
    selected?.columns,
    otherDataset?.dataset_id,
    otherDataset?.columns,
    firstColumn,
    secondColumn,
    referenceNameColumn,
    referenceSmilesColumn,
    drugColumn,
    approvalColumn,
  ]);

  const resetResults = (next: UtilityMode) => {
    setMode(next);
    setError(null);
    setComparison(null);
    setAnnotation(null);
    setApproved(null);
  };

  const run = async () => {
    if (selected === null) return;
    setBusy(true);
    setError(null);
    setComparison(null);
    setAnnotation(null);
    setApproved(null);
    try {
      if (mode === "compare") {
        if (otherDataset === null || !firstColumn || !secondColumn) {
          throw new Error("Select two registered datasets and a name column on each side.");
        }
        setComparison(await legacyDatasetToolsApi.compare(selected.dataset_id, {
          secondDatasetId: otherDataset.dataset_id,
          column: firstColumn,
          secondColumn,
          normalize,
          stripExtension,
          lowercase,
        }));
      } else if (mode === "annotate") {
        const nameColumns = [...new Set(nameColumnsText.split(/[\n,;]+/).map((column) => column.trim()).filter(Boolean))];
        if (otherDataset === null || nameColumns.length === 0 || !referenceNameColumn || !referenceSmilesColumn) {
          throw new Error("Select a reference dataset, one or more source name columns, and the reference name/SMILES columns.");
        }
        setAnnotation(await legacyDatasetToolsApi.annotate(selected.dataset_id, {
          referenceDatasetId: otherDataset.dataset_id,
          nameColumns,
          referenceNameColumn,
          referenceSmilesColumn,
        }));
      } else {
        if (!drugColumn || !approvalColumn || approvalStatus.trim() === "") {
          throw new Error("Select drug and approval columns and enter the approval status to match.");
        }
        setApproved(await legacyDatasetToolsApi.approvedDrugs(selected.dataset_id, {
          drugColumn,
          approvalColumn,
          approvalStatus: approvalStatus.trim(),
        }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-testid="legacy-dataset-utilities">
      <CardHeader>
        <CardTitle className="text-base">Compare, annotate and approved-drug reports</CardTitle>
        <CardDescription>
          Uses registered datasets and the maintained Python engines. Outputs are separate, provenance-tagged artifacts; source datasets are never modified.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Dataset utility">
          <Button size="sm" variant={mode === "compare" ? "default" : "outline"} onClick={() => resetResults("compare")}>Compare tables</Button>
          <Button size="sm" variant={mode === "annotate" ? "default" : "outline"} onClick={() => resetResults("annotate")}>Annotate with SMILES</Button>
          <Button size="sm" variant={mode === "approved" ? "default" : "outline"} onClick={() => resetResults("approved")}>Approved drugs</Button>
        </div>

        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Select a registered dataset to use these utilities.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="legacy-source-dataset">Source dataset</label>
              <input id="legacy-source-dataset" className={fieldClass} value={selected.name} readOnly />
            </div>

            {mode !== "approved" ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-reference-dataset">Second / reference dataset</label>
                  <select id="legacy-reference-dataset" className={fieldClass} value={otherDatasetId} onChange={(event) => setOtherDatasetId(event.target.value)}>
                    {otherOptions.length === 0 ? <option value="">No other dataset registered</option> : null}
                    {otherOptions.map((dataset) => <option key={dataset.dataset_id} value={dataset.dataset_id}>{dataset.name}</option>)}
                  </select>
                </div>
              </>
            ) : null}

            {mode === "compare" ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-compare-first-column">First name column</label>
                  <select id="legacy-compare-first-column" className={fieldClass} value={firstColumn} onChange={(event) => setFirstColumn(event.target.value)}>
                    {selected.columns.map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-compare-second-column">Second name column</label>
                  <select id="legacy-compare-second-column" className={fieldClass} value={secondColumn} onChange={(event) => setSecondColumn(event.target.value)}>
                    {(otherDataset?.columns ?? []).map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
                <div className="col-span-full flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={normalize} onChange={(event) => setNormalize(event.target.checked)} />Normalize names</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={stripExtension} onChange={(event) => setStripExtension(event.target.checked)} disabled={!normalize} />Ignore filename extensions</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={lowercase} onChange={(event) => setLowercase(event.target.checked)} disabled={!normalize} />Ignore letter case</label>
                </div>
              </>
            ) : null}

            {mode === "annotate" ? (
              <>
                <div className="col-span-full space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-annotation-columns">Source name columns (comma or newline separated)</label>
                  <textarea id="legacy-annotation-columns" rows={2} className={fieldClass} value={nameColumnsText} onChange={(event) => setNameColumnsText(event.target.value)} placeholder="Ligand\nCompound name" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-reference-name">Reference name column</label>
                  <select id="legacy-reference-name" className={fieldClass} value={referenceNameColumn} onChange={(event) => setReferenceNameColumn(event.target.value)}>
                    {(otherDataset?.columns ?? []).map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-reference-smiles">Reference SMILES column</label>
                  <select id="legacy-reference-smiles" className={fieldClass} value={referenceSmilesColumn} onChange={(event) => setReferenceSmilesColumn(event.target.value)}>
                    {(otherDataset?.columns ?? []).map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
              </>
            ) : null}

            {mode === "approved" ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-drug-column">Drug-name column</label>
                  <select id="legacy-drug-column" className={fieldClass} value={drugColumn} onChange={(event) => setDrugColumn(event.target.value)}>
                    {selected.columns.map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-approval-column">Regulatory approval column</label>
                  <select id="legacy-approval-column" className={fieldClass} value={approvalColumn} onChange={(event) => setApprovalColumn(event.target.value)}>
                    {selected.columns.map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="legacy-approval-status">Approval status</label>
                  <input id="legacy-approval-status" className={fieldClass} value={approvalStatus} onChange={(event) => setApprovalStatus(event.target.value)} />
                </div>
              </>
            ) : null}
          </div>
        )}

        {error !== null ? <p role="alert" className="text-sm text-[var(--color-destructive,#b42318)]">{error}</p> : null}
        <Button onClick={() => void run()} disabled={selected === null || busy || (mode !== "approved" && otherDataset === null)}>
          {busy ? "Processing…" : mode === "compare" ? "Compare tables" : mode === "annotate" ? "Annotate and export" : "Generate approved-drug reports"}
        </Button>

        {comparison !== null ? (
          <div className="space-y-3" data-testid="legacy-table-comparison-result">
            <p className="text-sm font-medium">
              {comparison.summary.common.toLocaleString()} common · {comparison.summary.only_in_a.toLocaleString()} first only · {comparison.summary.only_in_b.toLocaleString()} second only
            </p>
            <p className="text-xs text-[var(--color-muted-foreground)]">{comparison.identity_semantics}. Do not interpret a matching name as proof of chemical identity.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {([
                ["Common", comparison.rows.common, comparison.truncated.common],
                ["First only", comparison.rows.only_in_first, comparison.truncated.only_in_first],
                ["Second only", comparison.rows.only_in_second, comparison.truncated.only_in_second],
              ] as const).map(([title, rows, truncated]) => (
                <div key={title} className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="mb-2 text-xs font-semibold">{title}</p>
                  <div className="max-h-32 overflow-auto space-y-1 text-xs font-mono">
                    {rows.length ? rows.map((name) => <div key={name}>{name}</div>) : <span className="text-[var(--color-muted-foreground)]">No entries</span>}
                  </div>
                  {truncated ? <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">Preview capped at 50; full result is in the CSV.</p> : null}
                </div>
              ))}
            </div>
            <DownloadButton artifact={comparison.artifact} />
          </div>
        ) : null}

        {annotation !== null ? (
          <div className="space-y-2" data-testid="legacy-smiles-annotation-result">
            <p className="text-sm font-medium">{annotation.rows.toLocaleString()} rows · {annotation.added_columns.length} SMILES column(s) added · {annotation.mapped_cells.toLocaleString()} mapped cell(s)</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">{annotation.unmatched_cells.toLocaleString()} blank/unmatched cell(s) remain empty; the registered source datasets were not changed.</p>
            <DownloadButton artifact={annotation.artifact} />
          </div>
        ) : null}

        {approved !== null ? (
          <div className="space-y-3" data-testid="legacy-approved-drugs-result">
            <p className="text-sm font-medium">{approved.count.toLocaleString()} unique approved drug name(s) found.</p>
            <div className="max-h-40 overflow-auto rounded-md border border-[var(--color-border)] p-3 font-mono text-xs space-y-1">
              {approved.drug_names.map((name) => <div key={name}>{name}</div>)}
              {approved.truncated ? <p className="pt-2 text-[var(--color-muted-foreground)]">Display capped at 100; CSV and DOCX contain the complete list.</p> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <DownloadButton artifact={approved.csv_artifact} />
              <DownloadButton artifact={approved.docx_artifact} />
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
