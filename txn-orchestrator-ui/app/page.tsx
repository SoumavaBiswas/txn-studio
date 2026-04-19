"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { TxnCard } from "./components/TxnCard";
import type { ChatMessage, TransactionResponse } from "@/lib/types";
import { uuid } from "@/lib/format";

const API_BASE = "/api";

type HealthStatus = "idle" | "ok" | "err";

const LLM_NON_JSON_PREFIX = "LLM returned non-JSON:";

function extractLlmClarification(detail: string): string | null {
  const idx = detail.indexOf(LLM_NON_JSON_PREFIX);
  if (idx === -1) return null;
  const body = detail.slice(idx + LLM_NON_JSON_PREFIX.length).trim();
  if (!body) return null;
  // If the LLM tried to return JSON and failed, body starts with `{`; that's not
  // a conversational reply, leave it to the error path.
  if (body.startsWith("{") || body.startsWith("[")) return null;
  return body;
}

// Friendly prompts for validation errors from the backend. Match order matters
// (more specific regex first).
const VALIDATION_PROMPTS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/address is required/i, () => "Sure — what's the property address?"],
  [
    /agent splits must sum to 100(?:\s*\(got ([\d.]+)\))?/i,
    (m) => {
      const n = m[1] ? parseFloat(m[1]) : NaN;
      if (!Number.isFinite(n)) {
        return "The splits don't add up to 100%. Please adjust the values so they sum to 100%.";
      }
      const direction = n > 100 ? "exceeds" : "is less than";
      return `The split totals ${n}%, which ${direction} 100%. Please adjust the values so they sum to 100%.`;
    },
  ],
  [
    /referral percentage must be between 0 and 100(?:\s*\(got ([\d.]+)\))?/i,
    (m) => {
      const n = m[1] ? parseFloat(m[1]) : NaN;
      if (Number.isFinite(n) && n > 100) {
        return "Referral cannot exceed 100%. Please provide a valid percentage.";
      }
      if (Number.isFinite(n) && n < 0) {
        return "Referral cannot be negative. Please provide a valid percentage.";
      }
      return "Referral must be between 0 and 100%. Please provide a valid percentage.";
    },
  ],
  [
    /at least one agent is required/i,
    () => "Who's part of this transaction? Share the agent names and their splits.",
  ],
  [
    /each agent needs a name/i,
    () => "I'm missing a name or split for one of the agents — could you clarify?",
  ],
  [
    /gross_commission must be a positive number/i,
    () => "What's the gross commission for this transaction?",
  ],
  [/referral name is required/i, () => "Who is the referral going to?"],
];

function interpretBackendError(detail: string): string | null {
  const llm = extractLlmClarification(detail);
  if (llm) return llm;
  for (const [pattern, prompt] of VALIDATION_PROMPTS) {
    const m = detail.match(pattern);
    if (m) return prompt(m);
  }
  return null;
}

const INITIAL_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text:
    "Hi! Describe a real estate transaction in plain English, e.g. “$12,000 commission for 123 Main St. Split 60/40 between Alice and Bob, with a 10% referral to Carol.” I'll build a structured draft you can keep editing.",
};

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [txnId, setTxnId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TransactionResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus>("idle");

  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}`, { cache: "no-store" });
      setHealth(res.ok ? "ok" : "err");
    } catch {
      setHealth("err");
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const id = setInterval(checkHealth, 15000);
    return () => clearInterval(id);
  }, [checkHealth]);

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 180) + "px";
  };

  useEffect(autoGrow, [input]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || pending) return;

      let sid = sessionId;
      if (!sid) {
        sid = uuid();
        setSessionId(sid);
      }

      const isFirst = txnId === null;
      const fullText = pendingPrompt ? `${pendingPrompt}\n${text}` : text;
      const userMsg: ChatMessage = {
        id: uuid(),
        role: "user",
        text,
      };
      const typingId = uuid();
      setMessages((m) => [
        ...m,
        userMsg,
        { id: typingId, role: "assistant", typing: true },
      ]);
      setPending(true);

      try {
        const path = isFirst ? "/transactions/from-prompt" : "/parse/update";
        const res = await fetch(`${API_BASE}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: fullText, session_id: sid }),
        });

        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          const detail =
            (payload && (payload.detail || payload.message)) ||
            `HTTP ${res.status}`;
          throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
        }

        const txn = payload as TransactionResponse;
        setTxnId(txn.id);
        setDraft(txn);
        setPendingPrompt(null);

        setMessages((m) =>
          m
            .filter((x) => x.id !== typingId)
            .concat({
              id: uuid(),
              role: "assistant",
              text: isFirst
                ? "Here's the draft I put together:"
                : "Updated. Here's the current draft:",
              txn,
            })
        );
      } catch (err: unknown) {
        const raw = err instanceof Error ? err.message : String(err);
        const clarification = interpretBackendError(raw);
        if (clarification) {
          setPendingPrompt(fullText);
        } else {
          setPendingPrompt(null);
        }
        setMessages((m) =>
          m
            .filter((x) => x.id !== typingId)
            .concat(
              clarification
                ? { id: uuid(), role: "assistant", text: clarification }
                : {
                    id: uuid(),
                    role: "assistant",
                    text: `Couldn't process that: ${raw}`,
                    error: true,
                  }
            )
        );
      } finally {
        setPending(false);
        textareaRef.current?.focus();
      }
    },
    [pending, sessionId, txnId, pendingPrompt]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = input.trim();
    if (!value) return;
    setInput("");
    sendMessage(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const newChat = () => {
    setSessionId(null);
    setTxnId(null);
    setDraft(null);
    setPendingPrompt(null);
    setMessages([
      {
        id: uuid(),
        role: "assistant",
        text:
          "New conversation started. Describe a real estate transaction to begin.",
      },
    ]);
  };

  return (
    <div className="app">
      <Sidebar draft={draft} sessionId={sessionId} onNewChat={newChat} />

      <main className="chat">
        <header className="chat-header">
          <div className="chat-title">Chat</div>
          <div
            className={`status-dot ${health === "ok" ? "ok" : health === "err" ? "err" : ""}`}
            title={
              health === "ok"
                ? "Backend reachable"
                : health === "err"
                  ? "Backend unreachable"
                  : "Checking backend…"
            }
          >
            ●
          </div>
        </header>

        <div className="messages" ref={messagesRef}>
          {messages.map((m) => (
            <MessageRow key={m.id} msg={m} />
          ))}
        </div>

        <form className="composer" onSubmit={handleSubmit} autoComplete="off">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe a transaction, or ask for edits…"
            rows={1}
            required
          />
          <button type="submit" disabled={pending || !input.trim()}>
            Send
          </button>
        </form>
      </main>
    </div>
  );
}

function MessageRow({ msg }: { msg: ChatMessage }) {
  if (msg.role === "user") {
    return (
      <div className="message user">
        <div className="avatar">You</div>
        <div className="bubble">{msg.text}</div>
      </div>
    );
  }

  if (msg.typing) {
    return (
      <div className="message assistant">
        <div className="avatar">AI</div>
        <div className="bubble">
          <span className="typing">
            <span />
            <span />
            <span />
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="message assistant">
      <div className="avatar">AI</div>
      <div className={`bubble${msg.error ? " error" : ""}`}>
        {msg.text && <div>{msg.text}</div>}
        {msg.txn && <TxnCard txn={msg.txn} />}
      </div>
    </div>
  );
}
