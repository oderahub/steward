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
        className="cursor-pointer rounded-full border border-[var(--border)] bg-cream px-4 py-[7px] font-mono text-[11.5px] text-[var(--ink-muted)] transition-colors hover:text-ink"
      >
        <span className="mr-2 inline-block h-[7px] w-[7px] rounded-full bg-gold" />
        {shortAddress(address)}
      </button>
    );
  }
  return (
    <button
      onClick={onConnect}
      disabled={connecting}
      className="cursor-pointer rounded-full bg-gold px-[18px] py-2 font-sans text-[12.5px] font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {connecting ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
