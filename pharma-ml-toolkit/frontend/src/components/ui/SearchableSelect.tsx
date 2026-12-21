import { useMemo, useState } from "react";

export interface SearchableSelectOption {
  readonly value: string;
  readonly label?: string;
}

export interface SearchableSelectProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly SearchableSelectOption[];
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly className?: string;
}

/**
 * A select with a search box above it — for long option lists such as
 * descriptor property columns, where scrolling through 200+ entries is
 * slow. The current value stays selectable even when the filter hides it.
 */
export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  className = "w-56",
}: SearchableSelectProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (needle === "") {
      return [...options];
    }
    return options.filter((option) =>
      (option.label ?? option.value).toLowerCase().includes(needle),
    );
  }, [options, needle]);
  const visible =
    value !== "" && !filtered.some((option) => option.value === value)
      ? [{ value, label: value }, ...filtered]
      : filtered;

  return (
    <div className="flex flex-col gap-1 text-xs">
      <span>{label}</span>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder ?? `Search ${label}`}
        aria-label={`Search ${label}`}
        className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
      />
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className={`${className} rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm`}
      >
        {visible.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label ?? option.value}
          </option>
        ))}
      </select>
      <span className="text-[11px] text-[var(--color-muted-foreground)]">
        {visible.length} of {options.length} shown
      </span>
    </div>
  );
}
