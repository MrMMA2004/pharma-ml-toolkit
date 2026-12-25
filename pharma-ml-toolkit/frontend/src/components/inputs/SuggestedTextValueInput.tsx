/**
 * part25 Phase 11 item 66 — the text twin of part23's
 * SuggestedValueInput: the same editable combo-box contract, for
 * TEXT controls (prior names, objective-spec params, SMARTS — any
 * freeform string the science needs). Freeform entry is first-class
 * exactly as in the numeric twin: the input is the source of truth,
 * the suggestions never constrain it, and a chevron opens the
 * suggestion list where the caller can offer honest starting points.
 * Every field carries the §6.3 qualities that apply to text:
 *   display label · one-line explanation · default ("· default X"
 *   in the explanation line + the "(default)" badge in the list) ·
 *   suggested values · the caller's own validation mirrored as an
 *   honest frontend hint.
 *
 * The failure mode is honest, exactly like the numeric twin's: a
 * value the caller's `validate` rejects shows the caller's own
 * message in a role="alert" and sets aria-invalid — the raw text is
 * NEVER silently discarded (it stays in the field until the user
 * fixes it). Empty string is the honest empty (text has no null).
 * Text has no step, so the arrow keys never nudge — they keep the
 * caret's own meaning; Escape closes the open list. `maxLength` is
 * the native attribute: a UI-only guard the caller must justify —
 * never a silent backend rule.
 */

import { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface SuggestedTextValueInputProps {
  /** The display label (a noun phrase, sentence case). */
  readonly label: string;
  /** One-line scientific explanation: what it does / why it matters. */
  readonly explanation: string;
  /** The current value; empty string is the honest empty (never null). */
  readonly value: string;
  /** Change callback; propagates the raw text on every keystroke. */
  readonly onChange: (value: string) => void;
  /** Suggested starting values (each offered honestly by the caller). */
  readonly suggestions: readonly string[];
  /** The default, surfaced in the explanation line ("· default X"). */
  readonly defaultValue?: string;
  /** The native placeholder (the caller's own example, where one exists). */
  readonly placeholder?: string;
  /** The native maxLength attribute — a UI-only guard the caller justifies. */
  readonly maxLength?: number;
  /**
   * The caller's own validation: the human error message when
   * invalid, null when valid. Called on every change with the raw
   * current value; the message renders in the alert verbatim.
   */
  readonly validate?: (value: string) => string | null;
  readonly disabled?: boolean;
}

export function SuggestedTextValueInput(props: SuggestedTextValueInputProps) {
  const {
    label,
    explanation,
    value,
    onChange,
    suggestions,
    defaultValue,
    placeholder,
    maxLength,
    validate,
    disabled = false,
  } = props;

  const inputId = useId();
  const [open, setOpen] = useState(false);

  const defaultText =
    defaultValue !== undefined ? ` · default ${defaultValue}` : "";

  const invalid = useMemo(
    () => (validate === undefined ? null : validate(value)),
    [validate, value],
  );

  return (
    <div className="suggested-text-value-input">
      <label
        className="block text-xs font-medium text-[var(--color-foreground)]"
        htmlFor={inputId}
      >
        {label}
      </label>
      <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {explanation}
        {defaultText}
      </p>
      <div className="relative mt-1 flex items-center">
        <input
          id={inputId}
          type="text"
          className="h-8 w-full rounded-md border border-[var(--color-input)] bg-[var(--color-card)] px-2 pr-8 text-sm text-[var(--color-foreground)] disabled:opacity-50"
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          aria-invalid={invalid !== null ? true : undefined}
          aria-describedby={invalid !== null ? `${inputId}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Escape closes the open list. The arrow keys never
            // nudge — text has no step, so they keep the caret's
            // own meaning (the numeric twin's step is not mirrored).
            if (e.key === "Escape" && open) {
              setOpen(false);
            }
          }}
        />
        <button
          type="button"
          className="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus:outline-none"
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
                key={s}
                type="button"
                role="option"
                aria-selected={value === s}
                className="block w-full px-3 py-1.5 text-left text-sm text-[var(--color-foreground)] hover:bg-[var(--color-accent)]"
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
              >
                {s}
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
          id={`${inputId}-error`}
          role="alert"
          className="mt-1 text-[11px] font-medium text-[var(--color-destructive)]"
        >
          {invalid}
        </p>
      ) : null}
    </div>
  );
}
