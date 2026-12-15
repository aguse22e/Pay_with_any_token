<?php
/**
 * Solana Long-Tail Radar: CoinGecko API proxy
 *
 * Why a proxy: the CoinGecko API key must never be shipped to the
 * browser. The browser only ever talks to this file (same origin);
 * this file adds the key server-side and forwards the request.
 * A leaked key disqualifies a Long Tail hackathon entry, so the key
 * lives only in server configuration, never in this repository.
 *
 * Endpoints used (CoinGecko API v3, Analyst plan during the event):
 *   GET /onchain/networks/solana/trending_pools   (action=pools)
 *   GET /onchain/networks/solana/new_pools        (action=newpools)
 *   GET /coins/markets?category=solana-ecosystem  (action=tokens)
 *
 * API key sources, in order:
 *   1. Environment variable COINGECKO_API_KEY
 *   2. A .env file in this directory (see .env.example)
 *   3. config.php in this directory (see config.php.example)
 * .env and config.php are gitignored and must NEVER be committed.
 *
 * COINGECKO_API_PLAN selects the host and header:
 *   "pro"  (default) pro-api.coingecko.com, x-cg-pro-api-key header
 *   "demo"           api.coingecko.com,     x-cg-demo-api-key header
 *
 * If no key is set (or ?demo=1, or the live call fails), the proxy
 * answers with a demo flag and the frontend loads its bundled,
 * clearly labelled sample data instead. Sample data is a fixed
 * snapshot for testing and recording; it is NOT live prices.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$action = $_GET['action'] ?? 'pools';

// --- Load configuration (never echo the key, never send it out) ---
$apiKey = getenv('COINGECKO_API_KEY') ?: '';
$apiPlan = getenv('COINGECKO_API_PLAN') ?: '';

if ($apiKey === '' && file_exists(__DIR__ . '/.env')) {
    $lines = file(__DIR__ . '/.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
            continue;
        }
        list($name, $value) = explode('=', $line, 2);
        $name = trim($name);
        $value = trim(trim($value), "\"'");
        if ($name === 'COINGECKO_API_KEY' && $apiKey === '') {
            $apiKey = $value;
        }
        if ($name === 'COINGECKO_API_PLAN' && $apiPlan === '') {
            $apiPlan = $value;
        }
    }
}

if ($apiKey === '' && file_exists(__DIR__ . '/config.php')) {
    require __DIR__ . '/config.php'; // defines COINGECKO_API_KEY
    if (defined('COINGECKO_API_KEY')) {
        $apiKey = COINGECKO_API_KEY;
    }
    if ($apiPlan === '' && defined('COINGECKO_API_PLAN')) {
        $apiPlan = COINGECKO_API_PLAN;
    }
}

if ($apiKey === 'your_key_here') {
    $apiKey = ''; // placeholder from the example files: treat as unset
}
if ($apiPlan !== 'demo') {
    $apiPlan = 'pro';
}

// --- Validate the action first (even in demo mode) ---
$paths = [
    'pools'    => '/onchain/networks/solana/trending_pools?include=base_token,quote_token',
    'newpools' => '/onchain/networks/solana/new_pools?include=base_token,quote_token',
    'tokens'   => '/coins/markets?vs_currency=usd&category=solana-ecosystem'
        . '&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h',
];
if (!isset($paths[$action])) {
    http_response_code(400);
    echo json_encode(['error' => 'Unknown action. Use action=pools, action=newpools or action=tokens.']);
    exit;
}

function demoResponse($note) {
    echo json_encode([
        'source' => 'demo',
        'demo' => true,
        'use_bundled_sample' => true,
        'demo_note' => $note,
    ]);
    exit;
}

// --- Demo mode ---
if (($_GET['demo'] ?? '') === '1' || $apiKey === '') {
    demoResponse('No CoinGecko API key is configured on the server, '
        . 'so the app is showing bundled sample data. '
        . 'Set COINGECKO_API_KEY (see .env.example) for live CoinGecko data.');
}

// --- Live mode: proxy to CoinGecko ---
// COINGECKO_API_BASE is a TEST HOOK ONLY (default: the real API host
// for the configured plan). It lets the live path be checked against
// a local mock server. It is never set in production and never
// carries a key.
if ($apiPlan === 'demo') {
    $defaultBase = 'https://api.coingecko.com/api/v3';
    $keyHeader = 'x-cg-demo-api-key: ' . $apiKey;
} else {
    $defaultBase = 'https://pro-api.coingecko.com/api/v3';
    $keyHeader = 'x-cg-pro-api-key: ' . $apiKey;
}
$apiBase = rtrim(getenv('COINGECKO_API_BASE') ?: $defaultBase, '/');
$url = $apiBase . $paths[$action];

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        $keyHeader,
        'Accept: application/json',
    ],
]);
$body = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($body === false || $httpCode !== 200) {
    // Live call failed: fall back to labelled demo data, never a blank page.
    // The upstream body is not forwarded; it can contain account details.
    demoResponse('Live CoinGecko request failed'
        . ($curlError !== '' ? ' (' . $curlError . ')' : ' (HTTP ' . $httpCode . ')')
        . '. Showing bundled sample data instead.');
}

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
    demoResponse('CoinGecko returned an unreadable response. '
        . 'Showing bundled sample data instead.');
}
// CoinGecko error payloads carry a status object with an error code.
// Never present that as live data.
if (isset($decoded['status']['error_code']) && (int)$decoded['status']['error_code'] !== 0) {
    demoResponse('CoinGecko returned error '
        . (int)$decoded['status']['error_code']
        . '. Showing bundled sample data instead.');
}

// Tag the payload so the frontend can label live vs demo honestly.
// Pools arrive as an object with a data array; markets as a plain
// array, so wrap the markets list to carry the tag.
if (isset($decoded['data']) && is_array($decoded['data'])) {
    $decoded['source'] = 'live';
    echo json_encode($decoded);
} else {
    echo json_encode(['source' => 'live', 'data' => $decoded]);
}
