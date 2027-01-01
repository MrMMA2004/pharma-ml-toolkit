/**
 * part35 Phase 4 — the scaffold-network panel in the Datasets Clean
 * stage.
 *
 * One lane over the existing `pharmaml.ml.scaffold_network` engine:
 * `POST /api/v1/chemistry/scaffold-network` returns the two-tier
 * Bemis–Murcko scaffold graph (exact scaffolds and generic topologies)
 * with molecule counts and honest invalid/acyclic accounting. The
 * engine requires RDKit on the backend; its typed refusal is shown
 * verbatim in the alert, never as an empty success network.
 *
 * The component keeps only form state and the last answer; every
 * scientific value comes from the backend response.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { downloadJson } from "@/services/downloadJson";
import { ApiError } from "@/services/api/client";
import {
  chemistryApi,
  type ScaffoldNetworkResult,
} from "@/services/chemistry/client";
import { fmt2, fmt3, useTranslation } from "@/services/i18n";

export interface ScaffoldNetworkPanelProps {
  /** Live dataset id (the Clean stage's selected record). */
  readonly datasetId: string;
  /** The dataset's column names (the SMILES selector). */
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

export function ScaffoldNetworkPanel({
  datasetId,
  columns,
}: ScaffoldNetworkPanelProps) {
  const { t } = useTranslation();
  const s = t.datasetsScaffold;
  const [smilesColumn, setSmilesColumn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScaffoldNetworkResult | null>(null);

  const disabled = busy || smilesColumn === "";

  async function handleBuild(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const answer = await chemistryApi.scaffoldNetwork({
        datasetId,
        smilesColumn,
      });
      setResult(answer);
    } catch (caught: unknown) {
      setError(describeError(caught));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  if (columns.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {s.needColumns}
      </p>
    );
  }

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

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.smilesColumnLabel}
          <select
            value={smilesColumn}
            onChange={(event) => setSmilesColumn(event.target.value)}
            className="mt-1 block w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="">{s.selectColumnOption}</option>
            {columns.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Button size="sm" disabled={disabled} onClick={() => void handleBuild()}>
          {busy ? s.runningLabel : s.runButton}
        </Button>
        <span className="max-w-xs text-xs text-[var(--color-muted-foreground)]">
          {s.rdkitNote}
        </span>
      </div>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p className="text-xs text-[var(--color-muted-foreground)]" role="status">
            {fmt3(
              s.summaryTemplate,
              String(result.counts.nValid),
              String(result.counts.nAcyclic),
              String(result.counts.nInvalid),
            )}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            {fmt2(
              s.nodesTemplate,
              String(
                result.counts.nMurckoNodes + result.counts.nGenericNodes,
              ),
              String(result.counts.nEdges),
            )}
          </p>

          <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
            {s.nodesTitle}
          </p>
          {result.nodes.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {s.noRows}
            </p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.nodeColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.tierColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.moleculesColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.nodes.slice(0, 25).map((node, index) => (
                      <tr key={`${node.nodeId}-${index}`} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1 font-mono">{node.nodeId}</td>
                        <td className="px-2 py-1">{node.tier}</td>
                        <td className="px-2 py-1">{node.nMolecules}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
            {s.edgesTitle}
          </p>
          {result.edges.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {s.noRows}
            </p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.parentColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.childColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.moleculesColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.edges.slice(0, 25).map((edge, index) => (
                      <tr key={`${edge.parent}-${edge.child}-${index}`} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1 font-mono">{edge.parent}</td>
                        <td className="px-2 py-1 font-mono">{edge.child}</td>
                        <td className="px-2 py-1">{edge.nMolecules}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.invalidRows.length > 0 ? (
            <>
              <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
                {s.invalidTitle}
              </p>
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                {s.invalidNote}
              </p>
              <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
                <div className="max-h-32 overflow-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <tbody>
                      {result.invalidRows.map((row, index) => (
                        <tr key={`${row.row}-${index}`} className="border-t border-[var(--color-border)]">
                          <td className="px-2 py-1">{row.row}</td>
                          <td className="px-2 py-1 font-mono">
                            <Cell value={row.smiles} />
                          </td>
                          <td className="px-2 py-1">{row.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
                      ) : null}
          <div className="mt-3">
            <Button size="sm" variant="secondary" onClick={() => downloadJson("scaffold-network.json", result)}>
              Download JSON
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
