export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface ActivityFieldDiff {
  from: Json;
  to: Json;
}

export type ActivityChangesMap = Record<string, ActivityFieldDiff>;

export interface Database {
  public: {
    Tables: {
      fare_cache: {
        Row: {
          cache_key: string;
          payload: Json;
          expires_at: string;
        };
        Insert: {
          cache_key: string;
          payload: Json;
          expires_at: string;
        };
        Update: {
          cache_key?: string;
          payload?: Json;
          expires_at?: string;
        };
        Relationships: [];
      };
      raw_flight_prices: {
        Row: {
          id: number;
          route_code: string;
          origin: string;
          destination: string;
          lead_time_days: number;
          price: number;
          departure_date: string;
          scraped_at: string | null;
        };
        Insert: {
          id?: number;
          route_code: string;
          origin: string;
          destination: string;
          lead_time_days: number;
          price: number;
          departure_date: string;
          scraped_at?: string | null;
        };
        Update: {
          id?: number;
          route_code?: string;
          origin?: string;
          destination?: string;
          lead_time_days?: number;
          price?: number;
          departure_date?: string;
          scraped_at?: string | null;
        };
        Relationships: [];
      };
      airfare_index_metrics: {
        Row: {
          id: number;
          calculation_date: string;
          route_code: string;
          lead_time_days: number;
          sample_count: number;
          avg_base_fare: number;
          avg_total_fare: number;
          jevons_index_value: number;
          mom_change_pct: number;
        };
        Insert: {
          id?: number;
          calculation_date: string;
          route_code: string;
          lead_time_days: number;
          sample_count: number;
          avg_base_fare: number;
          avg_total_fare: number;
          jevons_index_value: number;
          mom_change_pct: number;
        };
        Update: {
          id?: number;
          calculation_date?: string;
          route_code?: string;
          lead_time_days?: number;
          sample_count?: number;
          avg_base_fare?: number;
          avg_total_fare?: number;
          jevons_index_value?: number;
          mom_change_pct?: number;
        };
        Relationships: [];
      };
      watched_routes: {
        Row: {
          id: string;
          user_id: string;
          origin: string;
          destination: string;
          departure_date: string;
          target_price: number | null;
          notes: string;
          alert_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          origin: string;
          destination: string;
          departure_date: string;
          target_price?: number | null;
          notes?: string;
          alert_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          origin?: string;
          destination?: string;
          departure_date?: string;
          target_price?: number | null;
          notes?: string;
          alert_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          item_id: string;
          actor_id: string;
          action: "INSERT" | "UPDATE" | "DELETE";
          changes: ActivityChangesMap;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type WatchedRouteRow = Database["public"]["Tables"]["watched_routes"]["Row"];
export type WatchedRouteInsert = Database["public"]["Tables"]["watched_routes"]["Insert"];
export type WatchedRouteUpdate = Database["public"]["Tables"]["watched_routes"]["Update"];
export type ActivityLogRow = Database["public"]["Tables"]["activity_logs"]["Row"];
export type AirfareIndexMetricRow = Database["public"]["Tables"]["airfare_index_metrics"]["Row"];
