/**
 * Block ↔ date math (server-side).
 *
 * FlowVault locks are denominated in block heights; humans think in dates.
 * The agent's `estimate_block_for_date` tool lives on this module, and every
 * plan renders BOTH ("block 215,847 · ≈ Dec 15") — we never show a
 * false-precise countdown, only a calibrated approximation.
 */
import { APPROX_SECONDS_PER_BLOCK, HIRO_API } from "./config";

/** Current Stacks chain tip (server-side, no CORS). */
export async function getCurrentBlock(): Promise<number> {
  const res = await fetch(`${HIRO_API}/v2/info`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Chain info lookup failed (${res.status})`);
  const info = (await res.json()) as { stacks_tip_height?: number };
  if (typeof info.stacks_tip_height !== "number") {
    throw new Error("Chain info response missing stacks_tip_height");
  }
  return info.stacks_tip_height;
}

/** The block height that approximately corresponds to a future date. */
export function blockForDate(target: Date, currentBlock: number, now = new Date()): number {
  const deltaSeconds = (target.getTime() - now.getTime()) / 1000;
  if (deltaSeconds <= 0) {
    throw new Error("Target date must be in the future");
  }
  return currentBlock + Math.ceil(deltaSeconds / APPROX_SECONDS_PER_BLOCK);
}

/** The approximate date a block height will be reached (for display only). */
export function approxDateForBlock(block: number, currentBlock: number, now = new Date()): Date {
  const deltaBlocks = block - currentBlock;
  return new Date(now.getTime() + deltaBlocks * APPROX_SECONDS_PER_BLOCK * 1000);
}
