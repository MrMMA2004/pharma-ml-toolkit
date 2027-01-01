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
import { fmt, useTranslation } from "@/services/i18n";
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
 *
 * (part27 Phase 6, flight 9 — the capability-census lane): the
 * card's own chrome rides the live locale through the
 * `capabilityCensus` dictionary branch; every VALUE stays machine —
 * the totals, the status names, the card counts, the capability
 * ids, the names, the workspaces, the test files, the optional
 * deps, the backend modules, the public API symbols, the engines —
 * the positional templates carry the machine counts through.
 */
export function CapabilityCensusCard() {
  const { t } = useTranslation();
  const strings = t.capabilityCensus;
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
      // the refusal rides the LIVE locale: `strings` stays a dep so the
      // closure re-binds on a locale switch (the r485 twin's catch)
      setDetailError(strings.detailEmptyId);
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
  }, [detailId, strings]);

  const exceptions =
    census === null
      ? []
      : census.capabilities.filter((row) => row.status !== "integrated");

  return (
    <Card className="p-5" aria-label={strings.cardAria}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity
              aria-hidden
              className="h-5 w-5 text-[var(--color-primary)]"
            />
            <h3 className="text-base font-semibold text-[var(--color-foreground)]">
              {strings.title}
            </h3>
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {strings.description}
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
          {strings.refresh}
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
        >
          {error}
        </div>
      ) : null}

      {census ? (
        <>
          <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
            <span className="font-semibold text-[var(--color-foreground)]">
              {fmt(strings.totalTemplate, String(census.total))}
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
              ? strings.exceptionsAllIntegrated
              : fmt(
                  exceptions.length === 1
                    ? strings.exceptionsSingular
                    : strings.exceptionsPlural,
                  String(exceptions.length),
                )}
          </Button>

          {showExceptions && exceptions.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--color-muted)] text-xs text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">{strings.colStatus}</th>
                      <th scope="col" className="px-3 py-2 font-medium">{strings.colCapability}</th>
                      <th scope="col" className="px-3 py-2 font-medium">{strings.colTests}</th>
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
                            : strings.noTestReferences}
                          {row.optional_deps.length > 0 ? (
                            <span className="block">
                              {strings.rowOptionalPrefix}{row.optional_deps.join(" · ")}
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
              {strings.detailTitle}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              {strings.detailRouteNote}
            </p>
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void fetchDetail();
              }}
            >
              <label className="sr-only" htmlFor="capability-detail-id">
                {strings.detailLabel}
              </label>
              <input
                id="capability-detail-id"
                value={detailId}
                onChange={(event) => setDetailId(event.target.value)}
                placeholder={strings.detailPlaceholder}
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
                {detailBusy ? strings.detailReading : strings.detailAction}
              </Button>
            </form>
            {detailError ? (
              <p
                role="alert"
                className="mt-3 break-all rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-3 py-2 text-xs text-[var(--color-status-error)]"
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
                  {detail.capability_id} · {detail.workspace} ·{" "}
                  {detail.backend_module
                    ? `${strings.backendWord} ${detail.backend_module}`
                    : strings.frontendOnly}
                </p>
                {detail.frontend_module ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    {strings.frontendModulePrefix}{detail.frontend_module}
                  </p>
                ) : null}
                {detail.public_api.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    {strings.publicApiPrefix}{detail.public_api.join(" · ")}
                  </p>
                ) : null}
                {detail.engines.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    {strings.enginesPrefix}{detail.engines.join(" · ")}
                  </p>
                ) : null}
                {detail.tests.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    {strings.testsPrefix}{detail.tests.join(" · ")}
                  </p>
                ) : null}
                {detail.optional_deps.length > 0 ? (
                  <p className="break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                    {strings.optionalDepsPrefix}{detail.optional_deps.join(" · ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      ) : loading ? (
        <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
          {strings.reading}
        </p>
      ) : null}
    </Card>
  );
}
