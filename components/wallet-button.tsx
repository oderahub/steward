"use client";

import { shortAddress } from "@/lib/contacts";

export function WalletButton({
  address,
  connecting,
  onConnect,
  onDisconnect,
}: {
  address: string | null;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  if (address) {
    return (
      <button
        onClick={onDisconnect}
        title="Disconnect"
        className="glass rounded-full px-4 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:text-white"
      >
        <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[var(--brand)]" />
        {shortAddress(address)}
      </button>
    );
  }
  return (
    <button
      onClick={onConnect}
      disabled={connecting}
      className="rounded-full bg-[var(--brand)] px-4 py-1.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {connecting ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
