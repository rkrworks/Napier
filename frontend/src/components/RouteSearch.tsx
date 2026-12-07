"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeftRight, Calendar, Loader2, MapPin, Search } from "lucide-react";
import { fetchAirports, STATIC_AIRPORTS, type AirportItem } from "@/lib/api";
import { isoDate } from "@/lib/format";

interface RouteSearchProps {
  origin: string;
  destination: string;
  departureDate: string;
  loading?: boolean;
  onSearch: (origin: string, destination: string, date: string) => void;
}

const FREQUENT_CORRIDORS = [
  { origin: "DEL", destination: "BOM", label: "DEL-BOM" },
  { origin: "BLR", destination: "DEL", label: "BLR-DEL" },
  { origin: "HYD", destination: "BLR", label: "HYD-BLR" },
  { origin: "BOM", destination: "GOI", label: "BOM-GOI" },
  { origin: "MAA", destination: "DEL", label: "MAA-DEL" },
];

const IATA_RE = /^[A-Z]{3}$/;

interface AirportComboboxProps {
  id: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
  placeholder: string;
  errorId: string;
  hasError: boolean;
}

function AirportCombobox({
  id,
  label,
  value,
  onChange,
  placeholder,
  errorId,
  hasError,
}: AirportComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<AirportItem[]>(STATIC_AIRPORTS.slice(0, 8));
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const query = value.trim();
    fetchAirports(query).then((items) => {
      if (active) {
        setSuggestions(items);
        setActiveIndex(items.length > 0 ? 0 : -1);
      }
    });
    return () => {
      active = false;
    };
  }, [value, isOpen]);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  const selectAirport = (item: AirportItem) => {
    const code = item.iata.toUpperCase();
    onChange(code);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const cityLabel = STATIC_AIRPORTS.find((a) => a.iata === value)?.city ?? "";
  const activeOptionId =
    isOpen && activeIndex >= 0 && suggestions[activeIndex]
      ? `${listboxId}-opt-${suggestions[activeIndex].iata}`
      : undefined;

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block type-12 font-semibold uppercase tracking-wider mb-1.5"
        style={{ color: "var(--text-muted)" }}
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <MapPin
          className="pointer-events-none absolute left-3 h-4 w-4"
          style={{ color: "var(--accent)" }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const upper = e.target.value.toUpperCase().trimStart();
            setIsOpen(true);
            onChange(upper);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!isOpen) {
                setIsOpen(true);
                return;
              }
              setActiveIndex((prev) =>
                suggestions.length === 0 ? -1 : (prev + 1) % suggestions.length
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!isOpen) {
                setIsOpen(true);
                return;
              }
              setActiveIndex((prev) =>
                suggestions.length === 0
                  ? -1
                  : (prev - 1 + suggestions.length) % suggestions.length
              );
            } else if (e.key === "Home" && isOpen && suggestions.length > 0) {
              e.preventDefault();
              setActiveIndex(0);
            } else if (e.key === "End" && isOpen && suggestions.length > 0) {
              e.preventDefault();
              setActiveIndex(suggestions.length - 1);
            } else if (e.key === "Enter" && isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
              e.preventDefault();
              selectAirport(suggestions[activeIndex]);
            } else if (e.key === "Escape") {
              setIsOpen(false);
              setActiveIndex(-1);
            }
          }}
          className="napier-input font-mono-data font-semibold pl-9 pr-20"
        />
        {cityLabel ? (
          <span
            className="pointer-events-none absolute right-3 type-12 truncate max-w-[84px]"
            style={{ color: "var(--text-muted)" }}
          >
            {cityLabel}
          </span>
        ) : null}
      </div>

      {isOpen ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="surface-card absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto p-1"
        >
          {suggestions.length === 0 ? (
            <li
              className="px-3 py-2 type-12"
              style={{ color: "var(--text-muted)" }}
              role="option"
              aria-selected={false}
              aria-disabled="true"
            >
              No matching airports. Enter a 3-letter IATA code.
            </li>
          ) : (
            suggestions.map((item, idx) => {
              const selected = item.iata === value;
              const active = idx === activeIndex;
              return (
                <li
                  key={item.iata}
                  id={`${listboxId}-opt-${item.iata}`}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectAirport(item);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-lg px-3 py-2"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
                    color: "var(--text-primary)",
                  }}
                >
                  <div className="min-w-0 pr-2">
                    <p className="type-14 font-semibold truncate">{item.city}</p>
                    <p className="type-12 truncate" style={{ color: "var(--text-muted)" }}>
                      {item.name}
                    </p>
                  </div>
                  <span className="font-mono-data type-14 font-semibold" style={{ color: "var(--accent)" }}>
                    {item.iata}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}

export default function RouteSearch({
  origin,
  destination,
  departureDate,
  loading = false,
  onSearch,
}: RouteSearchProps) {
  const [prevProps, setPrevProps] = useState({ origin, destination, departureDate });
  const [draftOrigin, setDraftOrigin] = useState(origin.toUpperCase());
  const [draftDest, setDraftDest] = useState(destination.toUpperCase());
  const [draftDate, setDraftDate] = useState(departureDate);
  const [validationError, setValidationError] = useState<string | null>(null);

  if (
    origin !== prevProps.origin ||
    destination !== prevProps.destination ||
    departureDate !== prevProps.departureDate
  ) {
    setPrevProps({ origin, destination, departureDate });
    setDraftOrigin(origin.toUpperCase());
    setDraftDest(destination.toUpperCase());
    setDraftDate(departureDate);
  }

  const originId = useId();
  const destId = useId();
  const dateId = useId();
  const errorId = useId();

  const validateAndSubmit = (o: string, d: string, dt: string) => {
    const cleanO = o.trim().toUpperCase();
    const cleanD = d.trim().toUpperCase();
    const today = isoDate(0);

    if (!IATA_RE.test(cleanO)) {
      setValidationError("Origin must be a valid 3-letter IATA code (e.g. DEL).");
      return;
    }
    if (!IATA_RE.test(cleanD)) {
      setValidationError("Destination must be a valid 3-letter IATA code (e.g. BOM).");
      return;
    }
    if (cleanO === cleanD) {
      setValidationError("Origin and destination airports must differ.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || dt < today) {
      setValidationError("Departure date must be today or a future date (YYYY-MM-DD).");
      return;
    }

    setValidationError(null);
    onSearch(cleanO, cleanD, dt);
  };

  const handleSwap = () => {
    setDraftOrigin(draftDest);
    setDraftDest(draftOrigin);
    setValidationError(null);
  };

  return (
    <section
      aria-labelledby="route-search-heading"
      className="surface-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 id="route-search-heading" className="type-20 font-semibold" style={{ color: "var(--text-primary)" }}>
            Query Live Route Telemetry
          </h2>
          <p className="type-14" style={{ color: "var(--text-muted)" }}>
            One-way fares aligned with Google Flights India (POS gl=in, INR)
          </p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          validateAndSubmit(draftOrigin, draftDest, draftDate);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <AirportCombobox
              id={originId}
              label="Origin Airport"
              value={draftOrigin}
              onChange={(val) => {
                setDraftOrigin(val);
                setValidationError(null);
              }}
              placeholder="DEL or Delhi"
              errorId={errorId}
              hasError={Boolean(validationError)}
            />
          </div>

          <div className="flex justify-center md:col-span-1">
            <button
              type="button"
              onClick={handleSwap}
              disabled={loading}
              aria-label="Swap origin and destination airports"
              title="Swap origin and destination"
              className="interactive-icon-btn w-full md:w-11"
            >
              <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="md:col-span-4">
            <AirportCombobox
              id={destId}
              label="Destination Airport"
              value={draftDest}
              onChange={(val) => {
                setDraftDest(val);
                setValidationError(null);
              }}
              placeholder="BOM or Mumbai"
              errorId={errorId}
              hasError={Boolean(validationError)}
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor={dateId}
              className="block type-12 font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: "var(--text-muted)" }}
            >
              Departure Date
            </label>
            <div className="relative flex items-center">
              <Calendar
                className="pointer-events-none absolute left-3 h-4 w-4"
                style={{ color: "var(--text-muted)" }}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                id={dateId}
                type="date"
                value={draftDate}
                min={isoDate(0)}
                onChange={(e) => {
                  setDraftDate(e.target.value);
                  setValidationError(null);
                }}
                aria-invalid={Boolean(validationError)}
                aria-describedby={validationError ? errorId : undefined}
                className="napier-input font-mono-data font-medium pl-9"
              />
            </div>
          </div>

          <div className="md:col-span-1">
            <button
              type="submit"
              disabled={loading}
              aria-label="Search live fares"
              className="primary-action-btn w-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="md:sr-only">Search Fares</span>
            </button>
          </div>
        </div>

        {validationError ? (
          <p
            id={errorId}
            role="alert"
            className="type-14 font-medium rounded-lg px-3 py-2"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
              border: "1px solid var(--danger)",
            }}
          >
            {validationError}
          </p>
        ) : null}

        <div
          className="flex flex-wrap items-center gap-2 pt-3"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <span className="type-12 font-semibold uppercase tracking-wider mr-1" style={{ color: "var(--text-muted)" }}>
            Frequent Corridors
          </span>
          {FREQUENT_CORRIDORS.map((corridor) => {
            const isSelected =
              origin.toUpperCase() === corridor.origin &&
              destination.toUpperCase() === corridor.destination;
            return (
              <button
                key={corridor.label}
                type="button"
                disabled={loading}
                onClick={() => {
                  setDraftOrigin(corridor.origin);
                  setDraftDest(corridor.destination);
                  validateAndSubmit(corridor.origin, corridor.destination, draftDate);
                }}
                className="napier-transition min-h-[44px] rounded-lg px-3 py-1.5 font-mono-data type-12 font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: isSelected ? "var(--accent-soft)" : "var(--surface-raised)",
                  color: isSelected ? "var(--accent)" : "var(--text-primary)",
                  border: `1px solid ${isSelected ? "var(--accent)" : "var(--border)"}`,
                }}
              >
                {corridor.label}
              </button>
            );
          })}
        </div>
      </form>
    </section>
  );
}
