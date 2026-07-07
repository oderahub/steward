# Steward — Talk to Your Vault

> **Intent-Based Programmable Finance for FlowVault**
>
> Describe what you want your money to do in plain English. Steward compiles your intent into secure, verifiable FlowVault routing plans that you review and sign yourself.

Built for the **FlowVault Builder Bounty** under **Experimental Money Behaviors (AI Treasury Agents)**.

---

## Why Steward?

FlowVault gives developers powerful programmable money primitives through **Lock**, **Split**, and **Hold**.

However, configuring those primitives still requires users to think like protocol developers:

* Calculate percentages manually
* Convert dates into block heights
* Configure routing rules
* Enter recipient addresses
* Understand protocol constraints

Steward removes that translation layer.

Instead of configuring transactions manually, users simply describe **financial intent**.

Steward compiles that intent into valid FlowVault routing plans while preserving FlowVault's security model and requiring explicit wallet approval for every transaction.

---

## Example

> **You**

> "I got paid 50 USDCx. Save 30% until August, send Ada 15%, keep the rest."

↓

Steward compiles:

* 🔒 Lock **15 USDCx** until block **215,847**
* 💸 Split **7.5 USDCx** to Ada
* 💰 Hold **27.5 USDCx**

↓

You review the generated routing plan.

↓

You sign with your wallet.

↓

FlowVault executes the transaction on-chain.

---

## What Makes Steward Different?

Steward is **not** another FlowVault dashboard.

Instead of asking users to manually configure routing rules, Steward introduces **intent-driven programmable finance**.

| Traditional FlowVault Apps     | Steward                          |
| ------------------------------ | -------------------------------- |
| Configure routing manually     | Describe financial intent        |
| Calculate percentages          | Compiler calculates values       |
| Convert dates to block heights | Compiler estimates block heights |
| Enter addresses                | BNS names resolved & verified    |
| Manual forms                   | Conversational planning          |
| Manual routing                 | Intent compilation               |

The innovation is not the chatbot.

The innovation is allowing programmable financial behavior to be authored through natural language and compiled into deterministic FlowVault transactions.

Steward is not a replacement for FlowVault — it is an **intent compiler** that expands how users interact with FlowVault. Instead of manually configuring routing rules, users express financial intent, and Steward compiles it into valid, auditable FlowVault transactions.

---

# How It Works

Steward treats AI as a **compiler**, not an executor.

1. User describes financial intent.

2. Steward compiles:

   * Dates → block heights
   * Percentages → token amounts
   * BNS names (e.g. `ada.btc`) → STX addresses
   * Financial intent → FlowVault routing rules

3. Deterministic validation checks:

   * Valid wallet addresses
   * Future lock blocks
   * No split-to-self
   * `split + lock ≤ deposit`
   * FlowVault routing invariants

4. User reviews the generated routing plan.

5. User signs using their wallet.

The AI never signs transactions and never controls funds.

---

# FlowVault Integration

Steward integrates directly with the deployed **flowvault-v2** contracts through the official **flowvault-sdk**.

Features include:

* ✅ Official FlowVault SDK
* ✅ Deployed FlowVault contracts
* ✅ Stacks Testnet
* ✅ Wallet-signed transactions
* ✅ Live vault state using `get-vault-state`
* ✅ Intelligent routing rule reuse
* ✅ No custom vault contracts

Supported FlowVault routing configurations:

* Lock only
* Split only
* Hold only
* Lock + Split + Hold in a single deposit

### Multi-Recipient Compilation

FlowVault currently supports a single split recipient per deposit.

When a user requests multiple recipients, Steward deterministically lowers that request into multiple valid FlowVault transactions while preserving the intended financial behavior.

Rather than exposing protocol limitations to users, Steward compiles around them the same way a compiler targets a constrained instruction set.

---

# Security Model

Steward never has custody of user assets.

The AI **cannot**:

* Sign transactions
* Move funds
* Access private keys
* Bypass wallet approval

Instead, the AI only proposes routing plans.

Every generated plan passes deterministic validation before reaching the wallet.

Every transaction still requires explicit user approval and is protected by FlowVault and Stacks post-conditions.

---

# Architecture

```text
                 Natural Language
                        │
                        ▼
               Steward AI Compiler
                        │
        ┌───────────────┼────────────────┐
        │               │                │
        ▼               ▼                ▼
 Read Vault State  Estimate Blocks  Compile Routing
        │               │                │
        └───────────────┼────────────────┘
                        ▼
             Deterministic Validation
                        │
                        ▼
                Review Flow Card
                        │
                        ▼
              Wallet Signature
                        │
                        ▼
              FlowVault v2 (Stacks)
```

---

# Project Structure

```text
app/
 └── api/chat/
      └── route.ts

components/
 └── flow-card.tsx

lib/
 ├── compile.ts
 ├── blocks.ts
 └── wallet.ts
```

---

# Getting Started

```bash
npm install

cp .env.example .env.local

npm run dev
```

Required environment variables:

| Variable                        | Description                                     |
| ------------------------------- | ----------------------------------------------- |
| `AI_GATEWAY_API_KEY`            | Vercel AI Gateway API key                       |
| `STEWARD_MODEL`                 | AI model (default: `anthropic/claude-sonnet-5`) |
| `NEXT_PUBLIC_FLOWVAULT_NETWORK` | `testnet`                                       |

You'll need:

* Leather or Xverse wallet
* Testnet STX
* Testnet USDCx

---

# Example Prompts

> "What's in my vault?"

> "Lock 5 USDCx until tomorrow morning."

> "Save 30% of my next deposit until next month."

> "Send ada.btc 10% and keep the rest liquid."

> "Pay ada.btc 5 USDCx, ben.btc 3 USDCx, and lock 10 USDCx until Friday."

### Human-readable payments

Steward resolves recipients the way people actually refer to them:

* **Native Stacks BNS lookup** on the active network (`ada.btc` is registered on
  testnet and resolves natively)
* **Automatic fallback to mainnet BNS** with transparent address conversion for
  testing: when a mainnet name is used in the testnet demo, Steward derives the
  corresponding testnet address from the same public key hash and clearly
  displays both the original and converted address
* **Every resolved address is shown before signing** — resolution is never silent

The review card always shows the name **and** the exact address it resolves to,
plus a validation line (`✓ routing valid · ✓ address resolved · ✓ future lock
block`) confirming the plan passed the compiler's invariant checks.

---

# Ecosystem Value

Steward demonstrates a new interaction model for programmable finance.

Rather than requiring users to manually configure protocol parameters, Steward allows them to express financial intent in natural language and compiles that intent into secure, auditable FlowVault transactions.

Instead of replacing FlowVault, Steward expands its accessibility by making programmable money easier to use while keeping execution fully transparent, deterministic, and under user control.

Steward showcases how AI agents can safely orchestrate programmable money without ever becoming custodians of user assets.
