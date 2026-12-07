"use client";

import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

export function SkeletonView({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="skeleton-pulse h-12 w-full"
          style={{ opacity: 1 - i * 0.12 }}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div
      className="surface-raised flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"
      role="status"
    >
      <div
        className="flex h-11 w-11 items-center justify-center rounded-lg"
        style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
      >
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <p className="type-16 font-semibold" style={{ color: "var(--text-primary)" }}>
          {title}
        </p>
        <p className="type-14" style={{ color: "var(--text-muted)" }}>
          {description}
        </p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
  retryLabel = "Retry",
  secondaryAction,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  secondaryAction?: ReactNode;
}) {
  return (
    <div
      className="rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      role="alert"
      style={{
        backgroundColor: "var(--danger-soft)",
        border: "1px solid var(--danger)",
      }}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "var(--danger)" }} strokeWidth={1.75} />
        <div className="space-y-1">
          <p className="type-16 font-semibold" style={{ color: "var(--text-primary)" }}>
            {title}
          </p>
          <p className="type-14" style={{ color: "var(--text-muted)" }}>
            {message}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onRetry ? (
          <button type="button" onClick={onRetry} className="secondary-action-btn">
            <RotateCw className="h-4 w-4" strokeWidth={1.75} />
            <span>{retryLabel}</span>
          </button>
        ) : null}
        {secondaryAction}
      </div>
    </div>
  );
}
