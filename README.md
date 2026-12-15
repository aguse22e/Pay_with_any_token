# Pay with Any Token

A Solana Pay checkout for Indonesian merchants: the merchant prices in IDR,
the customer pays with any token they hold (SOL, USDT, USDC, BONK), the app
quotes the live rate and checks liquidity, and the merchant settles in USDC.

Built for the **Long Tail hackathon (Superteam Earn x CoinGecko), Consumer Apps
track**. Deadline: 15 December 2026, 23:59 UTC (16 December 2026, 06:59 WIB).

## Status — phase 2 (wallet + swap + settlement)

Working now: everything from phase 1, plus wallet connect (Phantom /
Solflare), a review step, and payment: USDC pays by direct transfer to the
merchant's USDC account; SOL, USDT, and BONK pay by a Jupiter swap whose
USDC output goes straight to the merchant's USDC account. The merchant's
USDC account is checked on-chain before payment. If it does not exist
yet, the payment transaction creates it idempotently in the same
transaction, before the Jupiter swap or direct transfer; the payer covers
the one-time rent (about 0.000754475 SOL at current rent, fetched live and shown in the
review) plus the network fee. If the account check itself fails, a real
payment stays blocked with a clear explanation. A clearly
labelled demo mode walks the whole flow without a wallet and never sends
a real transaction. **A payment is only ever shown as done after an
on-chain confirmation; demo mode never shows a signature or a Solscan
link, because there is none.**

**Live-verification finding, 6 Dec 2026:** the Jupiter *quote* endpoint
works from this machine (HTTP 200, live), but the Jupiter *swap* endpoint
(`POST lite-api.jup.ag/swap/v1/swap`) is unresponsive from this machine —
it hung ~300 s once and hit a 60 s timeout on a bounded retry. The swap
code is written against Jupiter's documented API and unit-tested with
mocked responses, but the swap path is **untested with a real transaction**
and needs the user to connect Phantom and sign once, from a browser that
can reach Jupiter. The quote, the direct USDC transfer, the demo walk-through,
and every pay guard are verified (see `verify/`).

## How it works

1. Merchant enters a product name, an amount in IDR, and their Solana wallet
   address (validated as base58, 32–44 characters; not validated on-chain yet).
   The order summary shows the product, the amount, and the merchant address
   truncated (full address on tap, with a copy button) plus a warning to
   double-check the address before paying.
2. Customer picks a payment token: SOL, USDT, USDC, or BONK. The checkout
   follows four steps — 1 Amount, 2 Choose token, 3 Review, 4 Pay.
3. The app fetches live prices from CoinGecko and computes the exact token
   amount for the IDR price, plus the USDC the merchant would receive.
4. For non-USDC tokens it fetches a live swap quote from Jupiter lite and
   shows the quoted USDC out-amount, the minimum received at 0.5% slippage
   (from Jupiter's `otherAmountThreshold`), and the price impact with a
   visual bar.
5. A liquidity verdict is shown in plain language:
   - price impact under 0.5% → Deep liquidity
   - under 2% → OK liquidity
   - 2% or more → Thin liquidity (with a warning to consider a smaller amount)
   - USDC payment → No swap needed (paid directly, zero impact)

Prices refresh every 60 seconds (with a countdown). A quote older than 60
seconds is marked stale, and payment stays disabled on a stale quote. If an
API fails, the app shows a clear error state and no prices — it never
displays fake or placeholder prices as if they were real.

## Payment links

A merchant can share a pre-filled checkout link:

```
https://<host>/?to=<merchant wallet>&amount=50000&currency=IDR&product=Kopi%20Susu&token=SOL
```

Parameters are strictly validated: `to` must be a valid Solana address,
`amount` a positive number up to 1,000,000,000,000, `currency` IDR or USD
(USD is converted to IDR at the live USDC rate), `product` at most 100
characters with control characters stripped, `token` one of SOL, USDT, USDC,
BONK. A malformed link is rejected with a clear error and nothing is
applied; link content is never executed or rendered as HTML.

## How CoinGecko API is used

- `GET /api/v3/simple/price?ids=solana,usd-coin,tether,bonk&vs_currencies=idr,usd`
  — live IDR and USD prices for the four payment tokens. This endpoint works
  without an API key, so the demo runs fully keyless.
- CoinGecko onchain endpoints (`GET /api/v3/onchain/networks/solana/tokens/{mint}/pools`
  on `pro-api.coingecko.com`, header `x-cg-pro-api-key`) power the optional
  "On-chain pool" panel: for the selected token it shows the deepest pool's
  name, DEX price, USD reserve (liquidity), and 24h volume. This needs an
  Analyst key in `config.js`. Without a key the panel shows an honest empty
  state and the checkout runs fully keyless; the quote engine never depends
  on pool data, and a failed pool fetch never blocks payment.
- "Data by CoinGecko" attribution is shown wherever prices appear.

## How Solana is used

- The merchant's Solana wallet address is collected and validated, and the
  Jupiter quote prices the token → USDC swap that settlement uses. Quotes
  are for Solana token mints (SOL, USDT, USDC, BONK).
- Phase 2: the customer connects Phantom or Solflare (or uses demo mode).
  The app checks the merchant's USDC associated token account on mainnet
  (`api.mainnet-beta.solana.com`, public RPC, read-only). For USDC it builds
  a direct SPL transfer (TransferChecked) of the exact quoted amount. For
  SOL, USDT, and BONK it asks Jupiter to build the swap transaction with
  `destinationTokenAccount` set to the merchant's USDC account, so the USDC
  lands with the merchant directly. The wallet signs and sends in the
  user's own browser; the app waits for on-chain confirmation, then shows
  the signature with a Solscan link. Every failure — Jupiter unreachable,
  wallet rejection, on-chain failure, confirmation timeout — is reported
  with "No payment was sent" (or "check the signature on Solscan") and
  never shown as a success.

## Run it

Static files only — no build step, no dependencies.

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy the folder as-is to GitHub Pages.

Optional: copy `config.example.js` to `config.js` and add a CoinGecko API key
to raise rate limits and enable the on-chain pool panel (Analyst key).
`config.js` is gitignored — never commit it, and never paste a key into chat.
Note: a key placed in `config.js` is visible to anyone who loads your hosted
page, so only add it to a local copy, never to the public demo deployment.

## Files

- `index.html` — one-screen checkout (merchant panel + customer panel),
  step indicator, order summary, payment-link support, Content-Security-Policy
- `app.js` — quote engine: CoinGecko prices, Jupiter quotes, liquidity verdicts,
  payment-link validation, stale-quote rules, self-payment guard; phase 2:
  wallet connect, merchant USDC-account check, swap/direct-transfer payment,
  on-chain confirmation, demo mode
- `styles.css` — styling (light-editorial ledger direction, 5 Dec 2026: paper
  white, one ink, ruled ledger lines, serif figures; mobile-first, no
  external assets)
- `vendor/solana-web3.iife.min.js` — vendored @solana/web3.js 1.98.4 UMD
  bundle (463,860 bytes), so the page needs no third-party script host.
  SHA-256: `09cdbea951b2ed0e11bcbe3aeb1ee9f035f9fb51ed212aca645475ae82688cc3`
- `verify/` — `verify-quote.cjs`, `verify-pro.cjs`, `verify-pay.cjs`
  (run with `node verify/<name>.cjs`; all must print ALL CHECKS PASSED)
- `config.example.js` — optional API key template (copy to `config.js`)
- `.gitignore` — excludes `config.js`
- `README.md` — this file
- `SUBMISSION_CHECKLIST.md` — hackathon submission tracking

## Security

What this app never does:

- **Never asks for a seed phrase, private key, or wallet password.** The
  wallet is connected through the wallet's own signing flow — the app never
  sees or stores a key. The app only ever asks the wallet to sign a
  transaction the user reviewed on this page first.
- **Never stores keys or personal data.** The optional CoinGecko key lives
  only in `config.js`, which is gitignored and never committed. No data is
  saved in the browser beyond the page's own running state.
- **Never sends data anywhere except** `api.coingecko.com` (prices),
  `pro-api.coingecko.com` (optional on-chain pool panel, only when an
  Analyst key is configured locally),
  `lite-api.jup.ag` (swap quotes and swap transactions), and
  `api.mainnet-beta.solana.com` (public RPC: merchant-account checks,
  blockhash, confirmation — read-only unless the wallet sends a
  transaction). A Content-Security-Policy meta tag enforces this: scripts
  and styles load only from the app itself (including the vendored
  Solana bundle), connections only to those three API hosts, images only
  as inline SVG (`data:`). No trackers, no analytics, no third-party fonts
  or images.
- **Never shows a payment as done without an on-chain confirmation.**
  Demo mode never shows a signature or a Solscan link, because no
  transaction exists. Every failure path says plainly that no payment was
  sent.
- **Never renders user-supplied content as HTML.** Product names, wallet
  addresses, amounts, and payment-link parameters are rendered with
  `textContent` only. The code contains no `innerHTML` use at all.
- **Never executes payment-link content.** URL parameters are parsed and
  strictly validated (address format, amount bounds, currency and token
  allowlists, product length and control characters); a malformed link is
  rejected with a clear error.

How quotes are validated:

- Amounts are computed from live CoinGecko prices; the Jupiter swap quote
  must agree with the CoinGecko-derived USDC amount (the verification script
  checks within 2% for every token). On any API failure the app shows an
  error and no prices — never a stale or invented number.
- Amount math is audited for float rounding: the IDR→token division runs in
  double precision (amounts are capped at 1e12 IDR, prices are at most ~1e6,
  so results stay far inside exact-integer range); token amounts are
  converted to integer base units with `Math.round` (exact for integers up
  to 2^53); Jupiter's integer `outAmount` and `otherAmountThreshold` are
  rendered with a BigInt helper (`baseUnitsToDecimalString`), so the
  displayed minimum-received figure has zero float error. Slippage is fixed
  at 0.5% and the minimum received is shown before any payment.
- Quotes older than 60 seconds are marked stale and payment stays disabled
  on a stale quote. The merchant address is shown truncated with a
  full-address view and copy button, and the app warns to double-check it
  before paying. A self-payment guard (`isSelfPayment`) blocks the merchant
  paying themselves and is ready for phase 2.

What a user should verify before paying (phase 2):

1. The merchant address shown in the order summary matches the merchant's
   real wallet — compare the full address, not just the first and last
   characters.
2. The token amount, the USDC the merchant receives, and the minimum
   received all match what was agreed, and the quote is marked Fresh.
3. The wallet prompt shows the same merchant address and USDC amount as
   this page before signing — never sign a transaction whose details differ.
4. After paying, check the signature on Solscan (the link on the result
   screen) before treating the payment as settled.
