import { NextResponse } from "next/server";
import { isValidAddress } from "flowvault-sdk";
import { HIRO_API, VAULT_CONTRACT_ID } from "@/lib/config";

export const dynamic = "force-dynamic";

interface HiroTx {
  tx_id: string;
  tx_type: string;
  tx_status: string;
  block_height?: number;
  burn_block_time_iso?: string;
  tx_result?: { repr?: string };
  contract_call?: { contract_id?: string; function_name?: string };
}

export interface HistoryEntry {
  txId: string;
  fn: string;
  status: string;
  time: string | null;
  block: number | null;
  /** Parsed from a successful deposit's (ok (tuple …)) result, micro-units. */
  amounts: Partial<Record<"deposited" | "held" | "locked" | "split", string>>;
}

function parseAmounts(repr: string | undefined): HistoryEntry["amounts"] {
  const out: HistoryEntry["amounts"] = {};
  if (!repr) return out;
  for (const m of repr.matchAll(/\((deposited|held|locked|split) u(\d+)\)/g)) {
    out[m[1] as keyof HistoryEntry["amounts"]] = m[2];
  }
  return out;
}

/**
 * The wallet's FlowVault activity, straight from the chain: every contract
 * call this address made to the deployed flowvault-v2, newest first.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isValidAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }
  try {
    const res = await fetch(
      `${HIRO_API}/extended/v1/address/${address}/transactions?limit=50&unanchored=true`,
      { cache: "no-store" },
    );
    if (!res.ok) throw new Error(`transaction lookup failed (${res.status})`);
    const data = (await res.json()) as { results?: HiroTx[] };
    const entries: HistoryEntry[] = (data.results ?? [])
      .filter(
        (t) => t.tx_type === "contract_call" && t.contract_call?.contract_id === VAULT_CONTRACT_ID,
      )
      .map((t) => ({
        txId: t.tx_id,
        fn: t.contract_call?.function_name ?? "unknown",
        status: t.tx_status,
        time: t.burn_block_time_iso ?? null,
        block: t.block_height ?? null,
        amounts: parseAmounts(t.tx_result?.repr),
      }));
    return NextResponse.json({ entries });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to read history" },
      { status: 502 },
    );
  }
}
