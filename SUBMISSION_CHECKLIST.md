# Long Tail submission checklist — Consumer Apps track

Hackathon: Long Tail (Superteam Earn x CoinGecko), Consumer Apps track.
Project: Pay with Any Token.
Deadline: **15 Dec 2026, 23:59 UTC = 16 Dec 2026, 06:59 WIB**.
Results: 22 Dec 2026.
Prizes (this track): 1st $3,000 USDC + 1-year CoinGecko API Lite plan;
2nd $2,000 USDC + Lite plan; 3rd $1,250 USDC + Lite plan;
4th–5th: 1-year Analyst plan only (no cash). USDC only for 1st–3rd.

## Submission requirements (from the official listing)

- [ ] Public GitHub repo — BLOCKED 13 Dec 2026: aguse22e linked and verified, name pay-with-any-token confirmed free, but connector create_repository returned 403 "Resource not accessible by integration" (GitHub App cannot create repos). Manual step for user: create an EMPTY public repo named pay-with-any-token at github.com/new under aguse22e (no README/gitignore/license), make sure the app repository selection includes it, then push is one snapshot command (12 safe files, 637,507 bytes, manifest validated UTF-8; excludes config.js, .taste-skill/, shots/). Never create it under anen34.
- [ ] Live app / demo link (GitHub Pages) — pending repo above; enable Pages from the main branch root, then verify the live demo shows live prices (not a blank page) as a judge opening it first time.
- [ ] Demo video, max 3 minutes (YouTube, Loom, or X) — not made yet
- [x] README with setup steps — done (`README.md`)
- [x] `.env.example` / config template with no real keys — done (`config.example.js`)
- [x] README "How CoinGecko API is used" section — done
- [x] README "How Solana is used" section — done
- [ ] 2–4 screenshots or GIFs in the README — pending (take after Pages deploy)
- [x] CoinGecko attribution wherever prices are shown — done ("Data by CoinGecko")
- [ ] Team names on X for the submission form — @AIBuzz01 (public, confirmed 5 Dec)

## Before the deadline

- [x] Professional display + security upgrade (5 Dec 2026, evening) — step
      indicator, order summary with truncated address + copy + warning,
      token cards with inline SVG marks, quote card with rate / minimum
      received / impact bar / freshness countdown, skeleton + empty states,
      payment-link params with strict validation, BigInt display math,
      stale-quote rule, self-payment guard, CSP meta tag, README Security
      section. Quote math unchanged and re-verified live (see below).
- [x] Composition rebuild (5 Dec 2026, night) — user rejected three polish
      passes; rebuilt from the Wise reference (the converter is the hero:
      amount in, what the recipient gets, rate, fee — one centred column).
      Warm cream + one deep green, no blue/purple gradient. Fixes: hero
      numbers never wrap (clamp + nowrap), BONK price no longer "Rp0"
      (adaptive price precision), footer wordmark at full contrast on a
      dark band, no dead space (single column), steps as one connected
      rail on mobile too, solid-colour token discs + original swap mark.
      Quote math unchanged and re-verified live (see below).
- [x] Claim the free CoinGecko Analyst key — SUBMITTED 13 Dec 2026, 00:09 WIB via tally.so/r/4arjxO with Superteam profile https://superteam.fun/earn/t/loud-indigo-60; access details emailed to the user's second email, complimentary Analyst access ends 31 Dec 2026. Key itself not yet received/known — never paste it into chat or commit it.
- [x] Phase 2: wallet connect (Phantom/Solflare) + Jupiter swap transaction
      + USDC settlement to the merchant wallet. BUILT 6 Dec 2026 — wallet
      connect/disconnect, demo mode (labelled, never sends), review step,
      pay gate (fresh quote + wallet + valid merchant + not self-payment +
      merchant USDC account exists on-chain), USDC direct transfer,
      Jupiter swap with USDC straight to the merchant's USDC account,
      on-chain confirmation + Solscan link on success. CAVEAT: the Jupiter
      swap endpoint is unresponsive from this machine (quote works; swap
      POST hung ~300 s once, 60 s timeout on a bounded retry) — the swap
      path is untested with a real transaction and needs the user to connect
      Phantom and sign once from a browser that can reach Jupiter. No
      further retries without fresh user approval.
- [x] Optional: onchain pool details — BUILT 13 Dec 2026. "On-chain pool"
      panel shows deepest pool name, DEX price, USD reserve, 24h volume for
      the selected token via pro-api.coingecko.com onchain endpoints, ONLY
      when an Analyst key is set in local config.js; without a key it shows
      an honest empty state and checkout runs fully keyless. Quote math
      unchanged. Verified: node --check, verify-quote + verify-pro ALL
      CHECKS PASSED, parseTopPool unit fixture, jsdom no-key render (empty
      state visible, no JS errors). verify-pay could not run: its
      /tmp/phase2 @solana/web3.js dependency is gone from this machine
      (pre-existing, unrelated). Live pool fetch untested until key arrives.
      NOTE: never put the key in the public Pages deployment — config.js on
      a hosted page is visible to every visitor; local use only.
- [ ] Verify the deployed demo end to end from a phone (judges run it from the README).
- [ ] Record the demo video (max 3 min) and upload it.
- [ ] Submit on Superteam Earn before 16 Dec 2026, 06:59 WIB.

## Eligibility notes (from the listing)

- Projects must be built during the hackathon; an existing project may enter
  only with a new, clearly separate feature built from 1 Dec, described in
  the README. This project is new, built from 5 Dec.
- CoinGecko API data must be core to the product — it is (all prices).
- The project must use Solana — phase 1: merchant wallet + Jupiter swap
  quote on Solana mints; phase 2: wallet signing, direct USDC transfer,
  Jupiter swap settlement to the merchant's USDC account, on-chain
  confirmation.
- Never commit API keys. Leaked keys or fabricated results disqualify.
- One project, one track.

## Phase 1 verification (5 Dec 2026, Node, live endpoints)

- CoinGecko simple price (keyless): HTTP 200 for solana, usd-coin, tether, bonk.
- Jupiter lite quote (keyless): HTTP 200 for SOL/USDT/BONK → USDC.
- End-to-end math for IDR 50,000 verified in Node — see the verification
  report (parent agent's run log); numbers are in the final report, not here,
  because live prices move.

## Pro upgrade re-verification (5 Dec 2026, evening, Node, live endpoints)

- Original verification re-run: ALL CHECKS PASSED. IDR 50,000 → 2.720547
  USDC (live); SOL 0.04963, USDT 2.721807, USDC 2.720547, BONK 1,635,179.65;
  all Deep liquidity. Reference 0.1 SOL → 5.484912 USDC.
- New checks (`/tmp/verify-longtail-pro.cjs`): ALL CHECKS PASSED — payment-link
  parsing (11 rejection cases incl. bad address, amount bounds, allowlists,
  duplicates, control chars), self-payment guard, BigInt display math,
  stale-quote rule, minimum received (SOL: out 2.724469 USDC, min received
  2.710847 USDC; USDC: min received = amount, no swap).
- `node --check app.js` passes; all 34 DOM ids referenced in app.js exist in
  index.html; zero `innerHTML` in code; secrets scan clean.
- Headless render smoke test (desktop 1280px + mobile 360px): no JS errors;
  steps, token cards with inline SVG marks, empty + error states, disabled
  Pay button, CSP meta all render; no horizontal overflow at 360px; payment
  link prefill verified (?to&amount&product&token → fields + truncated
  address "EPjF…Dt1v"). Headless has no internet, so the live fetch fails
  there by design and the honest error state is what renders.

## Phase 2 verification (6 Dec 2026, Node + headless render)

- `verify/verify-quote.cjs`, `verify/verify-pro.cjs`, `verify/verify-pay.cjs`:
  ALL CHECKS PASSED. verify-pay covers the 12-case pay-gate matrix, the
  swap-request shape, the ATA derivation against a live fixture
  (3rQv…CBn2 → CK7h…TCtj), direct-transfer construction (TransferChecked,
  exact amount, serialize/deserialize round-trip), versioned-transaction
  deserialization, mocked swap failures (500 / missing field / network
  down — all "No payment was sent"), mocked RPC (ATA exists / missing /
  check error), and confirmation polling. Static checks: zero innerHTML,
  CSP (three hosts), vendored bundle SHA-256 recorded in README.
- Jupiter lite quote re-verified live from the VM: 0.01 SOL → USDC, HTTP 200,
  outAmount 569,819. The swap POST is unresponsive from this VM (see the
  caveat above); the swap code is written against Jupiter's documented API
  and unit-tested with mocks only.
- Headless render (1280px + 360px, real CoinGecko/Jupiter quote data,
  canned RPC, stubbed Phantom that rejects signing, swap stubbed to 500):
  wallet connected + Pay enabled, review panel, demo mode end to end
  (labelled, no signature), USDC rejection error, SOL swap 500 error —
  all five screenshots inspected. Only console errors: the expected
  config.js 404 and the stubbed 500. The 7 original defects stay fixed.
  Remaining nits: "Show full"/"Copy" wrap to two lines in the prefill
  summary; demo Pay label wraps to two lines at 360px; the swap error
  shows Jupiter's raw JSON body (capped at 200 chars).
