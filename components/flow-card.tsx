"use client";

/**
 * The flow card — the trust surface of the whole app, styled as a printed
 * payment order ("Ledger" variant from the design handoff): cream stock,
 * FV seal, italic serif memo, dotted-leader rows that print in with a
 * ~90ms stagger, fine-print raw rules, gold CTA, and a rotated SIGNED ✓
 * stamp on success.
 *
 * Signing logic is unchanged: set-routing-rules (skipped when on-chain rules
 * already match) then deposit, with a willSendEq post-condition capping
 * exactly what leaves the wallet.
 */
import { useState } from "react";
import type { RoutingRules } from "flowvault-sdk";
import type { FlowPlan } from "@/lib/compile";
import { fetchVaultState, signingClient } from "@/lib/flowvault";
import { walletExecutor } from "@/lib/wallet";
import { rulesEqual } from "@/lib/routing";
import { depositPostCondition } from "@/lib/postconditions";
import { explorerTx } from "@/lib/config";
import { shortAddress } from "@/lib/contacts";
import { rememberTx } from "@/lib/txlog";

export const VAULT_REFRESH_EVENT = "steward:vault-refresh";
export const HISTORY_REFRESH_EVENT = "steward:history-refresh";

interface Row {
  label: string;
  value: string;
  subLines?: string[];
}

function LedgerRow({ row, index }: { row: Row; index: number }) {
  return (
    <div
      className="anim-row flex items-baseline gap-2 py-[7px]"
      style={{ animationDelay: `${(index * 0.09).toFixed(2)}s` }}
    >
      <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
        {row.label}
      </span>
      <span className="leader" />
      <span className="text-right">
        <span className="whitespace-nowrap font-mono text-[13px] text-ink">{row.value}</span>
        {row.subLines?.map((line) => (
          <span key={line} className="mt-0.5 block font-mono text-[10.5px] text-[var(--ink-muted)]">
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * Recipient sub-lines. The mainnet-fallback path is only surfaced when it was
 * actually used: a native name reads clean; a converted one shows the mainnet
 * owner, the routed testnet form, and why they correspond.
 */
function recipientSubLines(display: FlowPlan["display"]): string[] | undefined {
  const { splitAddress, splitName, splitRegistry, splitMainnetAddress } = display;
  if (!splitAddress) return undefined;
  if (!splitName) return [`to ${shortAddress(splitAddress)}`];
  if (splitMainnetAddress) {
    return [
      `${splitName} · mainnet owner ${shortAddress(splitMainnetAddress)}`,
      `testnet form ${shortAddress(splitAddress)} · same public key hash`,
    ];
  }
  return [
    `${splitName} → ${shortAddress(splitAddress)}`,
    `✓ verified via ${splitRegistry ?? "BNS"} registry`,
  ];
}

/** Full-screen "stamped" flash shown the moment a transaction broadcasts. */
function SuccessModal({
  plan,
  txId,
  onClose,
}: {
  plan: FlowPlan;
  txId: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(28,27,22,0.78)] p-6 backdrop-blur-[8px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Transaction signed"
    >
      <div
        className="anim-bubble w-full max-w-[380px] rounded-[3px] border border-[var(--border)] bg-cream px-7 py-8 text-center shadow-[0_24px_60px_-24px_rgba(28,27,22,0.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="anim-stamp inline-block rounded-[4px] border-[3px] border-gold px-5 py-2 font-mono text-lg font-semibold tracking-[0.12em] text-gold">
          SIGNED ✓
        </span>
        <p className="mt-5 font-serif text-lg italic text-ink">{plan.memo}</p>
        <p className="mt-1 font-mono text-[13px] text-[var(--ink-muted)]">
          {plan.display.amount} USDCx · broadcast to Stacks
        </p>
        <a
          href={explorerTx(txId)}
          target="_blank"
          rel="noreferrer"
          className="mt-6 block w-full rounded-[3px] bg-gold p-3 text-[13.5px] font-semibold text-ink transition-opacity hover:opacity-90"
        >
          View on explorer →
        </a>
        <p className="mt-3 text-[10.5px] leading-[1.5] text-[var(--ink-muted)]">
          Confirms on-chain within ~a minute — balances update automatically, and the explorer
          may take a moment to index the transaction.
        </p>
        <button
          onClick={onClose}
          className="mt-3 cursor-pointer font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--ink-muted)] hover:text-ink"
        >
          Close
        </button>
      </div>
    </div>
  );
}

export function FlowCard({ plan, walletAddress }: { plan: FlowPlan; walletAddress: string | null }) {
  const [busy, setBusy] = useState(false);
  const [txId, setTxId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const hasSplit = BigInt(plan.rules.splitAmount) > 0n;
  const hasLock = BigInt(plan.rules.lockAmount) > 0n;
  const approxUnlock = plan.display.approxUnlock
    ? new Date(plan.display.approxUnlock).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const rows: Row[] = [
    { label: "Deposit", value: `${plan.display.amount} USDCx` },
    ...(hasSplit
      ? [
          {
            label: "Split → now",
            value: `${plan.display.split} USDCx`,
            // A BNS resolution is never silent: name AND resolved address.
            subLines: recipientSubLines(plan.display),
          },
        ]
      : []),
    ...(hasLock
      ? [
          {
            label: "Lock",
            value: `${plan.display.lock} USDCx`,
            subLines: [
              `until block ${plan.display.lockUntilBlock.toLocaleString()}${approxUnlock ? ` · ≈ ${approxUnlock}` : ""}`,
            ],
          },
        ]
      : []),
    { label: "Stays liquid", value: `${plan.display.liquid} USDCx` },
  ];

  const sign = async () => {
    if (!walletAddress) {
      setError("Connect your wallet first");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const rules: RoutingRules = {
        lockAmount: BigInt(plan.rules.lockAmount),
        lockUntilBlock: plan.rules.lockUntilBlock,
        splitAddress: plan.rules.splitAddress,
        splitAmount: BigInt(plan.rules.splitAmount),
      };
      const amountMicro = BigInt(plan.amountMicro);
      const state = await fetchVaultState(walletAddress);
      // The plan was validated at proposal time; re-check the lock is still in
      // the future so a stale card can't produce an on-chain revert.
      if (hasLock && plan.rules.lockUntilBlock <= state.currentBlock) {
        throw new Error("This plan's lock block has already passed — ask Steward to re-propose it.");
      }
      const client = signingClient(walletAddress, walletExecutor);
      if (!rulesEqual(state.routingRules, rules)) {
        await client.setRoutingRules(rules);
      }
      const tx = await client.deposit(amountMicro, {
        postConditionMode: "allow",
        postConditions: [depositPostCondition(walletAddress, amountMicro)],
      });
      setTxId(tx.txId);
      setShowSuccess(true);
      // Optimistic record → the history drawer shows this flow as "pending"
      // immediately, before Hiro indexes it a block later.
      rememberTx({
        txId: tx.txId,
        memo: plan.memo,
        ts: Date.now(),
        fn: "deposit",
        amounts: {
          deposited: plan.amountMicro,
          split: plan.rules.splitAmount,
          locked: plan.rules.lockAmount,
        },
      });
      // Broadcast ≠ confirmed: refresh now (mempool) and again as the block
      // lands so wallet/vault balances catch up without a manual refresh.
      window.dispatchEvent(new Event(VAULT_REFRESH_EVENT));
      window.dispatchEvent(new Event(HISTORY_REFRESH_EVENT));
      for (const delay of [15_000, 45_000, 90_000]) {
        setTimeout(() => {
          window.dispatchEvent(new Event(VAULT_REFRESH_EVENT));
          window.dispatchEvent(new Event(HISTORY_REFRESH_EVENT));
        }, delay);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Signing failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="anim-bubble relative my-2 max-w-[440px] rounded-[3px] border border-[var(--border)] bg-cream px-6 py-[22px] shadow-[0_14px_30px_-18px_rgba(28,27,22,0.35)]">
      <div className="absolute right-4 top-4 flex h-[26px] w-[26px] items-center justify-center rounded-full border-[1.5px] border-gold font-mono text-[9px] font-semibold text-gold">
        FV
      </div>

      <p className="mb-4 mr-10 font-serif text-xl italic text-ink">{plan.memo}</p>

      {rows.map((row, i) => (
        <LedgerRow key={row.label} row={row} index={i} />
      ))}

      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.04em] text-[rgba(28,27,22,0.45)]">
        ✓ routing valid
        {hasSplit && " · ✓ address resolved"}
        {hasLock && " · ✓ future lock block"}
      </p>

      <button
        onClick={() => setShowRaw((s) => !s)}
        className="mt-2.5 cursor-pointer font-mono text-[11px] text-[var(--ink-muted)] underline underline-offset-[3px]"
      >
        {showRaw ? "Hide" : "Show"} raw routing rules
      </button>
      {showRaw && (
        <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap rounded-[3px] border border-[var(--border)] bg-[var(--raw-bg)] p-3 font-mono text-[10.5px] leading-[1.6] text-[rgba(28,27,22,0.75)]">
          {JSON.stringify(plan.rules, null, 2)}
        </pre>
      )}

      <div className="mt-4">
        {txId ? (
          <div className="flex items-center gap-3.5">
            <span className="anim-stamp inline-block rounded-[4px] border-2 border-gold px-[13px] py-[5px] font-mono text-xs font-semibold tracking-[0.1em] text-gold">
              SIGNED ✓
            </span>
            <a
              href={explorerTx(txId)}
              target="_blank"
              rel="noreferrer"
              className="text-[12.5px] text-gold hover:underline"
            >
              View on explorer →
            </a>
          </div>
        ) : (
          <>
            <button
              onClick={sign}
              disabled={busy || !walletAddress}
              className="w-full cursor-pointer rounded-[3px] bg-gold p-3 text-[13.5px] font-semibold text-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Waiting for wallet…" : walletAddress ? "Review in wallet & sign" : "Connect wallet to sign"}
            </button>
            <p className="mt-2.5 text-[11px] leading-[1.5] text-[var(--ink-muted)]">
              Steward only proposed this. Nothing moves until you sign.
            </p>
          </>
        )}
        {error && <p className="mt-2 text-[11.5px] text-[var(--danger)]">{error}</p>}
      </div>

      {showSuccess && txId && (
        <SuccessModal plan={plan} txId={txId} onClose={() => setShowSuccess(false)} />
      )}
    </div>
  );
}
