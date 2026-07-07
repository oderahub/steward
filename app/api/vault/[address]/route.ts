import { NextResponse } from "next/server";
import { isValidAddress } from "flowvault-sdk";
import { readClient } from "@/lib/flowvault";
import { HIRO_API, USDCX_CONTRACT_ID } from "@/lib/config";

// Always read fresh on-chain state.
export const dynamic = "force-dynamic";

/** USDCx sitting in the WALLET (not the vault) — a pure pass-through split
 *  spends from here, so the UI must show it or splits look like no-ops. */
async function walletUsdcxMicro(address: string): Promise<string> {
  try {
    const res = await fetch(`${HIRO_API}/extended/v1/address/${address}/balances`, {
      cache: "no-store",
    });
    if (!res.ok) return "0";
    const data = (await res.json()) as {
      fungible_tokens?: Record<string, { balance?: string }>;
    };
    return data.fungible_tokens?.[`${USDCX_CONTRACT_ID}::usdcx-token`]?.balance ?? "0";
  } catch {
    return "0";
  }
}

/**
 * Server-side proxy for vault reads. The browser can't call the Hiro RPC
 * directly (CORS + rate-limit responses without CORS headers), so the client
 * reads through here instead. Returns full VaultState (balances, currentBlock,
 * routingRules) plus the wallet's liquid USDCx balance.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isValidAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  }
  try {
    const [state, walletMicro] = await Promise.all([
      readClient(address).getVaultState(address),
      walletUsdcxMicro(address),
    ]);
    return NextResponse.json({ state, walletMicro });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to read vault state" },
      { status: 502 },
    );
  }
}
