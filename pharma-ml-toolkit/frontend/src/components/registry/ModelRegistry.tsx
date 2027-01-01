/**
 * part16 §15.3 (Phase 12) — the Model registry card (the GUI projection).
 *
 * The registry's two joined views over the EXISTING backend surface (§8's
 * integration rule — the ml client's own operations, never a parallel
 * registry architecture):
 *
 *   the catalog — every trainable algorithm the registry ships
 *                 (`GET /api/v1/ml/models` with the availability
 *                 stated per row: the unavailable entries carry their
 *                 `requires` line, never a silent omission), the task
 *                 filter and the availability filter applied over the
 *                 one full listing;
 *
 *   the trained registry — the session's trained models (`GET
 *                 /api/v1/ml/trained`), newest first, with the derived
 *                 version column (the created_at order within each
 *                 model+dataset identity — derived, stated as
 *                 derived, never invented), the on-demand detail
 *                 (`GET /api/v1/ml/trained/{model_id}` cached per
 *                 model_id), the export action (`POST
 *                 /api/v1/artifacts/model` — the REAL backward-
 *                 compatible joblib export, downloaded through the
 *                 artifacts client's digest-verified lane) and the
 *                 deletion action (`DELETE /api/v1/ml/trained/{model_id}`
 *                 — the bounded store's own evict; the §15.2 lineage and
 *                 the exported artifacts outlive the row).
 *
 * The honest surfaces throughout: absent numbers render as the dash,
 * the bounded store's own 16-model contract is stated where it acts,
 * and every failure surfaces through the error banner — never a
 * fabricated row. Self-contained by design: it loads its own data
 * through mlApi/artifactsApi with a refresh callback; the host stage
 * only positions it.
 */

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Boxes, Download, FileDown, FileText, LoaderCircle, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { artifactsApi } from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import { ApiError } from "@/services/api/client";
import { datasetsApi } from "@/services/datasets/client";
import type { DatasetView } from "@/services/datasets/client";
import { mlApi } from "@/services/ml/client";
import { dlApi, parseGnnInlineGraphs } from "@/services/dl/client";
import type {
  ImportBundleResponse,
  ModelCatalogEntry,
  TrainedModelView,
} from "@/services/ml/client";
import { fmt, fmt2, fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";

/** The store's own bound (routes consume `MAX_TRAINED_MODELS` = 16). */
const TRAINED_STORE_BOUND = 16;

function describeError(error: unknown): string {
  // r762 — the typed ApiError's own detail surfaces verbatim (the
  // import lane's 422s carry the route's exact refusal words; the
  // generic `API 422` message alone would swallow them)
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** A dismissible-free error banner — MLPage's own markup, inline. */
function ErrorBanner({ message }: { message: string }) {
  // (r578) the banner's prefix rides the live locale; the machine
  // payload behind ``message`` stays verbatim.
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.modelRegistry.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

type CatalogFilter = "all" | "classification" | "regression" | "both";

const CATALOG_FILTERS: ReadonlyArray<{
  readonly key: CatalogFilter;
  readonly labelKey:
    | "filterAll"
    | "filterClassification"
    | "filterRegression"
    | "filterDualTask";
}> = [
  { key: "all", labelKey: "filterAll" },
  { key: "classification", labelKey: "filterClassification" },
  { key: "regression", labelKey: "filterRegression" },
  { key: "both", labelKey: "filterDualTask" },
];

function entryMatchesFilter(
  entry: ModelCatalogEntry,
  filter: CatalogFilter,
  availableOnly: boolean,
): boolean {
  if (availableOnly && !entry.available) {
    return false;
  }
  if (filter === "all") {
    return true;
  }
  // the backend's own rule: task="classification" keeps the
  // classification entries AND the dual-task ("both") entries
  return entry.task === filter || entry.task === "both";
}

/** The catalog section — the registry of what can be trained. */
function CatalogSection({
  entries,
  busy,
  error,
  filter,
  onFilter,
  availableOnly,
  onAvailableOnly,
}: {
  entries: readonly ModelCatalogEntry[] | null;
  busy: boolean;
  error: string | null;
  filter: CatalogFilter;
  onFilter: (filter: CatalogFilter) => void;
  availableOnly: boolean;
  onAvailableOnly: (value: boolean) => void;
}) {
  // (r578) the catalog chrome rides the live locale through the
  // ``modelRegistry`` branch; the entries' own vocabulary (the
  // names, the backend's task words, the requires tokens, the
  // notes) stays machine.
  const { t } = useTranslation();
  const strings = t.modelRegistry;
  const visible = useMemo(
    () =>
      (entries ?? []).filter((entry) =>
        entryMatchesFilter(entry, filter, availableOnly),
      ),
    [entries, filter, availableOnly],
  );
  const total = entries?.length ?? 0;
  return (
    <section aria-label={strings.catalogSectionAria} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--color-foreground)]">
          {strings.catalogHeading}
        </span>
        <span
          className="rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]"
          aria-label={strings.catalogCountAria}
        >
          {busy && entries === null
            ? "…"
            : fmt2(
                strings.catalogCountTemplate,
                String(visible.length),
                String(total),
              )}
        </span>
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label={strings.catalogFilterAria}
        >
          {CATALOG_FILTERS.map(({ key, labelKey }) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? "default" : "outline"}
              onClick={() => onFilter(key)}
              aria-pressed={filter === key}
              className="h-6 px-2 text-[11px]"
            >
              {strings[labelKey]}
            </Button>
          ))}
        </div>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--color-muted-foreground)]">
          <input
            type="checkbox"
            checked={!availableOnly}
            onChange={(event) => onAvailableOnly(!event.target.checked)}
            aria-label={strings.showUnavailableAria}
          />
          {strings.showUnavailableLabel}
        </label>
      </div>
      {error !== null ? <ErrorBanner message={error} /> : null}
      {error !== null ? null : entries === null ? (
        busy ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            <LoaderCircle aria-hidden className="mr-1 inline h-3.5 w-3.5 animate-spin" />
            {strings.catalogBusyState}
          </p>
        ) : null
      ) : (
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-72 overflow-auto">
            <table
              className="w-full border-collapse text-xs"
              aria-label={strings.catalogTableAria}
            >
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {(
                    [
                      "headerModel",
                      "headerTask",
                      "headerAvailable",
                      "headerProbability",
                      "headerNotes",
                    ] as const
                  ).map((headerKey) => (
                    <th
                      key={headerKey}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                    >
                      {strings[headerKey]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((entry) => (
                  <tr
                    key={entry.name}
                    className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                      {entry.name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.task}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      {entry.available ? (
                        <span className="rounded-full border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-primary)]">
                          {strings.availableBadge}
                        </span>
                      ) : (
                        <span
                          className="rounded-full border border-[var(--color-border)] bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]"
                          title={
                            entry.requires === null
                              ? strings.optionalBackendMissingTitle
                              : fmt(strings.requiresTemplate, entry.requires)
                          }
                        >
                          {fmt(strings.requiresTemplate, entry.requires ?? "—")}
                        </span>
                      )}
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]"
                      title={strings.probabilityHintNote}
                    >
                      {entry.probability}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.notes || "—"}
                    </td>
                  </tr>
                ))}
                {visible.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-4 text-center text-[var(--color-muted-foreground)]"
                    >
                      {strings.catalogEmptyState}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {strings.catalogFootnote}
      </p>
    </section>
  );
}

/**
 * The derived version index: the created_at order within each
 * model+task+dataset identity. Derived from the registry's own listing
 * (stated as derived — the store holds ids, not version numbers).
 */
function versionIndex(
  model: TrainedModelView,
  all: readonly TrainedModelView[],
): { readonly version: number; readonly total: number } {
  const identity = `${model.name}|${model.task}|${model.dataset_id}`;
  const siblings = all
    .filter((m) => `${m.name}|${m.task}|${m.dataset_id}` === identity)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const version = siblings.findIndex((m) => m.model_id === model.model_id) + 1;
  return { version, total: siblings.length };
}

function JsonBlock({ value }: { value: Readonly<Record<string, unknown>> }) {
  return (
    <pre className="max-h-40 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 font-mono text-[11px] leading-snug text-[var(--color-foreground)]">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="text-[11px] text-[var(--color-muted-foreground)]">
        {label}
      </span>
      <span className="text-right font-mono text-[11px] text-[var(--color-foreground)]">
        {value}
      </span>
    </div>
  );
}

/** One trained model's expanded registry record. */
function TrainedDetail({ model }: { model: TrainedModelView }) {
  // (r578) the record's chrome rides the live locale; the machine
  // ``model_id`` label and every machine value stay verbatim.
  const { t } = useTranslation();
  const strings = t.modelRegistry;
  return (
    <div className="grid gap-x-6 gap-y-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3 md:grid-cols-2">
      <div aria-label={strings.identitySectionAria} className="min-w-0">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
          {strings.identityHeading}
        </div>
        <DetailRow label="model_id" value={model.model_id} />
        <DetailRow label={strings.detailDatasetLabel} value={model.dataset_id || "—"} />
        <DetailRow label={strings.detailTargetLabel} value={model.target || "—"} />
        <DetailRow label="model_family" value={model.model_family ?? "tabular"} />
        <DetailRow label={strings.detailTrainRowsLabel} value={model.n_train_rows} />
        <DetailRow label={strings.detailFitSecondsLabel} value={model.fit_seconds.toFixed(2)} />
        <DetailRow label={strings.detailCreatedLabel} value={model.created_at} />
      </div>
      <div aria-label={strings.evaluationSectionAria} className="min-w-0">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
          {strings.evaluationHeading}
        </div>
        <DetailRow
          label={strings.detailCvMeanLabel}
          value={model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)}
        />
        <DetailRow
          label={strings.detailCvStdLabel}
          value={model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
        />
        <DetailRow
          label={strings.detailCvScoresLabel}
          value={
            model.cv_scores === null
              ? "—"
              : model.cv_scores.map((score) => score.toFixed(3)).join(", ")
          }
        />
        <DetailRow label={strings.detailFeaturesLabel} value={`${model.features.length}`} />
      </div>
      <div aria-label={strings.configurationSectionAria} className="min-w-0 md:col-span-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
          {strings.configurationHeading}
        </div>
        <JsonBlock value={model.best_params} />
        {model.features.length > 0 ? (
          <p className="mt-1 break-words text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {model.features.join(" · ")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export interface ModelRegistryProps {
  /** Extra classes for the root card (the host stage positions it). */
  readonly className?: string;
  /** "reuse" presents import + trained models without the ML algorithm catalog. */
  readonly variant?: "full" | "reuse";
  /** Optional workflow-specific description. */
  readonly description?: string;
}

/** The download digest verdict — the machine half held in state. */
interface DigestNote {
  readonly verified: boolean | null;
  readonly prefix: string;
}

/**
 * The action lane's pending answer — part27 Phase 6 (r578): the
 * MACHINE payload pieces (the filename, the byte figure, the digest
 * verdict, the job id, the evicted ids, the remaining count) live
 * here in component state and the wording composes at render time
 * from the live dictionary (the r488 lesson — a locale switch
 * re-renders the existing status line without re-running the action).
 */
type ActionStatus =
  | { readonly kind: "queued"; readonly name: string; readonly jobId: string }
  | {
      readonly kind: "exported" | "reported" | "carded";
      readonly filename: string;
      readonly sizeBytes: number;
      readonly digest: DigestNote;
    }
  | {
      readonly kind: "evicted";
      readonly name: string;
      readonly evictedId: string;
      readonly remaining: number;
    };

/** The digest verdict's wording — composed from the live branch. */
function digestNoteText(
  digest: DigestNote,
  strings: Dictionary["modelRegistry"],
): string {
  if (digest.verified === true) {
    return fmt(strings.digestVerifiedTemplate, digest.prefix);
  }
  return digest.verified === null
    ? strings.digestLocalUnavailable
    : strings.digestMismatch;
}

/** The action status line's wording — composed at render time. */
function actionStatusText(
  status: ActionStatus,
  strings: Dictionary["modelRegistry"],
): string {
  switch (status.kind) {
    case "queued":
      return fmt2(strings.reportQueuedTemplate, status.name, status.jobId);
    case "exported":
      return fmtN(strings.exportStatusTemplate, [
        status.filename,
        String(status.sizeBytes),
        digestNoteText(status.digest, strings),
      ]);
    case "reported":
      return fmtN(strings.reportStatusTemplate, [
        status.filename,
        String(status.sizeBytes),
        digestNoteText(status.digest, strings),
      ]);
    case "carded":
      return fmtN(strings.cardStatusTemplate, [
        status.filename,
        String(status.sizeBytes),
        digestNoteText(status.digest, strings),
      ]);
    case "evicted":
      return fmtN(strings.evictedStatusTemplate, [
        status.name,
        status.evictedId,
        String(status.remaining),
      ]);
  }
}

/**
 * r762 — the r762 import answer held in state (the machine pieces:
 * the imported model's identity and the version caution); the wording
 * composes at render time from the live dictionary (the r488 lesson —
 * a locale switch re-renders the status line without re-running the
 * action).
 */
interface ImportStatus {
  readonly name: string;
  readonly task: string;
  readonly family: string;
  readonly features: number;
  readonly versionWarning: string | null;
}

/** The apply lane's bounded result summary (the machine pieces). */
interface ApplyResult {
  readonly modelId: string;
  readonly datasetId: string;
  readonly nRows: number;
  readonly preview: readonly string[];
  readonly kind: "single" | "multiresponse";
  readonly nTargets?: number;
}

/**
 * Apply a stored model to a user-selected dataset. Scalar estimators use
 * the shared ML predictor; MultiResponseBundle models use their dedicated
 * predictor so target order and inverse-scaled units remain intact.
 */
function ApplyLane({
  model,
  datasets,
  datasetsError,
}: {
  readonly model: TrainedModelView;
  readonly datasets: readonly DatasetView[] | null;
  readonly datasetsError: string | null;
}) {
  const { t } = useTranslation();
  const strings = t.modelRegistry;
  const [datasetId, setDatasetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);

  const isMultiresponse = model.task === "multiresponse-regression";
  // The shared store also contains specialist estimators whose task is
  // "classification" or "regression" but whose input is not a tabular
  // feature matrix (graph batches, sequence tensors, molecular graphs).
  // These records either have no feature-column contract or advertise a
  // dedicated family name; do not misroute them through /ml/predict.
  const hasDedicatedInference =
    model.name === "gnn_graph_classifier" ||
    model.name.startsWith("sequence_cnn_") ||
    model.name === "dmpnn_molecular_regressor";
  const supportsRegistryApply =
    isMultiresponse ||
    (
      (model.task === "classification" || model.task === "regression") &&
      model.features.length > 0 &&
      !hasDedicatedInference
    );
  const runPredict = useCallback(async () => {
    if (datasetId === "") return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      if (isMultiresponse) {
        const answer = await mlApi.multiresponsePredict({
          model_id: model.model_id,
          dataset_id: datasetId,
        });
        const first = answer.predictions[0] ?? {};
        setResult({
          modelId: answer.model_id,
          datasetId,
          nRows: answer.n_rows,
          kind: "multiresponse",
          nTargets: answer.target_names.length,
          preview: answer.target_names.slice(0, 5).map(
            (target) => `${target}: ${String(first[target])}`,
          ),
        });
      } else {
        const answer = await mlApi.predict({
          modelId: model.model_id,
          datasetId,
          predictProba: false,
        });
        setResult({
          modelId: answer.model_id,
          datasetId,
          nRows: answer.n_rows,
          kind: "single",
          preview: answer.predictions.slice(0, 5).map((value) => String(value)),
        });
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }, [datasetId, isMultiresponse, model.model_id]);

  if (
    model.model_family === "graph" ||
    model.model_family === "sequence_cnn" ||
    model.model_family === "tabular_autoencoder" ||
    model.model_family === "dmpnn"
  ) {
    return <SpecializedApplyLane model={model} datasets={datasets} datasetsError={datasetsError} />;
  }

  return (
    <section aria-label={strings.applySectionAria} className="mt-2 min-w-0">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {strings.applyHeading}
      </div>
      {datasetsError !== null ? <ErrorBanner message={datasetsError} /> : null}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {strings.applyDatasetLabel}
          <select
            value={datasetId}
            onChange={(event) => setDatasetId(event.target.value)}
            className="mt-1 w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{strings.applyDatasetPlaceholder}</option>
            {(datasets ?? []).map((dataset) => (
              <option key={dataset.dataset_id} value={dataset.dataset_id}>
                {dataset.name} · {dataset.dataset_id}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={!supportsRegistryApply || datasetId === "" || busy}
          onClick={() => void runPredict()}
          className="h-7 px-2 text-[11px]"
        >
          {busy ? strings.applyPredictingLabel : strings.applyPredictButton}
        </Button>
      </div>
      {error !== null ? (
        <div className="mt-2">
          <ErrorBanner message={error} />
        </div>
      ) : null}
      {result !== null ? (
        <p
          role="status"
          className="mt-2 text-[11px] leading-snug text-[var(--color-muted-foreground)]"
        >
          {result.kind === "multiresponse"
            ? fmtN(strings.applyMultiresponseResultTemplate, [
                String(result.nRows),
                String(result.nTargets ?? 0),
                result.preview.join(", "),
              ])
            : fmtN(strings.applyResultTemplate, [
                String(result.nRows),
                String(result.preview.length),
                result.preview.join(", "),
              ])}
        </p>
      ) : null}
      <p className="mt-2 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {supportsRegistryApply
          ? isMultiresponse
            ? strings.applyMultiresponseNote
            : strings.applyNote
          : strings.applyUnsupportedNote}
      </p>
    </section>
  );
}

/**
 * Specialized DL import/apply lane. The model family decides the input
 * contract; graph tensors, sequence tensors, molecular SMILES and
 * tabular autoencoder rows never fall through to /ml/predict.
 */
function SpecializedApplyLane({
  model,
  datasets,
  datasetsError,
}: {
  readonly model: TrainedModelView;
  readonly datasets: readonly DatasetView[] | null;
  readonly datasetsError: string | null;
}) {
  const { t } = useTranslation();
  const strings = t.modelRegistry;
  const family = model.model_family ?? "";
  const [datasetId, setDatasetId] = useState("");
  const [columns, setColumns] = useState<readonly string[]>([]);
  const [smilesColumn, setSmilesColumn] = useState(model.features[0] ?? "");
  const [inputText, setInputText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (family !== "dmpnn" || datasetId === "") {
      setColumns([]);
      return;
    }
    let active = true;
    datasetsApi.view(datasetId).then((view) => {
      if (!active) return;
      setColumns(view.columns);
      setSmilesColumn((previous) => {
        if (previous !== "" && view.columns.includes(previous)) return previous;
        return model.features.find((feature) => view.columns.includes(feature))
          ?? "";
      });
    }).catch((err) => {
      if (active) setError(describeError(err));
    });
    return () => {
      active = false;
    };
  }, [datasetId, family, model.features]);

  const runPredict = useCallback(async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      let answer: unknown;
      if (family === "tabular_autoencoder") {
        if (datasetId === "") throw new Error("Select a new dataset first.");
        answer = await dlApi.autoencoderEncode({
          modelId: model.model_id,
          datasetId,
          topK: 10,
        });
      } else if (family === "dmpnn") {
        if (datasetId === "" || smilesColumn === "") {
          throw new Error("Select a dataset and its SMILES column.");
        }
        const column = await datasetsApi.column(datasetId, smilesColumn, 500);
        if (column.truncated) {
          throw new Error(
            "This dataset exceeds the 500-row prediction limit for this lane. Create a smaller registered dataset; no partial prediction was submitted.",
          );
        }
        const smiles = column.values.map((value) =>
          typeof value === "string" ? value : String(value ?? ""),
        );
        answer = await dlApi.mpnnPredict({ modelId: model.model_id, smiles });
      } else if (family === "graph") {
        const inline = parseGnnInlineGraphs(inputText, "predict");
        if (inline === null || inline.graphs.length === 0) {
          throw new Error('Provide graph JSON in the form {"graphs":[{"x":[...],"edge_index":[...]}]}.');
        }
        answer = await dlApi.gnnPredict({
          modelId: model.model_id,
          graphs: inline.graphs,
          probabilities: true,
        });
      } else if (family === "sequence_cnn") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(inputText);
        } catch {
          throw new Error("Sequence input must be valid JSON.");
        }
        const root = typeof parsed === "object" && parsed !== null
          ? parsed as Record<string, unknown>
          : null;
        const rows = Array.isArray(parsed)
          ? parsed
          : (root && Array.isArray(root["sequences"]) ? root["sequences"] : null);
        if (rows === null || rows.length === 0) {
          throw new Error('Provide sequence JSON in the form {"sequences":[{"steps":[[0.1,0.2],[0.3,0.4]]}]} .');
        }
        const sequences = rows.map((row, index) => {
          const item = typeof row === "object" && row !== null
            ? row as Record<string, unknown>
            : null;
          const steps = Array.isArray(row) ? row : item?.["steps"];
          if (!Array.isArray(steps) || steps.length === 0) {
            throw new Error(`Sequence ${index + 1} has no steps array.`);
          }
          return steps.map((step, stepIndex) => {
            if (
              !Array.isArray(step) ||
              step.length === 0 ||
              step.some((value) => typeof value !== "number" || !Number.isFinite(value))
            ) {
              throw new Error(`Sequence ${index + 1}, step ${stepIndex + 1} must be a non-empty finite numeric vector.`);
            }
            return step as number[];
          });
        });
        answer = await dlApi.cnnPredict({
          modelId: model.model_id,
          sequences,
          probabilities: model.task === "classification",
        });
      } else {
        throw new Error(`Unsupported imported model family: ${family || "unknown"}.`);
      }
      const serialized = JSON.stringify(answer, null, 2);
      setResult(serialized.length > 2500 ? serialized.slice(0, 2500) + "\\n… output preview truncated" : serialized);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }, [datasetId, family, inputText, model.features, model.model_id, model.task, smilesColumn]);

  const datasetPicker = (
    <label className="text-xs text-[var(--color-muted-foreground)]">
      {strings.applyDatasetLabel}
      <select
        value={datasetId}
        onChange={(event) => setDatasetId(event.target.value)}
        className="mt-1 w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
      >
        <option value="">{strings.applyDatasetPlaceholder}</option>
        {(datasets ?? []).map((dataset) => (
          <option key={dataset.dataset_id} value={dataset.dataset_id}>
            {dataset.name} · {dataset.dataset_id}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section aria-label={strings.applySectionAria} className="mt-2 min-w-0">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {strings.applyHeading} · {family}
      </div>
      {datasetsError !== null ? <ErrorBanner message={datasetsError} /> : null}
      {family === "tabular_autoencoder" ? (
        datasetPicker
      ) : family === "dmpnn" ? (
        <div className="flex flex-wrap items-end gap-2">
          {datasetPicker}
          <label className="text-xs text-[var(--color-muted-foreground)]">
            SMILES column
            <select
              value={smilesColumn}
              onChange={(event) => setSmilesColumn(event.target.value)}
              disabled={datasetId === "" || columns.length === 0}
              className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="">Select column</option>
              {columns.map((column) => <option key={column} value={column}>{column}</option>)}
            </select>
          </label>
          <p className="basis-full text-[11px] text-[var(--color-muted-foreground)]">
            The complete selected column is read before prediction. This UI lane accepts at most 500 rows and refuses truncated data.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          <label className="block text-xs text-[var(--color-muted-foreground)]">
            {family === "graph" ? "New graph batch (JSON)" : "New sequence batch (JSON)"}
          </label>
          <textarea
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            rows={5}
            placeholder={
              family === "graph"
                ? '{"graphs":[{"x":[[1,0],[0,1]],"edge_index":[[0,1],[1,0]]}]}'
                : '{"sequences":[{"steps":[[0.1,0.2],[0.3,0.4]]}]}'
            }
            aria-label={family === "graph" ? "new graph batch JSON" : "new sequence batch JSON"}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
          />
          <p className="text-[11px] text-[var(--color-muted-foreground)]">
            Preserve the input shape used during training: graph node-feature width or sequence channel count and step layout must match.
          </p>
        </div>
      )}
      <div className="mt-2">
        <Button
          size="sm"
          variant="outline"
          disabled={
            busy ||
            ((family === "tabular_autoencoder") && datasetId === "") ||
            (family === "dmpnn" && (datasetId === "" || smilesColumn === "")) ||
            ((family === "graph" || family === "sequence_cnn") && inputText.trim() === "")
          }
          onClick={() => void runPredict()}
          className="h-7 px-2 text-[11px]"
        >
          {busy ? strings.applyPredictingLabel : strings.applyPredictButton}
        </Button>
      </div>
      {error !== null ? <div className="mt-2"><ErrorBanner message={error} /></div> : null}
      {result !== null ? (
        <pre role="status" className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-2 text-[10px] leading-relaxed text-[var(--color-muted-foreground)]">
          {result}
        </pre>
      ) : null}
    </section>
  );
}

export function ModelRegistry({
  className,
  variant = "full",
  description,
}: ModelRegistryProps) {
  const showCatalog = variant !== "reuse";
  // part27 Phase 6 (r578) — the card's chrome rides the live locale
  // through the ``modelRegistry`` branch; every machine VALUE (the
  // model ids/names, the backend's task vocabulary, the requires
  // tokens, the notes, the metrics, the timestamps, the dataset ids,
  // the filenames, the store bound, the backend's error strings)
  // stays machine.
  const { t } = useTranslation();
  const strings = t.modelRegistry;
  // the catalog (one full fetch — the filters derive over it)
  const [catalog, setCatalog] = useState<readonly ModelCatalogEntry[] | null>(
    null,
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [availableOnly, setAvailableOnly] = useState(false);

  // the trained registry
  const [trained, setTrained] = useState<readonly TrainedModelView[] | null>(
    null,
  );
  const [trainedError, setTrainedError] = useState<string | null>(null);
  const [trainedBusy, setTrainedBusy] = useState(false);
  const [openModelId, setOpenModelId] = useState<string | null>(null);
  const [details, setDetails] = useState<
    Readonly<Record<string, TrainedModelView>>
  >({});
  const [detailBusyId, setDetailBusyId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  // the export / delete action lanes (per-model status lines)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<ActionStatus | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [cardFormat, setCardFormat] = useState<
    "md" | "html" | "json" | "pdf"
  >("md");

  // r762 — the import lane (the card's top lane) + the apply lane's
  // own dataset listing (the registry reads the SAME dataset listing
  // the Select Dataset stage rides — a minimal list fetch here, no
  // new registry architecture)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importStatus, setImportStatus] = useState<ImportStatus | null>(null);
  const [datasets, setDatasets] = useState<readonly DatasetView[] | null>(null);
  const [datasetsError, setDatasetsError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setCatalogBusy(showCatalog);
    setTrainedBusy(true);
    setCatalogError(null);
    setTrainedError(null);
    try {
      // The reuse view skips the unrelated ML algorithm catalog; both
      // variants share the same trained-model and registered-dataset stores.
      const [catalogResponse, trainedResponse, datasetsResponse] =
        await Promise.all([
          showCatalog ? mlApi.catalog(undefined, false) : Promise.resolve(null),
          mlApi.trained(),
          datasetsApi.list(),
        ]);
      setCatalog(catalogResponse?.models ?? []);
      setTrained(trainedResponse.models);
      setDatasets(datasetsResponse.datasets);
      setDatasetsError(null);
    } catch (err) {
      const message = describeError(err);
      if (showCatalog) setCatalogError(message);
      setTrainedError(message);
      setDatasets(null);
      setDatasetsError(message);
    } finally {
      setCatalogBusy(false);
      setTrainedBusy(false);
    }
  }, [showCatalog]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // one fetch per model_id (the registry record caches per model);
  // a failed fetch never caches, so a re-open retries
  const toggleModel = useCallback(
    async (modelId: string) => {
      if (openModelId === modelId) {
        setOpenModelId(null);
        return;
      }
      setOpenModelId(modelId);
      if (details[modelId] !== undefined) {
        return;
      }
      setDetailError(null);
      setDetailBusyId(modelId);
      try {
        const detail = await mlApi.trainedView(modelId);
        setDetails((prev) => ({ ...prev, [modelId]: detail }));
        setDetailBusyId(null);
      } catch (err) {
        setDetailError(describeError(err));
        setDetailBusyId(null);
      }
    },
    [openModelId, details],
  );

  const exportModel = useCallback(async (model: TrainedModelView) => {
    setActionError(null);
    setActionStatus(null);
    setActionBusyId(model.model_id);
    try {
      const artifact = await mlApi.exportTrained(model.model_id);
      const download = await artifactsApi.download(artifact.artifact_id);
      // part30 Phase 5 — the view-first trusted-name resolution + the
      // format-signature verification ride saveDownloadedBlob itself
      const outcome = await saveDownloadedBlob(
        download,
        download.filename,
        artifact,
      );
      setActionStatus({
        kind: "exported",
        filename: outcome.filename,
        sizeBytes: artifact.size_bytes,
        digest: {
          verified: download.digest_verified,
          prefix: download.actual_sha256?.slice(0, 16) ?? "",
        },
      });
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setActionBusyId(null);
    }
  }, []);

  // the r426 connect-up — the part23 §2.4 first-class PDF report lane
  // (POST /api/v1/ml/report's first SPA consumer): the backend-built
  // report registered as an application/pdf artifact, then downloaded
  // through the same token-header + digest-verified lane as the export
  const generateReport = useCallback(async (model: TrainedModelView) => {
    setActionError(null);
    setActionStatus(null);
    setActionBusyId(model.model_id);
    try {
      const response = await mlApi.modelReport({
        modelId: model.model_id,
        datasetId: model.dataset_id || null,
        mode: "sync",
      });
      if (response.mode !== "sync") {
        setActionStatus({
          kind: "queued",
          name: model.name,
          jobId: response.job.job_id,
        });
        return;
      }
      const download = await artifactsApi.download(
        response.artifact.artifact_id,
      );
      // part30 Phase 5 — the view-first trusted-name resolution + the
      // format-signature verification ride saveDownloadedBlob itself
      const outcome = await saveDownloadedBlob(
        download,
        download.filename,
        response.artifact,
      );
      setActionStatus({
        kind: "reported",
        filename: outcome.filename,
        sizeBytes: response.artifact.size_bytes,
        digest: {
          verified: download.digest_verified,
          prefix: download.actual_sha256?.slice(0, 16) ?? "",
        },
      });
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setActionBusyId(null);
    }
  }, []);

  // the part35 card-export lane: GET /ml/trained/{id}/model-card's first
  // SPA consumer — the backend registers the card as an artifact and
  // the download rides the same token-header + digest-verified lane
  const exportCard = useCallback(async (model: TrainedModelView) => {
    setActionError(null);
    setActionStatus(null);
    setActionBusyId(model.model_id);
    try {
      const card = await mlApi.modelCard(model.model_id, {
        datasetId: model.dataset_id || null,
        fmt: cardFormat,
      });
      const download = await artifactsApi.download(card.artifact.artifact_id);
      const outcome = await saveDownloadedBlob(
        download,
        download.filename,
        card.artifact,
      );
      setActionStatus({
        kind: "carded",
        filename: outcome.filename,
        sizeBytes: card.artifact.size_bytes,
        digest: {
          verified: download.digest_verified,
          prefix: download.actual_sha256?.slice(0, 16) ?? "",
        },
      });
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setActionBusyId(null);
    }
  }, [cardFormat]);

  const evictModel = useCallback(
    async (model: TrainedModelView) => {
      setActionError(null);
      setActionStatus(null);
      setActionBusyId(model.model_id);
      setConfirmDeleteId(null);
      try {
        const answer = await mlApi.evictTrained(model.model_id);
        setTrained((prev) =>
          prev === null
            ? prev
            : prev.filter((m) => m.model_id !== model.model_id),
        );
        setOpenModelId((prev) => (prev === model.model_id ? null : prev));
        setActionStatus({
          kind: "evicted",
          name: model.name,
          evictedId: answer.evicted,
          remaining: answer.remaining,
        });
      } catch (err) {
        // a raced eviction (the id already gone) refreshes honestly
        setActionError(describeError(err));
        await refresh();
      } finally {
        setActionBusyId(null);
      }
    },
    [refresh],
  );

  // r762 — the import lane's action: the multipart upload rides
  // mlApi.importBundle, the answer's status line composes at render
  // time, the version caution renders as its own VISIBLE line (never
  // silently dropped), and the registry listing refreshes so the
  // imported row appears without a manual refresh
  const importBundle = useCallback(
    async (file: File) => {
      setActionError(null);
      setImportStatus(null);
      setImportBusy(true);
      try {
        const answer: ImportBundleResponse = await mlApi.importBundle(file);
        setImportStatus({
          name: answer.model.name,
          task: answer.model.task,
          family: answer.model.model_family ?? "tabular",
          features: answer.bundle.features.length,
          versionWarning: answer.version_warning,
        });
        await refresh();
      } catch (err) {
        // the route's typed 422 (wrong suffix, non-PharmaML bundle, no
        // features, bad task) surfaces verbatim through the banner
        setActionError(describeError(err));
      } finally {
        setImportBusy(false);
      }
    },
    [refresh],
  );

  const trainedNewestFirst = useMemo(
    () => (trained === null ? [] : [...trained].reverse()),
    [trained],
  );
  // Export is available in both ML and DL registry views; DL's reuse
  // view intentionally omits catalog/report controls but not model saving.
  const trainedHeaderKeys = [
    "headerVersion",
    "headerModel",
    "headerTask",
    "headerDataset",
    "headerCvMeanStd",
    "headerTrainRows",
    "headerCreated",
    "headerActions",
  ] as const;

  const detailCell = (modelId: string): ReactNode => {
    const detail = details[modelId];
    if (detailBusyId === modelId && detail === undefined) {
      return (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          <LoaderCircle aria-hidden className="mr-1 inline h-3.5 w-3.5 animate-spin" />
          {strings.recordBusyState}
        </p>
      );
    }
    if (detail === undefined) {
      if (detailError !== null) {
        return <ErrorBanner message={detailError} />;
      }
      return null;
    }
    return <TrainedDetail model={detail} />;
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Boxes aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
          {strings.title}
          <span
            className="rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]"
            aria-label={strings.trainedCountAria}
          >
            {trainedBusy
              ? "…"
              : `${trained === null ? 0 : trained.length} / ${TRAINED_STORE_BOUND}`}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
            disabled={catalogBusy || trainedBusy}
            aria-label={strings.refreshAria}
            className="ml-auto"
          >
            <RotateCw aria-hidden className="h-3.5 w-3.5" />
          </Button>
        </CardTitle>
        <CardDescription>
          {description ?? strings.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* r762 — the import lane (the card's top lane): the file input
            + the Import button over the multipart POST /api/v1/ml/import;
            the imported model's row lands in the listing below through
            the refresh, and the version caution renders as its own
            visible line — never silent, never an error banner (an
            imported version-skewed bundle is still an import) */}
        <section aria-label={strings.importSectionAria} className="min-w-0">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
            {strings.importHeading}
          </div>
          <p className="mb-2 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {strings.importNote}
          </p>
          <p
            role="note"
            className="mb-2 rounded-md border border-[var(--color-status-warning)] bg-[var(--color-status-warning-bg)] px-3 py-1.5 text-xs text-[var(--color-status-warning)]"
          >
            {strings.importSecurityWarning}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-[var(--color-muted-foreground)]">
              <input
                type="file"
                accept=".joblib,.pkl"
                aria-label={strings.importFileAria}
                onChange={(event) => {
                  // the picked file rides the button's disabled gate —
                  // no submit-on-pick, the explicit Import button is the
                  // action (a mis-pick just re-picks)
                  setSelectedFile(event.target.files?.[0] ?? null);
                }}
                className="text-xs text-[var(--color-muted-foreground)] file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-[var(--color-border)] file:bg-[var(--color-card)] file:px-2 file:py-1 file:text-xs file:text-[var(--color-foreground)]"
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={selectedFile === null || importBusy}
              onClick={() =>
                selectedFile === null ? undefined : void importBundle(selectedFile)
              }
              className="h-7 px-2 text-[11px]"
            >
              {importBusy ? strings.importBusyLabel : strings.importButton}
            </Button>
          </div>
          {importStatus !== null ? (
            <p
              role="status"
              className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-1.5 text-xs text-[var(--color-foreground)]"
            >
              {fmtN(strings.importStatusTemplate, [
                importStatus.name,
                importStatus.task,
                String(importStatus.features),
              ])}
            </p>
          ) : null}
          {importStatus !== null ? (
            <p
              role="status"
              className="mt-1 text-[11px] font-mono text-[var(--color-muted-foreground)]"
            >
              model_family: {importStatus.family}
            </p>
          ) : null}
          {importStatus?.versionWarning != null ? (
            <p
              role="status"
              className="mt-2 break-words border-l-2 border-[var(--color-status-warning)] bg-[var(--color-status-warning-bg)] px-3 py-1.5 text-xs text-[var(--color-status-warning)]"
            >
              {fmt(
                strings.importVersionWarningTemplate,
                importStatus.versionWarning,
              )}
            </p>
          ) : null}
        </section>

        {showCatalog ? (
          <CatalogSection
            entries={catalog}
            busy={catalogBusy}
            error={catalogError}
            filter={filter}
            onFilter={setFilter}
            availableOnly={availableOnly}
            onAvailableOnly={setAvailableOnly}
          />
        ) : null}

        <section aria-label={strings.trainedSectionAria} className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-foreground)]">
              {strings.trainedHeading}
            </span>
            <span
              className="rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]"
              aria-label={strings.trainedBoundAria}
            >
              {trained === null
                ? "…"
                : fmt2(
                    strings.trainedCountTemplate,
                    String(trained.length),
                    String(TRAINED_STORE_BOUND),
                  )}
            </span>
            <label className="ml-auto flex items-center gap-1.5 text-[11px] text-[var(--color-muted-foreground)]">
              {strings.cardFormatLabel}
              <select
                value={cardFormat}
                onChange={(event) =>
                  setCardFormat(event.target.value as "md" | "html" | "json")
                }
                aria-label={strings.cardFormatLabel}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-0.5 text-[11px]"
              >
                <option value="md">{strings.cardFormatMd}</option>
                <option value="html">{strings.cardFormatHtml}</option>
                <option value="json">{strings.cardFormatJson}</option>
                <option value="pdf">{strings.cardFormatPdf}</option>
              </select>
            </label>
          </div>
          {trainedError !== null ? <ErrorBanner message={trainedError} /> : null}
          {actionError !== null ? <ErrorBanner message={actionError} /> : null}
          {actionStatus !== null ? (
            <p
              role="status"
              className="mb-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-1.5 text-xs text-[var(--color-foreground)]"
            >
              {actionStatusText(actionStatus, strings)}
            </p>
          ) : null}
          {trained === null ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              <LoaderCircle aria-hidden className="mr-1 inline h-3.5 w-3.5 animate-spin" />
              {strings.trainedBusyState}
            </p>
          ) : trainedNewestFirst.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {strings.trainedEmptyState}
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-96 overflow-auto">
                <table
                  className="w-full border-collapse text-xs"
                  aria-label={strings.trainedTableAria}
                >
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {trainedHeaderKeys.map((headerKey) => (
                        <th
                          key={headerKey}
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                        >
                          {strings[headerKey]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {trainedNewestFirst.map((model) => {
                      const { version, total } = versionIndex(
                        model,
                        trainedNewestFirst,
                      );
                      const busy = actionBusyId === model.model_id;
                      return (
                        <Fragment key={model.model_id}>
                          <tr
                            onClick={() => void toggleModel(model.model_id)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                void toggleModel(model.model_id);
                              }
                            }}
                            tabIndex={0}
                            aria-label={fmt(
                              strings.trainedRowAriaTemplate,
                              model.model_id,
                            )}
                            className={`cursor-pointer border-t border-[var(--color-border)] focus:outline-none focus-visible:bg-[var(--color-accent)] ${
                              openModelId === model.model_id
                                ? "bg-[var(--color-accent)]"
                                : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                            }`}
                          >
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {fmt2(
                                strings.versionCellTemplate,
                                String(version),
                                String(total),
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                              {model.name}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {model.task}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {model.dataset_id || "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {model.cv_mean === null
                                ? "—"
                                : `${model.cv_mean.toFixed(4)}${
                                    model.cv_std === null
                                      ? ""
                                      : ` ± ${model.cv_std.toFixed(4)}`
                                  }`}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {model.n_train_rows}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {model.created_at}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5">
                              <span className="flex items-center gap-1">
                                {showCatalog ? (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busy}
                                      aria-label={fmt(strings.reportAriaTemplate, model.name)}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        void generateReport(model);
                                      }}
                                      className="h-6 px-2"
                                    >
                                      <FileText aria-hidden className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busy}
                                      aria-label={fmt(strings.cardAriaTemplate, model.name)}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        void exportCard(model);
                                      }}
                                      className="h-6 px-2"
                                    >
                                      <FileDown aria-hidden className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  aria-label={fmt(strings.exportAriaTemplate, model.name)}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    void exportModel(model);
                                  }}
                                  className="h-6 px-2"
                                >
                                  <Download aria-hidden className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant={confirmDeleteId === model.model_id ? "destructive" : "outline"}
                                  disabled={busy}
                                  aria-label={fmt(strings.deleteAriaTemplate, model.name)}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (confirmDeleteId === model.model_id) {
                                      void evictModel(model);
                                    } else {
                                      setConfirmDeleteId(model.model_id);
                                    }
                                  }}
                                  className="h-6 px-2"
                                >
                                  <Trash2 aria-hidden className="h-3.5 w-3.5" />
                                  {confirmDeleteId === model.model_id ? strings.confirmButton : ""}
                                </Button>
                              </span>
                            </td>
                          </tr>
                          {openModelId === model.model_id ? (
                            <tr className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                              <td colSpan={8} className="px-3 py-3">
                                {detailCell(model.model_id)}
                                {/* r762 — the per-model apply lane rides the
                                    expanded record row: the dataset select +
                                    the Predict button (the row's own model,
                                    the user's own dataset pick) */}
                                <ApplyLane
                                  model={model}
                                  datasets={datasets}
                                  datasetsError={datasetsError}
                                />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            {fmt(
              strings.trainedFootnoteTemplate,
              String(TRAINED_STORE_BOUND),
            )}
          </p>
        </section>
      </CardContent>
    </Card>
  );
}
