import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  capabilitiesApi,
  type CapabilityCensusView,
  type CapabilityDetailView,
} from "@/services/capabilities/client";

/**
 * INT-1 (the roadmap's row 25) — the live capability census card.
 *
 * Renders what `GET /api/v1/capabilities` actually ships — the
 * registry's own rows, read-only — beside the Introduction page's
 * static workspace directory, so "what the backend ships" and "what
 * the page claims" can be compared honestly. No second registry is
 * declared here: the card is a projection, the route stays the single
 * source.
 *
 * The by-status summary is the honest headline; the collapsible
 * exceptions list shows every row whose status is not "integrated"
 * (the cli / api / blocked rows), each naming its own tests and
 * optional dependencies — a user checking "is scaffold-aware
 * splitting actually integrated or engine-only?" gets the backend's
 * own answer instead of the page's static claim.
 *
 * The r426 detail drill-down: the census LIST lane renders the
 * summary rows; the DETAIL lane (`GET /api/v1/capabilities/{id}`)
 * answers the full registry record — the backend module, the public
 * API surface, the engines — for any one capability id, so the
 * drill-down and the census can never silently disagree (both are
 * the registry's own answer).
 */
export function CapabilityCensusCard() {
  const [census, setCensus] = useState<CapabilityCensusView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showExceptions, setShowExceptions] = useState(false);
  // the r426 detail drill-down (the DETAIL lane's consumer)
  const [detailId, setDetailId] = useState("");
  const [detail, setDetail] = useState<CapabilityDetailView | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCensus(await capabilitiesApi.capabilities());
      setShowExceptions(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const fetchDetail = useCallback(async () => {
    const id = detailId.trim();
    if (id.length === 0) {
      setDetailError("name a capability_id first (the census rows above carry them)");
      return;
    }
    setDetailBusy(true);
    setDetailError(null);
    setDetail(null);
    try {
      setDetail(await capabilitiesApi.capability(id));
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : String(err));
    } finally {
      setDetailBusy(false);
    }
  }, [detailId]);

  const exceptions =
    census === null
      ? []
      : census.capabilities.filter((row) => row.status !== "integrated");

  return (
    <Card className="p-5" aria-label="Live capability census">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity
              aria-hidden
              className="h-5 w-5 text-[var(--color-primary)]"
            />
            <h3 className="text-base font-semibold text-[var(--color-foreground)]">
              Live capability census
            </h3>
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            What the backend actually ships, read from the live registry —
            the page&rsquo;s directory above is the curated view; this card
            is the honest count underneath it.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? (
            <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw aria-hidden className="h-4 w-4" />
          )}
          Refresh
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </div>
      ) : null}

      {census ? (
        <>
          <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
            <span className="font-semibold text-[var(--color-foreground)]">
              {census.total} capabilities
            </span>
            {" — "}
            {Object.entries(census.by_status).map(
              ([status, count], index) => (
                <span key={status}>
                  {index > 0 ? " · " : ""}
                  {status} {count}
                </span>
              ),
            )}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(census.by_card).map(([card, count]) => (
              <span
                key={card}
                className="rounded-full bg-[var(--color-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted-foreground)]"
              >
                {card}: {count}
              </span>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="mt-4"
            aria-expanded={showExceptions}
            onClick={() => setShowExceptions((open) => !open)}
          >
            {showExceptions ? (
              <ChevronDown aria-hidden className="h-4 w-4" />
            ) : (
              <ChevronRight aria-hidden className="h-4 w-4" />
            )}
            {exceptions.length === 0
              ? "every row is integrated"
              : `the ${exceptions.length} row${
                  exceptions.length === 1 ? "" : "s"
                } not integrated (the honest exceptions)`}
          </Button>

          {showExceptions && exceptions.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--color-muted)] text-xs text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Status</th>
                      <th scope="col" className="px-3 py-2 font-medium">Capability</th>
                      <th scope="col" className="px-3 py-2 font-medium">Tests &amp; optional deps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {exceptions.map((row) => (
                      <tr key={row.capability_id} className="align-top">
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted-foreground)]">
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-[var(--color-foreground)]">
                            {row.name}
                          </span>
                          <span className="block font-mono text-[11px] text-[var(--color-muted-foreground)]">
                            {row.capability_id} · {row.workspace}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                          {row.tests.length > 0
                            ? row.tests.join(" · ")
                            : "no test references"}
                          {row.optional_deps.length > 0 ? (
                            <span className="block">
                              optional: {row.optional_deps.join(" · ")}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* the r426 detail drill-down — the DETAIL lane's consumer */}
          <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
            <p className="text-xs font-semibold text-[var(--color-foreground)]">
              Inspect one capability (the detail lane)
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              GET /api/v1/capabilities/&#123;capability_id&#125; — the FULL registry
              record for one id: the backend module, the public API surface
              and the engines, fields the census summary above omits.
            </p>
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void fetchDetail();
              }}
            >
              <label className="sr-only" htmlFor="capability-detail-id">
                The capability id to inspect
              </label>
              <input
                id="capability-detail-id"
                value={detailId}
                onChange={(event) => setDetailId(event.target.value)}
                placeholder="e.g. ml.scaffold-split"
                list="capability-id-options"
                className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
              />
              <datalist id="capability-id-options">
                {(census?.capabilities ?? []).map((row) => (
                  <option key={row.capability_id} value={row.capability_id} />
                ))}
              </datalist>
              <Button
                type="submit"
                size="sm"
                disabled={detailBusy || census === null}
              >
                {detailBusy ? "Reading…" : "Read the detail lane"}
              </Button>
            </form>
            {detailError ? (
              <p
                role="alert"
                className="mt-3 break-all rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
              >
                {detailError}
              </p>
            ) : null}
            {detail ? (
              <div className="mt-3 space-y-1.5 text-xs">
                <p className="font-medium text-[var(--color-foreground)]">
                  {detail.name}{" "}
                  <span
                    className="ml-1 inline-flex items-center rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted-foreground)]"
                  >
                    {detail.status}
                  </span>
                </p>
                <p className="font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  {detail.capability_id} · {detail.workspace} · backend{" "}
                  {detail.backend_module}
                </p>
                {detail.public_api.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    public API: {detail.public_api.join(" · ")}
                  </p>
                ) : null}
                {detail.engines.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    engines: {detail.engines.join(" · ")}
                  </p>
                ) : null}
                {detail.tests.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    tests: {detail.tests.join(" · ")}
                  </p>
                ) : null}
                {detail.optional_deps.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    optional deps: {detail.optional_deps.join(" · ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      ) : loading ? (
        <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
          Reading the registry…
        </p>
      ) : null}
    </Card>
  );
}
