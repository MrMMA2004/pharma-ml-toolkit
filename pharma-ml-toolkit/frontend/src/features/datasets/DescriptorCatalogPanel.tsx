/**
 * part25 §6 Phase 3 item 18 — the descriptor catalog panel.
 *
 * Search/filter over the stable-ID catalog (family + kind + free
 * text), exact-column selection with checkboxes (44px touch targets),
 * and the item-20 pre-run estimate (columns + memory) for the current
 * selection. The selected ids ride the descriptors compute lane as
 * `columns` (rdkit descriptor ids only — the backend 422s anything
 * else, and the panel honestly disables Apply for other selections).
 *
 * part27 Phase 6 (r540 — the Datasets Descriptor / Fingerprint
 * Generation stage lane): the panel is a DELEGATED lane component —
 * it binds the live locale itself through the stage's own
 * ``datasetsDescriptorGeneration`` branch (the DistributionsLane
 * precedent): the search chrome, the family/kind filter labels with
 * all seven option labels, the status line's busy/total/selected
 * phrases, the sr-only caption and select header, the four table
 * headers, the row-select template, the undocumented-unit fallback,
 * the item-20 estimate template, the honest rdkit-only note, and the
 * Apply pair localize while every catalog VALUE — the entry ids,
 * labels, descriptions, units, costs — stays machine verbatim.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { fmt, fmt3, useTranslation } from "@/services/i18n";
import {
  catalogApi,
  type CatalogEntryView,
  type CatalogControlValue,
  type SelectedCatalogEntry,
  type EstimateResponse,
} from "@/services/chemistry/client";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

export interface DescriptorCatalogPanelProps {
  /** Row count for the item-20 estimate (the compute lane's input). */
  readonly nRows: number;
  /** Apply selected exact RDKit descriptor IDs to the quick-compute lane. */
  readonly onApplyColumns: (ids: readonly string[]) => void;
  /** Apply fingerprint catalog entries through the existing registration routes. */
  readonly onApplyCatalogFeatures?: (entries: readonly SelectedCatalogEntry[]) => void;
  /** Fingerprint catalog Apply requires a registered dataset and a selected SMILES column. */
  readonly catalogApplyReady?: boolean;
}

export function DescriptorCatalogPanel({
  nRows,
  onApplyColumns,
  onApplyCatalogFeatures = () => undefined,
  catalogApplyReady = false,
}: DescriptorCatalogPanelProps) {
  // (part27 Phase 6, r540) the delegated lane component binds the
  // stage's own ``datasetsDescriptorGeneration`` branch itself — the
  // option tables ride the branch, the VALUES (the family/kind filter
  // keys the backend reads) stay machine
  const { t } = useTranslation();
  const catalogStrings = t.datasetsDescriptorGeneration;
  const FAMILY_OPTIONS = [
    { value: "", label: catalogStrings.familyAllOption },
    { value: "rdkit_2d", label: catalogStrings.familyRdkit2dOption },
    { value: "fingerprint", label: catalogStrings.familyFingerprintOption },
    { value: "mordred", label: catalogStrings.familyMordredOption },
  ] as const;
  const KIND_OPTIONS = [
    { value: "", label: catalogStrings.kindBothOption },
    { value: "descriptor", label: catalogStrings.kindDescriptorOption },
    { value: "fingerprint", label: catalogStrings.kindFingerprintOption },
  ] as const;
  const [entries, setEntries] = useState<readonly CatalogEntryView[]>([]);
  const [total, setTotal] = useState(0);
  const [family, setFamily] = useState("");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [selectedEntries, setSelectedEntries] = useState<readonly SelectedCatalogEntry[]>([]);
  const selected = useMemo(
    () => selectedEntries.map((entry) => entry.id),
    [selectedEntries],
  );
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

  const toggle = useCallback((entry: CatalogEntryView) => {
    setSelectedEntries((current) => {
      if (current.some((item) => item.id === entry.id)) {
        return current.filter((item) => item.id !== entry.id);
      }
      const params: Record<string, CatalogControlValue> = {};
      for (const [name, rawSchema] of Object.entries(entry.controls)) {
        if (typeof rawSchema !== "object" || rawSchema === null) continue;
        const defaultValue = (rawSchema as Record<string, unknown>)["default"];
        if (typeof defaultValue === "number" || typeof defaultValue === "boolean") {
          params[name] = defaultValue;
        }
      }
      return [...current, { ...entry, params }];
    });
  }, []);

  const updateParameter = useCallback(
    (id: string, name: string, value: CatalogControlValue) => {
      setSelectedEntries((current) =>
        current.map((entry) =>
          entry.id === id
            ? { ...entry, params: { ...entry.params, [name]: value } }
            : entry,
        ),
      );
    },
    [],
  );

  useEffect(() => {
    if (selected.length === 0) {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    catalogApi
      .estimate(
        selectedEntries.map((entry) => ({ id: entry.id, params: entry.params })),
        Math.max(1, nRows),
      )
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
  }, [selectedEntries, nRows]);

  const selectedRoute = selectedEntries[0]?.apply_route ?? null;
  const sameRoute = selectedEntries.length > 0 &&
    selectedEntries.every((entry) => entry.apply_route === selectedRoute);
  const isDescriptorSelection =
    sameRoute &&
    selectedRoute === "descriptors" &&
    selectedEntries.every((entry) => entry.id.startsWith("rdkit."));
  const isQuickFingerprintSelection =
    sameRoute &&
    selectedRoute === "frames" &&
    selectedEntries.length === 1;
  const featureFrameFamilies = selectedEntries.map((entry) => entry.engine_family);
  const featureFrameFamiliesAreUnique =
    new Set(featureFrameFamilies).size === selectedEntries.length;
  const sharedControlsAreCompatible = selectedEntries.every((entry, index) =>
    selectedEntries.slice(index + 1).every((other) =>
      Object.entries(entry.params).every(([name, value]) =>
        !(name in other.params) || other.params[name] === value,
      ),
    ),
  );
  const selectionControlsAreValid = selectedEntries.every((entry) =>
    Object.entries(entry.controls).every(([name, rawSchema]) => {
      const schema =
        typeof rawSchema === "object" && rawSchema !== null
          ? (rawSchema as Record<string, unknown>)
          : {};
      const defaultValue = schema["default"];
      const value = entry.params[name] ?? defaultValue;
      if (typeof defaultValue === "boolean") return typeof value === "boolean";
      if (typeof defaultValue === "number") {
        const minimum = schema["min"];
        const maximum = schema["max"];
        return (
          typeof value === "number" &&
          Number.isInteger(value) &&
          (typeof minimum !== "number" || value >= minimum) &&
          (typeof maximum !== "number" || value <= maximum)
        );
      }
      return true;
    }),
  );
  const isFeatureFrameSelection =
    sameRoute &&
    selectedRoute === "feature-frames" &&
    selectedEntries.every((entry) => entry.engine_family !== null) &&
    featureFrameFamiliesAreUnique &&
    sharedControlsAreCompatible;
  const selectionIsComputable =
    selectionControlsAreValid &&
    (isDescriptorSelection ||
      (catalogApplyReady &&
        (isQuickFingerprintSelection || isFeatureFrameSelection)));
  const showDatasetRequirement =
    selectedEntries.length > 0 &&
    sameRoute &&
    (selectedRoute === "frames" || selectedRoute === "feature-frames") &&
    !catalogApplyReady;
  const selectionNeedsRouteExplanation =
    !sameRoute ||
    selectedRoute === null ||
    (selectedRoute === "frames" && selectedEntries.length > 1) ||
    (selectedRoute === "feature-frames" &&
      (!featureFrameFamiliesAreUnique || !sharedControlsAreCompatible));

  return (
    <section
      aria-label={catalogStrings.panelAria}
      className="rounded-lg border border-border p-4 space-y-3"
      data-testid="descriptor-catalog-panel"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-44">
          <label className="block text-xs font-medium mb-1" htmlFor="catalog-search">
            {catalogStrings.searchLabel}
          </label>
          <input
            id="catalog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={catalogStrings.searchPlaceholder}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1" htmlFor="catalog-family">
            {catalogStrings.familyLabel}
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
            {catalogStrings.kindLabel}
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
        {busy
          ? catalogStrings.searchingLabel
          : fmt(catalogStrings.totalEntriesTemplate, String(total))}
        {selected.length > 0
          ? fmt(catalogStrings.selectedSuffixTemplate, String(selected.length))
          : ""}
      </p>

      <div className="max-h-96 overflow-y-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <caption className="sr-only">
            {catalogStrings.captionSrOnly}
          </caption>
          <thead className="sticky top-0 bg-background">
            <tr>
              <th scope="col" className="p-2 text-left font-medium w-10">
                <span className="sr-only">{catalogStrings.selectHeaderSrOnly}</span>
              </th>
              <th scope="col" className="p-2 text-left font-medium">{catalogStrings.headerDescriptor}</th>
              <th scope="col" className="p-2 text-left font-medium">{catalogStrings.headerFamily}</th>
              <th scope="col" className="p-2 text-left font-medium">{catalogStrings.headerUnit}</th>
              <th scope="col" className="p-2 text-left font-medium">{catalogStrings.headerCost}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-t border-border">
                <td className="p-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(entry.id)}
                    onChange={() => toggle(entry)}
                    aria-label={fmt(catalogStrings.selectRowTemplate, entry.label)}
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
                <td className="p-2 text-xs">{entry.unit ?? catalogStrings.undocumentedUnit}</td>
                <td className="p-2 text-xs">{entry.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedEntries.some((entry) => Object.keys(entry.controls).length > 0) ? (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs font-medium">{catalogStrings.catalogControlsTitle}</p>
          {selectedEntries.filter((entry) => Object.keys(entry.controls).length > 0).map((entry) => (
            <fieldset key={entry.id} className="space-y-2">
              <legend className="text-xs text-muted-foreground">{entry.id}</legend>
              <div className="flex flex-wrap gap-3">
                {Object.entries(entry.controls).map(([name, rawSchema]) => {
                  const schema =
                    typeof rawSchema === "object" && rawSchema !== null
                      ? (rawSchema as Record<string, unknown>)
                      : {};
                  const defaultValue = schema["default"];
                  const value = entry.params[name] ?? defaultValue;
                  const controlLabels: Record<string, string> = {
                    radius: catalogStrings.catalogControlRadius,
                    n_bits: catalogStrings.catalogControlNBits,
                    counts: catalogStrings.catalogControlCounts,
                    chirality: catalogStrings.catalogControlChirality,
                    n_conformers: catalogStrings.catalogControlNConformers,
                  };
                  const controlLabel = controlLabels[name] ?? name;
                  if (typeof defaultValue === "boolean") {
                    return (
                      <label key={name} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={value === true}
                          onChange={(event) => updateParameter(entry.id, name, event.target.checked)}
                          className="h-4 w-4"
                        />
                        {controlLabel}
                      </label>
                    );
                  }
                  if (typeof defaultValue === "number") {
                    return (
                      <label key={name} className="flex items-center gap-2 text-xs">
                        <span>{controlLabel}</span>
                        <input
                          type="number"
                          min={typeof schema["min"] === "number" ? schema["min"] : undefined}
                          max={typeof schema["max"] === "number" ? schema["max"] : undefined}
                          step={1}
                          value={typeof value === "number" ? value : defaultValue}
                          onChange={(event) => {
                            const next = Number(event.target.value);
                            updateParameter(entry.id, name, Number.isFinite(next) ? next : 0);
                          }}
                          className="w-24 rounded-md border border-border bg-background px-2 py-1 text-xs"
                        />
                      </label>
                    );
                  }
                  return null;
                })}
              </div>
            </fieldset>
          ))}
        </div>
      ) : null}

      {estimate ? (
        <p className="text-xs" data-testid="catalog-estimate">
          {fmt3(
            catalogStrings.estimateTemplate,
            String(estimate.n_rows),
            String(estimate.columns),
            formatBytes(estimate.estimated_bytes),
          )}
        </p>
      ) : null}

      {!selectionIsComputable && selected.length > 0 ? (
        <p className="text-xs text-muted-foreground" role="status">
          {showDatasetRequirement
            ? catalogStrings.fingerprintCatalogNeedsDataset
            : selectionNeedsRouteExplanation
              ? catalogStrings.catalogMixedRoutesNote
              : catalogStrings.exactColumnNote}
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
        onClick={() => {
          if (isDescriptorSelection) {
            onApplyColumns(selected);
          } else if (selectionIsComputable) {
            onApplyCatalogFeatures(selectedEntries);
          }
        }}
      >
        {selected.length === 0
          ? catalogStrings.applyIdleButton
          : isDescriptorSelection
            ? fmt(catalogStrings.applyCountTemplate, String(selected.length))
            : fmt(catalogStrings.applyCatalogCountTemplate, String(selected.length))}
      </Button>
    </section>
  );
}
