# Steward — talk to your vault

An **AI CFO for your Stacks wallet**: you tell it what you want your money to do
in plain English, and it compiles that into a
[FlowVault](https://flow-vault.dev) `lock / split / hold` flow you review and
sign in your own wallet.

> "I got paid 50 USDCx — save 30% until August, send Ada her 15% cut, keep the
> rest spendable."
>
> → one deposit: `lock 15 → block 215,847 (≈ Aug 1)` · `split 7.5 → SP…ADA` ·
> `hold 27.5` — rendered as a card, signed by **you**, auditable on the explorer.

Built for the **FlowVault Builder Bounty** · category *Experimental Money
Behaviors* (AI treasury agents).

---

## The thesis

FlowVault gives money a tiny instruction set: at deposit time you can **split**
to one recipient, **lock** a slice to yourself until a block height, and
**hold** the rest. Every app so far puts a *form* in front of that instruction
set — the human still translates "until December" into a block height and
"Ada's cut" into micro-units, by hand.

Steward inverts the interface. **The LLM is the compiler, not the executor:**

1. **You speak intent** — amounts, people, dates.
2. **The agent compiles** — converts dates → blocks, contacts → addresses,
   percentages → micro-units, and proposes a flow plan.
3. **Deterministic code validates** — every plan passes through the same
   invariant checks the contract enforces (`split + lock ≤ amount`, no
   split-to-self, future lock block…). A hallucinated plan **cannot** reach
   your wallet; it either validates or bounces back to the agent with a
   readable error.
4. **You sign** — the card shows the exact micro-units, the full recipient
   address, the lock block *and* its approximate date, plus the raw routing
   rules. The transaction carries a `willSendEq` post-condition, so the chain
   itself enforces that no more than the displayed amount leaves your wallet.

The agent **never holds keys, never signs, and cannot move funds.** Its only
write-shaped ability is *proposing* a plan.

## FlowVault integration

- Composes the **deployed `flowvault-v2` contract** via `flowvault-sdk` — no
  custom vault contract.
- All three primitives, driven by language: time phrases → `lock`, third
  parties → `split`, the remainder → `hold`.
- **Multi-recipient lowering:** the contract allows one split recipient per
  deposit, so "pay Ada and Ben" is compiled into *sequential* deposits with
  local nonce tracking — the compiler targets the instruction set's
  constraints the way a real compiler targets a small ISA.
- Live reads: the agent answers "what's in my vault?" from `get-vault-state`
  (balances, lock expiry, active rules, chain tip), never from memory.
- `set-routing-rules` is skipped when the on-chain rules already match the
  plan (one wallet signature instead of two).

## Architecture

```
you ──► /api/chat  (AI SDK v6 · Vercel AI Gateway)
            │  tools:
            │   read_vault_state          ← SDK get-vault-state (server-side)
            │   estimate_block_for_date   ← chain tip + calibrated block time
            │   propose_flow              ← compilePlan() = contract invariants
            ▼
        flow card (client) ──► your wallet signs ──► set-routing-rules? + deposit
                                                        │ post-condition: willSendEq
                                                        ▼
                                            flowvault-v2 on Stacks testnet
```

Key files:

- [app/api/chat/route.ts](app/api/chat/route.ts) — the agent (system prompt + 3 tools)
- [lib/compile.ts](lib/compile.ts) — the LLM↔chain trust boundary
- [lib/blocks.ts](lib/blocks.ts) — date ↔ block math
- [components/flow-card.tsx](components/flow-card.tsx) — review + sign surface
- [lib/wallet.ts](lib/wallet.ts) — non-custodial @stacks/connect signing, nonce
  tracking across sequential txs

## Run it

```bash
npm install
cp .env.example .env.local   # add your AI_GATEWAY_API_KEY
npm run dev
```

Env vars (see [.env.example](.env.example)):

| var | what |
|---|---|
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway key (dashboard → AI Gateway) |
| `STEWARD_MODEL` | gateway model slug, default `anthropic/claude-sonnet-5` |
| `NEXT_PUBLIC_FLOWVAULT_NETWORK` | `testnet` (default) |

You'll need a **testnet** wallet (Leather / Xverse) with STX for fees and
USDCx to route (faucet available in the FlowVault Telegram group).

## Try saying

- "What's in my vault right now?"
- "Lock 5 of a 10 USDCx deposit until tomorrow morning."
- "I got paid 50 — save 30% for a month, send 10% to Ada, rest liquid."
- "Pay Ada 5 and Ben 3, and lock 10 for me until Friday." *(watch it compile
  two sequential deposits)*
