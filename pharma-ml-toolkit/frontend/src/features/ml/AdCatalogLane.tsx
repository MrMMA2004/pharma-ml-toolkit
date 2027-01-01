/**
 * The AD-method catalog lane — the live registry answer over the REAL
 * backend (`GET /api/v1/applicability-domain/catalog`, the r426
 * connect-up: the lane's first SPA consumer).
 *
 * The ML page's AD cards (knn / analyze / leverage-williams /
 * domain-box) hardcode their method pickers against the four analyze
 * lanes; this card renders the backend's OWN catalog — the entry
 * points with their engines and default parameters, the shared result
 * columns, the Williams plot's own columns — so the hardcoded pickers
 * can be checked against the registry's answer instead of trusting
 * the page's claim. No second registry is declared here: the card is
 * a projection, the route stays the single source.
 */

import { useCallback, useEffect, useState } from "react";
import { Boxes } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTranslation } from "@/services/i18n";
import { mlApi, type AdCatalogView } from "@/services/ml/client";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function describeDefaults(defaults: Readonly<Record<string, unknown>>): string {
  return (
    Object.entries(defaults)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join(" · ") || "—"
  );
}

export function AdCatalogLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
} = {}) {
  const [catalog, setCatalog] = useState<AdCatalogView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (onResult === undefined) return;
    if (catalog === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "AD method catalog",
      rows: catalog.entryPoints.map((entry) => ({
        route: entry.route,
        backend: entry.backend,
        defaults: JSON.stringify(entry.defaults),
      })),
    });
  }, [catalog, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  // (part27 Phase 6, r536 — the thirty-rounds firing continuing) the ML
  // page's AD-method catalog annex lane rides the live locale through
  // the ``mlAdMethodCatalog`` branch (the FeatureChips precedent — the
  // component itself binds the dictionary, so the MLPage mount at the
  // ``ad-method-catalog`` stage needs no change): the card's title and
  // description, the read button with its busy label, the table's
  // aria-label and three column headers, the two column-list captions,
  // and the busy/empty states localize; every registry VALUE stays
  // machine verbatim — the method entry point names, the engine names,
  // the default parameter keys, the route — never localized.
  const { t } = useTranslation();
  const adMethodCatalogStrings = t.mlAdMethodCatalog;

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setCatalog(await mlApi.adCatalog());
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <Boxes aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
              {adMethodCatalogStrings.title}
            </CardTitle>
            <CardDescription className="mt-1">
              {adMethodCatalogStrings.description}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            disabled={busy}
          >
            {busy
              ? adMethodCatalogStrings.readingLabel
              : adMethodCatalogStrings.readButton}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {error !== null ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
          >
            {error}
          </div>
        ) : null}
        {catalog !== null ? (
          <div className="grid gap-3">
            <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
              <table
                className="w-full text-left text-xs"
                aria-label={adMethodCatalogStrings.tableLabel}
              >
                <thead className="bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {adMethodCatalogStrings.headerEntryPoint}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {adMethodCatalogStrings.headerBackendEngine}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {adMethodCatalogStrings.headerDefaults}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {catalog.entryPoints.map((entry) => (
                    <tr key={entry.route} className="align-top">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[var(--color-foreground)]">
                        {entry.route}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                        {entry.backend}
                      </td>
                      <td className="break-all px-3 py-2 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                        {describeDefaults(entry.defaults)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {adMethodCatalogStrings.resultColumnsLabel}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {catalog.resultColumns.join(" · ")}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {adMethodCatalogStrings.williamsColumnsLabel}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {catalog.williamsColumns.join(" · ")}
                </p>
              </div>
            </div>
          </div>
        ) : busy ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {adMethodCatalogStrings.busyState}
          </p>
        ) : (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {adMethodCatalogStrings.emptyState}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
