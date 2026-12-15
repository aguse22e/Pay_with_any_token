# Teks Submit Long Tail — Solana Long-Tail Radar

Siap tempel ke formulir Superteam Earn (Long Tail, Superteam x CoinGecko).
Batas submit: **Rabu 16 Desember 2026 pukul 06.59 WIB**.
Karya kedua (Pay with Any Token, jalur Consumer Apps) teksnya ada di
`~/workspace/proactivity/long-tail-pay-submit-2026-12-15/teks-submit-dan-naskah-video.md`.
Aturan resmi: satu proyek satu jalur; tim boleh masuk beberapa jalur dengan proyek
berbeda dan menang sekali per jalur.

---

## Nama proyek

Solana Long-Tail Radar

## Tagline

Long-tail Solana tokens and pools from CoinGecko data, each with a transparent
risk score you can audit line by line.

## Jalur (track)

Analytics, Data & Media

## Tautan demo dan repo — ISI SETELAH PUSH

Repo publik **belum dibuat**. User harus membuat repo kosong publik
`solana-long-tail-radar` sendiri di GitHub dan memberi akses, lalu proyek lokal
ini di-push ke sana. Setelah push terverifikasi, ganti placeholder di bawah
dengan tautan aslinya sebelum submit:

- Repository: `[ISI SETELAH PUSH: https://github.com/aguse22e/solana-long-tail-radar]`
- Live demo: `[ISI SETELAH HOSTING PHP AKTIF: URL demo di host PHP dengan kunci CoinGecko terpasang di .env server]`

Catatan demo: mode demo (data contoh berlabel "Demo data") jalan di hosting
statis apa pun dan bisa dipaksa dengan `?demo=1` di URL. Mode live butuh host
PHP karena kunci CoinGecko hanya dibaca di server oleh `api.php`.

---

## Deskripsi siap tempel (Bahasa Inggris)

### The problem

The long tail of Solana is where the interesting new tokens appear — and where
people get hurt. A pool can show a huge 24h gain while sitting on a few
thousand dollars of liquidity, a few hours of age, and turnover that screams
churn. Most dashboards show price and percentage change and stop there, so a
thin, brand-new pool looks exactly like a deep, established one. Screening
long-tail pools properly means checking liquidity depth, turnover, volatility
and pool age for every token, one by one. Solana Long-Tail Radar does that
screening for you, in the open: every token gets a risk score whose inputs you
can inspect.

### What it does

Solana Long-Tail Radar is an analytics dashboard over CoinGecko data with three
views:

- **Trending pools** — trending Solana pools from CoinGecko onchain data, with
  price, 24h change, 24h volume, pool reserve (liquidity), market cap and pool
  age.
- **New pools** — newly created Solana pools, where thin liquidity and wild
  first moves are the norm.
- **Ecosystem tokens** — Solana ecosystem tokens by market cap from the
  CoinGecko markets endpoint.

Every token gets a **risk score from 0 to 100** (higher is riskier) with a
band: Lower, Moderate, High or Extreme. On top of the three views you can:

- **Search** by token name or symbol.
- **Filter by risk band** (Lower / Moderate / High / Extreme) and by **minimum
  liquidity** in USD.
- **Sort seven ways**: risk score high to low, risk score low to high, 24h
  volume, 24h change high to low, 24h change low to high, liquidity, and
  newest pool first.
- Keep a **watchlist** in your browser and filter the table to watchlist only.
- Open any token in the **detail panel** to see the exact metrics behind its
  score, component by component.

### Transparent risk score

The score is a screening aid built only from CoinGecko market data. It is not
a safety guarantee and not financial advice. Four components add up to 100,
and the methodology is documented in the app and the README:

- **Liquidity depth (40 points)** — log scale on pool reserve: 0 points at $1M
  and above, rising to 40 at $1K and below. In the ecosystem view there is no
  pool reserve, so market cap is the depth proxy and the detail panel says so.
- **Turnover (20 points)** — 24h volume divided by liquidity. A ratio near 0.3
  scores lowest; high turnover (churn or wash activity) and very low turnover
  (hard to exit) both add points, up to 20 at a ratio of 3 or more.
- **24h volatility (25 points)** — size of the 24h price move in either
  direction, scaled so a move of 50 percent or more scores the full 25.
- **Pool age (15 points)** — 15 points for a pool under a day old, fading to 0
  at 90 days. Unknown age scores a neutral 8 and is labelled unknown.

Bands: Lower 0–24, Moderate 25–49, High 50–74, Extreme 75–100. Nothing is a
black box: the detail panel shows each component's points and the raw metric
behind it, so you can disagree with the score and still use the data.

### How CoinGecko API is used — the core of the app

CoinGecko is not a decoration here; it is the only data source, and the whole
product is built on it. A small server-side PHP proxy (`api.php`) calls three
CoinGecko API v3 endpoints:

- `GET /onchain/networks/solana/trending_pools` (with base and quote token
  included) — powers the Trending pools view.
- `GET /onchain/networks/solana/new_pools` — powers the New pools view.
- `GET /coins/markets?vs_currency=usd&category=solana-ecosystem` — powers the
  Ecosystem tokens view.

The proxy supports the Analyst/Pro plan on `pro-api.coingecko.com`
(`x-cg-pro-api-key` header) and the free Demo plan on `api.coingecko.com`
(`x-cg-demo-api-key` header), selected by configuration. Price, 24h change,
24h volume, pool reserve, market cap and pool creation time all come from
these responses; the risk score, filters and sorting are computed from them.
Data credit to CoinGecko, including onchain pool data, is shown in the app.

### How Solana is used

The radar is Solana-only by design. Both onchain views query CoinGecko's
onchain data for the Solana network specifically — trending pools and new
pools on Solana DEXes — and the third view is the Solana ecosystem token
category. Pool age, reserve depth and turnover are Solana pool properties, and
the risk model is tuned for how Solana long-tail pools actually behave: many
new pools every day, thin reserves, and fast first moves.

### What is new since 1 December 2026

Solana Long-Tail Radar is a new feature built since 1 December 2026 on top of
the earlier CoinScope project, a general crypto market dashboard built for a
previous hackathon. CoinScope provided the foundation pattern: a vanilla HTML,
CSS and JavaScript frontend talking to a small PHP proxy that keeps the API
key server-side, with a clearly labelled demo mode when no key is configured.

Everything specific to this entry is new:

- A new data source and integration: CoinGecko API v3, including the onchain
  trending pools and new pools endpoints for the Solana network and the Solana
  ecosystem markets endpoint. CoinScope used a different provider and only top
  market listings.
- A new focus: long-tail Solana tokens and pools instead of the top of the
  market.
- A new risk scoring model (liquidity depth, turnover, 24h volatility, pool
  age) with per-token score breakdowns in the UI and the methodology
  documented in the app and README.
- New views (trending pools, new pools, ecosystem tokens), risk band
  filtering, minimum liquidity filtering, and pool age handling.
- A new design and codebase in this repository. No CoinScope code was copied
  into the frontend; the proxy pattern was reimplemented for CoinGecko.

### Honest data labelling

The app is honest about which data you are looking at. If no CoinGecko key is
configured on the server, or the PHP proxy cannot be reached (for example on
static hosting), the app loads a bundled, invented sample snapshot and labels
it "Demo data" in the header and banner. The sample payloads copy the real
CoinGecko response shapes, so demo mode runs through the same parsing and
scoring code as live mode. Add `?demo=1` to the URL to force demo mode. With a
key configured server-side, the header shows "Live CoinGecko data" and the
time of the last update. If a live request fails, the app falls back to the
labelled demo data instead of a blank page — it never presents invented
numbers as real.

### Security — key handling

The CoinGecko API key lives only on the server. `api.php` reads it from an
environment variable, a server-side `.env` file, or a gitignored `config.php`,
in that order, and the key is never sent to the browser or present in the
frontend. The repository contains only `.env.example` and
`config.php.example` with placeholder values; `.env`, `.env.local` and
`config.php` are gitignored. There is no real key in the repository, the
README, or the frontend code.

### Stack

HTML, CSS, vanilla JavaScript and PHP. No framework, no build step. Demo mode
runs on any static file server; live mode needs any PHP host with cURL.

### Current status — stated honestly

The app is complete and committed locally, and demo mode is fully working. The
live CoinGecko data path is implemented against the documented API (endpoints,
plan hosts and auth headers above) but **has not yet been tested end to end
with a real Analyst key**; that final check happens once the key is installed
in the server `.env` on the PHP host before submission. The public repository
link and live demo link are being finalised at submission time.

---

## Naskah video demo (maksimal 3 menit)

Rekam layar dengan `?demo=1` bila mode live belum aktif, dan sebutkan dengan
jujur di video bahwa data yang tampil berlabel demo — atau rekam ulang singkat
di mode live setelah kunci terpasang di host PHP. Total target 2 menit 45
detik.

- **0.00–0.20 — Masalah.** Tampilkan halaman radar. Narasi: "Long-tail Solana
  penuh pool baru yang kelihatan naik besar, tapi likuiditasnya tipis dan
  umurnya hitungan jam. Solana Long-Tail Radar menyaringnya dengan skor risiko
  yang bisa diaudit."
- **0.20–0.50 — Tiga tampilan.** Klik tab Trending pools, New pools, lalu
  Ecosystem tokens. Tunjuk kolom harga, perubahan 24 jam, volume, likuiditas,
  market cap, umur pool, dan skor risiko. Sebutkan label "Demo data" atau
  "Live CoinGecko data" di header apa adanya.
- **0.50–1.20 — Skor risiko transparan.** Klik satu token berisiko tinggi,
  buka panel detail. Jelaskan empat komponennya: kedalaman likuiditas 40 poin,
  turnover 20, volatilitas 24 jam 25, umur pool 15 — dan bahwa setiap angka
  mentahnya tampil, jadi skornya bukan kotak hitam. Sebutkan band Lower sampai
  Extreme.
- **1.20–1.55 — Saring dan urutkan.** Cari satu simbol, saring band Extreme,
  pasang likuiditas minimum, lalu ganti urutan: risiko tertinggi, volume,
  pool terbaru. Tunjukkan jumlah hasil berubah.
- **1.55–2.15 — Watchlist.** Tambahkan dua token ke watchlist, aktifkan filter
  "Watchlist only", tunjukkan tabel menyempit ke token pilihan.
- **2.15–2.45 — CoinGecko sebagai inti dan keamanan kunci.** Tunjukkan bagian
  metodologi di halaman dan sebutkan tiga endpoint CoinGecko (trending pools,
  new pools, markets kategori solana-ecosystem). Tegaskan kunci hanya di
  `.env` server, repo hanya berisi `.env.example` placeholder, tidak ada kunci
  di frontend.
- **2.45–3.00 — Penutup.** Kembali ke tampilan utama. Narasi: "Solana
  Long-Tail Radar — data CoinGecko, fokus Solana long-tail, skor risiko yang
  transparan. Bukan nasihat keuangan, alat penyaring yang jujur soal datanya."

---

## Checklist terakhir sebelum submit

Batas: **Rabu 16 Desember 2026 pukul 06.59 WIB**. Urutan pengerjaan:

- [ ] Buat repo publik kosong `solana-long-tail-radar` di GitHub (user sendiri;
      koneksi GitHub yang ada tidak bisa membuat repo baru) dan beri akses.
- [ ] Push proyek lokal `~/workspace/long-tail-radar/` ke repo itu.
- [ ] Verifikasi repo publik terbuka dan **tidak ada kunci asli** di dalamnya:
      cek `.env.example` dan `config.php.example` hanya placeholder, tidak ada
      `.env` atau `config.php` ikut ter-commit, cari pola kunci di seluruh
      repo sebelum dan sesudah push.
- [ ] Ambil screenshot untuk README (folder `screenshots/` masih kosong):
      tampilan utama, panel detail skor, filter band Extreme — lalu pasang di
      bagian Screenshots README dan push lagi.
- [ ] Pasang kunci CoinGecko Analyst di `.env` pada host PHP (hanya di server,
      jangan pernah di chat, repo, atau frontend), uji mode live sampai header
      menunjukkan "Live CoinGecko data", dan catat hasilnya.
- [ ] Isi placeholder tautan repo dan demo di berkas ini dengan URL asli
      setelah push dan hosting terverifikasi.
- [ ] Rekam video demo maksimal 3 menit mengikuti naskah di atas (mode live
      bila kunci sudah terpasang; bila demo, sebutkan labelnya dengan jujur),
      unggah, dan siapkan tautannya.
- [ ] Submit di Superteam Earn jalur Analytics, Data & Media sebelum Rabu
      16 Des 2026 06.59 WIB, lalu verifikasi halaman submisi tampil benar
      (nama, jalur, tautan repo, tautan demo, video).
