/* Quote-engine verification for the Long Tail app (recreated 6 Dec 2026
 * after a /tmp wipe; equivalent to the original /tmp script).
 * Fetches LIVE CoinGecko prices + Jupiter quotes through the app's own
 * exported functions and checks the IDR 50,000 example end to end. */
'use strict';
var path = require('path');
var app = require(path.join(__dirname, '..', 'app.js'));

var failures = [];
function check(name, ok, detail) {
  console.log((ok ? '  ok - ' : '  FAIL - ') + name + (detail !== undefined ? ' (' + detail + ')' : ''));
  if (!ok) failures.push(name);
}
function inRange(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }

(async () => {
  var prices;
  try {
    prices = await app.fetchPrices();
  } catch (e) {
    console.log('  FAIL - fetchPrices threw: ' + e.message);
    process.exit(1);
  }
  for (var i = 0; i < app.TOKENS.length; i++) {
    var sym = app.TOKENS[i].symbol;
    var p = prices[sym];
    check('live price ' + sym, !!p && inRange(p.idr, 0.0000001, 1e9),
      p ? 'Rp' + p.idr : 'no price');
  }

  var base = app.computeQuote(50000, app.findToken('USDC'), prices);
  check('IDR 50,000 -> USDC in range 2..4', !!base && inRange(base.usdcAmount, 2, 4),
    base ? String(base.usdcAmount) : 'no quote');

  var specs = [
    { sym: 'SOL', amount: [0.01, 0.2] },
    { sym: 'USDT', amount: [2, 4] },
    { sym: 'USDC', amount: [2, 4] },
    { sym: 'BONK', amount: [1e6, 2e6] },
  ];
  for (var j = 0; j < specs.length; j++) {
    var spec = specs[j];
    var token = app.findToken(spec.sym);
    var q = await app.getQuote(50000, token, prices);
    check(spec.sym + ' tokenAmount in range', inRange(q.tokenAmount, spec.amount[0], spec.amount[1]),
      String(q.tokenAmount));
    check(spec.sym + ' outUsdc sane', inRange(q.outUsdc, 2, 4), String(q.outUsdc));
    if (spec.sym === 'USDC') {
      check('USDC no swap (direct)', q.swapNeeded === false && q.outUsdc === q.usdcAmount);
    } else {
      check(spec.sym + ' min received ~0.5% below out',
        typeof q.minReceivedUsdc === 'number' &&
        q.minReceivedUsdc <= q.outUsdc * 0.9961 && q.minReceivedUsdc >= q.outUsdc * 0.9939,
        'min ' + q.minReceivedUsdc + ' vs out ' + q.outUsdc);
      check(spec.sym + ' price impact < 2%',
        typeof q.priceImpactPct === 'number' && q.priceImpactPct >= 0 && q.priceImpactPct < 2,
        String(q.priceImpactPct) + '%');
    }
  }

  check('verdict deep <0.5%', app.liquidityVerdict(0.1).level === 'deep');
  check('verdict ok <2%', app.liquidityVerdict(1).level === 'ok');
  check('verdict thin >=2%', app.liquidityVerdict(5).level === 'thin');
  check('verdict direct null', app.liquidityVerdict(null).level === 'direct');
  check('baseUnitsToDecimalString 2720621/6', app.baseUnitsToDecimalString(2720621, 6) === '2.720621');
  check('formatIdr 50000', app.formatIdr(50000) === 'Rp50,000', app.formatIdr(50000));
  check('formatPriceIdr tiny BONK 0.0302 (Rp0.0302)', app.formatPriceIdr(0.0302) === 'Rp0.0302',
    app.formatPriceIdr(0.0302));
  check('formatPriceIdr SOL 998214 (Rp998,214)', app.formatPriceIdr(998214) === 'Rp998,214',
    app.formatPriceIdr(998214));
  check('formatPriceIdr USDT 18369 (Rp18,369)', app.formatPriceIdr(18369) === 'Rp18,369',
    app.formatPriceIdr(18369));
  check('formatPriceUsd tiny 0.00000165 ($0.00000165)', app.formatPriceUsd(0.00000165) === '$0.00000165',
    app.formatPriceUsd(0.00000165));
  check('formatPriceUsd 54.29 ($54.29)', app.formatPriceUsd(54.29) === '$54.29',
    app.formatPriceUsd(54.29));

  console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : '\nFAILURES: ' + failures.join(', '));
  process.exit(failures.length === 0 ? 0 : 1);
})().catch((e) => { console.error('ERROR:', e); process.exit(1); });
