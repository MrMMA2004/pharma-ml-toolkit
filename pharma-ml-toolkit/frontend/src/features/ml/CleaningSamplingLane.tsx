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

function CleaningWorkbench() {
  const [catalog, setCatalog] = useState<CleaningCatalogView | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [chain, setChain] = useState<CleaningOpPayload[]>(DEFAULT_CHAIN);
  const [run, setRun] = useState<CleaningRunView | null>(null);
  const [derived, setDerived] = useState<DerivedDatasetView[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          Data cleaning (auditable, dry-run first)
        </CardTitle>
        <CardDescription>
          {catalog
            ? `${catalog.kinds.length} operation kinds · ${
                learningOps.length
              } learn from data (fit on the training table, frozen everywhere else)`
            : "loading the catalog…"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {catalogError ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            catalog failed: {catalogError}
          </p>
        ) : null}

        {/* the op chain (editable as JSON — the audit surface) */}
        <div>
          <label
            htmlFor="cleaning-chain"
            className="text-xs font-semibold text-[var(--color-foreground)]"
          >
            Operation chain (kind + params, applied top to bottom)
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
                setError("the chain JSON is malformed — not applied");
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
            {busy === "preview" ? "previewing…" : "Preview (dry run)"}
          </Button>
          <Button
            size="sm"
            disabled={busy !== null}
            onClick={() => runChain("apply")}
          >
            {busy === "apply" ? "applying…" : "Apply + register derived"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => runChain("undo")}
          >
            {busy === "undo" ? "undoing…" : "Undo last step"}
          </Button>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        {run ? (
          <div className="space-y-3">
            <p className="text-xs font-medium">
              {run.dryRun ? "dry run" : "applied"} · fit scope:{" "}
              <span className="font-mono">{run.fitScope}</span> ·{" "}
              {run.nChanged} changed · {run.nDropped} dropped
              {run.nRows !== null ? ` · ${run.nRows} rows out` : ""}
            </p>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {run.reports.map((report, index) => (
                <div
                  key={`${report.kind}-${index}`}
                  className="rounded-md border border-[var(--color-border)] p-3 text-xs"
                >
                  <p className="font-semibold">
                    {index + 1}. {report.kind} — {report.nChanged} changed,{" "}
                    {report.nDropped} dropped
                    {report.fitParams
                      ? " · learned from the fit table"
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
                            row {row}: {reason}
                          </li>
                        ))}
                    </ul>
                  ) : null}
                  {report.fitParams ? (
                    <p className="mt-1 font-mono text-[var(--color-muted-foreground)]">
                      frozen: {JSON.stringify(report.fitParams)}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            {run.registration ? (
              <p className="text-xs">
                registered derived dataset{" "}
                <span className="font-mono">
                  {run.registration.name}
                </span>{" "}
                ({run.registration.operations.join(" -> ")},{" "}
                {run.registration.nRows} rows)
              </p>
            ) : null}
          </div>
        ) : null}

        {derived.length > 0 ? (
          <div>
            <p className="text-xs font-semibold">
              Derived-dataset registry ({derived.length})
            </p>
            <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs">
              {derived.slice(-5).map((record) => (
                <li key={record.name} className="font-mono">
                  {record.name} — {record.operations.join(" -> ")} ·{" "}
                  {record.nRows} rows · from {record.sourceName}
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

const DESIGN_LABELS: Record<string, string> = {
  simple_random: "Simple random (n of N)",
  systematic: "Systematic (every k-th)",
  stratified: "Stratified (proportional)",
  cluster: "Cluster (whole wards)",
  multistage: "Multistage (two-stage)",
  convenience: "Convenience (non-probability)",
  snowball: "Snowball (non-probability)",
  quota: "Quota (non-probability)",
  purposive: "Purposive (non-probability)",
};

function SamplingDesigner() {
  const [catalog, setCatalog] = useState<SamplingCatalogView | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [design, setDesign] = useState("stratified");
  const [n, setN] = useState(4);
  const [seed, setSeed] = useState(42);
  const [draw, setDraw] = useState<SamplingDrawView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          Sampling designs (probability vs non-probability)
        </CardTitle>
        <CardDescription>
          {catalog
            ? `${catalog.probability.length} probability designs (inclusion probabilities + weights) · ${catalog.nonProbability.length} non-probability designs (honestly not representative)`
            : "loading the designs…"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {catalogError ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
          >
            catalog failed: {catalogError}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="sampling-design"
              className="text-xs font-semibold text-[var(--color-foreground)]"
            >
              Design
            </label>
            <select
              id="sampling-design"
              className={`${SELECT_CLASS} mt-1`}
              value={design}
              onChange={(event) => setDesign(event.target.value)}
            >
              {(catalog
                ? [...catalog.probability, ...catalog.nonProbability]
                : Object.keys(DESIGN_LABELS)
              ).map((name) => (
                <option key={name} value={name}>
                  {DESIGN_LABELS[name] ?? name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="sampling-n"
              className="text-xs font-semibold text-[var(--color-foreground)]"
            >
              n (target size)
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
              Seed {isProbability ? "(required, reproducible)" : "(unused)"}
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
          {busy ? "drawing…" : "Draw sample"}
        </Button>

        {error ? (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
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
              {draw.nSample} of {draw.nPopulation} rows drawn ·{" "}
              {draw.probability ? "probability design" : "non-probability design"}
            </p>
            {draw.probability ? (
              <p className="font-mono text-xs">
                inclusion probabilities:{" "}
                {draw.inclusionProb
                  ?.map((p) => p.toFixed(3))
                  .join(", ")}{" "}
                · weights:{" "}
                {draw.weight?.map((w) => w.toFixed(2)).join(", ")}
              </p>
            ) : (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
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

export function CleaningSamplingLane() {
  return (
    <section
      aria-label="Data cleaning and sampling (part25 Phase 14)"
      className="space-y-4"
    >
      <CleaningWorkbench />
      <SamplingDesigner />
    </section>
  );
}
