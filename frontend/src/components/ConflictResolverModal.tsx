"use client";

import { AlertTriangle, X } from "lucide-react";
import type { SyncConflict } from "@/lib/offlineDrafts";
import { inr } from "@/lib/format";

interface ConflictResolverModalProps {
  conflict: SyncConflict | null;
  resolving: boolean;
  onKeepServer: (conflict: SyncConflict) => void;
  onUseLocalDraft: (conflict: SyncConflict) => void;
  onClose: () => void;
}

export default function ConflictResolverModal({
  conflict,
  resolving,
  onKeepServer,
  onUseLocalDraft,
  onClose,
}: ConflictResolverModalProps) {
  if (!conflict) return null;

  const { operation, serverRow } = conflict;
  const fields: { label: string; serverVal: string; localVal: string }[] = [
    {
      label: "Corridor",
      serverVal: `${serverRow.origin}-${serverRow.destination}`,
      localVal: `${operation.data.origin}-${operation.data.destination}`,
    },
    {
      label: "Departure Date",
      serverVal: serverRow.departure_date,
      localVal: operation.data.departure_date,
    },
    {
      label: "Target Price",
      serverVal: serverRow.target_price ? inr(serverRow.target_price) : "None",
      localVal: operation.data.target_price ? inr(operation.data.target_price) : "None",
    },
    {
      label: "Alerts",
      serverVal: serverRow.alert_enabled ? "Enabled" : "Paused",
      localVal: operation.data.alert_enabled ? "Enabled" : "Paused",
    },
    {
      label: "Notes",
      serverVal: serverRow.notes || "—",
      localVal: operation.data.notes || "—",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="conflict-modal-title"
        className="surface-card w-full max-w-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "var(--warning)" }} strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 id="conflict-modal-title" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
                Sync Conflict Detected
              </h3>
              <p className="type-14 mt-1" style={{ color: "var(--text-muted)" }}>
                This watched route was updated on another session while you were offline. Choose which version to keep.
              </p>
            </div>
          </div>

          <button type="button" onClick={onClose} aria-label="Close conflict dialog" className="interactive-icon-btn">
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="surface-raised p-4 space-y-3">
            <div>
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                Server Version
              </span>
              <p className="font-mono-data type-12 mt-0.5" style={{ color: "var(--text-muted)" }}>
                Updated {new Date(serverRow.updated_at).toLocaleString()}
              </p>
            </div>
            <dl className="space-y-2">
              {fields.map((f) => (
                <div key={`srv-${f.label}`} className="flex justify-between gap-2 type-14">
                  <dt style={{ color: "var(--text-muted)" }}>{f.label}</dt>
                  <dd className="font-mono-data font-medium text-right" style={{ color: "var(--text-primary)" }}>
                    {f.serverVal}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div
            className="surface-raised p-4 space-y-3"
            style={{ borderColor: "var(--warning)" }}
          >
            <div>
              <span className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--warning)" }}>
                Your Local Draft
              </span>
              <p className="font-mono-data type-12 mt-0.5" style={{ color: "var(--text-muted)" }}>
                Queued {new Date(operation.queuedAt).toLocaleString()}
              </p>
            </div>
            <dl className="space-y-2">
              {fields.map((f) => {
                const differs = f.serverVal !== f.localVal;
                return (
                  <div key={`loc-${f.label}`} className="flex justify-between gap-2 type-14">
                    <dt style={{ color: "var(--text-muted)" }}>{f.label}</dt>
                    <dd
                      className="font-mono-data font-medium text-right"
                      style={{ color: differs ? "var(--warning)" : "var(--text-primary)" }}
                    >
                      {f.localVal}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
          <button
            type="button"
            disabled={resolving}
            onClick={() => onKeepServer(conflict)}
            className="secondary-action-btn"
          >
            Keep Server Version
          </button>
          <button
            type="button"
            disabled={resolving}
            onClick={() => onUseLocalDraft(conflict)}
            className="primary-action-btn"
          >
            Overwrite with Local Draft
          </button>
        </div>
      </div>
    </div>
  );
}
