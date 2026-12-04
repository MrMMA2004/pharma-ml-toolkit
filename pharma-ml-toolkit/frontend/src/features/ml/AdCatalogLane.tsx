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

import { useCallback, useState } from "react";
import { Boxes } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { mlApi, type AdCatalogView } from "@/services/ml/client";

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

export function AdCatalogLane() {
  const [catalog, setCatalog] = useState<AdCatalogView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
              The applicability-domain method catalog
            </CardTitle>
            <CardDescription className="mt-1">
              The registry&rsquo;s own answer — the four AD entry points
              with their backend engines and default parameters, the
              shared result columns and the Williams plot&rsquo;s own
              columns. The AD cards&rsquo; method pickers above are
              checked against this, never the other way round.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            disabled={busy}
          >
            {busy ? "Reading…" : "Read the catalog"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {error !== null ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </div>
        ) : null}
        {catalog !== null ? (
          <div className="grid gap-3">
            <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
              <table
                className="w-full text-left text-xs"
                aria-label="The AD entry points"
              >
                <thead className="bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Entry point
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Backend engine
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Defaults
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
                  Shared result columns
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {catalog.resultColumns.join(" · ")}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  Williams plot columns
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {catalog.williamsColumns.join(" · ")}
                </p>
              </div>
            </div>
          </div>
        ) : busy ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Reading the AD catalog…
          </p>
        ) : (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Read the catalog to see the four analyze lanes&rsquo; live
            registry answer (routes, engines, defaults, result columns).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
