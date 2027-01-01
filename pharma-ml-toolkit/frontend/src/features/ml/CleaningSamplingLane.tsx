/**
 * The part25 Phase-14 lane — the auditable cleaning pipeline and the
 * survey sampling designs over the REAL backend (`/api/v1/cleaning`
 * + `/api/v1/sampling`): the nine cleaning kinds (the op chain
 * builder with preview/dry-run, the audited apply, the deterministic
 * undo — every changed/dropped row with its reason), the fit-frame
 * leakage discipline (learning ops fit on the training table, frozen
 * parameters everywhere else), the derived-dataset registry, and the
 * nine sampling designs (five probability with inclusion
 * probabilities and weights, four non-probability with the honest
 * not-representative statement — no fabricated probabilities).
 *
 * The lane's own visual language: a probability draw paints its
 * inclusion probabilities and design weights; a non-probability
 * draw paints the honesty statement instead — the numbers that do
 * not exist are never invented.  A backend 422 surfaces verbatim in
 * the banner.
 */

import { useCallback, useEffect, useState } from "react";
import { Brush, Shuffle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  cleaningApi,
  samplingApi,
  type CleaningCatalogView,
  type CleaningOpPayload,
  type CleaningRunView,
  type DerivedDatasetView,
  type SamplingCatalogView,
  type SamplingDrawView,
} from "@/services/ml/dataCleaning";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const SELECT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";
const INPUT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const apiDetail = (error as { detail?: unknown }).detail;
    if (apiDetail && typeof apiDetail === "string") {
      return apiDetail;
    }
    return error.message;
  }
  return String(error);
}

/** The lane's demo source table: deliberately imperfect (a null, a
 * duplicate assay pair, an outlier) so every operation has something
 * honest to report. */
const SOURCE_COLUMNS: Record<string, (number | string | null)[]> = {
  cmpd: ["C01", "C02", "C03", "C04", "C05", "C06"],
  logp: [1.0, null, 3.0, 2.5, 40.0, 2.0],
  assay: ["A", "B", "A", "B", "A", "B"],
  score: [3.0, 1.0, 2.0, 4.0, 5.0, 1.0],
};

const DEFAULT_CHAIN: CleaningOpPayload[] = [
  {
    kind: "missing",
    params: { columns: ["logp"], strategy: "fill_median" },
  },
  { kind: "duplicates", params: { subset: ["assay"] } },
  { kind: "outliers", params: { columns: ["logp"] } },
];

// ---------------------------------------------------------------------------
// the cleaning half
// ---------------------------------------------------------------------------

function CleaningWorkbench({
  onResult,
}: {
  onResult?: (run: CleaningRunView | null) => void;
} = {}) {
  // (part27 Phase 6, r533 — the thirty-rounds firing continuing) the ML
  // page's Cleaning/Sampling annex lane rides the live locale through the
  // ``mlCleaningSampling`` branch (the FeatureChips precedent — the
  // component itself binds the dictionary, so the MLPage mount at the
  // ``cleaning-sampling`` stage needs no change): the card title, the
  // catalog line's chrome, the chain label with its malformed-JSON error,
  // the three buttons with their busy labels, the audit lines' chrome
  // templates, and the derived-registry lines localize; the op kind
  // tokens, the request vocabulary, the backend's own rules, the per-row
  // reasons, and every measured VALUE stay machine verbatim.
  const { t } = useTranslation();
  const cleaningSamplingStrings = t.mlCleaningSampling;

  const [catalog, setCatalog] = useState<CleaningCatalogView | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [chain, setChain] = useState<CleaningOpPayload[]>(DEFAULT_CHAIN);
  const [run, setRun] = useState<CleaningRunView | null>(null);
  const [derived, setDerived] = useState<DerivedDatasetView[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onResult?.(run);
  }, [run, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  useEffect(() => {
    let cancelled = false;
    cleaningApi
      .catalog()
      .then((view) => {
        if (!cancelled) {
          setCatalog(view);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setCatalogError(describeError(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshDerived = useCallback(() => {
    cleaningApi
      .derived()
      .then(setDerived)
      .catch(() => setDerived([]));
  }, []);

  const runChain = useCallback(
    (mode: "preview" | "apply" | "undo") => {
      setBusy(mode);
      setError(null);
      const request =
        mode === "preview"
          ? cleaningApi.preview(SOURCE_COLUMNS, chain)
          : mode === "apply"
            ? cleaningApi.apply(SOURCE_COLUMNS, chain, {
                sourceName: "lane-demo-source",
                registerName: `lane-derived-${Date.now()}`,
              })
            : cleaningApi.undo(SOURCE_COLUMNS, chain, 1);
      request
        .then((view) => {
          setRun(view);
          if (mode === "apply") {
            refreshDerived();
          }
        })
        .catch((cause: unknown) => setError(describeError(cause)))
        .finally(() => setBusy(null));
    },
    [chain, refreshDerived],
  );

  const learningOps = catalog?.learningKinds ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Brush aria-hidden className="size-4" />
          {cleaningSamplingStrings.cleaningTitle}
        </CardTitle>
        <CardDescription>
          {catalog
            ? fmtN(cleaningSamplingStrings.cleaningCatalogTemplate, [
                String(catalog.kinds.length),
                String(learningOps.length),
              ])
            : cleaningSamplingStrings.loadingCatalog}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {catalogError ? (
          <p
            role="alert"
            className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
          >
            {fmtN(cleaningSamplingStrings.catalogFailedTemplate, [
              catalogError,
            ])}
          </p>
        ) : null}

        {/* the op chain (editable as JSON — the audit surface) */}
        <div>
          <label
            htmlFor="cleaning-chain"
            className="text-xs font-semibold text-[var(--color-foreground)]"
          >
            {cleaningSamplingStrings.chainLabel}
          </label>
          <textarea
            id="cleaning-chain"
            className={`${INPUT_CLASS} mt-1 font-mono text-xs`}
            rows={6}
            value={JSON.stringify(chain, null, 1)}
            onChange={(event) => {
              try {
                const parsed = JSON.parse(event.target.value) as
                  CleaningOpPayload[];
                if (Array.isArray(parsed)) {
                  setChain(parsed);
                  setError(null);
                }
              } catch {
                setError(cleaningSamplingStrings.chainMalformed);
              }
            }}
          />
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            {catalog?.fitFrameRule}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => runChain("preview")}
          >
            {busy === "preview"
              ? cleaningSamplingStrings.previewingLabel
              : cleaningSamplingStrings.previewButton}
          </Button>
          <Button
            size="sm"
            disabled={busy !== null}
            onClick={() => runChain("apply")}
          >
            {busy === "apply"
              ? cleaningSamplingStrings.applyingLabel
              : cleaningSamplingStrings.applyButton}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => runChain("undo")}
          >
            {busy === "undo"
              ? cleaningSamplingStrings.undoingLabel
              : cleaningSamplingStrings.undoButton}
          </Button>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
          >
            {error}
          </p>
        ) : null}

        {run ? (
          <div className="space-y-3">
            <p className="text-xs font-medium">
              {run.dryRun
                ? cleaningSamplingStrings.dryRunWord
                : cleaningSamplingStrings.appliedWord}{" "}
              · {cleaningSamplingStrings.fitScopeLead}{" "}
              <span className="font-mono">{run.fitScope}</span> ·{" "}
              {run.nChanged} {cleaningSamplingStrings.changedWord} ·{" "}
              {run.nDropped} {cleaningSamplingStrings.droppedWord}
              {run.nRows !== null
                ? fmtN(cleaningSamplingStrings.rowsOutSuffixTemplate, [
                    String(run.nRows),
                  ])
                : ""}
            </p>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {run.reports.map((report, index) => (
                <div
                  key={`${report.kind}-${index}`}
                  className="rounded-md border border-[var(--color-border)] p-3 text-xs"
                >
                  <p className="font-semibold">
                    {index + 1}. {report.kind} — {report.nChanged}{" "}
                    {cleaningSamplingStrings.changedWord},{" "}
                    {report.nDropped} {cleaningSamplingStrings.droppedWord}
                    {report.fitParams
                      ? cleaningSamplingStrings.learnedSuffix
                      : ""}
                  </p>
                  {report.notes.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 text-[var(--color-muted-foreground)]">
                      {report.notes.map((note, i) => (
                        <li key={i}>{note}</li>
                      ))}
                    </ul>
                  ) : null}
                  {Object.keys(report.reasons).length > 0 ? (
                    <ul className="mt-1 space-y-0.5 font-mono pl-1">
                      {Object.entries(report.reasons)
                        .slice(0, 12)
                        .map(([row, reason]) => (
                          <li key={row}>
                            {fmtN(cleaningSamplingStrings.rowReasonTemplate, [
                              row,
                              reason,
                            ])}
                          </li>
                        ))}
                    </ul>
                  ) : null}
                  {report.fitParams ? (
                    <p className="mt-1 font-mono text-[var(--color-muted-foreground)]">
                      {fmtN(cleaningSamplingStrings.frozenParamsTemplate, [
                        JSON.stringify(report.fitParams),
                      ])}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            {run.registration ? (
              <p className="text-xs">
                {cleaningSamplingStrings.registeredDerivedLead}{" "}
                <span className="font-mono">
                  {run.registration.name}
                </span>{" "}
                {fmtN(cleaningSamplingStrings.registeredTailTemplate, [
                  run.registration.operations.join(" -> "),
                  String(run.registration.nRows),
                ])}
              </p>
            ) : null}
          </div>
        ) : null}

        {derived.length > 0 ? (
          <div>
            <p className="text-xs font-semibold">
              {fmtN(cleaningSamplingStrings.derivedRegistryTitleTemplate, [
                String(derived.length),
              ])}
            </p>
            <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs">
              {derived.slice(-5).map((record) => (
                <li key={record.name} className="font-mono">
                  {fmtN(cleaningSamplingStrings.derivedRecordTemplate, [
                    record.name,
                    record.operations.join(" -> "),
                    String(record.nRows),
                    record.sourceName,
                  ])}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// the sampling half
// ---------------------------------------------------------------------------

function SamplingDesigner({
  onResult,
}: {
  onResult?: (draw: SamplingDrawView | null) => void;
} = {}) {
  // (r533 continued) the sampling half rides the same branch: the card
  // title, the designs' catalog line, the design select's display names,
  // the n/seed labels with the seed suffixes, the Draw button with its
  // busy label, and the draw lines' chrome templates localize; the design
  // ids, the stratum key, the backend's own splits note, and the draw's
  // own statement stay machine verbatim.
  const { t } = useTranslation();
  const cleaningSamplingStrings = t.mlCleaningSampling;

  // the nine design display names ride the branch (the ids — the request
  // vocabulary — stay the machine keys of this record)
  const designLabels: Record<string, string> = {
    simple_random: cleaningSamplingStrings.designSimpleRandom,
    systematic: cleaningSamplingStrings.designSystematic,
    stratified: cleaningSamplingStrings.designStratified,
    cluster: cleaningSamplingStrings.designCluster,
    multistage: cleaningSamplingStrings.designMultistage,
    convenience: cleaningSamplingStrings.designConvenience,
    snowball: cleaningSamplingStrings.designSnowball,
    quota: cleaningSamplingStrings.designQuota,
    purposive: cleaningSamplingStrings.designPurposive,
  };

  const [catalog, setCatalog] = useState<SamplingCatalogView | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [design, setDesign] = useState("stratified");
  const [n, setN] = useState(4);
  const [seed, setSeed] = useState(42);
  const [draw, setDraw] = useState<SamplingDrawView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onResult?.(draw);
  }, [draw, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  useEffect(() => {
    let cancelled = false;
    samplingApi
      .catalog()
      .then((view) => {
        if (!cancelled) {
          setCatalog(view);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setCatalogError(describeError(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runDraw = useCallback(() => {
    setBusy(true);
    setError(null);
    samplingApi
      .draw(design, SOURCE_COLUMNS, { n, seed, stratum: "assay" })
      .then(setDraw)
      .catch((cause: unknown) => setError(describeError(cause)))
      .finally(() => setBusy(false));
  }, [design, n, seed]);

  const isProbability = catalog?.designs[design]?.probability ?? false;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Shuffle aria-hidden className="size-4" />
          {cleaningSamplingStrings.samplingTitle}
        </CardTitle>
        <CardDescription>
          {catalog
            ? fmtN(cleaningSamplingStrings.samplingCatalogTemplate, [
                String(catalog.probability.length),
                String(catalog.nonProbability.length),
              ])
            : cleaningSamplingStrings.loadingDesigns}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {catalogError ? (
          <p
            role="alert"
            className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
          >
            {fmtN(cleaningSamplingStrings.catalogFailedTemplate, [
              catalogError,
            ])}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="sampling-design"
              className="text-xs font-semibold text-[var(--color-foreground)]"
            >
              {cleaningSamplingStrings.designLabel}
            </label>
            <select
              id="sampling-design"
              className={`${SELECT_CLASS} mt-1`}
              value={design}
              onChange={(event) => setDesign(event.target.value)}
            >
              {(catalog
                ? [...catalog.probability, ...catalog.nonProbability]
                : Object.keys(designLabels)
              ).map((name) => (
                <option key={name} value={name}>
                  {designLabels[name] ?? name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="sampling-n"
              className="text-xs font-semibold text-[var(--color-foreground)]"
            >
              {cleaningSamplingStrings.nLabel}
            </label>
            <input
              id="sampling-n"
              type="number"
              min={1}
              max={6}
              className={`${INPUT_CLASS} mt-1`}
              value={n}
              onChange={(event) => setN(Number(event.target.value) || 1)}
            />
          </div>
          <div>
            <label
              htmlFor="sampling-seed"
              className="text-xs font-semibold text-[var(--color-foreground)]"
            >
              {cleaningSamplingStrings.seedLabel}{" "}
              {isProbability
                ? cleaningSamplingStrings.seedRequiredSuffix
                : cleaningSamplingStrings.seedUnusedSuffix}
            </label>
            <input
              id="sampling-seed"
              type="number"
              min={0}
              className={`${INPUT_CLASS} mt-1`}
              value={seed}
              onChange={(event) => setSeed(Number(event.target.value) || 0)}
            />
          </div>
        </div>

        <Button size="sm" disabled={busy} onClick={runDraw}>
          {busy
            ? cleaningSamplingStrings.drawingLabel
            : cleaningSamplingStrings.drawButton}
        </Button>

        {error ? (
          <p
            role="alert"
            className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
          >
            {error}
          </p>
        ) : null}

        {catalog ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {catalog.splitsNote}
          </p>
        ) : null}

        {draw ? (
          <div className="space-y-2">
            <p className="text-xs font-medium">
              {fmtN(cleaningSamplingStrings.drawnLineTemplate, [
                String(draw.nSample),
                String(draw.nPopulation),
              ])}{" "}
              ·{" "}
              {draw.probability
                ? cleaningSamplingStrings.probabilityDesignWord
                : cleaningSamplingStrings.nonProbabilityDesignWord}
            </p>
            {draw.probability ? (
              <p className="font-mono text-xs">
                {cleaningSamplingStrings.inclusionLead}{" "}
                {draw.inclusionProb
                  ?.map((p) => p.toFixed(3))
                  .join(", ")}{" "}
                · {cleaningSamplingStrings.weightsLead}{" "}
                {draw.weight?.map((w) => w.toFixed(2)).join(", ")}
              </p>
            ) : (
              <p className="rounded-md bg-[var(--color-status-warning-bg)] px-3 py-2 text-xs text-[var(--color-status-warning)]">
                {draw.statement}
              </p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// the lane
// ---------------------------------------------------------------------------

export function CleaningSamplingLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
} = {}) {
  const { t } = useTranslation();
  const cleaningSamplingStrings = t.mlCleaningSampling;
  const [cleanResult, setCleanResult] = useState<CleaningRunView | null>(null);
  const [sampleResult, setSampleResult] = useState<SamplingDrawView | null>(null);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (cleanResult !== null) {
      rows.push({
        kind: "cleaning_summary",
        source_name: cleanResult.sourceName,
        fit_scope: cleanResult.fitScope,
        dry_run: cleanResult.dryRun,
        n_changed: cleanResult.nChanged,
        n_dropped: cleanResult.nDropped,
        n_rows: cleanResult.nRows,
        registration_name: cleanResult.registration?.name ?? null,
      });
      cleanResult.reports.forEach((report, index) => {
        rows.push({
          kind: "cleaning_report",
          index,
          report_kind: report.kind,
          n_changed: report.nChanged,
          n_dropped: report.nDropped,
          notes: report.notes.join("; "),
        });
      });
    }
    if (sampleResult !== null) {
      rows.push({
        kind: "sampling_summary",
        design: sampleResult.design,
        probability: sampleResult.probability,
        representative: sampleResult.representative,
        seed: sampleResult.seed,
        n_population: sampleResult.nPopulation,
        n_sample: sampleResult.nSample,
        statement: sampleResult.statement,
      });
      const columns = Object.keys(sampleResult.columns);
      for (let i = 0; i < sampleResult.nSample; i++) {
        const row: Record<string, unknown> = { kind: "sample_row", index: i };
        for (const column of columns) {
          row[column] = sampleResult.columns[column]?.[i] ?? null;
        }
        rows.push(row);
      }
    }
    if (rows.length === 0) {
      onResult(null);
      return;
    }
    onResult({ title: "Cleaning and sampling result", rows });
  }, [cleanResult, sampleResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
    <section
      aria-label={cleaningSamplingStrings.laneSectionAria}
      className="space-y-4"
    >
      <CleaningWorkbench onResult={setCleanResult} />
      <SamplingDesigner onResult={setSampleResult} />
    </section>
  );
}
