import { useEffect, useState } from "react";
import { Database, GitCompareArrows, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  datasetsApi,
  type DatasetColumnsResult,
  type DatasetView,
} from "@/services/datasets/client";
import {
  reconcileLigandLibraries,
  type LigandLibraryRecord,
  type LigandReconciliationResult,
} from "@/services/docking/ligandIdentity";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs";
const FIELD_CLASS =
  "mt-1 w-full min-w-0 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";
const MAX_RECONCILIATION_ROWS = 500;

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

type SourceMode = "paste" | "datasets";

interface DatasetReadSummary {
  readonly datasetName: string;
  readonly rowsAvailable: number;
  readonly rowsSelected: number;
  readonly recordsSubmitted: number;
  readonly blankSmilesSkipped: number;
}

interface DatasetLibraryRead {
  readonly records: readonly LigandLibraryRecord[];
  readonly summary: DatasetReadSummary;
}

function parseLibrary(text: string, side: string): LigandLibraryRecord[] {
  return text.split(/\r?\n/).flatMap((line, index) => {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return [];
    const separator = trimmed.search(/\s/);
    const smiles = separator === -1 ? trimmed : trimmed.slice(0, separator);
    const name =
      separator === -1
        ? side + " row " + (index + 1)
        : trimmed.slice(separator).trim();
    return [{ smiles, name }];
  });
}

function guessSmilesColumn(dataset: DatasetView | null): string {
  if (dataset === null) return "";
  const preferred = new Set([
    "smiles",
    "canonicalsmiles",
    "isomericsmiles",
    "ligandsmiles",
    "molecularsmiles",
  ]);
  return (
    dataset.columns.find((column) =>
      preferred.has(column.toLowerCase().replace(/[\s_-]/g, "")),
    ) ?? ""
  );
}

function guessNameColumn(dataset: DatasetView | null): string {
  if (dataset === null) return "";
  const preferred = ["ligand", "compound", "molecule", "name", "id"];
  for (const candidate of preferred) {
    const match = dataset.columns.find(
      (column) => column.toLowerCase().trim() === candidate,
    );
    if (match) return match;
  }
  return "";
}

async function readDatasetLibrary(
  dataset: DatasetView,
  smilesColumn: string,
  nameColumn: string,
  limit: number,
): Promise<DatasetLibraryRead> {
  if (!dataset.columns.includes(smilesColumn)) {
    throw new Error(
      "The selected SMILES column is not present in dataset " + dataset.name + ".",
    );
  }
  if (nameColumn !== "" && !dataset.columns.includes(nameColumn)) {
    throw new Error(
      "The selected display-name column is not present in dataset " +
        dataset.name +
        ".",
    );
  }

  const selectedColumns = [...new Set(
    [smilesColumn, nameColumn].filter((column) => column !== ""),
  )];
  const pulled: DatasetColumnsResult = await datasetsApi.columns(
    dataset.dataset_id,
    selectedColumns,
    { limit, sampling: "head" },
  );
  if (
    pulled.dataset_id !== dataset.dataset_id ||
    pulled.sampling_method !== "head" ||
    pulled.returned < 0 ||
    pulled.returned > limit ||
    pulled.row_index.length !== pulled.returned
  ) {
    throw new Error(
      "The dataset column response did not preserve its requested dataset and row order.",
    );
  }

  const smilesValues = pulled.values[smilesColumn];
  const nameValues = nameColumn === "" ? null : pulled.values[nameColumn];
  if (!Array.isArray(smilesValues) || smilesValues.length !== pulled.returned) {
    throw new Error(
      "The selected SMILES column was not returned as an aligned value array.",
    );
  }
  if (
    nameColumn !== "" &&
    (!Array.isArray(nameValues) || nameValues.length !== pulled.returned)
  ) {
    throw new Error(
      "The selected display-name column was not returned as an aligned value array.",
    );
  }

  const records: LigandLibraryRecord[] = [];
  let blankSmilesSkipped = 0;
  for (let index = 0; index < pulled.returned; index += 1) {
    const rawSmiles = smilesValues[index];
    const smiles =
      rawSmiles === null || rawSmiles === undefined
        ? ""
        : String(rawSmiles).trim();
    if (smiles === "") {
      blankSmilesSkipped += 1;
      continue;
    }
    const rawName = nameValues === null ? null : nameValues[index];
    const displayName =
      rawName === null || rawName === undefined || String(rawName).trim() === ""
        ? "row " + String(pulled.row_index[index])
        : String(rawName).trim();
    records.push({ name: displayName, smiles });
  }

  return {
    records,
    summary: {
      datasetName: dataset.name,
      rowsAvailable: pulled.n_rows,
      rowsSelected: pulled.returned,
      recordsSubmitted: records.length,
      blankSmilesSkipped,
    },
  };
}

function DatasetSourceFields({
  side,
  dataset,
  datasets,
  datasetId,
  smilesColumn,
  nameColumn,
  onDatasetChange,
  onSmilesColumnChange,
  onNameColumnChange,
}: {
  readonly side: "reference" | "incoming";
  readonly dataset: DatasetView | null;
  readonly datasets: readonly DatasetView[];
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly nameColumn: string;
  readonly onDatasetChange: (value: string) => void;
  readonly onSmilesColumnChange: (value: string) => void;
  readonly onNameColumnChange: (value: string) => void;
}) {
  const title = side === "reference" ? "Reference library" : "Incoming library";
  return (
    <section className="min-w-0 space-y-2 rounded-md border border-[var(--color-border)] p-3">
      <p className="text-sm font-semibold">{title}</p>
      <label className={LABEL_CLASS} htmlFor={side + "-dataset"}>
        {side === "reference" ? "Reference dataset" : "Incoming dataset"}
        <select
          id={side + "-dataset"}
          className={FIELD_CLASS}
          value={datasetId}
          onChange={(event) => onDatasetChange(event.target.value)}
        >
          <option value="">Select a dataset</option>
          {datasets.map((entry) => (
            <option key={entry.dataset_id} value={entry.dataset_id}>
              {entry.name} ({entry.shape[0].toLocaleString()} rows)
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL_CLASS} htmlFor={side + "-smiles-column"}>
        {side === "reference" ? "Reference SMILES column" : "Incoming SMILES column"}
        <select
          id={side + "-smiles-column"}
          className={FIELD_CLASS}
          value={smilesColumn}
          disabled={dataset === null}
          onChange={(event) => onSmilesColumnChange(event.target.value)}
        >
          <option value="">Select a SMILES column</option>
          {(dataset?.columns ?? []).map((column) => (
            <option key={column} value={column}>
              {column}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL_CLASS} htmlFor={side + "-name-column"}>
        {side === "reference"
          ? "Reference display-name column (optional)"
          : "Incoming display-name column (optional)"}
        <select
          id={side + "-name-column"}
          className={FIELD_CLASS}
          value={nameColumn}
          disabled={dataset === null}
          onChange={(event) => onNameColumnChange(event.target.value)}
        >
          <option value="">Use dataset row index</option>
          {(dataset?.columns ?? []).map((column) => (
            <option key={column} value={column}>
              {column}
            </option>
          ))}
        </select>
      </label>
      {dataset !== null ? (
        <p className="text-[11px] text-[var(--color-muted-foreground)]">
          {dataset.shape[0].toLocaleString()} rows · {dataset.columns.length} columns
          {dataset.sha256 ? " · source SHA-256 recorded" : ""}
        </p>
      ) : null}
    </section>
  );
}

export function LigandReconciliationPanel() {
  const [sourceMode, setSourceMode] = useState<SourceMode>("paste");
  const [leftText, setLeftText] = useState(SAMPLE_LEFT);
  const [rightText, setRightText] = useState(SAMPLE_RIGHT);
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(false);
  const [datasetsError, setDatasetsError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [leftDatasetId, setLeftDatasetId] = useState("");
  const [rightDatasetId, setRightDatasetId] = useState("");
  const [leftSmilesColumn, setLeftSmilesColumn] = useState("");
  const [rightSmilesColumn, setRightSmilesColumn] = useState("");
  const [leftNameColumn, setLeftNameColumn] = useState("");
  const [rightNameColumn, setRightNameColumn] = useState("");
  const [datasetRowLimit, setDatasetRowLimit] = useState("500");
  const [result, setResult] = useState<LigandReconciliationResult | null>(null);
  const [sourceSummary, setSourceSummary] = useState<readonly DatasetReadSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setDatasetsLoading(true);
    setDatasetsError(null);
    void datasetsApi
      .list()
      .then((response) => {
        if (active) {
          setDatasets(
            response.datasets.filter((dataset) => dataset.deleted_at == null),
          );
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setDatasetsError(
            caught instanceof Error ? caught.message : String(caught),
          );
        }
      })
      .finally(() => {
        if (active) setDatasetsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const datasetById = new Map<string, DatasetView>();
  for (const dataset of datasets) {
    datasetById.set(dataset.dataset_id, dataset);
  }
  const leftDataset = datasetById.get(leftDatasetId) ?? null;
  const rightDataset = datasetById.get(rightDatasetId) ?? null;

  useEffect(() => {
    if (leftDataset === null) {
      setLeftSmilesColumn("");
      setLeftNameColumn("");
      return;
    }
    setLeftSmilesColumn((current) =>
      leftDataset.columns.includes(current)
        ? current
        : guessSmilesColumn(leftDataset),
    );
    setLeftNameColumn((current) =>
      leftDataset.columns.includes(current)
        ? current
        : guessNameColumn(leftDataset),
    );
  }, [leftDataset?.dataset_id]);

  useEffect(() => {
    if (rightDataset === null) {
      setRightSmilesColumn("");
      setRightNameColumn("");
      return;
    }
    setRightSmilesColumn((current) =>
      rightDataset.columns.includes(current)
        ? current
        : guessSmilesColumn(rightDataset),
    );
    setRightNameColumn((current) =>
      rightDataset.columns.includes(current)
        ? current
        : guessNameColumn(rightDataset),
    );
  }, [rightDataset?.dataset_id]);

  const refreshDatasets = () => {
    setError(null);
    setResult(null);
    setSourceSummary(null);
    setRefreshKey((current) => current + 1);
  };

  const changeSourceMode = (mode: SourceMode) => {
    setSourceMode(mode);
    setResult(null);
    setSourceSummary(null);
    setError(null);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    setSourceSummary(null);
    try {
      let left: readonly LigandLibraryRecord[];
      let right: readonly LigandLibraryRecord[];
      let summary: readonly DatasetReadSummary[] | null = null;

      if (sourceMode === "paste") {
        left = parseLibrary(leftText, "left");
        right = parseLibrary(rightText, "right");
      } else {
        const limit = Number(datasetRowLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RECONCILIATION_ROWS) {
          throw new Error(
            "Rows per library must be an integer between 1 and " +
              MAX_RECONCILIATION_ROWS +
              ".",
          );
        }
        if (leftDataset === null || rightDataset === null) {
          throw new Error("Select both a reference dataset and an incoming dataset.");
        }
        if (leftSmilesColumn === "" || rightSmilesColumn === "") {
          throw new Error("Choose a SMILES column for each dataset.");
        }

        const [leftRead, rightRead] = await Promise.all([
          readDatasetLibrary(
            leftDataset,
            leftSmilesColumn,
            leftNameColumn,
            limit,
          ),
          readDatasetLibrary(
            rightDataset,
            rightSmilesColumn,
            rightNameColumn,
            limit,
          ),
        ]);
        left = leftRead.records;
        right = rightRead.records;
        summary = [leftRead.summary, rightRead.summary];
        if (left.length === 0 || right.length === 0) {
          throw new Error(
            "Each selected dataset must contain at least one non-empty SMILES value in the requested row window.",
          );
        }
      }

      if (left.length === 0 || right.length === 0) {
        throw new Error("Provide at least one SMILES record in each library.");
      }
      if (
        left.length > MAX_RECONCILIATION_ROWS ||
        right.length > MAX_RECONCILIATION_ROWS
      ) {
        throw new Error(
          "Each library is limited to " +
            MAX_RECONCILIATION_ROWS +
            " molecular records per reconciliation.",
        );
      }

      const reconciled = await reconcileLigandLibraries(left, right);
      setSourceSummary(summary);
      setResult(reconciled);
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
          Compare two ligand libraries using exact RDKit Standard InChI 1S identity.
          Names and filenames are display metadata only; they never establish
          molecular identity. Stereochemistry is retained where specified.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ligand input mode">
          <Button
            size="sm"
            variant={sourceMode === "paste" ? "default" : "outline"}
            onClick={() => changeSourceMode("paste")}
            disabled={busy}
          >
            Paste SMILES
          </Button>
          <Button
            size="sm"
            variant={sourceMode === "datasets" ? "default" : "outline"}
            onClick={() => changeSourceMode("datasets")}
            disabled={busy}
          >
            <Database aria-hidden className="mr-1 h-3.5 w-3.5" />
            Use registered datasets
          </Button>
          {sourceMode === "datasets" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={refreshDatasets}
              disabled={datasetsLoading || busy}
            >
              <RefreshCw aria-hidden className="mr-1 h-3.5 w-3.5" />
              {datasetsLoading ? "Refreshing…" : "Refresh datasets"}
            </Button>
          ) : null}
        </div>

        {sourceMode === "paste" ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
              Reference library
              <textarea
                className={INPUT_CLASS}
                rows={7}
                value={leftText}
                onChange={(event) => {
                  setLeftText(event.target.value);
                  setResult(null);
                  setSourceSummary(null);
                }}
              />
            </label>
            <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
              Incoming library
              <textarea
                className={INPUT_CLASS}
                rows={7}
                value={rightText}
                onChange={(event) => {
                  setRightText(event.target.value);
                  setResult(null);
                  setSourceSummary(null);
                }}
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            {datasetsError !== null ? (
              <p role="alert" className="text-sm text-[var(--color-destructive)]">
                Could not load the Datasets registry: {datasetsError}
              </p>
            ) : null}
            {datasetsLoading ? (
              <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
                Loading registered datasets…
              </p>
            ) : null}
            {!datasetsLoading && datasets.length === 0 && datasetsError === null ? (
              <p className="rounded-md border border-[var(--color-border)] p-3 text-sm text-[var(--color-muted-foreground)]">
                No registered datasets are available. Import the ligand tables in
                the Datasets workflow, then refresh this list.
              </p>
            ) : null}
            <div className="grid gap-3 lg:grid-cols-2">
              <DatasetSourceFields
                side="reference"
                dataset={leftDataset}
                datasets={datasets}
                datasetId={leftDatasetId}
                smilesColumn={leftSmilesColumn}
                nameColumn={leftNameColumn}
                onDatasetChange={(value) => {
                  setLeftDatasetId(value);
                  setLeftSmilesColumn("");
                  setLeftNameColumn("");
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
                onSmilesColumnChange={(value) => {
                  setLeftSmilesColumn(value);
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
                onNameColumnChange={(value) => {
                  setLeftNameColumn(value);
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
              />
              <DatasetSourceFields
                side="incoming"
                dataset={rightDataset}
                datasets={datasets}
                datasetId={rightDatasetId}
                smilesColumn={rightSmilesColumn}
                nameColumn={rightNameColumn}
                onDatasetChange={(value) => {
                  setRightDatasetId(value);
                  setRightSmilesColumn("");
                  setRightNameColumn("");
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
                onSmilesColumnChange={(value) => {
                  setRightSmilesColumn(value);
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
                onNameColumnChange={(value) => {
                  setRightNameColumn(value);
                  setResult(null);
                  setSourceSummary(null);
                  setError(null);
                }}
              />
            </div>
            <div className="max-w-xs">
              <label className={LABEL_CLASS} htmlFor="reconciliation-row-limit">
                Rows per library (maximum {MAX_RECONCILIATION_ROWS})
                <input
                  id="reconciliation-row-limit"
                  className={FIELD_CLASS}
                  type="number"
                  min={1}
                  max={MAX_RECONCILIATION_ROWS}
                  step={1}
                  value={datasetRowLimit}
                  onChange={(event) => {
                    setDatasetRowLimit(event.target.value);
                    setResult(null);
                    setSourceSummary(null);
                    setError(null);
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              The selected row window is read in original dataset order. If a
              dataset contains more rows than the limit, only the first rows are
              compared and the omitted count is reported; no source dataset is
              modified. Blank SMILES cells are skipped and counted separately.
            </p>
          </div>
        )}

        <Button
          size="sm"
          onClick={() => void run()}
          disabled={busy || (sourceMode === "datasets" && datasetsLoading)}
        >
          <GitCompareArrows aria-hidden className="mr-1 h-3.5 w-3.5" />
          {busy ? "Canonicalizing and reconciling…" : "Reconcile exact molecular identities"}
        </Button>
        {error !== null ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">
            {error}
          </p>
        ) : null}
        {sourceSummary !== null ? (
          <div className="grid gap-2 rounded-md border border-[var(--color-border)] p-3 text-xs sm:grid-cols-2">
            {sourceSummary.map((summary, index) => (
              <div key={index}>
                <p className="font-semibold">
                  {index === 0 ? "Reference" : "Incoming"}: {summary.datasetName}
                </p>
                <p className="text-[var(--color-muted-foreground)]">
                  {summary.recordsSubmitted.toLocaleString()} non-empty SMILES from{" "}
                  {summary.rowsSelected.toLocaleString()} selected rows of{" "}
                  {summary.rowsAvailable.toLocaleString()}
                  {summary.blankSmilesSkipped > 0
                    ? " · " + summary.blankSmilesSkipped.toLocaleString() + " blank SMILES skipped"
                    : ""}
                  {summary.rowsSelected < summary.rowsAvailable
                    ? " · " +
                      (summary.rowsAvailable - summary.rowsSelected).toLocaleString() +
                      " rows not included"
                    : ""}
                </p>
              </div>
            ))}
          </div>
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
                <div
                  key={String(label)}
                  className="rounded-md border border-[var(--color-border)] p-2"
                >
                  <p className="text-[11px] text-[var(--color-muted-foreground)]">
                    {label}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {Number(value).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Identity basis: {result.identity_basis}. Formula and names are
              metadata only. Standard InChI normalization is applied; no extra
              salt stripping, neutralization, tautomer enumeration, substructure
              or similarity matching is performed.
            </p>
            {result.matched.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Exact matches</p>
                {result.matched.map((match) => (
                  <div
                    key={match.standard_inchi}
                    className="rounded-md border border-[var(--color-border)] p-2 text-xs"
                  >
                    <p className="font-semibold">
                      {match.molecular_formula} · {match.standard_inchi_key}
                    </p>
                    <p className="text-[var(--color-muted-foreground)]">
                      Reference:{" "}
                      {match.left_records.map((record) => record.name).join(", ")}
                    </p>
                    <p className="text-[var(--color-muted-foreground)]">
                      Incoming:{" "}
                      {match.right_records.map((record) => record.name).join(", ")}
                    </p>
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
                  <div
                    key={String(label)}
                    className="rounded-md border border-[var(--color-border)] p-2 text-xs"
                  >
                    <p className="mb-1 font-semibold">{String(label)}</p>
                    {(entries as LigandReconciliationResult["left_only"]).map(
                      (entry) => (
                        <p
                          key={entry.standard_inchi_key}
                          className="break-all text-[var(--color-muted-foreground)]"
                        >
                          {entry.molecular_formula} · {entry.standard_inchi_key} ·{" "}
                          {entry.records.map((record) => record.name).join(", ")}
                        </p>
                      ),
                    )}
                  </div>
                ))}
              </div>
            ) : null}
            {result.rejected.length > 0 ? (
              <div className="rounded-md border border-[var(--color-destructive)]/40 p-2 text-xs">
                <p className="mb-1 font-semibold text-[var(--color-destructive)]">
                  Rejected SMILES — not assigned an identity
                </p>
                {result.rejected.map((row) => (
                  <p
                    key={row.side + "-" + row.row}
                    className="break-all"
                  >
                    {row.side} row {row.row}: {row.name} · {row.error}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
