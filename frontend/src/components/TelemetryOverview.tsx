"use client";

import { CalendarCheck, Gauge, Layers, TrendingDown } from "lucide-react";
import type { MLPrediction } from "@/lib/api";
import { inr } from "@/lib/format";
import { computeCheapestQuote } from "@/lib/targetPriceStatus";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface TelemetryOverviewProps {
  routeCode: string;
  departureDate: string;
  prediction: MLPrediction | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onConfigureBackend?: () => void;
}

export default function TelemetryOverview({
  routeCode,
  departureDate,
  prediction,
  loading,
  error,
  onRetry,
  onConfigureBackend,
}: TelemetryOverviewProps) {
  const quotes = prediction?.live_carrier_quotes ?? [];
  const cheapest = computeCheapestQuote(quotes);
  const highestPrice = quotes.length > 0 ? Math.max(...quotes.map((q) => q.price)) : null;
  const spread = cheapest && highestPrice !== null ? highestPrice - cheapest.price : null;
  const jevonsRelative = cheapest ? (cheapest.price / 4000) * 100 : null;
  const jevonsDelta = jevonsRelative !== null ? jevonsRelative - 100 : null;

  return (
    <section id="overview" aria-labelledby="overview-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 id="overview-heading" className="type-28 font-bold" style={{ color: "var(--text-primary)" }}>
            Corridor Telemetry Overview
          </h2>
          <p className="type-14" style={{ color: "var(--text-muted)" }}>
            <span className="font-mono-data font-semibold" style={{ color: "var(--text-primary)" }}>
              {routeCode}
            </span>{" "}
            · Departure{" "}
            <span className="font-mono-data">{departureDate}</span>
          </p>
        </div>
      </div>

      {loading ? (
        <div className="surface-card p-6">
          <SkeletonView rows={3} />
        </div>
      ) : error ? (
        <ErrorState
          title="Live telemetry unavailable"
          message={error}
          onRetry={onRetry}
          retryLabel="Retry Telemetry Fetch"
          secondaryAction={
            onConfigureBackend ? (
              <button
                type="button"
                onClick={onConfigureBackend}
                className="primary-action-btn"
              >
                Configure Backend URL
              </button>
            ) : undefined
          }
        />
      ) : !prediction || quotes.length === 0 ? (
        <EmptyState
          icon={<TrendingDown className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No telemetry snapshot loaded"
          description={`Run a query for ${routeCode} to inspect live airline quotes and Jevons baseline deviation.`}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Lowest Live Fare */}
          <article className="surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Lowest Live Fare
              </span>
              <TrendingDown className="h-4 w-4" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono-data type-28 font-bold" style={{ color: "var(--text-primary)" }}>
                {cheapest ? inr(cheapest.price) : "—"}
              </p>
              <p className="type-12 mt-1" style={{ color: "var(--text-muted)" }}>
                {cheapest ? `${cheapest.name} (${cheapest.code})` : "No carrier quote"}
              </p>
            </div>
          </article>

          {/* Card 2: Carriers & Spread */}
          <article className="surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Carriers &amp; Spread
              </span>
              <Layers className="h-4 w-4" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono-data type-28 font-bold" style={{ color: "var(--text-primary)" }}>
                {quotes.length} {quotes.length === 1 ? "Airline" : "Airlines"}
              </p>
              <p className="type-12 mt-1" style={{ color: "var(--text-muted)" }}>
                {spread !== null ? (
                  <>
                    Spread <span className="font-mono-data">{inr(spread)}</span>
                  </>
                ) : (
                  "Single carrier quote"
                )}
              </p>
            </div>
          </article>

          {/* Card 3: Jevons Baseline Index */}
          <article className="surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Jevons Spot Ratio
              </span>
              <Gauge className="h-4 w-4" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono-data type-28 font-bold" style={{ color: "var(--text-primary)" }}>
                {jevonsRelative !== null ? jevonsRelative.toFixed(1) : "—"}
              </p>
              <p className="type-12 mt-1" style={{ color: "var(--text-muted)" }}>
                {jevonsDelta !== null ? (
                  <span className="font-mono-data">
                    {jevonsDelta >= 0 ? "+" : ""}
                    {jevonsDelta.toFixed(1)}% vs ₹4,000 base
                  </span>
                ) : (
                  "Requires live fare"
                )}
              </p>
            </div>
          </article>

          {/* Card 4: Booking Verdict */}
          <article className="surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Booking Verdict
              </span>
              <CalendarCheck className="h-4 w-4" style={{ color: "var(--success)" }} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
                {prediction.recommendation}
              </p>
              <p className="type-12 mt-1 truncate" style={{ color: "var(--text-muted)" }}>
                {prediction.festival_name
                  ? `${prediction.festival_name} (${prediction.holiday_impact_factor})`
                  : `Impact ${prediction.holiday_impact_factor}`}
              </p>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
