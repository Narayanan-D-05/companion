# Companion: submission for the Fiber Network Product Hackathon

> Items in **[brackets]** must be completed by the team before submitting.

## 1. Summary

Companion is a payment app for students abroad and their parents. An allowance arrives every week. If the student tries to pay someone new, or more than the agreed limit, the money is held on Fiber and the parent is asked. The parent stops or allows it with a passkey. If nobody answers, the money goes back to the student.

It is built for one moment: a caller posing as a police or immigration officer tells a frightened student to pay now and tell no one.

## 2. Earlier work

We designed this product idea earlier and had a version on another blockchain, Monad testnet. This submission is new code written for Fiber during the hackathon: the payment layer, server, rules engine and app. **[Confirm this is accurate, and add the organisers' answer on eligibility.]**

## 3. Audience and market

**Who:** Indian parents with a child studying abroad, starting with families in the US.

| Fact | Source |
|---|---|
| Reported cyber fraud and extortion complaints from Indians in the US rose from 8 in 2024 to 613 in 2025 | [Business Standard, citing MEA data](https://www.business-standard.com/immigration/75x-jump-in-scams-hits-indians-in-us-amid-visa-crackdown-govt-data-126040600784_1.html) |
| An Indiana University student was kept on the phone for three hours by fake officers and paid $5,000 in gift cards | [WION](https://www.wionews.com/world/indian-student-in-us-becomes-victim-of-digital-arrest-scam-loses-5-000-to-scammers-posing-as-ice-officers-here-s-what-happened-1749373803522/amp) |
| 363,019 Indian students were in the US in 2024–25 | [Open Doors 2025, via GradRight](https://gradright.com/news/india-tops-open-doors-2025-international-students-usa/) |
| $2.92B in education remittances left India in FY25 | [Dataful](https://insights.dataful.in/articles/travel-drives-indias-lrs-outflows-as-education-remittances-moderate) |

**Product-market fit:** this shows the problem is real. It doesn't yet show that families will use Companion. We have not run interviews or a pilot. Our first test is 5 parents and 5 students, then 10 families for 8 weeks. We will look at how many parents set up without help (target 80%), the time from hold to decision (target under 3 minutes) and how many families stay active (target 70%).

**Reaching users:** we start with one college's alumni now studying in the US, through alumni WhatsApp groups. Each student brings a parent, because the app only works for two. Indian student associations at US universities come next, before each intake.

**Onboarding:** the student does the setup work and shares one WhatsApp link. The parent opens it, enters a name and confirms with Face ID or a fingerprint. There is no password, wallet, seed phrase or crypto wording.

## 4. Why Fiber

A hold needs money that has left the student but hasn't reached the payee, and that comes back by itself if nothing happens. That is what a Fiber hold invoice does.

- **Held:** the payee's node issues an invoice with only a payment hash, and the student's node pays it. The money is locked along the route.
- **Allow:** the preimage is released with `settle_invoice`, and the payee is paid.
- **Stop, or no answer:** `cancel_invoice` releases the lock, and the student has the money back.
- **Our server fails:** the lock expires by itself, so the safe outcome is the default.

Small weekly payments also suit channels, because each one doesn't need its own on-chain transaction.

## 5. Technical breakdown

Nodes: `student ↔ family ↔ payee`, on CKB testnet with fnn v0.10.1. RPCs used: `node_info`, `connect_peer`, `open_channel`, `list_channels`, `new_invoice`, `send_payment`, `get_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`.

Each family decision needs a fresh passkey. The action and its details are part of the challenge, so a signature for one payment can't be used for another. Sending is safe to repeat, and interrupted payments are finished by asking the student's node what happened. The [README](README.md) covers setup, layout and limits.

## 6. What works and what doesn't

**Working on CKB testnet, with real Fiber payments:** setup, rules and trusted people, weekly allowance, extra money, direct payments, holds, stop, allow, automatic return, scam naming by fixed rules, warnings between families, checks, the quiet signal, SOS, activity.

We tested all six user journeys in Chrome with two people and virtual passkeys: 100 checks passed. The app has no simulated payment mode.

Result of `npm run fiber:check` on 16 December 2026 (UTC), with nodes on one computer:

```
PASS allowance reaches the student 170 ms
PASS payment is held (stop) 157 ms
PASS money is locked while held 5 locked of 44.18
PASS locked money can’t be spent again 
PASS sender sees it in flight 
PASS stop completes 158 ms
PASS money is back with the student 44.18 -> 44.18
PASS payment is held (allow) 174 ms
PASS money is locked while held 5 locked of 44.18
PASS locked money can’t be spent again 
PASS sender sees it in flight 
PASS allow completes 170 ms
PASS money left the student 44.18 -> 39.17
PASS trusted payment goes straight through 174 ms
```

Channel funding transactions, which can be looked up on the CKB testnet explorer:

- family–student: `0xa27711c7ba8933a5b34d4a371c559fb22d50a2bcdbc272cf00bed2366cb555bb`
- family–payee: `0x0f1206cf092b8c3a24f19b4b21f6d923676677ca4daa13d56bf05ec0d4b6fb8a`

**Mocked or missing:**

- The payee is our own node. A real payee has no wallet or cash-out yet.
- The parent's money is test CKB shown as dollars. There is no bank, card or UPI funding.
- Companion runs all the nodes and keeps family balances. This is custodial.
- Push alerts are built, but haven't been confirmed on a physical phone. There is no second alert channel.
- Passkeys haven't been tested on physical phones.

## 7. Roadmap and go-to-market

| Phase | Work | Done when |
|---|---|---|
| 1. Real phones | Android and iPhone testing, a second alert channel | All six journeys pass on both |
| 2. Less trust | The parent's phone holds the preimage, stablecoin channels, a node per family | The server can't release a held payment alone |
| 3. Pilot | 10 families on testnet, with interviews | The measures in section 3 are known |
| 4. Real money | Licensed partner in India and the US, security audit, account recovery | Legal and audit approval |
| 5. Grow | Tamil and Hindi, a second parent, student associations | Decided by pilot results |

**Business model:** a small spread on each cross-border transfer. Holds, checks and SOS stay free.

## 8. Links and team

- Team name: **[ ]**
- Members: **[ ]**
- Hosted interface: **[ ]**
- Video: **[ ]**
- Private code access for judges: **[ ]**
- AI tooling allowance: **[claim up to $20, with receipts]**. AI tools were used for code, tests and documents.

## 9. Video script (about 3 minutes)

1. **The call (20 s).** A caller says "pay an immigration bond, tell no one".
2. **Setup (30 s).** Student creates an account, parent accepts and sets the rules.
3. **Normal week (20 s).** The allowance arrives, and rent goes straight through.
4. **The scam (50 s).** The student sends money to "Officer Mark". Show both phones side by side, then the hold invoice as `Received` in the terminal. The parent stops it. Show the invoice as `Cancelled` and the balance back.
5. **Check and quiet signal (30 s).** Both answers look the same on the student's phone.
6. **No answer (15 s).** Run with `HOLD_MINUTES=1` and show the money returning.
7. **Fiber and limits (15 s).** The hold invoice diagram, and what is still custodial.
