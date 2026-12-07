import type { WatchedRouteRow } from "./supabase/database.types";

const FORM_DRAFT_KEY = "napier-watchlist-form-draft";
const PENDING_QUEUE_KEY = "napier-watchlist-pending-sync";

export interface WatchlistFormDraft {
  editingId: string | null;
  origin: string;
  destination: string;
  departure_date: string;
  target_price: string;
  notes: string;
  alert_enabled: boolean;
  savedAt: string;
}

export interface PendingRouteFields {
  origin: string;
  destination: string;
  departure_date: string;
  target_price: number | null;
  notes: string;
  alert_enabled: boolean;
}

export type PendingOperation =
  | {
      localId: string;
      kind: "create";
      data: PendingRouteFields;
      queuedAt: string;
    }
  | {
      localId: string;
      kind: "update";
      id: string;
      baseUpdatedAt: string;
      baseSnapshot: PendingRouteFields;
      data: PendingRouteFields;
      queuedAt: string;
    }
  | {
      localId: string;
      kind: "delete";
      id: string;
      baseUpdatedAt: string;
      queuedAt: string;
    };

export interface SyncConflict {
  operation: Extract<PendingOperation, { kind: "update" }>;
  serverRow: WatchedRouteRow;
}

export function loadFormDraft(): WatchlistFormDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FORM_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WatchlistFormDraft;
  } catch {
    return null;
  }
}

export function saveFormDraft(draft: WatchlistFormDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!draft) {
      localStorage.removeItem(FORM_DRAFT_KEY);
    } else {
      localStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draft));
    }
  } catch {
    /* ignore quota errors */
  }
}

export function loadPendingOperations(): PendingOperation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingOperation[]) : [];
  } catch {
    return [];
  }
}

export function savePendingOperations(ops: PendingOperation[]): void {
  if (typeof window === "undefined") return;
  try {
    if (ops.length === 0) {
      localStorage.removeItem(PENDING_QUEUE_KEY);
    } else {
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(ops));
    }
  } catch {
    /* ignore quota errors */
  }
}

export function enqueuePendingOperation(op: PendingOperation): PendingOperation[] {
  const existing = loadPendingOperations();
  const filtered =
    op.kind === "update" || op.kind === "delete"
      ? existing.filter((item) => !("id" in item && item.id === op.id))
      : existing;
  const next = [...filtered, op];
  savePendingOperations(next);
  return next;
}

export function removePendingOperation(localId: string): PendingOperation[] {
  const next = loadPendingOperations().filter((op) => op.localId !== localId);
  savePendingOperations(next);
  return next;
}

export function hasServerConflict(
  op: Extract<PendingOperation, { kind: "update" }>,
  serverRow: WatchedRouteRow
): boolean {
  if (serverRow.updated_at === op.baseUpdatedAt) return false;
  return (
    serverRow.origin !== op.baseSnapshot.origin ||
    serverRow.destination !== op.baseSnapshot.destination ||
    serverRow.departure_date !== op.baseSnapshot.departure_date ||
    serverRow.target_price !== op.baseSnapshot.target_price ||
    serverRow.notes !== op.baseSnapshot.notes ||
    serverRow.alert_enabled !== op.baseSnapshot.alert_enabled
  );
}

export interface SyncAdapter {
  fetchById: (id: string) => Promise<WatchedRouteRow | null>;
  create: (data: PendingRouteFields) => Promise<WatchedRouteRow>;
  update: (id: string, data: PendingRouteFields) => Promise<WatchedRouteRow>;
  remove: (id: string) => Promise<void>;
}

export interface SyncRunResult {
  syncedCount: number;
  conflicts: SyncConflict[];
  remainingOps: PendingOperation[];
  error: string | null;
}

export async function syncPendingOperations(adapter: SyncAdapter): Promise<SyncRunResult> {
  const ops = loadPendingOperations();
  if (ops.length === 0) {
    return { syncedCount: 0, conflicts: [], remainingOps: [], error: null };
  }

  let syncedCount = 0;
  const conflicts: SyncConflict[] = [];
  const remaining: PendingOperation[] = [];
  let error: string | null = null;

  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    try {
      if (op.kind === "create") {
        await adapter.create(op.data);
        syncedCount += 1;
      } else if (op.kind === "update") {
        const serverRow = await adapter.fetchById(op.id);
        if (!serverRow) {
          // Row deleted remotely; surface conflict? Recreate cleanly if desired or drop; keep non-destructive: recreate as create or skip.
          await adapter.create(op.data);
          syncedCount += 1;
        } else if (hasServerConflict(op, serverRow)) {
          conflicts.push({ operation: op, serverRow });
          remaining.push(op);
        } else {
          await adapter.update(op.id, op.data);
          syncedCount += 1;
        }
      } else if (op.kind === "delete") {
        await adapter.remove(op.id);
        syncedCount += 1;
      }
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : "Sync failed while reconnecting.";
      remaining.push(...ops.slice(i));
      break;
    }
  }

  savePendingOperations(remaining);
  return { syncedCount, conflicts, remainingOps: remaining, error };
}
