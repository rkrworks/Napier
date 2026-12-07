"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Bot, Loader2, Send, Sparkles, User, X } from "lucide-react";
import { isApiConfigured, sendAssistantChat } from "@/lib/api";
import MarkdownContent from "./MarkdownContent";
import { ErrorState } from "./ViewState";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  badge?: string;
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  origin: string;
  destination: string;
  departureDate: string;
}

const DEFAULT_SUGGESTIONS = [
  "Should I book today or wait until Friday?",
  "How much will prices surge around Diwali?",
  "Which carrier is offering the best price right now?",
];

export default function AssistantDrawer({
  open,
  onClose,
  origin,
  destination,
  departureDate,
}: AssistantDrawerProps) {
  const routeKey = `${origin}-${destination}-${departureDate}`;
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [messagesByRoute, setMessagesByRoute] = useState<Record<string, Message[]>>({});

  const inputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputId = useId();

  const messages: Message[] = messagesByRoute[routeKey] ?? [
    {
      id: `init-${routeKey}`,
      role: "assistant",
      badge: "COPILOT_READY",
      content: `Ask about **${origin}-${destination}** (${departureDate}) fare dispersion, carrier pricing, or holiday demand multipliers.`,
    },
  ];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const sendMessage = async (textToSend?: string) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || loading) return;

    if (!isApiConfigured()) {
      setLastError("NEXT_PUBLIC_API_URL is not configured. Live AI Copilot requires the backend API.");
      setLastFailedPrompt(clean);
      return;
    }

    setInput("");
    setLastError(null);
    setLastFailedPrompt(null);

    const userMsg: Message = { id: `u-${Date.now()}`, role: "user", content: clean };
    setMessagesByRoute((prev) => ({
      ...prev,
      [routeKey]: [...(prev[routeKey] ?? messages), userMsg],
    }));

    setLoading(true);
    try {
      const res = await sendAssistantChat({
        message: clean,
        origin,
        destination,
        date: departureDate,
      });
      const assistantMsg: Message = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.markdown_advice,
        badge: res.status_badge,
      };
      setMessagesByRoute((prev) => ({
        ...prev,
        [routeKey]: [...(prev[routeKey] ?? []), assistantMsg],
      }));
    } catch (err: unknown) {
      setLastError(err instanceof Error ? err.message : "Unable to reach NAPIER AI Copilot.");
      setLastFailedPrompt(clean);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`napier-transition fixed inset-0 z-50 bg-black/50 ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      <aside
        inert={!open ? true : undefined}
        aria-hidden={!open ? true : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="copilot-title"
        className={`napier-transition fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        style={{
          backgroundColor: "var(--surface)",
          borderLeft: "1px solid var(--border)",
        }}
      >
        <div
          className="flex items-center justify-between p-4"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h2 id="copilot-title" className="type-16 font-bold" style={{ color: "var(--text-primary)" }}>
                NAPIER Copilot
              </h2>
              <p className="font-mono-data type-12" style={{ color: "var(--text-muted)" }}>
                {origin}-{destination} · {departureDate}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Copilot drawer"
            className="interactive-icon-btn"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "assistant" ? (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg mt-1"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <Bot className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
              ) : null}

              <div
                className="max-w-[85%] rounded-xl p-3.5"
                style={
                  m.role === "user"
                    ? { backgroundColor: "var(--accent)", color: "var(--accent-ink)" }
                    : {
                        backgroundColor: "var(--surface-raised)",
                        border: "1px solid var(--border)",
                        color: "var(--text-primary)",
                      }
                }
              >
                {m.badge ? (
                  <span
                    className="font-mono-data type-12 inline-block rounded px-2 py-0.5 mb-2 font-medium"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {m.badge}
                  </span>
                ) : null}

                {m.role === "user" ? (
                  <p className="type-14">{m.content}</p>
                ) : (
                  <MarkdownContent content={m.content} />
                )}
              </div>

              {m.role === "user" ? (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg mt-1"
                  style={{ backgroundColor: "var(--surface-raised)", color: "var(--text-muted)" }}
                >
                  <User className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
              ) : null}
            </div>
          ))}

          {loading ? (
            <div className="flex items-center gap-2 type-12" style={{ color: "var(--accent)" }}>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              <span>Evaluating live pricing signals...</span>
            </div>
          ) : null}

          {lastError ? (
            <ErrorState
              title="Copilot request failed"
              message={lastError}
              onRetry={lastFailedPrompt ? () => sendMessage(lastFailedPrompt) : undefined}
            />
          ) : null}

          <div ref={endRef} />
        </div>

        <div
          className="p-3 space-y-1.5"
          style={{ borderTop: "1px solid var(--border)", backgroundColor: "var(--surface-raised)" }}
        >
          <p className="type-12 font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Suggested Prompts
          </p>
          {DEFAULT_SUGGESTIONS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => sendMessage(prompt)}
              className="flex w-full min-h-[36px] items-center justify-between rounded-lg px-3 py-1.5 text-left type-12 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
              }}
            >
              <span className="truncate">{prompt}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 ml-2" style={{ color: "var(--text-muted)" }} strokeWidth={1.75} aria-hidden="true" />
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 flex gap-2"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <label htmlFor={inputId} className="sr-only">
            Ask NAPIER Copilot
          </label>
          <input
            id={inputId}
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${origin}-${destination} fares...`}
            disabled={loading}
            className="napier-input flex-1"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message to Copilot"
            className="primary-action-btn px-3"
          >
            <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>
      </aside>
    </>
  );
}
