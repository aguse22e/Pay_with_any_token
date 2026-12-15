# Pay with Any Token

A Solana Pay checkout for Indonesian merchants: the merchant prices in IDR,
the customer pays with any token they hold (SOL, USDT, USDC, BONK), the app
quotes the live rate and checks liquidity, and the merchant settles in USDC.

Built for the **Long Tail hackathon (Superteam Earn x CoinGecko), Consumer Apps
track**. Deadline: 15 December 2026, 23:59 UTC (16 December 2026, 06:59 WIB).

**Live demo:** https://aguse22e.github.io/Pay_with_any_token/

Demo video (102 seconds): https://youtu.be/PCrf5SeqIDI

Price and market data: **Data by CoinGecko** (see "How CoinGecko API is used"
below).

## Screenshots

Real screenshots of the live demo, captured on 15 December 2026:

![Live IDR quote paying with SOL, merchant receives USDC](docs/screenshots/01-live-quote-sol.png)

*Live quote: Rp50,000 paid in SOL, merchant receives USDC.*

![Paying with BONK, merchant receives USDC](docs/screenshots/02-pay-with-bonk.png)

*Paying with BONK instead; the merchant still settles in USDC.*

![Payment step and price source with CoinGecko attribution](docs/screenshots/03-payment-and-price-source.png)

*Payment step, wallet connect, and the price-source panel (Data by CoinGecko).*

## Status — phase 2 (wallet + swap + settlement)

Working now: everything from phase 1, plus wallet connect (Phantom /
Solflare), a review step, and payment: USDC pays by direct transfer to the
merchant's USDC account; SOL, USDT, and BONK pay by a Jupiter swap whose
USDC output goes straight to the merchant's USDC account. The merchant's
USDC account is checked on-chain before payment. If it does not exist
yet, the payment transaction creates it idempotently in the same
transaction (paid by the payer). Payment links
(`?to=&amount=&currency=&product=&token=`) prefill the checkout and
lock the merchant address. A demo mode (no wallet, no funds) rehearses
the flow.

**Mainnet proof:** the swap payment path has been completed on Solana
mainnet. On 15 December 2026 a real swap payment succeeded and the
merchant received **0.002711 USDC**:
https://solscan.io/tx/fL8uzcF7f5TViNEM6ujQFGsgJNmMAZFFz1gFPVc2ie6vzVgwmz9dJhxPDvEPrEcXhJKkabhLXra3bzm2rAKL9G5

Honest limitations:

- That mainnet payment was a small amount. Use small amounts while
  testing; this is a hackathon app, not yet a product: no receipts
  database, no refunds, no merchant dashboard.
- The demo page has no CoinGecko key (see Setup), so the public demo
  shows the keyless CoinGecko fallback prices, not the keyed API tier.
- Jupiter's free tier rate-limits swap quotes; the app retries with
  backoff and says so instead of failing silently.

## How it works

1. Merchant enters an amount in IDR (or USD). A payment link can prefill
   amount, product, token, and the merchant address.
2. Customer picks the token they hold: SOL, USDT, USDC, or BONK.
3. The app quotes live: how much of that token the customer pays, how
   much USDC the merchant receives, the rate, the route (direct or
   `TOKEN -> USDC via Jupiter`), and a 60-second freshness window.
4. Quote details show the fee estimate and the minimum received after
   slippage (0.5%).
5. Customer connects Phantom or Solflare, reviews the payment, and
   confirms in the wallet. USDC settles by direct transfer; other
   tokens swap through Jupiter with the USDC output sent to the
   merchant. A Solscan link to the transaction is shown afterwards.

## How CoinGecko API is used

- **Price data (keyed):** with a CoinGecko Demo API key in `config.js`
  (see Setup), the app calls the CoinGecko API
  (`api.coingecko.com/api/v3`) for SOL, USDT, USDC, and BONK prices in
  IDR and USD, plus 24h change, using the `x-cg-demo-api-key` header.
  Prices refresh every 60 seconds; the quote shows "Last updated" and a
  freshness countdown.
- **Keyless fallback:** without a key (for example on the public demo
  page, where no key is committed), the app falls back to CoinGecko's
  public price data so quotes still work, and labels the source in the
  "Price source" panel.
- **Attribution:** the app footer and this README credit **Data by
  CoinGecko**.
- CoinGecko prices drive the displayed quote (what the customer pays
  and what the merchant receives); the actual swap route and execution
  come from Jupiter (see below), so the final on-chain amount can
  differ slightly within the stated slippage.

## How Solana is used

- **Wallet connect:** Phantom and Solflare via their injected providers;
  the customer signs the payment transaction in their own wallet. The
  app never holds keys or funds.
- **Settlement in USDC:** the merchant receives USDC (SPL token) at
  their Solana address. The merchant's USDC associated token account is
  checked on-chain before payment and created idempotently in the same
  transaction if missing.
- **Swap routing:** for SOL, USDT, and BONK payments, Jupiter builds the
  swap transaction with the USDC output directed to the merchant's
  account; slippage is capped at 0.5% and the minimum received is shown
  before signing.
- **Direct USDC payment:** paying in USDC is a plain SPL transfer to the
  merchant, no swap needed.
- **Verification:** after payment the app links to the transaction on
  Solscan. Mainnet proof (15 December 2026, merchant received
  0.002711 USDC):
  https://solscan.io/tx/fL8uzcF7f5TViNEM6ujQFGsgJNmMAZFFz1gFPVc2ie6vzVgwmz9dJhxPDvEPrEcXhJKkabhLXra3bzm2rAKL9G5

## Setup

No build step. The app is static HTML/CSS/JS (`index.html`, `app.js`,
`style.css`).

1. Clone the repo:

   ```bash
   git clone https://github.com/aguse22e/Pay_with_any_token.git
   cd Pay_with_any_token
   ```

2. Copy the example environment file and fill in your own CoinGecko
   Demo API key (placeholder only in the repo; never commit a real
   key):

   ```bash
   cp .env.example .env
   # edit .env and set COINGECKO_API_KEY=<your key>
   ```

   `.env` is gitignored.

3. Because this is a static app with no build step, also copy
   `config.example.js` to a local `config.js` and put the same key
   there:

   ```bash
   cp config.example.js config.js
   # edit config.js and set COINGECKO_API_KEY to your key
   ```

   `config.js` is gitignored too, so the key stays on your machine.
   Without a key the app still runs on the keyless CoinGecko fallback
   (see above).

4. Serve the folder over HTTP (wallet extensions need a real origin;
   `file://` will not work for wallet connect):

   ```bash
   python3 -m http.server 8000
   # open http://localhost:8000
   ```

## Notes

- Screenshots above are in `docs/screenshots/` and show the live demo
  with live prices.
- Do not commit `config.js`, `.env`, or any real API key. The repo only
  contains placeholders (`.env.example`, `config.example.js`).

Data by CoinGecko.
