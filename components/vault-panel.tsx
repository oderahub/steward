"use client";

/**
 * Sidebar, "passbook" treatment: the vault panel carries the one intentional
 * gold left-border accent in the whole design; stat figures count in with an
 * ease-out-cubic ramp on load and after each signed flow. Contacts render as
 * a ledger of payees with dotted leaders.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchVaultAndWallet, microToToken, type VaultState } from "@/lib/flowvault";
import { explorerAddress, NETWORK } from "@/lib/config";
import { VAULT_REFRESH_EVENT } from "./flow-card";

/** Micro-units → whole-token number for the count-up (6-decimal display). */
const toTokenNumber = (micro: number): number => parseFloat(microToToken(micro));

function useCountUp(target: number, duration = 1000): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (duration <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let raf: number;
    const t0 = performance.now();
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      setValue(start + (target - start) * ease(p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

function Stat({ label, target, color }: { label: string; target: number; color: string }) {
  const value = useCountUp(target);
  return (
    <div>
      <p className="mb-[3px] font-mono text-[9.5px] uppercase tracking-[0.06em] text-[rgba(28,27,22,0.45)]">
        {label}
      </p>
      <p className="font-mono text-[15px]" style={{ color }}>
        {value.toFixed(6)}
      </p>
    </div>
  );
}

export function VaultPanel({ address }: { address: string | null }) {
  const [state, setState] = useState<VaultState | null>(null);
  const [walletMicro, setWalletMicro] = useState("0");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!address) {
      setState(null);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchVaultAndWallet(address);
      setState(data.state);
      setWalletMicro(data.walletMicro);
    } catch {
      // Keep the last known state; reads are best-effort.
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const handler = () => refresh();
    window.addEventListener(VAULT_REFRESH_EVENT, handler);
    return () => window.removeEventListener(VAULT_REFRESH_EVENT, handler);
  }, [refresh]);

  const lockActive = !!state && state.lockedBalance > 0;

  return (
    <>
      <section className="rounded-[3px] border border-l-4 border-[var(--border)] border-l-gold bg-[rgba(251,248,241,0.92)] px-[22px] py-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="font-serif text-lg italic">Your vault</h2>
          <button
            onClick={refresh}
            disabled={!address || loading}
            className="cursor-pointer font-mono text-[10.5px] uppercase tracking-[0.04em] text-[rgba(28,27,22,0.45)] transition-colors hover:text-ink disabled:opacity-40"
          >
            {loading ? "Reading…" : "Refresh"}
          </button>
        </div>
        {!address ? (
          <p className="text-sm text-[var(--ink-muted)]">Connect a wallet to see live vault state.</p>
        ) : !state ? (
          <p className="text-sm text-[var(--ink-muted)]">
            {loading ? "Reading chain state…" : "No vault state yet."}
          </p>
        ) : (
          <>
            <div className="mb-3.5 grid grid-cols-2 gap-x-2.5 gap-y-3">
              <Stat label="Wallet" target={toTokenNumber(parseInt(walletMicro, 10) || 0)} color="#1c1b16" />
              <Stat label="Vault total" target={toTokenNumber(state.totalBalance)} color="#1c1b16" />
              <Stat label="Locked" target={toTokenNumber(state.lockedBalance)} color="#a6701f" />
              <Stat label="Liquid" target={toTokenNumber(state.unlockedBalance)} color="#6b7c58" />
            </div>
            <p className="mb-2.5 text-[10.5px] leading-[1.5] text-[rgba(28,27,22,0.45)]">
              Splits pay recipients from your wallet, passing through the vault — so a pure split
              moves your wallet balance, not your vault total.
            </p>
            <p className="mb-2.5 text-[11.5px] leading-[1.5] text-[rgba(28,27,22,0.55)]">
              {lockActive
                ? `Locked until block ${state.lockUntilBlock.toLocaleString()} (now ${state.currentBlock.toLocaleString()})`
                : `Chain tip: block ${state.currentBlock.toLocaleString()}`}
            </p>
            <a
              href={explorerAddress(address)}
              target="_blank"
              rel="noreferrer"
              className="text-[11.5px] text-gold hover:underline"
            >
              View address on explorer →
            </a>
          </>
        )}
      </section>

      <section className="rounded-[3px] border border-[var(--border)] bg-[rgba(251,248,241,0.92)] px-[22px] py-5">
        <h2 className="mb-1 font-serif text-lg italic">Human-readable payments</h2>
        <p className="mb-3 text-[11px] leading-[1.5] text-[var(--ink-muted)]">
          Pay people, not hex. Steward resolves names to Stacks addresses — never silently: the
          review card always shows the name and the exact address it resolves to before you sign.
        </p>
        <div className="flex items-baseline gap-2 py-[5px]">
          <span className="whitespace-nowrap font-mono text-[11px] text-ink">ada.btc</span>
          <span className="leader-soft" />
          <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">
            {NETWORK} registry
          </span>
        </div>
        <div className="flex items-baseline gap-2 py-[5px]">
          <span className="whitespace-nowrap font-mono text-[11px] text-ink">muneeb.btc</span>
          <span className="leader-soft" />
          <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">
            mainnet identity
          </span>
        </div>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.04em] text-[rgba(28,27,22,0.45)]">
          ✓ verified before signing
        </p>
      </section>
    </>
  );
}
