"use client";

import { Activity, Clock } from "lucide-react";
import type { ActivityLogRow } from "@/lib/supabase/database.types";
import { EmptyState, ErrorState, SkeletonView } from "./ViewState";

interface ActivityPanelProps {
  selectedRouteLabel: string | null;
  logs: ActivityLogRow[];
  loading: boolean;
  error: string | null;
  supabaseConfigured: boolean;
  onRetry: () => void;
}

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "empty";
  if (typeof val === "boolean") return val ? "enabled" : "paused";
  return String(val);
}

export default function ActivityPanel({
  selectedRouteLabel,
  logs,
  loading,
  error,
  supabaseConfigured,
  onRetry,
}: ActivityPanelProps) {
  return (
    <section aria-labelledby="activity-heading" className="surface-card p-5 sm:p-6 space-y-4">
      <div
        className="flex items-center justify-between gap-2 pb-3"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5" style={{ color: "var(--accent)" }} strokeWidth={1.75} aria-hidden="true" />
          <div>
            <h3 id="activity-heading" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Activity Timeline
            </h3>
            <p className="type-12" style={{ color: "var(--text-muted)" }}>
              {selectedRouteLabel
                ? `Trigger-verified audit history for ${selectedRouteLabel}`
                : "Select a watched route to inspect field-level history"}
            </p>
          </div>
        </div>
      </div>

      {!supabaseConfigured ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Supabase activity logs unavailable"
          description="Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to record and inspect trigger-verified activity history."
        />
      ) : !selectedRouteLabel ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No watched route selected"
          description="Click History on any watched corridor to inspect who changed what and when."
        />
      ) : loading ? (
        <SkeletonView rows={3} />
      ) : error ? (
        <ErrorState title="Could not load activity history" message={error} onRetry={onRetry} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          title="No audit events yet"
          description={`No recorded changes were found for ${selectedRouteLabel}.`}
        />
      ) : (
        <ol className="space-y-3" aria-label="Activity timeline events">
          {logs.map((entry) => {
            const entries = Object.entries(entry.changes ?? {});
            const actionColor =
              entry.action === "INSERT"
                ? "var(--success)"
                : entry.action === "DELETE"
                ? "var(--danger)"
                : "var(--accent)";
            return (
              <li key={entry.id} className="surface-raised p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-data type-12 font-bold" style={{ color: actionColor }}>
                      {entry.action}
                    </span>
                    <span className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                      Actor {entry.actor_id.slice(0, 8)}
                    </span>
                  </div>
                  <time className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                    {new Date(entry.created_at).toLocaleString()}
                  </time>
                </div>

                {entries.length > 0 ? (
                  <ul className="space-y-1">
                    {entries.map(([field, diff]) => (
                      <li key={field} className="type-12 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-data font-semibold" style={{ color: "var(--text-primary)" }}>
                          {field}:
                        </span>
                        <span className="font-mono-data" style={{ color: "var(--text-muted)" }}>
                          {formatDiffValue(diff?.from)}
                        </span>
                        <span style={{ color: "var(--text-muted)" }}>→</span>
                        <span className="font-mono-data font-medium" style={{ color: "var(--accent)" }}>
                          {formatDiffValue(diff?.to)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
