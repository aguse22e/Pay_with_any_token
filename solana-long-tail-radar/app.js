/*
 * Solana Long-Tail Radar frontend.
 *
 * The browser never sees a CoinGecko API key. It asks api.php on the
 * same origin; the PHP proxy adds the key server-side. If the proxy
 * reports demo mode, or cannot be reached at all (static hosting),
 * the bundled sample data from sample-data.js is shown and labelled
 * "Demo data". Sample payloads copy the real CoinGecko response
 * shapes, so demo and live run through the same code below.
 */
(function (global) {
  'use strict';

  /* ---------- pure helpers (also exercised by node tests) ---------- */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function toNumber(value) {
    var n = parseFloat(value);
    return isFinite(n) ? n : null;
  }

  function bandFor(score) {
    if (score < 25) return 'Lower';
    if (score < 50) return 'Moderate';
    if (score < 75) return 'High';
    return 'Extreme';
  }

  function fmtMoney(value) {
    if (value === null || value === undefined || !isFinite(value)) return 'n/a';
    var abs = Math.abs(value);
    if (abs >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (value / 1e6).toFixed(2) + 'M';
    if (abs >= 1e3) return '$' + (value / 1e3).toFixed(1) + 'K';
    return '$' + value.toFixed(2);
  }

  function fmtPrice(price) {
    if (price === null || price === undefined || !isFinite(price)) return 'n/a';
    if (price >= 1) {
      return '$' + price.toLocaleString('en-US', {
        minimumFractionDigits: 2, maximumFractionDigits: 4
      });
    }
    var trimmed = parseFloat(price.toPrecision(3)).toFixed(10)
      .replace(/0+$/, '').replace(/\.$/, '');
    return '$' + trimmed;
  }

  function fmtPct(change) {
    if (change === null || change === undefined || !isFinite(change)) return 'n/a';
    var sign = change > 0 ? '+' : '';
    return sign + change.toFixed(2) + '%';
  }

  function fmtAge(createdAtMs, nowMs) {
    if (!createdAtMs) return 'Unknown';
    var diff = Math.max(0, nowMs - createdAtMs);
    var minutes = diff / 60000;
    if (minutes < 60) return Math.max(1, Math.round(minutes)) + 'm';
    var hours = minutes / 60;
    if (hours < 48) return Math.round(hours) + 'h';
    var days = hours / 24;
    if (days < 90) return Math.round(days) + 'd';
    if (days < 730) return Math.round(days / 30.44) + 'mo';
    return (days / 365.25).toFixed(1) + 'y';
  }

  /*
   * Risk score, 0 to 100, higher is riskier. Four components:
   * liquidity depth (40), turnover (20), 24h volatility (25) and
   * pool age (15). The same numbers are explained in the page
   * methodology section and in each token detail panel.
   */
  function scoreRisk(token, nowMs) {
    var parts = [];

    // Liquidity depth: log scale, 0 points at $1M and above,
    // full 40 at $1K and below. Market cap is the proxy when the
    // view has no pool reserve.
    var depth = token.liquidity !== null ? token.liquidity : token.marketCap;
    var depthPoints = 40;
    if (depth !== null && depth > 0) {
      depthPoints = clamp(40 * (6 - Math.log10(depth)) / 3, 0, 40);
    }
    parts.push({
      label: 'Liquidity depth',
      points: depthPoints,
      max: 40,
      detail: token.liquidity !== null
        ? 'Reserve of ' + fmtMoney(token.liquidity) + ' in this pool.'
        : 'No pool reserve in this view, so market cap of ' +
          fmtMoney(token.marketCap) + ' is the depth proxy.'
    });

    // Turnover: volume over depth. Calm near 0.3, points rise for
    // churn above it and for a stuck pool below it.
    var turnover = (depth !== null && depth > 0 && token.volume24h !== null)
      ? token.volume24h / depth : null;
    var turnoverPoints = 12;
    if (turnover !== null) {
      if (turnover >= 3) turnoverPoints = 20;
      else if (turnover >= 1) turnoverPoints = 12 + (turnover - 1) / 2 * 8;
      else if (turnover >= 0.3) turnoverPoints = 6 + (turnover - 0.3) / 0.7 * 6;
      else if (turnover >= 0.05) turnoverPoints = 10 - (turnover - 0.05) / 0.25 * 4;
      else turnoverPoints = 12;
    }
    parts.push({
      label: 'Turnover',
      points: turnoverPoints,
      max: 20,
      detail: turnover !== null
        ? '24h volume is ' + turnover.toFixed(2) + ' times the ' +
          (token.liquidity !== null ? 'liquidity.' : 'market cap proxy.')
        : 'Turnover cannot be computed from the available data.'
    });

    // Volatility: size of the 24h move, full points at 50 percent.
    var move = token.change24h !== null ? Math.abs(token.change24h) : null;
    var volatilityPoints = move !== null ? clamp(move / 50 * 25, 0, 25) : 12;
    parts.push({
      label: '24h volatility',
      points: volatilityPoints,
      max: 25,
      detail: move !== null
        ? 'Price moved ' + fmtPct(token.change24h) + ' in the last 24h.'
        : 'No 24h change available for this token.'
    });

    // Pool age: 15 points under a day old, fading to 0 at 90 days.
    // Unknown age gets a neutral 8 and is labelled as unknown.
    var agePoints;
    var ageDetail;
    if (token.createdAtMs) {
      var days = Math.max(0, (nowMs - token.createdAtMs) / 86400000);
      if (days <= 1) agePoints = 15;
      else if (days <= 7) agePoints = 15 - (days - 1) / 6 * 5;
      else if (days <= 30) agePoints = 10 - (days - 7) / 23 * 5;
      else if (days <= 90) agePoints = 5 - (days - 30) / 60 * 5;
      else agePoints = 0;
      ageDetail = 'Pool created ' + fmtAge(token.createdAtMs, nowMs) + ' ago.';
    } else {
      agePoints = 8;
      ageDetail = 'Pool age is unknown in this view, so neutral points are applied.';
    }
    parts.push({
      label: 'Pool age',
      points: agePoints,
      max: 15,
      detail: ageDetail
    });

    var total = parts.reduce(function (sum, part) { return sum + part.points; }, 0);
    var score = Math.round(clamp(total, 0, 100));
    return { score: score, band: bandFor(score), parts: parts, turnover: turnover };
  }

  /* ---------- normalization: CoinGecko shapes to one token model ---------- */

  function normalizePools(payload, nowMs) {
    var included = {};
    (payload.included || []).forEach(function (item) {
      included[item.id] = item.attributes || {};
    });
    return (payload.data || []).map(function (pool) {
      var attrs = pool.attributes || {};
      var baseId = pool.relationships && pool.relationships.base_token &&
        pool.relationships.base_token.data
        ? pool.relationships.base_token.data.id : null;
      var base = included[baseId] || {};
      var dexId = pool.relationships && pool.relationships.dex &&
        pool.relationships.dex.data
        ? pool.relationships.dex.data.id : null;
      var token = {
        key: base.address || attrs.address || pool.id,
        name: base.name || attrs.name || 'Unknown token',
        symbol: (base.symbol || '').toUpperCase(),
        pair: attrs.name || null,
        dex: dexId ? dexId.charAt(0).toUpperCase() + dexId.slice(1) : null,
        address: base.address || null,
        price: toNumber(attrs.base_token_price_usd),
        change24h: attrs.price_change_percentage
          ? toNumber(attrs.price_change_percentage.h24) : null,
        volume24h: attrs.volume_usd ? toNumber(attrs.volume_usd.h24) : null,
        liquidity: toNumber(attrs.reserve_in_usd),
        marketCap: toNumber(attrs.market_cap_usd) !== null
          ? toNumber(attrs.market_cap_usd) : toNumber(attrs.fdv_usd),
        createdAtMs: attrs.pool_created_at ? Date.parse(attrs.pool_created_at) : null
      };
      token.risk = scoreRisk(token, nowMs);
      return token;
    });
  }

  function normalizeTokens(list, nowMs) {
    return (list || []).map(function (coin) {
      var token = {
        key: coin.id,
        name: coin.name || 'Unknown token',
        symbol: (coin.symbol || '').toUpperCase(),
        pair: null,
        dex: null,
        address: null,
        price: toNumber(coin.current_price),
        change24h: toNumber(coin.price_change_percentage_24h),
        volume24h: toNumber(coin.total_volume),
        liquidity: null,
        marketCap: toNumber(coin.market_cap),
        createdAtMs: null
      };
      token.risk = scoreRisk(token, nowMs);
      return token;
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      bandFor: bandFor,
      scoreRisk: scoreRisk,
      normalizePools: normalizePools,
      normalizeTokens: normalizeTokens,
      fmtMoney: fmtMoney,
      fmtPrice: fmtPrice,
      fmtPct: fmtPct,
      fmtAge: fmtAge
    };
  }

  /* ---------- browser app ---------- */

  if (typeof document === 'undefined') return;
  var tbody = document.getElementById('tokenTableBody');
  if (!tbody) return;

  var VIEW_HINTS = {
    pools: 'Trending Solana pools from CoinGecko onchain data. Liquidity is the pool reserve, and pool age feeds the risk score.',
    newpools: 'Newly created Solana pools. Expect thin liquidity and wild first moves, which the risk score is built to surface.',
    tokens: 'Solana ecosystem tokens by market cap. This view has no pool reserve or pool age, so market cap is the depth proxy and age scores neutral points.'
  };

  var state = {
    view: 'pools',
    cache: {},
    tokens: [],
    source: 'demo',
    asOfMs: Date.now(),
    selectedKey: null,
    watchlist: loadWatchlist()
  };

  function loadWatchlist() {
    try {
      var raw = global.localStorage.getItem('radar-watchlist-v1');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch (e) {
      return new Set();
    }
  }

  function saveWatchlist() {
    try {
      global.localStorage.setItem('radar-watchlist-v1',
        JSON.stringify(Array.from(state.watchlist)));
    } catch (e) { /* private mode: watchlist lasts for the session */ }
  }

  function escapeHtml(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function sampleFor(view, note) {
    var sample = global.RADAR_SAMPLE;
    var asOfMs = Date.parse(sample.sample_as_of);
    var tokens = view === 'tokens'
      ? normalizeTokens(sample.tokens, asOfMs)
      : normalizePools(sample[view], asOfMs);
    return { tokens: tokens, source: 'demo', asOfMs: asOfMs, note: note };
  }

  function loadView(view, forceLive) {
    state.view = view;
    document.querySelectorAll('.view-tabs [data-view]').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.dataset.view === view ? 'true' : 'false');
    });
    document.getElementById('viewHint').textContent = VIEW_HINTS[view];

    if (!forceLive && state.cache[view]) {
      applyResult(view, state.cache[view]);
      return;
    }
    tbody.innerHTML = '<tr><td colspan="9">Loading radar data.</td></tr>';

    var demoForced = !forceLive &&
      new URLSearchParams(global.location.search).get('demo') === '1';
    if (demoForced) {
      finish(view, sampleFor(view,
        'Demo mode was requested in the URL, so this is the bundled sample snapshot, not live prices.'));
      return;
    }

    fetch('api.php?action=' + encodeURIComponent(view), { cache: 'no-store' })
      .then(function (response) { return response.text(); })
      .then(function (text) {
        var json = JSON.parse(text);
        if (json.source === 'live' && Array.isArray(json.data)) {
          var nowMs = Date.now();
          var tokens = view === 'tokens'
            ? normalizeTokens(json.data, nowMs)
            : normalizePools(json, nowMs);
          finish(view, { tokens: tokens, source: 'live', asOfMs: nowMs, note: null });
        } else if (json.use_bundled_sample) {
          finish(view, sampleFor(view, json.demo_note ||
            'Showing the bundled sample snapshot, not live prices.'));
        } else {
          finish(view, sampleFor(view,
            'The data proxy returned an unexpected response, so this is the bundled sample snapshot, not live prices.'));
        }
      })
      .catch(function () {
        finish(view, sampleFor(view,
          'The data proxy could not be reached, so this is the bundled sample snapshot, not live prices. Live data needs the PHP proxy with a CoinGecko key configured on the server.'));
      });
  }

  function finish(view, result) {
    state.cache[view] = result;
    if (state.view === view) applyResult(view, result);
  }

  function applyResult(view, result) {
    state.tokens = result.tokens;
    state.source = result.source;
    state.asOfMs = result.asOfMs;

    var status = document.getElementById('sourceStatus');
    var banner = document.getElementById('demoBanner');
    if (result.source === 'live') {
      status.textContent = 'Live CoinGecko data';
      status.classList.remove('is-demo');
      banner.hidden = true;
      document.getElementById('updatedAt').textContent =
        'Updated ' + new Date(result.asOfMs).toLocaleTimeString([], {
          hour: '2-digit', minute: '2-digit'
        });
    } else {
      status.textContent = 'Demo data';
      status.classList.add('is-demo');
      banner.hidden = false;
      document.getElementById('demoNote').textContent = result.note || '';
      document.getElementById('updatedAt').textContent =
        'Sample snapshot, ' + new Date(result.asOfMs).toLocaleDateString([], {
          day: 'numeric', month: 'short', year: 'numeric'
        });
    }
    render();
  }

  function currentFilters() {
    return {
      search: document.getElementById('searchInput').value.trim().toLowerCase(),
      band: document.getElementById('bandSelect').value,
      minLiquidity: toNumber(document.getElementById('minLiquidity').value),
      sort: document.getElementById('sortSelect').value,
      watchlistOnly: document.getElementById('watchlistOnly').checked
    };
  }

  function visibleTokens() {
    var f = currentFilters();
    var list = state.tokens.filter(function (token) {
      if (f.watchlistOnly && !state.watchlist.has(token.key)) return false;
      if (f.band !== 'all' && token.risk.band !== f.band) return false;
      if (f.minLiquidity !== null) {
        var depth = token.liquidity !== null ? token.liquidity : token.marketCap;
        if (depth === null || depth < f.minLiquidity) return false;
      }
      if (f.search) {
        var haystack = (token.name + ' ' + token.symbol + ' ' +
          (token.pair || '')).toLowerCase();
        if (haystack.indexOf(f.search) === -1) return false;
      }
      return true;
    });

    function by(field, direction) {
      return function (a, b) {
        var av = field(a), bv = field(b);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return (av - bv) * direction;
      };
    }
    var sorters = {
      risk_desc: by(function (t) { return t.risk.score; }, -1),
      risk_asc: by(function (t) { return t.risk.score; }, 1),
      volume_desc: by(function (t) { return t.volume24h; }, -1),
      change_desc: by(function (t) { return t.change24h; }, -1),
      change_asc: by(function (t) { return t.change24h; }, 1),
      liquidity_desc: by(function (t) {
        return t.liquidity !== null ? t.liquidity : t.marketCap;
      }, -1),
      newest: by(function (t) { return t.createdAtMs; }, -1)
    };
    return list.sort(sorters[f.sort] || sorters.risk_desc);
  }

  function render() {
    var list = visibleTokens();
    document.getElementById('resultCount').textContent =
      'Showing ' + list.length + ' of ' + state.tokens.length + ' tokens. ' +
      state.watchlist.size + ' on your watchlist.';

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9">No tokens match the current ' +
        'search and filters. Clear a filter or untick watchlist only.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (token) {
      var watched = state.watchlist.has(token.key);
      var changeClass = token.change24h === null ? ''
        : (token.change24h >= 0 ? 'up' : 'down');
      return '<tr data-key="' + escapeHtml(token.key) + '"' +
        (token.key === state.selectedKey ? ' class="selected"' : '') + '>' +
        '<td><span class="token-name">' + escapeHtml(token.symbol) + '</span> ' +
          escapeHtml(token.name) +
          (token.pair ? '<br><span class="token-sub">' + escapeHtml(token.pair) +
            (token.dex ? ' on ' + escapeHtml(token.dex) : '') + '</span>' : '') +
        '</td>' +
        '<td class="num">' + fmtPrice(token.price) + '</td>' +
        '<td class="num ' + changeClass + '">' + fmtPct(token.change24h) + '</td>' +
        '<td class="num">' + fmtMoney(token.volume24h) + '</td>' +
        '<td class="num">' + (token.liquidity !== null
          ? fmtMoney(token.liquidity) : 'n/a') + '</td>' +
        '<td class="num">' + fmtMoney(token.marketCap) + '</td>' +
        '<td class="num">' + fmtAge(token.createdAtMs, state.asOfMs) + '</td>' +
        '<td class="num"><span class="risk-score">' + token.risk.score + '</span>' +
          '<span class="band band-' + token.risk.band.toLowerCase() + '">' +
          token.risk.band + '</span></td>' +
        '<td><button type="button" class="watch-btn" data-watch="' +
          escapeHtml(token.key) + '" aria-pressed="' + watched + '" ' +
          'aria-label="' + (watched ? 'Remove ' : 'Add ') +
          escapeHtml(token.symbol) + (watched ? ' from' : ' to') +
          ' watchlist">' + (watched ? '★' : '☆') + '</button></td>' +
        '</tr>';
    }).join('');
  }

  function selectToken(key) {
    state.selectedKey = key;
    var token = state.tokens.filter(function (t) { return t.key === key; })[0];
    render();
    if (!token) return;

    document.getElementById('detailEmpty').hidden = true;
    var body = document.getElementById('detailBody');
    body.hidden = false;
    document.getElementById('detailName').textContent =
      token.name + ' (' + token.symbol + ')';
    document.getElementById('detailSub').textContent = token.pair
      ? token.pair + ' pool' + (token.dex ? ' on ' + token.dex : '')
      : 'Solana ecosystem token';
    document.getElementById('detailScore').textContent = token.risk.score;
    var bandEl = document.getElementById('detailBand');
    bandEl.textContent = token.risk.band + ' risk';
    bandEl.className = 'band band-' + token.risk.band.toLowerCase();

    var rows = [
      ['Price', fmtPrice(token.price)],
      ['24h change', fmtPct(token.change24h)],
      ['Volume 24h', fmtMoney(token.volume24h)],
      ['Liquidity', token.liquidity !== null ? fmtMoney(token.liquidity) : 'Not in this view'],
      ['Market cap', fmtMoney(token.marketCap)],
      ['Pool age', fmtAge(token.createdAtMs, state.asOfMs)],
      ['Turnover', token.risk.turnover !== null
        ? token.risk.turnover.toFixed(2) + 'x' : 'n/a']
    ];
    var grid = rows.map(function (row) {
      return '<div><dt>' + row[0] + '</dt><dd>' + escapeHtml(row[1]) + '</dd></div>';
    }).join('');
    if (token.address) {
      grid += '<div><dt>Token address</dt><dd class="address" title="' +
        escapeHtml(token.address) + '">' +
        escapeHtml(token.address.slice(0, 6) + '...' + token.address.slice(-6)) +
        '</dd></div>';
    }
    document.getElementById('detailGrid').innerHTML = grid;

    document.getElementById('detailParts').innerHTML = token.risk.parts.map(function (part) {
      var pct = clamp(part.points / part.max * 100, 0, 100);
      return '<div class="part">' +
        '<div class="part-head"><span>' + part.label + '</span>' +
        '<span>' + part.points.toFixed(1) + ' / ' + part.max + '</span></div>' +
        '<div class="part-bar"><div class="part-fill' +
        (pct >= 66 ? ' hot' : '') + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<p class="part-detail">' + escapeHtml(part.detail) + '</p></div>';
    }).join('');

    updateDetailWatchButton(token);
    if (global.innerWidth <= 1024) {
      document.getElementById('detail').scrollIntoView({ behavior: 'smooth' });
    }
  }

  function updateDetailWatchButton(token) {
    var btn = document.getElementById('detailWatchBtn');
    var watched = state.watchlist.has(token.key);
    btn.textContent = watched
      ? 'Remove ' + token.symbol + ' from watchlist'
      : 'Add ' + token.symbol + ' to watchlist';
    btn.onclick = function () { toggleWatch(token.key); };
  }

  function toggleWatch(key) {
    if (state.watchlist.has(key)) state.watchlist.delete(key);
    else state.watchlist.add(key);
    saveWatchlist();
    render();
    var token = state.tokens.filter(function (t) { return t.key === key; })[0];
    if (token && key === state.selectedKey) updateDetailWatchButton(token);
  }

  /* ---------- events ---------- */

  document.querySelectorAll('.view-tabs [data-view]').forEach(function (btn) {
    btn.addEventListener('click', function () { loadView(btn.dataset.view, false); });
  });
  ['searchInput', 'bandSelect', 'minLiquidity', 'sortSelect', 'watchlistOnly']
    .forEach(function (id) {
      document.getElementById(id).addEventListener('input', render);
      document.getElementById(id).addEventListener('change', render);
    });
  document.getElementById('refreshBtn').addEventListener('click', function () {
    delete state.cache[state.view];
    loadView(state.view, true);
  });
  document.getElementById('tryLiveBtn').addEventListener('click', function () {
    delete state.cache[state.view];
    loadView(state.view, true);
  });
  tbody.addEventListener('click', function (event) {
    var watchBtn = event.target.closest('[data-watch]');
    if (watchBtn) {
      toggleWatch(watchBtn.dataset.watch);
      return;
    }
    var row = event.target.closest('tr[data-key]');
    if (row) selectToken(row.dataset.key);
  });

  loadView('pools', false);
})(typeof window !== 'undefined' ? window : globalThis);
