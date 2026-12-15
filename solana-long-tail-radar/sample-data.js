/*
 * Bundled sample data for Solana Long-Tail Radar.
 *
 * This is a fixed, invented snapshot used when no CoinGecko API key
 * is configured on the server, or when the PHP proxy is unreachable
 * (for example on static hosting). It is NOT live prices, and the
 * UI labels it "Demo data" whenever it is shown.
 *
 * The shapes below copy the real CoinGecko API v3 responses on
 * purpose: trending/new pools use the onchain (GeckoTerminal) pool
 * shape, ecosystem tokens use the /coins/markets shape. Demo mode
 * therefore runs through the exact same parsing and risk-scoring
 * code as live mode.
 *
 * sample_as_of pins the snapshot date so pool ages, and therefore
 * risk scores, stay stable whenever the demo is opened.
 */

(function (global) {
  'use strict';

  var SAMPLE_AS_OF = '2026-12-14T12:00:00Z';
  var WSOL = 'So11111111111111111111111111111111111111112';
  var USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

  function token(name, symbol, address) {
    return {
      id: 'solana_' + address,
      type: 'token',
      attributes: { name: name, symbol: symbol, address: address }
    };
  }

  // Builds one pool object in the onchain API shape. All numeric
  // fields are strings there, so they are strings here too.
  function pool(base, quoteSymbol, quoteAddress, dex, price, change24h,
                volume24h, reserveUsd, marketCapUsd, createdAt) {
    var poolAddress = 'DemoPool' + base.attributes.symbol +
      '1111111111111111111111111111111';
    return {
      id: 'solana_' + poolAddress,
      type: 'pool',
      attributes: {
        name: base.attributes.symbol + ' / ' + quoteSymbol,
        address: poolAddress,
        base_token_price_usd: String(price),
        price_change_percentage: { h24: String(change24h) },
        volume_usd: { h24: String(volume24h) },
        reserve_in_usd: String(reserveUsd),
        fdv_usd: String(Math.round(marketCapUsd * 1.15)),
        market_cap_usd: String(marketCapUsd),
        pool_created_at: createdAt
      },
      relationships: {
        base_token: { data: { id: base.id, type: 'token' } },
        quote_token: { data: { id: 'solana_' + quoteAddress, type: 'token' } },
        dex: { data: { id: dex, type: 'dex' } }
      }
    };
  }

  var SOL = token('Solana', 'SOL', WSOL);
  var USDCT = token('USD Coin', 'USDC', USDC);
  var KOPI = token('Kopi Token', 'KOPI', 'DemoKopi1111111111111111111111111111111111');
  var GARDA = token('Garuda Chain', 'GARDA', 'DemoGarda111111111111111111111111111111111');
  var NUSA = token('Nusantara Pay', 'NUSA', 'DemoNusa11111111111111111111111111111111111');
  var BTK = token('Batik', 'BTK', 'DemoBatik1111111111111111111111111111111111');
  var RNDG = token('Rendang', 'RNDG', 'DemoRendang11111111111111111111111111111111');
  var SATE = token('SateSwap', 'SATE', 'DemoSate111111111111111111111111111111111111');
  var WYNG = token('Wayang', 'WYNG', 'DemoWayang111111111111111111111111111111111');
  var KMDO = token('Komodo', 'KMDO', 'DemoKomodo111111111111111111111111111111111');
  var MRPI = token('Merapi', 'MRPI', 'DemoMerapi111111111111111111111111111111111');
  var BRMO = token('Bromo', 'BRMO', 'DemoBromo1111111111111111111111111111111111');
  var TOBA = token('Toba', 'TOBA', 'DemoToba111111111111111111111111111111111111');
  var RAJA = token('Raja Ampat', 'RAJA', 'DemoRaja111111111111111111111111111111111111');
  var SNDA = token('Sunda Strait', 'SNDA', 'DemoSunda11111111111111111111111111111111111');
  var BRNO = token('Borneo', 'BRNO', 'DemoBorneo111111111111111111111111111111111');
  var PNDA = token('Panda Solana', 'PNDA', 'DemoPanda11111111111111111111111111111111111');

  var trendingPools = {
    data: [
      pool(SOL, 'USDC', USDC, 'raydium', 168.90, 4.10, 31500000, 48200000, 92000000000, '2021-03-18T00:00:00Z'),
      pool(TOBA, 'USDC', USDC, 'orca', 1.284, 0.90, 1100000, 3900000, 86400000, '2024-05-08T10:20:00Z'),
      pool(NUSA, 'USDC', USDC, 'raydium', 0.642, 2.40, 905000, 2600000, 51200000, '2024-11-20T07:45:00Z'),
      pool(KOPI, 'SOL', WSOL, 'raydium', 0.01842, 6.80, 642000, 1840000, 22100000, '2025-06-14T09:12:00Z'),
      pool(KMDO, 'SOL', WSOL, 'meteora', 0.731, 1.80, 240000, 1120000, 19800000, '2025-02-11T14:03:00Z'),
      pool(GARDA, 'SOL', WSOL, 'raydium', 0.0965, -3.20, 388000, 920000, 12400000, '2025-09-02T11:37:00Z'),
      pool(BRNO, 'SOL', WSOL, 'orca', 0.214, -1.40, 129000, 640000, 9100000, '2025-12-01T08:26:00Z'),
      pool(BRMO, 'SOL', WSOL, 'raydium', 0.00318, -18.90, 1280000, 412000, 4600000, '2026-11-30T16:54:00Z'),
      pool(BTK, 'SOL', WSOL, 'raydium', 0.00124, 22.60, 512000, 310000, 3700000, '2026-10-28T05:19:00Z'),
      pool(SNDA, 'SOL', WSOL, 'meteora', 0.0471, 9.70, 74000, 196000, 2800000, '2026-09-21T12:48:00Z'),
      pool(RNDG, 'SOL', WSOL, 'raydium', 0.000862, -11.40, 96000, 148000, 1900000, '2026-11-19T20:31:00Z'),
      pool(SATE, 'SOL', WSOL, 'raydium', 0.000431, 41.90, 274000, 86000, 980000, '2026-12-06T09:07:00Z'),
      pool(WYNG, 'SOL', WSOL, 'orca', 0.0128, -6.10, 18000, 54000, 760000, '2026-08-15T15:42:00Z'),
      pool(PNDA, 'SOL', WSOL, 'raydium', 0.000198, -24.80, 9600, 37000, 410000, '2026-12-01T18:23:00Z'),
      pool(MRPI, 'SOL', WSOL, 'raydium', 0.0000874, 67.30, 88000, 23500, 260000, '2026-12-12T06:15:00Z'),
      pool(RAJA, 'SOL', WSOL, 'raydium', 0.0000412, 112.50, 41000, 9800, 118000, '2026-12-13T22:40:00Z')
    ],
    included: [SOL, USDCT, KOPI, GARDA, NUSA, BTK, RNDG, SATE, WYNG,
      KMDO, MRPI, BRMO, TOBA, RAJA, SNDA, BRNO, PNDA]
  };

  var LNTR = token('Lontar', 'LNTR', 'DemoLontar111111111111111111111111111111111');
  var CNDL = token('Cendol', 'CNDL', 'DemoCendol111111111111111111111111111111111');
  var GADO = token('Gado Gado', 'GADO', 'DemoGado111111111111111111111111111111111111');
  var KRS = token('Keris', 'KRS', 'DemoKeris11111111111111111111111111111111111');
  var SGKT = token('Songket', 'SGKT', 'DemoSongket11111111111111111111111111111111');
  var ARNK = token('Arunika', 'ARNK', 'DemoArunika11111111111111111111111111111111');

  var newPools = {
    data: [
      pool(ARNK, 'SOL', WSOL, 'raydium', 0.00216, 18.20, 64000, 92000, 1040000, '2026-12-11T19:05:00Z'),
      pool(KRS, 'SOL', WSOL, 'meteora', 0.000734, -9.60, 21000, 48000, 530000, '2026-12-12T13:28:00Z'),
      pool(SGKT, 'SOL', WSOL, 'raydium', 0.000129, 54.10, 57000, 31000, 340000, '2026-12-13T08:52:00Z'),
      pool(CNDL, 'SOL', WSOL, 'raydium', 0.0000587, 96.40, 39000, 17400, 196000, '2026-12-13T21:17:00Z'),
      pool(GADO, 'SOL', WSOL, 'raydium', 0.0000231, -38.70, 12600, 8900, 94000, '2026-12-14T03:44:00Z'),
      pool(LNTR, 'SOL', WSOL, 'raydium', 0.00000984, 171.20, 9800, 4200, 47000, '2026-12-14T09:31:00Z')
    ],
    included: [SOL, LNTR, CNDL, GADO, KRS, SGKT, ARNK]
  };

  // /coins/markets shape: a plain array. No liquidity or pool age
  // here, so the risk score uses market cap as the depth proxy and
  // marks age as unknown. The UI says so wherever it matters.
  function market(id, name, symbol, price, marketCap, volume, change24h) {
    return {
      id: id,
      symbol: symbol.toLowerCase(),
      name: name,
      current_price: price,
      market_cap: marketCap,
      total_volume: volume,
      price_change_percentage_24h: change24h,
      price_change_percentage_24h_in_currency: change24h,
      last_updated: SAMPLE_AS_OF
    };
  }

  var ecosystemTokens = [
    market('solana', 'Solana', 'SOL', 168.90, 92000000000, 4100000000, 4.10),
    market('usd-coin', 'USD Coin', 'USDC', 1.00, 71000000000, 9800000000, 0.00),
    market('demo-toba', 'Toba', 'TOBA', 1.284, 86400000, 1100000, 0.90),
    market('demo-nusa', 'Nusantara Pay', 'NUSA', 0.642, 51200000, 905000, 2.40),
    market('demo-kopi', 'Kopi Token', 'KOPI', 0.01842, 22100000, 642000, 6.80),
    market('demo-kmdo', 'Komodo', 'KMDO', 0.731, 19800000, 240000, 1.80),
    market('demo-garda', 'Garuda Chain', 'GARDA', 0.0965, 12400000, 388000, -3.20),
    market('demo-brno', 'Borneo', 'BRNO', 0.214, 9100000, 129000, -1.40),
    market('demo-btk', 'Batik', 'BTK', 0.00124, 3700000, 512000, 22.60),
    market('demo-snda', 'Sunda Strait', 'SNDA', 0.0471, 2800000, 74000, 9.70),
    market('demo-rndg', 'Rendang', 'RNDG', 0.000862, 1900000, 96000, -11.40),
    market('demo-sate', 'SateSwap', 'SATE', 0.000431, 980000, 274000, 41.90)
  ];

  var SAMPLE = {
    sample_as_of: SAMPLE_AS_OF,
    pools: trendingPools,
    newpools: newPools,
    tokens: ecosystemTokens
  };

  global.RADAR_SAMPLE = SAMPLE;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SAMPLE;
  }
})(typeof window !== 'undefined' ? window : globalThis);
