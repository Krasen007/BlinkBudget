# BlinkBudget Creative Strategy Follow Guide

Source idea: Hugo Fetiza Instagram reel on market awareness and creative strategy  
https://www.instagram.com/reel/DhPXCcthk3t/

This guide translates the video's framework into practical marketing for BlinkBudget. It is a synthesis and application guide, not a transcript.

## Current product status (as of v1.55)

Use this snapshot when writing hooks, proof, and CTAs. If the product changes, update this section first.

- **Live and free:** https://blinkbudget.netlify.app — no account required to start (guest mode), optional Firebase sign-in for cross-device sync.
- **Open source:** GPL-3.0 on GitHub. "Free and open source" is a real differentiator — use it, but do not turn ads into repo tours.
- **No paid plans.** Do not write "discount," "founder offer," or "limited-time pricing" copy. The lowest-risk offer is always _start free in guest mode_ or _install the PWA_.
- **Core promise is real:** 3 clicks to log an expense (amount → category → auto-saved). This is the strongest mechanism claim the product can make — it is verifiable in a 5-second screen recording.
- **Real proof surfaces:** Dashboard, transaction history, Reports (Chart.js breakdowns, income vs expense, insights), Financial Planning (balance/forecast projection, savings goals, investment tracking, Wrapped year-in-review), anomaly detection, amount presets, backups/export.
- **Privacy claim is precise:** local-first (localStorage is the working store), optional cloud sync only when signed in, no data selling. Say exactly this — do not imply "100% offline cloud app" or "bank-level encryption."
- **Distribution:** PWA installable on any browser; Android app via Trusted Web Activity (auto-updates from web).

---

## The core idea

Do not use one message for everyone.

A person who already knows BlinkBudget needs a different ad from someone who has never tracked expenses. A discount, launch offer, or feature list can convert warm users, but it will not persuade colder audiences who do not yet understand the problem, the category, or why BlinkBudget is different.

Match three things:

1. **Hook** to the audience's awareness.
2. **Mechanism** to how sophisticated/skeptical the market is.
3. **Promise** to a desire they already have.

You are not creating desire from nothing. You are channeling an existing desire: control, calm, saving money, avoiding end-of-month surprises, or feeling financially organized.

---

# The five awareness levels for BlinkBudget

## 1. Most aware / warm buyers

### Who they are

- Already visited BlinkBudget.
- Used guest mode or created an account.
- Follow you, know you personally, or have seen previous posts.
- Understand expense tracking and are deciding whether to continue.

### What they need

A reason to act now and proof that continuing is easy.

### Message angle

- Reminder
- New feature (Wrapped recap, anomaly detection, forecasts are all recent and demoable)
- Open-source / free positioning ("free forever, your data stays yours")
- Social proof
- Low-risk re-entry: guest mode needs no signup, so "pick up where you left off" is honest

### Example hooks

- "Still tracking expenses in your head? Your BlinkBudget dashboard is waiting."
- "Add today's spending in seconds and see where the month is going."
- "Your money, finally visible in one dashboard."
- "New: see your whole year in one Wrapped recap — inside Financial Planning → Insights."

### Proof to show

- Real dashboard screenshot with demo data
- The actual 3-click add-transaction flow (it auto-saves on category pick — film it once, reuse everywhere)
- Reports screen with Chart.js breakdowns
- Financial Planning: forecast projection, savings goals, Wrapped year recap
- A short before/after: scattered receipts → clear monthly view

### CTA

- "Open BlinkBudget"
- "Add your first expense"
- "Start free — no account needed"

### Warning

Do not build the whole strategy around discounts or warm users. That pool is small and exhausts quickly.

---

## 2. Product-aware / comparing solutions

### Who they are

- Know BlinkBudget and alternatives such as spreadsheets, banking apps, or other budget trackers.
- Are asking: "Why this instead of what I already use?"

### What they need

Stacked proof: demo, comparison, reviews, guarantees, and visible ease of use.

### Message angle

Show, do not merely claim.

### Example hooks

- "A spreadsheet records expenses. BlinkBudget shows you what they mean."
- "No complicated setup. Add an expense and see the pattern immediately."
- "Built for people who abandon budget apps after three days."

### Proof to stack

1. Five-second demo of adding an expense (the real 3-click flow — amount, category, auto-saved).
2. Dashboard updating immediately.
3. Reports view with category breakdown and insights.
4. Financial Planning: forecast projection, savings goals, or the Wrapped year recap.
5. Testimonial or beta-user quote, when available.
6. Privacy statement, stated precisely: "Local-first — your data lives in your browser; optional sign-in syncs it to your own Firebase-backed account. Open source, GPL-3. No data selling."

### CTA

- "See it work"
- "Compare it with your spreadsheet"
- "Start free — no account needed"

### Creative format

- Screen recording
- Side-by-side spreadsheet vs BlinkBudget
- "Three clicks to log lunch" demonstration (this is the product's real, verifiable claim)
- Founder explaining one design decision
- "Free and open source" angle for the privacy/skeptic segment

---

## 3. Solution-aware

### Who they are

- Know expense-tracking apps exist.
- Are searching for "the best way to track spending" or "how to stop overspending."
- Have never heard of BlinkBudget.

### What they need

Lead with the big promise of the solution, not with the brand name or a discount.

### Message angle

Promise-led copy.

### Example hooks

- "Know exactly where your money went before the month ends."
- "Stop wondering why your salary disappeared."
- "See your spending clearly without maintaining a spreadsheet."
- "A calmer way to stay inside your monthly budget."

### Structure

1. Promise.
2. Quick visual proof.
3. Simple mechanism.
4. Brand name near the end.
5. Low-friction CTA.

### Example 15-second script

"Your salary should not disappear without explanation. Log spending as it happens, see categories update instantly, and check your plan before the month gets away from you. That is BlinkBudget — free, open source, and ready in three clicks. Start in guest mode, no signup."

### CTA

- "Start free — no account needed"
- "See where your money goes"

---

## 4. Sophisticated market / tired of identical claims

### Who they are

- Have seen many finance apps promise "save more," "budget smarter," and "take control."
- No longer believe generic claims.
- Assume every app is complicated, invasive, or abandoned after a week.

### What they need

A unique mechanism: a named, believable way BlinkBudget gets the result differently.

### Proposed mechanism names to test

Choose one and use it consistently:

- **Blink Capture** — capture the expense in the moment before it is forgotten.
- **The 3-Click Entry** — the product's real, filmable claim: amount → category → auto-saved. Use only with an actual screen recording as proof.
- **Visible Money Loop** — capture → categorize → see the plan change.
- **No-Setup Budgeting** — start in guest mode with zero configuration instead of setting up a finance system.

### Recommended mechanism

**Blink Capture + The 3-Click Entry**

Positioning:
"BlinkBudget is built around capturing spending in the moment — in three clicks, no setup — and immediately showing how it changes your month. No end-of-week receipt archaeology. No spreadsheet maintenance."

### Example hooks

- "Budget apps fail when logging feels like homework. BlinkBudget starts with Blink Capture."
- "The problem is not discipline. It is delayed visibility."
- "If you only see spending at month-end, you are reading history, not managing money."

### Proof

Show the loop in one continuous recording:

1. Buy coffee.
2. Add expense.
3. Category total changes.
4. Remaining plan updates.
5. Monthly report reflects it.

### Rule

Do not make a bigger claim. Explain the mechanism better.

---

## 5. Problem-aware

### Who they are

- Feel the pain but do not know a good solution exists.
- Say things like:
  - "I earn decent money but never know where it goes."
  - "Every month starts fine and ends tight."
  - "Small purchases are killing me."
  - "I hate opening my banking app."

### What they need

Describe their pain more clearly than they can describe it themselves. Do not lead with features.

### Example hooks

- "It is never one big purchase. It is forty small ones you barely remember."
- "You did not overspend on one thing. You leaked money all month."
- "The most expensive sentence in personal finance is: 'It was only a few euros.'"
- "By the time your bank balance warns you, the month is already gone."

### Structure

1. Pain scene.
2. Hidden cause.
3. New insight.
4. BlinkBudget as the visible solution.
5. Demo CTA.

### Example script

"You check your balance on the twentieth and think, 'Where did it all go?' It was not one dramatic purchase. It was food delivery, coffee, subscriptions, and small card payments you forgot. BlinkBudget makes those leaks visible while you can still change the month."

### CTA

- "Find your leaks"
- "See this month clearly"

---

## 6. Unaware

### Who they are

- Do not think they have a budgeting problem.
- Scroll past finance-app pitches.
- Care about identity, family, freedom, travel, calm, or being a responsible adult.

### What they need

A story, secret, or identity shift that awakens an existing desire. Do not open with "download my expense tracker."

### Desire angles

- Freedom: "I want money left for travel."
- Family: "I want fewer money arguments at home."
- Calm: "I want to stop avoiding my bank balance."
- Identity: "I am becoming someone who knows where his money goes."
- Control: "I decide where my salary goes instead of wondering afterward."

### Example hooks

- "The trip did not become unaffordable in August. It leaked away in March."
- "Financial calm is not earning more. It is knowing what is already committed."
- "Couples rarely argue about one purchase. They argue about surprises."
- "Your future self is funded by the small decisions you can actually see."

### Structure

1. Story or identity.
2. Emotional consequence.
3. Reveal the hidden leak.
4. Introduce BlinkBudget.
5. Soft CTA.

### CTA

- "Start free — no signup"
- "See your month in one place"

---

# Practical creative matrix

Create at least two creatives for each level before judging the channel.

| Level          | Main job       | First 3 seconds          | Proof                              | CTA                  |
| -------------- | -------------- | ------------------------ | ---------------------------------- | -------------------- |
| Warm           | Reactivate     | Reminder/new feature     | Dashboard                          | Open BlinkBudget     |
| Product-aware  | Win comparison | Why not spreadsheet?     | 3-click demo + open-source/privacy | Start free           |
| Solution-aware | Promise result | Stop salary disappearing | Fast screen demo                   | See where money goes |
| Sophisticated  | Restore belief | Named mechanism          | Capture-to-plan loop               | Try Blink Capture    |
| Problem-aware  | Name pain      | Forty small leaks        | Category report                    | Find your leaks      |
| Unaware        | Awaken desire  | Story/identity           | Calm monthly view                  | Start free           |

---

# The BlinkBudget message ladder

Use this order when writing any ad, landing page, reel, or post:

1. **Desire:** What does this person already want?
2. **Pain:** What is blocking it?
3. **Insight:** Why do normal methods fail?
4. **Mechanism:** What does BlinkBudget do differently?
5. **Proof:** Can I show it in five seconds?
6. **Offer:** What is the lowest-risk next step?
7. **Brand:** BlinkBudget.

If the copy starts with the brand and a feature list, it is probably written only for warm users.

---

# 30-day content test

## Week 1: Problem-aware

Publish three short videos:

- "Forty small purchases"
- "Where did my salary go?"
- "Only a few euros"

Measure saves, shares, comments describing the pain, and clicks to blinkbudget.netlify.app.

## Week 2: Mechanism

Publish three demos:

- Blink Capture in real time
- Spreadsheet vs BlinkBudget
- Capture → category → plan loop

Measure watch completion on the platform and link click-throughs via per-creative links; in-app guest-mode session starts cannot be attributed per creative without adding explicit, privacy-preserving opt-in measurement (see [Metrics that matter](#metrics-that-matter)).

## Week 3: Solution-aware

Publish promise-led videos:

- "Know where money went before month-end"
- "No spreadsheet maintenance"
- "See the month while you can still change it"

Measure click-through on the platform via per-creative links; guest-mode activation (first session started without signup) requires explicit, privacy-preserving opt-in measurement if you want creative-level attribution (see [Metrics that matter](#metrics-that-matter)).

## Week 4: Unaware/story

Publish identity-led content:

- Travel fund leak
- Money surprises at home
- Becoming financially calm

Measure shares and profile visits, not only immediate clicks.

## Warm retargeting throughout

Show visitors who reached the site but did not log an expense:

- Dashboard proof
- New feature
- Founder update
- Reminder to add today's expense

---

# Metrics that matter

Do not judge every creative by purchases or sign-ups alone. Each awareness level has a different job.

- **Unaware:** shares, saves, comments, profile visits
- **Problem-aware:** saves, comments naming the pain, site clicks
- **Solution-aware:** click-through (platform analytics with per-creative links); guest-mode session starts (only if opt-in measurement is added)
- **Product-aware:** guest session completion and first expense added (only if opt-in measurement is added); account creation (aggregate Firebase Auth count only — not tied to guest creative source without explicit opt-in attribution)
- **Warm:** return visits, repeat expense logging, retention (only measurable at creative level if opt-in measurement is added)

**Measurement & privacy note:** BlinkBudget is local-first with no third-party analytics SDK or client-side behavioral tracking. Today, creative-level attribution covers platform-side signals only (watch completion, saves, shares, comments, profile visits, click-throughs via per-creative URLs or UTM links). Because guest data lives strictly in `localStorage`, guest-mode session starts, guest session completion, first expense added, and repeat logging cannot be read or attributed per creative unless you explicitly add a privacy-preserving, opt-in first-party event (e.g. a cookieless event endpoint storing only `{ event, creativeId }`, never financial data) and keep the privacy claim accurate.

The key activation event should be concrete, for example:
**first expense added in a guest session, no signup required.**
Secondary activation: PWA install or optional account creation for sync.

---

# Do / do not

## Do

- Show the product working.
- Use demo data in public screenshots.
- Name one mechanism and repeat it.
- Use the real verifiable claims: 3 clicks to log, free, open source, local-first with optional sync.
- Write hooks in the user's language, including Bulgarian versions for local audiences.
- Separate cold, warm, and retargeting messages.
- Test pain angles before scaling spend.

## Do not

- Lead cold ads with discounts or a feature list — there are no paid plans, so discount copy is dishonest.
- Invent a "demo mode" that does not exist; the real low-friction path is guest mode (no signup).
- Claim guaranteed savings.
- Use real financial data in promo material.
- Call every audience "people who want to budget."
- Copy competitor promises without a mechanism or proof.
- Judge an unaware story ad only by same-day sign-ups.

---

# One-page checklist before publishing

- Who exactly is this for?
- What awareness level are they at?
- What desire already exists?
- Does the first three seconds match that awareness?
- Is there a named mechanism?
- Can the viewer see proof, not just hear a claim?
- Is the CTA appropriate for how warm they are?
- Would this still make sense if the logo appeared only at the end?
- What single metric decides whether this creative worked?

## Bottom line for BlinkBudget

The product is live, free, and open source (v1.55) — there is no paywall to hide behind, so every CTA must be honest: _start free in guest mode._  
Warm users need reminders and proof of what's new (Wrapped, anomaly detection, forecasts).  
Solution-aware users need a clear promise.  
Skeptical users need Blink Capture / the 3-click entry shown, not claimed.  
Problem-aware users need their money leaks named.  
Unaware users need a story about calm, family, travel, or control.

That is the follow guide: **hook to awareness, mechanism to sophistication, promise to desire.**
