import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";
import {
  listTimeZones,
  normalizeZoneId,
  resolveTimeZone,
  type TimeZoneOption,
} from "@/lib/timezones";

interface TimezoneInputProps {
  id: string;
  /** The stored IANA id; the field itself never shows it. */
  value: string;
  locale: "en" | "ru";
  disabled?: boolean;
  invalid?: boolean;
  "aria-describedby"?: string;
  /** Zone committed by a pick, or by blur when the text resolves to one. */
  onChange: (zone: string) => void;
  /** Fires on the first keystroke so the form can drop its "saved" notice. */
  onEdit?: () => void;
}

function rankOption(option: TimeZoneOption, query: string): number | null {
  if (!query) return 0;

  const city = option.city.toLowerCase();
  const country = option.country.toLowerCase();
  const aliases = option.aliases.map((alias) => alias.toLowerCase());

  if (city.startsWith(query)) return 0;
  if (country.startsWith(query) || aliases.some((alias) => alias.startsWith(query))) return 1;
  if (city.includes(query)) return 2;
  if (country.includes(query) || aliases.some((alias) => alias.includes(query))) return 3;
  return null;
}

/**
 * Time-zone picker that speaks places. The field shows «Бишкек (UTC+06:00)»
 * while the form keeps `Asia/Bishkek`; typing a country narrows the list to
 * its cities, typing a city narrows it to that city, and the full IANA id
 * still works for anyone who knows it.
 */
export function TimezoneInput({
  id,
  value,
  locale,
  disabled,
  invalid,
  "aria-describedby": describedBy,
  onChange,
  onEdit,
}: TimezoneInputProps) {
  const options = useMemo(() => listTimeZones(locale), [locale]);
  const canonicalValue = normalizeZoneId(value);
  const current = options.find((option) => option.zone === canonicalValue);
  const label = current?.label ?? value;
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [text, setText] = useState(label);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [syncedValue, setSyncedValue] = useState(value);

  // Adopt an external value (fetch, reset) without clobbering a half-typed city.
  if (syncedValue !== value) {
    setSyncedValue(value);
    setSyncedValue(value);
    setText(options.find((option) => option.zone === normalizeZoneId(value))?.label ?? value);
  }

  const matches = useMemo(() => {
    if (!query.trim() && current) {
      // Opening the field puts the current zone first, the rest browsable below.
      return [current, ...options.filter((option) => option.zone !== current.zone)];
    }

    const ranked: Array<{ option: TimeZoneOption; rank: number }> = [];

    for (const option of options) {
      const rank = rankOption(option, query.trim().toLowerCase());
      if (rank !== null) ranked.push({ option, rank });
    }

    ranked.sort((a, b) => a.rank - b.rank);
    return ranked.map((entry) => entry.option);
  }, [current, options, query]);

  const choose = (option: TimeZoneOption) => {
    setText(option.label);
    setQuery("");
    setOpen(false);
    setHighlighted(0);
    if (option.zone !== canonicalValue) onChange(option.zone);
  };

  const closeAndCommit = () => {
    setOpen(false);
    setQuery("");

    const zone = resolveTimeZone(text, options);
    if (zone && zone !== canonicalValue) {
      onChange(zone);
      return;
    }

    // Typed text resolved nowhere: restore the zone the form still holds.
    setText(label);
  };

  const commitRef = useRef(closeAndCommit);
  useEffect(() => {
    commitRef.current = closeAndCommit;
  });

  // A click anywhere outside closes the list. Doing it on pointerdown instead
  // of blur keeps the list open while the scrollbar is being dragged.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) commitRef.current();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <Input
        id={id}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[highlighted] ? `${listId}-${highlighted}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        className="min-h-11"
        value={text}
        onFocus={(event) => {
          event.currentTarget.select();
          setQuery("");
          setOpen(true);
        }}
        onChange={(event) => {
          setText(event.target.value);
          setQuery(event.target.value);
          setOpen(true);
          setHighlighted(0);
          onEdit?.();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              return;
            }
            const step = event.key === "ArrowDown" ? 1 : -1;
            setHighlighted((index) => (index + step + matches.length) % Math.max(1, matches.length));
            return;
          }

          if (event.key === "Enter" && open && matches[highlighted]) {
            event.preventDefault();
            choose(matches[highlighted]);
            return;
          }

          if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            setQuery("");
            setText(label);
            return;
          }

          if (event.key === "Tab") {
            closeAndCommit();
          }
        }}
      />

      {open && matches.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-control border border-line bg-surface p-1 shadow-lg"
        >
          {matches.map((option, index) => (
            <li
              key={option.zone}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === highlighted}
              className={cn(
                "flex cursor-pointer items-baseline justify-between gap-3 rounded-[6px] px-2 py-1.5 text-ui",
                index === highlighted ? "bg-surface-muted text-content" : "text-content",
              )}
              onMouseDown={(event) => {
                // Keep focus so blur does not race the pick.
                event.preventDefault();
                choose(option);
              }}
              onMouseEnter={() => setHighlighted(index)}
            >
              <span className="min-w-0 truncate">
                <span className="text-muted">{option.country} · </span>
                {option.city}
              </span>
              <span className="shrink-0 text-micro text-muted tabular-nums">
                {option.offset}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
