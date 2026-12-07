# CashFree Arena

A mobile-first React + Vite + Tailwind CSS gaming arena featuring **seven playable mini-games** with realistic 3D poster cards, starting **₹1,000** balance, progressive **Level & XP (`level² × 120 XP`)**, **7-Day Daily Login Streak (`₹20` to `₹100` + Mystery Spin)**, one-time **Promotion Referral Codes**, **Refer & Earn**, **Activity**, and **Account** views.

---

## Included Games

1. **Sky Aviator** — Continuous flight loop up to **500×** with compact dual Bet/Auto slots and an immediate **12-second betting countdown** after every crash.
2. **Chicken Road** — Single-line horizontal highway with smooth camera tracking, 3D chicken character, and real oncoming car crush collisions across 4 tiers (`Easy`, `Medium`, `Hard`, `Hardcore`).
3. **Vortex Wheel** — Step-by-step 3 concentric rings (`Fire`, `Leaf`, `Wave`) with **Cash Out**, **Part PayOut**, **Snail** freeze (no gain, keeps progress), and **Death/Skull** full reset.
4. **Color Prediction** — 30-second synchronized fast draw (`Green`, `Violet`, `Red`, `Big/Small`, and `0–9`).
5. **Mines 5×5** — Combinatorial gem-and-mine grid with customizable `1–24` mines and autopick.
6. **Arrow Target** — Manual aim & hold-to-draw bow physics with live wind, gravity drop, center drift, and distance-based partial stake returns/deductions.
7. **Dice Over/Under** — Dynamic `5–95` target slider with instant `0.00–100.00` crypto rolls.

---

## Redeem Codes & One-Time Referral Flow

- **Available Redeem Codes** (also shown inside **Promotion**):
  - `WELCOME50` (`+₹50`)
  - `ARENA75` (`+₹75`)
  - `LUCKY40` (`+₹40`)
  - `BONUS90` (`+₹90`)
  - `SPIN50` (`+₹50`)
  - `FAST30` (`+₹30`)
- **One-Time Referral Code**: Newly joined profiles receive an active one-time code (`JOIN-XXXXXX`) inside **Promotion**. Entering that active code in **Refer & Earn** grants `+₹1,000` once and automatically deletes the code so it cannot be reused.

---

## Local Development & Production Build

```bash
npm install
npm run dev
```

Build production static files to `dist/`:

```bash
npm run build
npm run preview
```

### Environment Variables
Copy `.env.example` to `.env` if needed. Never place secret keys or private credentials in `VITE_*` variables.

```env
VITE_APP_NAME="CashFree Arena"
VITE_PAYMENT_MODE="demo"
VITE_API_BASE_URL=""
```

---

## Static Hosting Deployment

- **Vercel / Netlify:** Build Command `npm run build`, Output/Publish Directory `dist`.
- **GitHub Pages / Static Servers:** Run `npm run build` and serve `dist/`.
