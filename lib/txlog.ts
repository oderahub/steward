"use client";

/**
 * Local transaction log. Two jobs:
 *  1. txid → the flow-card memo it was signed under (so the history drawer can
 *     title on-chain rows with human labels).
 *  2. an optimistic record of just-signed flows, so they appear in the history
 *     drawer as "pending" the instant the wallet broadcasts — before the Hiro
 *     API (source of truth) indexes them a block later.
 */
const KEY = "steward.txlog";

export interface LocalTx {
  txId: string;
  memo: string;
  /** Date.now() at signing, for ordering + display before the block time exists. */
  ts: number;
  fn: string;
  amounts: { deposited?: string; split?: string; locked?: string };
}

const norm = (txId: string) => (txId.startsWith("0x") ? txId : `0x${txId}`);

function load(): Record<string, LocalTx> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, LocalTx>) : {};
  } catch {
    return {};
  }
}

function save(map: Record<string, LocalTx>): void {
  window.localStorage.setItem(KEY, JSON.stringify(map));
}

/** Record a just-signed flow so it shows immediately as pending. */
export function rememberTx(tx: LocalTx): void {
  const map = load();
  map[norm(tx.txId)] = { ...tx, txId: norm(tx.txId) };
  save(map);
}

export function memoFor(txId: string): string | null {
  return load()[norm(txId)]?.memo ?? null;
}

/** All locally-known flows, newest first (used to seed pending rows). */
export function localTxs(): LocalTx[] {
  return Object.values(load()).sort((a, b) => b.ts - a.ts);
}
