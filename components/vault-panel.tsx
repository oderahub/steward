"use client";

/**
 * Live on-chain sidebar: the connected wallet's vault balances, active routing
 * rules, and the address book the agent is allowed to pay. Refreshes after
 * every signed flow (VAULT_REFRESH_EVENT) and on demand.
 */
import { useCallback, useEffect, useState } from "react";
import { fetchVaultState, microToToken, type VaultState } from "@/lib/flowvault";
import { loadContacts, saveContacts, shortAddress, type Contact } from "@/lib/contacts";
import { explorerAddress } from "@/lib/config";
import { VAULT_REFRESH_EVENT } from "./flow-card";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-[var(--muted)]">{label}</p>
      <p className="mt-0.5 font-mono text-lg">{value}</p>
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
    <div className="space-y-4">
      <section className="glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium">Your vault</h2>
          <button
            onClick={refresh}
            disabled={!address || loading}
            className="text-xs text-[var(--muted)] transition-colors hover:text-white disabled:opacity-40"
          >
            {loading ? "Reading…" : "Refresh"}
          </button>
        </div>
        {!address ? (
          <p className="text-sm text-[var(--muted)]">Connect a wallet to see live vault state.</p>
        ) : !state ? (
          <p className="text-sm text-[var(--muted)]">{loading ? "Reading chain state…" : "No vault state yet."}</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Total" value={microToToken(state.totalBalance)} />
              <Stat label="Locked" value={microToToken(state.lockedBalance)} />
              <Stat label="Liquid" value={microToToken(state.unlockedBalance)} />
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              {lockActive
                ? `Locked until block ${state.lockUntilBlock.toLocaleString()} (now ${state.currentBlock.toLocaleString()})`
                : `Chain tip: block ${state.currentBlock.toLocaleString()}`}
            </p>
            <a
              href={explorerAddress(address)}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-[var(--brand)] hover:underline"
            >
              View address on explorer →
            </a>
          </div>
        )}
      </section>

      <section className="glass rounded-2xl p-4">
        <h2 className="mb-1 text-sm font-medium">Contacts</h2>
        <p className="mb-3 text-[11px] text-[var(--muted)]">
          The only addresses Steward is allowed to pay. It never invents one.
        </p>
        <ul className="space-y-1.5">
          {contacts.map((c) => (
            <li key={c.name} className="flex items-center justify-between text-sm">
              <span>
                {c.name}
                <span className="ml-2 font-mono text-[11px] text-[var(--muted)]">{shortAddress(c.address)}</span>
              </span>
              <button
                onClick={() => removeContact(c.name)}
                className="text-xs text-[var(--muted)] hover:text-[var(--danger)]"
                aria-label={`Remove ${c.name}`}
              >
                ✕
              </button>
            </li>
          ))}
          {contacts.length === 0 && <li className="text-xs text-[var(--muted)]">None yet.</li>}
        </ul>
        <div className="mt-3 space-y-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name (e.g. Ada)"
            className="glass w-full rounded-lg px-3 py-1.5 text-sm outline-none"
          />
          <input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Stacks address (ST… / SP…)"
            className="glass w-full rounded-lg px-3 py-1.5 font-mono text-xs outline-none"
          />
          <button
            onClick={addContact}
            disabled={!newName.trim() || !newAddress.trim()}
            className="w-full rounded-lg border border-[var(--surface-border)] px-3 py-1.5 text-xs text-[var(--muted)] transition-colors hover:text-white disabled:opacity-40"
          >
            Add contact
          </button>
        </div>
      </section>
    </div>
  );
}
