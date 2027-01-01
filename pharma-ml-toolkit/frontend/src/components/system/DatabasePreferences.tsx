/**
 * part17 §3.2 (Round 360, the G1 lane) — the durable user-preference
 * manager.
 *
 * The `/database/preferences` quartet (GET list / GET one / PUT one /
 * DELETE one) was the one /database sub-surface with NO consumer at
 * all — not even a client function. This card is the consumer:
 *
 * * the list lane — `GET /api/v1/database/preferences` (the rows
 *   ordered by key), rendered as key + JSON value + updated_at;
 * * the write lane — `PUT /api/v1/database/preferences/{key}` over a
 *   strict-JSON value the card validates BEFORE the request (an
 *   invalid value never leaves the browser — the honest error names
 *   the lane), with the key bound checked client-side against the
 *   backend's own 1–128 rule;
 * * the delete lane — `DELETE /api/v1/database/preferences/{key}`
 *   behind a two-step confirmation (the row action only arms; the
 *   confirm button fires), with the honest 404 already-gone lane
 *   reconciling the list;
 * * the verify lane (r426) — `GET /api/v1/database/preferences/{key}`
 *   per row: the single-key durable read-back compared against the
 *   listed value, so “what the store holds” and “what the list
 *   rendered” can never silently disagree (a 404 names the key and
 *   reconciles the list);
 * * the ephemeral lane — a 409 from a non-durable instance renders
 *   the honest note (the shipped host is always durable).
 *
 * The honest split, stated plainly in the card: this is the BACKEND's
 * durable preference store (SQLite `user_preferences`); the app's own
 * session settings (theme/density, the settings panel) are a
 * DIFFERENT surface — the localStorage store — and neither pretends
 * to be the other.
 */

import { useCallback, useEffect, useState } from "react";
import {
  LoaderCircle,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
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
  databaseApi,
  type PreferenceRow,
} from "@/services/database/client";
import { fmt, fmt2, fmt3, useTranslation } from "@/services/i18n";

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

function formatValue(value: unknown): string {
  try {
    const text = JSON.stringify(value);
    return text === undefined ? String(value) : text;
  } catch {
    return String(value);
  }
}

/**
 * (part27 Phase 6, flight 11 — the database-preferences lane): the
 * card's own chrome rides the live locale through the
 * `databasePreferences` dictionary branch; every VALUE stays machine
 * — the preference keys, the JSON values, the updated_at timestamps,
 * the route tokens — the positional templates carry the machine keys
 * and values through, and the refusal errors ride the LIVE locale
 * through the strings-dep closures (the r485 stale-closure lesson
 * applied from the start). The 409 ephemeral note renders from the
 * live dictionary at render time (a dedicated flag, never a frozen
 * closure snapshot).
 */
export function DatabasePreferences() {
  const { t } = useTranslation();
  const strings = t.databasePreferences;
  const [rows, setRows] = useState<readonly PreferenceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  // the honest ephemeral flag: a 409 renders the note from the LIVE
  // dictionary at render time (never a locale-frozen closure snapshot)
  const [ephemeral, setEphemeral] = useState(false);
  // the write lane (validated client-side before any request leaves)
  const [keyText, setKeyText] = useState("");
  const [valueText, setValueText] = useState("");
  const [writeBusy, setWriteBusy] = useState(false);
  // the delete lane — the two-step gate, one armed row at a time
  const [deletePending, setDeletePending] = useState<PreferenceRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // the verify lane (r426) — the per-key read-back + its verdict
  const [verifyBusyKey, setVerifyBusyKey] = useState<string | null>(null);
  const [verifyVerdict, setVerifyVerdict] = useState<
    { key: string; ok: boolean; message: string } | null
  >(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await databaseApi.preferences();
      setRows(next);
      setEphemeral(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // the honest ephemeral answer: persistence is disabled for
        // this instance (the shipped host is always durable) — the
        // NOTE renders from the live dictionary at render time
        setRows(null);
        setError(null);
        setEphemeral(true);
        return;
      }
      setEphemeral(false);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleSave = useCallback(async () => {
    const key = keyText.trim();
    if (key.length === 0 || key.length > 128) {
      setError(strings.keyBoundError);
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(valueText);
    } catch {
      setError(strings.valueJsonError);
      return;
    }
    setWriteBusy(true);
    setError(null);
    setNotice(null);
    try {
      await databaseApi.setPreference(key, value);
      setNotice(fmt(strings.savedTemplate, key));
      setValueText("");
      await refresh();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setWriteBusy(false);
    }
  }, [keyText, valueText, refresh, strings]);

  const requestDelete = useCallback((row: PreferenceRow) => {
    setDeletePending(row);
    setError(null);
    setNotice(null);
  }, []);

  const verifyPreference = useCallback(async (row: PreferenceRow) => {
    setVerifyBusyKey(row.key);
    setVerifyVerdict(null);
    setError(null);
    try {
      const readBack = await databaseApi.getPreference(row.key);
      const listed = formatValue(row.value);
      const actual = formatValue(readBack.value);
      if (listed === actual) {
        setVerifyVerdict({
          key: row.key,
          ok: true,
          message: fmt(strings.verifiedTemplate, row.key),
        });
      } else {
        setVerifyVerdict({
          key: row.key,
          ok: false,
          message: fmt3(strings.changedTemplate, row.key, actual, listed),
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // the honest already-gone lane: reconcile the list
        await refresh();
        setVerifyVerdict({
          key: row.key,
          ok: false,
          message: fmt(strings.goneTemplate, row.key),
        });
        return;
      }
      setError(describeError(err));
    } finally {
      setVerifyBusyKey(null);
    }
  }, [refresh, strings]);

  const cancelDelete = useCallback(() => {
    setDeletePending(null);
  }, []);

  const confirmDelete = useCallback(
    async (row: PreferenceRow) => {
      setDeleteBusy(true);
      setError(null);
      setNotice(null);
      try {
        await databaseApi.deletePreference(row.key);
        setDeletePending(null);
        await refresh();
        setNotice(fmt(strings.deletedTemplate, row.key));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          // the honest already-gone lane: reconcile the list
          setDeletePending(null);
          await refresh();
          setNotice(fmt(strings.goneTemplate, row.key));
          return;
        }
        setError(describeError(err));
      } finally {
        setDeleteBusy(false);
      }
    },
    [refresh, strings],
  );

  return (
    <section className="mt-12" aria-label={strings.sectionAria}>
      <div className="flex items-center gap-2">
        <SlidersHorizontal
          aria-hidden
          className="h-5 w-5 text-[var(--color-primary)]"
        />
        <h2 className="text-xl font-semibold text-[var(--color-foreground)]">
          {strings.title}
        </h2>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-muted-foreground)]">
        {strings.description}
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-4 text-sm text-[var(--color-muted-foreground)]"
        >
          {notice}
        </p>
      ) : null}
      {ephemeral ? (
        <p
          role="status"
          className="mt-4 text-sm text-[var(--color-muted-foreground)]"
        >
          {strings.ephemeralNote}
        </p>
      ) : null}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">{strings.cardTitle}</CardTitle>
          <CardDescription>
            {loading
              ? strings.reading
              : rows === null
                ? strings.unavailable
                : fmt(
                    rows.length === 1 ? strings.countSingular : strings.countPlural,
                    String(rows.length),
                  )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-end">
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
          {rows !== null && rows.length > 0 ? (
            <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
              {rows.map((row) => (
                <div
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-medium text-[var(--color-foreground)]">
                      {row.key}
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-muted-foreground)]">
                      {formatValue(row.value)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {strings.updatedPrefix}{row.updated_at.slice(0, 19).replace("T", " ")}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <span className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={verifyBusyKey !== null}
                        aria-label={fmt(strings.verifyAriaTemplate, row.key)}
                        onClick={() => void verifyPreference(row)}
                      >
                        {verifyBusyKey === row.key
                          ? strings.verifyReading
                          : <RefreshCw aria-hidden className="h-4 w-4" />}
                        {strings.verify}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => requestDelete(row)}
                        aria-label={fmt(strings.deleteAriaTemplate, row.key)}
                      >
                        <Trash2 aria-hidden className="h-4 w-4" />
                        {strings.delete}
                      </Button>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : rows !== null && rows.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
              {strings.empty}
            </p>
          ) : null}

          {verifyVerdict !== null ? (
            <p
              role="status"
              className={
                verifyVerdict.ok
                  ? "mt-3 text-sm text-[var(--color-status-success)]"
                  : "mt-3 text-sm text-[var(--color-status-warning)]"
              }
            >
              {verifyVerdict.message}
            </p>
          ) : null}

          <div className="mt-6 rounded-md border border-[var(--color-border)] p-4">
            <p className="text-xs font-semibold text-[var(--color-foreground)]">
              {strings.writeTitle}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              {strings.writeNote}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="preference-key">
                {strings.keyLabel}
              </label>
              <input
                id="preference-key"
                value={keyText}
                onChange={(event) => setKeyText(event.target.value)}
                placeholder={strings.keyPlaceholder}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] sm:w-56"
              />
              <label className="sr-only" htmlFor="preference-value">
                {strings.valueLabel}
              </label>
              <input
                id="preference-value"
                value={valueText}
                onChange={(event) => setValueText(event.target.value)}
                placeholder={strings.valuePlaceholder}
                className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
              />
              <Button
                size="sm"
                onClick={() => void handleSave()}
                disabled={writeBusy}
              >
                <Save aria-hidden className="h-4 w-4" />
                {writeBusy ? strings.saving : strings.save}
              </Button>
            </div>
          </div>

          {deletePending !== null ? (
            <div className="mt-4 rounded-md border border-[var(--color-destructive)]/40 p-4">
              <p className="text-sm font-semibold text-[var(--color-foreground)]">
                <Trash2 aria-hidden className="mr-1 inline h-4 w-4" />
                {fmt(strings.deleteConfirmTitle, deletePending.key)}
              </p>
              <p className="mt-2 break-all font-mono text-xs text-[var(--color-muted-foreground)]">
                {fmt2(
                  strings.deleteConfirmMetaTemplate,
                  formatValue(deletePending.value),
                  deletePending.updated_at.slice(0, 19).replace("T", " "),
                )}
              </p>
              <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
                {strings.deleteConfirmBody}
              </p>
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" onClick={cancelDelete} disabled={deleteBusy}>
                  {strings.keepIt}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => void confirmDelete(deletePending)}
                  disabled={deleteBusy}
                >
                  {deleteBusy ? strings.deleting : strings.deletePreference}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
