/**
 * part35 Phase 4 — the SAR analytics panel (structure–activity
 * relationships) in the Datasets Clean stage.
 *
 * Two lanes over the existing `pharmaml.ml.sar` engine:
 *  - `POST /api/v1/chemistry/sar/mmp` — matched molecular pairs,
 *    activity cliffs and aggregated substituent-swap transformations;
 *  - `POST /api/v1/chemistry/sar/rgroups` — R-group decomposition
 *    against a marked core (requires RDKit on the backend; the engine's
 *    typed refusal is shown verbatim in the alert, never as an empty
 *    success table).
 *
 * The component keeps only form state and the last answer; every
 * scientific value comes from the backend response.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api/client";
import {
  chemistryApi,
  type SarMmpResult,
  type SarRgroupResult,
} from "@/services/chemistry/client";
import { fmt2, fmt3, useTranslation } from "@/services/i18n";

export interface SarPanelProps {
  /** Live dataset id (the Clean stage's selected record). */
  readonly datasetId: string;
  /** The dataset's column names (SMILES and activity selectors). */
  readonly columns: readonly string[];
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
  if (value === null || value === undefined) return <>—</>;
  if (typeof value === "number") {
    return <>{Number.isInteger(value) ? String(value) : value.toFixed(3)}</>;
  }
  return <>{String(value)}</>;
}

export function SarPanel({ datasetId, columns }: SarPanelProps) {
  const { t } = useTranslation();
  const s = t.datasetsSar;
  const [smilesColumn, setSmilesColumn] = useState("");
  const [activityColumn, setActivityColumn] = useState("");
  const [core, setCore] = useState("");
  const [minDelta, setMinDelta] = useState("1");
  const [minShared, setMinShared] = useState("0");
  const [minPairs, setMinPairs] = useState("1");
  const [mmpBusy, setMmpBusy] = useState(false);
  const [rgroupsBusy, setRgroupsBusy] = useState(false);
  const [mmpError, setMmpError] = useState<string | null>(null);
  const [rgroupsError, setRgroupsError] = useState<string | null>(null);
  const [mmpResult, setMmpResult] = useState<SarMmpResult | null>(null);
  const [rgroupResult, setRgroupResult] = useState<SarRgroupResult | null>(null);

  const mmpDisabled =
    mmpBusy || rgroupsBusy || smilesColumn === "" || activityColumn === "";
  const rgroupsDisabled =
    mmpBusy || rgroupsBusy || smilesColumn === "" || core.trim() === "";

  async function handleMmp(): Promise<void> {
    setMmpBusy(true);
    setMmpError(null);
    try {
      const result = await chemistryApi.sarMmp({
        datasetId,
        smilesColumn,
        activityColumn,
        minDelta: Number.isFinite(Number(minDelta)) ? Number(minDelta) : 1,
        minShared: Number.isFinite(Number(minShared))
          ? Math.max(0, Math.trunc(Number(minShared)))
          : 0,
        minPairs: Number.isFinite(Number(minPairs))
          ? Math.max(1, Math.trunc(Number(minPairs)))
          : 1,
      });
      setMmpResult(result);
    } catch (error: unknown) {
      setMmpError(describeError(error));
      setMmpResult(null);
    } finally {
      setMmpBusy(false);
    }
  }

  async function handleRgroups(): Promise<void> {
    setRgroupsBusy(true);
    setRgroupsError(null);
    try {
      const result = await chemistryApi.sarRgroups({
        datasetId,
        smilesColumn,
        core: core.trim(),
        activityColumn: activityColumn === "" ? null : activityColumn,
      });
      setRgroupResult(result);
    } catch (error: unknown) {
      setRgroupsError(describeError(error));
      setRgroupResult(null);
    } finally {
      setRgroupsBusy(false);
    }
  }

  if (columns.length === 0) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">{s.needColumns}</p>;
  }

  return (
    <section
      aria-label={s.title}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">{s.title}</h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.note}
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.smilesColumnLabel}
          <select
            value={smilesColumn}
            onChange={(event) => setSmilesColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.selectColumnOption}</option>
            {columns.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.activityColumnLabel}
          <select
            value={activityColumn}
            onChange={(event) => setActivityColumn(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.selectColumnOption}</option>
            {columns.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.minDeltaLabel}
          <input
            type="number"
            step="0.1"
            min="0"
            value={minDelta}
            onChange={(event) => setMinDelta(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.minSharedLabel}
          <input
            type="number"
            step="1"
            min="0"
            value={minShared}
            onChange={(event) => setMinShared(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.minPairsLabel}
          <input
            type="number"
            step="1"
            min="1"
            value={minPairs}
            onChange={(event) => setMinPairs(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={mmpDisabled} onClick={() => void handleMmp()}>
          {mmpBusy ? s.runningLabel : s.runMmpButton}
        </Button>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {s.mmpNote}
        </span>
      </div>

      {mmpError !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {mmpError}
        </p>
      ) : null}

      {mmpResult !== null ? (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p className="text-xs text-[var(--color-muted-foreground)]" role="status">
            {fmt3(
              s.mmpSummaryTemplate,
              String(mmpResult.counts.nPairs),
              String(mmpResult.counts.nCliffs),
              String(mmpResult.counts.nTransformations),
            )}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--color-foreground)]">
            {s.cliffsTitle}
          </p>
          {mmpResult.cliffs.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">{s.noRows}</p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.contextColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.leftSubColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.rightSubColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.deltaColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {mmpResult.cliffs.slice(0, 25).map((row, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1 font-mono">{row.context}</td>
                        <td className="px-2 py-1 font-mono">{row.leftSub}</td>
                        <td className="px-2 py-1 font-mono">{row.rightSub}</td>
                        <td className="px-2 py-1">
                          <Cell value={row.delta} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
            {s.deltasTitle}
          </p>
          {mmpResult.deltas.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">{s.noRows}</p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.leftSubColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.rightSubColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.nPairsColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.meanDeltaColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {mmpResult.deltas.slice(0, 25).map((row, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1 font-mono">{row.leftSub}</td>
                        <td className="px-2 py-1 font-mono">{row.rightSub}</td>
                        <td className="px-2 py-1">{row.nPairs}</td>
                        <td className="px-2 py-1">
                          <Cell value={row.meanDelta} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <div className="mt-4 border-t border-[var(--color-border)] pt-3">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.coreLabel}
            <input
              type="text"
              value={core}
              onChange={(event) => setCore(event.target.value)}
              placeholder={s.corePlaceholder}
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <Button
              size="sm"
              variant="outline"
              disabled={rgroupsDisabled}
              onClick={() => void handleRgroups()}
            >
              {rgroupsBusy ? s.runningLabel : s.runRgroupsButton}
            </Button>
            <span className="max-w-xs text-xs text-[var(--color-muted-foreground)]">
              {s.rgroupsNote}
            </span>
          </div>
        </div>

        {rgroupsError !== null ? (
          <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
            {rgroupsError}
          </p>
        ) : null}

        {rgroupResult !== null ? (
          <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
            <p className="text-xs text-[var(--color-muted-foreground)]" role="status">
              {fmt2(
                s.rgroupsSummaryTemplate,
                String(rgroupResult.counts.nRows),
                String(rgroupResult.counts.nValid),
              )}
            </p>
            {rgroupResult.rows.length === 0 ? (
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {s.noRows}
              </p>
            ) : (
              <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
                <div className="max-h-48 overflow-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        {rgroupResult.columns.map((name) => (
                          <th
                            key={name}
                            scope="col"
                            className="whitespace-nowrap px-2 py-1 text-left font-semibold"
                          >
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rgroupResult.rows.slice(0, 25).map((row, index) => (
                        <tr key={index} className="border-t border-[var(--color-border)]">
                          {rgroupResult.columns.map((name) => (
                            <td key={name} className="whitespace-nowrap px-2 py-1">
                              <Cell value={row[name]} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
