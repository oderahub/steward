"use client";

/**
 * The conversation, "editorial fintech / warm paper" treatment.
 *
 * Empty state: a cinematic fixed video backdrop (warm-toned paper texture)
 * behind the whole viewport, with readability overlays and a huge serif
 * headline. On the first message the film recedes (fade to ~10%, overlays
 * lift) and the chat sits on calm paper. Assistant tool calls render as
 * receipt-style parts: activity tag pills, plain text, and the FlowCard.
 */
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { FlowCard } from "./flow-card";
import { ChatText } from "./chat-text";
import type { FlowPlan } from "@/lib/compile";

/* Stock clip: ink blooming in water (Pexels #4194954, free license) — the
   heavy sepia filter warms the red ink to Steward's ledger-gold. */
const VIDEO_URL = "https://videos.pexels.com/video-files/4194964/4194964-hd_1280_720_24fps.mp4";
const POSTER_URL =
  "https://images.pexels.com/videos/4194954/pexels-photo-4194954.jpeg?auto=compress&cs=tinysrgb&h=1080&w=1920";
const VIDEO_FILTER = "sepia(0.85) saturate(1.35) hue-rotate(-18deg) brightness(0.98) contrast(1.06)";

const SUGGESTIONS = [
  {
    label: '"Payday: save 30%, pay ada.btc"',
    prompt:
      "I got paid 50 USDCx — save 30% until August, send ada.btc her 15% cut, keep the rest spendable",
    rotate: "-1deg",
  },
  {
    label: '"Lock 5 of 10 until tomorrow"',
    prompt: "Lock 5 USDCx of a 10 USDCx deposit until tomorrow morning",
    rotate: "0.7deg",
  },
  {
    label: "\"What's in my vault?\"",
    prompt: "What's in my vault right now?",
    rotate: "-0.5deg",
  },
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
  "tool-resolve_bns_name": { active: "Resolving BNS name", done: "Resolved BNS name" },
  "tool-propose_flow": { active: "Compiling flow", done: "Compiled flow" },
};

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return reduced;
}

function CinematicBackdrop({ receded, reducedMotion }: { receded: boolean; reducedMotion: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // React doesn't write `muted` as an HTML attribute on first render, which
    // makes Chrome's autoplay policy block the video — set it imperatively
    // before playing, and retry once on first interaction as a fallback.
    const tryPlay = () => {
      const el = videoRef.current;
      if (!el) return;
      el.muted = true;
      el.defaultMuted = true;
      el.play().catch(() => {});
    };
    tryPlay();
    document.addEventListener("click", tryPlay, { once: true });
    // Chrome pauses background/occluded videos (energy saver); resume whenever
    // we're visible again or the browser paused us without a user gesture.
    const onVisible = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    document.addEventListener("visibilitychange", onVisible);
    const el = videoRef.current;
    const onPause = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    el?.addEventListener("pause", onPause);
    return () => {
      document.removeEventListener("click", tryPlay);
      document.removeEventListener("visibilitychange", onVisible);
      el?.removeEventListener("pause", onPause);
    };
  }, []);

  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    filter: VIDEO_FILTER,
    opacity: receded ? 0.28 : 1,
    transform: "scale(1.02)",
    transition: "opacity 1.4s cubic-bezier(0.16,1,0.3,1)",
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background: receded ? "transparent" : "#1c1b16",
        transition: "background 1.2s ease",
      }}
      aria-hidden="true"
    >
      {reducedMotion ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={POSTER_URL} style={mediaStyle} alt="" />
      ) : (
        <video
          ref={videoRef}
          className={receded ? "" : "anim-zoom"}
          style={mediaStyle}
          src={VIDEO_URL}
          poster={POSTER_URL}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onCanPlay={() => {
            const el = videoRef.current;
            if (el) {
              el.muted = true;
              el.play().catch(() => {});
            }
          }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(to bottom, rgba(28,27,22,0.05), rgba(28,27,22,0.6))",
          opacity: receded ? 0 : 1,
          transition: "opacity 1.2s ease",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse at top, rgba(28,27,22,0.35), transparent 60%)",
          opacity: receded ? 0 : 1,
          transition: "opacity 1.2s ease",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(to right, rgba(20,18,12,0.4), transparent 55%)",
          opacity: receded ? 0 : 1,
          transition: "opacity 1.2s ease",
        }}
      />
    </div>
  );
}

function MicPlaceholder() {
  return (
    <button
      type="button"
      disabled
      title="Voice commands — coming soon"
      className="relative mb-0.5 flex h-9 w-9 flex-shrink-0 cursor-not-allowed items-center justify-center rounded-full border border-[rgba(251,248,241,0.3)] bg-[rgba(251,248,241,0.08)] opacity-70"
    >
      <span className="relative block h-4 w-3.5">
        <span className="absolute left-1/2 top-0 h-[11px] w-2 -translate-x-1/2 rounded-[4px] border-[1.5px] border-[rgba(251,248,241,0.8)]" />
        <span className="absolute bottom-0 left-1/2 h-1.5 w-[13px] -translate-x-1/2 rounded-b-[7px] border-[1.5px] border-t-0 border-[rgba(251,248,241,0.8)]" />
      </span>
      <span className="absolute -top-[7px] -right-2.5 whitespace-nowrap rounded-full bg-gold px-[5px] py-[2px] font-mono text-[7.5px] font-semibold tracking-[0.03em] text-cream">
        SOON
      </span>
    </button>
  );
}

export function Chat({ walletAddress }: { walletAddress: string | null }) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { messages, sendMessage, status, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  }, [messages, reducedMotion]);

  const busy = status === "submitted" || status === "streaming";
  const isEmpty = messages.length === 0;

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    sendMessage({ text: trimmed }, { body: { walletAddress } });
    setInput("");
  };

  const renderPart = (part: unknown, key: number) => {
    const p = part as ToolPartLike & { text?: string };
    if (p.type === "text") {
      return <ChatText key={key} text={p.text ?? ""} />;
    }
    if (p.type === "tool-propose_flow" && p.state === "output-available") {
      const out = p.output as ProposeOutput | undefined;
      if (out?.ok) return <FlowCard key={key} plan={out.plan} walletAddress={walletAddress} />;
      return (
        <p key={key} className="my-1 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
          Plan rejected by the validator — recompiling…
        </p>
      );
    }
    if (p.type in TOOL_LABELS) {
      const done = p.state === "output-available" || p.state === "output-error";
      return (
        <span
          key={key}
          className="anim-tag mb-2 mr-2 inline-block rounded-full border border-[var(--border)] bg-cream px-[11px] py-1 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[rgba(28,27,22,0.55)]"
        >
          {done ? TOOL_LABELS[p.type].done : `${TOOL_LABELS[p.type].active}…`}
        </span>
      );
    }
    return null;
  };

  return (
    <>
      <CinematicBackdrop receded={!isEmpty} reducedMotion={reducedMotion} />

      <div className="relative z-[1] flex h-full flex-1 flex-col">
        {isEmpty ? (
          <div className="flex flex-1 flex-col justify-center px-2 pb-16 pt-10">
            <p className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.28em] text-[rgba(251,248,241,0.75)]">
              Steward · AI CFO for your vault
            </p>
            <h1
              className="mb-[22px] max-w-[11.5ch] font-serif font-normal text-cream"
              style={{
                fontSize: "clamp(40px, 5.6vw, 68px)",
                lineHeight: 1.04,
                textShadow: "0 2px 30px rgba(0,0,0,0.35)",
              }}
            >
              Tell your vault what you want.
            </h1>
            <p className="mb-[30px] max-w-[46ch] text-[15px] leading-[1.6] text-[rgba(251,248,241,0.8)]">
              Say it in plain English. Steward compiles it into a signable FlowVault order — lock,
              split, hold. It only proposes; you always sign.
            </p>
            <div className="flex flex-wrap gap-3">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.prompt}
                  onClick={() => send(s.prompt)}
                  className="cursor-pointer rounded-[6px] border border-dashed border-gold bg-[rgba(251,248,241,0.92)] px-[15px] py-[9px] font-mono text-xs text-ink transition-transform hover:scale-[1.03]"
                  style={{ transform: `rotate(${s.rotate})` }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-1 pb-6 pt-2">
            <div>
              <button
                onClick={() => setMessages([])}
                disabled={busy}
                className="cursor-pointer rounded-full border border-[var(--border)] bg-[rgba(251,248,241,0.9)] px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[var(--ink-muted)] transition-colors hover:text-ink disabled:opacity-40"
              >
                ← back to start
              </button>
            </div>
            {messages.map((m) => (
              <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                {m.role === "user" ? (
                  <div className="anim-bubble max-w-[78%] rounded-[14px_14px_3px_14px] border border-[rgba(28,27,22,0.85)] bg-[rgba(28,27,22,0.9)] px-4 py-[11px] text-sm leading-[1.5] text-cream">
                    {m.parts.map((part, i) =>
                      part.type === "text" ? <span key={i}>{part.text}</span> : null,
                    )}
                  </div>
                ) : (
                  <div className="max-w-[92%]">{m.parts.map((part, i) => renderPart(part, i))}</div>
                )}
              </div>
            ))}

            {status === "submitted" && (
              <div className="flex gap-[5px] pl-0.5">
                <span className="think-dot h-[5px] w-[5px] rounded-full bg-[rgba(28,27,22,0.4)]" />
                <span className="think-dot h-[5px] w-[5px] rounded-full bg-[rgba(28,27,22,0.4)]" />
                <span className="think-dot h-[5px] w-[5px] rounded-full bg-[rgba(28,27,22,0.4)]" />
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="mt-auto flex items-end gap-2.5 rounded-xl border border-[rgba(28,27,22,0.85)] bg-[rgba(28,27,22,0.92)] p-2 pl-4 shadow-[0_10px_28px_-16px_rgba(28,27,22,0.6)]"
        >
          <MicPlaceholder />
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
            placeholder={
              walletAddress
                ? "e.g. save 20 USDCx until August, send 5 to ada.btc…"
                : "Connect your wallet, then tell Steward what to do…"
            }
            className="max-h-[120px] flex-1 resize-none bg-transparent py-2 text-sm text-cream placeholder:text-[rgba(251,248,241,0.45)]"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="cursor-pointer rounded-lg bg-gold px-[18px] py-2.5 text-[13px] font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </>
  );
}
