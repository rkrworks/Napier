"use client";

import { useCallback, useEffect, useState } from "react";
import { GitCompare, Loader2, Plus, Trash2 } from "lucide-react";
import { fetchRoutePrediction, isApiConfigured, type MLPrediction } from "@/lib/api";
import { inr, isoDate } from "@/lib/format";
import type { CorridorSpec } from "@/lib/shareUrl";
import { computeCheapestQuote } from "@/lib/targetPriceStatus";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface CorridorCompareProps {
  corridors: CorridorSpec[];
  onChangeCorridors: (next: CorridorSpec[]) => void;
  runtimeVersion?: number;
  onConfigureBackend?: () => void;
}

interface SlotResult {
  loading: boolean;
  prediction: MLPrediction | null;
  error: string | null;
}

const DEFAULT_FALLBACK_CORRIDORS: CorridorSpec[] = [
  { origin: "DEL", destination: "BOM", date: isoDate(14) },
  { origin: "BLR", destination: "DEL", date: isoDate(14) },
];

export default function CorridorCompare({
  corridors,
  onChangeCorridors,
  runtimeVersion = 0,
  onConfigureBackend,
}: CorridorCompareProps) {
  const activeCorridors = corridors.length >= 2 ? corridors : DEFAULT_FALLBACK_CORRIDORS;
  const [results, setResults] = useState<Record<number, SlotResult>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const runCompare = useCallback(async (list: CorridorSpec[]) => {
    for (const c of list) {
      if (!/^[A-Z]{3}$/.test(c.origin) || !/^[A-Z]{3}$/.test(c.destination) || c.origin === c.destination) {
        setFormError("Each corridor requires two distinct 3-letter IATA codes.");
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) {
        setFormError("Each corridor requires a valid YYYY-MM-DD departure date.");
        return;
      }
    }
    setFormError(null);

    if (!isApiConfigured()) {
      const next: Record<number, SlotResult> = {};
      list.forEach((_, idx) => {
        next[idx] = {
          loading: false,
          prediction: null,
          error: "NEXT_PUBLIC_API_URL is not configured.",
        };
      });
      setResults(next);
      return;
    }

    const loadingState: Record<number, SlotResult> = {};
    list.forEach((_, idx) => {
      loadingState[idx] = { loading: true, prediction: null, error: null };
    });
    setResults(loadingState);

    await Promise.all(
      list.map(async (c, idx) => {
        try {
          const pred = await fetchRoutePrediction(c.origin, c.destination, c.date);
          setResults((prev) => ({
            ...prev,
            [idx]: { loading: false, prediction: pred, error: null },
          }));
        } catch (err: unknown) {
          setResults((prev) => ({
            ...prev,
            [idx]: {
              loading: false,
              prediction: null,
              error: err instanceof Error ? err.message : "Failed to load corridor.",
            },
          }));
        }
      })
    );
  }, []);

  useEffect(() => {
    void runCompare(activeCorridors);
  }, [activeCorridors, runCompare, runtimeVersion]);

  const updateSlot = (idx: number, patch: Partial<CorridorSpec>) => {
    const next = activeCorridors.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    onChangeCorridors(next);
  };

  const addThirdSlot = () => {
    if (activeCorridors.length >= 3) return;
    onChangeCorridors([
      ...activeCorridors,
      { origin: "HYD", destination: "BLR", date: activeCorridors[0]?.date || isoDate(14) },
    ]);
  };

  const removeSlot = (idx: number) => {
    if (activeCorridors.length <= 2) return;
    onChangeCorridors(activeCorridors.filter((_, i) => i !== idx));
  };

  const anyLoading = Object.values(results).some((r) => r.loading);

  const loadedFares = activeCorridors
    .map((_, idx) => results[idx]?.prediction?.base_fare ?? null)
    .filter((f): f is number => f !== null);
  const lowestOverall = loadedFares.length > 0 ? Math.min(...loadedFares) : null;

  return (
    <section id="compare" aria-labelledby="compare-heading" className="surface-card p-5 sm:p-6 space-y-5">
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <GitCompare className="h-5 w-5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
          <div>
            <h2 id="compare-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Side-by-Side Corridor Comparison
            </h2>
            <p className="type-14" style={{ color: "var(--text-muted)" }}>
              Compare 2 to 3 corridors simultaneously using live quotes and 7-day surge projections
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeCorridors.length < 3 ? (
            <button type="button" onClick={addThirdSlot} className="secondary-action-btn px-3">
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Add 3rd Corridor</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={anyLoading}
            onClick={() => void runCompare(activeCorridors)}
            className="primary-action-btn px-4"
          >
            {anyLoading ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
            <span>Compare Live</span>
          </button>
        </div>
      </div>

      {/* Corridor Editors */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {activeCorridors.map((slot, idx) => (
          <div key={idx} className="surface-raised p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Corridor {idx + 1}
              </span>
              {activeCorridors.length > 2 ? (
                <button
                  type="button"
                  onClick={() => removeSlot(idx)}
                  aria-label={`Remove corridor ${idx + 1}`}
                  className="interactive-icon-btn"
                  style={{ minWidth: "36px", minHeight: "36px" }}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-3">
                <label htmlFor={`cmp-o-${idx}`} className="sr-only">
                  Corridor {idx + 1} Origin
                </label>
                <input
                  id={`cmp-o-${idx}`}
                  type="text"
                  maxLength={3}
                  value={slot.origin}
                  onChange={(e) => updateSlot(idx, { origin: e.target.value.toUpperCase() })}
                  className="napier-input font-mono-data font-semibold text-center px-1"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor={`cmp-d-${idx}`} className="sr-only">
                  Corridor {idx + 1} Destination
                </label>
                <input
                  id={`cmp-d-${idx}`}
                  type="text"
                  maxLength={3}
                  value={slot.destination}
                  onChange={(e) => updateSlot(idx, { destination: e.target.value.toUpperCase() })}
                  className="napier-input font-mono-data font-semibold text-center px-1"
                />
              </div>
              <div className="col-span-2 sm:col-span-6">
                <label htmlFor={`cmp-dt-${idx}`} className="sr-only">
                  Corridor {idx + 1} Date
                </label>
                <input
                  id={`cmp-dt-${idx}`}
                  type="date"
                  value={slot.date}
                  onChange={(e) => updateSlot(idx, { date: e.target.value })}
                  className="napier-input font-mono-data px-2"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {formError ? (
        <p role="alert" className="type-14 font-medium" style={{ color: "var(--danger)" }}>
          {formError}
        </p>
      ) : null}

      {/* Comparison Results */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {activeCorridors.map((slot, idx) => {
          const res = results[idx];
          const routeLabel = `${slot.origin}-${slot.destination}`;

          if (!res || res.loading) {
            return (
              <div key={idx} className="surface-raised p-4">
                <SkeletonView rows={3} />
              </div>
            );
          }

          if (res.error) {
            return (
              <div key={idx}>
                <ErrorState
                  title={`${routeLabel} unavailable`}
                  message={res.error}
                  onRetry={() => void runCompare(activeCorridors)}
                  secondaryAction={
                    !isApiConfigured() && onConfigureBackend ? (
                      <button
                        type="button"
                        onClick={onConfigureBackend}
                        className="primary-action-btn"
                      >
                        Connect Backend
                      </button>
                    ) : undefined
                  }
                />
              </div>
            );
          }

          if (!res.prediction) {
            return (
              <div key={idx}>
                <EmptyState
                  icon={<GitCompare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
                  title={routeLabel}
                  description="Click Compare Live to fetch quotes."
                />
              </div>
            );
          }

          const pred = res.prediction;
          const cheapest = computeCheapestQuote(pred.live_carrier_quotes);
          const isBestValue = lowestOverall !== null && pred.base_fare === lowestOverall;

          return (
            <article
              key={idx}
              className="surface-raised p-4 space-y-3"
              style={{ borderColor: isBestValue ? "var(--accent)" : "var(--border)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-data type-16 font-bold" style={{ color: "var(--text-primary)" }}>
                  {pred.route_code}
                </span>
                {isBestValue ? (
                  <span
                    className="type-12 rounded-full px-2.5 py-0.5 font-semibold"
                    style={{ backgroundColor: "var(--success-soft)", color: "var(--success)" }}
                  >
                    Lowest Fare
                  </span>
                ) : null}
              </div>

              <div>
                <p className="type-12" style={{ color: "var(--text-muted)" }}>
                  Cheapest Live Fare
                </p>
                <p className="font-mono-data type-28 font-bold" style={{ color: "var(--accent)" }}>
                  {inr(pred.base_fare)}
                </p>
                <p className="type-12" style={{ color: "var(--text-muted)" }}>
                  {cheapest ? `${cheapest.name} (${cheapest.code})` : `${pred.live_carrier_quotes.length} carriers`}
                </p>
              </div>

              <dl className="space-y-1.5 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
                <div className="flex justify-between type-12">
                  <dt style={{ color: "var(--text-muted)" }}>7d Forecast</dt>
                  <dd className="font-mono-data font-semibold" style={{ color: "var(--text-primary)" }}>
                    {inr(pred.predicted_price_7d)}
                  </dd>
                </div>
                <div className="flex justify-between type-12">
                  <dt style={{ color: "var(--text-muted)" }}>Holiday Factor</dt>
                  <dd className="font-mono-data font-semibold" style={{ color: "var(--text-primary)" }}>
                    {pred.holiday_impact_factor}
                  </dd>
                </div>
                <div className="flex justify-between type-12">
                  <dt style={{ color: "var(--text-muted)" }}>Verdict</dt>
                  <dd className="font-semibold" style={{ color: "var(--text-primary)" }}>
                    {pred.recommendation}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </section>
  );
}
