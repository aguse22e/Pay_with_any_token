/* Pay with Any Token — Long Tail (Consumer Apps) phase 2: wallet + swap.
 * Keyless by design: CoinGecko simple price (no key) + Jupiter lite quote (no key).
 * Phase 2 adds: wallet connect (Phantom/Solflare), Jupiter swap transaction
 * (USDC output routed straight to the merchant's USDC account), direct USDC
 * transfer when no swap is needed, and a clearly labelled demo mode that
 * never sends a real transaction. No payment is ever shown as done without
 * an on-chain confirmation. Pure helpers are exported for Node verification
 * (module.exports guard at the end).
 */
'use strict';

var CG_SIMPLE_PRICE = 'https://api.coingecko.com/api/v3/simple/price';
var CG_ONCHAIN_POOLS = 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/';
var JUPITER_QUOTE = 'https://lite-api.jup.ag/swap/v1/quote';
var JUPITER_SWAP = 'https://lite-api.jup.ag/swap/v1/swap';
/* Public keyless Solana RPC endpoints, tried in order. The Solana
 * Foundation endpoint refuses browser-origin requests (HTTP 403), so it
 * is last; the others are public endpoints that accept browser reads.
 * No API keys anywhere in this list. */
var SOLANA_RPCS = [
  'https://solana-rpc.publicnode.com',
  'https://public-solana-mainnet.rpcnode.dev',
  'https://public.rpc.solanavibestation.com',
  'https://rpc.magicblock.app/mainnet',
  'https://api.mainnet-beta.solana.com'
];
var SOLANA_RPC = SOLANA_RPCS[0];
var SOLSCAN_TX = 'https://solscan.io/tx/';
var TOKEN_PROGRAM_ID_STR = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
var ATA_PROGRAM_ID_STR = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
var SYSTEM_PROGRAM_ID_STR = '11111111111111111111111111111111';
var COMPUTE_BUDGET_PROGRAM_ID_STR = 'ComputeBudget111111111111111111111111111111';
var TOKEN_ACCOUNT_BYTES = 165;
/* Rent-exempt minimum for a 165-byte token account. Fallback display/balance
 * figure only; the live value is fetched with
 * getMinimumBalanceForRentExemption when the merchant has no USDC account. */
var FALLBACK_ATA_RENT_LAMPORTS = 2039280;
/* Conservative base + priority fee buffer checked against the payer SOL
 * balance before the wallet prompt. The wallet shows the actual fee. */
var ESTIMATED_FEE_LAMPORTS = 100000;
var SWAP_TIMEOUT_MS = 60000; // Jupiter swap build: 60 s bound, never endless.
var RPC_TIMEOUT_MS = 30000;
var USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
var USDC_DECIMALS = 6;
var SLIPPAGE_BPS = 50; // 0.5%
var REFRESH_SECONDS = 60;

var TOKENS = [
  { symbol: 'SOL',  id: 'solana',   mint: 'So11111111111111111111111111111111111111112', decimals: 9 },
  { symbol: 'USDT', id: 'tether',   mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', decimals: 6 },
  { symbol: 'USDC', id: 'usd-coin', mint: USDC_MINT,                                       decimals: 6 },
  { symbol: 'BONK', id: 'bonk',     mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', decimals: 5 }
];

function findToken(symbol) {
  for (var i = 0; i < TOKENS.length; i++) {
    if (TOKENS[i].symbol === symbol) return TOKENS[i];
  }
  return null;
}

/* ---------- pure helpers (no DOM, no network) ---------- */

/* IDR amount -> USDC amount and exact token amount, from live CoinGecko prices.
 * prices: { SOL: {idr, usd}, USDT: {...}, USDC: {...}, BONK: {...} }
 * Returns null when a price is missing (never invent a price). */
function computeQuote(amountIdr, token, prices) {
  if (!amountIdr || amountIdr <= 0 || !token || !prices) return null;
  var price = prices[token.symbol];
  var usdcPrice = prices.USDC;
  if (!price || !usdcPrice || typeof price.idr !== 'number' || typeof usdcPrice.idr !== 'number') return null;
  if (price.idr <= 0 || usdcPrice.idr <= 0) return null;
  var usdcAmount = amountIdr / usdcPrice.idr;
  var tokenAmount = amountIdr / price.idr;
  var amountBaseUnits = Math.round(tokenAmount * Math.pow(10, token.decimals));
  if (amountBaseUnits <= 0) return null;
  return { usdcAmount: usdcAmount, tokenAmount: tokenAmount, amountBaseUnits: amountBaseUnits };
}

/* Plain-language liquidity verdict from Jupiter priceImpactPct.
 * Thresholds: <0.5% deep, <2% OK, otherwise thin. null = no swap (USDC). */
function liquidityVerdict(priceImpactPct) {
  if (priceImpactPct === null || priceImpactPct === undefined) {
    return { level: 'direct', label: 'No swap needed', text: 'You pay USDC directly, so there is no swap and no price impact.' };
  }
  var pct = Number(priceImpactPct);
  if (isNaN(pct)) {
    return { level: 'unknown', label: 'Unknown', text: 'The swap quote did not return a price impact, so liquidity cannot be judged.' };
  }
  if (pct < 0.5) {
    return { level: 'deep', label: 'Deep liquidity', text: 'Plenty of liquidity — the quoted amount is very close to the market rate.' };
  }
  if (pct < 2) {
    return { level: 'ok', label: 'OK liquidity', text: 'Liquidity is fine for this size, with a small price impact.' };
  }
  return { level: 'thin', label: 'Thin liquidity', text: 'Liquidity is thin for this size — the received amount may move. Consider a smaller amount.' };
}

function isValidSolanaAddress(addr) {
  return typeof addr === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim());
}

/* ---------- payment-link parsing (pure, strict) ----------
 * Accepts: ?to=<Solana address>&amount=<number>&currency=IDR|USD
 *          &product=<text>&token=SOL|USDT|USDC|BONK
 * Rules: address must be a valid base58 Solana address; amount a positive
 * number, at most 1e12; currency from the allowlist (default IDR); product
 * at most 100 chars with control characters stripped; token from the
 * allowlist (default SOL). Anything malformed is rejected with a reason —
 * param content is never executed or rendered as HTML. */
var PAYMENT_LINK_MAX_AMOUNT = 1e12;
var PAYMENT_LINK_CURRENCIES = ['IDR', 'USD'];
var PAYMENT_LINK_TOKENS = ['SOL', 'USDT', 'USDC', 'BONK'];

function stripControlChars(s) {
  return String(s).replace(/[\u0000-\u001F\u007F]/g, '');
}

function parsePaymentLink(search) {
  var errors = [];
  var params = { to: null, amount: null, currency: 'IDR', product: '', token: 'SOL' };
  if (typeof search !== 'string' || !search) return { ok: true, empty: true, params: params, errors: errors };
  var query = search.charAt(0) === '?' ? search.slice(1) : search;
  if (!query) return { ok: true, empty: true, params: params, errors: errors };
  var parts = query.split('&');
  var seen = {};
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].split('=');
    if (kv.length !== 2 || !kv[0]) { errors.push('Malformed parameter: "' + stripControlChars(parts[i]).slice(0, 40) + '"'); continue; }
    var key = decodeURIComponent(kv[0]);
    var value = '';
    try { value = decodeURIComponent(kv[1].replace(/\+/g, ' ')); } catch (e) { errors.push('Parameter "' + key + '" could not be decoded.'); continue; }
    if (seen[key]) { errors.push('Duplicate parameter: "' + key + '".'); continue; }
    seen[key] = true;
    if (key === 'to') {
      if (!isValidSolanaAddress(value)) errors.push('"to" is not a valid Solana wallet address.');
      else params.to = value.trim();
    } else if (key === 'amount') {
      var n = Number(value);
      if (!isFinite(n) || n <= 0) errors.push('"amount" must be a number greater than 0.');
      else if (n > PAYMENT_LINK_MAX_AMOUNT) errors.push('"amount" is too large (maximum 1,000,000,000,000).');
      else params.amount = n;
    } else if (key === 'currency') {
      var cur = value.toUpperCase();
      if (PAYMENT_LINK_CURRENCIES.indexOf(cur) === -1) errors.push('"currency" must be IDR or USD.');
      else params.currency = cur;
    } else if (key === 'product') {
      params.product = stripControlChars(value).slice(0, 100);
    } else if (key === 'v') {
      // Cache-busting version marker only; never a payment instruction.
      continue;
    } else if (key === 'token') {
      var sym = value.toUpperCase();
      if (PAYMENT_LINK_TOKENS.indexOf(sym) === -1) errors.push('"token" must be SOL, USDT, USDC or BONK.');
      else params.token = sym;
    } else {
      errors.push('Unknown parameter: "' + stripControlChars(key).slice(0, 40) + '".');
    }
  }
  return { ok: errors.length === 0, empty: false, params: params, errors: errors };
}

/* Self-payment guard (phase 2): the merchant must never be the payer.
 * Pure and exported so phase 2 can call it before building a transaction. */
function isSelfPayment(merchantAddr, payerAddr) {
  if (typeof merchantAddr !== 'string' || typeof payerAddr !== 'string') return false;
  var a = merchantAddr.trim();
  var b = payerAddr.trim();
  if (!a || !b) return false;
  return a === b;
}

/* Exact decimal rendering of integer base units, without float error.
 * baseUnits may be a Number (safe integer) or a BigInt; decimals is the
 * token's decimal count. Returns e.g. baseUnitsToDecimalString(2720621, 6)
 * === "2.720621". Pure, exported for verification. */
function baseUnitsToDecimalString(baseUnits, decimals) {
  var big;
  try {
    big = typeof baseUnits === 'bigint' ? baseUnits : BigInt(baseUnits);
  } catch (e) { return '—'; }
  if (big < 0n) return '—';
  var d = Math.max(0, Math.floor(decimals || 0));
  var s = big.toString();
  if (d === 0) return s;
  while (s.length <= d) s = '0' + s;
  var intPart = s.slice(0, s.length - d);
  var fracPart = s.slice(s.length - d).replace(/0+$/, '');
  return fracPart ? intPart + '.' + fracPart : intPart;
}

function formatTokenAmount(n) {
  if (!isFinite(n) || n <= 0) return '—';
  return n.toLocaleString('en-US', { maximumSignificantDigits: 8 });
}

function formatUsd(n) {
  if (!isFinite(n) || n < 0) return '—';
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatIdr(n) {
  if (!isFinite(n) || n < 0) return '—';
  return 'Rp' + Math.round(n).toLocaleString('en-US');
}

/* Per-unit price in IDR with adaptive precision: whole rupiah for large
 * prices, two decimals above Rp1, and enough significant digits below Rp1
 * so a tiny real price (e.g. 1 BONK ≈ Rp0.03) never renders as "Rp0".
 * Display only — quote math still uses the raw numbers. */
function formatPriceIdr(n) {
  if (!isFinite(n) || n < 0) return '—';
  if (n >= 1000) return 'Rp' + Math.round(n).toLocaleString('en-US');
  if (n >= 1) return 'Rp' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n > 0) return 'Rp' + n.toLocaleString('en-US', { maximumSignificantDigits: 4 });
  return 'Rp0';
}

/* Per-unit price in USD with adaptive precision, same idea as above. */
function formatPriceUsd(n) {
  if (!isFinite(n) || n < 0) return '—';
  if (n >= 1) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 0.01) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  if (n > 0) return '$' + n.toLocaleString('en-US', { maximumSignificantDigits: 3 });
  return '$0';
}

/* ---------- network ---------- */

function coingeckoApiKey() {
  try {
    var cfg = (typeof window !== 'undefined' && window.LONGTAIL_CONFIG) || null;
    if (cfg && cfg.COINGECKO_API_KEY) return cfg.COINGECKO_API_KEY;
  } catch (e) { /* keyless mode */ }
  return null;
}

function coingeckoHeaders() {
  var headers = {};
  var key = coingeckoApiKey();
  if (key) headers['x-cg-demo-api-key'] = key;
  return headers;
}

/* On-chain pool details (CoinGecko onchain endpoints) need an Analyst key.
 * Pure parser: pick the pool with the largest USD reserve from the API
 * response; return null when nothing usable is present (never invent). */
function parseTopPool(data) {
  if (!data || !Array.isArray(data.data)) return null;
  var best = null;
  for (var i = 0; i < data.data.length; i++) {
    var a = data.data[i] && data.data[i].attributes;
    if (!a) continue;
    var reserve = parseFloat(a.reserve_in_usd);
    if (!isFinite(reserve)) continue;
    if (!best || reserve > best.reserveUsd) {
      var vol = a.volume_usd && parseFloat(a.volume_usd.h24);
      best = {
        name: (typeof a.name === 'string' && a.name) ? a.name : 'Unnamed pool',
        priceUsd: parseFloat(a.base_token_price_usd),
        reserveUsd: reserve,
        volume24hUsd: isFinite(vol) ? vol : null
      };
    }
  }
  return best;
}

/* Fetch pool details for a token mint. Returns null without a key —
 * the caller shows the honest empty state and nothing else changes. */
async function fetchPoolDetails(token, fetchImpl) {
  var key = coingeckoApiKey();
  if (!key || !token) return null;
  var doFetch = fetchImpl || fetch;
  var url = CG_ONCHAIN_POOLS + encodeURIComponent(token.mint) + '/pools?page=1';
  var res = await doFetch(url, { headers: { 'x-cg-pro-api-key': key } });
  if (!res.ok) throw new Error('CoinGecko onchain returned HTTP ' + res.status);
  return parseTopPool(await res.json());
}

async function fetchPrices() {
  var ids = TOKENS.map(function (t) { return t.id; }).join(',');
  var url = CG_SIMPLE_PRICE + '?ids=' + encodeURIComponent(ids) + '&vs_currencies=idr,usd&include_24hr_change=true';
  var res = await fetch(url, { headers: coingeckoHeaders() });
  if (!res.ok) throw new Error('CoinGecko returned HTTP ' + res.status);
  var data = await res.json();
  var out = {};
  for (var i = 0; i < TOKENS.length; i++) {
    var row = data[TOKENS[i].id];
    if (!row || typeof row.idr !== 'number') throw new Error('CoinGecko: no IDR price for ' + TOKENS[i].symbol);
    out[TOKENS[i].symbol] = {
      idr: row.idr, usd: row.usd,
      // 24h change in percent; null when the field is missing — the UI
      // shows nothing rather than inventing a value.
      change24h: (typeof row.usd_24h_change === 'number' ? row.usd_24h_change : null)
    };
  }
  return out;
}

async function fetchJupiterQuote(inputMint, amountBaseUnits) {
  var url = JUPITER_QUOTE + '?inputMint=' + encodeURIComponent(inputMint) +
    '&outputMint=' + encodeURIComponent(USDC_MINT) +
    '&amount=' + encodeURIComponent(String(amountBaseUnits)) +
    '&slippageBps=' + SLIPPAGE_BPS;
  var res = await fetch(url);
  if (!res.ok) throw new Error('Jupiter returned HTTP ' + res.status);
  var data = await res.json();
  if (data.outAmount === undefined || data.priceImpactPct === undefined) {
    throw new Error('Jupiter: unexpected quote response');
  }
  return {
    outAmount: Number(data.outAmount),
    priceImpactPct: Number(data.priceImpactPct),
    // Minimum the customer receives at the quoted slippage (0.5%).
    // otherAmountThreshold is in USDC base units (6 decimals).
    minReceivedBaseUnits: (data.otherAmountThreshold === undefined || data.otherAmountThreshold === null)
      ? null : Number(data.otherAmountThreshold),
    // Full response, kept verbatim for the phase 2 swap call.
    rawQuoteResponse: data
  };
}

/* Full quote: CoinGecko math + Jupiter swap quote (skipped for USDC).
 * On a Jupiter failure returns jupiterOk:false with CoinGecko-only numbers,
 * so the UI can say so honestly instead of showing a fake quote. */
async function getQuote(amountIdr, token, prices) {
  var base = computeQuote(amountIdr, token, prices);
  if (!base) throw new Error('Missing price data');
  if (token.symbol === 'USDC') {
    return {
      usdcAmount: base.usdcAmount, tokenAmount: base.tokenAmount,
      amountBaseUnits: base.amountBaseUnits,
      outUsdc: base.usdcAmount, outAmountBaseUnits: base.amountBaseUnits,
      priceImpactPct: null, swapNeeded: false, jupiterOk: true,
      minReceivedBaseUnits: base.amountBaseUnits,
      minReceivedUsdc: base.usdcAmount
    };
  }
  try {
    var q = await fetchJupiterQuote(token.mint, base.amountBaseUnits);
    return {
      usdcAmount: base.usdcAmount, tokenAmount: base.tokenAmount,
      amountBaseUnits: base.amountBaseUnits,
      outUsdc: q.outAmount / Math.pow(10, USDC_DECIMALS),
      outAmountBaseUnits: q.outAmount,
      priceImpactPct: q.priceImpactPct, swapNeeded: true, jupiterOk: true,
      minReceivedBaseUnits: q.minReceivedBaseUnits,
      minReceivedUsdc: (q.minReceivedBaseUnits === null || q.minReceivedBaseUnits === undefined)
        ? null : q.minReceivedBaseUnits / Math.pow(10, USDC_DECIMALS),
      // Raw Jupiter quote response, kept so phase 2 can hand the exact
      // same quote to the swap endpoint (the swap call needs it verbatim).
      quoteResponse: q.rawQuoteResponse || null
    };
  } catch (e) {
    return {
      usdcAmount: base.usdcAmount, tokenAmount: base.tokenAmount,
      amountBaseUnits: base.amountBaseUnits,
      outUsdc: null, outAmountBaseUnits: null,
      priceImpactPct: null, swapNeeded: true, jupiterOk: false,
      jupiterError: String((e && e.message) || e),
      minReceivedBaseUnits: null, minReceivedUsdc: null
    };
  }
}

/* ---------- phase 2: wallet, swap, settlement (pure + network) ---------- */

/* Solana web3 library: the vendored UMD bundle in the browser
 * (window.solanaWeb3), the npm package in Node (verification only). */
function getWeb3() {
  if (typeof window !== 'undefined' && window.solanaWeb3) return window.solanaWeb3;
  if (typeof globalThis !== 'undefined' && globalThis.solanaWeb3) return globalThis.solanaWeb3;
  if (typeof require === 'function') {
    try { return require('@solana/web3.js'); } catch (e1) {
      try { return require('/tmp/phase2/node_modules/@solana/web3.js'); } catch (e2) { return null; }
    }
  }
  return null;
}

function timeoutSignal(ms) {
  try {
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
  } catch (e) { /* no timeout support in this browser */ }
  return undefined;
}

function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  var bin = atob(b64);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  var bin = '';
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/* Associated token account address for (owner, mint), derived from the
 * standard seeds. Pure given the library; throws on an invalid address. */
function deriveAtaAddress(ownerStr, mintStr) {
  var web3 = getWeb3();
  if (!web3) throw new Error('Solana library is not loaded.');
  var owner = new web3.PublicKey(ownerStr);
  var mint = new web3.PublicKey(mintStr);
  var tokenProgram = new web3.PublicKey(TOKEN_PROGRAM_ID_STR);
  var ataProgram = new web3.PublicKey(ATA_PROGRAM_ID_STR);
  var found = web3.PublicKey.findProgramAddressSync(
    [owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()], ataProgram);
  return found[0].toBase58();
}

/* Exact JSON body for the Jupiter swap endpoint. Pure — the request is
 * built here so its shape can be verified without touching the network. */
function buildSwapRequest(quoteResponse, userPublicKey, destinationTokenAccount) {
  if (!quoteResponse || typeof quoteResponse !== 'object') throw new Error('No quote to swap — refresh the quote first.');
  if (!isValidSolanaAddress(userPublicKey)) throw new Error('Wallet address is not valid.');
  if (!isValidSolanaAddress(destinationTokenAccount)) throw new Error('Merchant USDC account is not valid.');
  return {
    quoteResponse: quoteResponse,
    userPublicKey: userPublicKey,
    destinationTokenAccount: destinationTokenAccount,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: 'auto'
  };
}

/* Ask Jupiter to build the swap transaction (unsigned, base64). Bounded at
 * 60 s. Every failure path says plainly that no payment was sent — this
 * function never returns a fake transaction. fetchImpl is injectable for
 * tests; the browser uses the global fetch. */
async function fetchSwapTransaction(quoteResponse, userPublicKey, destinationTokenAccount, fetchImpl) {
  var body = buildSwapRequest(quoteResponse, userPublicKey, destinationTokenAccount);
  var doFetch = fetchImpl || fetch;
  var res;
  try {
    res = await doFetch(JUPITER_SWAP, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: timeoutSignal(SWAP_TIMEOUT_MS)
    });
  } catch (e) {
    throw new Error('Jupiter could not be reached to build the swap transaction (' + ((e && e.message) || e) + '). No payment was sent.');
  }
  if (!res.ok) {
    var detail = '';
    try { detail = (await res.text()).slice(0, 200); } catch (e) { /* ignore */ }
    throw new Error('Jupiter could not build the swap transaction (HTTP ' + res.status + (detail ? ': ' + detail : '') + '). No payment was sent.');
  }
  var data = await res.json();
  if (!data || typeof data.swapTransaction !== 'string' || !data.swapTransaction) {
    throw new Error('Jupiter returned an unexpected swap response. No payment was sent.');
  }
  return data.swapTransaction;
}

/* Turn Jupiter's base64 swap transaction into a signable object. Throws —
 * never returns a partial transaction — on bad input. */
function deserializeSwapTransaction(base64Tx) {
  var web3 = getWeb3();
  if (!web3) throw new Error('Solana library is not loaded.');
  var bytes;
  try {
    bytes = base64ToBytes(base64Tx);
  } catch (e) {
    throw new Error('Swap transaction is not valid base64. No payment was sent.');
  }
  try {
    return web3.VersionedTransaction.deserialize(bytes);
  } catch (e) {
    throw new Error('Swap transaction could not be read. No payment was sent.');
  }
}

/* One JSON-RPC call to a public Solana endpoint (read-only unless the
 * caller sends a transaction). Endpoints are tried in order; an HTTP
 * refusal (403/429), a network failure, or a JSON-RPC error moves on to
 * the next endpoint, and the endpoint that answers moves to the front
 * for the next call. Each attempt is bounded at 10 s. */
async function rpcCall(method, params, fetchImpl) {
  var doFetch = fetchImpl || fetch;
  var lastError = null;
  for (var i = 0; i < SOLANA_RPCS.length; i++) {
    var endpoint = SOLANA_RPCS[i];
    try {
      var res = await doFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params }),
        signal: timeoutSignal(10000)
      });
      if (!res.ok) throw new Error('Solana network returned HTTP ' + res.status);
      var data = await res.json();
      if (data.error) throw new Error('Solana network error: ' + (data.error.message || JSON.stringify(data.error)));
      if (i > 0) { SOLANA_RPCS.splice(i, 1); SOLANA_RPCS.unshift(endpoint); SOLANA_RPC = endpoint; }
      return data.result;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error('Solana network unreachable');
}

/* Does the merchant's USDC account exist on mainnet? Returns
 * { ata, exists: true|false|null, error, rentLamports }. exists === null means the check
 * itself failed (network), which is different from "account missing". */
function formatSolLamports(lamports) {
  if (lamports === null || typeof lamports === 'undefined') return formatSolLamports(FALLBACK_ATA_RENT_LAMPORTS);
  var value = Number(lamports);
  if (!isFinite(value)) value = FALLBACK_ATA_RENT_LAMPORTS;
  var text = (value / 1000000000).toFixed(9);
  while (text.length > 1 && text.charAt(text.length - 1) === '0') text = text.slice(0, -1);
  if (text.charAt(text.length - 1) === '.') text = text.slice(0, -1);
  return text;
}
function formatBaseUnits(amountBaseUnits, decimals) {
  var digits = String(amountBaseUnits);
  while (digits.length <= decimals) digits = '0' + digits;
  var whole = decimals ? digits.slice(0, digits.length - decimals) : digits;
  var fraction = decimals ? digits.slice(digits.length - decimals) : '';
  while (fraction.length && fraction.charAt(fraction.length - 1) === '0') fraction = fraction.slice(0, -1);
  return fraction ? whole + '.' + fraction : whole;
}
function decimalStringLess(a, b) {
  var left = String(a);
  var right = String(b);
  while (left.length > 1 && left.charAt(0) === '0') left = left.slice(1);
  while (right.length > 1 && right.charAt(0) === '0') right = right.slice(1);
  if (left.length !== right.length) return left.length < right.length;
  return left < right;
}
/* CreateIdempotent (data [1]) for the merchant USDC associated token
 * account. Jupiter documents destinationTokenAccount as an account that is
 * assumed to already be initialized, so when it is missing we create it in
 * the same transaction, before the swap/transfer. The payer is the funder
 * and pays the one-time rent; idempotent creation charges no rent and does
 * not fail if the account appeared meanwhile with the correct owner/mint.
 * Account order per the SPL associated-token-account program: funder,
 * associated token account, owner, mint, system program, token program. */
function createMerchantAtaInstruction(payerAddress, merchantAddress, merchantAta) {
  var web3 = getWeb3();
  return new web3.TransactionInstruction({
    programId: new web3.PublicKey(ATA_PROGRAM_ID_STR),
    keys: [
      { pubkey: new web3.PublicKey(payerAddress), isSigner: true, isWritable: true },
      { pubkey: new web3.PublicKey(merchantAta), isSigner: false, isWritable: true },
      { pubkey: new web3.PublicKey(merchantAddress), isSigner: false, isWritable: false },
      { pubkey: new web3.PublicKey(USDC_MINT), isSigner: false, isWritable: false },
      { pubkey: new web3.PublicKey(SYSTEM_PROGRAM_ID_STR), isSigner: false, isWritable: false },
      { pubkey: new web3.PublicKey(TOKEN_PROGRAM_ID_STR), isSigner: false, isWritable: false }
    ],
    data: new Uint8Array([1])
  });
}
function instructionCreatesAta(ix, ata) {
  return !!(ix && ix.programId && ix.programId.toBase58() === ATA_PROGRAM_ID_STR &&
    ix.keys && ix.keys.length > 1 && ix.keys[1].pubkey.toBase58() === ata &&
    ix.data && (ix.data[0] === 0 || ix.data[0] === 1));
}
function bumpComputeUnitLimit(instructions, extraUnits) {
  for (var i = 0; i < instructions.length; i++) {
    var ix = instructions[i];
    if (ix.programId && ix.programId.toBase58() === COMPUTE_BUDGET_PROGRAM_ID_STR && ix.data && ix.data.length >= 5 && ix.data[0] === 2) {
      var current = (ix.data[1] | (ix.data[2] << 8) | (ix.data[3] << 16) | (ix.data[4] << 24)) >>> 0;
      var raised = Math.min(1400000, current + extraUnits);
      var data = Uint8Array.from(ix.data);
      data[1] = raised & 255;
      data[2] = (raised >> 8) & 255;
      data[3] = (raised >> 16) & 255;
      data[4] = (raised >> 24) & 255;
      ix.data = data;
      return true;
    }
  }
  return false;
}

async function fetchLookupTableAccounts(tx, fetchImpl) {
  var web3 = getWeb3();
  var lookups = (tx.message && tx.message.addressTableLookups) || [];
  if (!lookups.length) return [];
  var keys = lookups.map(function (lookup) { return lookup.accountKey.toBase58(); });
  var result = await rpcCall('getMultipleAccounts', [keys, { encoding: 'base64' }], fetchImpl);
  var values = result && result.value;
  if (!values || values.length !== keys.length) {
    throw new Error('Could not load the address lookup tables for the Jupiter transaction. No payment was sent; please retry.');
  }
  return values.map(function (account, i) {
    if (!account || !account.data || !account.data[0]) {
      throw new Error('Could not load an address lookup table for the Jupiter transaction. No payment was sent; please retry.');
    }
    return new web3.AddressLookupTableAccount({
      key: new web3.PublicKey(keys[i]),
      state: web3.AddressLookupTableAccount.deserialize(base64ToBytes(account.data[0]))
    });
  });
}
/* Insert merchant USDC account creation into Jupiter's unsigned versioned
 * transaction, after any leading compute-budget instructions and before
 * every setup/swap instruction, then recompile with the same lookup tables
 * and blockhash. If Jupiter already creates that exact account in the
 * transaction, its instruction is kept and nothing is duplicated. */
async function prependMerchantAtaCreation(tx, payerAddress, merchantAddress, merchantAta, fetchImpl) {
  var web3 = getWeb3();
  var lookupAccounts = await fetchLookupTableAccounts(tx, fetchImpl);
  var decompiled;
  try {
    decompiled = web3.TransactionMessage.decompile(tx.message, { addressLookupTableAccounts: lookupAccounts });
  } catch (e) {
    throw new Error('Could not safely add merchant USDC account creation to the Jupiter transaction. No payment was sent; please retry.');
  }
  for (var i = 0; i < decompiled.instructions.length; i++) {
    if (instructionCreatesAta(decompiled.instructions[i], merchantAta)) {
      return { transaction: tx, added: false, alreadyInTransaction: true };
    }
  }
  var instructions = decompiled.instructions.slice();
  var insertAt = 0;
  while (insertAt < instructions.length && instructions[insertAt].programId.toBase58() === COMPUTE_BUDGET_PROGRAM_ID_STR) insertAt++;
  instructions.splice(insertAt, 0, createMerchantAtaInstruction(payerAddress, merchantAddress, merchantAta));
  bumpComputeUnitLimit(instructions, 60000);
  var message = new web3.TransactionMessage({
    payerKey: decompiled.payerKey,
    recentBlockhash: decompiled.recentBlockhash,
    instructions: instructions
  }).compileToV0Message(lookupAccounts);
  var prepared = new web3.VersionedTransaction(message);
  if (prepared.serialize().length > 1232) {
    throw new Error('Adding merchant USDC account creation would exceed the Solana transaction size limit for this route. No payment was sent; try another token or a smaller amount.');
  }
  return { transaction: prepared, added: true, alreadyInTransaction: false };
}
/* Pre-wallet balance gate, checked as far as RPC allows: payer token
 * balance must cover the quoted amount, and payer SOL must cover the
 * payment itself when paying in SOL, the merchant-account rent when that
 * account must be created, and a network-fee buffer. Fails closed with a
 * clear message before any wallet prompt. */
async function checkPayerFunds(input, fetchImpl) {
  var rentLamports = input.needsMerchantAta ? Number(input.merchantAtaRentLamports || FALLBACK_ATA_RENT_LAMPORTS) : 0;
  var solResult = await rpcCall('getBalance', [input.payer], fetchImpl);
  var solBalance = solResult && typeof solResult.value !== 'undefined' ? solResult.value : solResult;
  var solNeeded = rentLamports + ESTIMATED_FEE_LAMPORTS + (input.tokenSymbol === 'SOL' ? Number(input.amountBaseUnits) : 0);
  if (!isFinite(Number(solBalance)) || Number(solBalance) < solNeeded) {
    throw new Error('Insufficient SOL: this payment needs about ' + formatSolLamports(solNeeded) + ' SOL available' + (rentLamports ? ' (including about ' + formatSolLamports(rentLamports) + ' SOL one-time rent to create the merchant USDC account)' : '') + ' for the payment, rent and network fee, but the connected wallet has ' + formatSolLamports(solBalance) + ' SOL. Top up SOL and try again. No payment was sent.');
  }
  var tokenBalance = null;
  if (input.tokenSymbol !== 'SOL') {
    var payerAta = deriveAtaAddress(input.payer, input.tokenMint);
    try {
      var tokenResult = await rpcCall('getTokenAccountBalance', [payerAta], fetchImpl);
      tokenBalance = tokenResult && tokenResult.value ? tokenResult.value.amount : null;
    } catch (e) {
      var message = String((e && e.message) || e);
      if (/could not find account|account not found|invalid param/i.test(message)) tokenBalance = '0';
      else throw e;
    }
    if (tokenBalance === null || decimalStringLess(tokenBalance, input.amountBaseUnits)) {
      throw new Error('Insufficient ' + input.tokenSymbol + ': this payment needs ' + formatBaseUnits(input.amountBaseUnits, input.tokenDecimals) + ' ' + input.tokenSymbol + ', but the connected wallet has ' + formatBaseUnits(tokenBalance || '0', input.tokenDecimals) + ' ' + input.tokenSymbol + '. No payment was sent.');
    }
  }
  return { solBalanceLamports: Number(solBalance), solNeededLamports: solNeeded, rentLamports: rentLamports, estimatedFeeLamports: ESTIMATED_FEE_LAMPORTS, tokenBalanceBaseUnits: tokenBalance };
}

async function checkMerchantAta(merchantAddress, fetchImpl) {
  if (!isValidSolanaAddress(merchantAddress)) return { ata: null, exists: null, error: 'Not a valid Solana wallet address.' };
  var ata;
  try {
    ata = deriveAtaAddress(merchantAddress.trim(), USDC_MINT);
  } catch (e) {
    return { ata: null, exists: null, error: 'Could not derive the merchant USDC account: ' + ((e && e.message) || e) };
  }
  try {
    var info = await rpcCall('getAccountInfo', [ata, { encoding: 'base64' }], fetchImpl);
    // getAccountInfo returns { value: <account>|null } — null means the
    // account does not exist yet.
    var exists = !!(info && info.value !== null && info.value !== undefined);
    var rentLamports = 0;
    if (!exists) {
      rentLamports = FALLBACK_ATA_RENT_LAMPORTS;
      try {
        var liveRent = Number(await rpcCall('getMinimumBalanceForRentExemption', [TOKEN_ACCOUNT_BYTES], fetchImpl));
        if (isFinite(liveRent) && liveRent > 0) rentLamports = liveRent;
      } catch (e2) { /* fallback figure only; creation itself is idempotent */ }
    }
    return { ata: ata, exists: exists, error: null, rentLamports: rentLamports };
  } catch (e) {
    return { ata: ata, exists: null, error: 'Could not check the merchant USDC account: ' + ((e && e.message) || e) };
  }
}

async function getLatestBlockhash(fetchImpl) {
  var result = await rpcCall('getLatestBlockhash', [{ commitment: 'finalized' }], fetchImpl);
  if (!result || !result.value || !result.value.blockhash) throw new Error('Solana network did not return a blockhash.');
  return result.value.blockhash;
}

/* Direct USDC transfer (no swap): payer's USDC account -> merchant's USDC
 * account, TransferChecked (instruction 12) for the exact quoted amount.
 * Returns an unsigned legacy Transaction for the wallet to sign and send.
 * When createMerchantAta is set, idempotent merchant-account creation is added before the transfer in the same transaction. */
function buildDirectTransferTx(payerStr, merchantAtaStr, amountBaseUnits, blockhash, merchantStr, createMerchantAta) {
  var web3 = getWeb3();
  if (!web3) throw new Error('Solana library is not loaded.');
  if (!isValidSolanaAddress(payerStr) || !isValidSolanaAddress(merchantAtaStr)) throw new Error('Wallet address is not valid.');
  if (!amountBaseUnits || amountBaseUnits <= 0) throw new Error('Amount must be greater than 0.');
  if (!blockhash) throw new Error('No blockhash — the network check failed.');
  var payer = new web3.PublicKey(payerStr);
  var sourceAta = new web3.PublicKey(deriveAtaAddress(payerStr, USDC_MINT));
  var destAta = new web3.PublicKey(merchantAtaStr);
  var mint = new web3.PublicKey(USDC_MINT);
  var tokenProgram = new web3.PublicKey(TOKEN_PROGRAM_ID_STR);
  var data = new Uint8Array(10);
  data[0] = 12; // TransferChecked
  var amount = BigInt(amountBaseUnits);
  for (var i = 0; i < 8; i++) data[1 + i] = Number((amount >> BigInt(8 * i)) & 0xffn);
  data[9] = USDC_DECIMALS;
  var ix = new web3.TransactionInstruction({
    keys: [
      { pubkey: sourceAta, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: destAta, isSigner: false, isWritable: true },
      { pubkey: payer, isSigner: true, isWritable: false }
    ],
    programId: tokenProgram,
    data: data
  });
  var tx = new web3.Transaction();
  if (createMerchantAta && merchantStr) tx.add(createMerchantAtaInstruction(payerStr, merchantStr, merchantAtaStr));
  tx.add(ix);
  tx.feePayer = payer;
  tx.recentBlockhash = blockhash;
  return tx;
}

/* Wait for a sent signature to reach confirmed/finalized (up to ~60 s).
 * Throws on an on-chain failure or on timeout — a timeout is NOT reported
 * as a success; the user is told to check the signature on Solscan. */
async function confirmSignature(signature, fetchImpl) {
  var deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    var result = null;
    try {
      result = await rpcCall('getSignatureStatuses', [[signature], { searchTransactionHistory: true }], fetchImpl);
    } catch (e) {
      await sleep(2000);
      continue;
    }
    var status = result && result.value && result.value[0];
    if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) {
      if (status.err) throw new Error('The transaction was confirmed but failed on-chain: ' + JSON.stringify(status.err));
      return status.confirmationStatus;
    }
    await sleep(2000);
  }
  throw new Error('The transaction was sent but its confirmation timed out. Check the signature on Solscan before trying again.');
}

/* Pure pay gate. input: { hasQuote, quoteStale, walletConnected, walletDemo,
 *   walletAddress, merchantAddress, merchantAtaChecked, merchantAtaExists,
 *   merchantAtaError }. Returns { allowed, reason, warning }. Demo mode
 * relaxes only the merchant-ATA gate, to a warning — nothing real is sent
 * in demo mode, so a missing or unchecked account cannot lose money. The
 * quote, wallet, address, and self-payment rules are never relaxed. */
function payReadiness(input) {
  if (!input.hasQuote) return { allowed: false, reason: 'No live quote yet — enter an amount and pick a token.', warning: null };
  if (input.quoteStale) return { allowed: false, reason: 'Quote is stale — refresh prices before paying.', warning: null };
  if (!input.walletConnected) return { allowed: false, reason: 'Connect a wallet or try demo mode to pay.', warning: null };
  if (!isValidSolanaAddress(input.merchantAddress || '')) return { allowed: false, reason: 'Enter a valid merchant Solana wallet address.', warning: null };
  if (isSelfPayment(input.merchantAddress, input.walletAddress || '')) return { allowed: false, reason: 'The merchant wallet is the same as your wallet — paying yourself is blocked.', warning: null };
  if (!input.merchantAtaChecked) return { allowed: false, reason: 'Checking the merchant USDC account…', warning: null };
  if (input.merchantAtaError) {
    if (input.walletDemo) return { allowed: true, reason: 'Demo mode — no real transaction will be sent.', warning: 'The merchant USDC account could not be checked (' + input.merchantAtaError + '). Demo only.' };
    return { allowed: false, reason: 'Could not check the merchant USDC account. Try again — the network check failed.', warning: null };
  }
  if (input.merchantAtaExists === false) {
    var rentText = formatSolLamports(input.merchantAtaRentLamports);
    if (input.walletDemo) return { allowed: true, needsMerchantAtaCreation: true, reason: 'Demo mode — no real transaction will be sent. A real payment would create the merchant USDC account in the same transaction for about ' + rentText + ' SOL rent paid by you.', warning: 'Demo: merchant has no USDC account; in a real payment it would be created in the same transaction for about ' + rentText + ' SOL rent paid by you. Nothing is created or sent in demo mode.' };
    return { allowed: true, needsMerchantAtaCreation: true, reason: 'Merchant has no USDC account yet — it will be created in this same transaction before the swap/transfer, and you pay about ' + rentText + ' SOL one-time rent + network fee.', warning: 'Merchant USDC account will be created in this transaction before the swap/transfer. You (the payer) pay the one-time rent of about ' + rentText + ' SOL plus the network fee; the merchant still receives the full USDC amount above.' };
  }
  return { allowed: true, needsMerchantAtaCreation: false, reason: input.walletDemo ? 'Demo mode — no real transaction will be sent.' : 'Ready to pay.', warning: null };
}

/* ---------- UI (browser only) ---------- */

var state = {
  prices: null,
  selectedToken: 'SOL',
  lastUpdated: null,
  secondsLeft: REFRESH_SECONDS,
  quoteTimer: null,
  lastQuoteAt: null,
  quoteStale: false,
  hasQuote: false,
  pendingUsdAmount: null,
  addressFull: false,
  // Phase 2: last full quote (with the raw Jupiter response), wallet, and
  // the merchant USDC-account check that gates payment.
  lastQuote: null,
  wallet: { provider: null, address: null, demo: false, providerObj: null },
  merchantAta: { checked: false, exists: null, error: null, ata: null, rentLamports: null },
  ataTimer: null,
  reviewOpen: false,
  payDone: false,
  paying: false
};

function $(id) { return document.getElementById(id); }

/* ---------- presentation helpers (motion only — no quote logic) ---------- */

/* True when the user asked for reduced motion; tweens and pops are skipped. */
var REDUCED_MOTION = (typeof window !== 'undefined' && window.matchMedia)
  ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
  : false;

/* Last numeric values shown for the two big quote numbers, so a refresh can
 * tween from the old value to the new one instead of jumping. */
var displayed = { payAmount: null, receiveUsdc: null };

/* Tween an element's text from one number to another over ~450ms.
 * formatFn turns the current numeric value into the displayed string.
 * Cancels any tween already running on the same element; sets instantly
 * when reduced motion is preferred or requestAnimationFrame is unavailable. */
function tweenText(el, from, to, formatFn) {
  if (!el) return;
  if (from === null || from === undefined || from === to || REDUCED_MOTION ||
      typeof requestAnimationFrame === 'undefined') {
    el.textContent = formatFn(to);
    return;
  }
  if (el._tweenRaf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(el._tweenRaf);
  var start = null;
  var dur = 450;
  function frame(ts) {
    if (start === null) start = ts;
    var p = Math.min(1, (ts - start) / dur);
    var eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatFn(from + (to - from) * eased);
    if (p < 1) el._tweenRaf = requestAnimationFrame(frame);
    else el._tweenRaf = null;
  }
  el._tweenRaf = requestAnimationFrame(frame);
}

/* Brief highlight flash on a row whose value just changed. */
function flashRow(el) {
  if (!el || REDUCED_MOTION || !el.classList) return;
  el.classList.remove('flash');
  void el.offsetWidth; // restart the animation
  el.classList.add('flash');
}

/* Refresh countdown bar: full width at 60s, empty at 0s. */
function renderCountdownRing() {
  var bar = $('countdownRing');
  if (!bar) return;
  var frac = Math.max(0, Math.min(1, state.secondsLeft / REFRESH_SECONDS));
  bar.style.width = (frac * 100).toFixed(1) + '%';
}

/* A quote is stale once it is older than the 60-second refresh window.
 * Pure on the timestamp so the rule can be checked anywhere, including
 * phase 2 before enabling payment. */
function isQuoteStale(lastQuoteAt, nowMs) {
  if (!lastQuoteAt) return true;
  return (nowMs - lastQuoteAt) > REFRESH_SECONDS * 1000;
}

/* Pay is allowed only when the pure gate says so. The gate reads the live
 * state (quote, wallet, merchant address, merchant USDC-account check) and
 * returns one reason at a time, so the button hint always explains the
 * single blocker. */
function payAllowed() {
  return payReadiness({
    hasQuote: state.hasQuote,
    quoteStale: state.quoteStale,
    walletConnected: !!state.wallet.address,
    walletDemo: state.wallet.demo,
    walletAddress: state.wallet.address,
    merchantAddress: ($('merchantWallet') ? $('merchantWallet').value.trim() : ''),
    merchantAtaChecked: state.merchantAta.checked,
    merchantAtaExists: state.merchantAta.exists,
    merchantAtaError: state.merchantAta.error,
    merchantAtaRentLamports: state.merchantAta.rentLamports
  });
}

var slidePayProgress = 0;
function renderSlidePay() {
  var track = $('slidePay');
  var thumb = $('slidePayThumb');
  var fill = $('slidePayFill');
  if (!track || !thumb || !fill) return;
  var maxX = Math.max(0, track.clientWidth - thumb.offsetWidth - 8);
  thumb.style.transform = 'translateX(' + (maxX * slidePayProgress) + 'px)';
  fill.style.width = ((thumb.offsetWidth + 8 + maxX * slidePayProgress) / Math.max(1, track.clientWidth) * 100) + '%';
  thumb.setAttribute('aria-valuenow', String(Math.round(slidePayProgress * 100)));
}
function resetSlidePay() {
  slidePayProgress = 0;
  var track = $('slidePay');
  if (track) track.classList.remove('is-sliding');
  renderSlidePay();
}
function completeSlidePay() {
  slidePayProgress = 1;
  renderSlidePay();
  openReview();
  setTimeout(resetSlidePay, 250);
}
function initSlidePay() {
  var track = $('slidePay');
  var thumb = $('slidePayThumb');
  if (!track || !thumb) return;
  var dragging = false;
  function setFromClientX(clientX) {
    var rect = track.getBoundingClientRect();
    var maxX = Math.max(1, rect.width - thumb.offsetWidth - 8);
    var x = clientX - rect.left - thumb.offsetWidth / 2 - 4;
    slidePayProgress = Math.max(0, Math.min(1, x / maxX));
    renderSlidePay();
  }
  track.addEventListener('pointerdown', function (ev) {
    if (thumb.disabled || !payAllowed().allowed) { updatePayButton(); return; }
    dragging = true;
    track.classList.add('is-sliding');
    if (track.setPointerCapture) { try { track.setPointerCapture(ev.pointerId); } catch (e) {} }
    setFromClientX(ev.clientX);
    ev.preventDefault();
  });
  track.addEventListener('pointermove', function (ev) {
    if (!dragging) return;
    setFromClientX(ev.clientX);
    ev.preventDefault();
  });
  function endDrag(ev) {
    if (!dragging) return;
    dragging = false;
    track.classList.remove('is-sliding');
    if (slidePayProgress >= 0.92 && payAllowed().allowed) completeSlidePay();
    else resetSlidePay();
    if (ev) ev.preventDefault();
  }
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
  thumb.addEventListener('keydown', function (ev) {
    if (thumb.disabled || !payAllowed().allowed) { updatePayButton(); return; }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') slidePayProgress = Math.min(1, slidePayProgress + 0.25);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') slidePayProgress = Math.max(0, slidePayProgress - 0.25);
    else if (ev.key === 'End') slidePayProgress = 1;
    else if (ev.key === 'Home') slidePayProgress = 0;
    else return;
    ev.preventDefault();
    renderSlidePay();
    if (slidePayProgress >= 1) completeSlidePay();
  });
  window.addEventListener('resize', renderSlidePay);
  renderSlidePay();
}
function updatePayButton() {
  var track = $('slidePay');
  var thumb = $('slidePayThumb');
  var label = $('slidePayLabel');
  var hint = $('payHint');
  var check = payAllowed();
  if (track) track.classList.toggle('is-disabled', !check.allowed);
  if (thumb) {
    thumb.disabled = !check.allowed;
    thumb.setAttribute('aria-disabled', check.allowed ? 'false' : 'true');
    thumb.setAttribute('aria-label', (state.wallet.demo && check.allowed) ? 'Slide to pay in demo mode, no real transaction' : 'Slide to pay');
  }
  if (label) label.textContent = (state.wallet.demo && check.allowed) ? 'Slide to pay (demo)' : 'Slide to pay';
  if (!check.allowed && slidePayProgress !== 0) resetSlidePay();
  if (hint) hint.textContent = check.reason;
}

function renderSteps() {
  var amountOk = Number($('amountIdr').value) > 0;
  var steps = document.querySelectorAll('#stepList .step');
  var current = 1;
  if (amountOk) current = 2;
  if (amountOk) current = 3;
  if (state.hasQuote && !state.quoteStale) current = 3;
  if (state.reviewOpen || state.payDone) current = 4;
  for (var i = 0; i < steps.length; i++) {
    var n = Number(steps[i].getAttribute('data-step'));
    steps[i].classList.remove('step-current', 'step-done');
    if (n === 4 && state.payDone) { steps[i].classList.add('step-done'); continue; }
    if (n < current || (n === 3 && state.hasQuote && !state.quoteStale)) steps[i].classList.add('step-done');
    else if (n === current) steps[i].classList.add('step-current');
  }
  var line = $('stepLine');
  if (line) {
    var labels = ['Amount', 'Choose token', 'Review', 'Pay'];
    line.textContent = 'Step ' + current + ' of 4 — ' + labels[Math.min(current, 4) - 1];
  }
}

function renderTokenPrices() {
  if (!state.prices) return;
  for (var i = 0; i < TOKENS.length; i++) {
    var el = $('price-' + TOKENS[i].symbol);
    if (!el) continue;
    var p = state.prices[TOKENS[i].symbol];
    el.textContent = '1 ' + TOKENS[i].symbol + ' = ' + formatPriceIdr(p.idr);
    // 24h change badge: shown only when CoinGecko returned a real value.
    var ch = $('change-' + TOKENS[i].symbol);
    if (!ch) continue;
    if (typeof p.change24h === 'number' && isFinite(p.change24h)) {
      var v = p.change24h;
      ch.textContent = (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(2) + '%';
      ch.className = 'token-change ' + (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
    } else {
      ch.textContent = '';
      ch.className = 'token-change';
    }
  }
}

function truncateAddress(addr) {
  if (!addr) return '—';
  if (addr.length <= 12) return addr;
  return addr.slice(0, 4) + '…' + addr.slice(-4);
}

function renderMerchantSummary() {
  var addr = $('merchantWallet').value.trim();
  var product = stripControlChars($('productName').value).slice(0, 100);
  var amountIdr = Number($('amountIdr').value);
  var box = $('merchantSummary');
  if (!addr && !product && (!amountIdr || amountIdr <= 0)) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  $('summaryProduct').textContent = product || '—';
  $('summaryAmount').textContent = (amountIdr && amountIdr > 0)
    ? formatIdr(amountIdr) + (state.prices && state.prices.USDC ? ' · ≈ ' + formatUsd(amountIdr / state.prices.USDC.idr) : '')
    : '—';
  $('summaryAddress').textContent = addr
    ? (state.addressFull ? addr : truncateAddress(addr))
    : '—';
  var toggle = $('addrToggle');
  toggle.textContent = state.addressFull ? 'Hide full' : 'Show full';
  toggle.setAttribute('aria-expanded', state.addressFull ? 'true' : 'false');
  toggle.style.display = addr ? '' : 'none';
  $('addrCopy').style.display = addr ? '' : 'none';
}

function setStatus(kind, text) {
  var badge = $('statusBadge');
  badge.className = 'badge badge-' + kind;
  badge.textContent = text;
}

function showError(msg) {
  var el = $('quoteError');
  el.textContent = msg;
  el.classList.remove('hidden');
  $('quoteCard').classList.add('hidden');
  $('quoteSkeleton').classList.add('hidden');
  if (!state.hasQuote) $('quoteEmpty').classList.remove('hidden');
  updatePayButton();
}

function clearError() {
  $('quoteError').classList.add('hidden');
  $('quoteError').textContent = '';
}

function renderWalletHint() {
  var addr = $('merchantWallet').value.trim();
  var hint = $('walletHint');
  if (!addr) {
    hint.textContent = 'Paste the wallet that will receive the USDC settlement.';
    hint.className = 'hint';
    return;
  }
  if (isValidSolanaAddress(addr)) {
    hint.textContent = 'Valid Solana address.';
    hint.className = 'hint ok';
  } else {
    hint.textContent = 'That does not look like a Solana wallet address (base58, 32–44 characters).';
    hint.className = 'hint bad';
  }
}

/* ---------- phase 2 UI: wallet, merchant-account check, review, result ---------- */

function walletProvider(kind) {
  if (typeof window === 'undefined') return null;
  if (kind === 'phantom') {
    var modern = window.phantom && window.phantom.solana;
    if (modern && modern.isPhantom) return modern;
    var p = window.solana;
    return (p && p.isPhantom) ? p : null;
  }
  if (kind === 'solflare') {
    var s = window.solflare;
    if (s && s.isSolflare) return s;
    var legacy = window.solana;
    return (legacy && legacy.isSolflare) ? legacy : null;
  }
  return null;
}

/* On a phone browser no provider is injected, so the installed wallet app
 * is invisible to this page. These official browse links reopen this same
 * page inside the wallet app. Solflare's link must include v1 (/ul/v1/browse/): * without it Android reads 'browse' as the version and rejects the method, * so Android uses the native solflare:// scheme from Solflare's sample app. */
function walletBrowseLink(kind, pageUrl, refUrl, userAgent) {
  var url = encodeURIComponent(pageUrl);
  var ref = encodeURIComponent(refUrl);
  if (kind === 'phantom') return 'https://phantom.com/ul/browse/' + url + '?ref=' + ref;
  if (kind === 'solflare') return (/Android/i.test(userAgent || '') ? 'solflare://ul/v1/browse/' : 'https://solflare.com/ul/v1/browse/') + url + '?ref=' + ref;
  return null;
}

function isMobileBrowser() {
  return typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

function showWalletError(msg) {
  var el = $('walletError');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function renderWallet() {
  var status = $('walletStatus');
  var line = $('walletAddressLine');
  var banner = $('demoBanner');
  var disc = $('disconnectBtn');
  var err = $('walletError');
  err.classList.add('hidden');
  err.textContent = '';
  if (state.wallet.address) {
    status.textContent = state.wallet.demo
      ? 'Demo wallet connected (throwaway address, created in this page).'
      : 'Connected with ' + (state.wallet.provider === 'phantom' ? 'Phantom' : state.wallet.provider === 'solflare' ? 'Solflare' : 'wallet') + '.';
    line.classList.remove('hidden');
    $('walletAddress').textContent = state.wallet.address;
    disc.classList.remove('hidden');
    if (state.wallet.demo) banner.classList.remove('hidden');
    else banner.classList.add('hidden');
  } else {
    status.textContent = 'No wallet connected.';
    line.classList.add('hidden');
    $('walletAddress').textContent = '—';
    disc.classList.add('hidden');
    banner.classList.add('hidden');
  }
  var phantom = walletProvider('phantom');
  var solflare = walletProvider('solflare');
  var connected = !!state.wallet.address;
  var phantomBtn = $('connectPhantomBtn');
  var solflareBtn = $('connectSolflareBtn');
  phantomBtn.disabled = connected;
  solflareBtn.disabled = connected;
  phantomBtn.textContent = phantom ? 'Connect Phantom'
    : (isMobileBrowser() ? 'Open in Phantom' : 'Connect Phantom');
  solflareBtn.textContent = solflare ? 'Connect Solflare'
    : (isMobileBrowser() ? 'Open in Solflare' : 'Connect Solflare');
  $('demoBtn').disabled = !!state.wallet.address;
  var note = $('walletNote');
  if (!phantom && !solflare) {
    note.textContent = isMobileBrowser()
      ? 'No wallet was detected in this phone browser. Tap Open in Phantom or Open in Solflare to continue inside your wallet app, or use demo mode.'
      : 'No Solana wallet was detected in this browser. Install Phantom or Solflare, or use demo mode to walk through the payment without a wallet.';
  } else if (phantom && !solflare) {
    note.textContent = 'Phantom detected. Solflare was not found in this browser.';
  } else if (!phantom && solflare) {
    note.textContent = 'Solflare detected. Phantom was not found in this browser.';
  } else {
    note.textContent = 'Your wallet signs the payment in your own browser. This page never sees your secret key.';
  }
  renderSteps();
  updatePayButton();
}

async function connectWallet(kind) {
  var provider = walletProvider(kind);
  if (!provider) {
    if (isMobileBrowser()) {
      window.location.href = walletBrowseLink(kind, window.location.href, window.location.origin, navigator.userAgent);
      return;
    }
    showWalletError((kind === 'phantom' ? 'Phantom' : 'Solflare') + ' was not found in this browser. Install it, or use demo mode.');
    return;
  }
  try {
    var resp = await provider.connect();
    var address = resp && resp.publicKey ? resp.publicKey.toString() : null;
    if (!address || !isValidSolanaAddress(address)) throw new Error('The wallet did not return a valid address.');
    state.wallet = { provider: kind, address: address, demo: false, providerObj: provider };
    state.payDone = false;
    renderWallet();
    scheduleAtaCheck();
  } catch (e) {
    var msg = String((e && e.message) || e);
    if (/rejected|denied|closed|dismissed|cancel/i.test(msg)) showWalletError('Connection cancelled in your wallet. No wallet is connected.');
    else showWalletError('Could not connect: ' + msg + ' No wallet is connected.');
  }
}

/* Demo mode: a throwaway keypair generated in this page. It can never sign
 * a real transaction — the demo path never calls the wallet or the network
 * to send anything. */
function enterDemoMode() {
  var web3 = getWeb3();
  if (!web3) { showWalletError('The Solana library did not load, so demo mode is unavailable. Reload the page and try again.'); return; }
  var kp = web3.Keypair.generate();
  state.wallet = { provider: 'demo', address: kp.publicKey.toBase58(), demo: true, providerObj: null };
  state.payDone = false;
  renderWallet();
  scheduleAtaCheck();
}

function disconnectWallet() {
  state.wallet = { provider: null, address: null, demo: false, providerObj: null };
  closeReview();
  renderWallet();
}

/* Merchant USDC-account status line under the merchant panel. */
function renderAtaHint() {
  var el = $('ataHint');
  var addr = $('merchantWallet').value.trim();
  if (!addr || !isValidSolanaAddress(addr)) { el.textContent = ''; el.className = 'hint'; return; }
  var a = state.merchantAta;
  if (!a.checked) { el.textContent = 'Checking the merchant USDC account…'; el.className = 'hint'; return; }
  if (a.error) {
    el.textContent = 'USDC account check failed: ' + a.error;
    el.className = 'hint bad';
    return;
  }
  if (a.exists === false) {
    el.textContent = 'This merchant has no USDC account yet — your payment will create it in the same transaction before the swap/transfer. You pay the one-time rent of about ' + formatSolLamports(state.merchantAta.rentLamports) + ' SOL + network fee.';
    el.className = 'hint';
    return;
  }
  el.textContent = 'Merchant USDC account exists — they can receive USDC.';
  el.className = 'hint ok';
}

async function runAtaCheck() {
  var addr = $('merchantWallet').value.trim();
  state.merchantAta = { checked: false, exists: null, error: null, ata: null, rentLamports: null };
  renderAtaHint();
  updatePayButton();
  if (!isValidSolanaAddress(addr)) { renderAtaHint(); updatePayButton(); return; }
  var result = await checkMerchantAta(addr);
  // Ignore stale results if the address changed while checking.
  if ($('merchantWallet').value.trim() !== addr) return;
  state.merchantAta = { checked: true, exists: result.exists, error: result.error, ata: result.ata, rentLamports: result.rentLamports };
  renderAtaHint();
  updatePayButton();
}

function scheduleAtaCheck() {
  clearTimeout(state.ataTimer);
  state.ataTimer = setTimeout(runAtaCheck, 600);
}

/* Fill the review panel from the current quote. No scrolling — openReview
 * does that once; live refreshes call this directly. */
function renderReview() {
  var q = state.lastQuote;
  if (!q || !q.quote) return;
  $('reviewPay').textContent = formatTokenAmount(q.quote.tokenAmount) + ' ' + q.token.symbol + ' (' + formatIdr(q.amountIdr) + ')';
  if (q.quote.jupiterOk && q.quote.outUsdc !== null) {
    $('reviewReceive').textContent = formatTokenAmount(q.quote.outUsdc) + ' USDC';
  } else {
    $('reviewReceive').textContent = '≈ ' + formatTokenAmount(q.quote.usdcAmount) + ' USDC by CoinGecko price (swap quote failed)';
  }
  var price = state.prices[q.token.symbol];
  $('reviewRate').textContent = '1 ' + q.token.symbol + ' = ' + formatPriceIdr(price.idr);
  $('reviewRoute').textContent = q.quote.swapNeeded ? q.token.symbol + ' → USDC via Jupiter' : 'USDC → USDC (direct transfer)';
  if (!q.quote.swapNeeded) {
    $('reviewMin').textContent = formatTokenAmount(q.quote.usdcAmount) + ' USDC (no swap)';
  } else if (q.quote.jupiterOk && q.quote.minReceivedUsdc !== null && q.quote.minReceivedUsdc !== undefined) {
    $('reviewMin').textContent = baseUnitsToDecimalString(q.quote.minReceivedBaseUnits, USDC_DECIMALS) + ' USDC';
  } else {
    $('reviewMin').textContent = 'Unavailable — swap quote failed';
  }
  $('reviewMerchant').textContent = $('merchantWallet').value.trim();
  var reviewAta = $('reviewAta');
  if (reviewAta) {
    reviewAta.textContent = state.merchantAta.exists === false
      ? 'Will be created in this transaction — you pay one-time rent of about ' + formatSolLamports(state.merchantAta.rentLamports) + ' SOL + network fee'
      : state.merchantAta.exists === true
        ? 'Already exists — no rent to pay'
        : state.merchantAta.error
          ? 'Could not check — real payment stays locked until the check succeeds'
          : 'Checking…';
  }
}

function openReview() {
  var check = payAllowed();
  if (!check.allowed) { updatePayButton(); return; }
  var q = state.lastQuote;
  if (!q || !q.quote) { showError('No live quote to review — refresh prices first.'); return; }
  state.reviewOpen = true;
  renderReview();
  var warn = $('reviewWarning');
  if (check.warning) { warn.textContent = check.warning; warn.classList.remove('hidden'); }
  else { warn.textContent = ''; warn.classList.add('hidden'); }
  $('reviewError').classList.add('hidden');
  $('reviewError').textContent = '';
  $('confirmPayBtn').disabled = false;
  $('confirmPayBtn').textContent = state.wallet.demo ? 'Confirm demo payment' : 'Confirm & sign in wallet';
  $('reviewPanel').classList.remove('hidden');
  $('resultPanel').classList.add('hidden');
  renderSteps();
  $('reviewPanel').scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
}

function closeReview() {
  state.reviewOpen = false;
  $('reviewPanel').classList.add('hidden');
  renderSteps();
}

function showReviewError(msg) {
  var el = $('reviewError');
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function confirmPay() {
  if (state.paying) return;
  var check = payAllowed();
  if (!check.allowed) { closeReview(); updatePayButton(); return; }
  var q = state.lastQuote;
  if (!q || !q.quote) { showReviewError('No live quote to pay — refresh prices first.'); return; }
  state.paying = true;
  var btn = $('confirmPayBtn');
  btn.disabled = true;
  btn.textContent = 'Working…';
  $('reviewError').classList.add('hidden');
  try {
    if (state.wallet.demo) {
      // Demo: wait a beat so the walk-through reads, then show the demo
      // result. No wallet call, no network send, no signature.
      await sleep(1200);
      showResult('demo', {
        pay: formatTokenAmount(q.quote.tokenAmount) + ' ' + q.token.symbol,
        receive: (q.quote.jupiterOk && q.quote.outUsdc !== null) ? formatTokenAmount(q.quote.outUsdc) + ' USDC' : '≈ ' + formatTokenAmount(q.quote.usdcAmount) + ' USDC',
        merchant: $('merchantWallet').value.trim()
      });
      return;
    }
    var needsMerchantAta = state.merchantAta.exists === false;
    var merchantAddress = $('merchantWallet').value.trim();
    await checkPayerFunds({
      payer: state.wallet.address,
      tokenSymbol: q.token.symbol,
      tokenMint: q.token.mint,
      tokenDecimals: q.token.decimals,
      amountBaseUnits: q.quote.amountBaseUnits,
      needsMerchantAta: needsMerchantAta,
      merchantAtaRentLamports: state.merchantAta.rentLamports
    });
    var signature;
    if (!q.quote.swapNeeded) {
      // USDC: direct transfer of the exact quoted amount.
      var blockhash = await getLatestBlockhash();
      var tx = buildDirectTransferTx(state.wallet.address, state.merchantAta.ata, q.quote.amountBaseUnits, blockhash, merchantAddress, needsMerchantAta);
      var sent = await state.wallet.providerObj.signAndSendTransaction(tx);
      signature = sent && sent.signature ? sent.signature : (typeof sent === 'string' ? sent : null);
      if (!signature) throw new Error('The wallet did not return a transaction signature. No payment was confirmed.');
    } else {
      // SOL / USDT / BONK: Jupiter swap, USDC straight to the merchant.
      if (!q.quote.quoteResponse) throw new Error('The stored quote is missing its Jupiter response — refresh prices and try again. No payment was sent.');
      var swapB64 = await fetchSwapTransaction(q.quote.quoteResponse, state.wallet.address, state.merchantAta.ata);
      var swapTx = deserializeSwapTransaction(swapB64);
      if (needsMerchantAta) swapTx = (await prependMerchantAtaCreation(swapTx, state.wallet.address, merchantAddress, state.merchantAta.ata)).transaction;
      var sentSwap = await state.wallet.providerObj.signAndSendTransaction(swapTx);
      signature = sentSwap && sentSwap.signature ? sentSwap.signature : (typeof sentSwap === 'string' ? sentSwap : null);
      if (!signature) throw new Error('The wallet did not return a transaction signature. No payment was confirmed.');
    }
    await confirmSignature(signature);
    showResult('real', {
      signature: signature,
      pay: formatTokenAmount(q.quote.tokenAmount) + ' ' + q.token.symbol,
      receive: (q.quote.jupiterOk && q.quote.outUsdc !== null) ? formatTokenAmount(q.quote.outUsdc) + ' USDC' : formatTokenAmount(q.quote.usdcAmount) + ' USDC',
      merchant: $('merchantWallet').value.trim()
    });
  } catch (e) {
    var msg = String((e && e.message) || e);
    if (/rejected|denied|closed|dismissed|cancel/i.test(msg)) showReviewError('Payment cancelled in your wallet. No payment was sent.');
    else showReviewError(msg + (msg.indexOf('No payment') === -1 ? ' No payment was sent.' : ''));
  } finally {
    state.paying = false;
    btn.disabled = false;
    btn.textContent = state.wallet.demo ? 'Confirm demo payment' : 'Confirm & sign in wallet';
  }
}

/* Success is shown only after an on-chain confirmation (real) or as an
 * explicitly labelled demo (demo). The demo branch never shows a signature
 * or a Solscan link — there is none. */
function showResult(kind, data) {
  state.payDone = kind === 'real';
  state.reviewOpen = false;
  $('reviewPanel').classList.add('hidden');
  var panel = $('resultPanel');
  panel.classList.remove('hidden');
  var title = $('resultTitle');
  var text = $('resultText');
  var sigLine = $('resultSigLine');
  var demo = $('resultDemo');
  if (kind === 'real') {
    title.textContent = 'Payment confirmed on Solana.';
    text.textContent = 'You paid ' + data.pay + '. The merchant receives ' + data.receive + ' at ' + data.merchant + '.';
    var link = $('resultSig');
    link.textContent = data.signature;
    link.href = SOLSCAN_TX + data.signature;
    sigLine.classList.remove('hidden');
    demo.classList.add('hidden');
  } else {
    title.textContent = 'Demo finished — nothing was sent.';
    text.textContent = 'In this demo you would have paid ' + data.pay + ' and the merchant would have received ' + data.receive + ' at ' + data.merchant + '. On mainnet, your wallet would have asked you to sign a real transaction instead.';
    sigLine.classList.add('hidden');
    demo.classList.remove('hidden');
  }
  renderSteps();
  updatePayButton();
  panel.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
}

function renderQuote(quote, token, amountIdr) {
  clearError();
  var card = $('quoteCard');
  card.classList.remove('hidden');
  $('quoteSkeleton').classList.add('hidden');
  $('quoteEmpty').classList.add('hidden');

  state.hasQuote = true;
  state.lastQuoteAt = Date.now();
  state.quoteStale = false;
  state.lastQuote = { quote: quote, token: token, amountIdr: amountIdr };
  if (state.reviewOpen) renderReview();

  var payEl = $('payAmount');
  var oldPay = displayed.payAmount;
  tweenText(payEl, oldPay, quote.tokenAmount, function (v) { return formatTokenAmount(v) + ' ' + token.symbol; });
  if (oldPay !== null && oldPay !== quote.tokenAmount) flashRow(payEl.closest ? payEl.closest('.row') : null);
  displayed.payAmount = quote.tokenAmount;
  var fiat = formatIdr(amountIdr);
  if (state.prices && state.prices[token.symbol] && typeof state.prices[token.symbol].usd === 'number') {
    fiat += ' · ≈ ' + formatUsd(quote.tokenAmount * state.prices[token.symbol].usd);
  }
  $('payAmountFiat').textContent = fiat;

  var recvEl = $('receiveAmount');
  if (quote.jupiterOk && quote.outUsdc !== null) {
    var oldRecv = displayed.receiveUsdc;
    tweenText(recvEl, oldRecv, quote.outUsdc, function (v) { return formatTokenAmount(v) + ' USDC'; });
    if (oldRecv !== null && oldRecv !== quote.outUsdc) flashRow(recvEl.closest ? recvEl.closest('.row') : null);
    displayed.receiveUsdc = quote.outUsdc;
    $('receiveAmountFiat').textContent = '≈ ' + formatIdr(quote.outUsdc * state.prices.USDC.idr);
  } else {
    recvEl.textContent = 'Quote unavailable';
    displayed.receiveUsdc = null;
    $('receiveAmountFiat').textContent = '≈ ' + formatTokenAmount(quote.usdcAmount) + ' USDC by CoinGecko price (swap quote failed)';
  }

  var price = state.prices[token.symbol];
  $('rateLine').textContent = '1 ' + token.symbol + ' = ' + formatPriceIdr(price.idr) +
    (typeof price.usd === 'number' ? ' · ' + formatPriceUsd(price.usd) : '');

  $('routeLine').textContent = quote.swapNeeded
    ? token.symbol + ' → USDC via Jupiter'
    : 'USDC → USDC (no swap)';

  // Minimum received at the quoted 0.5% slippage, from Jupiter's
  // otherAmountThreshold (exact integer base units, rendered via BigInt).
  if (!quote.swapNeeded) {
    $('minReceived').textContent = formatTokenAmount(quote.usdcAmount) + ' USDC (no swap)';
  } else if (quote.jupiterOk && quote.minReceivedUsdc !== null && quote.minReceivedUsdc !== undefined) {
    $('minReceived').textContent = baseUnitsToDecimalString(quote.minReceivedBaseUnits, USDC_DECIMALS) + ' USDC';
  } else {
    $('minReceived').textContent = 'Unavailable — swap quote failed';
  }

  var fill = $('impactFill');
  var impactPct = quote.swapNeeded && quote.jupiterOk ? quote.priceImpactPct : 0;
  if (!quote.swapNeeded) {
    $('impactLine').textContent = '0% (no swap)';
    fill.style.width = '0%';
    fill.className = 'impact-fill';
  } else if (quote.jupiterOk) {
    $('impactLine').textContent = quote.priceImpactPct.toFixed(4) + '%';
    // Bar scale: 2% (thin threshold) fills the bar; anything above is capped.
    fill.style.width = Math.min(100, (quote.priceImpactPct / 2) * 100) + '%';
    fill.className = 'impact-fill' + (quote.priceImpactPct < 0.5 ? '' : quote.priceImpactPct < 2 ? ' ok' : ' thin');
    $('impactBar').setAttribute('aria-label', 'Price impact ' + quote.priceImpactPct.toFixed(4) + ' percent');
  } else {
    $('impactLine').textContent = 'Unknown — ' + (quote.jupiterError || 'quote failed');
    fill.style.width = '0%';
    fill.className = 'impact-fill';
  }

  var verdict = quote.swapNeeded && !quote.jupiterOk
    ? { level: 'unknown', label: 'Unknown', text: 'The swap quote failed, so liquidity cannot be judged right now. Try refreshing.' }
    : liquidityVerdict(quote.priceImpactPct);
  var vb = $('verdictBadge');
  vb.className = 'badge badge-' + verdict.level;
  vb.textContent = verdict.label;
  $('verdictText').textContent = verdict.text;

  var fb = $('freshnessBadge');
  fb.className = 'badge badge-live';
  fb.textContent = 'Fresh';
  $('quoteFreshness').textContent = 'Quote is fresh — refreshes in ' + state.secondsLeft + 's.';

  renderTokenPrices();
  renderMerchantSummary();
  renderSteps();
  updatePayButton();
}

/* Mark the displayed quote stale once it passes the 60-second window.
 * The pay action stays disabled on a stale quote (see payAllowed()). */
function markQuoteStale() {
  if (!state.hasQuote || state.quoteStale) return;
  state.quoteStale = true;
  var fb = $('freshnessBadge');
  fb.className = 'badge badge-stale';
  fb.textContent = 'Stale';
  $('quoteFreshness').textContent = 'Quote is older than 60 seconds — refresh prices before paying.';
  setStatus('wait', 'Quote stale');
  renderSteps();
  updatePayButton();
}

async function updateQuote() {
  if (!state.prices) return;
  var amountIdr = Number($('amountIdr').value);
  if (!amountIdr || amountIdr <= 0) {
    state.lastQuote = null;
    showError('Enter an amount in IDR (more than 0).');
    renderMerchantSummary();
    renderSteps();
    return;
  }
  if (amountIdr > PAYMENT_LINK_MAX_AMOUNT) {
    state.lastQuote = null;
    showError('Amount is too large (maximum Rp1,000,000,000,000).');
    renderMerchantSummary();
    renderSteps();
    return;
  }
  var token = findToken(state.selectedToken);
  try {
    var quote = await getQuote(amountIdr, token, state.prices);
    renderQuote(quote, token, amountIdr);
  } catch (e) {
    showError('Could not build the quote: ' + ((e && e.message) || e));
  }
}

async function refreshPrices() {
  setStatus('wait', 'Loading prices…');
  try {
    state.prices = await fetchPrices();
    state.lastUpdated = new Date();
    state.secondsLeft = REFRESH_SECONDS;
    renderCountdownRing();
    setStatus('live', 'LIVE');
    var updatedLabel = 'Last updated ' + state.lastUpdated.toLocaleTimeString('en-GB');
    $('lastUpdated').textContent = updatedLabel;
    $('quoteUpdated').textContent = updatedLabel;
    if (state.pendingUsdAmount !== null) {
      var converted = Math.round(state.pendingUsdAmount * state.prices.USDC.idr);
      state.pendingUsdAmount = null;
      if (converted > PAYMENT_LINK_MAX_AMOUNT) {
        showError('This payment link is invalid: "amount" is too large after conversion.');
        return;
      }
      $('amountIdr').value = String(converted);
    }
    await updateQuote();
  } catch (e) {
    setStatus('error', 'Prices unavailable');
    $('lastUpdated').textContent = '';
    $('quoteUpdated').textContent = '';
    showError('Live prices are unavailable right now (' + ((e && e.message) || e) + '). Check the connection and press Refresh prices. No prices are shown until the live data loads.');
  }
}

/* On-chain pool panel: information only, never feeds the quote.
 * No key -> honest empty state. Key but fetch fails -> plain error note. */
async function renderPool() {
  var empty = $('poolEmpty'), body = $('poolBody');
  if (!empty || !body) return;
  if (!coingeckoApiKey()) {
    empty.classList.remove('hidden');
    body.classList.add('hidden');
    return;
  }
  var token = findToken(state.selectedToken);
  try {
    var pool = await fetchPoolDetails(token);
    if (!pool) {
      empty.textContent = 'No on-chain pool data returned for ' + state.selectedToken + ' right now.';
      empty.classList.remove('hidden');
      body.classList.add('hidden');
      return;
    }
    $('poolName').textContent = pool.name;
    $('poolPrice').textContent = isFinite(pool.priceUsd) ? formatPriceUsd(pool.priceUsd) : '—';
    $('poolLiquidity').textContent = formatUsd(pool.reserveUsd);
    $('poolVolume').textContent = pool.volume24hUsd === null ? '—' : formatUsd(pool.volume24hUsd);
    empty.classList.add('hidden');
    body.classList.remove('hidden');
  } catch (e) {
    empty.textContent = 'On-chain pool data is unavailable right now (' + ((e && e.message) || e) + '). The checkout above is unaffected.';
    empty.classList.remove('hidden');
    body.classList.add('hidden');
  }
}

function selectToken(symbol) {
  state.selectedToken = symbol;
  var btns = document.querySelectorAll('.token-btn');
  for (var i = 0; i < btns.length; i++) {
    var active = btns[i].getAttribute('data-symbol') === symbol;
    btns[i].classList.toggle('active', active);
    btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  updateQuote();
  renderPool();
}

/* Apply a payment link (?to&amount&currency&product&token). Called from
 * init() before the first price load so the merchant fields fill
 * immediately. A USD amount is converted to IDR once live prices arrive
 * (see refreshPrices); malformed links are rejected with a clear error
 * and nothing is applied. */
function applyPaymentLink() {
  var parsed = parsePaymentLink(window.location.search);
  if (parsed.empty) return;
  if (!parsed.ok) {
    showError('This payment link is invalid: ' + parsed.errors.join(' '));
    return;
  }
  var p = parsed.params;
  if (p.to) {
    $('merchantWallet').value = p.to;
    renderWalletHint();
  }
  if (p.product) $('productName').value = p.product;
  if (p.amount !== null) {
    if (p.currency === 'USD') {
      // Convert at the live USDC rate once prices load (USDC ≈ $1).
      state.pendingUsdAmount = p.amount;
    } else {
      $('amountIdr').value = String(p.amount);
    }
  }
  if (p.token) selectToken(p.token);
  renderMerchantSummary();
}

function init() {
  var btns = document.querySelectorAll('.token-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function () { selectToken(this.getAttribute('data-symbol')); });
  }
  $('amountIdr').addEventListener('input', function () {
    clearTimeout(state.quoteTimer);
    state.quoteTimer = setTimeout(function () { updateQuote(); renderMerchantSummary(); renderSteps(); }, 600);
  });
  $('productName').addEventListener('input', renderMerchantSummary);
  $('merchantWallet').addEventListener('input', function () { renderWalletHint(); renderMerchantSummary(); scheduleAtaCheck(); updatePayButton(); });
  $('refreshBtn').addEventListener('click', function () { refreshPrices(); scheduleAtaCheck(); });
  $('addrToggle').addEventListener('click', function () {
    state.addressFull = !state.addressFull;
    renderMerchantSummary();
  });
  $('addrCopy').addEventListener('click', function () {
    var addr = $('merchantWallet').value.trim();
    if (!addr) return;
    var done = function () { $('copyFeedback').textContent = 'Copied'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(addr).then(done, function () { $('copyFeedback').textContent = 'Copy failed — select the address manually.'; });
    } else {
      var ta = document.createElement('textarea');
      ta.value = addr;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { $('copyFeedback').textContent = 'Copy failed — select the address manually.'; }
      document.body.removeChild(ta);
    }
  });
  initSlidePay();
  $('confirmPayBtn').addEventListener('click', confirmPay);
  $('cancelReviewBtn').addEventListener('click', closeReview);
  $('resultDoneBtn').addEventListener('click', function () { $('resultPanel').classList.add('hidden'); });
  $('connectPhantomBtn').addEventListener('click', function () { connectWallet('phantom'); });
  $('connectSolflareBtn').addEventListener('click', function () { connectWallet('solflare'); });
  $('demoBtn').addEventListener('click', enterDemoMode);
  $('disconnectBtn').addEventListener('click', disconnectWallet);
  $('walletCopy').addEventListener('click', function () {
    var addr = state.wallet.address;
    if (!addr) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(addr).then(
        function () { $('walletNote').textContent = 'Wallet address copied.'; },
        function () { $('walletNote').textContent = 'Copy failed — select the address manually.'; });
    }
  });
  $('quoteEmpty').classList.remove('hidden');
  updatePayButton();
  renderSteps();
  renderWallet();
  /* Wallet providers can be injected after init, especially inside a
   * wallet app browser. Re-detect on load/pageshow and briefly poll. */
  window.addEventListener('load', renderWallet);
  window.addEventListener('pageshow', renderWallet);
  var walletPolls = 0;
  var walletPoll = setInterval(function () {
    walletPolls += 1;
    if (state.wallet.address || walletPolls > 20 ||
        (walletProvider('phantom') && walletProvider('solflare'))) {
      clearInterval(walletPoll);
    }
    renderWallet();
  }, 500);
  selectToken(state.selectedToken);
  applyPaymentLink();
  if ($('merchantWallet').value.trim()) scheduleAtaCheck();
  refreshPrices();
  setInterval(function () {
    if (!state.lastUpdated) return;
    state.secondsLeft -= 1;
    if (state.hasQuote && !state.quoteStale && isQuoteStale(state.lastQuoteAt, Date.now())) {
      markQuoteStale();
    }
    if (state.secondsLeft <= 0) {
      refreshPrices();
    } else {
      $('countdown').textContent = 'Next refresh in ' + state.secondsLeft + 's';
      if (state.hasQuote && !state.quoteStale) {
        $('quoteFreshness').textContent = 'Quote is fresh — refreshes in ' + state.secondsLeft + 's.';
      }
    }
    renderCountdownRing();
  }, 1000);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TOKENS: TOKENS, findToken: findToken,
    computeQuote: computeQuote, liquidityVerdict: liquidityVerdict,
    isValidSolanaAddress: isValidSolanaAddress,
    formatTokenAmount: formatTokenAmount, formatUsd: formatUsd, formatIdr: formatIdr,
    formatPriceIdr: formatPriceIdr, formatPriceUsd: formatPriceUsd,
    fetchPrices: fetchPrices, fetchJupiterQuote: fetchJupiterQuote, getQuote: getQuote,
    parseTopPool: parseTopPool, fetchPoolDetails: fetchPoolDetails,
    parsePaymentLink: parsePaymentLink, isSelfPayment: isSelfPayment,
    baseUnitsToDecimalString: baseUnitsToDecimalString, isQuoteStale: isQuoteStale,
    stripControlChars: stripControlChars,
    // Phase 2 exports.
    getWeb3: getWeb3, base64ToBytes: base64ToBytes, bytesToBase64: bytesToBase64,
    deriveAtaAddress: deriveAtaAddress, buildSwapRequest: buildSwapRequest,
    fetchSwapTransaction: fetchSwapTransaction,
    deserializeSwapTransaction: deserializeSwapTransaction,
    rpcCall: rpcCall, checkMerchantAta: checkMerchantAta,
    getLatestBlockhash: getLatestBlockhash,
    buildDirectTransferTx: buildDirectTransferTx,
    createMerchantAtaInstruction: createMerchantAtaInstruction,
    instructionCreatesAta: instructionCreatesAta,
    prependMerchantAtaCreation: prependMerchantAtaCreation,
    checkPayerFunds: checkPayerFunds,
    formatSolLamports: formatSolLamports,
    formatBaseUnits: formatBaseUnits,
    FALLBACK_ATA_RENT_LAMPORTS: FALLBACK_ATA_RENT_LAMPORTS,
    ESTIMATED_FEE_LAMPORTS: ESTIMATED_FEE_LAMPORTS,
    confirmSignature: confirmSignature, payReadiness: payReadiness,
    walletBrowseLink: walletBrowseLink,
    JUPITER_SWAP: JUPITER_SWAP, SOLANA_RPC: SOLANA_RPC, SOLANA_RPCS: SOLANA_RPCS, SOLSCAN_TX: SOLSCAN_TX,
    TOKEN_PROGRAM_ID_STR: TOKEN_PROGRAM_ID_STR, ATA_PROGRAM_ID_STR: ATA_PROGRAM_ID_STR,
    SWAP_TIMEOUT_MS: SWAP_TIMEOUT_MS, RPC_TIMEOUT_MS: RPC_TIMEOUT_MS,
    USDC_MINT: USDC_MINT, USDC_DECIMALS: USDC_DECIMALS, SLIPPAGE_BPS: SLIPPAGE_BPS,
    PAYMENT_LINK_MAX_AMOUNT: PAYMENT_LINK_MAX_AMOUNT, REFRESH_SECONDS: REFRESH_SECONDS
  };
}
