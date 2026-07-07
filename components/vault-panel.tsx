"use client";

/**
 * Sidebar, "passbook" treatment: the vault panel carries the one intentional
 * gold left-border accent in the whole design; stat figures count in with an
 * ease-out-cubic ramp on load and after each signed flow. Contacts render as
 * a ledger of payees with dotted leaders.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchVaultState, microToToken, type VaultState } from "@/lib/flowvault";

/** Micro-units → whole-token number for the count-up (6-decimal display). */
const toTokenNumber = (micro: number): number => parseFloat(microToToken(micro));
import { loadContacts, saveContacts, shortAddress, type Contact } from "@/lib/contacts";
import { explorerAddress } from "@/lib/config";
import { VAULT_REFRESH_EVENT } from "./flow-card";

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
  const [loading, setLoading] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");

  useEffect(() => setContacts(loadContacts()), []);

  const refresh = useCallback(async () => {
    if (!address) {
      setState(null);
      return;
    }
    setLoading(true);
    try {
      setState(await fetchVaultState(address));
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

  const addContact = () => {
    const name = newName.trim();
    const addr = newAddress.trim();
    if (!name || !addr) return;
    const next = [...contacts.filter((c) => c.name !== name), { name, address: addr }];
    setContacts(next);
    saveContacts(next);
    setNewName("");
    setNewAddress("");
  };

  const removeContact = (name: string) => {
    const next = contacts.filter((c) => c.name !== name);
    setContacts(next);
    saveContacts(next);
  };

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
            <div className="mb-3.5 grid grid-cols-3 gap-2.5">
              <Stat label="Total" target={toTokenNumber(state.totalBalance)} color="#1c1b16" />
              <Stat label="Locked" target={toTokenNumber(state.lockedBalance)} color="#a6701f" />
              <Stat label="Liquid" target={toTokenNumber(state.unlockedBalance)} color="#6b7c58" />
            </div>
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
        <h2 className="mb-1 font-serif text-lg italic">Contacts</h2>
        <p className="mb-3.5 text-[11px] leading-[1.5] text-[var(--ink-muted)]">
          The only addresses Steward is allowed to pay. It never invents one.
        </p>
        {contacts.map((c) => (
          <div
            key={c.name}
            className="flex items-baseline gap-2 border-b border-[var(--border-soft)] py-[7px]"
          >
            <span className="whitespace-nowrap text-[13px]">{c.name}</span>
            <span className="leader-soft" />
            <span className="whitespace-nowrap font-mono text-[11px] text-[var(--ink-muted)]">
              {shortAddress(c.address)}
            </span>
            <button
              onClick={() => removeContact(c.name)}
              className="cursor-pointer font-mono text-[11px] text-[rgba(28,27,22,0.35)] transition-colors hover:text-[var(--danger)]"
              aria-label={`Remove ${c.name}`}
            >
              ✕
            </button>
          </div>
        ))}
        {contacts.length === 0 && (
          <p className="font-mono text-[11px] text-[var(--ink-muted)]">None yet.</p>
        )}
        <div className="mt-3.5 space-y-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name (e.g. Ada)"
            className="w-full rounded-[3px] border border-[var(--border)] bg-paper px-3 py-[7px] text-[13px]"
          />
          <input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Stacks address (ST… / SP…)"
            className="w-full rounded-[3px] border border-[var(--border)] bg-paper px-3 py-[7px] font-mono text-[11px]"
          />
          <button
            onClick={addContact}
            disabled={!newName.trim() || !newAddress.trim()}
            className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.04em] text-gold-dark transition-colors hover:text-ink disabled:opacity-40"
          >
            + Add contact
          </button>
        </div>
      </section>
    </>
  );
}
