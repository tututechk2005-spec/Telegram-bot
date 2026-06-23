// Signal card image generator using canvas
// Falls back gracefully if canvas native libs are unavailable

let canvasAvailable = false;
let createCanvas, registerFont;

try {
  const c = require('canvas');
  createCanvas   = c.createCanvas;
  registerFont   = c.registerFont;
  canvasAvailable = true;
} catch {}

// ─── Color palette ─────────────────────────────────────────────────────────────
const C = {
  bg:        '#0d0f1a',
  panel:     '#13172a',
  border:    '#FFD700',
  gold:      '#FFD700',
  goldDim:   '#c9a600',
  green:     '#00c896',
  red:       '#ff4d6d',
  white:     '#f0f0f0',
  muted:     '#8892a4',
  divider:   '#1e2540',
  buy:       '#00c896',
  sell:      '#ff4d6d',
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawLabel(ctx, label, value, x, y, valueColor) {
  ctx.fillStyle = C.muted;
  ctx.font      = '500 22px sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = valueColor || C.white;
  ctx.font      = '700 22px sans-serif';
  ctx.fillText(value, x + 180, y);
}

async function generateSignalCard(signal) {
  if (!canvasAvailable) return null;

  const W = 800, H = 920;
  const canvas = createCanvas(W, H);
  const ctx    = canvas.getContext('2d');

  // Background
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // Gold top border bar
  ctx.fillStyle = C.gold;
  ctx.fillRect(0, 0, W, 6);

  // Header panel
  ctx.fillStyle = C.panel;
  roundRect(ctx, 20, 20, W - 40, 110, 16);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth   = 1.5;
  ctx.stroke();

  // Bot name
  ctx.fillStyle  = C.gold;
  ctx.font       = 'bold 28px sans-serif';
  ctx.textAlign  = 'center';
  ctx.fillText('⚡ FOREX VIP SIGNALS ⚡', W / 2, 68);

  // Pair + direction badge
  const isBuy    = signal.direction === 'BUY';
  const dirColor = isBuy ? C.buy : C.sell;
  const dirLabel = isBuy ? '▲ BUY' : '▼ SELL';

  ctx.fillStyle = dirColor + '22';
  roundRect(ctx, 60, 82, W - 120, 36, 10);
  ctx.fill();
  ctx.fillStyle = dirColor;
  ctx.font      = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${signal.pair}   ${dirLabel}`, W / 2, 106);

  // Divider
  ctx.strokeStyle = C.divider;
  ctx.lineWidth   = 1;
  ctx.beginPath(); ctx.moveTo(40, 144); ctx.lineTo(W - 40, 144); ctx.stroke();

  // ── Trade levels section ──────────────────────────────────────────────────
  ctx.textAlign  = 'left';
  ctx.fillStyle  = C.gold;
  ctx.font       = 'bold 20px sans-serif';
  ctx.fillText('💰 TRADE LEVELS', 40, 175);

  const lvRows = [
    ['Entry Price',  String(signal.entry),  C.white],
    ['Stop Loss',    String(signal.sl),      C.sell],
    ['TP1  (+10 pips)', String(signal.tp1),  C.buy],
    ['TP2  (+20 pips)', String(signal.tp2),  C.buy],
    ['TP3  (+30 pips)', String(signal.tp3),  C.buy],
    ['Risk:Reward',  `1 : ${signal.rr}`,     C.gold],
  ];
  lvRows.forEach(([lbl, val, col], i) => drawLabel(ctx, lbl, val, 40, 205 + i * 36, col));

  // Divider
  ctx.strokeStyle = C.divider;
  ctx.beginPath(); ctx.moveTo(40, 430); ctx.lineTo(W - 40, 430); ctx.stroke();

  // ── Signal quality ─────────────────────────────────────────────────────────
  ctx.fillStyle = C.gold;
  ctx.font      = 'bold 20px sans-serif';
  ctx.fillText('📊 SIGNAL QUALITY', 40, 460);

  // Confidence bar
  const barX = 40, barY = 475, barW = W - 80, barH = 26;
  ctx.fillStyle = '#1e2540';
  roundRect(ctx, barX, barY, barW, barH, 6); ctx.fill();
  const fillW = Math.round(barW * signal.confidence / 100);
  const barGrad = ctx.createLinearGradient(barX, 0, barX + fillW, 0);
  barGrad.addColorStop(0, isBuy ? '#006644' : '#8b0000');
  barGrad.addColorStop(1, dirColor);
  ctx.fillStyle = barGrad;
  roundRect(ctx, barX, barY, fillW, barH, 6); ctx.fill();
  ctx.fillStyle = C.white;
  ctx.font      = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${signal.confidence}%  ${signal.strength}`, W / 2, barY + 18);
  ctx.textAlign = 'left';

  const qRows = [
    ['Trend M15', (signal.trend  || 'N/A').toUpperCase(), signal.trend  === 'bullish' ? C.buy : signal.trend  === 'bearish' ? C.sell : C.muted],
    ['Trend H1',  (signal.htfTrend || 'N/A').toUpperCase(), signal.htfTrend === 'bullish' ? C.buy : signal.htfTrend === 'bearish' ? C.sell : C.muted],
  ];
  qRows.forEach(([lbl, val, col], i) => drawLabel(ctx, lbl, val, 40, 520 + i * 36, col));

  // Divider
  ctx.strokeStyle = C.divider;
  ctx.beginPath(); ctx.moveTo(40, 600); ctx.lineTo(W - 40, 600); ctx.stroke();

  // ── SMC Confirmations ──────────────────────────────────────────────────────
  ctx.fillStyle = C.gold;
  ctx.font      = 'bold 20px sans-serif';
  ctx.fillText('🧠 SMC CONFIRMATIONS', 40, 630);

  const smcRows = [
    ['BOS',       signal.bos?.bos   ? '✅ ' + (signal.bos.direction  || '').toUpperCase() : '❌ Unconfirmed', signal.bos?.bos   ? C.buy : C.sell],
    ['CHoCH',     signal.choch?.choch?'✅ ' + (signal.choch.direction|| '').toUpperCase() : '❌ Unconfirmed', signal.choch?.choch? C.buy : C.sell],
    ['FVG',       signal.fvg?.fvg   ? '✅ ' + (signal.fvg.direction  || '').toUpperCase() : '❌ Not Found',   signal.fvg?.fvg   ? C.buy : C.muted],
    ['Liquidity', signal.liquidity?.swept ? '✅ Swept' : '⚠️ Monitoring', signal.liquidity?.swept ? C.buy : C.goldDim],
    ['RSI',       `${signal.rsi?.value || 'N/A'} — ${(signal.rsi?.status || '').toUpperCase()}`, C.white],
    ['MACD',      (signal.macd?.direction || 'neutral').toUpperCase(), signal.macd?.direction === 'bullish' ? C.buy : signal.macd?.direction === 'bearish' ? C.sell : C.muted],
    ['Volume',    (signal.volumeTrend || 'neutral').toUpperCase(), signal.volumeTrend === 'increasing' ? C.buy : C.muted],
  ];
  smcRows.forEach(([lbl, val, col], i) => drawLabel(ctx, lbl, val, 40, 660 + i * 34, col));

  // Divider
  ctx.strokeStyle = C.divider;
  ctx.beginPath(); ctx.moveTo(40, 906); ctx.lineTo(W - 40, 906); ctx.stroke();

  // Footer
  ctx.fillStyle  = C.muted;
  ctx.font       = '16px sans-serif';
  ctx.textAlign  = 'center';
  const ts = new Date(signal.createdAt).toUTCString().replace(' GMT', ' UTC');
  ctx.fillText(`Generated: ${ts}`, W / 2, 870);
  ctx.fillStyle = C.goldDim;
  ctx.fillText('⚠️  Always use proper risk management. Max 1–2% per trade.', W / 2, 895);

  // Gold bottom border
  ctx.fillStyle = C.gold;
  ctx.fillRect(0, H - 6, W, 6);

  return canvas.toBuffer('image/png');
}

module.exports = { generateSignalCard, canvasAvailable: () => canvasAvailable };
