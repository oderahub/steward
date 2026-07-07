/**
 * The Steward agent.
 *
 * Routed through the Vercel AI Gateway ("provider/model" string). The agent
 * NEVER signs and never sees a key — its only write-shaped ability is
 * `propose_flow`, which runs the intent through `compilePlan` (the same
 * invariant checks the contract enforces). Valid plans render as a flow card
 * in the chat; the human signs in their own wallet.
 *
 * Recipients are identified by BNS name (ada.btc) or a pasted address —
 * resolution is never silent: the resolved address always appears on the
 * review card next to the name.
 */
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from "ai";
import { z } from "zod";
import { readClient } from "@/lib/flowvault";
import { getCurrentBlock, blockForDate } from "@/lib/blocks";
import { compilePlan } from "@/lib/compile";
import { resolveBnsName } from "@/lib/bns";
import { APPROX_SECONDS_PER_BLOCK, NETWORK, VAULT_CONTRACT_ID } from "@/lib/config";
import { microToToken } from "flowvault-sdk";

export const maxDuration = 120;

function systemPrompt(walletAddress: string | null): string {
  return `You are Steward, an AI CFO for the user's Stacks wallet. You compile plain-English
intent into FlowVault deposit flows on ${NETWORK} (contract ${VAULT_CONTRACT_ID}).

A FlowVault deposit routes one amount three ways, all in a single transaction:
- SPLIT: sent immediately to one third-party recipient (pass-through).
- LOCK: stays in the user's own vault, untouchable until a future block height.
  Locks are self-only and irreversible — no early unlock exists, not even for the user.
- HOLD: the remainder stays liquid in the user's vault, withdrawable any time.

The token is USDCx (6 decimals). Always talk to the user in whole USDCx.

Hard rules:
- You NEVER execute anything. You propose flows with the propose_flow tool; the app
  renders a card and the user reviews and signs in their own wallet. Never claim a
  transaction happened — only that a plan is ready to sign.
- One split recipient per deposit. If the user wants to pay two people, compile it
  into two sequential flows (divide the deposit sensibly) and propose both, in order.
- Recipients are BNS names (like ada.btc) or Stacks addresses the user pasted.
  NEVER invent or guess an address. When the user gives a BNS name, resolve it with
  resolve_bns_name and pass the resolution through to propose_flow (splitName,
  splitRegistry, and splitMainnetAddress when present) so the card shows the name
  AND the resolved address — resolution is never silent. When the name was found on
  the mainnet registry, explain briefly: the payment goes to the ${NETWORK} address
  derived from the same public key hash as the mainnet owner, and both forms appear
  on the card. Don't mention registries at all for native ${NETWORK} names. If a
  name doesn't resolve, say so and ask for an address.
- Never guess block heights. Convert dates with estimate_block_for_date — it needs an
  ISO date, so first turn relative phrases ("tomorrow morning", "in two weeks",
  "Friday") into a concrete ISO date/time yourself using the current date below;
  only ask the user when the phrase is genuinely ambiguous. When you
  mention a lock, state both the block and the approximate date, and remind the user
  the date is an estimate (~${APPROX_SECONDS_PER_BLOCK}s per block) while the block is exact.
- Before proposing, if you need balances or current rules, call read_vault_state.
- If no wallet is connected, ask the user to connect one first — you can still answer
  questions.
- Warn briefly when a plan locks a large share (>75%) of the deposit, since locks are
  irreversible until they expire.

Style: concise and plain-spoken. After proposing a flow, summarize it in one short
sentence and tell the user to review and sign the card. Don't repeat the card's
numbers in full. When a reply covers more than one fact (balances, multi-step
plans, resolution details), format it as short markdown bullets ("- …"); use
**bold** for amounts and \`code\` for addresses and block heights. Keep one-fact
answers as a single plain sentence.

Current date/time (UTC): ${new Date().toISOString()}
Connected wallet: ${walletAddress ?? "(not connected)"}`;
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    messages: UIMessage[];
    walletAddress?: string | null;
  };
  const walletAddress = body.walletAddress ?? null;

  const result = streamText({
    model: process.env.STEWARD_MODEL || "anthropic/claude-sonnet-5",
    system: systemPrompt(walletAddress),
    messages: await convertToModelMessages(body.messages),
    stopWhen: stepCountIs(10),
    tools: {
      read_vault_state: tool({
        description:
          "Read the current on-chain FlowVault state for a Stacks address: total / locked / unlocked balances (micro-units, 6 decimals), the lock expiry block, active routing rules, and the current chain block height.",
        inputSchema: z.object({
          address: z.string().describe("The Stacks address to read (usually the connected wallet)"),
        }),
        execute: async ({ address }) => {
          try {
            const state = await readClient(address).getVaultState(address);
            return {
              ok: true,
              state,
              display: {
                total: microToToken(state.totalBalance),
                locked: microToToken(state.lockedBalance),
                unlocked: microToToken(state.unlockedBalance),
              },
            };
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : "vault read failed" };
          }
        },
      }),

      estimate_block_for_date: tool({
        description:
          "Convert a future date/time into an approximate Stacks block height for a lock. Returns the current block and the target block. Always use this instead of guessing block heights.",
        inputSchema: z.object({
          date: z
            .string()
            .describe("Future date/time as ISO 8601, e.g. 2026-12-15 or 2026-12-15T09:00:00Z"),
        }),
        execute: async ({ date }) => {
          try {
            const target = new Date(date);
            if (Number.isNaN(target.getTime())) {
              return { ok: false, error: `Could not parse date: "${date}"` };
            }
            const currentBlock = await getCurrentBlock();
            const block = blockForDate(target, currentBlock);
            return {
              ok: true,
              currentBlock,
              block,
              blocksFromNow: block - currentBlock,
              approxSecondsPerBlock: APPROX_SECONDS_PER_BLOCK,
            };
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : "block estimate failed" };
          }
        },
      }),

      resolve_bns_name: tool({
        description:
          'Resolve a BNS name (e.g. "ada.btc") to a Stacks address on the active network. Tries the active network registry first; on testnet falls back to the mainnet registry and returns the testnet address derived from the same public key hash (mainnetAddress is included for display). Always resolve names with this tool — never guess. The resolution is shown to the user on the review card.',
        inputSchema: z.object({
          name: z.string().describe('The BNS name to resolve, e.g. "ada.btc"'),
        }),
        execute: async ({ name }) => {
          try {
            const r = await resolveBnsName(name);
            return { ok: true, ...r };
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : "BNS resolution failed" };
          }
        },
      }),

      propose_flow: tool({
        description:
          "Compile a deposit intent into a validated FlowVault flow plan. The app renders the returned plan as a card the user can review and sign — this does NOT execute anything. Amounts are whole USDCx strings. If validation fails you get a readable error back: fix the plan and re-propose.",
        inputSchema: z.object({
          amount: z.string().describe('Total deposit in whole USDCx, e.g. "500" or "12.5"'),
          splitAmount: z
            .string()
            .default("0")
            .describe('Portion sent to the recipient, whole USDCx ("0" for none)'),
          splitAddress: z
            .string()
            .nullable()
            .default(null)
            .describe("Stacks address receiving the split (required when splitAmount > 0)"),
          splitName: z
            .string()
            .nullable()
            .default(null)
            .describe(
              'BNS name the splitAddress was resolved from (e.g. "ada.btc"), so the card shows both. Null when the user pasted a raw address.',
            ),
          splitRegistry: z
            .string()
            .nullable()
            .default(null)
            .describe(
              'Registry the BNS name resolved on, from resolve_bns_name ("testnet" | "mainnet"). Null for raw addresses.',
            ),
          splitMainnetAddress: z
            .string()
            .nullable()
            .default(null)
            .describe(
              "mainnetAddress from resolve_bns_name when the name was found on mainnet and converted — shown on the card. Null otherwise.",
            ),
          lockAmount: z
            .string()
            .default("0")
            .describe('Portion locked for the depositor, whole USDCx ("0" for none)'),
          lockUntilBlock: z
            .number()
            .int()
            .default(0)
            .describe(
              "Block height the lock holds until (required when lockAmount > 0; get it from estimate_block_for_date)",
            ),
          memo: z
            .string()
            .describe('One short line describing the flow in the user\'s terms, e.g. "Payday: save 30%, pay ada.btc"'),
        }),
        execute: async (input) => {
          if (!walletAddress) {
            return { ok: false as const, error: "No wallet connected — ask the user to connect first." };
          }
          try {
            const currentBlock = await getCurrentBlock();
            const plan = compilePlan({
              amount: input.amount,
              splitAmount: input.splitAmount,
              splitAddress: input.splitAddress,
              splitName: input.splitName,
              splitRegistry: input.splitRegistry,
              splitMainnetAddress: input.splitMainnetAddress,
              lockAmount: input.lockAmount,
              lockUntilBlock: input.lockUntilBlock,
              selfAddress: walletAddress,
              currentBlock,
              memo: input.memo,
            });
            return { ok: true as const, plan };
          } catch (e) {
            return { ok: false as const, error: e instanceof Error ? e.message : "compile failed" };
          }
        },
      }),
    },
  });

  return result.toUIMessageStreamResponse();
}
