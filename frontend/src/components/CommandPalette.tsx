"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, Compass, Moon, Plane, Search, Sparkles, Sun, Upload, X } from "lucide-react";
import { STATIC_AIRPORTS } from "@/lib/api";
import type { WatchedRouteRow } from "@/lib/supabase/database.types";
import type { AppSection } from "@/lib/shareUrl";
import { useIsDark } from "@/lib/theme";

export interface PaletteItem {
  id: string;
  category: "Navigation" | "Corridor" | "Watchlist" | "Airport" | "Action";
  title: string;
  subtitle: string;
  keywords: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  watchedRoutes: WatchedRouteRow[];
  onNavigate: (section: AppSection) => void;
  onSelectRoute: (origin: string, destination: string, date?: string) => void;
  onToggleTheme: () => void;
  onOpenAssistant: () => void;
  onOpenImportExport: () => void;
  onOpenSettings?: () => void;
}

function fuzzyMatch(query: string, text: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = text.toLowerCase();
  if (hay.includes(q)) return true;
  let qi = 0;
  for (let i = 0; i < hay.length && qi < q.length; i += 1) {
    if (hay[i] === q[qi]) qi += 1;
  }
  return qi === q.length;
}

export default function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return <CommandPaletteDialog {...props} />;
}

function CommandPaletteDialog({
  onClose,
  watchedRoutes,
  onNavigate,
  onSelectRoute,
  onToggleTheme,
  onOpenAssistant,
  onOpenImportExport,
  onOpenSettings,
}: CommandPaletteProps) {
  const isDark = useIsDark();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const listboxId = useId();

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    const navItems: PaletteItem[] = [
      {
        id: "nav-overview",
        category: "Navigation",
        title: "Overview & Telemetry KPIs",
        subtitle: "Lowest live fare, carrier count, Jevons spot ratio",
        keywords: "overview telemetry kpi metrics",
        onSelect: () => onNavigate("overview"),
      },
      {
        id: "nav-carriers",
        category: "Navigation",
        title: "Live Carrier Quotes & Spread",
        subtitle: "Airline quotes and dispersion bar chart",
        keywords: "carriers airlines quotes spread chart",
        onSelect: () => onNavigate("carriers"),
      },
      {
        id: "nav-forecast",
        category: "Navigation",
        title: "Holiday Demand Forecast",
        subtitle: "1h, 24h, and 7d demand projections",
        keywords: "forecast holiday demand prediction",
        onSelect: () => onNavigate("forecast"),
      },
      {
        id: "nav-trends",
        category: "Navigation",
        title: "Archived Jevons Index & Lead Time",
        subtitle: "Historical series and lead-time curve from airfare_index_metrics",
        keywords: "trends history jevons lead time archive",
        onSelect: () => onNavigate("trends"),
      },
      {
        id: "nav-compare",
        category: "Navigation",
        title: "Compare Corridors Side by Side",
        subtitle: "Benchmark 2 to 3 routes simultaneously",
        keywords: "compare corridors side by side",
        onSelect: () => onNavigate("compare"),
      },
      {
        id: "nav-watchlist",
        category: "Navigation",
        title: "Watched Corridors & Activity",
        subtitle: "Target prices, offline drafts, and audit timeline",
        keywords: "watchlist saved routes target price activity",
        onSelect: () => onNavigate("watchlist"),
      },
    ];

    const watchItems: PaletteItem[] = watchedRoutes.map((r) => ({
      id: `watch-${r.id}`,
      category: "Watchlist",
      title: `${r.origin}-${r.destination} (${r.departure_date})`,
      subtitle: r.target_price ? `Target ₹${r.target_price.toLocaleString("en-IN")}` : r.notes || "Watched corridor",
      keywords: `${r.origin} ${r.destination} ${r.departure_date} ${r.notes} watchlist`,
      onSelect: () => onSelectRoute(r.origin, r.destination, r.departure_date),
    }));

    const corridors: PaletteItem[] = [
      ["DEL", "BOM", "Delhi to Mumbai"],
      ["BLR", "DEL", "Bengaluru to Delhi"],
      ["HYD", "BLR", "Hyderabad to Bengaluru"],
      ["BOM", "GOI", "Mumbai to Goa"],
      ["MAA", "DEL", "Chennai to Delhi"],
    ].map(([o, d, label]) => ({
      id: `corridor-${o}-${d}`,
      category: "Corridor",
      title: `${o}-${d}`,
      subtitle: label,
      keywords: `${o} ${d} ${label} route corridor`,
      onSelect: () => onSelectRoute(o, d),
    }));

    const airportItems: PaletteItem[] = STATIC_AIRPORTS.map((a) => ({
      id: `airport-${a.iata}`,
      category: "Airport",
      title: `${a.city} (${a.iata})`,
      subtitle: a.name,
      keywords: `${a.iata} ${a.city} ${a.name}`,
      onSelect: () => onSelectRoute(a.iata, a.iata === "DEL" ? "BOM" : "DEL"),
    }));

    const actions: PaletteItem[] = [
      {
        id: "act-theme",
        category: "Action",
        title: isDark ? "Switch to Light Theme" : "Switch to Dark Theme",
        subtitle: "Toggle UI appearance",
        keywords: "theme dark light toggle appearance",
        onSelect: onToggleTheme,
      },
      {
        id: "act-copilot",
        category: "Action",
        title: "Open NAPIER AI Copilot",
        subtitle: "Ask fare timing or holiday surge questions",
        keywords: "ai copilot assistant chat",
        onSelect: onOpenAssistant,
      },
      {
        id: "act-import-export",
        category: "Action",
        title: "Import or Export Watchlist (CSV / JSON)",
        subtitle: "Validate, preview diff, or download watched routes",
        keywords: "import export csv json backup",
        onSelect: onOpenImportExport,
      },
      ...(onOpenSettings
        ? [
            {
              id: "act-settings",
              category: "Action" as const,
              title: "Configure Backend & Supabase Endpoints",
              subtitle: "Connect Render FastAPI backend or Supabase overrides",
              keywords: "api backend supabase url settings connect",
              onSelect: onOpenSettings,
            },
          ]
        : []),
    ];

    return [...watchItems, ...navItems, ...corridors, ...actions, ...airportItems];
  }, [watchedRoutes, isDark, onNavigate, onSelectRoute, onToggleTheme, onOpenAssistant, onOpenImportExport, onOpenSettings]);

  const filtered = useMemo(
    () => items.filter((item) => fuzzyMatch(query, `${item.title} ${item.subtitle} ${item.keywords}`)).slice(0, 14),
    [items, query]
  );

  const selectItem = (item: PaletteItem) => {
    item.onSelect();
    onClose();
  };

  const iconFor = (cat: PaletteItem["category"]) => {
    switch (cat) {
      case "Watchlist":
        return <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />;
      case "Navigation":
        return <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />;
      case "Corridor":
      case "Airport":
        return <Plane className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />;
      case "Action":
        return isDark ? (
          <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-16 sm:pt-24"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="surface-card w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">
            Search routes, airports, views, and actions
          </label>
          <input
            id={inputId}
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={filtered[activeIdx] ? `cmd-${filtered[activeIdx].id}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((prev) =>
                  filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
                );
              } else if (e.key === "Enter" && filtered[activeIdx]) {
                e.preventDefault();
                selectItem(filtered[activeIdx]);
              }
            }}
            placeholder="Search corridors, airports, views, or actions..."
            className="w-full bg-transparent type-16 outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="interactive-icon-btn"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <ul id={listboxId} role="listbox" aria-label="Command results" className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <li className="px-3 py-8 text-center type-14" style={{ color: "var(--text-muted)" }}>
              No matching commands or routes for &ldquo;{query}&rdquo;.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIdx;
              return (
                <li
                  key={item.id}
                  id={`cmd-${item.id}`}
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => selectItem(item)}
                  className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
                    color: "var(--text-primary)",
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}>
                      {item.id === "act-copilot" ? (
                        <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ) : item.id === "act-import-export" ? (
                        <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        iconFor(item.category)
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="type-14 font-semibold truncate">{item.title}</p>
                      <p className="type-12 truncate" style={{ color: "var(--text-muted)" }}>
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="type-12 rounded px-2 py-0.5 font-medium"
                      style={{ backgroundColor: "var(--surface-raised)", color: "var(--text-muted)" }}
                    >
                      {item.category}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
