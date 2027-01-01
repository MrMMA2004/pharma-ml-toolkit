/**
 * part16 §8 — the floating Resource Monitor panel.
 *
 * A compact floating panel, never a full-window surface: movable by
 * dragging the header strip (and by keyboard arrows — the accessible
 * move), collapsible between the compact summary and the detailed
 * view, resizable within the clamped 280..480px limits, openable and
 * closable through the §10 persisted `resourceMonitor.visible`
 * preference, remembering its last position and preferred size in the
 * validated `pharmaml.studio.resmon.v1` pocket. Every number comes
 * from the backend's existing `/api/v1/system/resources` service (the
 * JobManager queue depth included) — never simulated; absent
 * stdlib-fallback numbers render as the honest dash; GPU degrades to
 * its stated "not available" line. The polling cadence is the §10
 * interval preference (the settings panel owns it), paused entirely
 * while closed and skipped while the document is hidden — no
 * aggressive polling, no monitoring overhead when nobody watches.
 *
 * part25 Phase 11 items 67/68 — the typographic and meter upgrade.
 * (67) The expanded view now pairs each bounded percentage with an
 * accessible progress meter (system CPU, memory, swap, disk
 * used/total and process CPU) — the meter is ADDED visual hierarchy
 * under the exact-value Rows, never a replacement for them, and an
 * absent percentage renders the honest dash instead of a bar (never
 * a fabricated zero-width fill, never a fabricated 0). Every numeric
 * renderer carries `tabular-nums` so digits align in columns; the
 * typographic scale is now formalized: section titles 10px semibold
 * uppercase tracking-wide muted, row labels 11px muted, row values
 * 11px tabular foreground, compact summary 11px tabular, meter
 * captions 11px tabular muted. The panel body ends with a
 * "last update HH:MM:SS" line — the wall-clock moment the panel
 * RECEIVED its latest successful answer (the local clock at fetch
 * resolution, NOT a backend-generated time; the snapshot DTO carries
 * none) — stamped in UTC HH:MM:SS via an ISO-string slice so the
 * format is locale-independent and deterministic under test.
 * (68) Preserved verbatim underneath the upgrade: drag + keyboard
 * move, the clamped resize, the settings-store polling interval and
 * the hidden-document pause.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Activity, ChevronDown, ChevronUp, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSettings } from "@/hooks/useSettings";
import { useTranslation } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import { systemApi } from "@/services/system/client";
import type { ComputeSchedulerAnswer } from "@/services/system/compute";
import {
  KEYBOARD_GEOMETRY_STEP,
  PANEL_MAX_WIDTH,
  PANEL_MIN_WIDTH,
  clampGeometry,
  clampWidth,
  loadPanelState,
  savePanelState,
  type PanelGeometry,
} from "@/services/system/panelState";
import type { ResourceSnapshot } from "@/services/system/types";

const POLL_FLOOR_MS = 250;

function formatBytes(bytes: number | null): string {
  if (bytes === null) {
    return "—";
  }
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

function formatPercent(percent: number | null): string {
  return percent === null ? "—" : `${percent.toFixed(1)}%`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <span className="text-[11px] text-[var(--color-muted-foreground)]">{label}</span>
      <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">{value}</span>
    </div>
  );
}

/**
 * part25 Phase 11 item 67 — the "last update" stamp: UTC HH:MM:SS
 * sliced straight out of the ISO string instead of
 * toLocaleTimeString, because the slice is locale-independent and
 * therefore deterministic under test. The stamped moment is the
 * wall clock when the panel RECEIVED the answer — the local clock at
 * fetch resolution, not a backend-generated time (the snapshot DTO
 * carries none, and backend clock skew would otherwise lie about
 * freshness).
 */
function formatWallClock(ms: number): string {
  return new Date(ms).toISOString().slice(11, 19);
}

/**
 * part25 Phase 11 item 67 — the private progress meter for one
 * bounded percentage. The accessibility contract: role="progressbar"
 * with the 0..100 bounds always stated and aria-valuenow rounded to
 * the integer percent; the fill width is clamped into the same 0..100
 * so a stray backend number can never overflow the track. HONESTY
 * RULE: a null percent renders NO bar at all — no role, no
 * aria-valuenow, no zero-width fill — because any of those would
 * fabricate "0% used" out of a "not measured" answer (absent stays
 * absent, the panel's founding rule); the null state renders the
 * Row-style dash in the bar's place instead. The caption (the
 * at-a-glance number with its unit, 11px tabular muted) is only read
 * when the percent exists.
 */
function Meter({
  label,
  percent,
  caption,
  thresholdPercent,
  thresholdMarkerLabel,
}: {
  label: string;
  percent: number | null;
  caption?: string;
  /** part27 Phase 17 (r657) — the user's own threshold marker (off = undefined). */
  thresholdPercent?: number | null;
  thresholdMarkerLabel?: string;
}) {
  if (percent === null) {
    return (
      <div className="flex items-center justify-end py-0.5">
        <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">
          —
        </span>
      </div>
    );
  }
  const width = Math.min(100, Math.max(0, percent));
  const thresholdWidth =
    thresholdPercent === null || thresholdPercent === undefined
      ? null
      : Math.min(100, Math.max(0, thresholdPercent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className="flex items-center gap-2 py-0.5"
    >
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)]"
          style={{ width: `${width}%` }}
        />
        {thresholdWidth !== null ? (
          <div
            data-testid="user-threshold-marker"
            title={thresholdMarkerLabel}
            aria-hidden="true"
            className="absolute top-[-1px] h-[5px] w-px bg-[var(--color-foreground)]"
            style={{ left: `${thresholdWidth}%` }}
          />
        ) : null}
      </div>
      {caption !== undefined ? (
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--color-muted-foreground)]">
          {caption}
        </span>
      ) : null}
    </div>
  );
}

export function ResourceMonitorPanel() {
  const store = getSettingsStore();
  const settings = useSettings();
  // part27 Phase 6 (flight 6 — the App-shell chrome): the monitor's
  // own chrome rides the live locale (the accessibility names, the
  // section titles, the health tooltip, the fetching line, the
  // telemetry row/meter labels); every VALUE stays machine — the
  // numbers, the backend name/version, the snapshot source.
  const { t } = useTranslation();
  const monitor = t.resourceMonitor;
  const rows = monitor.rows;
  const intervalMs = settings.resourceMonitor.updateIntervalMs;
  // part27 Phase 17 (r657) — the user's own thresholds (null = off);
  // the markers/badges are labeled as user-set, never hardware claims
  const cpuThresholdPercent = settings.resourceMonitor.cpuThresholdPercent;
  const memoryThresholdPercent =
    settings.resourceMonitor.memoryThresholdPercent;
  const [snapshot, setSnapshot] = useState<ResourceSnapshot | null>(null);
  // part27 Phase 8 (r604): the central compute lane's live budget —
  // fetched on the SAME cadence, rendered as its own section (the
  // disabled branch renders the honest note, never a fabricated budget)
  const [scheduler, setScheduler] = useState<ComputeSchedulerAnswer | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  // item 67 — the wall-clock moment of the last SUCCESSFUL fetch: null
  // until the first answer arrives, and a failed poll never restamps
  // it (a failure says nothing about when the shown numbers were true)
  const [lastUpdateMs, setLastUpdateMs] = useState<number | null>(null);
  const [geometry, setGeometry] = useState<PanelGeometry>(() => loadPanelState());
  const asideRef = useRef<HTMLElement | null>(null);

  const persist = useCallback((next: PanelGeometry) => {
    const clamped = clampGeometry(next);
    setGeometry(clamped);
    savePanelState(clamped);
  }, []);

  // the single §8 poll loop: cadence = the §10 interval preference,
  // skipped while the document is hidden, stopped entirely when closed
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const snap = await systemApi.resources();
          if (!cancelled) {
            setSnapshot(snap);
            setError(null);
            // the local clock at the moment the answer arrived (item
            // 67's last-update line — receipt time, not backend time)
            setLastUpdateMs(Date.now());
          }
        } catch (e) {
          if (!cancelled) {
            setError(e instanceof Error ? e.message : String(e));
          }
        }
        // the compute-budget read rides the same tick (read-only, cheap;
        // a failure here never fails the resource snapshot)
        try {
          const sched = await systemApi.computeScheduler();
          if (!cancelled && sched != null) {
            setScheduler(sched);
          }
        } catch {
          // the honest degradation: no scheduler section, the host
          // metrics stand on their own
        }
      }
      if (!cancelled) {
        timer = setTimeout(tick, Math.max(POLL_FLOOR_MS, intervalMs));
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [intervalMs]);

  // a viewport change re-clamps the remembered geometry (never off-screen)
  useEffect(() => {
    const onResize = () => {
      setGeometry((current) => clampGeometry(current));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const close = useCallback(() => {
    store.update({ resourceMonitor: { visible: false } });
  }, [store]);

  // Escape closes the panel only while the panel holds focus — an
  // Escape aimed at a dialog, a form, or the page never sweeps this
  // floating panel away (the popover precedent's own scope rule)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      const target = event.target as Node | null;
      if (target !== null && asideRef.current?.contains(target) === true) {
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close]);

  const onStripPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = geometry;
    const onMove = (move: PointerEvent) => {
      const next = clampGeometry({
        ...origin,
        x: origin.x + (move.clientX - startX),
        y: origin.y + (move.clientY - startY),
      });
      setGeometry(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setGeometry((current) => {
        savePanelState(current);
        return current;
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onStripKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = KEYBOARD_GEOMETRY_STEP;
    const origin = geometry;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = deltas[event.key];
    if (delta === undefined) {
      return;
    }
    event.preventDefault();
    persist({
      ...origin,
      x: origin.x + delta[0],
      y: origin.y + delta[1],
    });
  };

  const onResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const origin = geometry;
    const onMove = (move: PointerEvent) => {
      const next = clampGeometry({
        ...origin,
        width: clampWidth(origin.width + (move.clientX - startX)),
      });
      setGeometry(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setGeometry((current) => {
        savePanelState(current);
        return current;
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const onResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    const origin = geometry;
    const delta = event.key === "ArrowRight" ? KEYBOARD_GEOMETRY_STEP : -KEYBOARD_GEOMETRY_STEP;
    persist({ ...origin, width: clampWidth(origin.width + delta) });
  };

  const healthy = error === null && snapshot !== null;
  const system = snapshot?.system ?? null;
  // item 67 — the bounded percentages that feed the meters; every null
  // rides through as the honest dash, never a fabricated number
  const cpuPercent = system?.cpu_percent ?? null;
  const memoryPercent = system?.memory?.percent ?? null;
  const swapPercent = system?.swap?.percent ?? null;
  // the wire DTO has no disk percent — derive used/total (both fields
  // are always present, but a zero total still means "unknown", not 0%)
  const diskPercent =
    system !== null && system.disk.total > 0
      ? Math.round((system.disk.used / system.disk.total) * 1000) / 10
      : null;
  const processCpuPercent = snapshot?.process.cpu_percent ?? null;

  // r762 — the honest-unavailable capability line's tail: the
  // provider and its own reason joined (either may be absent on an
  // older backend — the line degrades to the bare statement, never a
  // dangling "— " separator)
  const cpuTemperatureUnavailableTail =
    system?.cpu_temperature && !system.cpu_temperature.available
      ? [system.cpu_temperature.provider, system.cpu_temperature.reason]
          .filter(
            (part): part is string =>
              typeof part === "string" && part.length > 0,
          )
          .join(": ")
      : "";

  return (
    <aside
      ref={asideRef}
      aria-label={monitor.panelAria}
      style={{
        position: "fixed",
        left: geometry.x,
        top: geometry.y,
        width: geometry.width,
      }}
      className="z-40 flex flex-col rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] shadow-elevated"
    >
      <div
        data-testid="monitor-drag"
        tabIndex={0}
        aria-label={monitor.moveAria}
        role="toolbar"
        onPointerDown={onStripPointerDown}
        onKeyDown={onStripKeyDown}
        className="flex cursor-grab select-none items-center gap-2 rounded-t-lg border-b border-[var(--color-border)] bg-[var(--color-muted)] px-2.5 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        <span
          aria-hidden="true"
          title={healthy ? monitor.healthyTitle : monitor.failingTitle}
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
            healthy
              ? "bg-[var(--color-primary)]"
              : "bg-[var(--color-destructive)]"
          }`}
        />
        <span className="text-xs font-semibold">{monitor.title}</span>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="rounded border border-[var(--color-border)] px-1 py-0.5 font-mono text-[10px] tabular-nums text-[var(--color-muted-foreground)]">
            {Math.max(POLL_FLOOR_MS, intervalMs)}ms
          </span>
          {snapshot ? (
            <span className="rounded border border-[var(--color-border)] px-1 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]">
              {snapshot.source}
            </span>
          ) : null}
          <button
            type="button"
            aria-label={monitor.toggleAria}
            aria-expanded={geometry.expanded}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => persist({ ...geometry, expanded: !geometry.expanded })}
            className="rounded p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {geometry.expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label={monitor.closeAria}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={close}
            className="rounded p-1 text-[var(--color-muted-foreground)] hover:bg-[var(--color-accent)] hover:text-[var(--color-foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      </div>

      {snapshot === null && error !== null ? (
        <div className="px-3 py-3 text-[11px] text-[var(--color-muted-foreground)]">
          <div className="font-semibold text-[var(--color-foreground)]">
            {monitor.snapshotUnavailable}
          </div>
          <div className="mt-1 break-words">{error}</div>
          <div className="mt-2">
            the panel keeps retrying at the configured interval — no values are
            simulated
          </div>
        </div>
      ) : snapshot === null ? (
        <div className="px-3 py-3 text-[11px] text-[var(--color-muted-foreground)]">
          {monitor.fetching}
        </div>
      ) : (
        <div className="px-3 py-2">
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5" aria-label={monitor.compactAria}>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">
              CPU {formatPercent(cpuPercent)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">
              RAM {formatPercent(memoryPercent)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">
              {monitor.compactJobs} {snapshot.jobs.active}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">
              v{snapshot.backend.version}
            </span>
          </div>
          {geometry.expanded ? (
            <div className="mt-2 max-h-72 overflow-y-auto border-t border-[var(--color-border)] pt-2">
              <section
                aria-label={monitor.systemSection}
                className="mb-2"
              >
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {monitor.systemSection}
                </div>
                <Row label={rows.cpuCores} value={system?.cpu_count === null || system?.cpu_count === undefined ? "—" : String(system.cpu_count)} />
                <Row label={rows.cpuUtilization} value={formatPercent(cpuPercent)} />
                <Meter
                  label={rows.cpuUtilization}
                  percent={cpuPercent}
                  caption={formatPercent(cpuPercent)}
                  thresholdPercent={cpuThresholdPercent}
                  thresholdMarkerLabel={rows.cpuThresholdMarker}
                />
                {cpuThresholdPercent !== null &&
                cpuPercent !== null &&
                cpuPercent > cpuThresholdPercent ? (
                  <div className="py-0.5 text-[10px] leading-snug text-[var(--color-foreground)]" data-testid="cpu-threshold-note">
                    {monitor.panelAria}: {rows.aboveYourThreshold} ({cpuThresholdPercent}%)
                  </div>
                ) : null}
                <Row
                  label={rows.loadAverage}
                  value={
                    system?.loadavg
                      ? system.loadavg.map((x) => x.toFixed(1)).join(" / ")
                      : "—"
                  }
                />
                {/* part27 Phase 17 (r656) — the honest CPU temperature:
                    a real sensor reading, or the provider's own reason
                    (never an estimate, never a placeholder number).
                    part29 Phase E — the adapter contract: the sensor
                    identity names the family the number came from and
                    a stale last-valid value is LABELLED stale (the
                    probe failed; the number is the last real one). */}
                <Row
                  label={rows.cpuTemperature}
                  value={
                    system?.cpu_temperature?.available &&
                    system.cpu_temperature.celsius !== null
                      ? `${system.cpu_temperature.celsius.toFixed(1)} °C`
                      : "—"
                  }
                />
                {system?.cpu_temperature &&
                system.cpu_temperature.available &&
                (system.cpu_temperature.sensor_label ||
                  system.cpu_temperature.provider) ? (
                  <div className="py-0.5 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
                    {`${system.cpu_temperature.sensor_label ?? ""}${system.cpu_temperature.sensor_label && system.cpu_temperature.provider ? " · " : ""}${system.cpu_temperature.provider ?? ""}`}
                  </div>
                ) : null}
                {system?.cpu_temperature &&
                system.cpu_temperature.stale ? (
                  <div className="py-0.5 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
                    {rows.cpuTemperatureStale}
                  </div>
                ) : null}
                {/* r762 — the honest-unavailable capability state renders
                    as ONE NEUTRAL informational line (part29 §6:
                    "never estimate or fabricate"): the provider and its
                    own reason ride together in the muted style, with
                    the typed error_code in the diagnostics tail — NOT
                    an error/destructive banner, because a host without
                    the provider API is a capability statement, not a
                    failure. The value row above stays the honest dash. */}
                {system?.cpu_temperature &&
                !system.cpu_temperature.available ? (
                  <div
                    className="py-0.5 text-[10px] leading-snug text-[var(--color-muted-foreground)]"
                    data-testid="cpu-temperature-reason"
                    // r762 — the typed error_code also rides a title
                    // attribute: the hover/AT lane keeps the Support
                    // diagnostics available even where the muted
                    // inline tail is visually skimmed past
                    title={
                      system.cpu_temperature.error_code === null
                        ? undefined
                        : system.cpu_temperature.error_code
                    }
                  >
                    {cpuTemperatureUnavailableTail === ""
                      ? rows.cpuTemperatureUnavailableHost
                      : rows.cpuTemperatureUnavailableHostTemplate.replace(
                          "{0}",
                          cpuTemperatureUnavailableTail,
                        )}
                    {system.cpu_temperature.error_code
                      ? ` (${system.cpu_temperature.error_code})`
                      : ""}
                  </div>
                ) : null}
                <Row
                  label={rows.memoryUsedTotal}
                  value={
                    system?.memory
                      ? `${formatBytes(system.memory.used)} / ${formatBytes(system.memory.total)} · ${formatPercent(system.memory.percent)}`
                      : "—"
                  }
                />
                <Meter
                  label={rows.memoryUsage}
                  percent={memoryPercent}
                  caption={formatPercent(memoryPercent)}
                  thresholdPercent={memoryThresholdPercent}
                  thresholdMarkerLabel={rows.memoryThresholdMarker}
                />
                {memoryThresholdPercent !== null &&
                memoryPercent !== null &&
                memoryPercent > memoryThresholdPercent ? (
                  <div className="py-0.5 text-[10px] leading-snug text-[var(--color-foreground)]" data-testid="memory-threshold-note">
                    {monitor.panelAria}: {rows.aboveYourThreshold} ({memoryThresholdPercent}%)
                  </div>
                ) : null}
                <Row
                  label={rows.memoryAvailable}
                  value={system?.memory ? formatBytes(system.memory.available) : "—"}
                />
                <Row
                  label={rows.swapUsedTotal}
                  value={
                    system?.swap
                      ? `${formatBytes(system.swap.used)} / ${formatBytes(system.swap.total)} · ${formatPercent(system.swap.percent)}`
                      : "—"
                  }
                />
                <Meter label={rows.swapUsage} percent={swapPercent} caption={formatPercent(swapPercent)} />
                <Row
                  label={rows.diskUsedTotal}
                  value={
                    system
                      ? `${formatBytes(system.disk.used)} / ${formatBytes(system.disk.total)}`
                      : "—"
                  }
                />
                <Meter label={rows.diskUsage} percent={diskPercent} caption={formatPercent(diskPercent)} />
                <Row label={rows.diskFree} value={system ? formatBytes(system.disk.free) : "—"} />
              </section>
              <section aria-label={monitor.applicationSection}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {monitor.applicationSection}
                </div>
                <Row label={rows.backend} value={`${snapshot.backend.name} v${snapshot.backend.version}`} />
                <Row label={rows.pid} value={String(snapshot.process.pid)} />
                <Row label={rows.processCpu} value={formatPercent(snapshot.process.cpu_percent)} />
                <Meter label={rows.processCpu} percent={processCpuPercent} caption={formatPercent(processCpuPercent)} />
                <Row label={rows.memoryRss} value={formatBytes(snapshot.process.memory_rss_bytes)} />
                <Row label={rows.threads} value={snapshot.process.num_threads === null ? "—" : String(snapshot.process.num_threads)} />
                <Row label={rows.jobsActive} value={String(snapshot.jobs.active)} />
                <div className="mt-1 grid grid-cols-2 gap-x-3">
                  {Object.entries(snapshot.jobs.by_state).map(([state, count]) => (
                    <div key={state} className="flex items-center justify-between">
                      <span className="text-[11px] text-[var(--color-muted-foreground)]">{state}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--color-foreground)]">{count}</span>
                    </div>
                  ))}
                </div>
                {snapshot.gpu.available && snapshot.gpu.devices ? (
                  <div className="mt-1" data-testid="gpu-telemetry">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                      GPU — {snapshot.gpu.source === "pynvml" ? "NVML" : "nvidia-smi"} telemetry
                    </div>
                    {snapshot.gpu.devices.map((dev, index) => (
                      <div key={`${dev.name ?? "gpu"}-${index}`} className="mt-1">
                        <Row label={dev.name ?? "GPU"} value={dev.utilization_percent === null ? "—" : `${dev.utilization_percent.toFixed(0)}%`} />
                        <Row
                          label={rows.gpuMemory}
                          value={
                            dev.memory_used_mb === null || dev.memory_total_mb === null
                              ? "—"
                              : `${(dev.memory_used_mb / 1024).toFixed(1)} / ${(dev.memory_total_mb / 1024).toFixed(1)} GB`
                          }
                        />
                        <Row label={rows.gpuTemp} value={dev.temperature_c === null ? "—" : `${dev.temperature_c.toFixed(0)} °C`} />
                        <Row label={rows.driver} value={dev.driver_version ?? "—"} />
                        <Row
                          label={rows.power}
                          value={dev.power_draw_w === null ? "not supported" : `${dev.power_draw_w.toFixed(1)} W`}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-[var(--color-muted-foreground)]" data-testid="gpu-unavailable">
                    GPU — telemetry unavailable (CPU-only operation supported; distinct from GPU compute support)
                  </div>
                )}
              </section>
              {/* part27 Phase 8 (r604): the central compute lane's live
                  budget — its own section, rendered only when the
                  answer landed (the disabled branch is the honest
                  note, an absent answer renders nothing) */}
              {scheduler != null ? (
                <section
                  aria-label={monitor.computeSection}
                  data-testid="compute-budget-section"
                  className="mt-2 border-t border-[var(--color-border)] pt-2"
                >
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                    {monitor.computeSection}
                  </div>
                  {scheduler.enabled ? (
                    <>
                      <Row
                        label={monitor.computeWorkers}
                        value={`${scheduler.workerBudget.inUse} / ${scheduler.workerBudget.max}`}
                      />
                      <Row
                        label={monitor.computeNativeThreads}
                        value={`${scheduler.nativeThreadBudget.inUse} / ${scheduler.nativeThreadBudget.max}`}
                      />
                      <Row
                        label={monitor.computeRam}
                        value={`${formatBytes(scheduler.ramBudget.inUseBytes)} / ${formatBytes(scheduler.ramBudget.budgetBytes)}`}
                      />
                      <Row
                        label={monitor.computeLiveJobs}
                        value={
                          scheduler.liveJobs.length > 0
                            ? scheduler.liveJobs.join(", ")
                            : "—"
                        }
                      />
                      {scheduler.admissions.length > 0 ? (
                        <Row
                          label={monitor.computeLastAdvisory}
                          value={
                            scheduler.admissions[
                              scheduler.admissions.length - 1
                            ]!.advisory ?? "—"
                          }
                        />
                      ) : null}
                    </>
                  ) : (
                    <div className="text-[11px] text-[var(--color-muted-foreground)]">
                      {monitor.computeDisabled}
                    </div>
                  )}
                </section>
              ) : null}
              <div className="mt-2 border-t border-[var(--color-border)] pt-2 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
                {system ? (system.notes ?? []).map((note) => (
                  <div key={note}>{note}</div>
                )) : null}
                <div>
                  All values from /api/v1/system/resources — never simulated.
                </div>
              </div>
            </div>
          ) : null}
          {/* item 67 — the receipt stamp of the last SUCCESSFUL fetch,
              at the bottom of the body in both the compact and the
              expanded view; omitted entirely until the first answer
              arrives (no snapshot yet — nothing honest to stamp) */}
          {lastUpdateMs !== null ? (
            <p
              className="mt-2 text-[10px] text-[var(--color-muted-foreground)]"
              data-testid="resmon-last-update"
            >
              last update{" "}
              <span className="font-mono tabular-nums">{formatWallClock(lastUpdateMs)}</span>
            </p>
          ) : null}
        </div>
      )}

      <div
        data-testid="monitor-resize"
        tabIndex={0}
        aria-label={monitor.resizeAria}
        role="separator"
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={PANEL_MAX_WIDTH}
        aria-valuenow={geometry.width}
        onPointerDown={onResizePointerDown}
        onKeyDown={onResizeKeyDown}
        className="mt-auto flex h-3 w-full cursor-col-resize items-center justify-center rounded-b-lg border-t border-[var(--color-border)] text-[var(--color-muted-foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        <span aria-hidden="true" className="pointer-events-none select-none">
          ⌃⌄
        </span>
      </div>
    </aside>
  );
}

export function ResourceMonitorHost() {
  const store = getSettingsStore();
  const settings = useSettings();
  const { t } = useTranslation();
  const visible = settings.resourceMonitor.visible;

  return (
    <>
      {/* part27 Phase 17 (r655) — the header icon carries its visible
          text label, never an icon-only affordance (the same lane for
          the settings entry beside it). */}
      <Button
        variant="ghost"
        size="sm"
        aria-label={t.resourceMonitor.panelAria}
        aria-expanded={visible}
        onClick={() => {
          store.update({ resourceMonitor: { visible: !visible } });
        }}
        className="gap-1.5 font-medium"
      >
        <Activity className="h-4 w-4" aria-hidden="true" />
        <span className="hidden text-xs sm:inline">
          {t.resourceMonitor.title}
        </span>
      </Button>
      {visible ? <ResourceMonitorPanel /> : null}
    </>
  );
}
