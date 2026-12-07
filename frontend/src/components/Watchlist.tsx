"use client";

import { useId, useState } from "react";
import {
  Bell,
  Bookmark,
  CloudOff,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import type { MLPrediction } from "@/lib/api";
import type { WatchedRouteRow } from "@/lib/supabase/database.types";
import { evaluateTargetPrice } from "@/lib/targetPriceStatus";
import { inr, isoDate } from "@/lib/format";
import {
  loadFormDraft,
  saveFormDraft,
  type PendingOperation,
  type PendingRouteFields,
} from "@/lib/offlineDrafts";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface WatchlistProps {
  routes: WatchedRouteRow[];
  loading: boolean;
  error: string | null;
  supabaseConfigured: boolean;
  isOnline: boolean;
  pendingOps: PendingOperation[];
  syncing: boolean;
  selectedActivityItemId: string | null;
  liveQuotesByRouteKey: Record<string, MLPrediction>;
  onRetryLoad: () => void;
  onCreateRoute: (fields: PendingRouteFields) => Promise<void>;
  onUpdateRoute: (id: string, baseRow: WatchedRouteRow, fields: PendingRouteFields) => Promise<void>;
  onDeleteRoute: (row: WatchedRouteRow) => Promise<void>;
  onSyncPending: () => Promise<void>;
  onSelectActivityItem: (row: WatchedRouteRow) => void;
  onInspectLiveRoute: (origin: string, destination: string, date: string) => void;
  onOpenImportExport: () => void;
}

const IATA_RE = /^[A-Z]{3}$/;

export default function Watchlist({
  routes,
  loading,
  error,
  supabaseConfigured,
  isOnline,
  pendingOps,
  syncing,
  selectedActivityItemId,
  liveQuotesByRouteKey,
  onRetryLoad,
  onCreateRoute,
  onUpdateRoute,
  onDeleteRoute,
  onSyncPending,
  onSelectActivityItem,
  onInspectLiveRoute,
  onOpenImportExport,
}: WatchlistProps) {
  const initialDraft = loadFormDraft();

  const [editingId, setEditingId] = useState<string | null>(initialDraft?.editingId ?? null);
  const [origin, setOrigin] = useState(initialDraft?.origin ?? "DEL");
  const [destination, setDestination] = useState(initialDraft?.destination ?? "BOM");
  const [departureDate, setDepartureDate] = useState(initialDraft?.departure_date ?? isoDate(7));
  const [targetPrice, setTargetPrice] = useState(initialDraft?.target_price ?? "");
  const [notes, setNotes] = useState(initialDraft?.notes ?? "");
  const [alertEnabled, setAlertEnabled] = useState(initialDraft?.alert_enabled ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const originId = useId();
  const destId = useId();
  const dateId = useId();
  const priceId = useId();
  const notesId = useId();
  const alertId = useId();

  const persistDraft = (patch: Partial<NonNullable<ReturnType<typeof loadFormDraft>>>) => {
    saveFormDraft({
      editingId,
      origin,
      destination,
      departure_date: departureDate,
      target_price: targetPrice,
      notes,
      alert_enabled: alertEnabled,
      savedAt: new Date().toISOString(),
      ...patch,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setOrigin("DEL");
    setDestination("BOM");
    setDepartureDate(isoDate(7));
    setTargetPrice("");
    setNotes("");
    setAlertEnabled(true);
    setFormError(null);
    saveFormDraft(null);
  };

  const startEdit = (row: WatchedRouteRow) => {
    setEditingId(row.id);
    setOrigin(row.origin);
    setDestination(row.destination);
    setDepartureDate(row.departure_date);
    setTargetPrice(row.target_price ? String(row.target_price) : "");
    setNotes(row.notes);
    setAlertEnabled(row.alert_enabled);
    setFormError(null);
    saveFormDraft({
      editingId: row.id,
      origin: row.origin,
      destination: row.destination,
      departure_date: row.departure_date,
      target_price: row.target_price ? String(row.target_price) : "",
      notes: row.notes,
      alert_enabled: row.alert_enabled,
      savedAt: new Date().toISOString(),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanO = origin.trim().toUpperCase();
    const cleanD = destination.trim().toUpperCase();

    if (!IATA_RE.test(cleanO) || !IATA_RE.test(cleanD)) {
      setFormError("Origin and destination must be valid 3-letter IATA codes.");
      return;
    }
    if (cleanO === cleanD) {
      setFormError("Origin and destination must differ.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
      setFormError("Departure date must be formatted YYYY-MM-DD.");
      return;
    }

    let parsedTarget: number | null = null;
    if (targetPrice.trim() !== "") {
      const n = Number(targetPrice);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
        setFormError("Target price must be a positive whole number in INR.");
        return;
      }
      parsedTarget = n;
    }

    const fields: PendingRouteFields = {
      origin: cleanO,
      destination: cleanD,
      departure_date: departureDate,
      target_price: parsedTarget,
      notes: notes.trim(),
      alert_enabled: alertEnabled,
    };

    setSubmitting(true);
    setFormError(null);
    try {
      if (editingId) {
        const existing = routes.find((r) => r.id === editingId);
        if (existing) {
          await onUpdateRoute(editingId, existing, fields);
        } else {
          await onCreateRoute(fields);
        }
      } else {
        await onCreateRoute(fields);
      }
      resetForm();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save watched route.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="watchlist" aria-labelledby="watchlist-heading" className="surface-card p-5 sm:p-6 space-y-5">
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Bookmark className="h-5 w-5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
            <h2 id="watchlist-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Watched Corridors &amp; Price Alerts
            </h2>
            {pendingOps.length > 0 ? (
              <span
                className="font-mono-data type-12 rounded-full px-2.5 py-0.5 font-semibold"
                style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning)" }}
              >
                {pendingOps.length} pending sync
              </span>
            ) : null}
            {!isOnline ? (
              <span
                className="inline-flex items-center gap-1 type-12 rounded-full px-2.5 py-0.5 font-semibold"
                style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning)" }}
              >
                <CloudOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Offline mode
              </span>
            ) : null}
          </div>
          <p className="type-14 mt-1" style={{ color: "var(--text-muted)" }}>
            Anonymous Supabase persistence with offline localStorage drafts and live target-price tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingOps.length > 0 ? (
            <button
              type="button"
              disabled={syncing || !isOnline || !supabaseConfigured}
              onClick={onSyncPending}
              className="secondary-action-btn px-3"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} strokeWidth={1.75} aria-hidden="true" />
              <span>{syncing ? "Syncing..." : "Sync Drafts"}</span>
            </button>
          ) : null}
          <button type="button" onClick={onOpenImportExport} className="secondary-action-btn px-3">
            <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Import / Export</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      <form onSubmit={handleSubmit} className="surface-raised p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-1">
            <label htmlFor={originId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Origin
            </label>
            <input
              id={originId}
              type="text"
              maxLength={3}
              value={origin}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setOrigin(v);
                persistDraft({ origin: v });
              }}
              className="napier-input font-mono-data font-semibold text-center px-2"
              placeholder="DEL"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={destId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Destination
            </label>
            <input
              id={destId}
              type="text"
              maxLength={3}
              value={destination}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setDestination(v);
                persistDraft({ destination: v });
              }}
              className="napier-input font-mono-data font-semibold text-center px-2"
              placeholder="BOM"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor={dateId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Departure Date
            </label>
            <input
              id={dateId}
              type="date"
              value={departureDate}
              onChange={(e) => {
                setDepartureDate(e.target.value);
                persistDraft({ departure_date: e.target.value });
              }}
              className="napier-input font-mono-data"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={priceId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Target (INR)
            </label>
            <input
              id={priceId}
              type="number"
              min={1}
              step={1}
              value={targetPrice}
              onChange={(e) => {
                setTargetPrice(e.target.value);
                persistDraft({ target_price: e.target.value });
              }}
              className="napier-input font-mono-data"
              placeholder="4800"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor={notesId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Notes
            </label>
            <input
              id={notesId}
              type="text"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                persistDraft({ notes: e.target.value });
              }}
              className="napier-input"
              placeholder="Morning non-stop"
            />
          </div>

          <div className="lg:col-span-2 flex items-center gap-2">
            <button type="submit" disabled={submitting} className="primary-action-btn flex-1">
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{submitting ? "Saving..." : editingId ? "Update" : "Watch"}</span>
            </button>
            {editingId ? (
              <button type="button" onClick={resetForm} className="secondary-action-btn px-3">
                Cancel
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id={alertId}
            type="checkbox"
            checked={alertEnabled}
            onChange={(e) => {
              setAlertEnabled(e.target.checked);
              persistDraft({ alert_enabled: e.target.checked });
            }}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <label htmlFor={alertId} className="type-14" style={{ color: "var(--text-primary)" }}>
            Enable target-price alert badge
          </label>
        </div>

        {formError ? (
          <p role="alert" className="type-14 font-medium" style={{ color: "var(--danger)" }}>
            {formError}
          </p>
        ) : null}
      </form>

      {/* Routes List */}
      {!supabaseConfigured && routes.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Supabase watchlist not configured"
          description="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to sync watched routes. Offline drafts saved in the form above remain queued in localStorage."
        />
      ) : loading ? (
        <SkeletonView rows={3} />
      ) : error ? (
        <ErrorState title="Could not load watched routes" message={error} onRetry={onRetryLoad} />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No watched corridors yet"
          description="Add a corridor above or import CSV/JSON to track target fares."
        />
      ) : (
        <div className="space-y-3">
          {routes.map((row) => {
            const key = `${row.origin}-${row.destination}:${row.departure_date}`;
            const prediction = liveQuotesByRouteKey[key];
            const evaluation = evaluateTargetPrice(prediction?.live_carrier_quotes, row.target_price);
            const isSelected = selectedActivityItemId === row.id;

            const badgeColor =
              evaluation.status === "ON_TARGET"
                ? { bg: "var(--success-soft)", fg: "var(--success)" }
                : evaluation.status === "ABOVE_TARGET"
                ? { bg: "var(--warning-soft)", fg: "var(--warning)" }
                : { bg: "var(--surface)", fg: "var(--text-muted)" };

            return (
              <article
                key={row.id}
                className="surface-raised p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                style={{ borderColor: isSelected ? "var(--accent)" : "var(--border)" }}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectLiveRoute(row.origin, row.destination, row.departure_date)}
                      className="font-mono-data type-16 font-bold underline-offset-4 hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      {row.origin}-{row.destination}
                    </button>
                    <span className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                      {row.departure_date}
                    </span>
                    {row.target_price ? (
                      <span className="font-mono-data type-12 font-semibold" style={{ color: "var(--text-primary)" }}>
                        Target {inr(row.target_price)}
                      </span>
                    ) : null}
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 type-12 font-semibold"
                      style={{ backgroundColor: badgeColor.bg, color: badgeColor.fg }}
                    >
                      <Bell className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      {evaluation.label}
                      {evaluation.cheapestFare !== null ? (
                        <span className="font-mono-data">· Live {inr(evaluation.cheapestFare)}</span>
                      ) : null}
                    </span>
                  </div>

                  {row.notes ? (
                    <p className="type-14 truncate" style={{ color: "var(--text-muted)" }}>
                      {row.notes}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInspectLiveRoute(row.origin, row.destination, row.departure_date)}
                    className="secondary-action-btn px-3"
                  >
                    <span>Fetch Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectActivityItem(row)}
                    aria-label={`View activity history for ${row.origin}-${row.destination}`}
                    className="secondary-action-btn px-3"
                    style={{
                      borderColor: isSelected ? "var(--accent)" : "var(--border)",
                      color: isSelected ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <History className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>History</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(row)}
                    aria-label={`Edit ${row.origin}-${row.destination}`}
                    className="interactive-icon-btn"
                  >
                    <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteRoute(row)}
                    aria-label={`Delete ${row.origin}-${row.destination}`}
                    className="interactive-icon-btn"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
