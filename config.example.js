/* Copy this file to config.js to use an optional CoinGecko API key
 * (for example the hackathon Analyst key). config.js is gitignored and
 * must NEVER be committed, and never paste a key into chat.
 *
 * The app works fully WITHOUT a key: prices come from CoinGecko's keyless
 * simple price endpoint and quotes from Jupiter lite (also keyless).
 * A key only raises CoinGecko rate limits; it is not required.
 */
window.LONGTAIL_CONFIG = {
  COINGECKO_API_KEY: '' // optional; leave empty for keyless mode
};
