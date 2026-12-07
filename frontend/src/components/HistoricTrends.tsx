"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Database, History } from "lucide-react";
import { fetchIndexTrends, isApiConfigured, type IndexPoint } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { listIndexMetricsDirect } from "@/lib/supabase/queries";
import { inr } from "@/lib/format";
import { useIsDark } from "@/lib/theme";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

const LEAD_TIMES = [1, 7, 15, 30, 45];

interface HistoricTrendsProps {
  route: string;
  runtimeVersion?: number;
}

interface LeadCurvePoint {
  lead: string;
  leadDays: number;
  jevons: number;
  avgFare: number;
  date: string;
}

interface FetchState {
  key: string;
  points: IndexPoint[];
  leadCurve: LeadCurvePoint[];
  sourceLabel: "API" | "Supabase" | null;
  error: string | null;
}

async function loadLeadSeries(
  route: string,
  lt: number
): Promise<{ data: IndexPoint[]; src: "API" | "Supabase" }> {
  if (isApiConfigured()) {
    try {
      const res = await fetchIndexTrends(route, lt);
      return { data: res.data, src: "API" };
    } catch (apiErr) {
      if (isSupabaseConfigured()) {
        const direct = await listIndexMetricsDirect(route, lt);
        return { data: direct, src: "Supabase" };
      }
      throw apiErr;
    }
  }
  if (isSupabaseConfigured()) {
    const direct = await listIndexMetricsDirect(route, lt);
    return { data: direct, src: "Supabase" };
  }
  throw new Error(
    "Neither backend API nor Supabase is configured to load archived Jevons metrics."
  );
}

export default function HistoricTrends({ route, runtimeVersion = 0 }: HistoricTrendsProps) {
  const isDark = useIsDark();
  const [lead, setLead] = useState(15);
  const [range, setRange] = useState<"30d" | "ALL">("ALL");
  const [viewMode, setViewMode] = useState<"series" | "lead-curve">("series");
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState<FetchState | null>(null);

  const leadSelectId = useId();
  const queryKey = `${route}:${lead}:${retryCount}:${runtimeVersion}`;

  useEffect(() => {
    let stale = false;

    async function run() {
      try {
        const selected = await loadLeadSeries(route, lead);
        const allLeads = await Promise.all(
          LEAD_TIMES.map(async (lt) => {
            if (lt === lead) return { lt, rows: selected.data };
            try {
              const res = await loadLeadSeries(route, lt);
              return { lt, rows: res.data };
            } catch {
              return { lt, rows: [] as IndexPoint[] };
            }
          })
        );

        const curve: LeadCurvePoint[] = allLeads
          .map(({ lt, rows }) => {
            if (!rows || rows.length === 0) return null;
            const latest = rows[rows.length - 1];
            return {
              lead: `T+${lt}d`,
              leadDays: lt,
              jevons: Number(latest.jevons_index_value.toFixed(2)),
              avgFare: Math.round(latest.avg_base_fare),
              date: latest.calculation_date,
            };
          })
          .filter((x): x is LeadCurvePoint => x !== null);

        if (!stale) {
          setState({
            key: queryKey,
            points: selected.data,
            leadCurve: curve,
            sourceLabel: selected.src,
            error: null,
          });
        }
      } catch (err: unknown) {
        if (!stale) {
          setState({
            key: queryKey,
            points: [],
            leadCurve: [],
            sourceLabel: null,
            error:
              err instanceof Error
                ? err.message
                : "Failed to load archived Jevons index metrics.",
          });
        }
      }
    }

    void run();
    return () => {
      stale = true;
    };
  }, [route, lead, queryKey]);

  const loading = state?.key !== queryKey;
  const current = state?.key === queryKey ? state : null;

  const filteredRows = useMemo(() => {
    const pts = current?.points ?? [];
    if (range === "ALL") return pts;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    return pts.filter((p) => new Date(p.calculation_date) >= cutoff);
  }, [current, range]);

  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#263241" : "#d0d7de";
  const accentColor = isDark ? "#38bdf8" : "#0369a1";

  return (
    <section id="trends" aria-labelledby="trends-heading" className="surface-card p-5 sm:p-6 space-y-5">
      <div
        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
            <h2 id="trends-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Archived Jevons Index &amp; Lead-Time Curve
            </h2>
            {current?.sourceLabel ? (
              <span
                className="type-12 rounded px-2 py-0.5 font-medium"
                style={{ backgroundColor: "var(--surface-raised)", color: "var(--text-muted)" }}
              >
                Source: {current.sourceLabel}
              </span>
            ) : null}
          </div>
          <p className="type-14 mt-1" style={{ color: "var(--text-muted)" }}>
            Historical Jevons metrics from <span className="font-mono-data">airfare_index_metrics</span> for{" "}
            <span className="font-mono-data font-semibold">{route}</span> (100.0 = ₹4,000 baseline)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg p-1"
            style={{ backgroundColor: "var(--surface-raised)", border: "1px solid var(--border)" }}
          >
            <button
              type="button"
              aria-pressed={viewMode === "series"}
              onClick={() => setViewMode("series")}
              className="min-h-[36px] rounded-md px-3 type-12 font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === "series" ? "var(--accent)" : "transparent",
                color: viewMode === "series" ? "var(--accent-ink)" : "var(--text-muted)",
              }}
            >
              Date Series
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "lead-curve"}
              onClick={() => setViewMode("lead-curve")}
              className="min-h-[36px] rounded-md px-3 type-12 font-semibold cursor-pointer"
              style={{
                backgroundColor: viewMode === "lead-curve" ? "var(--accent)" : "transparent",
                color: viewMode === "lead-curve" ? "var(--accent-ink)" : "var(--text-muted)",
              }}
            >
              Lead-Time Curve
            </button>
          </div>

          {viewMode === "series" ? (
            <>
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor={leadSelectId}
                  className="type-12 font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Lead
                </label>
                <select
                  id={leadSelectId}
                  value={lead}
                  onChange={(e) => setLead(Number(e.target.value))}
                  className="napier-input w-auto cursor-pointer"
                >
                  {LEAD_TIMES.map((d) => (
                    <option key={d} value={d}>
                      {d}-day lead
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-pressed={range === "30d"}
                onClick={() => setRange("30d")}
                className="secondary-action-btn px-3"
                style={{
                  borderColor: range === "30d" ? "var(--accent)" : "var(--border)",
                  color: range === "30d" ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                30D
              </button>
              <button
                type="button"
                aria-pressed={range === "ALL"}
                onClick={() => setRange("ALL")}
                className="secondary-action-btn px-3"
                style={{
                  borderColor: range === "ALL" ? "var(--accent)" : "var(--border)",
                  color: range === "ALL" ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                All
              </button>
            </>
          ) : null}
        </div>
      </div>

      {loading ? (
        <SkeletonView rows={4} />
      ) : current?.error ? (
        <ErrorState
          title="Archive query failed"
          message={current.error}
          onRetry={() => setRetryCount((c) => c + 1)}
        />
      ) : viewMode === "lead-curve" ? (
        (current?.leadCurve.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Database className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
            title="No lead-time archive rows yet"
            description={`No lead-time index rows exist for ${route} in airfare_index_metrics.`}
          />
        ) : (
          <div className="h-72 min-h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={current?.leadCurve ?? []} margin={{ top: 12, right: 12, left: 8, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="lead" stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
                <YAxis stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} domain={["auto", "auto"]} width={52} />
                <ReferenceLine y={100} stroke={accentColor} strokeDasharray="4 4" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload as LeadCurvePoint;
                    return (
                      <div className="surface-card p-3 space-y-1">
                        <p className="font-mono-data type-12 font-semibold" style={{ color: "var(--text-muted)" }}>
                          {p.lead} ({p.date})
                        </p>
                        <p className="font-mono-data type-16 font-bold" style={{ color: "var(--accent)" }}>
                          Index {p.jevons.toFixed(2)}
                        </p>
                        <p className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                          Avg Fare {inr(p.avgFare)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="jevons" fill={accentColor} radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon={<Database className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No archived index records yet"
          description={`No Jevons index records exist for ${route} at a ${lead}-day lead.`}
        />
      ) : (
        <div className="h-72 min-h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredRows} margin={{ top: 12, right: 12, left: 8, bottom: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="calculation_date" stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} domain={["auto", "auto"]} width={52} />
              <ReferenceLine
                y={100}
                stroke={axisColor}
                strokeDasharray="4 4"
                label={{ value: "Base 100", fill: axisColor, fontSize: 12, position: "insideTopRight" }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload as IndexPoint;
                  return (
                    <div className="surface-card p-3 space-y-1">
                      <p className="font-mono-data type-12 font-semibold" style={{ color: "var(--text-muted)" }}>
                        {d.calculation_date}
                      </p>
                      <p className="font-mono-data type-16 font-bold" style={{ color: "var(--accent)" }}>
                        Index {d.jevons_index_value.toFixed(2)}
                      </p>
                      <p className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                        Avg Base {inr(d.avg_base_fare)} · {d.sample_count} samples
                      </p>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey="jevons_index_value"
                stroke={accentColor}
                strokeWidth={2}
                dot={{ r: 3, fill: accentColor }}
                activeDot={{ r: 5, fill: accentColor }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
