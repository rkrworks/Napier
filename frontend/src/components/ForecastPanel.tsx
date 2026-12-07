"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calendar, TrendingUp, Zap } from "lucide-react";
import type { MLPrediction } from "@/lib/api";
import { inr } from "@/lib/format";
import { useIsDark } from "@/lib/theme";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface ForecastPanelProps {
  prediction: MLPrediction | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function ForecastPanel({
  prediction,
  loading,
  error,
  onRetry,
}: ForecastPanelProps) {
  const isDark = useIsDark();

  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#263241" : "#d0d7de";
  const strokeColor = isDark ? "#38bdf8" : "#0369a1";

  const chartData = prediction
    ? [
        {
          horizon: "Base",
          price: Math.round(prediction.base_fare),
          lower: Math.round(prediction.base_fare),
          upper: Math.round(prediction.base_fare),
        },
        {
          horizon: "1h",
          price: Math.round(prediction.predicted_price_1h),
          lower: Math.round(prediction.confidence_corridors["1h"].lower),
          upper: Math.round(prediction.confidence_corridors["1h"].upper),
        },
        {
          horizon: "24h",
          price: Math.round(prediction.predicted_price_24h),
          lower: Math.round(prediction.confidence_corridors["24h"].lower),
          upper: Math.round(prediction.confidence_corridors["24h"].upper),
        },
        {
          horizon: "7d",
          price: Math.round(prediction.predicted_price_7d),
          lower: Math.round(prediction.confidence_corridors["7d"].lower),
          upper: Math.round(prediction.confidence_corridors["7d"].upper),
        },
      ]
    : [];

  return (
    <section id="forecast" aria-labelledby="forecast-heading" className="surface-card p-5 sm:p-6 space-y-5">
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div>
          <h3 id="forecast-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
            Holiday Demand Forecast
          </h3>
          <p className="type-14" style={{ color: "var(--text-muted)" }}>
            Rule-based horizons anchored on the live cheapest fare
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonView rows={4} />
      ) : error ? (
        <ErrorState title="Forecast unavailable" message={error} onRetry={onRetry} />
      ) : !prediction ? (
        <EmptyState
          icon={<TrendingUp className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No forecast data loaded"
          description="Forecast horizons and 95% confidence corridors display after querying a live route."
        />
      ) : (
        <div className="space-y-4">
          <div className="surface-raised p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 type-12 font-semibold"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <Zap className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {prediction.recommendation}
                </span>

                {prediction.festival_name ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 type-12 font-medium"
                    style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning)" }}
                  >
                    <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {prediction.festival_name} ({prediction.holiday_impact_factor})
                  </span>
                ) : (
                  <span className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                    Holiday factor {prediction.holiday_impact_factor}
                  </span>
                )}
              </div>

              <p className="type-14" style={{ color: "var(--text-primary)" }}>
                {prediction.advice_text}
              </p>
            </div>

            <div className="shrink-0 sm:text-right">
              <p className="type-12" style={{ color: "var(--text-muted)" }}>
                Live Base
              </p>
              <p className="font-mono-data type-20 font-bold" style={{ color: "var(--text-primary)" }}>
                {inr(prediction.base_fare)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(["1h", "24h", "7d"] as const).map((horizon) => {
              const price =
                horizon === "1h"
                  ? prediction.predicted_price_1h
                  : horizon === "24h"
                  ? prediction.predicted_price_24h
                  : prediction.predicted_price_7d;
              const band = prediction.confidence_corridors[horizon];
              return (
                <div key={horizon} className="surface-raised p-4 space-y-1">
                  <p className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                    {horizon} Horizon
                  </p>
                  <p className="font-mono-data type-20 font-bold" style={{ color: "var(--accent)" }}>
                    {inr(price)}
                  </p>
                  <p className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                    95% {inr(band.lower)} – {inr(band.upper)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="h-60 min-h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="horizon" stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
                <YAxis
                  stroke={axisColor}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  tickFormatter={(v: number) => inr(v)}
                  domain={["auto", "auto"]}
                  width={76}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload as {
                      horizon: string;
                      price: number;
                      lower: number;
                      upper: number;
                    };
                    return (
                      <div className="surface-card p-3 space-y-1">
                        <p className="type-12 font-semibold" style={{ color: "var(--text-muted)" }}>
                          {p.horizon} Projection
                        </p>
                        <p className="font-mono-data type-16 font-bold" style={{ color: "var(--accent)" }}>
                          {inr(p.price)}
                        </p>
                        <p className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                          Corridor {inr(p.lower)} – {inr(p.upper)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={strokeColor}
                  strokeWidth={2}
                  fill={strokeColor}
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
