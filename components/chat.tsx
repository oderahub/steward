"use client";

/**
 * The conversation. Assistant tool calls render as inline artifacts:
 *  - propose_flow → a signable FlowCard
 *  - read_vault_state / estimate_block_for_date → small activity chips
 */
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { FlowCard } from "./flow-card";
import { loadContacts } from "@/lib/contacts";
import type { FlowPlan } from "@/lib/compile";

const SUGGESTIONS = [
  "Lock 5 USDCx of a 10 USDCx deposit until tomorrow",
  "What's in my vault right now?",
  "I got paid 50 USDCx — save 30% for a month, keep the rest liquid",
];

interface ToolPartLike {
  type: string;
  state?: string;
  output?: unknown;
}

type ProposeOutput = { ok: true; plan: FlowPlan } | { ok: false; error: string };

const TOOL_LABELS: Record<string, { active: string; done: string }> = {
  "tool-read_vault_state": { active: "Reading vault state", done: "Read vault state" },
  "tool-estimate_block_for_date": { active: "Estimating block height", done: "Estimated block height" },
  "tool-propose_flow": { active: "Compiling flow", done: "Compiled flow" },
};

export function Chat({ walletAddress }: { walletAddress: string | null }) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const busy = status === "submitted" || status === "streaming";

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    sendMessage({ text: trimmed }, { body: { walletAddress, contacts: loadContacts() } });
    setInput("");
  };

  const renderPart = (part: unknown, key: number) => {
    const p = part as ToolPartLike & { text?: string };
    if (p.type === "text") {
      return (
        <p key={key} className="whitespace-pre-wrap text-sm leading-relaxed">
          {p.text}
        </p>
      );
    }
    if (p.type === "tool-propose_flow" && p.state === "output-available") {
      const out = p.output as ProposeOutput | undefined;
      if (out?.ok) return <FlowCard key={key} plan={out.plan} walletAddress={walletAddress} />;
      return (
        <p key={key} className="my-1 text-xs text-[var(--muted)]">
          Plan rejected by the validator — recompiling…
        </p>
      );
    }
    if (p.type in TOOL_LABELS) {
      const done = p.state === "output-available" || p.state === "output-error";
      return (
        <span
          key={key}
          className="my-1 mr-2 inline-block rounded-full border border-[var(--surface-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted)]"
        >
          {done ? TOOL_LABELS[p.type].done : `${TOOL_LABELS[p.type].active}…`}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto pb-6">
        {messages.length === 0 && (
          <div className="float-in mt-10 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">
              Tell your vault <span className="gradient-text">what you want</span>
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">
              Steward compiles plain English into FlowVault lock / split / hold flows on Stacks
              testnet. It proposes — only you sign.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="glass rounded-full px-3.5 py-1.5 text-xs text-[var(--muted)] transition-colors hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            {m.role === "user" ? (
              <div className="glass max-w-[85%] rounded-2xl rounded-br-sm px-4 py-2.5 text-sm">
                {m.parts.map((part, i) =>
                  part.type === "text" ? <span key={i}>{part.text}</span> : null,
                )}
              </div>
            ) : (
              <div className="max-w-[95%]">{m.parts.map((part, i) => renderPart(part, i))}</div>
            )}
          </div>
        ))}

        {status === "submitted" && (
          <div className="flex gap-1.5 pl-1">
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="glass flex items-end gap-2 rounded-2xl p-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          placeholder={walletAddress ? "e.g. save 20 USDCx until August, send 5 to Ada…" : "Connect your wallet, then tell Steward what to do…"}
          className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
