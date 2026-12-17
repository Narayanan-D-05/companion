# Companion

Scammers win by cutting students off from family. Companion makes family the second key.

A parent sets a weekly allowance and a few rules once. When the student pays someone new, or pays more than the limit, the money is held on Fiber Network and the parent is asked. With no answer, it goes back to the student.

Test version on CKB testnet. No real money.

## How it uses Fiber

Three Fiber nodes, two channels: `student ↔ family ↔ payee`.

| In the app | On Fiber |
|---|---|
| Allowance, extra money | The student node issues an invoice and the family node pays it: `new_invoice`, `send_payment` |
| Rent to a trusted person | One routed payment, student → family → payee |
| **Payment held** | The payee node issues a **hold invoice** (`new_invoice` with only `payment_hash`). The student node pays it and the money stays locked along the route |
| **Allow** | `settle_invoice` with the preimage |
| **Stop it**, or no answer | `cancel_invoice`. The lock is released and the money returns to the student's channel |
| Our server disappears | The lock expires by itself. We measured 36 hours on the student's channel |

The payee's node can't claim a held payment, because it never receives the preimage until the parent allows it. The sender's own node (`get_payment`) is the final word on what happened, so a crash or lost connection can't pay twice.

## Run it

Needs Node 22 and, for the browser tests, Chrome.

```
npm install
npm run build
```

1. Download [fnn v0.10.1](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1) and unpack it into `.fiber/bin`.
2. `npm run nodes` creates testnet keys on the first run, prints the addresses and starts three nodes. Leave it running.
3. Claim testnet CKB for the **family** address at <https://faucet.nervos.org>. The script needs at least 2,500 CKB.
4. `npm run channels` shares funds with the other nodes and opens both channels.
5. `npm run fiber:check` tests allowance, hold, stop, allow and direct payment on those channels.
6. `npm start`, then open <http://localhost:4870>.

To try both roles on one computer, use a normal window for the student and a private window for the parent.

| Setting | Default | Meaning |
|---|---|---|
| `ORIGIN` | `http://localhost:4870` | Public address. Passkeys are tied to its host name, and it must be HTTPS unless it is localhost |
| `HOLD_MINUTES` | 30 | Time the parent has to answer |
| `ALLOWANCE_DAYS` | 7 | Days between allowances |
| `CKB_PER_USD` | 1 | Test rate used for dollar amounts |
| `HOST`, `PORT`, `DATA_FILE` | `127.0.0.1`, `4870`, `data/companion.json` | |

Never expose the Fiber RPC ports. Only the Companion server should reach them. The scripts refuse to use a node that doesn't hold this project's key.

## Tests

```
npm test              # 16 tests of the money rules
npm run fiber:check   # allowance, hold, stop, allow and direct payment on real channels
node test/e2e.mjs     # all six journeys in Chrome on the real nodes, with accessibility scans
```

`npm test` uses a stand-in for the nodes (`test/fake-fiber.mjs`), so it runs anywhere. The app itself always uses real nodes.

## Put it online

The server must be able to reach the three Fiber nodes, so the simplest way is to keep everything on one machine and put an HTTPS tunnel or reverse proxy in front of port 4870. Set `ORIGIN` to the public address and `TRUST_PROXY=1`. Never publish the node ports.

## Layout

| Path | Job |
|---|---|
| `server/core.mjs` | Every rule: holds, allowance, returns, checks, SOS |
| `server/fiber.mjs` | The only code that talks to Fiber |
| `server/index.mjs` | HTTP, passkeys, alerts |
| `web/` | The app for both roles, and the landing page |
| `scripts/` | Nodes, channels and the Fiber check |

## Known limits

- Companion runs all three nodes and keeps each family's balance, so families have to trust the operator. One set of nodes serves every family.
- The server holds the preimages. It only releases one after a passkey signature from the parent, but that rule is enforced by our code, not by Fiber.
- The payee doesn't receive money outside the test: there is no cash-out.
- Amounts are test CKB shown as dollars. A dollar stablecoin channel is the next step.
- A trusted person can be paid several times, each within the limit, without asking.
- There is no second alert channel, such as WhatsApp or SMS.
- Video calls use a public Jitsi server, which can see that a call took place.
- A lost passkey can't be recovered yet.
