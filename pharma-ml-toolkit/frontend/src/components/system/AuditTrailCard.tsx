/**
 * part25 Phase 8/9 + the r426 connect-up — the audit-trail browser.
 *
 * `GET /api/v1/audit` (the append-only ledger's read lane) had a
 * typed, API-tested backend and NO SPA consumer — this card is that
 * consumer. Every download (`artifact.download`), every digest
 * mismatch the client reports (`artifact.download_mismatch`), and
 * every lifecycle action (`dataset.soft_delete` / `dataset.restore` /
 * `dataset.purge_delete` / the `run.*` mirrors) is queryable here,
 * filterable by subject and event type, newest first, bounded.
 *
 * The honest split this card states plainly: the route is READ-ONLY
 * by construction (the AuditStore exposes no update or delete lane,
 * so neither does the UI); the in-memory ring keeps the newest 500
 * rows (an audit ring, not a ledger with legal-retention guarantees)
 * while the durable mode additionally writes every row to SQLite —
 * the card renders the route's own answer, never a second registry.
 */

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/services/api/client";
import {
  auditApi,
  type AuditEventView,
} from "@/services/audit/client";
import { fmt, useTranslation } from "@/services/i18n";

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

/** The subject families the ledger's own recorders write. */
const SUBJECT_TYPES: readonly string[] = [
  "dataset",
  "run",
  "artifact",
];

/** The event types the ledger's own recorders write (the filter's
 *  suggestions — any other string is passed through verbatim). */
const EVENT_TYPES: readonly string[] = [
  "artifact.download",
  "artifact.download_mismatch",
  "dataset.soft_delete",
  "dataset.restore",
  "dataset.purge_delete",
  "run.soft_delete",
  "run.restore",
  "run.purge_delete",
];

const LIMITS: readonly number[] = [25, 50, 100, 200, 500];

function describeDetail(detail: Readonly<Record<string, unknown>>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(detail).slice(0, 4)) {
    const text =
      typeof value === "string" ? value : JSON.stringify(value) ?? String(value);
    parts.push(`${key}=${text.length > 60 ? `${text.slice(0, 60)}…` : text}`);
  }
  return parts.join(" · ");
}

export function AuditTrailCard() {
  const { t } = useTranslation();
  // part27 Phase 6 (flight 8 — the system-ledger lane; r582 — the
  // shared-cards lane's two filter placeholders join the auditTrail
  // branch): the browser's chrome rides the live locale; the event
  // types, the subject ids, the timestamps, the counts and the detail
  // cells stay machine (the "e.g." VALUE tokens stay Latin inside the
  // Persian prose).
  const strings = t.systemLedger.auditTrail;
  const [events, setEvents] = useState<readonly AuditEventView[] | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [subjectType, setSubjectType] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [eventType, setEventType] = useState("");
  const [limit, setLimit] = useState(50);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const view = await auditApi.events({
        subjectType: subjectType || undefined,
        subjectId: subjectId.trim() || undefined,
        eventType: eventType.trim() || undefined,
        limit,
      });
      setEvents(view.events);
      setCount(view.count);
    } catch (err) {
      setEvents(null);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [subjectType, subjectId, eventType, limit]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Card className="mt-12" aria-label={strings.cardAria}>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <ScrollText aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
              {strings.title}
            </CardTitle>
            <CardDescription className="mt-1">
              {strings.description}
            </CardDescription>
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
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {strings.subjectType}
            <select
              value={subjectType}
              onChange={(event) => setSubjectType(event.target.value)}
              className="ml-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs text-[var(--color-foreground)]"
              aria-label={strings.filterSubjectTypeAria}
            >
              <option value="">{strings.any}</option>
              {SUBJECT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {strings.subjectId}
            <input
              value={subjectId}
              onChange={(event) => setSubjectId(event.target.value)}
              placeholder={strings.subjectIdPlaceholder}
              className="ml-2 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
              aria-label={strings.filterSubjectIdAria}
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {strings.eventType}
            <input
              value={eventType}
              onChange={(event) => setEventType(event.target.value)}
              placeholder={strings.eventTypePlaceholder}
              list="audit-event-types"
              className="ml-2 w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
              aria-label={strings.filterEventTypeAria}
            />
            <datalist id="audit-event-types">
              {EVENT_TYPES.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {strings.limit}
            <select
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              className="ml-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs text-[var(--color-foreground)]"
              aria-label={strings.tailBoundAria}
            >
              {LIMITS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
          >
            {error}
          </div>
        ) : null}

        {events !== null ? (
          events.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
              {strings.empty}
            </p>
          ) : (
            <div className="mt-4 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-96 overflow-auto">
                <table
                  className="w-full text-left text-xs"
                  aria-label={fmt(strings.tableAria, String(count))}
                >
                  <thead className="sticky top-0 bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {strings.colWhen}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {strings.colEvent}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {strings.colSubject}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {strings.colDetail}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {events.map((event) => (
                      <tr key={event.event_id} className="align-top">
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                          {event.created_at.slice(0, 19).replace("T", " ")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-[var(--color-foreground)]">
                          {event.event_type}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                          {event.subject_type}/
                          <span className="text-[var(--color-foreground)]">
                            {event.subject_id}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                          {describeDetail(event.detail) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : loading ? (
          <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
            {strings.loading}
          </p>
        ) : null}

        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {strings.ringNote}
        </p>
      </CardContent>
    </Card>
  );
}
