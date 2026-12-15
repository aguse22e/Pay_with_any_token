# Solana Long-Tail Radar

Long-tail Solana tokens and pools from CoinGecko data, each with a transparent risk score you can audit line by line.

Built for the Superteam x CoinGecko Long Tail hackathon, Analytics, Data and Media track.

## What it does

The radar has three views over CoinGecko data:

- **Trending pools**: trending Solana pools from CoinGecko onchain data, with price, 24h change, 24h volume, pool reserve (liquidity), market cap and pool age.
- **New pools**: newly created Solana pools, where thin liquidity and wild first moves are the norm.
- **Ecosystem tokens**: Solana ecosystem tokens by market cap from the CoinGecko markets endpoint.

Every token gets a **risk score from 0 to 100** (higher is riskier) with a band: Lower, Moderate, High or Extreme. You can search, filter by risk band and minimum liquidity, sort by risk, volume, change, liquidity or pool age, keep a watchlist in your browser, and open any token to see the exact metrics behind its score.

## What is new since 1 December 2026

Solana Long-Tail Radar is a new feature built since 1 December 2026 on top of the earlier CoinScope project, a general crypto market dashboard built for a previous hackathon. CoinScope provided the foundation pattern: a vanilla HTML, CSS and JavaScript frontend talking to a small PHP proxy that keeps the API key server-side, with a clearly labelled demo mode when no key is configured.

Everything specific to this entry is new:

- A new data source and integration: CoinGecko API v3, including the onchain trending pools and new pools endpoints for the Solana network and the Solana ecosystem markets endpoint. CoinScope used a different provider and only top market listings.
- A new focus: long-tail Solana tokens and pools instead of the top of the market.
- A new risk scoring model (liquidity depth, turnover, 24h volatility, pool age) with per-token score breakdowns in the UI and the methodology documented below.
- New views (trending pools, new pools, ecosystem tokens), risk band filtering, minimum liquidity filtering, and pool age handling.
- A new design and codebase in this repository. No CoinScope code was copied into the frontend; the proxy pattern was reimplemented for CoinGecko.

## Risk score methodology

The score is a screening aid built only from CoinGecko market data. It is not a safety guarantee and not financial advice. Four components add up to 100:

| Component | Max points | How it works |
| --- | --- | --- |
| Liquidity depth | 40 | Log scale on pool reserve: 0 points at $1M and above, rising to 40 at $1K and below. In the ecosystem view there is no pool reserve, so market cap is the depth proxy and the detail panel says so. |
| Turnover | 20 | 24h volume divided by liquidity. A ratio near 0.3 scores lowest. High turnover (churn or wash activity) and very low turnover (hard to exit) both add points, up to 20 at a ratio of 3 or more. |
| 24h volatility | 25 | Size of the 24h price move in either direction, scaled so a move of 50 percent or more scores the full 25. |
| Pool age | 15 | 15 points for a pool under a day old, fading to 0 at 90 days. Unknown age scores a neutral 8 and is labelled unknown. |

Bands: Lower 0 to 24, Moderate 25 to 49, High 50 to 74, Extreme 75 to 100.

## Demo mode and live mode

The app is honest about which data you are looking at:

- **Demo data**: if no CoinGecko key is configured on the server, or the PHP proxy cannot be reached (for example on static hosting), the app loads a bundled, invented sample snapshot and labels it "Demo data" in the header and banner. The sample payloads copy the real CoinGecko response shapes, so demo mode runs through the same parsing and scoring code as live mode. Add `?demo=1` to the URL to force demo mode, which is handy for recording.
- **Live CoinGecko data**: with a key configured server-side, the header shows "Live CoinGecko data" and the time of the last update.

## Run it locally

Demo mode needs nothing but a static file server:

```bash
cd long-tail-radar
python3 -m http.server 8000
# open http://localhost:8000
```

You will see the labelled demo data, because a static server cannot run the PHP proxy. That is expected.

## Configure live CoinGecko data

Live data needs a PHP host (any shared hosting with PHP and cURL works) and a CoinGecko API key. The key is read only on the server by `api.php` and is never sent to the browser.

1. Copy `.env.example` to `.env` on your server.
2. Put your real key in `.env`:

   ```ini
   COINGECKO_API_KEY=your_key_here
   COINGECKO_API_PLAN=pro
   ```

   Replace `your_key_here` with your own key in the `.env` file only. Never paste a real key into `.env.example`, the README, or any committed file: a leaked key disqualifies a Long Tail entry.
3. `COINGECKO_API_PLAN=pro` is for Analyst and Pro keys (the plan Long Tail participants received), which use the pro host. Use `demo` if you only have a free Demo key.
4. On shared hosting where environment files are awkward, you can instead copy `config.php.example` to `config.php` and put the key there. Both `.env` and `config.php` are gitignored.

Key lookup order in `api.php`: environment variable, then `.env`, then `config.php`. If the live request fails for any reason, the app falls back to the labelled demo data instead of a blank page.

## Project structure

```text
index.html        Page structure and methodology section
styles.css        Light field-instrument theme, responsive layout
app.js            Normalization, risk scoring, filters, watchlist, detail panel
sample-data.js    Bundled demo snapshot in real CoinGecko response shapes
api.php           Server-side CoinGecko proxy, the only place the key is used
.env.example      Key configuration template, placeholder only
config.php.example  Alternative key configuration for shared hosting
```

Stack: HTML, CSS, vanilla JavaScript and PHP. No framework, no build step.

## Screenshots

Demo mode with the labelled sample snapshot:

![Trending pools](screenshots/01-trending-pools.png)

![New pools](screenshots/02-new-pools.png)

![Ecosystem tokens](screenshots/03-ecosystem-tokens.png)

![Risk score detail](screenshots/04-risk-detail.png)

## Data credit

Data provided by [CoinGecko](https://www.coingecko.com/en/api), including onchain pool data. Demo mode uses invented sample data and is labelled as such in the UI.

## License

MIT. See [LICENSE](LICENSE).
