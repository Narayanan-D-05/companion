# Companion: Product Requirements Document

> **Scammers win by cutting you off from family. Companion makes family your second key.**

| | |
|---|---|
| Product | Companion |
| For | Indian parents with a child studying abroad |
| Platform | Mobile web app, installable to the home screen. One app, two roles |
| Network | Nervos CKB testnet, with payments on Fiber Network (fnn v0.10.1). No real money |
| Status | Working testnet product with known gaps, listed in [section 9](#9-current-state) |
| UI spec | [UI_PRD.md](UI_PRD.md) covers every screen, state and component |
| Updated | 18 December 2026 |

## 1. Summary

A parent sets a weekly allowance and a few rules once. The allowance then arrives each week by itself.

When the student tries to pay someone new, or pays more than the agreed limit, the money doesn't go to that person. It is held, and the parent is asked. The parent stops or allows the payment with Face ID. If nobody answers, the money goes back to the student.

## 2. Problem

A student abroad gets a call from a "police" or "immigration" officer. The caller knows personal details, threatens arrest or deportation, demands money now, and says: *don't tell anyone*.

The scam works because the student is alone, frightened and in another time zone. The parent finds out after the money is gone.

Parents are targeted too. A cloned voice calls to say "I've been arrested, send money", and the parent has no quick way to check.

### Evidence

| Fact | Source |
|---|---|
| Reported cyber fraud and extortion complaints from Indians in the US rose from 8 in 2024 to 613 in 2025 | [Business Standard, citing MEA data](https://www.business-standard.com/immigration/75x-jump-in-scams-hits-indians-in-us-amid-visa-crackdown-govt-data-126040600784_1.html) |
| An Indiana University student was kept on the phone for three hours by fake officers and paid $5,000 in gift cards | [WION](https://www.wionews.com/world/indian-student-in-us-becomes-victim-of-digital-arrest-scam-loses-5-000-to-scammers-posing-as-ice-officers-here-s-what-happened-1749373803522/amp) |
| 363,019 Indian students were in the US in 2024–25 | [Open Doors 2025, via GradRight](https://gradright.com/news/india-tops-open-doors-2025-international-students-usa/) |
| $2.92B in education remittances left India in FY25 | [Dataful](https://insights.dataful.in/articles/travel-drives-indias-lrs-outflows-as-education-remittances-moderate) |

This shows the problem is real. It doesn't show that families will use Companion. That needs interviews and a pilot ([section 11](#11-success-measures)).

## 3. Users

| | Parent (guardian) | Student |
|---|---|---|
| Example | Kavya, in Chennai | Arjun, in Bloomington, Indiana |
| Wants | To send money easily and know their child is safe | Money on time, and no lectures |
| Fears | A call saying "your child is arrested" | Losing a visa, or worrying family |
| Comfort with apps | WhatsApp and little else | High |
| Uses Companion | Once to set up, then only when asked | Weekly |

**First community:** alumni of one college now studying in the US, and their parents, reached through alumni WhatsApp groups. Student associations at US universities come next.

## 4. Goals and non-goals

### Goals

1. The allowance arrives without anyone opening the app.
2. No payment to a new person completes before the parent decides.
3. A parent who has only used WhatsApp can set up alone.
4. A parent can check that their child's own phone is answering, within seconds.
5. A student in trouble can alert family quietly.

### Non-goals

- Protecting the student's bank account or cards. Companion only controls money held in the app.
- Blocking gift cards, Zelle or wires bought elsewhere. Silent SOS breaks the isolation instead.
- Proving that the student is *safe*. A check proves which phone answered, nothing more.
- Being a general wallet, a trading app or a chat app.

## 5. Principles

1. **Rules and family decide. AI only explains.** AI can never move, hold or release money.
2. **Silence is safe.** If nobody answers, the money goes back to the student.
3. **The parent only accepts.** The student does the setup work.
4. **No crypto words on family screens.** Technical detail lives under Details.
5. **Never overclaim.** Every safety claim states its limit beside it.
6. **Under pressure, fewer buttons.** A student being coached by a scammer gets nothing that releases money.

## 6. Features and requirements

**Priority:** P0 is needed before a pilot, P1 soon after, P2 later.
**Status:** ✅ built · 🟡 partly built · ❌ missing.

### 6.1 Set up a family

| ID | Requirement | Priority | Status |
|---|---|---|---|
| S1 | The student creates an account with a name and one passkey. No password, email or recovery phrase | P0 | ✅ |
| S2 | The student invites a parent through WhatsApp or a copied link | P0 | ✅ |
| S3 | The parent opens the link, enters a name and accepts with Face ID | P0 | ✅ |
| S4 | The family is created only when both people have a passkey | P0 | ✅ |
| S5 | The invite uses the student's real name | P0 | ✅ |
| S6 | Either person can sign back in on a new phone with their passkey and land on their own home screen | P0 | ✅ |

### 6.2 Family rules

| ID | Requirement | Priority | Status |
|---|---|---|---|
| R1 | The parent sets a weekly amount and an "ask me above" limit, then approves once with Face ID | P0 | ✅ |
| R2 | The parent can add and remove trusted people, such as a landlord or university | P0 | ✅ |
| R3 | The parent can change the rules later. Each change needs Face ID | P0 | ✅ |
| R4 | Rules end after one year, with a reminder to renew | P1 | ✅ A link on the parent's home in the last 30 days |

Defaults: $150 a week, ask above $1,000, 30-minute hold.

### 6.3 Allowance

| ID | Requirement | Priority | Status |
|---|---|---|---|
| A1 | The allowance runs every 7 days under the signed rules. A retry can't pay twice | P0 | ✅ |
| A2 | The parent can send extra money at any time | P1 | ✅ |
| A3 | The student sees each arrival in an activity list | P0 | ✅ |

### 6.4 Sending money

| ID | Requirement | Priority | Status |
|---|---|---|---|
| M1 | The student pays a person by name and phone number or email, never an address | P0 | ✅ |
| M2 | "What's this for?" is required. "Are you on a call?" is optional | P0 | ✅ |
| M3 | Before sending, the app says correctly whether the payment will go through or be held | P0 | ✅ |
| M4 | A trusted person within the limit is paid at once | P0 | ✅ |

**The hold rules.** The Companion server checks these in order and stops at the first match:

| # | Condition | Result |
|---|---|---|
| 1 | The family is paused | Hold |
| 2 | Trusted person, over the limit | Hold |
| 3 | Trusted person, within the limit | **Pay now** |
| 4 | Another family reported this person | Hold |
| 5 | A check is still unanswered | Hold |
| 6 | Anyone else | Hold |

### 6.5 Holds

| ID | Requirement | Priority | Status |
|---|---|---|---|
| H1 | Held money leaves the student's balance and stays locked on Fiber as a hold invoice. The payee can't claim it | P0 | ✅ |
| H2 | The parent sees who, how much, why, and the time left | P0 | ✅ |
| H3 | **Stop it** returns the money to the student. **Allow** pays the person. Both need a fresh Face ID | P0 | ✅ |
| H4 | With no answer in time, the money returns to the student automatically | P0 | ✅ |
| H5 | The student can't release or speed up a hold | P0 | ✅ |
| H6 | The app names the likely scam in plain words, and the hold works without that | P1 | ✅ Fixed rules write it |
| H7 | Allowing a reported payment needs a second confirmation | P1 | ✅ |

### 6.6 Alerts

| ID | Requirement | Priority | Status |
|---|---|---|---|
| N1 | The parent gets a push alert when a payment is held or SOS is pressed | P0 | 🟡 Built, but not yet received on a real browser |
| N2 | A second channel reaches the parent when push fails | P0 | ❌ There is no second channel |
| N3 | The student gets an alert when the parent checks on them | P0 | ✅ |

### 6.7 Check on the student

| ID | Requirement | Priority | Status |
|---|---|---|---|
| C1 | One tap by the parent asks the student's phone to prove itself | P0 | ✅ |
| C2 | The student is taken to the check and answers with Face ID | P0 | ✅ |
| C3 | The parent sees the result, with "this doesn't prove they are safe" beside it | P0 | ✅ |
| C4 | While unanswered, the parent is told not to send money to anyone | P0 | ✅ |
| C5 | "I can't talk freely" pauses all money without revealing this on the student's screen | P0 | 🟡 The answer screens look the same, but the student's home then says payments are paused |

### 6.8 Silent SOS

| ID | Requirement | Priority | Status |
|---|---|---|---|
| E1 | From home, the student can pause all money and alert the parent | P0 | ✅ Needs a Face ID prompt after the tap |
| E2 | Both people get a private video call link | P0 | ✅ |
| E3 | Only the parent can lift the pause | P0 | ✅ |
| E4 | The student can say what the caller wants, optionally | P1 | ✅ |
| E5 | The parent's home never says "All good" while the family is paused | P0 | ✅ |

### 6.9 Warning other families

| ID | Requirement | Priority | Status |
|---|---|---|---|
| W1 | After stopping a payment, the parent can report the person with Face ID | P1 | ✅ |
| W2 | Reports raise a warning. They never block anyone by themselves | P1 | ✅ |
| W3 | Trusted people are never affected by other families' reports | P1 | ✅ |

## 7. Main journeys

1. **Set up:** student creates an account → shares the invite → parent accepts → parent sets the rules → both see their home.
2. **Normal week:** allowance arrives → student pays rent → no one is interrupted.
3. **Scam payment:** student sends to a new person → held → parent is alerted → parent stops it → money is back → parent may warn other families.
4. **Cloned voice:** parent gets a frightening call → taps Check → student answers with Face ID → parent then makes a video call.
5. **Demand outside the app:** student taps SOS → money is paused → parent is alerted → they talk on video → parent lifts the pause.
6. **No answer:** 30 minutes pass → the money returns to the student.

## 8. System and trust

Three Fiber nodes and two channels on CKB testnet: `student ↔ family ↔ payee`.

| Part | Job | Can it move family money? |
|---|---|---|
| App (web, React) | All screens for both roles | Only through the server |
| Companion server | Checks passkeys, applies the rules, keeps balances, holds the preimages, runs the allowance, returns expired holds, sends alerts | Yes. It runs the nodes, and its code enforces the passkey rule |
| Family node | Pays allowances and extra money to the student | Only when the server asks |
| Student node | Pays trusted people and holds, and is the final word on what happened to a payment | Only when the server asks |
| Payee node | Issues hold invoices. It can't claim a held payment without the preimage | No |

| In the app | On Fiber |
|---|---|
| Allowance, extra money | The student node issues an invoice and the family node pays it |
| Payment held | The payee node issues a hold invoice and the student node pays it |
| Allow | `settle_invoice` with the preimage |
| Stop it, or no answer | `cancel_invoice`, and the money returns to the student |
| The server disappears | The lock expires by itself (36 hours measured on the student's channel) |

**Passkeys:** each person has one. Every family decision needs a fresh one, tied to that action. Sending uses a 15-minute session.

**What families still have to trust:**

- Companion runs all the nodes and keeps each family's balance. This is custodial.
- The server holds the preimages. It releases one only after a passkey signature from the parent, but our code enforces that rule, not Fiber.
- One set of nodes serves every family.

These must be addressed before real money is used.

## 9. Current state

**Verified on CKB testnet** (recorded in [SUBMISSION.md](SUBMISSION.md)):

- All six journeys in Chrome with two people and virtual passkeys: 100 checks passed
- `npm run fiber:check` on 16 December 2026: hold, stop, allow and direct payment on real channels, each in under 200 ms with the nodes on one computer

**Not yet proven:**

- Passkeys on a physical phone
- A push alert reaching a physical phone
- Use by a real family: every family so far is a test

**Fix first, in this order:**

1. Confirm passkeys and push alerts on real phones (N1).
2. Add a second alert channel (N2).
3. Keep the quiet signal hidden on the student's home (C5).

## 10. Quality requirements

| Area | Requirement |
|---|---|
| Speed | Payment result shown within 2 seconds, 95% of the time |
| Alerts | Delivered to the parent within 10 seconds, 95% of the time |
| Reliability | Holds and returns keep working if alerts fail. If the server stops, the Fiber lock expires and the money returns |
| Security | A fresh Face ID for every family decision. Sending uses a 15-minute session |
| Privacy | Payee contacts are stored as keyed hashes and masked values. The parent's optional phone number is stored in full. Fiber invoices carry no names |
| Accessibility | WCAG 2.2 AA. See the UI PRD |
| Devices | Current Chrome on Android and Safari on iPhone. An unsupported phone is told so on the first screen |

## 11. Success measures

There is no baseline yet. These are pilot targets, not results.

| Question | Measure | Target |
|---|---|---|
| Can a parent set up alone? | Invites accepted without help | 80% |
| Is it quick enough? | Median time from hold to decision | Under 3 minutes |
| Do alerts work? | Holds seen before they expire | 95% |
| Is it annoying? | Holds the parent allowed, per student per month | Under 2 |
| Do people understand it? | Students who can say what happens if nobody answers | 9 of 10 |
| Do they stay? | Families still active after 8 weeks | 70% |

**Before the pilot:** interview 5 parents and 5 students, and run one usability test of setup with a parent who mainly uses WhatsApp.

## 12. Business model

Companion would earn a small spread on each cross-border transfer, as remittance companies do. Holds, checks and SOS stay free for families. Safety features must never be behind a paywall.

## 13. Risks

| Risk | Response |
|---|---|
| The scammer moves the student to gift cards | SOS and checks break the isolation. Say clearly what isn't covered |
| The parent is also fooled and taps Allow | Name the scam, recommend stopping, add a second confirmation (H7) |
| A controlling parent misuses the hold | Show the student every rule. Research this before launch |
| Too many holds | Make trusted people easy to add |
| A lost passkey locks someone out | Design recovery before real money is used |
| False reports against an honest person | Reports need a stopped payment and Face ID, and never block by themselves |
| Regulation of money transfer in India and the US | Get legal advice and work with a licensed partner before real money |

## 14. Roadmap

| Phase | Scope | Done when |
|---|---|---|
| 1. Real phones | Test on Android and iPhone, add a second alert channel | All six journeys pass on both |
| 2. Less trust | The parent's phone holds the preimage, stablecoin channels, a node per family | The server can't release a held payment alone |
| 3. Pilot | 10 families on testnet, with interviews | Section 11 is measured |
| 4. Real money | Licensed partner, security audit, account recovery | Legal and audit approval |
| 5. Grow | Tamil and Hindi, a second parent, native apps | Decided by pilot results |

## 15. Open questions

1. Which service should send the second alert: WhatsApp Business, SMS or a phone call?
2. How does someone who loses their passkey get back in safely?
3. Should a second family member be able to answer when the parent is asleep?
4. Is 30 minutes right for a parent in another time zone?
5. Should the student be able to object to a rule?
