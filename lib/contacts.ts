"use client";

/**
 * Display helpers for Stacks addresses. (The old localStorage contact book was
 * replaced by BNS name resolution — see lib/bns.ts — so recipients are native
 * Stacks identities instead of an app-local mapping.)
 */

/** "SP2J6Z…9EJ7" style shortening for display. */
export function shortAddress(addr: string): string {
  return addr.length <= 12 ? addr : `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
