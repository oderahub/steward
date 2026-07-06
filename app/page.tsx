"use client";

import { useWallet } from "@/hooks/use-wallet";
import { Chat } from "@/components/chat";
import { VaultPanel } from "@/components/vault-panel";
import { WalletButton } from "@/components/wallet-button";
import { NETWORK } from "@/lib/config";

export default function Home() {
  const { address, connect, disconnect, connecting } = useWallet();

  return (
    <div className="relative z-[1] flex min-h-dvh flex-col">
      <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[rgba(251,248,241,0.9)] backdrop-blur-[10px]">
        <div className="mx-auto flex w-full max-w-[1200px] items-center gap-4 px-8 py-3.5">
          <span className="flex items-center gap-[9px] font-serif text-[21px] tracking-[-0.01em]">
            <span className="anim-beat inline-block h-2.5 w-2.5 rounded-full bg-gold" />
            Steward
          </span>
          <span className="rounded-full border border-[var(--border)] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[rgba(28,27,22,0.55)]">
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

      <main className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 gap-8 px-8 pb-8 pt-10 lg:grid-cols-[1fr_380px]">
        <div className="flex min-h-[72vh] flex-col">
          <Chat walletAddress={address} />
        </div>
        <aside className="relative z-[1] flex flex-col gap-4">
          <VaultPanel address={address} />
        </aside>
      </main>
    </div>
  );
}
