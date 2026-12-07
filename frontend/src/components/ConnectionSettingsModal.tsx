"use client";

import { useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, Database, RotateCcw, Server, X } from "lucide-react";
import {
  clearRuntimeConfig,
  getRuntimeApiUrl,
  getRuntimeSupabaseConfig,
  normalizeHttpUrl,
  saveRuntimeConfig,
} from "@/lib/runtimeConfig";
import { resetSupabaseClient } from "@/lib/supabase/client";

interface ConnectionSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
}

export default function ConnectionSettingsModal({
  open,
  onClose,
  onApplied,
}: ConnectionSettingsModalProps) {
  if (!open) return null;
  return <ConnectionSettingsDialog onClose={onClose} onApplied={onApplied} />;
}

function ConnectionSettingsDialog({
  onClose,
  onApplied,
}: {
  onClose: () => void;
  onApplied: () => void;
}) {
  const headingId = useId();
  const apiInputId = useId();
  const supaUrlId = useId();
  const supaAnonId = useId();

  const buildApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || "";
  const buildSupaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";

  const [apiUrl, setApiUrl] = useState(() => getRuntimeApiUrl() ?? buildApiUrl);
  const [supabaseUrl, setSupabaseUrl] = useState(
    () => getRuntimeSupabaseConfig()?.url ?? buildSupaUrl
  );
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(
    () => getRuntimeSupabaseConfig()?.anonKey ?? ""
  );

  const [testing, setTesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleTestHealth = async () => {
    const clean = normalizeHttpUrl(apiUrl);
    if (!clean) {
      setTestFeedback({
        ok: false,
        message: "Enter a valid http:// or https:// backend URL first.",
      });
      return;
    }

    setTesting(true);
    setTestFeedback(null);
    try {
      const res = await fetch(`${clean}/health`, { cache: "no-store" });
      if (!res.ok) {
        setTestFeedback({
          ok: false,
          message: `Backend returned HTTP ${res.status}. Verify the FastAPI service URL and ALLOWED_ORIGINS.`,
        });
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      setTestFeedback({
        ok: true,
        message: `Connected (${data.status ?? "ok"}). Click Save & Reconnect to load live fares.`,
      });
    } catch {
      setTestFeedback({
        ok: false,
        message: "Request blocked or unreachable. Check that the backend is awake and CORS ALLOWED_ORIGINS includes this site.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedApi = apiUrl.trim();
    if (trimmedApi && !normalizeHttpUrl(trimmedApi)) {
      setFormError("Backend URL must start with http:// or https://.");
      return;
    }

    const trimmedSupaUrl = supabaseUrl.trim();
    const trimmedAnon = supabaseAnonKey.trim();
    if ((trimmedSupaUrl && !trimmedAnon) || (!trimmedSupaUrl && trimmedAnon)) {
      setFormError("Provide both Supabase URL and public Anon Key, or leave both blank.");
      return;
    }
    if (trimmedSupaUrl && !normalizeHttpUrl(trimmedSupaUrl)) {
      setFormError("Supabase URL must start with https:// or http://.");
      return;
    }

    saveRuntimeConfig({
      apiUrl: trimmedApi,
      supabaseUrl: trimmedSupaUrl,
      supabaseAnonKey: trimmedAnon,
    });
    resetSupabaseClient();
    onApplied();
    onClose();
  };

  const handleReset = () => {
    clearRuntimeConfig();
    resetSupabaseClient();
    setApiUrl(buildApiUrl);
    setSupabaseUrl(buildSupaUrl);
    setSupabaseAnonKey("");
    setFormError(null);
    setTestFeedback(null);
    onApplied();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id={headingId} className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Backend &amp; Supabase Connections
            </h2>
            <p className="type-14" style={{ color: "var(--text-muted)" }}>
              Connect this browser session immediately or configure permanent build environment variables.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close connection settings"
            className="interactive-icon-btn shrink-0"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor={apiInputId}
              className="flex items-center gap-1.5 type-12 font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Server className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>FastAPI Backend URL (Live Quotes &amp; Copilot)</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={apiInputId}
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://your-service.onrender.com"
                className="napier-input font-mono-data flex-1"
              />
              <button
                type="button"
                onClick={handleTestHealth}
                disabled={testing}
                className="secondary-action-btn shrink-0"
              >
                {testing ? "Testing..." : "Test /health"}
              </button>
            </div>
            <p className="type-12" style={{ color: "var(--text-muted)" }}>
              Build env <code className="font-mono-data">NEXT_PUBLIC_API_URL</code>:{" "}
              {buildApiUrl ? (
                <span className="font-mono-data" style={{ color: "var(--success)" }}>
                  {buildApiUrl}
                </span>
              ) : (
                <span>Not baked into this build (using browser runtime override)</span>
              )}
            </p>
          </div>

          {testFeedback ? (
            <div
              className="rounded-lg p-3 flex items-start gap-2.5 type-12"
              role="status"
              style={{
                backgroundColor: testFeedback.ok ? "var(--success-soft)" : "var(--danger-soft)",
                border: `1px solid ${testFeedback.ok ? "var(--success)" : "var(--danger)"}`,
                color: "var(--text-primary)",
              }}
            >
              {testFeedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--success)" }} />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--danger)" }} />
              )}
              <span>{testFeedback.message}</span>
            </div>
          ) : null}

          <div
            className="surface-raised p-4 space-y-3"
          >
            <div className="flex items-center gap-1.5 type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              <Database className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Supabase Public Endpoints (Optional Runtime Override)</span>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label htmlFor={supaUrlId} className="block type-12 mb-1" style={{ color: "var(--text-muted)" }}>
                  Supabase Project URL
                </label>
                <input
                  id={supaUrlId}
                  type="url"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  placeholder="https://your-project.supabase.co"
                  className="napier-input font-mono-data"
                />
              </div>
              <div>
                <label htmlFor={supaAnonId} className="block type-12 mb-1" style={{ color: "var(--text-muted)" }}>
                  Supabase Public Anon Key
                </label>
                <input
                  id={supaAnonId}
                  type="text"
                  value={supabaseAnonKey}
                  onChange={(e) => setSupabaseAnonKey(e.target.value)}
                  placeholder="eyJ... (public anon key only, never service_role)"
                  className="napier-input font-mono-data"
                />
              </div>
            </div>
          </div>

          <div
            className="rounded-lg p-3 type-12 space-y-1"
            style={{
              backgroundColor: "var(--surface-raised)",
              border: "1px solid var(--border)",
              color: "var(--text-muted)",
            }}
          >
            <p className="font-semibold" style={{ color: "var(--text-primary)" }}>
              For all visitors (Vercel &amp; GitHub Pages builds):
            </p>
            <p>
              Set <code className="font-mono-data">NEXT_PUBLIC_API_URL</code>,{" "}
              <code className="font-mono-data">NEXT_PUBLIC_SUPABASE_URL</code>, and{" "}
              <code className="font-mono-data">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel Environment Variables (or GitHub Actions Variables) and redeploy so Next.js bakes them into the static bundle.
            </p>
          </div>

          {formError ? (
            <p className="type-12 font-medium" role="alert" style={{ color: "var(--danger)" }}>
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button type="button" onClick={handleReset} className="secondary-action-btn">
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Reset Overrides</span>
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="secondary-action-btn">
                Cancel
              </button>
              <button type="submit" className="primary-action-btn">
                Save &amp; Reconnect
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
