# 💎 Forex VIP Signal Bot v2.0

Professional Telegram Forex Signal Bot — Smart Money Concepts, live market data, admin keyboard panel, and auto signal tracker.

---

## ⚡ Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy and fill environment variables
cp .env.example .env

# 3. Start the bot
npm start
```

---

## 🔑 Environment Variables (`.env`)

| Variable | Description |
|---|---|
| `BOT_TOKEN` | From [@BotFather](https://t.me/BotFather) |
| `ADMIN_ID` | Your Telegram user ID (from [@userinfobot](https://t.me/userinfobot)) |
| `TWELVE_DATA_KEY` | Free at [twelvedata.com](https://twelvedata.com) |

---

## 📁 Project Structure

```
telegram-forex-bot/
├── index.js        — Entry point & startup validation
├── bot.js          — Telegram bot handlers, user UX
├── admin.js        — Admin keyboard panel (state machine)
├── market.js       — Live market analysis (Twelve Data API)
├── signals.js      — Signal generation, pip-based TP/SL
├── imageGen.js     — Signal card image generator (canvas)
├── tracker.js      — Background signal tracker
├── payments.js     — Payment flow management
├── database.js     — JSON file database
├── config.js       — Pip sizes, precision, configuration
├── package.json
├── .env.example
└── database/
    ├── users.json
    ├── signals.json
    ├── payments.json
    ├── settings.json
    └── tracker.json
```

---

## 🤖 Features

### ✅ Live Market Prices
- Every signal fetches a **fresh live price** at the exact moment requested
- No caching — no stale prices
- Falls back to candle close or estimated price if API is unavailable

### ✅ Pip-Based TP/SL
| Level | Distance |
|---|---|
| TP1 | Entry ± 10 pips |
| TP2 | Entry ± 20 pips |
| TP3 | Entry ± 30 pips |
| SL  | Entry ± 15 pips |

Pip sizes per pair:
- EURUSD / GBPUSD / AUDUSD: `0.0001`
- USDJPY: `0.01`
- XAUUSD (Gold): `0.10`
- NAS100 / US30: `1.0`

### ✅ Market Hours Enforcement
- **Forex / Gold**: Open Mon 00:00 – Fri 22:00 UTC (24/5)
- **NAS100 / US30**: NYSE session only (Mon–Fri 13:30–20:00 UTC)
- **Weekend**: Fully closed Sat all day, Sun until 22:00 UTC
- Bot notifies users if market is closed for the pair selected

### ✅ Admin Keyboard Panel
- Admin sees a full interactive keyboard on `/start` — **no typing commands needed**
- Single panel message is edited in-place (no chat spam)
- Menus: Dashboard · Generate Signal · Send to VIPs · Broadcast · Users · Payments · Stats · Settings · Tracker

### ✅ Signal Card Images
- Beautiful dark-themed signal card generated via `canvas`
- Gold accents, confidence bar, SMC confirmations grid
- Sent as photo with caption — falls back to text if canvas unavailable

### ✅ Auto Signal Tracker
- Background worker runs every 60 seconds
- Notifies all VIP users on TP1 / TP2 / TP3 / SL hit
- Updates `database/tracker.json` with full history

---

## 👨‍💼 Admin Panel Buttons

| Button | Action |
|---|---|
| 📊 Dashboard | Full overview (users, signals, revenue) |
| 📈 Generate Signal | Pick pair → generate signal |
| 📤 Send to VIPs | Pick pair → generate + broadcast |
| 📢 Broadcast | Type a message → sent to all VIP users |
| 👥 Users | List users, grant/remove VIP |
| 💳 Payments | View pending, approve/reject with one tap |
| 📊 Statistics | Win rate, TP hits, revenue |
| ⚙️ Settings | Edit wallet, amount, network, etc. |
| 🔄 Tracker Logs | Recent signal outcomes |

---

## 💳 Payment Flow

1. User taps **💳 Subscribe / Pay** → bot shows wallet + amount
2. User sends crypto → taps **📸 Submit Payment Proof** → sends screenshot
3. Admin gets notification with photo → taps **✅ Approve** or **❌ Reject**
4. User becomes VIP automatically with expiry date saved

---

## 🖼️ Signal Card Images

`canvas` requires native libraries. Install them before `npm install`:

**Ubuntu / Debian (Railway/Linux):**
```bash
sudo apt-get install build-essential libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev
```

**Railway**: Works out of the box with Nixpacks.

**macOS:**
```bash
brew install pkg-config cairo pango libpng jpeg giflib librsvg
```

If canvas fails to install, the bot still works — it sends text-only signals.

---

## 🔐 Security

- All secrets via `.env` — never hardcoded
- Admin authenticated by Telegram User ID
- Rate limiting: 4 seconds per user
- Graceful error handling — bot never crashes on bad data
- Admin messages auto-deleted to keep chat clean

---

## 🚂 Deploy on Railway

1. Push to GitHub
2. New Project → Deploy from GitHub
3. Add env vars: `BOT_TOKEN`, `ADMIN_ID`, `TWELVE_DATA_KEY`
4. Railway auto-detects Node.js and runs `npm start`
5. Add a **Volume** mounted at `/app/database` to persist JSON data across deploys

---

## 📜 License

MIT
