"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import type { CarrierQuote } from "@/lib/api";
import { inr } from "@/lib/format";
import { useIsDark } from "@/lib/theme";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface FareChartProps {
  quotes: CarrierQuote[];
  routeCode: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function FareChart({
  quotes,
  routeCode,
  loading,
  error,
  onRetry,
}: FareChartProps) {
  const isDark = useIsDark();

  const data = useMemo(
    () =>
      quotes.map((q) => ({
        name: q.name,
        code: q.code,
        price: q.price,
        stops: q.stops,
      })),
    [quotes]
  );

  const { cheapest, priciest } = useMemo(() => {
    if (quotes.length === 0) return { cheapest: null, priciest: null };
    const sorted = [...quotes].sort((a, b) => a.price - b.price);
    return { cheapest: sorted[0], priciest: sorted[sorted.length - 1] };
  }, [quotes]);

  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#263241" : "#d0d7de";
  const accentFill = isDark ? "#38bdf8" : "#0369a1";
  const secondaryFill = isDark ? "#475569" : "#94a3b8";

  return (
    <section aria-labelledby="fare-chart-heading" className="surface-card p-5 sm:p-6 space-y-4">
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div>
          <h3 id="fare-chart-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
            Carrier Fare Spread
          </h3>
          <p className="type-14" style={{ color: "var(--text-muted)" }}>
            Price comparison across airlines for {routeCode}
          </p>
        </div>

        {cheapest && priciest && cheapest.price !== priciest.price ? (
          <span className="font-mono-data type-14 font-semibold" style={{ color: "var(--accent)" }}>
            Spread {inr(priciest.price - cheapest.price)}
          </span>
        ) : null}
      </div>

      {loading ? (
        <SkeletonView rows={4} />
      ) : error ? (
        <ErrorState title="Chart data unavailable" message={error} onRetry={onRetry} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No carrier dispersion data"
          description="Carrier fare comparison renders once live quotes are loaded."
        />
      ) : (
        <>
          {cheapest && priciest ? (
            <p className="sr-only">
              Airfare comparison for {routeCode}. Cheapest airline: {cheapest.name} at {inr(cheapest.price)}.
              Highest airline: {priciest.name} at {inr(priciest.price)}.
            </p>
          ) : null}

          <div className="h-72 min-h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 12, right: 12, left: 8, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke={axisColor}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                />
                <YAxis
                  stroke={axisColor}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  tickFormatter={(v: number) => inr(v)}
                  domain={["auto", "auto"]}
                  width={76}
                />
                <Tooltip
                  cursor={{ fill: isDark ? "rgba(56, 189, 248, 0.08)" : "rgba(3, 105, 161, 0.06)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload as { name: string; code: string; price: number; stops: number };
                    return (
                      <div className="surface-card p-3 space-y-1">
                        <p className="type-14 font-semibold" style={{ color: "var(--text-primary)" }}>
                          {p.name} ({p.code})
                        </p>
                        <p className="font-mono-data type-16 font-bold" style={{ color: "var(--accent)" }}>
                          {inr(p.price)}
                        </p>
                        <p className="type-12" style={{ color: "var(--text-muted)" }}>
                          {p.stops === 0 ? "Non-stop" : `${p.stops} stop(s)`}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="price" radius={[6, 6, 0, 0]} maxBarSize={52}>
                  {data.map((entry) => (
                    <Cell
                      key={`${entry.code}-${entry.name}`}
                      fill={cheapest && entry.price === cheapest.price ? accentFill : secondaryFill}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
