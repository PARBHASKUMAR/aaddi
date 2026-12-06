# CashFree Arena

A portable, mobile-first React + Vite + Tailwind CSS gaming arena featuring four playable mini-games (**Color Prediction**, **Mines**, **Live Crash**, and **Dice Over/Under**) powered by unbiased `crypto.getRandomValues()` randomness, a persistent local **Demo Credits** wallet starting at **0 credits**, **1,000 deterministic single-use redeem codes** (`CF-XXXX-XXXX` worth 10,000 Demo Credits each), and a PIN-protected **Owner Code Vault**.

> **Disclaimer:** All balances and prizes use **Demo Credits (Virtual Points — No Real-Money Value)** out of the box.

---

## Stack & Folder Structure

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide Icons
- **Audio & RNG:** Browser Web Audio API (`src/utils/soundFx.ts` with instant tab/exit teardown) and unbiased `crypto.getRandomValues()` (`src/utils/cryptoRng.ts`)
- **Portable Configuration & Service Layer:**
  - `src/config/appConfig.js` — Reads `VITE_*` environment variables with safe offline defaults.
  - `src/services/walletService.js` — Isolated wallet ledger, deterministic 1,000-code generator, `localStorage` persistence, CSV/TXT exporters, and an optional HTTP API adapter seam.
  - `src/components/games/*` — Modular game components (`ColorPredictionGame`, `MinesGame`, `CrashGame`, `DiceGame`).
  - `src/components/*` — `RedeemView`, `HistoryView`, `CodeVaultModal`, `StakeControls`.

---

## 1. Local Development & Production Build

### Prerequisites
- Node.js 18+ and npm

### Run Locally
```bash
npm install
npm run dev
```
The development server starts on `http://localhost:3000`.

### Build for Production
```bash
npm run build
```
Vite compiles and bundles the static application into the `dist/` directory (`dist/index.html` and `dist/assets/`). You can preview the production build locally with:
```bash
npm run preview
```

### Environment Variables
Copy `.env.example` to `.env` to customize settings (none are required to run in demo mode):
```env
VITE_APP_NAME="CashFree Arena"
VITE_ADMIN_PIN="1234"
VITE_PAYMENT_MODE="demo"
VITE_API_BASE_URL=""
```

---

## 2. Deployment Guides (Zero Vendor Lock-In)

Because CashFree Arena compiles into standard static files (`dist/`), it runs on any static host or alongside any backend server.

### Option A: Static Hosting

#### Vercel
1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in the Vercel dashboard.
3. Set **Framework Preset** to `Vite`, **Build Command** to `npm run build`, and **Output Directory** to `dist`.
4. Add optional environment variables (`VITE_ADMIN_PIN`, etc.) in **Project Settings → Environment Variables**.
5. Click **Deploy**.

#### Netlify
1. Connect your repository in Netlify (or drag-and-drop the `dist/` folder for manual deploy).
2. Set **Build command** to `npm run build` and **Publish directory** to `dist`.
3. Add environment variables in **Site configuration → Environment variables**.
4. Deploy.

#### GitHub Pages
1. If deploying to a project subpath (`https://<user>.github.io/<repo>/`), set `base: '/<repo>/'` in `vite.config.ts`.
2. Run `npm run build`.
3. Publish the `dist/` directory via the `gh-pages` branch or GitHub Actions `actions/deploy-pages`.

#### cPanel / Traditional Shared Hosting
1. Run `npm run build` locally.
2. Compress or upload the **contents** of `dist/` (`index.html` and `assets/`) directly into `public_html/` (or your subdomain's document root) via cPanel File Manager or SFTP.
3. No Node.js runtime is required on the shared server in `demo` mode.

### Option B: Backend-Connected Hosting
1. Host your REST API server (Express, Fastify, Go, Python, etc.) on Render, Railway, Fly.io, Cloud Run, or a VPS.
2. Set `VITE_PAYMENT_MODE="api"` and `VITE_API_BASE_URL="https://api.yourdomain.com"` at build time.
3. Serve `dist/` either from a static CDN (with CORS enabled on your API) or directly from your backend server (e.g., `express.static('dist')`).

---

## 3. Custom Domain & HTTPS

- **Vercel / Netlify / Cloudflare Pages:**
  1. Open your project's **Domains** settings and add your custom domain (`arena.example.com`).
  2. Point your registrar's `A` record (for apex domains) or `CNAME` record (for subdomains) to the host's provided target.
  3. Automatic **Let's Encrypt TLS/HTTPS** certificates are provisioned within minutes; enable **Force HTTPS Redirect**.
- **cPanel / VPS (Nginx/Caddy):**
  1. Point your DNS `A` record to your server IP.
  2. In cPanel, run **AutoSSL**; on a VPS, use **Caddy** (automatic HTTPS) or **Certbot** (`certbot --nginx -d arena.example.com`) to enable HTTPS.

---

## 4. Extending `walletService.js` for a Real Ledger or Payment Gateway

All game components call `walletService` and never touch `localStorage` or external endpoints directly. To switch from local Demo Credits to a server-authoritative ledger or payment processor:

1. **Set Environment Variables:**
   ```env
   VITE_PAYMENT_MODE="api"
   VITE_API_BASE_URL="https://api.yourdomain.com"
   ```
2. **Implement Server Endpoints:**
   - `POST /wallet/redeem` — Validates voucher codes server-side, marks them redeemed in your database, and returns `{ ok: true, balance, amount, message }`.
   - Extend `placeStake(amount)` and `creditPayout(payout)` inside `src/services/walletService.js` to call your backend `/wallet/stake` and `/wallet/settle` endpoints (passing a user session token or Bearer header) so round outcomes and balances are verified server-side.
3. **Keep UI Untouched:**
   Because `walletService.subscribe(...)` pushes state updates reactively to `App.tsx`, all four games, the Redeem page, History ledger, and top-bar balance stay synchronized automatically.
