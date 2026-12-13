/* Pro/security verification for the Long Tail app.
 * Payment-link rejection cases, self-payment guard, BigInt exactness,
 * stale-quote rule, plus static checks: zero innerHTML, HTML/JS/CSS
 * separation in index.html, CSP scope, and every DOM id the JS needs.
 * (Recreated 6 Dec 2026 after a /tmp wipe; now lives in the project so
 * it survives restarts. Equivalent to the original /tmp script.) */
'use strict';
var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');
var app = require(path.join(root, 'app.js'));

var failures = [];
function check(name, ok, detail) {
  console.log((ok ? '  ok - ' : '  FAIL - ') + name + (detail !== undefined ? ' (' + detail + ')' : ''));
  if (!ok) failures.push(name);
}

var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

/* --- payment-link rejection cases (11) --- */
var VALID_ADDR = 'HrwDXdSJmNMr2PxeoWcyxPdd6wdnmt5ADG33gMbzWuWg';
var rejectCases = [
  ['bad to address', '?to=notanaddress&amount=1000'],
  ['to too short (31 chars)', '?to=1111111111111111111111111111111&amount=1000'],
  ['amount zero', '?to=' + VALID_ADDR + '&amount=0'],
  ['amount negative', '?to=' + VALID_ADDR + '&amount=-5'],
  ['amount too large', '?to=' + VALID_ADDR + '&amount=1000000000001'],
  ['bad currency', '?to=' + VALID_ADDR + '&amount=1000&currency=EUR'],
  ['bad token', '?to=' + VALID_ADDR + '&amount=1000&token=DOGE'],
  ['duplicate param', '?amount=1000&amount=2000'],
  ['malformed param', '?amount'],
  ['unknown param', '?foo=bar'],
  ['undecodable param', '?amount=%E0%A4%A']
];
for (var i = 0; i < rejectCases.length; i++) {
  var r = app.parsePaymentLink(rejectCases[i][1]);
  check('reject: ' + rejectCases[i][0], r.ok === false, r.errors.join(' | '));
}
var empty = app.parsePaymentLink('');
check('empty link ok+empty', empty.ok === true && empty.empty === true);
var good = app.parsePaymentLink('?to=' + VALID_ADDR + '&amount=75000&currency=IDR&product=Teh%20Melati&token=BONK');
check('valid link parses', good.ok === true && good.params.amount === 75000 &&
  good.params.product === 'Teh Melati' && good.params.token === 'BONK' && good.params.to === VALID_ADDR);
var usd = app.parsePaymentLink('?amount=5&currency=USD');
check('USD currency kept', usd.ok === true && usd.params.currency === 'USD');

/* --- guards & exactness --- */
check('isSelfPayment same addr', app.isSelfPayment(VALID_ADDR, VALID_ADDR) === true);
check('isSelfPayment different addr', app.isSelfPayment(VALID_ADDR, '95xEM8t9Pvrvrh7GfhYuHy9dJxuhCw1RpFz5vsjWFVFN') === false);
check('isSelfPayment empty', app.isSelfPayment('', VALID_ADDR) === false);
check('BigInt exact beyond 2^53', app.baseUnitsToDecimalString(9007199254740993n, 6) === '9007199254.740993');
check('baseUnitsToDecimalString 2720621/6', app.baseUnitsToDecimalString(2720621, 6) === '2.720621');
var now = Date.now();
check('stale: 30s fresh', app.isQuoteStale(now - 30000, now) === false);
check('stale: 61s stale', app.isQuoteStale(now - 61000, now) === true);
check('stale: null lastQuoteAt', app.isQuoteStale(null, now) === true);
check('pay button disabled in markup (starts disabled; JS enables it)', /<button id="payBtn"[^>]*disabled>/.test(html));

/* --- static checks --- */
check('zero innerHTML in app.js', (js.match(/innerHTML/g) || []).length === 0);
check('zero innerHTML in index.html', (html.match(/innerHTML/g) || []).length === 0);
check('no <style> in index.html', (html.match(/<style/gi) || []).length === 0);
check('no inline <script> in index.html', (html.match(/<script(?![^>]*src)/gi) || []).length === 0);
check('three <script src> tags (config, vendor web3, app)', (html.match(/<script src=/g) || []).length === 3);
check('no style="" attrs in index.html', (html.match(/ style="/g) || []).length === 0);
check('no on* handlers in index.html', (html.match(/ on(click|input|change|submit|load)=/gi) || []).length === 0);
check('CSP connect-src: CoinGecko (keyless + pro onchain) + Jupiter + Solana RPC',
  /connect-src 'self' https:\/\/api\.coingecko\.com https:\/\/pro-api\.coingecko\.com https:\/\/lite-api\.jup\.ag https:\/\/api\.mainnet-beta\.solana\.com/.test(html));
check('CSP script-src self', /script-src 'self'/.test(html));

/* every id the JS looks up must exist in the HTML */
var ids = {};
var m;
var re = /\$\('([^']+)'\)/g;
while ((m = re.exec(js)) !== null) ids[m[1]] = true;
var missing = [];
Object.keys(ids).sort().forEach(function (id) {
  if (html.indexOf('id="' + id + '"') === -1) missing.push(id);
});
check('all ' + Object.keys(ids).length + ' DOM ids exist in index.html', missing.length === 0,
  missing.length ? 'missing: ' + missing.join(', ') : 'all present');
check('step 4 is a live Pay step (phase 2)', /data-step="4" class="step"><span class="step-num"[^<]*<\/span><span class="step-label">Pay<\/span>/.test(html));
check('payment disclaimer visible', /Payments on mainnet are real and cannot be reversed/.test(html));
check('demo honesty line visible', /Demo mode sends no real transaction/.test(html));
check('CoinGecko attribution visible', /Data by CoinGecko/.test(html));

/* --- composition rebuild checks (Wise-led, 5 Dec night) --- */
check('adaptive price used for token prices', js.indexOf('formatPriceIdr(p.idr)') !== -1);
check('adaptive price used for rate line', js.indexOf('formatPriceIdr(price.idr)') !== -1);
check('hero amount never wraps', /\.fig-amount\s*\{[^}]*white-space:\s*nowrap/.test(css));
check('hero amount scales with clamp', /\.fig-amount\s*\{[^}]*clamp\(/.test(css));

/* --- light-editorial direction checks (5 Dec, replaces Wise-era checks) --- */
check('no chapter numbers in markup', html.indexOf('chapter-num') === -1);
check('no footer wordmark element', html.indexOf('wordmark') === -1);
check('no uppercase text-transform in CSS', css.indexOf('text-transform: uppercase') === -1);
check('serif display face for figures', /\.fig-amount\s*\{[^}]*font-family:\s*var\(--font-display\)/.test(css));
check('token marks are 20px brand marks', /\.token-mark\s*\{[^}]*width:\s*20px/.test(css));
check('token mark classes present', /mark-sol/.test(html) && /mark-usdt/.test(html) && /mark-usdc/.test(html) && /mark-bonk/.test(html));
check('single centred column (.wrap max-width 640px, auto margins)', /\.wrap\s*\{[^}]*max-width:\s*640px[^}]*margin:\s*0 auto/.test(css));
check('no blue AI gradient left', css.indexOf('#5b8cff') === -1 && css.indexOf('#8a6cff') === -1);
check('steps rail has connecting line', css.indexOf('.steps ol::before') !== -1);

console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : '\nFAILURES: ' + failures.join(', '));
process.exit(failures.length === 0 ? 0 : 1);
