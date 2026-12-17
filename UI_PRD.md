# Companion: UI Product Requirements Document

Every screen, state and component needed to design and build the Companion app. Read [PRD.md](PRD.md) first for the product itself.

| | |
|---|---|
| Covers | The mobile web app at `/app` (both roles), alerts and the landing page |
| Design width | 390 px. Content column up to 420 px, centred on wider screens |
| Language | English first. Layouts must allow for Tamil, which runs longer |
| Updated | 17 December 2026 |

**How to read this:** each screen describes the *target* design. A **Change** line marks where the current app differs. Anything without one matches the app today.

Example names are Kavya (parent) and Arjun (student). In the app, always use the family's real names. If a name is unknown, use "your parent" or "your child".

## 1. Design goals

1. **A parent who mainly uses WhatsApp can finish alone.** One decision per screen.
2. **A frightened student feels calmer after opening the app.** No red and no alarm words.
3. **The safe choice is the easy choice.** Stop is always larger and above Allow.
4. **Nothing on the student's screen can be used against them.** Someone may be watching or giving orders by phone.
5. **The screen never claims more than is true.**

## 2. Information architecture

```
Landing page  /
└─ App  /app ──> routes by role
   ├─ New device
   │   ├─ W1 Welcome              /onboard
   │   ├─ W2 Invite a parent      /onboard/invite
   │   ├─ W3 Accept invite        /onboard/accept?code=
   │   └─ W4 Set family rules     /onboard/envelope
   ├─ Student
   │   ├─ S1 Home                 /student
   │   ├─ S2 Send money           /student/send
   │   ├─ S3 Answer a check       /student/check
   │   └─ S4 Silent SOS           /student/sos
   ├─ Parent
   │   ├─ P1 Home                 /guardian
   │   ├─ P2 Check result         /guardian/check
   │   ├─ P3 Money paused         /guardian/frozen
   │   └─ P4 Family rules         /guardian/rules      NEW
   └─ Both
       ├─ H1 Hold                 /hold/:id   (different for each role)
       ├─ B1 Details              /details
       └─ B2 Families protected   /network
```

**Navigation:** no tab bar and no menu. Home is the hub, and every other screen has one way back. Browser and phone back buttons must work.

**Where the app opens:**

| Device state | Goes to |
|---|---|
| New device | W1 |
| Student, parent hasn't accepted | W2 |
| Student in a family | S1 |
| Parent, no rules signed | W4 |
| Parent in a family | P1 |

**What interrupts the home screen:**

| Event | Student | Parent |
|---|---|---|
| SOS or pause active | Shows in the home status line | Opens P3 |
| Check waiting | Opens S3 | Shows on P1 |
| Payment held | Opens H1 | Opens H1 |

If several are active, use the order above. Each event opens its screen **once**. After that it stays as a banner on home, so nobody is trapped.

> **Change:** a held payment currently reopens every time home loads, so home can't be used during a hold. A waiting check never opens S3.

## 3. Visual system

### 3.1 Colour

| Token | Value | Use |
|---|---|---|
| `bg` | `#FFFFFF` | Student screens |
| `bgTint` | `#F2FFF4` | Parent screens |
| `surface` / `surfaceMuted` | `#FFFFFF` / `#F4F8F4` | Cards / quiet fills |
| `ink` | `#0B1A0F` | Main text; primary button fill |
| `inkMuted` | `#4B5A4F` | Supporting text (7.3:1 on white) |
| `inkFaint` | `#66746A` | Proof text and placeholders |
| `hairline` | `#E3EAE3` | Dividers and card edges only |
| `controlLine` | `#7E8C82` | Borders of inputs and secondary buttons (3.5:1) |
| `trust` / `onTrust` | `#00FF22` / `#04210A` | Passkey actions / text on them (12.5:1) |
| `trustText` | `#007A1E` | Green text on white (5.5:1) |
| `trustSoft` / `trustInk` | `#DCFFE2` / `#04440F` | Signed seals |
| `arrivedSoft` / `arrivedInk` | `#E3FFE8` / `#04440F` | Money arrived or returned |
| `held` / `heldSoft` / `heldInk` | `#FFAE45` / `#FFF1DE` / `#6B3E00` | Held, waiting |
| `scam` / `scamSoft` / `scamInk` | `#FF8EE4` / `#FFE9F8` / `#6B0053` | Reported by families |

**Rules**

- **Green means a passkey.** Use `trust` only on a button that opens Face ID, or on a seal Face ID produced.
- Never use `trust` as text or as a thin line on white. Its contrast is 1.4:1.
- **No red.** Held money is safe, and the colour should say so.
- Colour never carries meaning alone. Pair it with words or an icon.

> **Change:** `inkFaint` is `#7E8C82` today, which is 3.5:1 and too faint for small text. Input borders use `hairline` at 1.2:1. The green button is also used for actions without Face ID, such as "Share on WhatsApp" and "Video call". Those become primary buttons.

Dark mode is out of scope. The unused dark colours in the code belong to an older purple theme.

### 3.2 Type

Headings use **Bricolage Grotesque**, text uses **Plus Jakarta Sans**, and proof details use **Roboto Mono**. Bundle the fonts with the app so it doesn't depend on Google Fonts.

| Style | Size / weight | Use |
|---|---|---|
| Amount | 44 / 700 | A balance or held amount. One per screen |
| Amount small | 28 / 700 | Weekly allowance |
| Title | 24 / 700 | Screen title |
| Heading | 19 / 600 | Card title |
| Body | 16 / 400, line 23 | Default |
| Button | 17 / 600 | Button labels |
| Small | 14 / 400, line 20 | Help text |
| Label | 13 / 600 | Field labels, pills |
| Proof | 12 / 400 mono | Receipt numbers. Never for anything the user must read |

### 3.3 Space, shape and motion

- **Spacing:** 4, 8, 12, 16, 24, 32, 48. Page gutter 20. Gap between cards 16.
- **Corners:** cards 20, inputs 14, buttons and pills fully round.
- **Touch targets:** buttons 56 high, inputs 52, text links at least 44.
- **Screen change:** short fade. **Button press:** scale to 98.5%.
- **Family line:** a 2.2-second pulse while waiting on someone.
- With reduced motion on, remove the pulse and fades.

## 4. Components

| Component | What it is | States and rules |
|---|---|---|
| **Passkey button** | Green, with a small "Face ID" line | Ready, busy, disabled. One per view, except where noted |
| **Primary button** (new) | `ink` fill, white text | For main actions without Face ID |
| **Secondary button** | White with a border | Says "Face ID" when it needs one |
| **Card** | White, rounded, 16 padding | Tones: plain, trust, arrived, held, scam |
| **Status card** | Large title and one sentence | Always first on the parent's home |
| **Pill** | Small rounded label | Icon and words |
| **Field** | Label, input, hint | Focus, error, disabled. Errors replace the hint |
| **Family line** | Two initials joined by a line | Still, or pulsing while waiting. The line uses `trustText` |
| **Signed seal** | "Signed by Kavya" and the time | Only after the contract confirms it |
| **Countdown** | "Kavya has 29:41 to answer" | From the server's deadline, never restarted locally |
| **Banner** (new) | One line and a link, above the content | Active hold, check or pause; offline |
| **Error note** | What happened and what to do next | Announced to screen readers |
| **Confirm sheet** (new) | Slides up from the bottom, two choices | Safe choice on top |
| **Loading** | Grey shapes matching the layout | Shown after 300 ms. Never show $0 while loading |

**Face ID wording:** say "Face ID" on Apple devices and "fingerprint or face" elsewhere. This document writes "Face ID" for short.

**If the person cancels Face ID:** stay on the same screen, keep everything typed, and show "Face ID was cancelled. Nothing was sent."

## 5. Welcome screens

### W1 Welcome

**Purpose:** let a student start, or a returning person sign in.

```
┌──────────────────────────────┐
│            [logo]            │
│     Companion  Thunai        │
│  Money from home, with       │
│  family watching             │
│                              │
│  Your name                   │
│  ┌────────────────────────┐  │
│  │                        │  │
│  └────────────────────────┘  │
│  ( Create with Face ID     ) │ green
│  ─────────── or ───────────  │
│     I already use Companion  │
│  No password. No recovery    │
│  phrase.                     │
├──────────────────────────────┤
│ Family sent you a link?      │
│ Join as a parent             │
└──────────────────────────────┘
```

| State | Behaviour |
|---|---|
| Empty name | "Enter your name." Focus moves to the field |
| Phone not supported | Explain why and name a browser that works. Disable both Face ID actions |
| Server unreachable | "We can't reach Companion. Check your connection and try again." |
| Passkey not in a family | "This passkey isn't part of a family yet. Create an account, or ask for an invite." |

**After:** a new student goes to W2. A returning person goes to **their own role's** home.

> **Change:** "I already use Companion" always opens the student home, even for a parent. An empty name shows "Your name ?".

### W2 Invite a parent

**Purpose:** get the link to a parent.

1. Title: **Invite your parent**
2. Text: "They'll be asked before any unusual payment leaves. It takes them about a minute."
3. Family line, pulsing: "Waiting for your parent to accept"
4. Primary button: **Share on WhatsApp**
5. Secondary button: **Copy link**, then "Copied" for 2 seconds
6. Note: "Nothing is set up until they accept. You can close this page and come back."

WhatsApp message:

> {Student} wants you as their Companion. You'll be asked before any unusual payment leaves their account. Open this and use Face ID: {link}

**States:** accepted (opens S1 with "{Parent} joined your family") · offline (keep waiting, show the offline banner) · copy failed (show the link as selectable text).

> **Change:** the message always says "Arjun", and the screen always says "Kavya" and "she". It also prints the full link and mentions the blockchain.

### W3 Accept the invite

**Purpose:** the parent joins. This may be the first app of this kind they have used.

1. Title: **{Student} wants you as their Companion**
2. Three short lines with icons:
   - "Their allowance arrives by itself."
   - "You're asked before any unusual payment."
   - "If you don't answer, the money goes back to {Student}."
3. Field: **Your name**
4. Passkey button: **Accept with Face ID**

The code field appears only when the link has no code.

| State | Message |
|---|---|
| Bad link | "This link isn't valid. Ask {Student} to send a new one." |
| Already used | "This family is already set up." with a **Sign in** button |
| Opened inside WhatsApp and unsupported | "Open this page in Chrome or Safari to continue." with **Copy link** |

> **Change:** the same sentence appears twice on this screen. A used link tells the parent to sign in but gives no button.

### W4 Set family rules

**Purpose:** agree the rules once.

```
┌──────────────────────────────┐
│ Set the family rules         │
│                              │
│ Every week                   │
│ [ $ 150                    ] │
│                              │
│ Ask me above                 │
│ [ $ 1,000                  ] │
│ Larger payments wait for you │
│                              │
│ People you trust             │
│ Rent: Maple Apartments    ✕  │
│ + Add a person               │
│ Paid without asking, up to   │
│ your limit                   │
│ ┌──────────────────────────┐ │
│ │ $150 every week, starting│ │
│ │ today. Anyone new, or    │ │
│ │ more than $1,000, waits  │ │
│ │ for you.                 │ │
│ └──────────────────────────┘ │
│ ( Approve with Face ID     ) │ green
└──────────────────────────────┘
```

- The summary updates as the parent types.
- **Add a person** asks for a name and a phone number or email, then shows the contact masked.
- The list starts empty with: "Add rent or the university now, or do it later."
- Amounts must be above zero. Errors appear under the field.
- If the weekly amount is above the limit, allow it. The limit applies to payments out, not the allowance.

**After:** P1, with "Your rules are set."

> **Change:** there's no way to add trusted people, so every payment except a pre-approved one is held. The summary doesn't say that the first allowance is due straight away.

## 6. Student screens

### S1 Student home

**Purpose:** see the balance, send money, find help.

```
┌──────────────────────────────┐
│ Companion            Details │
│ [banner, only if needed]     │
│ ┌──────────────────────────┐ │
│ │ Available                │ │
│ │ $1,240.00                │ │
│ │ ↓ Next: Sunday, $150     │ │
│ └──────────────────────────┘ │
│ ( Send money               ) │ ink
│                              │
│  (A)─────────(K)             │
│  Kavya is your Companion     │
│                              │
│ Activity                     │
│ Allowance from Kavya  +$150  │
│ Rent                  −$900  │
│ Ravi K.   Held   $200     ›  │
│                              │
│ People you can pay           │
│ Maple Apartments             │
│                              │
│ [ Get help from family     ] │
└──────────────────────────────┘
```

**Activity rows:** allowance arrived, paid, held, stopped and returned, expired and returned, allowed. Each shows name, amount, date and status. Tapping opens H1 or a receipt. Show the latest 10, then **See all**.

| State | What shows |
|---|---|
| Loading | Grey shapes |
| No activity | "Nothing yet. Your first allowance will show up here." |
| Balance is zero | "$0.00", and Send money explains that nothing is available |
| Payment held | Banner: "$200 is held for safety. Kavya has 29:41 to answer." |
| Paused | Status line: "Payments are paused." No mention of SOS |
| Offline | Banner, last known balance and the time it was checked |

**Alerts card:** show it once after setup, then move the setting to Details.

> **Change:** Activity never shows anything. The balance card carries two lines about AUSD and Agora, which move to Details. "How fast" and "Our network" also move to Details. The help button now says "Someone is asking me for money", which is risky if a scammer can see the screen.

### S2 Send money

**Purpose:** pay someone, and know beforehand whether it will be held.

**Order of fields**

1. **To:** trusted people as buttons, then **Someone new** with *Their name* and *Phone number or email*
2. **Amount**, with "Available: $1,240.00" below it
3. **What's this for?** Required. "Kavya sees this if we need to ask."
4. **Are you on a call right now?** Optional: *No / Yes*. If yes: "About how many minutes?"
5. **What will happen** card
6. Primary button: **Send $200**
7. **Cancel**

**What will happen card.** It must follow the contract's rules:

| Situation | Message |
|---|---|
| Nothing chosen yet | Hidden |
| Paused | "Payments are paused, so this will be held." |
| Trusted, within the limit | "This goes straight through." |
| Trusted, over the limit | "This is over Kavya's $1,000 limit, so it will be held." |
| Someone new | "This person is new, so we'll hold it and ask Kavya first." |

**Errors**

| Case | Message |
|---|---|
| Number without a country code | "Add the country code, like +91." |
| No amount | "Enter an amount." |
| More than the balance | "You have $1,240.00. Enter a smaller amount." |
| No reason | "Tell us what this is for." |
| Session ended | Ask for Face ID, then continue this payment. Keep all fields |
| Connection lost after sending | "We're checking whether this was sent. Don't send it again yet." |

Disable the button while sending, so two taps can't make two payments.

**After:** if paid, show a receipt with **Done**. If held, open H1.

> **Change:** the card says "goes straight through" for any trusted person, even over the limit or while paused. A successful payment returns home with no confirmation.

### S3 Answer a check

**Purpose:** prove this is the student's phone, or quietly signal danger.

```
┌──────────────────────────────┐
│ Kavya is checking on you     │
│ Use Face ID to show it's you.│
│                              │
│ ( Answer with Face ID      ) │ green
│ [ I can't talk freely      ] │ same style as
│                              │ any other button
└──────────────────────────────┘
```

**"I can't talk freely":**

- It's an ordinary secondary button with no pink and no explanation beside it.
- It uses Face ID, then pauses all money and alerts the parent.
- The next screen is **the same** as after a normal answer.
- Its meaning is taught during setup and in Details, not here.

**After either choice:** "Answer sent. Kavya can see it." and **Done**.

**The parent's phone must show the difference.** A normal answer opens P2's signed result. The quiet option opens P3.

**States:** no check waiting ("Nothing to answer right now.") · failed ("That didn't go through. Try again.", both options stay).

> **Change:** nothing in the app opens this screen, and the alert links to `/check/…`, which doesn't exist. Link to `/student/check?nonce=…` and open it from home. The quiet option is also pink, explained on screen, and followed by "Everything is paused."

### S4 Silent SOS

**Purpose:** pause money and bring family in, fast.

1. The student taps **Get help from family** on home.
2. Face ID opens straight away. There is no extra question.
3. "Telling Kavya…"
4. Result:

```
┌──────────────────────────────┐
│ Kavya has been told          │
│ You can hang up now.         │
│                              │
│ ( Video call Kavya         ) │ ink
│                              │
│ Real officers never ask for  │
│ payment by phone or gift card│
│ Payments are paused until    │
│ Kavya lifts it.              │
│                              │
│ What are they asking for?    │
│ Gift cards · Bank transfer · │
│ Wire · Crypto · Other        │
│ Optional                     │
│ [ Done ]                     │
└──────────────────────────────┘
```

| State | Behaviour |
|---|---|
| Face ID cancelled | "Kavya hasn't been told yet." with **Try again** and **Call Kavya** |
| Failed | "That didn't go through. Call Kavya yourself now." with **Try again** |
| Paused, but no alert delivered | "Payments are paused, but we couldn't reach Kavya. Call now." |
| Already raised | Go straight to the result |

**Never say "Kavya has been told" unless an alert was delivered or the parent has opened the app.**

> **Change:** the screen says the family has been told once the pause succeeds, even if no alert was delivered. **Call Kavya** needs the parent's phone number, which the app doesn't collect yet.

## 7. Parent screens

### P1 Parent home

**Purpose:** answer "is everything all right?" in one look.

```
┌──────────────────────────────┐
│ Companion            Details │
│ ┌──────────────────────────┐ │
│ │ All good                 │ │
│ │ Nothing is waiting       │ │
│ │ for you.                 │ │
│ └──────────────────────────┘ │
│  (A)─────────(K)             │
│  Arjun has $1,240 available  │
│                              │
│ ( Check on Arjun           ) │ ink
│ Got a worrying call? Check   │
│ before you send any money.   │
│                              │
│ Every week            $150   │
│ Next: Sunday                 │
│ [ Send extra money ]         │
│ [ Family rules     ]         │
│                              │
│ Recent                       │
│ Rent paid             $900   │
└──────────────────────────────┘
```

**Status card.** Show the first that applies:

| # | Situation | Title | Text | Action |
|---|---|---|---|---|
| 1 | SOS | **Arjun needs you** | "Arjun asked for help at 11:04 PM. Payments are paused." | Open P3 |
| 2 | Paused | **Payments are paused** | "Arjun paused them from their phone." | Open P3 |
| 3 | Payment held | **Arjun needs an answer** | "$2,000 to someone new. 29:41 left." | Open H1 |
| 4 | Check waiting | **Checking on Arjun** | "No answer yet." | Open P2 |
| 5 | Can't connect | **We can't check right now** | "Last updated 8:30 AM." | Try again |
| 6 | Nothing waiting | **All good** | "Nothing is waiting for you." | None |

Never say "Arjun is fine". The app can't know that.

**Send extra money** opens a sheet with an amount (starting at the weekly amount) and **Send with Face ID**. The result shows the amount and time.

**Alerts card:** keep it directly under the status card until alerts are on. This is the most important setting a parent has.

> **Change:** the status says "All good" and "Arjun is fine" even during an SOS, with the SOS card near the bottom. "Send money now" sends the weekly amount at once, with no amount field or confirmation.

### P2 Check result

| State | Screen |
|---|---|
| Waiting | Title "Checking on Arjun…". "We asked Arjun to answer on their phone." Elapsed time. Held-tone card: **"Don't send money to anyone until Arjun answers."** |
| After 2 minutes | Adds "No answer yet. Call them another way." with **Ask again** |
| Answered | "Arjun's phone answered just now." Signed seal. Card of equal weight: **"This doesn't prove they're safe. Call them on video too."** with **Video call** |
| Quiet signal | Opens P3 |
| Failed to ask | "We couldn't reach the server. Try again." Never shown as "no answer" |

Both cards in the answered state are visible without scrolling on a 390 × 844 screen.

> **Change:** "Any payment from you to someone new will be held" is wrong, because Companion doesn't control the parent's bank. The student's payments are the ones held. A video call button is missing here.

### P3 Money paused

1. Title: **Arjun asked for help**, or **Arjun paused payments**
2. Time, and what the caller wants if known
3. Primary button: **Video call Arjun**
4. "Talk to them first. Someone may be watching their screen. Nothing can leave while this is paused, including rent."
5. Passkey button below, separated by space: **Lift the pause**

Lifting opens a confirm sheet: "Have you spoken to Arjun?" with **Not yet** on top and **Yes, lift the pause** (Face ID) below.

> **Change:** the video call is a plain button and lifting the pause is the prominent one. They swap. The video call must also appear when the quiet signal was used, not only after SOS.

### P4 Family rules (new)

The same form as W4, filled with the current rules. It shows when they were last approved and when they end.

- **Save changes** stays disabled until something changes.
- Before Face ID, a summary lists only what's changing: "Weekly: $150 → $200".
- Nothing changes until Face ID succeeds. Say so if it fails.
- Within 30 days of the end date, P1 shows "Your family rules end on 14 October. Renew".

The student can read these rules in Details but can't change them.

## 8. Hold screen (H1)

The most important screen in the product. One link, two different jobs.

### 8.1 Parent: decide

```
┌──────────────────────────────┐
│ Arjun needs an answer  29:41 │
│ ┌──────────────────────────┐ │ held tone
│ │ $2,000                   │ │
│ │ to Officer Mark          │ │
│ │ +1 ••• ••• 0142          │ │
│ │ "immigration bond"       │ │
│ └──────────────────────────┘ │
│ This looks like the          │
│ fake officer scam            │
│ Real officers never ask for  │
│ payment by phone.            │
│ On a call for 40 minutes     │
│                              │
│ ! Reported by 2 families     │
│                              │
│ ( Stop it                  ) │ green
│   Face ID                    │
│ [ Allow · Face ID          ] │
│ Not sure? Stop it. Arjun     │
│ gets the money back.         │
└──────────────────────────────┘
```

**Rules**

- Amount, person and **Stop it** are visible without scrolling on 390 × 844. If the explanation is long, the buttons stay fixed at the bottom.
- Show the warning and family reports **above** the buttons.
- If the scam type is unknown, say "This is unusual because the person is new." Don't say "This looks like the unusual request."
- If no reason was given, leave that line out.
- **Allow** opens a confirm sheet when the payment matches a scam or has been reported: "Have you spoken to Arjun about this?" with **Stop it** on top and **Allow $2,000** below.

### 8.2 Student: wait

```
┌──────────────────────────────┐
│ Held for safety              │
│ $2,000                       │ held tone
│ to Officer Mark              │
│ Your money hasn't left.      │
│                              │
│  (A)═════════(K)   pulsing   │
│ Kavya has 29:41 to answer    │
│                              │
│ If nobody answers, the money │
│ comes back to you.           │
│ Real officers never ask for  │
│ payment by phone or gift card│
│                              │
│ [ Get help from family     ] │
│ [ Back to home             ] │
└──────────────────────────────┘
```

There is no release, cancel or "remind" button. Anything the student can press, a scammer can make them press.

**Reason shown to the student**

| Reason | Text |
|---|---|
| New person | "You haven't paid this person before." |
| Over the limit | "This is over the limit Kavya set." |
| Reported | "Another family has reported this person." |
| Check unanswered | "Kavya is waiting for you to answer a check." with **Answer** |
| Paused | "Payments are paused." |

### 8.3 Results

| Result | Student sees | Parent sees |
|---|---|---|
| Stopped | "Kavya stopped this. $2,000 is back." | "You stopped this. Arjun has the $2,000 back." Then **Warn other families** |
| Allowed | "Kavya allowed this. $2,000 was sent." | "You allowed this. $2,000 was sent." |
| Time ran out | "Nobody answered, so $2,000 is back." | "Time ran out, so Arjun has the $2,000 back." |

**Warn other families** (parent, after stopping): "Other families will see a warning about this person. It won't block them." Passkey button, then "Thank you. Other families will be warned."

### 8.4 Edge cases

| Case | Behaviour |
|---|---|
| Several holds | List them under "Waiting for you", soonest to expire first. Open each one separately |
| Decided on another device | Show the result. Never allow a second decision |
| Reaches 0:00 while open | "Time is up. Returning the money…" and then the result |
| Expires during Face ID | "Time ran out first. Arjun has the money back." |
| Explanation unavailable | Leave the card out. The buttons still work |
| Link opened by someone outside the family | "This link is for another family." Show no details |

> **Change:** the parent's view has no countdown and always says "a new person", without the name. The student has no way back to home. "Allow" doesn't say it needs Face ID. Only the first hold is shown.

## 9. Shared screens

### B1 Details

Grouped in this order, with technical sections closed:

1. **Alerts:** on or off, and a **Send a test alert** button
2. **Family rules:** read-only for the student; opens P4 for the parent
3. **Safety options explained:** SOS and "I can't talk freely". For the student, ask for Face ID before showing this
4. **Private family notes:** a question only your family can answer. Save and open with Face ID
5. **What Companion can't do:**
   - "It doesn't protect your bank account or cards."
   - "A check proves which phone answered, not that the person is safe."
   - "Warnings from other families never block a payment by themselves."
6. **How it works:** AUSD, Agora, speed, session time, keys, contract links and sources
7. **Families protected** (opens B2)
8. **Sign out of this phone:** confirm first. "Your family and money are safe. You'll need your passkey to come back."

### B2 Families protected

Shows families, payments held, stopped by a parent, returned unanswered, money protected, and median time to stop.

- Label it clearly: **"Test network. These are test families."**
- Show the source and the time of the last update.
- If no number is available, show "—", never 0.

## 10. Alerts

| Event | To | Title | Text | Opens |
|---|---|---|---|---|
| Payment held | Parent | Arjun needs an answer | "$2,000 to Officer Mark. Not sure? Stop it." | `/hold/:id` |
| 10 minutes left, unanswered | Parent | 10 minutes left | "If you don't answer, Arjun gets the money back." | `/hold/:id` |
| SOS | Parent | Arjun asked for help | "Payments are paused. Call them now." | `/guardian/frozen` |
| Quiet signal | Parent | Arjun can't talk freely | "Payments are paused. Someone may be with them." | `/guardian/frozen` |
| Check | Student | Kavya is checking on you | "Open Companion to answer." | `/student/check?nonce=` |
| Decision made | Student | Kavya answered | "Open Companion to see the result." | `/hold/:id` |
| Allowance | Student | Your allowance arrived | "$150 from Kavya." | `/student` |

**Rules**

- The student's lock screen never shows SOS, the quiet signal, or the parent's reasons.
- Repeated alerts for one payment replace each other.
- If push isn't delivered, use the second channel. Until that exists, the app must not claim that a WhatsApp message is sent.
- Ask for permission only after explaining why, never on page load.

**Alerts card states:** off (**Turn on alerts**) · on · blocked (how to fix it) · iPhone not installed (steps to add to the Home Screen) · not supported (**"Keep this page open, or use another browser"**).

## 11. Landing page

**Job:** help a student or parent understand Companion in 10 seconds and open the app.

| # | Section | Content |
|---|---|---|
| 1 | Navigation | Logo, How it works, Safeguards, Questions, **Open the app** |
| 2 | Hero | "Money from home, with family watching." Two phone screens. **Open the app** and **See how it works** |
| 3 | Across the border | Globe from Chennai to Bloomington, with measured times and their date |
| 4 | The app in five steps | Set up → allowance → hold → decide → check, each with its real screen |
| 5 | Safeguards | Seven short explanations |
| 6 | Questions | Including what Companion can't protect |
| 7 | Footer | Links, and "Test version. No real money." |

- "Test version. No real money." must be visible in the hero without scrolling on a phone.
- Phone pictures must match the current app. Update them whenever a screen changes.
- Load the globe after the text. Show a still image on slow connections or with reduced motion.
- The globe is decorative, so hide it from screen readers.

> **Change:** "She never has to configure anything" isn't right, because the parent sets the rules. "No company can, including us" must match the app's corrected wording about unsent money.

## 12. Writing rules

| Say | Don't say |
|---|---|
| Held for safety | Blocked, flagged, suspicious |
| Stop it / Allow | Reject / Approve transaction |
| The money is back | Refunded, clawed back |
| Payments are paused | Account frozen |
| $150 | 150 AUSD (Details only) |
| This person | Payee, recipient, address |
| Arjun's phone answered | Arjun is safe |
| Nothing is waiting for you | Arjun is fine |

- Use they/them, or the person's name. The current app says "he" and "she" throughout.
- One idea per sentence, at most 15 words on family screens.
- Every error says what happened and what to do next.
- Keep all text in the strings file so it can be translated. Much of it is written directly into screens today.

## 13. Accessibility

Target: **WCAG 2.2 AA**.

1. Text contrast of 4.5:1, and 3:1 for large text, icons and control borders.
2. Works at 200% text size and at 320 px wide, with no sideways scrolling.
3. Every input has a label linked in code, not only a placeholder.
4. Screen title gets focus when a screen opens. Results and errors are announced.
5. The countdown is announced at 10 minutes, 5 minutes and 1 minute only, never every second.
6. Screen readers hear the family line as "Waiting for Kavya", not as decoration.
7. Every action works with a keyboard, with a visible 3 px focus ring.
8. Confirm sheets hold focus and close with Escape, which counts as the safe choice.

## 14. Acceptance checklist

**Setup**
- [ ] A student and a parent finish setup on two real phones, one Android and one iPhone.
- [ ] The invite, screens and alerts show their real names, and no example names.
- [ ] A parent on a new phone signs in and lands on the parent's home.

**Payments**
- [ ] The "what will happen" message matches the real result in all four cases.
- [ ] A lost connection or a double tap never sends twice.
- [ ] Stopped, allowed and expired payments all appear in Activity.

**Hold**
- [ ] The parent sees amount, person, time left and Stop without scrolling at 390 × 844.
- [ ] The student has no control that releases money.
- [ ] Both people see the same time left, within 2 seconds.

**Safety**
- [ ] A check opens on the student's phone from home and from the alert.
- [ ] The two check answers look the same on the student's phone and different on the parent's.
- [ ] "All good" never shows during an SOS, pause, hold, check or lost connection.
- [ ] "Kavya has been told" appears only after an alert is delivered or opened.

**Quality**
- [ ] Every screen has loading, empty, error and offline states.
- [ ] An automated accessibility scan finds no serious issues, and a screen-reader run completes all six journeys.
- [ ] In a usability test, 4 of 5 parents finish setup without help.

## 15. Build order

| Step | Work | Why |
|---|---|---|
| 1 | S3 routing and alert link; P1 status order; alert wording | Safety features that don't work or mislead today |
| 2 | Quiet answer redesign; gender-neutral copy and real names | Protects the student; basic correctness |
| 3 | W4 and P4 with trusted people; parent sign-in; S2 message | Without trusted people, nearly every payment is held |
| 4 | H1 redesign, confirm sheet, several holds | The key decision |
| 5 | Activity, receipt, extra money amount | Everyday use |
| 6 | Colour roles, contrast, Details clean-up, landing page | Consistency |
| 7 | Accessibility and real-phone testing | Before the pilot |

**Work needed outside the UI:** an activity feed, delivery status for alerts, a second alert channel, a parent phone number, removing trusted people, and a list of open holds for each family with time left.
