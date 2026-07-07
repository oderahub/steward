/**
 * The compiler: a validated, JSON-serializable flow plan.
 *
 * This is the trust boundary between the LLM and the chain. The agent never
 * emits contract arguments — it emits *intent* (amounts, a recipient, an
 * unlock block) into `compilePlan`, which enforces every invariant the
 * deployed flowvault-v2 contract has (verified against the contract source):
 *
 *   - splitAmount ≤ amount, lockAmount ≤ amount
 *   - splitAmount + lockAmount ≤ amount
 *   - lockAmount ≤ hold (hold = amount − splitAmount)     [ERR-LOCK-EXCEEDS-HOLD]
 *   - splitAddress valid, required & ≠ self when split > 0 [ERR-SPLIT-TO-SELF]
 *   - lockUntilBlock > currentBlock when lockAmount > 0    [ERR-INVALID-LOCK-BLOCK]
 *
 * An invalid proposal throws a *readable* error that is returned to the agent,
 * which self-corrects and re-proposes. A hallucinated plan cannot reach the
 * wallet: it either validates here or bounces.
 *
 * Everything in a FlowPlan is a string/number (no bigint) so it can travel
 * as a tool result through the AI SDK stream to the client, which re-hydrates
 * it into RoutingRules at signing time.
 */
import { isValidAddress, microToToken, tokenToMicro } from "flowvault-sdk";
import { approxDateForBlock } from "./blocks";

export interface CompileInput {
  /** Total deposit, whole USDCx (e.g. "500" or "12.5"). */
  amount: string;
  /** Portion split to a third party, whole USDCx ("0" for none). */
  splitAmount: string;
  /** Recipient of the split (required when splitAmount > 0). */
  splitAddress: string | null;
  /** Portion locked for the depositor, whole USDCx ("0" for none). */
  lockAmount: string;
  /** Block the lock holds until (required, > currentBlock, when lockAmount > 0). */
  lockUntilBlock: number;
  /** The depositor — so split-to-self is rejected before the chain does it. */
  selfAddress: string;
  /** Chain tip at proposal time. */
  currentBlock: number;
  /** One-line human description the agent wrote for this flow. */
  memo: string;
  /**
   * Human name the split recipient was resolved FROM (BNS name like
   * "ada.btc"), display-only — the card always shows name AND address so a
   * resolution is never silent.
   */
  splitName?: string | null;
  /** Which BNS registry resolved the name ("testnet" | "mainnet"), display-only. */
  splitRegistry?: string | null;
  /**
   * The mainnet owner address when the name was found on mainnet and the
   * routed address is its testnet form (derived from the same public key
   * hash). Display-only — shown so the conversion is transparent.
   */
  splitMainnetAddress?: string | null;
}

/** JSON-safe plan: what the agent proposes, the card renders, the user signs. */
export interface FlowPlan {
  amountMicro: string;
  rules: {
    lockAmount: string;
    lockUntilBlock: number;
    splitAddress: string | null;
    splitAmount: string;
  };
  breakdown: {
    /** Leaves the vault immediately to splitAddress. */
    splitMicro: string;
    /** Stays in the vault, locked until lockUntilBlock. */
    lockMicro: string;
    /** Stays in the vault and is withdrawable now. */
    liquidMicro: string;
  };
  display: {
    amount: string;
    split: string;
    lock: string;
    liquid: string;
    splitAddress: string | null;
    /** BNS name the recipient resolved from (shown alongside the address). */
    splitName: string | null;
    /** Registry the name resolved on ("testnet" | "mainnet"), null for raw addresses. */
    splitRegistry: string | null;
    /** Mainnet owner address when the routed address is a converted testnet form. */
    splitMainnetAddress: string | null;
    lockUntilBlock: number;
    /** ISO date the lock approximately opens (display only), null if no lock. */
    approxUnlock: string | null;
  };
  memo: string;
  proposedAtBlock: number;
}

function toMicro(label: string, value: string): bigint {
  let micro: bigint;
  try {
    micro = tokenToMicro(value.trim());
  } catch {
    throw new Error(`${label} is not a valid USDCx amount: "${value}"`);
  }
  if (micro < 0n) throw new Error(`${label} cannot be negative`);
  return micro;
}

export function compilePlan(input: CompileInput): FlowPlan {
  const amountMicro = toMicro("Deposit amount", input.amount);
  const splitMicro = toMicro("Split amount", input.splitAmount);
  const lockMicro = toMicro("Lock amount", input.lockAmount);

  if (amountMicro <= 0n) throw new Error("Deposit amount must be greater than zero");
  if (splitMicro + lockMicro > amountMicro) {
    throw new Error(
      `Split (${microToToken(splitMicro)}) + lock (${microToToken(lockMicro)}) exceeds the deposit (${microToToken(amountMicro)})`,
    );
  }

  let splitAddress: string | null = null;
  if (splitMicro > 0n) {
    if (!input.splitAddress) throw new Error("A split recipient address is required when splitting");
    if (!isValidAddress(input.splitAddress)) {
      throw new Error(`Split recipient is not a valid Stacks address: "${input.splitAddress}"`);
    }
    if (input.splitAddress === input.selfAddress) {
      throw new Error("Split recipient cannot be the depositor's own address (split-to-self)");
    }
    splitAddress = input.splitAddress;
  }

  let lockUntilBlock = 0;
  if (lockMicro > 0n) {
    if (!Number.isInteger(input.lockUntilBlock) || input.lockUntilBlock <= input.currentBlock) {
      throw new Error(
        `Lock block must be a future block (got ${input.lockUntilBlock}, chain tip is ${input.currentBlock})`,
      );
    }
    lockUntilBlock = input.lockUntilBlock;
  }

  const liquidMicro = amountMicro - splitMicro - lockMicro;

  return {
    amountMicro: amountMicro.toString(),
    rules: {
      lockAmount: lockMicro.toString(),
      lockUntilBlock,
      splitAddress,
      splitAmount: splitMicro.toString(),
    },
    breakdown: {
      splitMicro: splitMicro.toString(),
      lockMicro: lockMicro.toString(),
      liquidMicro: liquidMicro.toString(),
    },
    display: {
      amount: microToToken(amountMicro),
      split: microToToken(splitMicro),
      lock: microToToken(lockMicro),
      liquid: microToToken(liquidMicro),
      splitAddress,
      splitName: splitMicro > 0n ? (input.splitName ?? null) : null,
      splitRegistry: splitMicro > 0n ? (input.splitRegistry ?? null) : null,
      splitMainnetAddress: splitMicro > 0n ? (input.splitMainnetAddress ?? null) : null,
      lockUntilBlock,
      approxUnlock:
        lockMicro > 0n
          ? approxDateForBlock(lockUntilBlock, input.currentBlock).toISOString()
          : null,
    },
    memo: input.memo,
    proposedAtBlock: input.currentBlock,
  };
}
