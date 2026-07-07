"use client";

/**
 * Transaction history: every FlowVault call this wallet made, straight from
 * the chain (via /api/history), decorated with the local flow-card memos and
 * linked to the explorer — self-serve proof the app is real.
 */
import { useCallback, useEffect, useState } from "react";
import { microToToken } from "@/lib/flowvault";
import { explorerTx } from "@/lib/config";
import { localTxs, memoFor } from "@/lib/txlog";
import { HISTORY_REFRESH_EVENT } from "./flow-card";

interface Entry {
  txId: string;
  fn: string;
  status: string;
  time: string | null;
  block: number | null;
  amounts: Partial<Record<"deposited" | "held" | "locked" | "split", string>>;
}

const FN_LABELS: Record<string, string> = {
  deposit: "Deposit",
  "set-routing-rules": "Set routing rules",
  "clear-routing-rules": "Clear routing rules",
  withdraw: "Withdraw",
};

function statusChip(status: string) {
  const ok = status === "success";
  const pending = status === "pending";
  const color = ok ? "#6b7c58" : pending ? "#a6701f" : "#b5533b";
  const label = ok ? "confirmed" : pending ? "pending" : "failed";
  return (
    <span
      className="rounded-full border px-2 py-px font-mono text-[9.5px] uppercase tracking-[0.05em]"
      style={{ color, borderColor: color }}
    >
      {label}
    </span>
  );
}

function amountLine(a: Entry["amounts"]): string | null {
  const parts: string[] = [];
  if (a.deposited) parts.push(`${microToToken(a.deposited)} in`);
  if (a.split && a.split !== "0") parts.push(`${microToToken(a.split)} split`);
  if (a.locked && a.locked !== "0") parts.push(`${microToToken(a.locked)} locked`);
  return parts.length ? parts.join(" · ") : null;
}

export function HistoryDrawer({
  address,
  open,
  onClose,
}: {
  address: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!address) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/history/${address}`);
      const data = (await res.json()) as { entries?: Entry[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load history");
      setEntries(data.entries ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  // A just-signed flow fires this while balances settle; reload so its pending
  // row flips to confirmed the moment Hiro indexes it.
  useEffect(() => {
    const handler = () => load();
    window.addEventListener(HISTORY_REFRESH_EVENT, handler);
    return () => window.removeEventListener(HISTORY_REFRESH_EVENT, handler);
  }, [load]);

  if (!open) return null;

  // Merge optimistic local records: any just-signed flow the chain hasn't
  // indexed yet shows as "pending" at the top, deduped once it confirms.
  const onChainIds = new Set(entries.map((e) => e.txId));
  const pending: Entry[] = localTxs()
    .filter((l) => !onChainIds.has(l.txId))
    .map((l) => ({
      txId: l.txId,
      fn: l.fn,
      status: "pending",
      time: new Date(l.ts).toISOString(),
      block: null,
      amounts: l.amounts,
    }));
  const merged = [...pending, ...entries];

  return (
    <div
      className="fixed inset-0 z-[90] bg-[rgba(28,27,22,0.45)] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Transaction history"
    >
      <aside
        className="anim-bubble absolute right-0 top-0 flex h-full w-full max-w-[400px] flex-col border-l border-[var(--border)] bg-cream"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="font-serif text-lg italic">Your Steward transactions</h2>
          <button
            onClick={onClose}
            aria-label="Close history"
            className="cursor-pointer font-mono text-[13px] text-[var(--ink-muted)] hover:text-ink"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {!address ? (
            <p className="py-6 text-sm text-[var(--ink-muted)]">Connect a wallet first.</p>
          ) : merged.length === 0 ? (
            loading ? (
              <p className="py-6 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                Reading the chain…
              </p>
            ) : error ? (
              <p className="py-6 text-sm text-[var(--danger)]">{error}</p>
            ) : (
              <p className="py-6 text-sm text-[var(--ink-muted)]">
                No FlowVault transactions from this wallet yet — compile your first flow and sign it.
              </p>
            )
          ) : (
            merged.map((e) => {
              const memo = memoFor(e.txId);
              const amounts = amountLine(e.amounts);
              const isPending = e.status === "pending";
              return (
                <div key={e.txId} className="border-b border-[var(--border-soft)] py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-serif text-[15px] italic leading-tight">
                      {memo ?? FN_LABELS[e.fn] ?? e.fn}
                    </p>
                    {statusChip(e.status)}
                  </div>
                  {memo && (
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[rgba(28,27,22,0.45)]">
                      {FN_LABELS[e.fn] ?? e.fn}
                    </p>
                  )}
                  {amounts && <p className="mt-1 font-mono text-[12px] text-ink">{amounts} USDCx</p>}
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                      {e.time ? new Date(e.time).toLocaleString() : "awaiting block"}
                      {e.block
                        ? ` · block ${e.block.toLocaleString()}`
                        : isPending
                          ? " · awaiting confirmation"
                          : ""}
                    </span>
                    <a
                      href={explorerTx(e.txId)}
                      target="_blank"
                      rel="noreferrer"
                      className="whitespace-nowrap text-[11.5px] text-gold hover:underline"
                    >
                      explorer →
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-[var(--border)] px-5 py-3">
          <button
            onClick={load}
            disabled={loading || !address}
            className="cursor-pointer font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-muted)] hover:text-ink disabled:opacity-40"
          >
            {loading ? "Reading…" : "Refresh"}
          </button>
        </div>
      </aside>
    </div>
  );
}
