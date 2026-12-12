import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MessageSquare,
  X,
  Send,
  Loader2,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { useCivicData } from "../context/CivicDataContext";
import { CATEGORY_LABELS, STATUS_LABELS } from "../data/showcaseData";

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  modelUsed?: string;
}

const STARTER_PROMPTS = [
  "Which open civic report needs the most urgent municipal escalation?",
  "Draft a concise follow-up escalation notice for our top pothole case.",
  "Which municipal department handles burst water pipelines vs streetlamp outages?",
];

export function CivicChatbotDrawer() {
  const { reports } = useCivicData();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"standard" | "fast">("standard");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      text: "Ask about any live report in the ledger, which municipal department handles an issue, or draft a formal escalation follow-up.",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  const civicContext = useMemo(() => {
    const openCount = reports.filter((r) => r.status !== "resolved").length;
    const topReports = [...reports]
      .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
      .slice(0, 8)
      .map(
        (r) =>
          `- [${STATUS_LABELS[r.status] || r.status}] ${
            CATEGORY_LABELS[r.category] || r.category
          } (Sev ${r.severity}/5, Priority ${r.priorityScore}, ${
            r.corroborationCount || 0
          } confirmations) at ${r.address}: ${r.description.slice(0, 120)}`
      )
      .join("\n");
    return `Total reports: ${reports.length} (${openCount} unresolved).\nTop active cases:\n${topReports}`;
  }, [reports]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setError(null);
    setSending(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch("/api/civic-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          mode,
          civicContext,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Civic Advisor could not reply right now.");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: "model",
          text: data.reply || "No response received.",
          modelUsed: data.model,
        },
      ]);
    } catch (err: any) {
      setError(err?.message || "Could not reach Civic Advisor right now.");
    } finally {
      setSending(false);
    }
  };

  const handleClear = () => {
    setError(null);
    setMessages([
      {
        id: "welcome",
        role: "model",
        text: "Conversation cleared. Ask about neighborhood hazards, municipal departments, or complaint drafts.",
      },
    ]);
  };

  return (
    <div className="fixed bottom-[76px] md:bottom-5 right-3 sm:right-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Civic Advisor chat"
          title="Civic advisor"
          className="wf-btn wf-btn-ink wf-btn-sm h-11 w-11 sm:w-auto sm:px-4 p-0 shadow-[var(--shadow-float)]"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Advisor</span>
        </button>
      ) : (
        <section
          aria-label="Citizen Desk Civic Advisor Chat"
          className="signage-float w-[calc(100vw-1.5rem)] sm:w-[400px] h-[500px] max-h-[calc(100dvh-10rem)] md:max-h-[76vh] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--color-ink)] leading-tight">
                Civic advisor
              </div>
              <div className="text-xs text-[var(--color-muted)]">
                {mode === "fast" ? "Fast mode" : "Standard mode"}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex border-2 border-[var(--color-ink)] text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setMode("standard")}
                  className={`px-2 py-1 cursor-pointer transition-colors duration-100 ${
                    mode === "standard"
                      ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                      : "text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
                  }`}
                >
                  Std
                </button>
                <button
                  type="button"
                  onClick={() => setMode("fast")}
                  className={`px-2 py-1 border-l-2 border-[var(--color-ink)] cursor-pointer transition-colors duration-100 ${
                    mode === "fast"
                      ? "bg-[var(--color-accent)] text-[var(--color-accent-ink)]"
                      : "text-[var(--color-ink)] hover:bg-[var(--color-paper-3)]"
                  }`}
                >
                  Fast
                </button>
              </div>

              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear chat history"
                title="Clear thread"
                className="w-8 h-8 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Civic Advisor"
                className="w-8 h-8 border-2 border-[var(--color-ink)] flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--color-paper)]"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[86%] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap border-2 border-[var(--color-ink)] ${
                    msg.role === "user"
                      ? "bg-[var(--color-ink)] text-[var(--color-paper)]"
                      : "bg-[var(--color-paper-3)] text-[var(--color-ink)]"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-medium text-[var(--color-muted)]">
                  Suggested questions
                </div>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="block w-full text-left text-xs px-3 py-2 border border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors duration-100 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--color-accent)]" />
                <span>Checking live civic ledger...</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-2.5 border-2 border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-xs text-[var(--color-danger)]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 border-t-2 border-[var(--color-ink)] bg-[var(--color-paper-2)] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about hazards, wards, or drafts..."
              className="wf-input flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="wf-btn wf-btn-primary w-10 h-10 p-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
