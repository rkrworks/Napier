"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Header, { type BackendStatus } from "@/components/Header";
import RouteSearch from "@/components/RouteSearch";
import TelemetryOverview from "@/components/TelemetryOverview";
import CarrierCards from "@/components/CarrierCards";
import FareChart from "@/components/FareChart";
import ForecastPanel from "@/components/ForecastPanel";
import HistoricTrends from "@/components/HistoricTrends";
import Watchlist from "@/components/Watchlist";
import ActivityPanel from "@/components/ActivityPanel";
import CorridorCompare from "@/components/CorridorCompare";
import AssistantDrawer from "@/components/AssistantDrawer";
import CommandPalette from "@/components/CommandPalette";
import ImportExportModal from "@/components/ImportExportModal";
import ConflictResolverModal from "@/components/ConflictResolverModal";
import ConnectionSettingsModal from "@/components/ConnectionSettingsModal";
import PwaManager from "@/components/PwaManager";
import {
  ApiError,
  fetchRoutePrediction,
  isApiConfigured,
  type MLPrediction,
} from "@/lib/api";
import { isoDate } from "@/lib/format";
import {
  buildShareableUrl,
  parseShareableUrl,
  type AppSection,
  type CorridorSpec,
} from "@/lib/shareUrl";
import { ensureAnonymousSession, isSupabaseConfigured } from "@/lib/supabase/client";
import type { ActivityLogRow, WatchedRouteRow } from "@/lib/supabase/database.types";
import {
  batchInsertWatchedRoutes,
  createWatchedRoute,
  deleteWatchedRoute,
  listActivityLogsForItem,
  listWatchedRoutes,
  updateWatchedRoute,
} from "@/lib/supabase/queries";
import { subscribeToUserTelemetry, type RealtimeStatus } from "@/lib/supabase/realtime";
import { getRuntimeConfigVersion, subscribeRuntimeConfig } from "@/lib/runtimeConfig";
import {
  enqueuePendingOperation,
  loadPendingOperations,
  removePendingOperation,
  syncPendingOperations,
  type PendingOperation,
  type PendingRouteFields,
  type SyncConflict,
} from "@/lib/offlineDrafts";
import type { ImportableRoute } from "@/lib/exportImport";
import { toggleTheme } from "@/lib/theme";

function subscribeOnline(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => (typeof navigator !== "undefined" ? navigator.onLine : true),
    () => true
  );
}

interface LiveFetchState {
  key: string;
  prediction: MLPrediction | null;
  error: string | null;
  status: BackendStatus;
}

export default function Home() {
  const [origin, setOrigin] = useState("DEL");
  const [destination, setDestination] = useState("BOM");
  const [departureDate, setDepartureDate] = useState(() => isoDate(7));
  const [activeSection, setActiveSection] = useState<AppSection>("overview");
  const [compareCorridors, setCompareCorridors] = useState<CorridorSpec[]>([
    { origin: "DEL", destination: "BOM", date: isoDate(14) },
    { origin: "BLR", destination: "DEL", date: isoDate(14) },
  ]);

  const [liveRetryTick, setLiveRetryTick] = useState(0);
  const [liveState, setLiveState] = useState<LiveFetchState | null>(null);
  const [liveByRouteKey, setLiveByRouteKey] = useState<Record<string, MLPrediction>>({});

  // Watchlist + Supabase + Realtime + Offline Drafts
  const supabaseReady = isSupabaseConfigured();
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [watchedRoutes, setWatchedRoutes] = useState<WatchedRouteRow[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(supabaseReady);
  const [watchlistError, setWatchlistError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>(
    supabaseReady ? "CONNECTING" : "UNCONFIGURED"
  );

  const isOnline = useOnlineStatus();
  const runtimeVersion = useSyncExternalStore(
    subscribeRuntimeConfig,
    getRuntimeConfigVersion,
    () => 0
  );
  const [pendingOps, setPendingOps] = useState<PendingOperation[]>([]);
  const [syncingDrafts, setSyncingDrafts] = useState(false);
  const [activeConflict, setActiveConflict] = useState<SyncConflict | null>(null);
  const [resolvingConflict, setResolvingConflict] = useState(false);

  // Activity History
  const [selectedActivityRow, setSelectedActivityRow] = useState<WatchedRouteRow | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  // Modals & Drawers
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const liveKey = `${origin}:${destination}:${departureDate}:${liveRetryTick}:${runtimeVersion}`;
  const loadingLive = isApiConfigured() && liveState?.key !== liveKey;
  const prediction =
    liveState?.key === liveKey ? liveState.prediction : null;
  const liveError = !isApiConfigured()
    ? "Live airfare backend (NEXT_PUBLIC_API_URL) is not configured. Archived Jevons metrics and local features remain available."
    : liveState?.key === liveKey
    ? liveState.error
    : null;
  const backendStatus: BackendStatus = !isApiConfigured()
    ? "unconfigured"
    : liveState?.key === liveKey
    ? liveState.status
    : "checking";

  const routeCode = `${origin}-${destination}`;
  const googleFlightsUrl =
    prediction?.google_flights_url ??
    `https://www.google.com/travel/flights?q=One+way+flights+from+${origin}+to+${destination}+on+${departureDate}&curr=INR&hl=en&gl=in&tt=o`;

  // Hydrate URL & localStorage drafts via microtask + global Ctrl/Cmd+K listener
  useEffect(() => {
    if (typeof window === "undefined") return;

    const timer = window.setTimeout(() => {
      setPendingOps(loadPendingOperations());
      const parsed = parseShareableUrl(window.location.search, window.location.hash);
      if (parsed.origin) setOrigin(parsed.origin);
      if (parsed.destination) setDestination(parsed.destination);
      if (parsed.date) setDepartureDate(parsed.date);
      if (parsed.view) setActiveSection(parsed.view);
      if (parsed.compare && parsed.compare.length >= 2) {
        setCompareCorridors(
          parsed.compare.map((c) => ({
            ...c,
            date: c.date || isoDate(14),
          }))
        );
      }
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Fetch live prediction for active corridor
  useEffect(() => {
    if (!isApiConfigured()) return;
    let stale = false;

    fetchRoutePrediction(origin, destination, departureDate)
      .then((res) => {
        if (stale) return;
        setLiveState({
          key: liveKey,
          prediction: res,
          error: null,
          status: "live",
        });
        setLiveByRouteKey((prev) => ({
          ...prev,
          [`${origin.toUpperCase()}-${destination.toUpperCase()}:${res.departure_date}`]: res,
        }));
      })
      .catch((err: unknown) => {
        if (stale) return;
        const status: BackendStatus =
          err instanceof ApiError && err.code === "BACKEND_UNCONFIGURED"
            ? "unconfigured"
            : "unavailable";
        setLiveState({
          key: liveKey,
          prediction: null,
          error:
            err instanceof Error
              ? err.message
              : "Live telemetry backend is unreachable or CORS-blocked.",
          status,
        });
      });

    return () => {
      stale = true;
    };
  }, [origin, destination, departureDate, liveKey]);

  // Load Watchlist from Supabase with anonymous auth
  const reloadWatchlist = useCallback(async () => {
    if (!supabaseReady) return;
    setWatchlistLoading(true);
    setWatchlistError(null);
    try {
      const uid = await ensureAnonymousSession();
      setAuthUserId(uid);
      const rows = await listWatchedRoutes();
      setWatchedRoutes(rows);
    } catch (err: unknown) {
      setWatchlistError(
        err instanceof Error ? err.message : "Failed to initialize Supabase watchlist."
      );
    } finally {
      setWatchlistLoading(false);
    }
  }, [supabaseReady]);

  useEffect(() => {
    if (!supabaseReady) return;
    let stale = false;

    ensureAnonymousSession()
      .then(async (uid) => {
        if (stale) return;
        setAuthUserId(uid);
        const rows = await listWatchedRoutes();
        if (stale) return;
        setWatchedRoutes(rows);
        setWatchlistError(null);
      })
      .catch((err: unknown) => {
        if (stale) return;
        setWatchlistError(
          err instanceof Error ? err.message : "Failed to initialize Supabase watchlist."
        );
      })
      .finally(() => {
        if (!stale) setWatchlistLoading(false);
      });

    return () => {
      stale = true;
    };
  }, [supabaseReady]);

  // Supabase Realtime subscription
  useEffect(() => {
    if (!supabaseReady || !authUserId) return;

    const unsubscribe = subscribeToUserTelemetry({
      userId: authUserId,
      onStatusChange: setRealtimeStatus,
      onRouteInsert: (row) => {
        setWatchedRoutes((prev) =>
          prev.some((r) => r.id === row.id) ? prev : [row, ...prev]
        );
      },
      onRouteUpdate: (row) => {
        setWatchedRoutes((prev) => prev.map((r) => (r.id === row.id ? row : r)));
      },
      onRouteDelete: (oldRow) => {
        if (!oldRow.id) return;
        setWatchedRoutes((prev) => prev.filter((r) => r.id !== oldRow.id));
      },
      onActivityInsert: (log) => {
        if (selectedActivityRow && log.item_id === selectedActivityRow.id) {
          setActivityLogs((prev) =>
            prev.some((existing) => existing.id === log.id) ? prev : [log, ...prev]
          );
        }
      },
    });

    return unsubscribe;
  }, [supabaseReady, authUserId, selectedActivityRow]);

  // Sync queued offline drafts when online
  const runOfflineSync = useCallback(async () => {
    if (!supabaseReady || !isOnline || loadPendingOperations().length === 0) return;
    setSyncingDrafts(true);
    try {
      const result = await syncPendingOperations({
        fetchById: async (id) => {
          const all = await listWatchedRoutes();
          return all.find((r) => r.id === id) ?? null;
        },
        create: (data) => createWatchedRoute(data),
        update: (id, data) => updateWatchedRoute(id, data),
        remove: (id) => deleteWatchedRoute(id),
      });
      setPendingOps(result.remainingOps);
      if (result.conflicts.length > 0) {
        setActiveConflict(result.conflicts[0]);
      }
      if (result.syncedCount > 0) {
        await reloadWatchlist();
      }
    } finally {
      setSyncingDrafts(false);
    }
  }, [supabaseReady, isOnline, reloadWatchlist]);

  useEffect(() => {
    if (!isOnline || !supabaseReady || !authUserId || pendingOps.length === 0) return;
    const timer = window.setTimeout(() => {
      void runOfflineSync();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOnline, supabaseReady, authUserId, pendingOps.length, runOfflineSync]);

  // Load activity history when an item is selected
  const loadActivityFor = useCallback(
    async (row: WatchedRouteRow) => {
      setSelectedActivityRow(row);
      if (!supabaseReady) return;
      setActivityLoading(true);
      setActivityError(null);
      try {
        const logs = await listActivityLogsForItem(row.id);
        setActivityLogs(logs);
      } catch (err: unknown) {
        setActivityError(
          err instanceof Error ? err.message : "Failed to load activity history."
        );
      } finally {
        setActivityLoading(false);
      }
    },
    [supabaseReady]
  );

  // Watchlist mutations with offline fallback
  const handleCreateWatchedRoute = async (fields: PendingRouteFields) => {
    if (!supabaseReady || !isOnline) {
      const next = enqueuePendingOperation({
        localId: `draft-${Date.now()}`,
        kind: "create",
        data: fields,
        queuedAt: new Date().toISOString(),
      });
      setPendingOps(next);
      return;
    }
    const created = await createWatchedRoute(fields);
    setWatchedRoutes((prev) =>
      prev.some((r) => r.id === created.id) ? prev : [created, ...prev]
    );
  };

  const handleUpdateWatchedRoute = async (
    id: string,
    baseRow: WatchedRouteRow,
    fields: PendingRouteFields
  ) => {
    if (!supabaseReady || !isOnline) {
      const next = enqueuePendingOperation({
        localId: `draft-${Date.now()}`,
        kind: "update",
        id,
        baseUpdatedAt: baseRow.updated_at,
        baseSnapshot: {
          origin: baseRow.origin,
          destination: baseRow.destination,
          departure_date: baseRow.departure_date,
          target_price: baseRow.target_price,
          notes: baseRow.notes,
          alert_enabled: baseRow.alert_enabled,
        },
        data: fields,
        queuedAt: new Date().toISOString(),
      });
      setPendingOps(next);
      return;
    }
    const updated = await updateWatchedRoute(id, fields);
    setWatchedRoutes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleDeleteWatchedRoute = async (row: WatchedRouteRow) => {
    if (!supabaseReady || !isOnline) {
      const next = enqueuePendingOperation({
        localId: `draft-${Date.now()}`,
        kind: "delete",
        id: row.id,
        baseUpdatedAt: row.updated_at,
        queuedAt: new Date().toISOString(),
      });
      setPendingOps(next);
      return;
    }
    await deleteWatchedRoute(row.id);
    setWatchedRoutes((prev) => prev.filter((r) => r.id !== row.id));
  };

  const handleConfirmImport = async (items: ImportableRoute[]) => {
    if (!supabaseReady || !isOnline) {
      let latest = loadPendingOperations();
      for (const item of items) {
        latest = enqueuePendingOperation({
          localId: `import-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: "create",
          data: item,
          queuedAt: new Date().toISOString(),
        });
      }
      setPendingOps(latest);
      return;
    }
    const inserted = await batchInsertWatchedRoutes(items);
    setWatchedRoutes((prev) => [...inserted, ...prev]);
  };

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    const el = document.getElementById(section);
    el?.scrollIntoView({ behavior: "smooth" });
    if (typeof window !== "undefined") {
      const shareUrl = buildShareableUrl({
        origin,
        destination,
        date: departureDate,
        view: section,
        compare: compareCorridors,
      });
      window.history.replaceState(null, "", shareUrl);
    }
  };

  const handleRouteSelect = (newOrigin: string, newDest: string, newDate?: string) => {
    const cleanO = newOrigin.toUpperCase();
    const cleanD = newDest.toUpperCase();
    const cleanDate = newDate || departureDate;
    setOrigin(cleanO);
    setDestination(cleanD);
    setDepartureDate(cleanDate);
    if (typeof window !== "undefined") {
      const shareUrl = buildShareableUrl({
        origin: cleanO,
        destination: cleanD,
        date: cleanDate,
        view: activeSection,
        compare: compareCorridors,
      });
      window.history.replaceState(null, "", shareUrl);
    }
  };

  const handleCopyShareLink = async (): Promise<boolean> => {
    const url = buildShareableUrl({
      origin,
      destination,
      date: departureDate,
      view: activeSection,
      compare: compareCorridors,
    });
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        googleFlightsUrl={googleFlightsUrl}
        backendStatus={backendStatus}
        realtimeStatus={realtimeStatus}
        activeSection={activeSection}
        pendingDraftCount={pendingOps.length}
        onNavigate={handleNavigate}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onCopyShareLink={handleCopyShareLink}
      />

      <main id="main-content" className="flex-1 mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Hero Header */}
        <section aria-labelledby="hero-heading" className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <p className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                National Airfare Price Index · India Domestic Telemetry
              </p>
              <h1 id="hero-heading" className="type-40 font-bold" style={{ color: "var(--text-primary)" }}>
                Live one-way airfare telemetry and corridor watchlists
              </h1>
              <p className="type-16" style={{ color: "var(--text-muted)" }}>
                Direct Google Flights India pricing, rule-based festival demand horizons, archived Jevons index curves, and owner-scoped route alerts.
              </p>
            </div>
            <PwaManager />
          </div>
        </section>

        {/* Route Query */}
        <RouteSearch
          origin={origin}
          destination={destination}
          departureDate={departureDate}
          loading={loadingLive}
          onSearch={(o, d, dt) => handleRouteSelect(o, d, dt)}
        />

        {/* Telemetry KPI Overview */}
        <TelemetryOverview
          routeCode={routeCode}
          departureDate={departureDate}
          prediction={prediction}
          loading={loadingLive}
          error={liveError}
          onRetry={() => setLiveRetryTick((t) => t + 1)}
          onConfigureBackend={() => setSettingsOpen(true)}
        />

        {/* Carrier Quotes + Spread + Forecast */}
        <CarrierCards
          quotes={prediction?.live_carrier_quotes ?? []}
          fetchedAt={prediction?.fetched_at}
          routeCode={routeCode}
          loading={loadingLive}
          error={liveError}
          onRetry={() => setLiveRetryTick((t) => t + 1)}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FareChart
            quotes={prediction?.live_carrier_quotes ?? []}
            routeCode={routeCode}
            loading={loadingLive}
            error={liveError}
            onRetry={() => setLiveRetryTick((t) => t + 1)}
          />
          <ForecastPanel
            prediction={prediction}
            loading={loadingLive}
            error={liveError}
            onRetry={() => setLiveRetryTick((t) => t + 1)}
          />
        </div>

        {/* Historic Jevons Index & Lead-Time Curve */}
        <HistoricTrends route={routeCode} runtimeVersion={runtimeVersion} />

        {/* Side-by-Side Corridor Comparison */}
        <CorridorCompare
          corridors={compareCorridors}
          onChangeCorridors={setCompareCorridors}
          runtimeVersion={runtimeVersion}
          onConfigureBackend={() => setSettingsOpen(true)}
        />

        {/* Watchlist + Per-Route Activity Timeline */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8">
            <Watchlist
              routes={watchedRoutes}
              loading={watchlistLoading}
              error={watchlistError}
              supabaseConfigured={supabaseReady}
              isOnline={isOnline}
              pendingOps={pendingOps}
              syncing={syncingDrafts}
              selectedActivityItemId={selectedActivityRow?.id ?? null}
              liveQuotesByRouteKey={liveByRouteKey}
              onRetryLoad={() => void reloadWatchlist()}
              onCreateRoute={handleCreateWatchedRoute}
              onUpdateRoute={handleUpdateWatchedRoute}
              onDeleteRoute={handleDeleteWatchedRoute}
              onSyncPending={runOfflineSync}
              onSelectActivityItem={(row) => void loadActivityFor(row)}
              onInspectLiveRoute={(o, d, dt) => {
                handleRouteSelect(o, d, dt);
                handleNavigate("overview");
              }}
              onOpenImportExport={() => setImportExportOpen(true)}
            />
          </div>

          <div className="xl:col-span-4">
            <ActivityPanel
              selectedRouteLabel={
                selectedActivityRow
                  ? `${selectedActivityRow.origin}-${selectedActivityRow.destination} (${selectedActivityRow.departure_date})`
                  : null
              }
              logs={activityLogs}
              loading={activityLoading}
              error={activityError}
              supabaseConfigured={supabaseReady}
              onRetry={() => {
                if (selectedActivityRow) void loadActivityFor(selectedActivityRow);
              }}
            />
          </div>
        </div>
      </main>

      <footer
        className="mt-12 py-6"
        style={{ borderTop: "1px solid var(--border)", backgroundColor: "var(--surface)" }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 type-12" style={{ color: "var(--text-muted)" }}>
          <p>NAPIER 2.0 · Indicative fares sourced from Google Flights India via SerpApi. Zero synthetic prices.</p>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/rkrworks/Napier"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:opacity-80"
            >
              Repository
            </a>
            <a
              href={googleFlightsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:opacity-80"
            >
              Google Flights
            </a>
          </div>
        </div>
      </footer>

      <AssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        origin={origin}
        destination={destination}
        departureDate={departureDate}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        watchedRoutes={watchedRoutes}
        onNavigate={handleNavigate}
        onSelectRoute={(o, d, dt) => handleRouteSelect(o, d, dt)}
        onToggleTheme={toggleTheme}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenImportExport={() => setImportExportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <ConnectionSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onApplied={() => {
          setLiveRetryTick((t) => t + 1);
          void reloadWatchlist();
        }}
      />

      <ImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        existingRoutes={watchedRoutes}
        onConfirmImport={handleConfirmImport}
      />

      <ConflictResolverModal
        conflict={activeConflict}
        resolving={resolvingConflict}
        onClose={() => setActiveConflict(null)}
        onKeepServer={(conflict) => {
          const next = removePendingOperation(conflict.operation.localId);
          setPendingOps(next);
          setActiveConflict(null);
        }}
        onUseLocalDraft={async (conflict) => {
          setResolvingConflict(true);
          try {
            const updated = await updateWatchedRoute(
              conflict.operation.id,
              conflict.operation.data
            );
            setWatchedRoutes((prev) =>
              prev.map((r) => (r.id === updated.id ? updated : r))
            );
            const next = removePendingOperation(conflict.operation.localId);
            setPendingOps(next);
            setActiveConflict(null);
          } finally {
            setResolvingConflict(false);
          }
        }}
      />
    </div>
  );
}
