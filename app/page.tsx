"use client";

import { useWallet } from "@/hooks/use-wallet";
import { Chat } from "@/components/chat";
import { VaultPanel } from "@/components/vault-panel";
import { WalletButton } from "@/components/wallet-button";
import { NETWORK } from "@/lib/config";

export default function Home() {
  const { address, connect, disconnect, connecting } = useWallet();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="glass sticky top-0 z-50">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-3.5 text-sm">
          <span className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--brand)]" />
            Steward
          </span>
          <span className="rounded-full border border-[var(--surface-border)] px-3 py-1 text-xs text-[var(--muted)]">
            Stacks {NETWORK} · FlowVault
          </span>
          <div className="ml-auto">
            <WalletButton
              address={address}
              connecting={connecting}
              onConnect={connect}
              onDisconnect={disconnect}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-[1fr_320px]">
        <div className="min-h-[70dvh]">
          <Chat walletAddress={address} />
        </div>
        <aside>
          <VaultPanel address={address} />
        </aside>
      </main>
    </div>
  );
}
