import { useEffect, useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DatasetView } from "@/services/datasets/client";
import {
  mlProvenanceApi,
  type EnvironmentCard,
  type JsonRecord,
} from "@/services/ml/provenance";
import { saveArtifact, type SavedArtifact } from "@/services/artifacts/download";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";
const MAX_JSON_FILE_BYTES = 5 * 1024 * 1024;

type RecordKind = "manifest" | "training";

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): JsonRecord {
  return isRecord(value) ? value : {};
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not reported";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "Not displayable";
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseDeclaredParameters(text: string): Record<string, string> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Declared parameters must be valid JSON.");
  }
  if (!isRecord(value)) {
    throw new Error("Declared parameters must be a JSON object.");
  }
  const entries = Object.entries(value);
  if (entries.length > 100) {
    throw new Error("At most 100 declared parameters are accepted.");
  }
  const result: Record<string, string> = {};
  for (const [key, entry] of entries) {
    if (key.trim() === "" || key.length > 128 || typeof entry !== "string" || entry.length > 1024) {
      throw new Error("Parameter keys must be 1–128 characters and every value must be a string of at most 1024 characters.");
    }
    result[key] = entry;
  }
  return result;
}

async function readFileText(file: File): Promise<string> {
  // Modern WebView2 implements Blob.text(); FileReader remains the
  // compatibility path for test DOMs and older embedded web runtimes.
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The selected file did not produce text."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("The selected file could not be read."));
    reader.readAsText(file);
  });
}

async function readJsonRecord(file: File): Promise<JsonRecord> {
  if (file.size > MAX_JSON_FILE_BYTES) {
    throw new Error("Each JSON file is limited to 5 MiB.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFileText(file));
  } catch {
    throw new Error(file.name + " is not valid JSON.");
  }
  if (!isRecord(parsed)) {
    throw new Error(file.name + " must contain a JSON object, not an array or scalar.");
  }
  return parsed;
}

function EnvironmentSummary({ card }: { readonly card: EnvironmentCard }) {
  const python = asRecord(card["python"]);
  const platform = asRecord(card["platform"]);
  const cpu = asRecord(card["cpu"]);
  const gpu = asRecord(card["gpu"]);
  const packages = asRecord(card["packages"]);
  const gpuAvailable = gpu["available"];
  const gpuState = gpuAvailable === true
    ? "Available"
    : gpuAvailable === false
      ? "Not available"
      : "Unknown";

  const rows: Array<[string, string]> = [
    ["Application", displayValue(card["app_version"])],
    ["Git revision", displayValue(card["git_revision"])],
    ["Python", displayValue(python["version"]) + " · " + displayValue(python["implementation"])],
    ["Operating system", displayValue(platform["system"]) + " " + displayValue(platform["release"])],
    ["Machine", displayValue(platform["machine"])],
    ["CPU count", displayValue(cpu["count"])],
    ["GPU capability", gpuState + (typeof gpu["device_name"] === "string" ? " · " + gpu["device_name"] : "")],
    ["Requirements SHA-256", displayValue(card["requirements_sha256"])],
    ["Collected at", displayValue(card["collected_at"])],
  ];

  return (
    <div className="space-y-3">
      <dl className="grid gap-2 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-md border border-[var(--color-border)] p-2">
            <dt className="text-[11px] text-[var(--color-muted-foreground)]">{label}</dt>
            <dd className="mt-1 break-words text-xs font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-md border border-[var(--color-border)] p-3">
        <p className="mb-2 text-xs font-semibold">Observed package versions</p>
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {Object.entries(packages).map(([name, version]) => (
            <div key={name} className="flex min-w-0 justify-between gap-3 text-xs">
              <dt className="truncate text-[var(--color-muted-foreground)]">{name}</dt>
              <dd className="shrink-0 font-mono">{displayValue(version)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="text-xs text-[var(--color-muted-foreground)]">
        GPU, requirements and platform values are observed only when the runtime can report them. Unknown values remain unknown; no hardware or package version is inferred.
      </p>
    </div>
  );
}

function ComparisonRows({ result }: { readonly result: Readonly<Record<string, unknown>> }) {
  return (
    <div className="space-y-2" aria-live="polite">
      <dl className="grid gap-2 sm:grid-cols-2">
        {Object.entries(result).filter(([key]) => key !== "notice").map(([key, value]) => (
          <div key={key} className="min-w-0 rounded-md border border-[var(--color-border)] p-2">
            <dt className="text-[11px] text-[var(--color-muted-foreground)]">
              {key.replaceAll("_", " ")}
            </dt>
            <dd className="mt-1 break-words text-xs font-medium">
              {typeof value === "boolean" ? (value ? "Match" : "Different") : displayValue(value)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="rounded-md border border-[var(--color-border)] p-3 text-xs">
        {displayValue(result["notice"])}
      </p>
    </div>
  );
}

export function ExperimentProvenancePanel({
  datasets,
}: {
  readonly datasets: readonly DatasetView[];
}) {
  const [environment, setEnvironment] = useState<EnvironmentCard | null>(null);
  const [environmentBusy, setEnvironmentBusy] = useState(false);
  const [environmentError, setEnvironmentError] = useState<string | null>(null);

  const [datasetId, setDatasetId] = useState("");
  const [splitStrategy, setSplitStrategy] = useState("random train/test split");
  const [parametersText, setParametersText] = useState("{}");
  const [manifestBusy, setManifestBusy] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [manifestNote, setManifestNote] = useState<string | null>(null);
  const [manifestArtifact, setManifestArtifact] = useState<{
    readonly artifact_id: string;
    readonly filename: string;
    readonly sha256: string;
  } | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveOutcome, setSaveOutcome] = useState<SavedArtifact | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [recordKind, setRecordKind] = useState<RecordKind>("manifest");
  const [firstFile, setFirstFile] = useState<File | null>(null);
  const [secondFile, setSecondFile] = useState<File | null>(null);
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<Readonly<Record<string, unknown>> | null>(null);

  const selectedDataset = datasets.find((dataset) => dataset.dataset_id === datasetId) ?? null;

  const loadEnvironment = async () => {
    setEnvironmentBusy(true);
    setEnvironmentError(null);
    try {
      setEnvironment(await mlProvenanceApi.environmentCard());
    } catch (error) {
      setEnvironmentError(describeError(error));
    } finally {
      setEnvironmentBusy(false);
    }
  };

  useEffect(() => {
    void loadEnvironment();
    // The environment is a point-in-time snapshot; refresh is explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (datasetId === "" || !datasets.some((dataset) => dataset.dataset_id === datasetId)) {
      setDatasetId(datasets[0]?.dataset_id ?? "");
      setManifestArtifact(null);
      setSaveOutcome(null);
    }
  }, [datasetId, datasets]);

  const createManifest = async () => {
    if (selectedDataset === null) {
      setManifestError("Select a registered dataset first.");
      return;
    }
    if (splitStrategy.trim() === "" || splitStrategy.trim().length > 256) {
      setManifestError("Split strategy must contain 1–256 characters.");
      return;
    }
    setManifestBusy(true);
    setManifestError(null);
    setManifestNote(null);
    setManifestArtifact(null);
    setSaveOutcome(null);
    setSaveError(null);
    try {
      const response = await mlProvenanceApi.declaredManifest({
        dataset_id: selectedDataset.dataset_id,
        split_strategy: splitStrategy.trim(),
        parameters: parseDeclaredParameters(parametersText),
      });
      setManifestArtifact({
        artifact_id: response.artifact.artifact_id,
        filename: response.artifact.filename,
        sha256: response.artifact.sha256,
      });
      setManifestNote(response.scientificNote);
    } catch (error) {
      setManifestError(describeError(error));
    } finally {
      setManifestBusy(false);
    }
  };

  const saveManifest = async () => {
    if (manifestArtifact === null) return;
    setSaveBusy(true);
    setSaveError(null);
    setSaveOutcome(null);
    try {
      const result = await saveArtifact(manifestArtifact);
      setSaveOutcome(result);
    } catch (error) {
      setSaveError(describeError(error));
    } finally {
      setSaveBusy(false);
    }
  };

  const compareRecords = async () => {
    if (firstFile === null || secondFile === null) {
      setComparisonError("Choose both JSON files before comparing.");
      return;
    }
    setComparisonBusy(true);
    setComparisonError(null);
    setComparison(null);
    try {
      // Only bounded JSON objects are parsed. Model files are never loaded,
      // unpickled, or executed by this comparison surface.
      const [first, second] = await Promise.all([
        readJsonRecord(firstFile),
        readJsonRecord(secondFile),
      ]);
      const result = recordKind === "manifest"
        ? await mlProvenanceApi.compareManifests(first, second)
        : await mlProvenanceApi.compareTrainingRecords(first, second);
      setComparison(result);
    } catch (error) {
      setComparisonError(describeError(error));
    } finally {
      setComparisonBusy(false);
    }
  };

  const onFileChange = (
    event: ChangeEvent<HTMLInputElement>,
    side: "first" | "second",
  ) => {
    const file = event.target.files?.[0] ?? null;
    if (side === "first") setFirstFile(file);
    else setSecondFile(file);
    setComparison(null);
    setComparisonError(null);
  };

  return (
    <Card className="mt-4" data-testid="ml-experiment-provenance">
      <CardHeader>
        <CardTitle className="text-base">Reproducibility &amp; Experiment Provenance</CardTitle>
        <CardDescription>
          Inspect the current runtime, declare the setup associated with a registered dataset, and compare unsigned JSON records without loading model binaries.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Runtime environment card</h3>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                A read-only snapshot from this local Studio backend.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={environmentBusy} onClick={() => void loadEnvironment()}>
              {environmentBusy ? "Reading environment…" : "Refresh environment"}
            </Button>
          </div>
          {environmentError ? <p role="alert" className="text-sm text-[var(--color-destructive)]">{environmentError}</p> : null}
          {environment ? <EnvironmentSummary card={environment} /> : (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {environmentBusy ? "Reading the environment snapshot…" : "Environment data is not available."}
            </p>
          )}
        </section>

        <section className="space-y-3 border-t border-[var(--color-border)] pt-5">
          <div>
            <h3 className="text-sm font-semibold">Create a declared experiment manifest</h3>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              The manifest fingerprints the exact bytes registered for the selected dataset. It records your declarations; it does not observe or certify a training run.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className={LABEL_CLASS}>
              Registered dataset
              <select
                className={INPUT_CLASS}
                aria-label="Registered dataset"
                value={datasetId}
                onChange={(event) => {
                  setDatasetId(event.target.value);
                  setManifestArtifact(null);
                  setManifestNote(null);
                  setSaveOutcome(null);
                }}
              >
                <option value="">Select a registered dataset</option>
                {datasets.map((dataset) => (
                  <option key={dataset.dataset_id} value={dataset.dataset_id}>
                    {dataset.name} ({dataset.shape[0].toLocaleString("en-US")} rows)
                  </option>
                ))}
              </select>
            </label>
            <label className={LABEL_CLASS}>
              Declared split strategy
              <input
                className={INPUT_CLASS}
                aria-label="Declared split strategy"
                value={splitStrategy}
                maxLength={256}
                onChange={(event) => setSplitStrategy(event.target.value)}
              />
            </label>
          </div>
          <label className={LABEL_CLASS}>
            Declared parameters (JSON object; string values only)
            <textarea
              className={INPUT_CLASS + " font-mono"}
              aria-label="Declared parameters JSON"
              rows={4}
              value={parametersText}
              onChange={(event) => setParametersText(event.target.value)}
              spellCheck={false}
            />
          </label>
          {selectedDataset !== null && !selectedDataset.sha256 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              This dataset has no registered source-byte SHA-256. The API will refuse to create a manifest for it.
            </p>
          ) : null}
          <Button type="button" size="sm" disabled={manifestBusy || selectedDataset === null} onClick={() => void createManifest()}>
            {manifestBusy ? "Creating manifest…" : "Create declared manifest"}
          </Button>
          {manifestError ? <p role="alert" className="text-sm text-[var(--color-destructive)]">{manifestError}</p> : null}
          {manifestArtifact ? (
            <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3">
              <div className="text-sm font-medium">{manifestArtifact.filename}</div>
              <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                SHA-256: {manifestArtifact.sha256}
              </p>
              {manifestNote ? <p className="text-xs">{manifestNote}</p> : null}
              <Button type="button" size="sm" variant="outline" disabled={saveBusy} onClick={() => void saveManifest()}>
                {saveBusy ? "Saving manifest…" : "Save manifest JSON"}
              </Button>
              {saveError ? <p role="alert" className="text-sm text-[var(--color-destructive)]">{saveError}</p> : null}
              {saveOutcome ? (
                <p role="status" className="text-xs">
                  {saveOutcome.saved
                    ? "Saved " + saveOutcome.filename + (saveOutcome.read_back_verified === true ? " · file read-back verified" : "")
                    : "Save cancelled; no file was written."}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="space-y-3 border-t border-[var(--color-border)] pt-5">
          <div>
            <h3 className="text-sm font-semibold">Compare two provenance JSON records</h3>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Choose two declared manifests or two observed CLI training records. Each file is limited to 5 MiB and parsed as JSON in this UI; only the parsed objects are sent to this Studio session's local API.
            </p>
          </div>
          <label className={LABEL_CLASS}>
            JSON record type
            <select
              className={INPUT_CLASS}
              aria-label="JSON record type"
              value={recordKind}
              onChange={(event) => {
                setRecordKind(event.target.value as RecordKind);
                setComparison(null);
                setComparisonError(null);
              }}
            >
              <option value="manifest">Declared experiment manifests</option>
              <option value="training">Observed CLI training records</option>
            </select>
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className={LABEL_CLASS}>
              First JSON record (maximum 5 MiB)
              <input
                className={INPUT_CLASS}
                aria-label="First JSON record"
                type="file"
                accept=".json,application/json"
                onChange={(event) => onFileChange(event, "first")}
              />
              {firstFile ? <span className="mt-1 block truncate font-normal">{firstFile.name}</span> : null}
            </label>
            <label className={LABEL_CLASS}>
              Second JSON record (maximum 5 MiB)
              <input
                className={INPUT_CLASS}
                aria-label="Second JSON record"
                type="file"
                accept=".json,application/json"
                onChange={(event) => onFileChange(event, "second")}
              />
              {secondFile ? <span className="mt-1 block truncate font-normal">{secondFile.name}</span> : null}
            </label>
          </div>
          <Button type="button" size="sm" disabled={comparisonBusy || firstFile === null || secondFile === null} onClick={() => void compareRecords()}>
            {comparisonBusy ? "Comparing records…" : "Compare records"}
          </Button>
          {comparisonError ? <p role="alert" className="text-sm text-[var(--color-destructive)]">{comparisonError}</p> : null}
          {comparison ? <ComparisonRows result={comparison} /> : null}
          {comparison === null ? (
            <p className="rounded-md border border-[var(--color-border)] p-3 text-xs text-[var(--color-muted-foreground)]">
              These records are unsigned. Matching hashes or metadata do not prove reproducibility, independent evaluation, exchangeability, or scientific validity. Differences are descriptive, not a model-quality ranking.
            </p>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}
