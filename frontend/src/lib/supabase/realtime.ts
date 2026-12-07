import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "./client";
import type { ActivityLogRow, WatchedRouteRow } from "./database.types";

export type RealtimeStatus = "LIVE" | "CONNECTING" | "OFFLINE" | "UNCONFIGURED";

export interface RealtimeHandlers {
  userId: string;
  onRouteInsert?: (row: WatchedRouteRow) => void;
  onRouteUpdate?: (row: WatchedRouteRow) => void;
  onRouteDelete?: (oldRow: Partial<WatchedRouteRow>) => void;
  onActivityInsert?: (log: ActivityLogRow) => void;
  onStatusChange?: (status: RealtimeStatus) => void;
}

export function subscribeToUserTelemetry(handlers: RealtimeHandlers): () => void {
  if (!isSupabaseConfigured()) {
    handlers.onStatusChange?.("UNCONFIGURED");
    return () => {};
  }

  const supabase = getSupabaseClient();
  handlers.onStatusChange?.("CONNECTING");

  const channel: RealtimeChannel = supabase
    .channel(`napier-user-${handlers.userId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "watched_routes",
        filter: `user_id=eq.${handlers.userId}`,
      },
      (payload) => {
        if (payload.eventType === "INSERT" && payload.new) {
          handlers.onRouteInsert?.(payload.new as WatchedRouteRow);
        } else if (payload.eventType === "UPDATE" && payload.new) {
          handlers.onRouteUpdate?.(payload.new as WatchedRouteRow);
        } else if (payload.eventType === "DELETE" && payload.old) {
          handlers.onRouteDelete?.(payload.old as Partial<WatchedRouteRow>);
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "activity_logs",
        filter: `actor_id=eq.${handlers.userId}`,
      },
      (payload) => {
        if (payload.new) {
          handlers.onActivityInsert?.(payload.new as ActivityLogRow);
        }
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        handlers.onStatusChange?.("LIVE");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        handlers.onStatusChange?.("OFFLINE");
      } else {
        handlers.onStatusChange?.("CONNECTING");
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
