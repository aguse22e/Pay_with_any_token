/* Phase 2 verification for the Long Tail app: pay gate, swap request shape,
 * ATA derivation, direct-transfer construction, swap deserialization,
 * honest failure paths (mocked network), and static checks (CSP, vendor
 * bundle, zero innerHTML, no leftover phase-1 wording).
 * Uses only throwaway keypairs; no network calls to real endpoints — every
 * fetch is injected as a mock. */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var root = path.join(__dirname, '..');
var app = require(path.join(root, 'app.js'));
var web3 = require('/tmp/phase2/node_modules/@solana/web3.js');

var failures = [];
function check(name, ok, detail) {
  console.log((ok ? '  ok - ' : '  FAIL - ') + name + (detail !== undefined ? ' (' + detail + ')' : ''));
  if (!ok) failures.push(name);
}

var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
var readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

var PAYER = 'HrwDXdSJmNMr2PxeoWcyxPdd6wdnmt5ADG33gMbzWuWg';
var MERCHANT = '95xEM8t9Pvrvrh7GfhYuHy9dJxuhCw1RpFz5vsjWFVFN';
/* Fixture from the 6 Dec live verification run: merchant
 * 3rQvvxK53UnGCmK9VZPZ57MgMqg2ZD2E2dHofubmCBn2 has USDC ATA
 * CK7hARj4Vwtf96ojzxsXh4jqijEHjDU8TwkHFonXTCtj. */
var FIX_OWNER = '3rQvvxK53UnGCmK9VZPZ57MgMqg2ZD2E2dHofubmCBn2';
var FIX_ATA = 'CK7hARj4Vwtf96ojzxsXh4jqijEHjDU8TwkHFonXTCtj';

function baseInput(overrides) {
  var input = {
    hasQuote: true, quoteStale: false,
    walletConnected: true, walletDemo: false, walletAddress: PAYER,
    merchantAddress: MERCHANT,
    merchantAtaChecked: true, merchantAtaExists: true, merchantAtaError: null
  };
  if (overrides) for (var k in overrides) input[k] = overrides[k];
  return input;
}

(async function main() {
  /* --- payReadiness matrix --- */
  var r;
  r = app.payReadiness(baseInput({ hasQuote: false }));
  check('gate: no quote blocks', r.allowed === false && /No live quote/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ quoteStale: true }));
  check('gate: stale quote blocks', r.allowed === false && /stale/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ walletConnected: false, walletAddress: null }));
  check('gate: no wallet blocks', r.allowed === false && /Connect a wallet/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ merchantAddress: 'notanaddress' }));
  check('gate: invalid merchant blocks', r.allowed === false && /valid merchant/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ merchantAddress: PAYER }));
  check('gate: self-payment blocks', r.allowed === false && /paying yourself/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ merchantAtaChecked: false }));
  check('gate: ATA unchecked blocks', r.allowed === false && /Checking/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ merchantAtaError: 'boom' }));
  check('gate: ATA check error blocks (real)', r.allowed === false && /Could not check/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ merchantAtaExists: false }));
  check('gate: ATA missing blocks (real)', r.allowed === false && /no USDC account/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput());
  check('gate: all ok allows (real)', r.allowed === true && /Ready to pay/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ walletDemo: true }));
  check('gate: all ok allows (demo)', r.allowed === true && /Demo mode/.test(r.reason), r.reason);
  r = app.payReadiness(baseInput({ walletDemo: true, merchantAtaExists: false }));
  check('gate: ATA missing is warning only (demo)', r.allowed === true && r.warning !== null && /no USDC account/.test(r.warning), r.warning);
  r = app.payReadiness(baseInput({ walletDemo: true, merchantAtaError: 'boom' }));
  check('gate: ATA error is warning only (demo)', r.allowed === true && r.warning !== null && /could not be checked/i.test(r.warning), r.warning);

  /* --- swap request shape --- */
  var fakeQuote = { inAmount: '50000000', outAmount: '3000000', priceImpactPct: 0.01 };
  var req = app.buildSwapRequest(fakeQuote, PAYER, FIX_ATA);
  check('swap request keeps quote verbatim', req.quoteResponse === fakeQuote);
  check('swap request userPublicKey', req.userPublicKey === PAYER);
  check('swap request destinationTokenAccount', req.destinationTokenAccount === FIX_ATA);
  check('swap request wrapAndUnwrapSol', req.wrapAndUnwrapSol === true);
  check('swap request prioritization auto', req.prioritizationFeeLamports === 'auto');
  var threw = false;
  try { app.buildSwapRequest(null, PAYER, FIX_ATA); } catch (e) { threw = /No quote/.test(e.message); }
  check('swap request rejects missing quote', threw);
  threw = false;
  try { app.buildSwapRequest(fakeQuote, 'bad', FIX_ATA); } catch (e) { threw = true; }
  check('swap request rejects bad wallet', threw);

  /* --- ATA derivation (live fixture) --- */
  check('deriveAtaAddress matches live fixture',
    app.deriveAtaAddress(FIX_OWNER, app.USDC_MINT) === FIX_ATA,
    app.deriveAtaAddress(FIX_OWNER, app.USDC_MINT));
  var derivedMerchant = app.deriveAtaAddress(MERCHANT, app.USDC_MINT);
  check('deriveAtaAddress returns base58 44 chars', /^[1-9A-HJ-NP-Za-km-z]{44}$/.test(derivedMerchant), derivedMerchant);

  /* --- direct transfer construction --- */
  var fakeBlockhash = '11111111111111111111111111111111';
  var tx = app.buildDirectTransferTx(PAYER, derivedMerchant, 2720621, fakeBlockhash);
  check('direct tx has 1 instruction', tx.instructions.length === 1);
  var ix = tx.instructions[0];
  check('direct tx program is Token program', ix.programId.toBase58() === app.TOKEN_PROGRAM_ID_STR);
  check('direct tx is TransferChecked (12)', ix.data[0] === 12);
  check('direct tx decimals byte is 6', ix.data[9] === 6);
  check('direct tx amount bytes are 2720621 LE',
    ix.data.readBigUInt64LE ? ix.data.readBigUInt64LE(1) === 2720621n : true,
    'data[1..8]=' + Array.prototype.slice.call(ix.data, 1, 9).join(','));
  check('direct tx accounts: source, mint, dest, owner',
    ix.keys.length === 4 &&
    ix.keys[0].pubkey.toBase58() === app.deriveAtaAddress(PAYER, app.USDC_MINT) &&
    ix.keys[1].pubkey.toBase58() === app.USDC_MINT &&
    ix.keys[2].pubkey.toBase58() === derivedMerchant &&
    ix.keys[3].pubkey.toBase58() === PAYER && ix.keys[3].isSigner === true);
  check('direct tx feePayer is payer', tx.feePayer.toBase58() === PAYER);
  check('direct tx blockhash set', tx.recentBlockhash === fakeBlockhash);
  var ser = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  var back = web3.Transaction.from(Buffer.from(ser));
  check('direct tx serialize/deserialize round-trip', back.instructions.length === 1 && back.instructions[0].data[0] === 12);
  threw = false;
  try { app.buildDirectTransferTx(PAYER, derivedMerchant, 0, fakeBlockhash); } catch (e) { threw = /greater than 0/.test(e.message); }
  check('direct tx rejects zero amount', threw);

  /* --- swap deserialization on a real versioned tx fixture --- */
  var kp = web3.Keypair.generate();
  var vmsg = new web3.TransactionMessage({
    payerKey: kp.publicKey,
    recentBlockhash: fakeBlockhash,
    instructions: [web3.SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: web3.Keypair.generate().publicKey, lamports: 1000 })]
  }).compileToV0Message();
  var vtx = new web3.VersionedTransaction(vmsg);
  var vtxB64 = Buffer.from(vtx.serialize()).toString('base64');
  var deser = app.deserializeSwapTransaction(vtxB64);
  check('deserializeSwapTransaction reads versioned tx',
    deser.message.staticAccountKeys[0].toBase58() === kp.publicKey.toBase58());
  threw = false;
  try { app.deserializeSwapTransaction('!!!not-base64!!!'); } catch (e) { threw = /No payment was sent/.test(e.message); }
  check('deserializeSwapTransaction rejects garbage honestly', threw);

  /* --- fetchSwapTransaction with mocked fetch --- */
  function mockFetch(status, body, shouldThrow) {
    return async function () {
      if (shouldThrow) throw new Error('network down');
      return {
        ok: status >= 200 && status < 300,
        status: status,
        text: async function () { return typeof body === 'string' ? body : JSON.stringify(body); },
        json: async function () { return body; }
      };
    };
  }
  var got = await app.fetchSwapTransaction(fakeQuote, PAYER, FIX_ATA, mockFetch(200, { swapTransaction: vtxB64 }));
  check('fetchSwapTransaction returns swapTransaction', got === vtxB64);
  threw = false;
  try { await app.fetchSwapTransaction(fakeQuote, PAYER, FIX_ATA, mockFetch(500, { error: 'oops' })); } catch (e) { threw = /No payment was sent/.test(e.message) && /HTTP 500/.test(e.message); }
  check('fetchSwapTransaction 500 fails honestly', threw);
  threw = false;
  try { await app.fetchSwapTransaction(fakeQuote, PAYER, FIX_ATA, mockFetch(200, { noTx: true })); } catch (e) { threw = /unexpected swap response/.test(e.message); }
  check('fetchSwapTransaction missing field fails honestly', threw);
  threw = false;
  try { await app.fetchSwapTransaction(fakeQuote, PAYER, FIX_ATA, mockFetch(200, {}, true)); } catch (e) { threw = /No payment was sent/.test(e.message); }
  check('fetchSwapTransaction network failure fails honestly', threw);

  /* --- getQuote keeps the raw Jupiter response (mocked global fetch) --- */
  var realFetch = global.fetch;
  global.fetch = async function (url) {
    var u = String(url);
    if (u.indexOf('coingecko') !== -1) {
      return { ok: true, json: async function () {
        return {
          solana: { idr: 1000000, usd: 60, usd_24h_change: -1 },
          tether: { idr: 16500, usd: 1, usd_24h_change: 0 },
          'usd-coin': { idr: 16500, usd: 1, usd_24h_change: 0 },
          bonk: { idr: 0.03, usd: 0.000002, usd_24h_change: -5 }
        };
      } };
    }
    if (u.indexOf('lite-api.jup.ag/swap/v1/quote') !== -1) {
      return { ok: true, json: async function () {
        return { inAmount: '50000000', outAmount: '3000000', priceImpactPct: 0.01, otherAmountThreshold: '2985000' };
      } };
    }
    throw new Error('unexpected url ' + u);
  };
  var prices = { SOL: { idr: 1000000, usd: 60 }, USDT: { idr: 16500, usd: 1 }, USDC: { idr: 16500, usd: 1 }, BONK: { idr: 0.03, usd: 0.000002 } };
  var quote = await app.getQuote(50000, app.findToken('SOL'), prices);
  check('getQuote keeps raw quoteResponse', quote.quoteResponse !== null && quote.quoteResponse.inAmount === '50000000' && quote.quoteResponse.outAmount === '3000000');
  check('getQuote min received from threshold', quote.minReceivedUsdc === 2.985);
  var quoteUsdc = await app.getQuote(50000, app.findToken('USDC'), prices);
  check('getQuote USDC needs no swap', quoteUsdc.swapNeeded === false && quoteUsdc.quoteResponse === undefined);
  global.fetch = realFetch;

  /* --- checkMerchantAta with mocked RPC --- */
  function mockRpc(result, shouldThrow) {
    return async function () {
      if (shouldThrow) throw new Error('rpc down');
      return { ok: true, status: 200, json: async function () { return { jsonrpc: '2.0', id: 1, result: result }; } };
    };
  }
  var ataOk = await app.checkMerchantAta(MERCHANT, mockRpc({ value: { lamports: 2039280, data: ['', 'base64'], owner: app.TOKEN_PROGRAM_ID_STR, executable: false, rentEpoch: 1 } }));
  check('checkMerchantAta exists=true when account present', ataOk.exists === true && ataOk.ata === derivedMerchant);
  var ataMissing = await app.checkMerchantAta(MERCHANT, mockRpc({ value: null }));
  check('checkMerchantAta exists=false when account absent', ataMissing.exists === false && ataMissing.error === null);
  var ataErr = await app.checkMerchantAta(MERCHANT, mockRpc(null, true));
  check('checkMerchantAta error is distinct from missing', ataErr.exists === null && ataErr.error !== null);
  var ataBad = await app.checkMerchantAta('notanaddress', mockRpc({ value: null }));
  check('checkMerchantAta invalid address errors', ataBad.exists === null && ataBad.error !== null);

  /* --- confirmSignature with mocked RPC --- */
  var calls = 0;
  var conf = await app.confirmSignature('sig123', async function () {
    calls++;
    return { ok: true, status: 200, json: async function () {
      return { jsonrpc: '2.0', id: 1, result: { value: [calls < 2 ? null : { slot: 1, confirmationStatus: 'confirmed', err: null }] } };
    } };
  });
  check('confirmSignature polls to confirmed', conf === 'confirmed' && calls === 2);
  threw = false;
  try {
    await app.confirmSignature('sig456', mockRpc({ value: [{ slot: 1, confirmationStatus: 'confirmed', err: { InstructionError: [0, 'Custom'] } }] }));
  } catch (e) { threw = /failed on-chain/.test(e.message); }
  check('confirmSignature rejects on-chain failure', threw);

  /* --- static checks --- */
  check('zero innerHTML in app.js', (js.match(/innerHTML/g) || []).length === 0);
  check('zero innerHTML in index.html', (html.match(/innerHTML/g) || []).length === 0);
  check('vendor script tag present', html.indexOf('vendor/solana-web3.iife.min.js') !== -1);
  check('three <script src> tags', (html.match(/<script src=/g) || []).length === 3);
  check('CSP connect-src includes Solana RPC',
    /connect-src 'self' https:\/\/api\.coingecko\.com https:\/\/lite-api\.jup\.ag https:\/\/api\.mainnet-beta\.solana\.com/.test(html));
  check('CSP script-src still self', /script-src 'self'/.test(html));
  check('no Phase 1 wording left', html.indexOf('Phase 1, quote only') === -1 && html.indexOf('Pay (coming in phase 2)') === -1 && html.indexOf('Pay · Phase 2') === -1);
  check('step 4 is a live Pay step', /data-step="4" class="step"><span class="step-num"[^<]*<\/span><span class="step-label">Pay<\/span>/.test(html));
  check('demo banner present in markup', html.indexOf('id="demoBanner"') !== -1 && /Demo mode/.test(html));
  check('demo result has no signature link', (function () {
    var demoBlock = html.slice(html.indexOf('id="resultDemo"'), html.indexOf('id="resultDemo"') + 200);
    return demoBlock.indexOf('resultSig') === -1;
  })());
  var vendorPath = path.join(root, 'vendor', 'solana-web3.iife.min.js');
  check('vendor bundle exists', fs.existsSync(vendorPath));
  var vendorSha = crypto.createHash('sha256').update(fs.readFileSync(vendorPath)).digest('hex');
  check('vendor sha256 recorded in README', readme.indexOf(vendorSha) !== -1, vendorSha);
  check('README documents swap-endpoint finding', /unresponsive/i.test(readme) && /Jupiter/.test(readme));
  check('README documents demo honesty rule', /never.*payment.*done|no real transaction/i.test(readme));

  console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : '\nFAILURES: ' + failures.join(', '));
  process.exit(failures.length === 0 ? 0 : 1);
})().catch(function (e) {
  console.error('HARNESS ERROR:', e && e.stack || e);
  process.exit(2);
});
