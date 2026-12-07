"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/components/providers";
import { IconClose } from "@/components/ui/icons";

export interface AirportOption {
  code: string;
  name: string;
  city: string;
  cityAr: string | null;
  country: string;
  countryName: { ar: string; en: string };
}

const cache = new Map<string, AirportOption[]>();

async function lookup(q: string): Promise<AirportOption[]> {
  const key = q.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const res = await fetch(`/api/v1/airports?q=${encodeURIComponent(q)}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { results: AirportOption[] };
  cache.set(key, data.results);
  return data.results;
}

export function airportOptionLabel(a: AirportOption, locale: "ar" | "en") {
  const city = locale === "ar" ? (a.cityAr ?? a.city) : a.city;
  return `${city || a.name} (${a.code})`;
}

/**
 * Accessible multi-select airport combobox (WAI-ARIA 1.2 combobox + listbox pattern).
 * Selected airports render as removable chips.
 */
export function AirportInput({
  label,
  placeholder,
  value,
  onChange,
  max = 6,
  required,
  invalid,
}: {
  label: string;
  placeholder: string;
  value: string[];
  onChange: (codes: string[]) => void;
  max?: number;
  required?: boolean;
  invalid?: boolean;
}) {
  const { locale, t } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<AirportOption[]>([]);
  const [active, setActive] = useState(0);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  // Resolve labels for codes set from the URL.
  useEffect(() => {
    const missing = value.filter((c) => !labels[c]);
    if (!missing.length) return;
    let alive = true;
    Promise.all(missing.map((c) => lookup(c).then((r) => r.find((a) => a.code === c)))).then((found) => {
      if (!alive) return;
      setLabels((prev) => {
        const next = { ...prev };
        found.forEach((a, i) => (next[missing[i]!] = a ? airportOptionLabel(a, locale) : missing[i]!));
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [value, labels, locale]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const h = setTimeout(() => {
      lookup(text).then((r) => {
        if (!alive) return;
        setOptions(r.filter((a) => !value.includes(a.code)));
        setActive(0);
      });
    }, 150);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [text, open, value]);

  const choose = (a: AirportOption) => {
    if (value.length >= max) return;
    setLabels((p) => ({ ...p, [a.code]: airportOptionLabel(a, locale) }));
    onChange([...value, a.code]);
    setText("");
    setOpen(false);
    inputRef.current?.focus();
  };

  const listId = `${id}-list`;
  return (
    <div className="relative">
      <label className="label" htmlFor={`${id}-input`}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      <div
        className={`input flex flex-wrap items-center gap-1.5 !rounded-3xl !py-1.5 ${invalid ? "!border-[var(--color-danger)]" : ""}`}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((code) => (
          <span key={code} className="badge surface-2 !text-sm !font-medium">
            {labels[code] ?? code}
            <button
              type="button"
              className="-me-1 grid h-6 w-6 place-items-center rounded-full hover:bg-[var(--border)]"
              aria-label={`${t.search.removeAirport} ${labels[code] ?? code}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((c) => c !== code));
              }}
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {value.length < max && (
          <input
            ref={inputRef}
            id={`${id}-input`}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={invalid || undefined}
            aria-activedescendant={open && options[active] ? `${id}-opt-${options[active].code}` : undefined}
            className="min-w-[8rem] flex-1 bg-transparent py-1.5 outline-none"
            placeholder={value.length ? t.search.addAirport : placeholder}
            value={text}
            autoComplete="off"
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(a + 1, options.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && open && options[active]) {
                e.preventDefault();
                choose(options[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
              } else if (e.key === "Backspace" && !text && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
          />
        )}
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="card absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto p-1"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted" role="option" aria-selected={false} aria-disabled="true">
              {t.search.noMatch}
            </li>
          ) : (
            options.map((a, i) => (
              <li
                key={a.code}
                id={`${id}-opt-${a.code}`}
                role="option"
                aria-selected={i === active}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${i === active ? "surface-2" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(a)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{locale === "ar" ? (a.cityAr ?? a.city) : a.city || a.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {a.name} · {a.countryName[locale]}
                  </span>
                </span>
                <span className="badge surface-2 font-mono" dir="ltr">
                  {a.code}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
