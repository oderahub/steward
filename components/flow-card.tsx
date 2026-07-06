"use client";

/**
 * The flow card — the trust surface of the whole app.
 *
 * Renders a compiled FlowPlan exactly as it will execute: every amount in
 * micro-precision USDCx, the recipient's full address, the lock block AND its
 * approximate date, plus the raw routing rules behind a toggle. What you see
 * here is what the wallet's post-condition enforces.
 *
 * Signing runs the same two-step Susu proved out: set-routing-rules (skipped
 * when the on-chain rules already match) then deposit, with a willSendEq
 * post-condition capping exactly what leaves the wallet.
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

export const VAULT_REFRESH_EVENT = "steward:vault-refresh";

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</span>
      <span className="text-right text-sm">
        {value}
        {sub && <span className="ml-2 text-xs text-[var(--muted)]">{sub}</span>}
      </span>
    </div>
  );
}

export function FlowCard({ plan, walletAddress }: { plan: FlowPlan; walletAddress: string | null }) {
  const [busy, setBusy] = useState(false);
  const [txId, setTxId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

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
      window.dispatchEvent(new Event(VAULT_REFRESH_EVENT));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Signing failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass float-in my-2 max-w-md rounded-2xl p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{plan.memo}</p>
        <span className="rounded-full border border-[var(--surface-border)] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[var(--muted)]">
          flow plan
        </span>
      </div>

      <div className="divide-y divide-[var(--surface-border)]">
        <Row label="Deposit" value={`${plan.display.amount} USDCx`} />
        {hasSplit && (
          <Row
            label="Split → now"
            value={`${plan.display.split} USDCx`}
            sub={plan.display.splitAddress ? `to ${shortAddress(plan.display.splitAddress)}` : undefined}
          />
        )}
        {hasLock && (
          <Row
            label="Lock"
            value={`${plan.display.lock} USDCx`}
            sub={`until block ${plan.display.lockUntilBlock.toLocaleString()}${approxUnlock ? ` · ≈ ${approxUnlock}` : ""}`}
          />
        )}
        <Row label="Stays liquid" value={`${plan.display.liquid} USDCx`} />
      </div>

      <button
        onClick={() => setShowRaw((s) => !s)}
        className="mt-2 text-xs text-[var(--muted)] underline-offset-2 hover:underline"
      >
        {showRaw ? "Hide" : "Show"} raw routing rules
      </button>
      {showRaw && (
        <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-[var(--muted)]">
          {JSON.stringify(plan.rules, null, 2)}
        </pre>
      )}

      <div className="mt-3">
        {txId ? (
          <a
            href={explorerTx(txId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm text-[var(--brand)] hover:underline"
          >
            <span>Signed ✓ view on explorer</span>
          </a>
        ) : (
          <button
            onClick={sign}
            disabled={busy || !walletAddress}
            className="w-full rounded-xl bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Waiting for wallet…" : walletAddress ? "Review in wallet & sign" : "Connect wallet to sign"}
          </button>
        )}
        {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
        {!txId && (
          <p className="mt-2 text-[11px] text-[var(--muted)]">
            Steward only proposed this. Nothing moves until you sign — the wallet enforces the exact
            amount with a post-condition.
          </p>
        )}
      </div>
    </div>
  );
}
