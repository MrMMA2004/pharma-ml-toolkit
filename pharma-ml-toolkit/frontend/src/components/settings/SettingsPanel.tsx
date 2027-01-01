/**
 * part16 §10 — the compact settings panel (the popover's content).
 *
 * §10's inventory, one compact section each: Appearance (theme +
 * density), Charts (the colorblind-safe palette + the default export
 * format), Scientific execution defaults (the ML form's n_jobs
 * prefill), Notifications (the job-completion toast toggle), the
 * Resource-monitor preferences (consumed by the Phase-8 lane when
 * it ships — the roadmap's #5), the read-only Diagnostics block
 * (version / build / data + cache locations / privacy), and
 * Reset-to-default.
 *
 * Every control writes through the store's validate-before-apply
 * `update()`; out-of-band values surface the store's own errors
 * inline (role=alert) and nothing applies.
 */

import { useEffect, useState, type KeyboardEvent } from "react";
import { CheckCircle2, Circle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSettings } from "@/hooks/useSettings";
import { fmt, useTranslation } from "@/services/i18n";
import { APP_VERSION } from "@/lib/version";
import { getSettingsStore, SETTINGS_VALIDATION_RANGES } from "@/services/settings/store";
import { THEME_FAMILIES } from "@/services/design/themeRegistry";
import { getLastStartupInfo } from "@/services/api/startup";
import { systemApi, type PresetsView } from "@/services/system/client";
import {
  checkForUpdate,
  RELEASES_PAGE_URL,
  type UpdateCheckResult,
} from "@/services/updateCheck";

/** One compact section heading. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-[var(--color-border)] pt-3 first:border-t-0 first:pt-0">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** One read-only diagnostics row. */
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-xs">
      <span className="shrink-0 text-[var(--color-muted-foreground)]">{label}</span>
      {/* part27 Phase 6 — `text-end` (logical), so the value column
          aligns to the inline end under RTL too, not to the physical
          right edge. */}
      <span className="text-end text-[var(--color-foreground)]">{value}</span>
    </div>
  );
}

/** A labeled radio option. */
function Radio({
  name,
  value,
  checked,
  onChange,
  label,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs has-[:checked]:border-[var(--color-primary)]">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="accent-[var(--color-primary)]"
      />
      {label}
    </label>
  );
}

/** A labeled toggle row. */
function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-1 text-xs text-[var(--color-foreground)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-[var(--color-primary)]"
      />
      {label}
    </label>
  );
}

/**
 * part27 Phase 6 (flight 2 — the cut-off lane, completed) — one
 * validation error, localized: the store's stable machine code maps
 * onto the live locale's message; an UNKNOWN code (or a future rule
 * without a dictionary entry yet) falls back to the English machine
 * string, so a new validation rule can never render a blank. The
 * quoted-key codes template the key out of the English string; the
 * range codes template the store's contract constants.
 */
export function localizeSettingError(
  code: string,
  english: string,
  messages: Readonly<Record<string, string>>,
  ranges: Readonly<Record<"parallelism" | "intervalMs", string>>,
): string {
  const template = messages[code];
  if (template === undefined) {
    return english;
  }
  if (code === "parallelism-range") {
    return fmt(template, ranges.parallelism);
  }
  if (code === "interval-range") {
    return fmt(template, ranges.intervalMs);
  }
  const quoted = /"([^"]+)"/.exec(english)?.[1];
  if (quoted !== undefined && template.includes("{0}")) {
    return fmt(template, quoted);
  }
  return template;
}

/**
 * part29 Phase D — one theme-family card for the settings surface: the
 * registry's evidence (the canvas's own card number/name, state line,
 * purpose and swatch hexes) with the selected-state marker. Only the
 * family with the full token set is the ACTIVE theme — the documented
 * alternatives render as cards with their canvas state lines, never
 * as switches (the source design gives them no token set).
 */
function ThemeFamilyCard({
  family,
  strings,
  active,
}: {
  family: (typeof THEME_FAMILIES)[number];
  strings: ReturnType<typeof useTranslation>["t"]["settings"]["appearance"];
  active: boolean;
}) {
  const selectable = family.selectable;
  return (
    <div
      data-testid={`theme-family-${family.id}`}
      data-active={active ? "true" : "false"}
      data-selectable={selectable ? "true" : "false"}
      aria-current={active ? "true" : undefined}
      className="rounded-md border p-3 text-xs"
      style={{ borderColor: active ? "var(--color-primary)" : "var(--color-border)" }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-sm font-semibold text-[var(--color-foreground)]">
          {family.card}
        </span>
        {selectable ? (
          active ? (
            <CheckCircle2 aria-label={strings.familyActiveAria} className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
          ) : (
            <Circle aria-hidden className="h-4 w-4 shrink-0 text-[var(--color-muted-foreground)]" />
          )
        ) : (
          <span className="shrink-0 rounded border border-[var(--color-border)] bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
            {family.state}
          </span>
        )}
      </div>
      <p className="mt-1 leading-relaxed text-[var(--color-foreground)]">{family.purpose}</p>
      <div className="mt-2 flex flex-wrap gap-1.5" aria-label={strings.familySwatchesAria}>
        {family.swatches.map((swatch) => (
          <span
            key={swatch.label}
            title={`${swatch.hex} · ${swatch.label}`}
            className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
          >
            <span
              aria-hidden
              className="inline-block h-3 w-3 rounded-sm border border-[var(--color-border)]"
              style={{ backgroundColor: swatch.hex }}
            />
            <span className="font-mono">{swatch.hex}</span>
          </span>
        ))}
      </div>
      {!selectable ? (
        <p className="mt-2 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
          {strings.familyDocumentedOnly}
        </p>
      ) : null}
    </div>
  );
}

export function SettingsPanel() {
  const settings = useSettings();
  const store = getSettingsStore();
  const { t } = useTranslation();
  const [errors, setErrors] = useState<ReadonlyArray<{ readonly code: string; readonly english: string }>>([]);
  const [parallelismDraft, setParallelismDraft] = useState(() =>
    String(settings.execution.defaultParallelism),
  );
  const [intervalDraft, setIntervalDraft] = useState(() =>
    String(settings.resourceMonitor.updateIntervalMs),
  );
  const backend = getLastStartupInfo();

  // The software-update channel is strictly opt-in. Nothing checks on
  // mount, navigation, or a timer; only the button invokes the service.
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const runUpdateCheck = async () => {
    setUpdateBusy(true);
    setUpdateResult(null);
    try {
      setUpdateResult(await checkForUpdate(APP_VERSION));
    } finally {
      setUpdateBusy(false);
    }
  };

  // INT-4 — the execution-presets lane: the engine's own PRESETS
  // table + the live-memory recommendation, fetched once per panel
  // mount (the panel still renders honestly when the backend is
  // unreachable — the picker hides, the n_jobs field stays).
  // part27 Phase 6 — the failure state is a FLAG, not a frozen string,
  // so the unreachable-note renders in the live locale.
  const [presetsView, setPresetsView] = useState<PresetsView | null>(null);
  const [presetsFailed, setPresetsFailed] = useState(false);
  useEffect(() => {
    let active = true;
    systemApi
      .presets()
      .then((view) => {
        if (active) setPresetsView(view);
      })
      .catch(() => {
        if (active) setPresetsFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const commit = (apply: () => { ok: boolean; errors?: string[]; codes?: readonly string[] }) => {
    const verdict = apply();
    setErrors(
      verdict.ok
        ? []
        : (verdict.errors ?? ["invalid value"]).map((english, index) => ({
            code: verdict.codes?.[index] ?? "",
            english,
          })),
    );
  };

  const commitNumber = (
    draft: string,
    apply: (value: number) => void,
  ) => {
    const parsed = Number(draft);
    if (draft.trim() === "" || !Number.isInteger(parsed)) {
      setErrors([{ code: "", english: t.settings.wholeNumber }]);
      return;
    }
    apply(parsed);
  };

  const onDraftKey = (event: KeyboardEvent<HTMLInputElement>, commitFn: () => void) => {
    if (event.key === "Enter") {
      commitFn();
    }
  };

  // INT-4 — picking a preset maps the engine's own n_jobs policy onto
  // the existing execution-defaults field (the ML form's prefill
  // reads exactly this value). The panel's own draft follows the
  // committed value so the n_jobs input never shows a stale number.
  const applyPreset = (key: string) => {
    if (presetsView === null) return;
    const preset = presetsView.presets.find((row) => row.key === key);
    if (preset === undefined) return;
    commit(() => store.update({ execution: { defaultParallelism: preset.n_jobs } }));
    setParallelismDraft(String(preset.n_jobs));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* part27 Phase 6 — the Language section: REQ-11's selectable
          optional locale, persisted through the same store as every
          other setting. The two option labels are self-named (each
          locale name rendered in its own language — the universal
          locale-picker convention), so switching the locale never
          hides the other option's name. */}
      <Section title={t.settings.language.title}>
        <fieldset>
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">
            {t.settings.language.legend}
          </legend>
          <div className="flex flex-wrap gap-1.5">
            <Radio name="settings-language" value="en" label={t.settings.language.english} checked={settings.language === "en"} onChange={() => { void store.update({ language: "en" }); }} />
            <Radio name="settings-language" value="fa" label={t.settings.language.persian} checked={settings.language === "fa"} onChange={() => { void store.update({ language: "fa" }); }} />
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {t.settings.language.note}
          </p>
        </fieldset>
      </Section>

      <Section title={t.settings.appearance.title}>
        {/* part29 Phase D — the theme-family registry section: the
            canvas's three documented directions with preview
            swatches, name and purpose, the ACTIVE family marked
            (mineral — the only full semantic token set), the two
            alternatives exposed as documented cards. The appearance
            (light/dark/system) and density radios below remain the
            interactive axes; a documented-only card is never a
            switch (the source design gives it no token set). */}
        <fieldset className="mb-2" data-testid="theme-family-section">
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">
            {t.settings.appearance.familyLegend}
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {THEME_FAMILIES.map((family) => (
              <ThemeFamilyCard
                key={family.id}
                family={family}
                strings={t.settings.appearance}
                active={settings.themeFamily === family.id}
              />
            ))}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {t.settings.appearance.familyNote}
          </p>
        </fieldset>
        <fieldset className="mb-2">
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">{t.settings.appearance.theme}</legend>
          <div className="flex flex-wrap gap-1.5">
            <Radio name="settings-theme" value="light" label={t.settings.appearance.light} checked={settings.theme === "light"} onChange={() => { void store.update({ theme: "light" }); }} />
            <Radio name="settings-theme" value="dark" label={t.settings.appearance.dark} checked={settings.theme === "dark"} onChange={() => { void store.update({ theme: "dark" }); }} />
            <Radio name="settings-theme" value="system" label={t.settings.appearance.system} checked={settings.theme === "system"} onChange={() => { void store.update({ theme: "system" }); }} />
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">{t.settings.appearance.density}</legend>
          <div className="flex flex-wrap gap-1.5">
            <Radio name="settings-density" value="comfortable" label={t.settings.appearance.comfortable} checked={settings.density === "comfortable"} onChange={() => { void store.update({ density: "comfortable" }); }} />
            <Radio name="settings-density" value="compact" label={t.settings.appearance.compact} checked={settings.density === "compact"} onChange={() => { void store.update({ density: "compact" }); }} />
          </div>
        </fieldset>
      </Section>

      <Section title={t.settings.charts.title}>
        {/* part26 R08 — the chart palette picker: exactly the two
            palettes the design canvas documents. Default = the canvas's
            paired sets (seven colors, light and dark differ — the
            chart/* primitive pairs); the opt-in = the classic
            five-color Okabe-Ito set (theme-independent, CVD-safe by
            design). The boolean maps to the store's legacy
            colorblindSafe flag: true = the classic set. */}
        <fieldset>
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">{t.settings.charts.paletteLegend}</legend>
          <div className="flex flex-wrap gap-1.5">
            <Radio
              name="settings-chart-palette"
              value="canvas"
              label={t.settings.charts.canvas}
              checked={!settings.charts.colorblindSafe}
              onChange={() => { void store.update({ charts: { colorblindSafe: false } }); }}
            />
            <Radio
              name="settings-chart-palette"
              value="okabe-ito"
              label={t.settings.charts.okabe}
              checked={settings.charts.colorblindSafe}
              onChange={() => { void store.update({ charts: { colorblindSafe: true } }); }}
            />
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {t.settings.charts.paletteNote}
          </p>
        </fieldset>
        <fieldset className="mt-1">
          <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">{t.settings.charts.exportLegend}</legend>
          <div className="flex flex-wrap gap-1.5">
            <Radio name="settings-export-format" value="png" label={t.settings.charts.png} checked={settings.charts.defaultExportFormat === "png"} onChange={() => { void store.update({ charts: { defaultExportFormat: "png" } }); }} />
            <Radio name="settings-export-format" value="svg" label={t.settings.charts.svg} checked={settings.charts.defaultExportFormat === "svg"} onChange={() => { void store.update({ charts: { defaultExportFormat: "svg" } }); }} />
          </div>
        </fieldset>
      </Section>

      <Section title={t.settings.execution.title}>
        {presetsView !== null ? (
          <fieldset className="mb-2" data-testid="execution-presets">
            <legend className="mb-1 text-xs text-[var(--color-muted-foreground)]">
              {t.settings.execution.presetLegend}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {presetsView.presets.map((preset) => (
                <Radio
                  key={preset.key}
                  name="settings-execution-preset"
                  value={preset.key}
                  label={preset.label}
                  checked={settings.execution.defaultParallelism === preset.n_jobs}
                  onChange={() => applyPreset(preset.key)}
                />
              ))}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
              {presetsView.recommendation.preset === "eco"
                ? t.settings.execution.recommendsLow
                : t.settings.execution.recommendsBalanced}
              {presetsView.snapshot.memory_bytes !== null
                ? fmt(
                    t.settings.execution.memoryVia,
                    `${(presetsView.snapshot.memory_bytes / (1 << 30)).toFixed(1)} GiB via ${presetsView.snapshot.memory_source}`,
                  )
                : t.settings.execution.memoryUnknown}
              {t.settings.execution.presetHint}
            </p>
          </fieldset>
        ) : presetsFailed ? (
          <p className="mb-1 text-[11px] text-[var(--color-muted-foreground)]">
            {t.settings.execution.presetsUnreachable}{t.settings.execution.standsAlone}
          </p>
        ) : null}
        <label className="flex items-center gap-2 py-1 text-xs text-[var(--color-foreground)]">
          {t.settings.execution.parallelism}
          <input
            key={settings.execution.defaultParallelism}
            type="number"
            min={-1}
            max={64}
            step={1}
            value={parallelismDraft}
            onChange={(event) => setParallelismDraft(event.target.value)}
            onBlur={() => commitNumber(parallelismDraft, (value) => { commit(() => store.update({ execution: { defaultParallelism: value } })); })}
            onKeyDown={(event) => onDraftKey(event, () => commitNumber(parallelismDraft, (value) => { commit(() => store.update({ execution: { defaultParallelism: value } })); }))}
            className="w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {t.settings.execution.parallelismHint}
        </p>
      </Section>

      <Section title={t.settings.notifications.title}>
        <Toggle
          label={t.settings.notifications.jobToasts}
          checked={settings.notifications.jobCompletionToasts}
          onChange={() => { void store.update({ notifications: { jobCompletionToasts: !settings.notifications.jobCompletionToasts } }); }}
        />
      </Section>

      <Section title={t.settings.monitor.title}>
        <label className="flex items-center gap-2 py-1 text-xs text-[var(--color-foreground)]">
          {t.settings.monitor.interval}
          <input
            key={settings.resourceMonitor.updateIntervalMs}
            type="number"
            min={250}
            max={60000}
            step={50}
            value={intervalDraft}
            onChange={(event) => setIntervalDraft(event.target.value)}
            onBlur={() => commitNumber(intervalDraft, (value) => { commit(() => store.update({ resourceMonitor: { updateIntervalMs: value } })); })}
            onKeyDown={(event) => onDraftKey(event, () => commitNumber(intervalDraft, (value) => { commit(() => store.update({ resourceMonitor: { updateIntervalMs: value } })); }))}
            className="w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <Toggle
          label={t.settings.monitor.showOnLaunch}
          checked={settings.resourceMonitor.visible}
          onChange={() => { void store.update({ resourceMonitor: { visible: !settings.resourceMonitor.visible } }); }}
        />
        {/* part27 Phase 17 (r657) — the user's own warning thresholds:
            empty means off (null); never a hardware claim. */}
        <label className="flex items-center gap-2 py-1 text-xs text-[var(--color-foreground)]">
          {t.settings.monitor.cpuThreshold}
          <input
            key={String(settings.resourceMonitor.cpuThresholdPercent)}
            type="number"
            min={1}
            max={100}
            className="w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            value={settings.resourceMonitor.cpuThresholdPercent ?? ""}
            onChange={(event) => {
              const raw = event.target.value;
              const parsed = raw === "" ? null : Number(raw);
              if (parsed === null || (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100)) {
                commit(() => store.update({ resourceMonitor: { cpuThresholdPercent: parsed } }));
              }
            }}
          />
        </label>
        <label className="flex items-center gap-2 py-1 text-xs text-[var(--color-foreground)]">
          {t.settings.monitor.memoryThreshold}
          <input
            key={String(settings.resourceMonitor.memoryThresholdPercent)}
            type="number"
            min={1}
            max={100}
            className="w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            value={settings.resourceMonitor.memoryThresholdPercent ?? ""}
            onChange={(event) => {
              const raw = event.target.value;
              const parsed = raw === "" ? null : Number(raw);
              if (parsed === null || (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100)) {
                commit(() => store.update({ resourceMonitor: { memoryThresholdPercent: parsed } }));
              }
            }}
          />
        </label>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {t.settings.monitor.hint}
        </p>
      </Section>

      <Section title={t.settings.diagnostics.title}>
        <Row label={t.settings.diagnostics.appVersion} value={APP_VERSION} />
        <Row
          label={t.settings.diagnostics.backendVersion}
          value={backend === null ? t.settings.diagnostics.backendNotConnected : `${backend.version} (${backend.source})`}
        />
        <Row label={t.settings.diagnostics.settingsStorage} value={t.settings.diagnostics.settingsStorageValue} />
        <Row label={t.settings.diagnostics.dataLocation} value={t.settings.diagnostics.dataLocationValue} />
        <Row label={t.settings.diagnostics.privacy} value={t.settings.diagnostics.privacyValue} />
      </Section>

      <Section title={t.settings.update.title}>
        <div className="flex items-center gap-2 py-1">
          <Button
            size="sm"
            variant="outline"
            disabled={updateBusy}
            aria-label={t.settings.update.checkButton}
            onClick={() => { void runUpdateCheck(); }}
          >
            {updateBusy ? t.settings.update.checking : t.settings.update.checkButton}
          </Button>
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            {t.settings.update.note}
          </span>
        </div>
        {updateResult !== null ? (
          <div role="status" className="mt-1 space-y-1 text-xs">
            <Row label={t.settings.update.currentVersion} value={APP_VERSION} />
            {updateResult.status === "unavailable" ? (
              <p className="text-[var(--color-muted-foreground)]">{t.settings.update.unavailable} ({updateResult.reason})</p>
            ) : updateResult.status === "invalid" ? (
              <p role="alert" className="text-[var(--color-muted-foreground)]">{t.settings.update.invalid} ({updateResult.reason})</p>
            ) : (
              <>
                <Row
                  label={t.settings.update.latestVersion}
                  value={`${updateResult.latestVersion}${updateResult.latestReleased === null ? "" : ` · ${t.settings.update.releasedOn} ${updateResult.latestReleased}`}`}
                />
                {updateResult.status === "up-to-date" ? (
                  <p className="text-[var(--color-muted-foreground)]">{t.settings.update.upToDate}</p>
                ) : (
                  <>
                    <p className="font-medium text-[var(--color-foreground)]">{t.settings.update.available}</p>
                    <ul className="list-disc space-y-0.5 ps-4">
                      {updateResult.downloads.map((download) => (
                        <li key={download.url} className="break-all">
                          <a className="underline" href={download.url} rel="noreferrer" target="_blank">
                            {download.label}
                          </a>{" "}
                          <span className="text-[var(--color-muted-foreground)]">
                            ({download.sizeBytes.toLocaleString()} B · sha256 {download.sha256.slice(0, 16)}…)
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p>
                      <a className="underline" href={updateResult.notesUrl ?? RELEASES_PAGE_URL} rel="noreferrer" target="_blank">
                        {t.settings.update.openRelease}
                      </a>
                    </p>
                  </>
                )}
              </>
            )}
          </div>
        ) : null}
      </Section>

      {errors.length > 0 ? (
        <div role="alert" className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-muted)] px-3 py-2 text-xs text-[var(--color-foreground)]">
          {errors.map(({ code, english }) => (
            <p key={`${code}:${english}`}>
              {localizeSettingError(code, english, t.settingsErrors, SETTINGS_VALIDATION_RANGES)}
            </p>
          ))}
        </div>
      ) : null}

      <div className="border-t border-[var(--color-border)] pt-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            store.reset();
            setErrors([]);
          }}
        >
          {t.settings.reset}
        </Button>
      </div>
    </div>
  );
}
