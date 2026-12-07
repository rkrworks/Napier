"use client";

import { useId, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, Plane, ShieldCheck } from "lucide-react";
import type { CarrierQuote } from "@/lib/api";
import { duration, formatFetchedAt, formatFlightTime, inr, stopsLabel } from "@/lib/format";
import { computeCheapestQuote } from "@/lib/targetPriceStatus";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface CarrierCardsProps {
  quotes: CarrierQuote[];
  fetchedAt?: string;
  routeCode: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function CarrierCards({
  quotes,
  fetchedAt,
  routeCode,
  loading,
  error,
  onRetry,
}: CarrierCardsProps) {
  const [sortKey, setSortKey] = useState<"price" | "duration">("price");
  const sortSelectId = useId();

  const sortedQuotes = [...quotes].sort((a, b) => {
    if (sortKey === "duration") {
      return (a.duration_min ?? 9999) - (b.duration_min ?? 9999);
    }
    return a.price - b.price;
  });

  const cheapest = computeCheapestQuote(quotes);

  return (
    <section id="carriers" aria-labelledby="carriers-heading" className="surface-card p-5 sm:p-6 space-y-5">
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div>
          <div className="flex items-center gap-2.5">
            <h2 id="carriers-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Live Carrier Quotes
            </h2>
            <span
              className="font-mono-data type-12 rounded-full px-2.5 py-0.5 font-medium"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {quotes.length} {quotes.length === 1 ? "Airline" : "Airlines"}
            </span>
          </div>
          <p className="type-14 mt-1" style={{ color: "var(--text-muted)" }}>
            {formatFetchedAt(fetchedAt)} · Google Flights India
          </p>
        </div>

        {quotes.length > 1 ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor={sortSelectId}
              className="type-12 font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Sort
            </label>
            <select
              id={sortSelectId}
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as "price" | "duration")}
              className="napier-input w-auto cursor-pointer"
            >
              <option value="price">Lowest Fare First</option>
              <option value="duration">Fastest Flight First</option>
            </select>
          </div>
        ) : null}
      </div>

      {loading ? (
        <SkeletonView rows={4} />
      ) : error ? (
        <ErrorState
          title="Could not load carrier quotes"
          message={error}
          onRetry={onRetry}
        />
      ) : sortedQuotes.length === 0 ? (
        <EmptyState
          icon={<Plane className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No carrier quotes available"
          description={`No active itineraries were returned for ${routeCode}. Try another date or corridor.`}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedQuotes.map((q) => {
            const isCheapest = cheapest !== null && q.price === cheapest.price && q.name === cheapest.name;
            return (
              <article
                key={`${q.code}-${q.name}-${q.price}-${q.departure_time ?? ""}`}
                className="surface-raised p-5 flex flex-col justify-between gap-4"
                style={{
                  borderColor: isCheapest ? "var(--accent)" : "var(--border)",
                }}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-mono-data type-12 rounded px-2 py-0.5 font-semibold"
                          style={{
                            backgroundColor: "var(--surface)",
                            border: "1px solid var(--border)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {q.code}
                        </span>
                        <h3 className="type-16 font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                          {q.name}
                        </h3>
                      </div>
                      <p className="type-12 mt-1" style={{ color: "var(--text-muted)" }}>
                        {stopsLabel(q.stops, q.is_connecting)}
                        {q.is_connecting && q.operating_carriers && q.operating_carriers.length > 0
                          ? ` via ${q.operating_carriers.join(", ")}`
                          : ""}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-data type-20 font-bold" style={{ color: "var(--text-primary)" }}>
                        {inr(q.price)}
                      </p>
                      {isCheapest ? (
                        <span
                          className="inline-flex items-center gap-1 type-12 font-semibold mt-0.5"
                          style={{ color: "var(--success)" }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Cheapest
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div
                    className="rounded-lg p-3 flex items-center justify-between"
                    style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)" }}
                  >
                    <div>
                      <p className="type-12" style={{ color: "var(--text-muted)" }}>
                        Depart
                      </p>
                      <p className="font-mono-data type-14 font-semibold" style={{ color: "var(--text-primary)" }}>
                        {formatFlightTime(q.departure_time)}
                      </p>
                    </div>

                    <div className="flex flex-col items-center px-2">
                      <div className="flex items-center gap-1 type-12" style={{ color: "var(--text-muted)" }}>
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span className="font-mono-data">{duration(q.duration_min)}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="type-12" style={{ color: "var(--text-muted)" }}>
                        Arrive
                      </p>
                      <p className="font-mono-data type-14 font-semibold" style={{ color: "var(--text-primary)" }}>
                        {formatFlightTime(q.arrival_time)}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-3"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  <span className="inline-flex items-center gap-1.5 type-12" style={{ color: "var(--text-muted)" }}>
                    <ShieldCheck className="h-4 w-4" style={{ color: "var(--success)" }} strokeWidth={1.75} aria-hidden="true" />
                    POS India
                  </span>

                  <a
                    href={q.booking_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="secondary-action-btn px-3"
                  >
                    <span>View Flight</span>
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
