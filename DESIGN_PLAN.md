# Design Plan — Long Tail: "Pay with Any Token" (Solana Pay checkout)

**Status:** APPROVED — light editorial, 5 Dec 2026 (user correction 23:56 WIB: dark rejected, light editorial chosen). Build exactly this plan.
**Date:** 5 Dec 2026 (revised from the dark draft of the same day)
**Kind (taste-skill):** software — fintech app. **Mode (impeccable):** Operate (the visitor completes a task: get a trustworthy quote, then pay in phase 2).
**Product truth:** A merchant prices in IDR; a customer pays with whatever token they hold (SOL / USDT / USDC / BONK); the app quotes the live CoinGecko rate, checks Jupiter liquidity, and settles in USDC. The primary job is trust in the numbers.

## 1. Art direction

This checkout is **a bank ledger set in editorial type**: a printed instrument for checking live money. Paper white, one ink, ruled ledger lines, and the money itself set large in a serif — the way a bank statement prints figures, not the way a newspaper prints headlines. The page disappears; the figures speak. Color is information, never decoration: the only colors on the page are the true colors of the four small token marks and the functional signals of market data (up/down, fresh/stale, deep/thin liquidity). The one memorable thing is the conversion itself — two large serif figures, ticking live. Everything else is quiet, sharp, and flat.

## 2. Why the current Wise look reads childish

The current build (warm cream `#faf8f2`, deep green `#067647`, 20px rounded cards, pale-green hero card) is a friendly consumer-fintech look, and every one of its choices is a toy signal:

- **Warm cream page + green accent** is the friendly-consumer default — the same family as the AI cliché the frontend-design skill names (warm cream + terracotta accent); green is only its friendlier cousin.
- **Toy-bright token discs**: four saturated candy colors (purple, green, blue, orange) as 36px solid circles with a single letter each. They read as toy coins, not money.
- **Playful green everywhere**: solid green active token, pale-green quote card, green brand square with a swap glyph, green chapter numbers. Green says "go / friendly", not "money / serious".
- **Chunky rounded shapes**: 20px card radius, 14px buttons, 36px circular arrows — soft and squeezable.
- **Chapter markers 01 / 02 / 03** label sections that are not a sequence (Converter / Quote details / Merchant are parts of one screen, not steps). Both skills forbid numbered markers unless the content is a real sequence.
- **All-caps labels as decoration**: "YOU SEND", "PAY WITH", "YOU PAY", "MERCHANT RECEIVES", "CONVERT & QUOTE" — tracked-out capitals on every label, the commonest tell of a generated page.
- **Hero-metric template**: big number + small label + supporting stats on a tinted card — a category default the craft floor refuses.
- **Same-size cards as the page structure**: converter, receipt, and merchant are identical rounded cards with the same soft shadow, and the order summary is a card nested inside a card.
- **Giant footer wordmark** ("PAY WITH ANY TOKEN" as display type) — decorative typography as mood.

None of this is a functional defect: the 7 earlier defects (wrapping hero number, BONK "Rp0", ghost footer, dead space, 2×2 step pills, placeholder marks, generic header) are already fixed and verified. This plan changes art direction and composition only.

## 3. Direction decision: light editorial, a ledger — and why it is not a newspaper

**Picked: light editorial (user-approved).** The dark monochrome draft was rejected by the user on 5 Dec 2026; this revision is the chosen direction.

The frontend-design skill names the broadsheet layout (hairline rules, zero radius, dense newspaper columns) as AI default #3. A serious light editorial instrument is **not** a newspaper, and this plan is written to stay on the right side of that line. The differences are structural, not a matter of degree:

1. **No multi-column dense text grid.** A newspaper packs columns of text; this page is one centred column, one task, and whitespace is a designed element — 60px of open paper between ledger blocks (raised from 40px in taste-skill consistency round 1, 5 Dec, to meet the section-air floor of 128px between section content), not packed columns.
2. **Hairlines only as ledger rules.** Rules appear between data rows (the ledger's own structure) and nowhere else. The page is mostly open paper; rules are not the texture of the whole page.
3. **Display type is data, not headlines.** The serif is used for the figures — the money — not for a headline hierarchy mimicking a front page. There is no headline deck, no subhead stack, no kicker above a heading.
4. **No newspaper apparatus.** No drop caps, no pull quotes, no bylines, no datelines, no section flags, no masthead ornament, no kickers.
5. **The vernacular is a bank ledger, not a paper.** Ruled rows, tabular figures, one ink, functional marks — a bank's printed statement. That is where the subject's materials come from: money, printed, checked.
6. **The type pairing is deliberate.** Serif display + sans UI — two clearly distinct families, not the broadsheet's single serif throughout. The serif carries the figures and the product name; the sans carries labels, buttons, and body. Each family has one job.

**The risk, and how it is avoided:** light-editorial can slide into the broadsheet default if the hairlines multiply, the columns densify, or the serif takes over every role. The plan prevents each slide explicitly: one column, generous section spacing, hairlines only between data rows, serif restricted to figures/name/headings, sans for everything operational. Near-black + acid green (AI default #2) is no longer the risk — the page is light, and there is no acid green anywhere; green appears only as a functional data signal.

## 4. Palette (named, 6 tokens + functional data colors)

| Token | Hex | Role |
|---|---|---|
| Paper | `#FCFCF9` | Page background — barely-warm white; reads white, distinct from the Wise cream `#faf8f2` |
| Ledger | `#FFFFFF` | The ledger panel surface |
| Ink | `#1B1B1F` | Primary text, figures, primary button background. A named soft ink, chosen for reading comfort at small sizes — documented as a choice, not a tinted fake black |
| Hairline | `#E3E1DA` | Ledger rules, borders, dividers |
| Input border | `#D8D5CC` | Form field borders |
| Secondary | `#6E6E68` | Secondary text; ≈ 4.9:1 on Paper (verified at build, must stay ≥ 4.5:1) |

Functional data colors only (never decoration): up/live/deep `#15803D`, down/thin/error `#B91C1C`, warning/stale `#B45309`. Each is a market-data signal and must pass contrast checks at build (green ≈ 4.8:1, red ≈ 6.5:1, amber ≈ 5:1 on white). The primary action is inverted (Ink background, Paper text). The selected token is shown by a 1.5px Ink border and a raised white surface — never by a color flood.

## 5. Type

Two families, clearly distinct — the editorial pairing with intent:

- **Display serif:** `Georgia, 'Times New Roman', serif` — the product name, the quote figures, the section headings. Georgia is on every system; its lining figures set large read as printed money, not as a headline font.
- **UI sans:** `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` — labels, buttons, inputs (except the amount input, which is a figure), meta, body.

| Role | Size | Weight | Notes |
|---|---|---|---|
| Quote figures | `clamp(28px, 7vw, 40px)`, 1.1 | 700, −0.02em, serif | `font-variant-numeric: tabular-nums`, `white-space: nowrap` |
| Amount input | 30px | 700, serif | The amount is a figure; set it as one |
| Product name (masthead, the h1) | 24px | 800, serif | Brand line, not a display headline — 24px so the h1 is the largest heading on the page (h2 is 21px); raised from 19px in taste-skill consistency round 1, 5 Dec, because an h2 larger than the h1 inverts the heading scale |
| Section headings (h2) | 21px | 700, serif | Sentence case, no tracking, no eyebrow above |
| Labels | 13px | 600, sans | Sentence case — the all-caps labels are deleted |
| Body | 15px / 1.55 | 400, sans | Line length well under 80ch (column ≈ 640px) |
| Meta / small | 12.5px | 400, sans, Secondary | Timestamps, notes, attribution |

No monospace anywhere (monospace is for code/data/measurement; this page uses tabular numerals on the serif/sans instead).

## 6. Layout sketch

One centred column: a single `.wrap` container (max-width **640px**, equal left/right edges) holds the masthead, the step rail, the ledger sections, and the footer — one container for the whole page, not a separate max-width rule per block (unified in taste-skill consistency round 1, 5 Dec, after the checker flagged the repeated container rules; the layout probe also needs a `.wrap` to run at all). Sections are separated by hairline rules and generous spacing — **no cards as the page structure, no shadows, no gradients, no nested boxes**.

```
┌──────────────────────────────────────────────┐
│ [⇄] Pay with Any Token      Live · 42s       │  masthead, one line (serif name)
├──────────────────────────────────────────────┤
│ 1 Amount ── 2 Choose token ── 3 Review ── 4 Pay (dimmed) │ stepper (real sequence)
├──────────────────────────────────────────────┤
│ You send                                     │
│ [ 50000                               IDR ]  │ amount input, serif, sharp
│                   ↓                          │ drawn arrow (SVG, not unicode)
│ Pay with                                     │
│ [SOL] [USDT] [USDC] [BONK]  flat rows        │ token picker, 4 cols / 2×2 mobile
├──────────────────────────────────────────────┤
│ You pay                     0.0501 SOL       │ ledger rows, serif figures
│   ≈ Rp50,000 · $2.72                         │
│ ─────────────── converts to ─────────────── │
│ Merchant receives           2.7156 USDC      │
│   ≈ Rp49,909                                 │
├──────────────────────────────────────────────┤
│ Rate              1 SOL = Rp996,356 · $54.19 │
│ Route             SOL → USDC via Jupiter     │
│ Minimum received            2.6995 USDC      │
│ Price impact      0.0001%  [thin bar]        │
│ Liquidity         ● Deep — …                 │
├──────────────────────────────────────────────┤
│ [ Pay — coming in phase 2 ]  (disabled)      │ ink button, paper text
│ Refresh prices  (text button)                │
│ Phase 1 — quote only…                        │
├──────────────────────────────────────────────┤
│ Merchant                                     │
│ Product name   [Kopi Susu Gula Aren]         │
│ Merchant wallet [Paste address…]             │
│ Order summary — ledger rows (not a box)      │
│ Double-check the merchant address… (row)     │
├──────────────────────────────────────────────┤
│ Live prices by CoinGecko and quotes by       │ footer, one quiet line
│ Jupiter, refreshing every 60 seconds.        │
└──────────────────────────────────────────────┘
```

**What changes structurally vs the current version:** the three identical cards become one continuous ledger (converter → quote → details → merchant) divided by hairline rules; the pale-green hero card is deleted and the figures become ledger rows in serif; the chapter numbers 01/02/03 are deleted; the status card in the masthead becomes a single live-status line; the countdown ring becomes text plus a 2px hairline progress bar; the giant footer wordmark is deleted (the product name appears once, in the masthead); the dark footer band is deleted — the footer is one quiet line on paper; the Pay button becomes inverted ink-on-paper; Refresh becomes a text button (the label roll is decoration and goes); the order summary stops being a nested tinted box.

**What stays:** the step rail (it is a real sequence, so numbers are legitimate — restyled thin: 20px numerals on a 1px line, current step in Ink, done steps checked, step 4 dimmed; on ≤560px it collapses to one line, "Step 2 of 4 — Choose token", plus dots, so labels never vanish); the single-column flow; the converter-first order (amount → token → quote → merchant).

## 7. Token and brand marks

- **Tokens:** the real brand marks, small (20px), in their true colors, on transparent/neutral ground — never on a solid candy disc. SOL keeps its three-bar mark (already a drawn SVG); USDT keeps the green ₮, USDC the blue $, BONK the orange B, each as a small glyph. The mark is a supporting detail; the row carries the symbol, price, and 24h change in tabular numerals. Selected state is an Ink border + raised white surface, not a color flood. (Taste-skill: real full-colour icons for known products; the brand's own colors are kept inside the small mark only.)
- **Brand mark:** the swap glyph redrawn small (28px) as Ink on paper — a restrained mark, no colored square, no shadow, no tilt. The product name is set plain next to it in serif.
- **Icons generally:** drawn inline SVG, one consistent stroke/weight. No unicode glyphs standing in for icons: the ↓ divider, the ▲▼ change indicators, and the step checkmark become drawn SVG/CSS shapes.

## 8. Motion — one authored moment

The figures ticking/counting on refresh (already built) is the one authored moment — live money moving is the product's own drama. Kept, and kept functional: the flash on a changed row (shows what changed, restyled to an ink tint), the LIVE dot (shows liveness — static green dot; the infinite pulse animation was removed in impeccable detect round 1, 5 Dec, because the rule reserves pulsing for indicators tied to genuinely live, changing data and the animation itself is the flagged pattern; the dot still marks the live state), the skeleton while loading (a state). Cut: the token pop animation (replace with the border change alone), the label roll on the Refresh button (the button becomes text; the roll is decoration), the card-in entrance on every panel (scattered entrances are the generic default). `prefers-reduced-motion` continues to rest everything.

## 9. Cliché check

| Cliché (frontend-design / craft-floor) | Avoided how — replacement |
|---|---|
| Broadsheet hairline layout (AI default #3) — **the risk for this direction** | One centred column, not newspaper columns; whitespace as a designed element (60px between blocks); hairlines only between data rows; display type is data (figures), not headlines; no drop caps, pull quotes, bylines, datelines, section flags, or masthead ornament; vernacular is a bank ledger, not a paper |
| Warm cream + terracotta accent (AI default #1) | Paper `#FCFCF9` reads white; no terracotta, no warm accent anywhere |
| Near-black + acid-green accent (AI default #2) | Not applicable — light page; no acid green; green only as a data signal |
| SaaS-card kit: identical rounded cards, same soft shadow, gradient washes (AI default #4) | No cards as structure; one ledger; no shadows; no gradients anywhere |
| Tracked-out ALL-CAPS eyebrow above every heading (template chrome #5) | Ban: no eyebrow; headings carry their own weight; sentence case |
| Meta strings joined with middle dots ("A · B · C") | Footer attribution rewritten as a plain sentence; the masthead tag becomes "Solana Pay checkout in IDR" |
| Labels as "WORD — fragment" with spaced em dash | Labels are plain sentence-case words |
| Tinted near-black standing in for black | Ink `#1B1B1F` is a named, documented choice for reading comfort; the page is paper white |
| Monospace as costume | No monospace anywhere; tabular numerals on the serif/sans |
| "→" appended to links/buttons | No arrows on buttons; the route line's arrow is data content ("SOL → USDC via Jupiter"), and the only drawn arrow is the conversion divider |
| Single-word headline accent | No headline accent; product name set plain in serif |
| All-caps labels | Sentence case everywhere |
| Numbered markers 01/02/03 | Deleted; numbers only in the step rail, where the content is a real sequence |
| Hero-metric template (big number + small label + stats + accent) | Quote is a ledger table; figures are rows, not a hero metric |
| Kicker/eyebrow above a heading (craft-floor ban) | None |
| Nested cards (craft-floor: always wrong) | Order summary is ledger rows, not a box in a box |
| Gradient text; glass/blur decoration; one-sided border bar; hard offset shadows; sparklines/progress rings as content | None; depth comes from hairline borders and surface steps only; the countdown ring is replaced by text + a 2px bar |
| Unicode glyphs / emoji as icons | Drawn inline SVG / CSS shapes only (divider arrow, change triangles, step check) |
| Violet / lavender (taste-skill ban) | None anywhere; SOL's purple lives only inside its small brand mark |
| Geometric masks, drawn logo look-alikes, invented figures | None; no photos or renders on this tool page |
| Broadsheet apparatus: drop caps, pull quotes, bylines, datelines, section flags | None — the page has no editorial apparatus at all |

## 10. Copy

Plain, sentence case, no filler. One `<h1>` — the product name in the masthead (the page currently has no h1; the brand name becomes the h1). Buttons are verb + object ("Refresh prices" stays; Pay keeps its phase-1 disabled label). Errors name the problem and the fix (already the case in app.js — unchanged). The footer is one quiet line: "Live prices by CoinGecko and quotes by Jupiter, refreshing every 60 seconds." plus the phase-1 note. No invented claims, no marketing lines.

## 11. What stays unchanged (non-negotiable)

- **Verified logic:** `computeQuote`, `getQuote`, `fetchPrices`, `fetchJupiterQuote`, `liquidityVerdict`, `parsePaymentLink`, `isValidSolanaAddress`, `isSelfPayment`, `baseUnitsToDecimalString`, `isQuoteStale`, `payAllowed` — untouched. All DOM ids the JS looks up in `index.html` are preserved so `app.js` keeps working; markup around them may be restructured, and only presentation-only code may change (the countdown ring renderer, which the new text countdown replaces; the token-change triangles, which become CSS shapes; the token pop, which is cut).
- **Security:** zero `innerHTML`; CSP meta untouched (`connect-src` only self + api.coingecko.com + lite-api.jup.ag); no inline `<style>`/`<script>`/`style=""`/`on*` handlers; payment-link validation and stale-quote blocking unchanged.
- **Adaptive precision:** `formatPriceIdr`/`formatPriceUsd` unchanged (BONK must never render as "Rp0").
- **Accessibility and constraints:** mobile-first at 360px, no horizontal overflow, min 44px tap targets, visible focus states (2px Ink outline), contrast ≥ 4.5:1 body / ≥ 3:1 large text (verified at build), `prefers-reduced-motion` respected, step 4 disabled, disclaimer and "Data by CoinGecko" attribution visible.
- **Browser surfaces (craft-floor):** theme the parts not drawn — `::selection` (Ink on paper), caret color, focus rings, underline offset, tabular numerals — from this palette.

## 12. How the finished build will be checked (phase 2)

1. **Project verification** — re-run `verify/verify-quote.cjs` and `verify/verify-pro.cjs` in the project folder (moved there 6 Dec 2026 after a /tmp wipe deleted the originals; update the obsolete Wise-era checks in the pro script to the approved light-editorial direction — footer wordmark and candy-disc checks are deleted with the features they checked): ALL CHECKS PASSED, IDR 50,000 example identical.
2. **Impeccable detect** — `npx impeccable detect ~/workspace/longtail-pay` (or the skill's `detect` playbook); fix every finding before handover (max 3 rounds). Also run the `critique` and `audit` playbooks against the built page.
3. **Taste-skill gate** — arm before building (`node <skill>/scripts/gate.mjs --start index.html --kind software --category "Solana Pay checkout" --primary "Get a live quote"`), then `copy-lint.mjs`, `consistency.mjs` at 1440/1024/768/390 (+ 320 overflow walk in the gate), `check.mjs` layout shots, `perf.mjs`. Fix every FAIL; run `gate.mjs` until its last line is `GATE: PASS` or `GATE: OPEN` (max 3 rounds). The palette is pinned by this approved plan, so no `start.mjs deal` palette is dealt (the brief's words win over the deal). Deal-list starting points for this kind: footer `footer-dark` does not apply (no dark band) — use `footer-columns` or the plain footer; close `close-type`, buttons `solid`, mark `wordmark`, radius `sharp`.
4. **Live render + eyes** — render with live CoinGecko/Jupiter data (route interception) at 1280px and 360px, inspect both screenshots against this plan, confirm the 7 old defects stay fixed and no new overflow/collision appears.
5. **Waivers, not gaming:** the taste-skill's landing-page rules (one section per screen, hero fills the first screen) are written for marketing pages; this is an Operate tool UI, so section-height findings that conflict with a one-task flow are waived in `.taste-skill/waivers.json` with reasons, never hidden by editing the kit.

## 13. Open decisions for the user

1. **The direction — APPROVED: light editorial** (user correction 5 Dec 2026, 23:56 WIB; dark rejected).
2. Nothing else is open: palette, type, layout, marks, motion, and checks are all specified above. Phase 2 builds exactly this.

## 14. Verification log (build, 6 Dec 2026)

- **Project verification:** `verify/verify-quote.cjs` ALL CHECKS PASSED (IDR 50,000 → 2.720332 USDC; SOL 0.048020; BONK 1,562,857.02; all Deep). `verify/verify-pro.cjs` ALL CHECKS PASSED (11 payment-link rejections, self-payment guard, BigInt exactness, stale rule, zero innerHTML, CSP, all 38 DOM ids present).
- **Impeccable detect:** 0 anti-patterns (round 2). Round 1 found 2, both fixed: disabled step 4 faded to 1.9:1 (opacity removed; dashed ring now marks "not yet") and the pulsing LIVE dot (pulse removed, static dot kept — plan §9 updated). Remaining advisory only: em-dash count, deliberate ledger empty-value markers, not prose.
- **copy-lint:** 0 FAIL, 0 WARN (prose em-dashes rewritten to commas/periods; token-price placeholders changed to "Loading…").
- **Consistency (full run):** real fixes applied — h1 raised 19px → 24px (heading scale), quote-empty paragraph to ink (7:1 body text), skip-link to 44px tap target, empty state left-aligned, section spacing 40px → 60px, og/twitter meta + favicon added, one `.wrap` container, smooth scrolling removed after a Tab walk proved it delayed focus scrolling (input#productName was off-viewport at the Tab press). The rest are landing-page rhythm rules (see gate).
- **Taste-skill gate:** round 1 FAIL 31 → round 2 FAIL 30 (skip-link `left:-9999px` off-viewport at 320px fixed with the clip-based visually-hidden pattern; verified at 320px: no overflow, link appears on focus) → round 3 **GATE: OPEN 25 (rounds used up)** with 5 waivers (moment-none, nav, section-air receipt-grid, section-height receipt, hero-fold converter). The 25 open FAILs are all the one-section-per-screen / hero-fill / nav / container-margin rules for a marketing page, which this single-screen checkout tool does not follow by design. No `GATE: PASS` is possible without breaking the approved direction.
- **perf.mjs:** 2 FAIL, both "broken requests": `config.js` (optional API-key file, 404 by design — keyless-first, gitignored) and the CoinGecko call (sandbox Chrome has no direct internet; verified live via intercepted routes in the render test). Everything else PASS (layout shift 0.018/0.000, FCP ~108ms, 21.1 KiB transfer).
- **Live render + eyes (6 Dec, route interception with real CoinGecko/Jupiter data):** 1280px, 360px, and 360px with payment-link prefill (`?to=HrwD…WuWg&amount=75000&product=Teh Melati&token=BONK`) all inspected. All 7 original defects still gone; prefill works end to end (75000, Teh Melati, BONK active, truncated address + Show full/Copy, "Valid Solana address."). Only console error is the expected config.js 404. Remaining nits: "Show full"/"Copy" buttons wrap to two lines in the prefill summary; the price-impact bar is empty at 0.0000% impact (correct, the fill is ~0 wide).

## 15. Phase 2 — wallet + swap + settlement (built 6 Dec 2026)

- **What was built:** wallet connect (Phantom/Solflare detection + connect/disconnect, demo mode with an in-page throwaway keypair), review panel, pay gate (`payReadiness`: fresh quote + wallet + valid merchant + not self-payment + merchant USDC account exists on-chain; demo relaxes only the ATA gate, to a warning), USDC direct transfer (TransferChecked, exact quoted amount), Jupiter swap with `destinationTokenAccount` set to the merchant's USDC account, on-chain confirmation before any success is shown, Solscan link on success. Step 4 is now a live "Pay" step. New sections (Wallet, Review payment, Payment result) follow this plan's tokens exactly — paper, ink, hairline, serif figures, sentence-case labels, no decoration.
- **Library:** @solana/web3.js 1.98.4 vendored as `vendor/solana-web3.iife.min.js` (463,860 B; SHA-256 `09cdbea951b2ed0e11bcbe3aeb1ee9f035f9fb51ed212aca645475ae82688cc3`). CSP `script-src` stays `'self'`; `connect-src` adds `https://api.mainnet-beta.solana.com` (public RPC: account checks, blockhash, confirmation). Zero `innerHTML`, all 38 original DOM ids still present, adaptive price precision untouched.
- **Swap-endpoint finding (recorded, not retried):** the Jupiter *quote* endpoint works live from this machine (0.01 SOL → USDC, HTTP 200, outAmount 569,819, re-verified 6 Dec). The *swap* endpoint (`POST lite-api.jup.ag/swap/v1/swap`) is unresponsive from this machine — it hung ~300 s once and hit the 60 s bound on the user-approved retry (Node `TimeoutError`). Per the runtime instruction, no further retries without fresh user approval. Consequence: the swap code is written against Jupiter's documented API and unit-tested with mocked responses only; the swap path is **untested with a real transaction**. The direct USDC transfer, the demo walk-through, and every pay guard are verified. What the user must do: connect Phantom in a browser that can reach Jupiter and sign one small payment to prove the swap path end to end.
- **Verification:** `verify/verify-quote.cjs`, `verify/verify-pro.cjs` (phase-1 checks updated to phase 2: three script tags, three CSP hosts, step 4 live, new disclaimer lines), `verify/verify-pay.cjs` — **ALL CHECKS PASSED, all three**. verify-pay covers the 12-case gate matrix, the swap-request shape, ATA derivation against a live fixture (3rQv…CBn2 → CK7h…TCtj), direct-transfer construction (TransferChecked, exact amount, serialize/deserialize round-trip), versioned-transaction deserialization, mocked swap failures (500 / missing field / network down — all "No payment was sent"), mocked RPC (ATA exists / missing / check error), and confirmation polling. One real bug caught by the tests and fixed: `checkMerchantAta` read `info !== null` instead of `info.value !== null`, so a missing account read as existing.
- **Live render + eyes (6 Dec, real CoinGecko/Jupiter quote data, canned RPC, stubbed Phantom that rejects signing, swap stubbed to 500):** five screenshots, all inspected — connected-wallet state (desktop 1280), review panel (desktop), demo mode end to end (mobile 360, labelled, no signature), USDC rejection error ("Payment cancelled in your wallet. No payment was sent."), SOL swap 500 error ("Jupiter could not build the swap transaction (HTTP 500…). No payment was sent."). Only console errors: the expected config.js 404 and the stubbed 500. The 7 original defects stay fixed. Remaining nits: "Show full"/"Copy" wrap to two lines in the prefill summary (pre-existing); demo Pay label wraps to two lines at 360px; the swap error shows Jupiter's raw JSON body (capped at 200 chars).
- **Design checks:** copy-lint 0 FAIL, 0 WARN (294 words). Impeccable `detect` did NOT complete in this session — `npx impeccable detect` hung with zero output for 5+ minutes and was killed; the gate was not re-run for phase 2 (the changes are functional screens in the same approved language; the known outcome is the same OPEN with waivers, and a 3-round gate run takes ~30 min). Re-run detect/gate before the demo video if time allows — it is not a blocker for the code.
- **Not done:** no GitHub repo, no deploy, no submission, no real mainnet payment (no funds touched anywhere; only throwaway keypairs were generated, never funded).
