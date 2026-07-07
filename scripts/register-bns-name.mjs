/**
 * Register a BNS v1 name on Stacks TESTNET for a throwaway demo account.
 *
 * Used to register `ada.btc` so the Steward demo can pay a name that resolves
 * natively on testnet. Standard core-contract flow, same as any wallet would do:
 *   1. generate (or load) a keypair, fund it from the Hiro testnet faucet
 *   2. name-preorder(hash160(name + "." + namespace + salt), price)
 *   3. wait a block, then name-register(namespace, name, salt, zonefile-hash)
 *
 * Usage:  node scripts/register-bns-name.mjs <name> <namespace> <key-file.json>
 * The key file is created if missing — keep it OUT of the repo.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  broadcastTransaction,
  makeContractCall,
  getAddressFromPrivateKey,
  Cl,
} from "@stacks/transactions";

const API = "https://api.testnet.hiro.so";
const BNS = { contractAddress: "ST000000000000000000002AMW42H", contractName: "bns" };
const FEE = 10_000n;

const [name, namespace, keyFile] = process.argv.slice(2);
if (!name || !namespace || !keyFile) {
  console.error("usage: node scripts/register-bns-name.mjs <name> <namespace> <key-file.json>");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash160 = (buf) =>
  createHash("ripemd160").update(createHash("sha256").update(buf).digest()).digest();

function loadOrCreateKey() {
  if (existsSync(keyFile)) {
    const saved = JSON.parse(readFileSync(keyFile, "utf8"));
    console.log(`key file found — address ${saved.address}`);
    return saved;
  }
  const privKey = randomBytes(32).toString("hex") + "01";
  const address = getAddressFromPrivateKey(privKey, "testnet");
  const saved = { privKey, address, createdAt: new Date().toISOString() };
  writeFileSync(keyFile, JSON.stringify(saved, null, 2), { mode: 0o600 });
  console.log(`generated new key — address ${address} (saved to ${keyFile})`);
  return saved;
}

async function stxBalance(address) {
  const res = await fetch(`${API}/extended/v1/address/${address}/balances`);
  const data = await res.json();
  return BigInt(data?.stx?.balance ?? 0);
}

async function ensureFunded(address) {
  let balance = await stxBalance(address);
  if (balance > 0n) {
    console.log(`already funded: ${balance} µSTX`);
    return;
  }
  console.log("requesting testnet STX from the Hiro faucet…");
  const res = await fetch(`${API}/extended/v1/faucets/stx?address=${address}&stacking=false`, {
    method: "POST",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`faucet failed (${res.status}): ${JSON.stringify(body)}`);
  console.log(`faucet tx: ${body.txId ?? "(pending)"} — waiting for balance…`);
  for (let i = 0; i < 60; i++) {
    await sleep(10_000);
    balance = await stxBalance(address);
    if (balance > 0n) {
      console.log(`funded: ${balance} µSTX`);
      return;
    }
    process.stdout.write(".");
  }
  throw new Error("faucet never landed after 10 minutes");
}

async function nextNonce(address) {
  const res = await fetch(`${API}/extended/v1/address/${address}/nonces`);
  const data = await res.json();
  return BigInt(data.possible_next_nonce ?? 0);
}

async function currentBlock() {
  const res = await fetch(`${API}/v2/info`);
  return (await res.json()).stacks_tip_height;
}

async function waitForTx(txid) {
  for (let i = 0; i < 120; i++) {
    await sleep(10_000);
    const res = await fetch(`${API}/extended/v1/tx/0x${txid.replace(/^0x/, "")}`);
    if (!res.ok) continue;
    const tx = await res.json();
    if (tx.tx_status === "success") return tx;
    if (tx.tx_status?.startsWith("abort")) {
      throw new Error(`tx ${txid} failed: ${tx.tx_status} ${tx.tx_result?.repr ?? ""}`);
    }
    process.stdout.write("·");
  }
  throw new Error(`tx ${txid} not confirmed after 20 minutes`);
}

async function namePrice() {
  const res = await fetch(
    `${API}/v2/contracts/call-read/${BNS.contractAddress}/${BNS.contractName}/get-name-price`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: BNS.contractAddress,
        arguments: [
          Cl.serialize(Cl.buffer(Buffer.from(namespace))),
          Cl.serialize(Cl.buffer(Buffer.from(name))),
        ].map((h) => (h.startsWith("0x") ? h : `0x${h}`)),
      }),
    },
  );
  const data = await res.json();
  if (!data.okay) throw new Error(`get-name-price failed: ${JSON.stringify(data)}`);
  // (ok uint) → 0x07 0x01 <16-byte big-endian uint>
  return BigInt(`0x${data.result.slice(6)}`);
}

async function call(senderKey, functionName, functionArgs, nonce) {
  const tx = await makeContractCall({
    ...BNS,
    functionName,
    functionArgs,
    senderKey,
    network: "testnet",
    fee: FEE,
    nonce,
    postConditionMode: "allow",
  });
  const result = await broadcastTransaction({ transaction: tx, network: "testnet" });
  if (result.error) throw new Error(`${functionName} broadcast failed: ${JSON.stringify(result)}`);
  console.log(`${functionName} broadcast: 0x${result.txid}`);
  return result.txid;
}

const key = loadOrCreateKey();
await ensureFunded(key.address);

const existing = await fetch(`${API}/v1/names/${name}.${namespace}`);
if (existing.ok) {
  console.log(`${name}.${namespace} is already registered:`, await existing.json());
  process.exit(0);
}

const price = await namePrice();
console.log(`name price: ${price} µSTX`);

const salt = key.salt ? Buffer.from(key.salt, "hex") : randomBytes(20);
writeFileSync(keyFile, JSON.stringify({ ...key, salt: salt.toString("hex") }, null, 2), {
  mode: 0o600,
});

const fqnSalted = Buffer.concat([
  Buffer.from(name),
  Buffer.from("."),
  Buffer.from(namespace),
  salt,
]);
const hashed = hash160(fqnSalted);

let nonce = await nextNonce(key.address);
const preorderBlock = await currentBlock();
const preorderTxid = await call(
  key.privKey,
  "name-preorder",
  [Cl.buffer(hashed), Cl.uint(price)],
  nonce,
);
console.log("waiting for preorder to confirm…");
await waitForTx(preorderTxid);

// register must land in a LATER block than the preorder
console.log("\npreorder confirmed — waiting for the next block…");
while ((await currentBlock()) <= preorderBlock + 1) await sleep(10_000);

nonce = await nextNonce(key.address);
const registerTxid = await call(
  key.privKey,
  "name-register",
  [
    Cl.buffer(Buffer.from(namespace)),
    Cl.buffer(Buffer.from(name)),
    Cl.buffer(salt),
    Cl.buffer(Buffer.alloc(20)),
  ],
  nonce,
);
console.log("waiting for register to confirm…");
await waitForTx(registerTxid);

console.log(`\n✓ registered ${name}.${namespace}`);
const check = await fetch(`${API}/v1/names/${name}.${namespace}`);
console.log(await check.json());
