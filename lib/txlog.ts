"use client";

/**
 * Local memo log: txid → the flow-card memo it was signed under. The history
 * drawer reads on-chain transactions from the Hiro API (source of truth) and
 * decorates them with these human titles when we have them.
 */
const KEY = "steward.txmemos";

function load(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function rememberMemo(txId: string, memo: string): void {
  const map = load();
  map[txId.startsWith("0x") ? txId : `0x${txId}`] = memo;
  window.localStorage.setItem(KEY, JSON.stringify(map));
}

export function memoFor(txId: string): string | null {
  return load()[txId.startsWith("0x") ? txId : `0x${txId}`] ?? null;
}
