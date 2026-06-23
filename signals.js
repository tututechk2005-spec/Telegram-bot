const { v4: uuidv4 } = require('uuid');
const { analyzeMarket } = require('./market');
const db = require('./database');
const { PAIRS, PIP_SIZE, PRECISION } = require('./config');

// TP1 = 10 pips | TP2 = 20 pips | TP3 = 30 pips | SL = 15 pips
const TP1_PIPS = 10;
const TP2_PIPS = 20;
const TP3_PIPS = 30;
const SL_PIPS  = 15;

function pip(pair) { return PIP_SIZE[pair] || 0.0001; }
function prec(pair) { return PRECISION[pair] || 5; }
function fmt(val, pair) { return parseFloat(val.toFixed(prec(pair))); }

function calcLevels(pair, entry, direction) {
  const p = pip(pair);
  if (direction === 'BUY') {
    return {
      sl:  fmt(entry - SL_PIPS  * p, pair),
      tp1: fmt(entry + TP1_PIPS * p, pair),
      tp2: fmt(entry + TP2_PIPS * p, pair),
      tp3: fmt(entry + TP3_PIPS * p, pair),
    };
  } else {
    return {
      sl:  fmt(entry + SL_PIPS  * p, pair),
      tp1: fmt(entry - TP1_PIPS * p, pair),
      tp2: fmt(entry - TP2_PIPS * p, pair),
      tp3: fmt(entry - TP3_PIPS * p, pair),
    };
  }
}

async function generateSignal(pair) {
  // Fresh analysis every single time — no reuse
  const analysis = await analyzeMarket(pair);
  const entry    = fmt(analysis.currentPrice, pair);
  const levels   = calcLevels(pair, entry, analysis.direction);

  const rr = (TP2_PIPS / SL_PIPS).toFixed(1); // 1:1.3

  const signal = {
    id:          uuidv4(),
    pair,
    direction:   analysis.direction,
    entry,
    ...levels,
    rr,
    confidence:  analysis.confidence,
    strength:    analysis.strength,
    trend:       analysis.trend,
    htfTrend:    analysis.htfTrend,
    bos:         analysis.bos,
    choch:       analysis.choch,
    fvg:         analysis.fvg,
    liquidity:   analysis.liquidity,
    supplyDemand:analysis.supplyDemand,
    rsi:         analysis.rsi,
    macd:        analysis.macd,
    volumeTrend: analysis.volumeTrend,
    ema21:       analysis.ema21,
    ema50:       analysis.ema50,
    atr:         analysis.atr,
    analysis,
    status:      'active',
    tp1Hit: false, tp2Hit: false, tp3Hit: false, slHit: false,
    createdAt:   new Date().toISOString(),
    updatedAt:   new Date().toISOString(),
    dataSource:  analysis.dataSource,
  };

  db.saveSignal(signal);
  db.addTrackerEntry({
    signalId: signal.id, pair,
    direction: signal.direction,
    entry: signal.entry,
    sl: signal.sl, tp1: signal.tp1, tp2: signal.tp2, tp3: signal.tp3,
    status: 'active',
    tp1Hit: false, tp2Hit: false, tp3Hit: false, slHit: false,
    createdAt: signal.createdAt, closedAt: null, result: null,
  });

  return signal;
}

async function generateSignalForPair(pair) {
  if (!PAIRS.includes(pair)) throw new Error(`Unknown pair: ${pair}`);
  return generateSignal(pair);
}

async function generateBestSignal() {
  return generateSignal(PAIRS[Math.floor(Math.random() * PAIRS.length)]);
}

// ─── Signal Message Formatter ──────────────────────────────────────────────────
function formatSignalMessage(signal) {
  const isBuy = signal.direction === 'BUY';
  const dirLine = isBuy ? '🟢 BUY  📈' : '🔴 SELL 📉';
  const bosStatus  = signal.bos?.bos   ? `✅ ${(signal.bos.direction  || '').toUpperCase()}` : '❌ Not Confirmed';
  const chochStatus= signal.choch?.choch? `✅ ${(signal.choch.direction|| '').toUpperCase()}` : '❌ Not Confirmed';
  const fvgStatus  = signal.fvg?.fvg   ? `✅ ${(signal.fvg.direction  || '').toUpperCase()}` : '❌ Not Detected';
  const liqStatus  = signal.liquidity?.swept
    ? `✅ ${(signal.liquidity.side || '').replace('side', ' side').toUpperCase()} Swept`
    : '⚠️ Monitoring';
  const volStatus  = signal.volumeTrend === 'increasing' ? '✅ Rising' : signal.volumeTrend === 'decreasing' ? '🔻 Falling' : '⚖️ Neutral';
  const macdDir    = signal.macd?.direction === 'bullish' ? '📈 Bullish' : signal.macd?.direction === 'bearish' ? '📉 Bearish' : '⚖️ Neutral';
  const emaDir     = signal.trend === 'bullish' ? '📈 Bullish' : signal.trend === 'bearish' ? '📉 Bearish' : '⚖️ Neutral';
  const src        = signal.dataSource === 'live' ? '🟢 Live' : signal.dataSource === 'candle' ? '🟡 Candle' : '🔵 Est.';
  const timeStr    = new Date(signal.createdAt).toUTCString().replace(' GMT', ' UTC');
  const pip        = PIP_SIZE[signal.pair] || 0.0001;

  return `
╔════════════════════════════════╗
║  ⚡ FOREX VIP SIGNAL ⚡  ║
╚════════════════════════════════╝

🔸 Pair:   <b>${signal.pair}</b>
🔸 Signal: <b>${dirLine}</b>

━━━━━━━━━━ TRADE LEVELS ━━━━━━━━━━
💰 Entry:     <code>${signal.entry}</code>
🛑 Stop Loss: <code>${signal.sl}</code>  (${SL_PIPS} pips)
🎯 TP1:       <code>${signal.tp1}</code>  (+${TP1_PIPS} pips)
🎯 TP2:       <code>${signal.tp2}</code>  (+${TP2_PIPS} pips)
🎯 TP3:       <code>${signal.tp3}</code>  (+${TP3_PIPS} pips)
📊 R:R Ratio: <b>1:${signal.rr}</b>

━━━━━━━━━━ SIGNAL QUALITY ━━━━━━━━
🔥 Strength:    <b>${signal.strength}</b>
📈 Confidence:  <b>${signal.confidence}%</b>
🌍 Trend M15:   ${(signal.trend || 'N/A').toUpperCase()}
🌍 Trend H1:    ${(signal.htfTrend || 'N/A').toUpperCase()}

━━━━━━━━━━ SMC ANALYSIS ━━━━━━━━━━
💧 Liquidity:   ${liqStatus}
💥 BOS:         ${bosStatus}
🔄 CHoCH:       ${chochStatus}
📊 FVG:         ${fvgStatus}

━━━━━━━━━━ INDICATORS ━━━━━━━━━━━━
📉 RSI (14):    ${signal.rsi?.value} — ${(signal.rsi?.status || 'N/A').toUpperCase()}
📊 MACD:        ${macdDir}
📈 EMA Trend:   ${emaDir}
📦 Volume:      ${volStatus}

━━━━━━━━━━ SUMMARY ━━━━━━━━━━━━━━━
${buildSummary(signal)}

⏰ <i>${timeStr}</i>  ${src}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ <i>Risk max 1–2% per trade. Use proper SL.</i>
`.trim();
}

function buildSummary(s) {
  const buy = s.direction === 'BUY';
  const lines = [];
  lines.push(`📌 ${s.pair} showing ${buy ? 'bullish' : 'bearish'} confluence across M15 & H1.`);
  if (s.bos?.bos)  lines.push(`💥 ${buy ? 'Bullish' : 'Bearish'} BOS confirmed — structure broken.`);
  if (s.fvg?.fvg)  lines.push(`📊 Fair Value Gap detected — expecting ${buy ? 'upward' : 'downward'} fill.`);
  if (s.liquidity?.swept) lines.push(`💧 ${buy ? 'Sellside' : 'Buyside'} liquidity swept by smart money.`);
  if (['oversold','overbought'].includes(s.rsi?.status)) lines.push(`📉 RSI ${s.rsi.status} — momentum shift imminent.`);
  return lines.slice(0, 3).join('\n') || '📌 Multi-timeframe confluence confirms trade setup.';
}

module.exports = { generateSignal, generateSignalForPair, generateBestSignal, formatSignalMessage };
