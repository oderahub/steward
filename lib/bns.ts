/**
 * BNS name resolution — one more translation layer in the compiler:
 * "pay ada.btc" → a validated STX principal, shown on the review card
 * (never silently substituted).
 *
 * Names are queried on the active network first. Real BNS identities live on
 * MAINNET, so on testnet we fall back to the mainnet registry and derive the
 * corresponding testnet address from the same public key hash (identical
 * hash160, different c32 version byte) — and we surface BOTH forms so the
 * user sees exactly what happened before signing.
 */
import { c32address, c32addressDecode } from "c32check";
import { HIRO_API, NETWORK } from "./config";

/** c32 version bytes: mainnet→testnet (p2pkh 22→26, p2sh 20→21). */
const TESTNET_VERSION: Record<number, number> = { 22: 26, 20: 21 };

export interface BnsResolution {
  name: string;
  /** The address to route funds to on the ACTIVE network. */
  address: string;
  /** Where the name was found. */
  registry: "testnet" | "mainnet";
  /** The mainnet owner address, when `address` was converted for testnet use. */
  mainnetAddress?: string;
}

/** Looks like a BNS name (e.g. "ada.btc", "muneeb.id") rather than an address. */
export function looksLikeBnsName(value: string): boolean {
  return /^[a-z0-9_-]+\.[a-z0-9_-]+$/i.test(value.trim());
}

async function lookup(host: string, name: string): Promise<string | null> {
  const res = await fetch(`${host}/v1/names/${encodeURIComponent(name.toLowerCase())}`, {
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { address?: string };
  return data.address || null;
}

export async function resolveBnsName(name: string): Promise<BnsResolution> {
  const trimmed = name.trim().toLowerCase();
  if (!/^[a-z0-9_-]+\.[a-z0-9_-]+$/.test(trimmed)) {
    throw new Error(`"${name}" doesn't look like a BNS name (expected e.g. "ada.btc")`);
  }

  // 1. The active network's registry.
  const local = await lookup(HIRO_API, trimmed);
  if (local) return { name: trimmed, address: local, registry: NETWORK as "testnet" | "mainnet" };

  // 2. On testnet, fall back to the mainnet registry and derive the testnet
  //    address from the owner's public key hash.
  if (NETWORK === "testnet") {
    const mainnet = await lookup("https://api.hiro.so", trimmed);
    if (mainnet) {
      const [version, hash160] = c32addressDecode(mainnet);
      const testnetVersion = TESTNET_VERSION[version];
      if (testnetVersion === undefined) {
        throw new Error(`Cannot convert address version ${version} of ${mainnet} to testnet`);
      }
      return {
        name: trimmed,
        address: c32address(testnetVersion, hash160),
        registry: "mainnet",
        mainnetAddress: mainnet,
      };
    }
  }

  throw new Error(`BNS name "${trimmed}" is not registered`);
}
