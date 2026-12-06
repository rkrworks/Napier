import { ensureAnonymousSession, getSupabaseClient, SupabaseQueryError } from "./client";
import type {
  ActivityLogRow,
  AirfareIndexMetricRow,
  WatchedRouteInsert,
  WatchedRouteRow,
  WatchedRouteUpdate,
} from "./database.types";

function toQueryError(context: string, err: { message: string; code?: string; details?: string }): SupabaseQueryError {
  return new SupabaseQueryError(`${context}: ${err.message}`, err.code, err.details);
}

export async function listWatchedRoutes(): Promise<WatchedRouteRow[]> {
  await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("watched_routes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw toQueryError("Unable to load watched routes", error);
  }
  return data;
}

export async function createWatchedRoute(
  input: Omit<WatchedRouteInsert, "id" | "user_id" | "created_at" | "updated_at">
): Promise<WatchedRouteRow> {
  const userId = await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const payload: WatchedRouteInsert = {
    user_id: userId,
    origin: input.origin.toUpperCase(),
    destination: input.destination.toUpperCase(),
    departure_date: input.departure_date,
    target_price: input.target_price ?? null,
    notes: input.notes ?? "",
    alert_enabled: input.alert_enabled ?? true,
  };

  const { data, error } = await supabase
    .from("watched_routes")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    throw toQueryError("Unable to create watched route", error);
  }
  return data;
}

export async function updateWatchedRoute(
  id: string,
  patch: Omit<WatchedRouteUpdate, "id" | "user_id" | "created_at" | "updated_at">
): Promise<WatchedRouteRow> {
  await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const normalized: WatchedRouteUpdate = {
    ...patch,
    ...(patch.origin ? { origin: patch.origin.toUpperCase() } : {}),
    ...(patch.destination ? { destination: patch.destination.toUpperCase() } : {}),
  };

  const { data, error } = await supabase
    .from("watched_routes")
    .update(normalized)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    throw toQueryError("Unable to update watched route", error);
  }
  return data;
}

export async function deleteWatchedRoute(id: string): Promise<void> {
  await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("watched_routes")
    .delete()
    .eq("id", id);

  if (error) {
    throw toQueryError("Unable to delete watched route", error);
  }
}

export async function batchInsertWatchedRoutes(
  items: Omit<WatchedRouteInsert, "id" | "user_id" | "created_at" | "updated_at">[]
): Promise<WatchedRouteRow[]> {
  if (items.length === 0) return [];
  const userId = await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const rows: WatchedRouteInsert[] = items.map((item) => ({
    user_id: userId,
    origin: item.origin.toUpperCase(),
    destination: item.destination.toUpperCase(),
    departure_date: item.departure_date,
    target_price: item.target_price ?? null,
    notes: item.notes ?? "",
    alert_enabled: item.alert_enabled ?? true,
  }));

  const { data, error } = await supabase
    .from("watched_routes")
    .insert(rows)
    .select("*");

  if (error) {
    throw toQueryError("Unable to import watched routes", error);
  }
  return data;
}

export async function listActivityLogsForItem(itemId: string): Promise<ActivityLogRow[]> {
  await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("activity_logs")
    .select("*")
    .eq("item_id", itemId)
    .order("created_at", { ascending: false });

  if (error) {
    throw toQueryError("Unable to load activity history", error);
  }
  return data;
}

export async function listRecentActivityLogs(limit = 50): Promise<ActivityLogRow[]> {
  await ensureAnonymousSession();
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw toQueryError("Unable to load activity logs", error);
  }
  return data;
}

export async function listIndexMetricsDirect(
  routeCode: string,
  leadTimeDays: number
): Promise<AirfareIndexMetricRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("airfare_index_metrics")
    .select("*")
    .eq("route_code", routeCode.toUpperCase())
    .eq("lead_time_days", leadTimeDays)
    .order("calculation_date", { ascending: true });

  if (error) {
    throw toQueryError("Unable to load archived Jevons index metrics", error);
  }
  return data;
}
