/**
 * part26 R16 — the capability-aware device selector.
 *
 * The canonical CPU/GPU control: it renders exactly the option list a
 * MEASURED capability report produced (see
 * `services/system/compute.ts` — `dlDeviceOptions` / the
 * `GET /api/v1/system/compute-devices` lane), so a CUDA-less host
 * shows no cuda option at all, never a fake GPU selector. The
 * §6.3/§6.4 input contract rides like `SuggestedValueInput`'s:
 * display label · short explanation · the honest measured note under
 * the control.
 *
 * The failure modes are honest by construction:
 *   * an option the caller marks unavailable renders disabled with
 *     its own reason line (defensive — the report-driven builders
 *     never emit one);
 *   * a current value the report does not offer is surfaced as an
 *     alert, never silently swapped;
 *   * while the report is pending (or failed to fetch) the caller
 *     passes the `unmeasuredDlDeviceOptions` fallback — auto and cpu
 *     only; `cuda` is never offered unverified.
 */

import { useId } from "react";

export interface DeviceSelectorProps {
  /** The display label (a noun phrase, sentence case). */
  readonly label: string;
  /** One-line explanation: what the control sends / why it matters. */
  readonly explanation: string;
  /** The currently selected token (e.g. "auto"). */
  readonly value: string;
  /** Change callback — fires ONLY for available options. */
  readonly onChange: (value: string) => void;
  /** The measured option list (never fabricated by this component). */
  readonly options: readonly DeviceOptionValue[];
  /** The measured explanatory line under the control (report's own words). */
  readonly note?: string | null;
  /** The line shown while the capability report is still loading. */
  readonly pendingNote?: string | null;
  readonly disabled?: boolean;
}

/** The option shape the selector renders (see `DeviceOption` in
 * `services/system/compute.ts` — re-declared here so the component
 * stays reusable without importing the service layer). */
export interface DeviceOptionValue {
  readonly value: string;
  readonly label: string;
  readonly available: boolean;
  readonly reason: string | null;
}

export function DeviceSelector(props: DeviceSelectorProps) {
  const {
    label,
    explanation,
    value,
    onChange,
    options,
    note,
    pendingNote,
    disabled = false,
  } = props;

  const selectId = useId();

  const selected = options.find((option) => option.value === value);
  // a current value the measured report does not offer — absent from
  // the option list entirely, or present but measured unavailable — is
  // surfaced as the honest alert below, never silently swapped
  const selectionOffered = selected !== undefined && selected.available;
  const selectionReason = selected !== undefined ? selected.reason : null;
  const selectionFallback =
    options.length === 0
      ? "no device option is measured on this host — the value is never silently swapped."
      : "pick one of the offered options; the value is never silently swapped.";
  const unavailable = options.filter((option) => !option.available);

  return (
    <div className="device-selector">
      <label
        className="block text-xs font-medium text-[var(--color-foreground)]"
        htmlFor={selectId}
      >
        {label}
      </label>
      <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {explanation}
      </p>
      <select
        id={selectId}
        aria-label={label}
        value={value}
        disabled={disabled || options.length === 0}
        onChange={(event) => {
          const next = event.target.value;
          const option = options.find((entry) => entry.value === next);
          // an unavailable option is REJECTED here, never propagated —
          // the honest option list is the only selectable surface
          if (option !== undefined && option.available) {
            onChange(next);
          }
        }}
        className="mt-1 h-8 w-56 max-w-full rounded-md border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-sm text-[var(--color-foreground)] disabled:opacity-50"
      >
        {options.length === 0 ? (
          <option value="">
            no device option measured
          </option>
        ) : null}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={!option.available}
          >
            {option.available
              ? option.label
              : `${option.label} — unavailable`}
          </option>
        ))}
      </select>
      {unavailable.length > 0 ? (
        <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {unavailable
            .map(
              (option) =>
                `${option.label}: ${
                  option.reason ?? "not measured as available on this host"
                }`,
            )
            .join(" · ")}
        </p>
      ) : null}
      {!selectionOffered ? (
        <p
          role="alert"
          className="mt-1 text-[11px] font-medium text-[var(--color-destructive)]"
        >
          The current selection {value} is not offered by the measured
          capability report —{" "}
          {selectionReason ?? selectionFallback}
        </p>
      ) : null}
      {note !== null && note !== undefined && note !== "" ? (
        <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {note}
        </p>
      ) : null}
      {pendingNote !== null && pendingNote !== undefined ? (
        <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {pendingNote}
        </p>
      ) : null}
    </div>
  );
}
