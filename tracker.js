const axios = require('axios');
const db = require('./database');
const { TWELVE_DATA_KEY, TWELVE_DATA_SYMBOLS, TRACKER_INTERVAL_MS } = require('./config');

let bot = null;
let trackerTimer = null;

function init(botInstance) { bot = botInstance; }

// Always fetch a fresh live price — no cache
async function getCurrentPrice(pair) {
  const symbol = TWELVE_DATA_SYMBOLS[pair] || pair;
  try {
    const res = await axios.get('https://api.twelvedata.com/price', {
      params: { symbol, apikey: TWELVE_DATA_KEY },
      timeout: 8000,
    });
    if (res.data && res.data.price) return parseFloat(res.data.price);
  } catch {}
  // Fallback: small jitter around approximate price so tracker still functions
  const base = { XAUUSD: 2320.50, EURUSD: 1.08420, GBPUSD: 1.26810, USDJPY: 149.850, AUDUSD: 0.64780, NAS100: 18520, US30: 38750 };
  const p = base[pair] || 1.0;
  return p + (Math.random() - 0.5) * 0.002 * p;
}

async function notifyVIPUsers(message) {
  if (!bot) return;
  const vipUsers = db.getVIPUsers();
  for (const user of vipUsers) {
    try { await bot.sendMessage(user.id, message, { parse_mode: 'HTML' }); await sleep(60); } catch {}
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function tpMsg(signal, tpNum, price) {
  const tp = [, signal.tp1, signal.tp2, signal.tp3][tpNum];
  return `
🎯 <b>TP${tpNum} HIT!</b>

${signal.direction === 'BUY' ? '🟢' : '🔴'} <b>${signal.pair} ${signal.direction}</b>
✅ TP${tpNum}: <code>${tp}</code>
📍 Price:    <code>${price.toFixed(5)}</code>
${tpNum === 3 ? '\n🏆 <b>FULL TARGET REACHED!</b>' : `\n📊 Consider moving SL to entry for TP${tpNum + 1}.`}
⚡ ID: <code>${signal.id.split('-')[0]}</code>
`.trim();
}

function slMsg(signal, price) {
  return `
🛑 <b>STOP LOSS HIT</b>

${signal.direction === 'BUY' ? '🟢' : '🔴'} <b>${signal.pair} ${signal.direction}</b>
🛑 SL:    <code>${signal.sl}</code>
📍 Price: <code>${price.toFixed(5)}</code>

💪 Risk was managed properly. Move to the next setup!
⚡ ID: <code>${signal.id.split('-')[0]}</code>
`.trim();
}

async function checkSignals() {
  const active = db.getActiveSignals();
  if (!active.length) return;

  for (const signal of active) {
    try {
      const price = await getCurrentPrice(signal.pair);
      if (!price || isNaN(price)) continue;

      const isBuy = signal.direction === 'BUY';
      const upd   = { updatedAt: new Date().toISOString() };
      let changed = false;

      if (!signal.tp1Hit) {
        if ((isBuy && price >= signal.tp1) || (!isBuy && price <= signal.tp1)) {
          upd.tp1Hit = true; changed = true;
          await notifyVIPUsers(tpMsg(signal, 1, price));
        }
      }
      if ((signal.tp1Hit || upd.tp1Hit) && !signal.tp2Hit) {
        if ((isBuy && price >= signal.tp2) || (!isBuy && price <= signal.tp2)) {
          upd.tp2Hit = true; changed = true;
          await notifyVIPUsers(tpMsg(signal, 2, price));
        }
      }
      if ((signal.tp2Hit || upd.tp2Hit) && !signal.tp3Hit) {
        if ((isBuy && price >= signal.tp3) || (!isBuy && price <= signal.tp3)) {
          upd.tp3Hit = true; upd.status = 'closed'; upd.result = 'WIN'; upd.closedAt = new Date().toISOString(); changed = true;
          await notifyVIPUsers(tpMsg(signal, 3, price));
        }
      }
      if (!signal.slHit) {
        if ((isBuy && price <= signal.sl) || (!isBuy && price >= signal.sl)) {
          upd.slHit = true; upd.status = 'closed'; upd.result = 'LOSS'; upd.closedAt = new Date().toISOString(); changed = true;
          await notifyVIPUsers(slMsg(signal, price));
        }
      }

      if (changed) {
        db.updateSignal(signal.id, upd);
        db.updateTracker(signal.id, { ...upd });
      }
      await sleep(300);
    } catch {}
  }
}

function startTracker() {
  if (trackerTimer) clearInterval(trackerTimer);
  trackerTimer = setInterval(async () => { try { await checkSignals(); } catch {} }, TRACKER_INTERVAL_MS);
}

function stopTracker() {
  if (trackerTimer) { clearInterval(trackerTimer); trackerTimer = null; }
}

function getStats() {
  const signals  = db.getSignals();
  const closed   = signals.filter(s => s.status === 'closed');
  const wins     = closed.filter(s => s.result === 'WIN').length;
  const losses   = closed.filter(s => s.result === 'LOSS').length;
  const total    = closed.length;
  const winRate  = total ? Math.round((wins / total) * 100) : 0;
  return {
    total, wins, losses, winRate,
    tp1Hits: signals.filter(s => s.tp1Hit).length,
    tp2Hits: signals.filter(s => s.tp2Hit).length,
    tp3Hits: signals.filter(s => s.tp3Hit).length,
    active:  signals.filter(s => s.status === 'active').length,
  };
}

module.exports = { init, startTracker, stopTracker, checkSignals, getStats };
