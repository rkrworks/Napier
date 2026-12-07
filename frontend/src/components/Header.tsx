"use client";

import { useState } from "react";
import {
  Command,
  ExternalLink,
  Menu,
  Moon,
  Plane,
  Share2,
  Sparkles,
  Sun,
  X,
  Check,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useIsDark, toggleTheme } from "@/lib/theme";
import type { RealtimeStatus } from "@/lib/supabase/realtime";
import type { AppSection } from "@/lib/shareUrl";

export type BackendStatus = "checking" | "live" | "unavailable" | "unconfigured";

interface HeaderProps {
  googleFlightsUrl: string | null;
  backendStatus: BackendStatus;
  realtimeStatus: RealtimeStatus;
  activeSection: AppSection;
  pendingDraftCount: number;
  onNavigate: (section: AppSection) => void;
  onOpenCommandPalette: () => void;
  onOpenAssistant: () => void;
  onOpenSettings?: () => void;
  onCopyShareLink: () => Promise<boolean>;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "carriers", label: "Live Fares" },
  { id: "forecast", label: "Forecast" },
  { id: "trends", label: "Index & Lead Time" },
  { id: "compare", label: "Compare" },
  { id: "watchlist", label: "Watchlist" },
];

export default function Header({
  googleFlightsUrl,
  backendStatus,
  realtimeStatus,
  activeSection,
  pendingDraftCount,
  onNavigate,
  onOpenCommandPalette,
  onOpenAssistant,
  onOpenSettings,
  onCopyShareLink,
}: HeaderProps) {
  const isDark = useIsDark();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await onCopyShareLink();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const backendBadge = {
    live: { label: "API Live", color: "var(--success)", bg: "var(--success-soft)" },
    checking: { label: "Checking API", color: "var(--text-muted)", bg: "var(--surface-raised)" },
    unavailable: { label: "API Offline", color: "var(--warning)", bg: "var(--warning-soft)" },
    unconfigured: { label: "API Unset", color: "var(--warning)", bg: "var(--warning-soft)" },
  }[backendStatus];

  const rtBadge = {
    LIVE: { label: "Realtime", color: "var(--success)" },
    CONNECTING: { label: "Syncing", color: "var(--warning)" },
    OFFLINE: { label: "Offline", color: "var(--danger)" },
    UNCONFIGURED: { label: "Local Only", color: "var(--text-muted)" },
  }[realtimeStatus];

  return (
    <header
      className="sticky top-0 z-40 w-full"
      style={{
        backgroundColor: "var(--surface)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("overview");
            }}
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none"
          >
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
            >
              <Plane className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display type-20 font-bold" style={{ color: "var(--text-primary)" }}>
                  NAPIER
                </span>
                <span
                  className="hidden sm:inline-block font-mono-data type-12 rounded px-1.5 py-0.5 font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  2.0
                </span>
              </div>
              <p className="hidden sm:block type-12 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                Airfare Index &amp; Telemetry
              </p>
            </div>
          </a>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1 min-w-0" aria-label="Primary sections">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                aria-current={isActive ? "page" : undefined}
                className="napier-transition rounded-lg px-2.5 py-2 type-14 font-medium whitespace-nowrap"
                style={{
                  backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                  color: isActive ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Search commands and routes (Ctrl+K)"
            title="Command palette (Ctrl+K)"
            className="secondary-action-btn px-2.5 sm:px-3"
          >
            <Command className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden md:inline type-14">Search</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? "Share link copied" : "Share route link"}
            title="Copy shareable link"
            className="hidden sm:inline-flex interactive-icon-btn px-2.5 gap-1.5"
          >
            {copied ? (
              <Check className="h-4 w-4" style={{ color: "var(--success)" }} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="hidden 2xl:inline type-14">{copied ? "Share copied" : "Share"}</span>
          </button>
          {googleFlightsUrl ? (
            <a
              href={googleFlightsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Google Flights India"
              title="Open on Google Flights India"
              className="hidden xl:inline-flex secondary-action-btn px-3"
            >
              <span>Google Flights</span>
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </a>
          ) : null}

          <button
            type="button"
            onClick={onOpenAssistant}
            aria-label="Copilot AI route assistant"
            className="primary-action-btn px-2.5 sm:px-3"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Copilot</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="interactive-icon-btn"
          >
            {isDark ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
            className="lg:hidden interactive-icon-btn"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Compact live status bar */}
      <div
        className="w-full"
        style={{ backgroundColor: "var(--surface-raised)", borderTop: "1px solid var(--border)" }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8 type-12">
          <div className="flex flex-wrap items-center gap-3">
            {onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Configure backend and Supabase endpoints"
                className="inline-flex items-center gap-1.5 font-medium underline decoration-dotted underline-offset-4 hover:opacity-80"
                style={{ color: backendBadge.color }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: backendBadge.color }}
                  aria-hidden="true"
                />
                <span>{backendBadge.label}</span>
                {backendStatus === "unconfigured" || backendStatus === "unavailable" ? (
                  <span style={{ color: "var(--accent)" }}>(Connect)</span>
                ) : null}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: backendBadge.color }}>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: backendBadge.color }}
                  aria-hidden="true"
                />
                {backendBadge.label}
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: rtBadge.color }}>
              {realtimeStatus === "OFFLINE" ? (
                <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>Realtime: {rtBadge.label}</span>
            </span>
          </div>

          {pendingDraftCount > 0 ? (
            <span className="font-mono-data font-medium" style={{ color: "var(--warning)" }}>
              {pendingDraftCount} offline draft(s) queued
            </span>
          ) : (
            <span className="hidden sm:inline" style={{ color: "var(--text-muted)" }}>
              Press Ctrl+K for command palette
            </span>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <nav
          className="lg:hidden px-4 pb-4 pt-2 space-y-1"
          style={{ borderTop: "1px solid var(--border)", backgroundColor: "var(--surface)" }}
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                aria-current={isActive ? "page" : undefined}
                className="flex min-h-[44px] items-center rounded-lg px-3 py-2 type-14 font-medium"
                style={{
                  backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                  color: isActive ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {item.label}
              </a>
            );
          })}
          <button
            type="button"
            onClick={handleCopy}
            className="sm:hidden flex w-full min-h-[44px] items-center justify-between rounded-lg px-3 py-2 type-14 font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            <span>{copied ? "Share link copied" : "Copy Shareable Link"}</span>
            <Share2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          {googleFlightsUrl ? (
            <a
              href={googleFlightsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 type-14 font-medium"
              style={{ color: "var(--accent)" }}
            >
              <span>Verify on Google Flights</span>
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </a>
          ) : null}
        </nav>
      ) : null}
    </header>
  );
}
