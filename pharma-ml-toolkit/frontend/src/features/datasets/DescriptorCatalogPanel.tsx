/**
 * part25 §6 Phase 3 item 18 — the descriptor catalog panel.
 *
 * Search/filter over the stable-ID catalog (family + kind + free
 * text), exact-column selection with checkboxes (44px touch targets),
 * and the item-20 pre-run estimate (columns + memory) for the current
 * selection. The selected ids ride the descriptors compute lane as
 * `columns` (rdkit descriptor ids only — the backend 422s anything
 * else, and the panel honestly disables Apply for other selections).
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  catalogApi,
  type CatalogEntryView,
  type EstimateResponse,
} from "@/services/chemistry/client";

const FAMILY_OPTIONS = [
  { value: "", label: "All families" },
  { value: "rdkit_2d", label: "RDKit 2D descriptors" },
  { value: "fingerprint", label: "Fingerprints" },
  { value: "mordred", label: "Mordred suite" },
] as const;

const KIND_OPTIONS = [
  { value: "", label: "Descriptors + fingerprints" },
  { value: "descriptor", label: "Descriptors only" },
  { value: "fingerprint", label: "Fingerprints only" },
] as const;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

export interface DescriptorCatalogPanelProps {
  /** Row count for the item-20 estimate (the compute lane's input). */
  readonly nRows: number;
  /** Apply the selected rdkit descriptor ids to the compute lane. */
  readonly onApplyColumns: (ids: readonly string[]) => void;
}

export function DescriptorCatalogPanel({
  nRows,
  onApplyColumns,
}: DescriptorCatalogPanelProps) {
  const [entries, setEntries] = useState<readonly CatalogEntryView[]>([]);
  const [total, setTotal] = useState(0);
  const [family, setFamily] = useState("");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [estimate, setEstimate] = useState<EstimateResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    catalogApi
      .search({ family: family || undefined, kind: kind || undefined, q: query || undefined })
      .then((response) => {
        if (!cancelled) {
          setEntries(response.entries);
          setTotal(response.total);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [family, kind, query]);

  const toggle = useCallback((id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((c) => c !== id) : [...current, id],
    );
  }, []);

  useEffect(() => {
    if (selected.length === 0) {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    catalogApi
      .estimate(selected, Math.max(1, nRows))
      .then((response) => {
        if (!cancelled) setEstimate(response);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selected, nRows]);

  const selectionIsComputable = useMemo(
    () => selected.length > 0 && selected.every((id) => id.startsWith("rdkit.")),
    [selected],
  );

  return (
    <section
      aria-label="Descriptor catalog"
      className="rounded-lg border border-border p-4 space-y-3"
      data-testid="descriptor-catalog-panel"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-44">
          <label className="block text-xs font-medium mb-1" htmlFor="catalog-search">
            Search descriptors
          </label>
          <input
            id="catalog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. molecular weight"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" htmlFor="catalog-family">
            Family
          </label>
          <select
            id="catalog-family"
            value={family}
            onChange={(event) => setFamily(event.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {FAMILY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" htmlFor="catalog-kind">
            Kind
          </label>
          <select
            id="catalog-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-xs text-muted-foreground" role="status">
        {busy ? "Searching…" : `${total} catalog entries`}
        {selected.length > 0 ? ` — ${selected.length} selected` : ""}
      </p>

      <div className="max-h-96 overflow-y-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Descriptor catalog entries with unit, cost and missing-value behavior
          </caption>
          <thead className="sticky top-0 bg-background">
            <tr>
              <th scope="col" className="p-2 text-left font-medium w-10">
                <span className="sr-only">Select</span>
              </th>
              <th scope="col" className="p-2 text-left font-medium">Descriptor</th>
              <th scope="col" className="p-2 text-left font-medium">Family</th>
              <th scope="col" className="p-2 text-left font-medium">Unit</th>
              <th scope="col" className="p-2 text-left font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-t border-border">
                <td className="p-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(entry.id)}
                    onChange={() => toggle(entry.id)}
                    aria-label={`Select ${entry.label}`}
                    className="h-5 w-5 align-middle accent-[var(--color-ring)]"
                  />
                </td>
                <td className="p-2">
                  <span className="font-mono text-xs">{entry.id}</span>
                  <span className="block text-xs text-muted-foreground">
                    {entry.description}
                  </span>
                </td>
                <td className="p-2 text-xs">{entry.family}</td>
                <td className="p-2 text-xs">{entry.unit ?? "undocumented"}</td>
                <td className="p-2 text-xs">{entry.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {estimate ? (
        <p className="text-xs" data-testid="catalog-estimate">
          Estimate for {estimate.n_rows} rows: {estimate.columns} columns,{" "}
          {formatBytes(estimate.estimated_bytes)}.
        </p>
      ) : null}

      {!selectionIsComputable && selected.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Exact-column compute accepts RDKit 2D descriptor ids only — the
          fingerprint/Mordred families ride their own compute lanes.
        </p>
      ) : null}

      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <Button
        size="sm"
        disabled={!selectionIsComputable}
        onClick={() => onApplyColumns(selected)}
      >
        Apply {selected.length > 0 ? `${selected.length} selected columns` : "selected columns"}
      </Button>
    </section>
  );
}
