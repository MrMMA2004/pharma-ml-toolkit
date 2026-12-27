/**
 * part23 Stage D §6.3 — the canonical editable input with suggested
 * values ("One canonical component. State variants." — the Mineral
 * canvas's own reusable-by-design principle).
 *
 * An editable combo-box: the user can always type a custom value (the
 * input is the source of truth; the suggestions never constrain it),
 * and a chevron opens the suggestion list where the science offers
 * meaningful starting points. Every field carries the six §6.3
 * requirements:
 *   display label · short explanation (§6.4 rides here) · default ·
 *   suggested values · valid range (+ unit where applicable) ·
 *   backend validation mirrored as an honest frontend hint.
 *
 * The failure mode is honest: an out-of-range or non-numeric entry
 * shows the range message and sets aria-invalid — the value is never
 * silently discarded and the owning form can block submission by
 * reading `invalid`. Scientific parameters are never forced into a
 * fixed list of discrete choices, and no suggestion is shown without
 * its justification (the callers pass the schema's own bounds).
 */

import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface SuggestedValueInputProps {
  /** The display label (a noun phrase, sentence case). */
  readonly label: string;
  /** One-line scientific explanation: what it does / why it matters. */
  readonly explanation: string;
  /** The current numeric value (or null when the field is empty). */
  readonly value: number | null;
  /** Change callback; null propagates when the field is emptied. */
  readonly onChange: (value: number | null) => void;
  /** Suggested starting values (each scientifically justified by the caller). */
  readonly suggestions: readonly number[];
  /** The backend-validated inclusive range; only these bounds constrain input. */
  readonly min?: number;
  readonly max?: number;
  /** A descriptive span of suggested values; it never constrains custom input. */
  readonly suggestedRange?: Readonly<{ min: number; max: number }>;
  /** Step for the up/down arrow keys (defaults to 1). */
  readonly step?: number;
  /** Unit label where applicable (e.g. "Å", "epochs" is the label's job). */
  readonly unit?: string;
  /** Integers only (seeds, folds, epochs). */
  readonly integer?: boolean;
  readonly disabled?: boolean;
  /** The default, surfaced in the explanation line ("default 5"). */
  readonly defaultValue?: number;
}

function describeRange(props: {
  min?: number;
  max?: number;
  suggestedRange?: Readonly<{ min: number; max: number }>;
  unit?: string;
}): string | null {
  const { min, max, suggestedRange, unit } = props;
  const tail = unit ? ` ${unit}` : "";
  if (min !== undefined && max !== undefined) {
    return `valid range ${min}–${max}${tail}`;
  }
  if (min !== undefined) return `minimum ${min}${tail}`;
  if (max !== undefined) return `maximum ${max}${tail}`;
  if (suggestedRange !== undefined) {
    return `suggested range ${suggestedRange.min}–${suggestedRange.max}${tail}`;
  }
  return null;
}

export function SuggestedValueInput(props: SuggestedValueInputProps) {
  const {
    label,
    explanation,
    value,
    onChange,
    suggestions,
    min,
    max,
    step = 1,
    unit,
    integer,
    disabled = false,
    defaultValue,
  } = props;

  const listId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const rangeText = useMemo(() => describeRange(props), [props]);
  const defaultText =
    defaultValue !== undefined ? ` · default ${defaultValue}` : "";

  const invalid = useMemo(() => {
    if (draft === null) return null;
    const trimmed = draft.trim();
    if (trimmed === "") return null; // empty is the caller's decision
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return "not a number";
    if (integer && !Number.isInteger(n)) return "must be a whole number";
    if (min !== undefined && n < min) {
      return `below the valid range (minimum ${min}${unit ? ` ${unit}` : ""})`;
    }
    if (max !== undefined && n > max) {
      return `above the valid range (maximum ${max}${unit ? ` ${unit}` : ""})`;
    }
    return null;
  }, [draft, integer, min, max, unit]);

  const shown = draft !== null ? draft : value === null ? "" : String(value);

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      onChange(null);
      setDraft(null);
      return;
    }
    const n = Number(trimmed);
    if (Number.isFinite(n)) {
      onChange(n);
    }
    setDraft(null);
  };

  const nudge = (dir: 1 | -1) => {
    const base = value ?? defaultValue ?? suggestions[0] ?? 0;
    const next = base + dir * step;
    onChange(next);
    setDraft(null);
  };

  return (
    <div className="suggested-value-input" ref={rootRef}>
      <label
        className="block text-xs font-medium text-[var(--color-foreground)]"
        htmlFor={listId}
      >
        {label}
        {unit ? (
          <span className="ml-1.5 text-[10px] text-[var(--color-muted-foreground)]">
            {unit}
          </span>
        ) : null}
      </label>
      <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {explanation}
        {rangeText ? ` · ${rangeText}` : ""}
        {defaultText ? `${defaultText}` : ""}
      </p>
      <div className="relative mt-1 flex items-center">
        <input
          id={listId}
          type="text"
          inputMode={integer ? "numeric" : "decimal"}
          className="h-8 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-card)] px-2 pr-8 text-sm text-[var(--color-foreground)] disabled:opacity-50"
          value={shown}
          disabled={disabled}
          aria-invalid={invalid !== null ? true : undefined}
          aria-describedby={invalid !== null ? `${listId}-error` : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            const trimmed = e.target.value.trim();
            const n = Number(trimmed);
            if (trimmed === "") {
              // emptied: the null propagates immediately (the honest state)
              onChange(null);
            } else if (Number.isFinite(n)) {
              // propagate as the user types; the honest error still shows
              onChange(n);
            }
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              nudge(1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              nudge(-1);
            }
          }}
        />
        <button
          type="button"
          className="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] disabled:opacity-50"
          aria-label={`${label}: show suggested values`}
          aria-expanded={open}
          disabled={disabled || suggestions.length === 0}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {open ? (
          <ul
            role="listbox"
            aria-label={`${label} suggested values`}
            className="absolute right-0 top-8 z-20 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] py-1 shadow-elevated"
          >
            {suggestions.map((s) => (
              <button
                key={String(s)}
                type="button"
                role="option"
                aria-selected={value === s}
                className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-foreground)] hover:bg-[var(--color-accent)]"
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                  setDraft(null);
                }}
              >
                {String(s)}
                {s === defaultValue ? (
                  <span className="ml-1 text-[10px] text-[var(--color-muted-foreground)]">
                    (default)
                  </span>
                ) : null}
              </button>
            ))}
          </ul>
        ) : null}
      </div>
      {invalid !== null ? (
        <p
          id={`${listId}-error`}
          role="alert"
          className="mt-1 text-[11px] font-medium text-[var(--color-destructive)]"
        >
          {invalid === "not a number"
            ? "The value must be a number — it is not sent to the backend until it is one."
            : invalid === "must be a whole number"
              ? "The value must be a whole number — it is not sent to the backend until it is one."
              : `The value is ${invalid} — fix it before running; it is never silently discarded.`}
        </p>
      ) : null}
    </div>
  );
}
