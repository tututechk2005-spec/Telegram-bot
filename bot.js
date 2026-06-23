const TelegramBot = require('node-telegram-bot-api');
const { BOT_TOKEN, ADMIN_ID, PAIRS } = require('./config');
const db = require('./database');
const { generateSignalForPair, generateBestSignal, formatSignalMessage } = require('./signals');
const { createPaymentRequest, submitProof, getUserPendingPayment, formatPaymentInstructions } = require('./payments');
const { isAdmin, handleAdminCallback, handleAdminText, sendAdminPanel, sendToAllVIP } = require('./admin');
const { isMarketOpen, marketClosedMessage } = require('./market');
const { generateSignalCard } = require('./imageGen');
const tracker = require('./tracker');

// ─── Rate limiting ─────────────────────────────────────────────────────────────
const RL = new Map();
function rateLimit(userId) {
  const now = Date.now();
  if (RL.has(userId) && now - RL.get(userId) < 4000) return true;
  RL.set(userId, now);
  return false;
}

// ─── User keyboards ────────────────────────────────────────────────────────────
const USER_KB = {
  reply_markup: {
    keyboard: [
      [{ text: '📊 Get Signal' }, { text: '📈 Market Pairs' }],
      [{ text: '👑 My VIP Status' }, { text: '💳 Subscribe / Pay' }],
      [{ text: '📋 Active Signals' }, { text: '📞 Support' }],
    ],
    resize_keyboard: true,
    persistent: true,
  }
};

// ─── User message IDs for clean editing ───────────────────────────────────────
const userLastMsg = new Map(); // userId -> messageId

async function sendOrEdit(bot, chatId, userId, text, opts = {}) {
  const prev = userLastMsg.get(userId);
  if (prev) {
    try {
      const edited = await bot.editMessageText(text, {
        chat_id: chatId, message_id: prev,
        parse_mode: 'HTML',
        reply_markup: opts.reply_markup,
      });
      userLastMsg.set(userId, edited.message_id || prev);
      return;
    } catch {}
  }
  const m = await bot.sendMessage(chatId, text, { parse_mode: 'HTML', ...opts });
  userLastMsg.set(userId, m.message_id);
}

// ─── Welcome screen ────────────────────────────────────────────────────────────
async function sendWelcome(bot, chatId, user, isVIP) {
  const settings = db.getSettings();
  const text = `
╔══════════════════════════════════╗
║   💎 ${settings.botName.toUpperCase().padEnd(24)} 💎   ║
╚══════════════════════════════════╝

${isVIP ? `👑 Welcome back, <b>VIP Member</b>!` : `👋 Welcome, <b>${user.firstName || user.username || 'Trader'}</b>!`}

${settings.welcomeMessage}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✨ <b>What you get with VIP:</b>
  📊 Real-time Forex signals
  🧠 Smart Money Concept analysis
  🎯 TP1 / TP2 / TP3 targets
  📡 Auto signal tracker & alerts
  💎 Up to 98% confidence signals

${isVIP
  ? `✅ <b>VIP Active</b> · Expires ${new Date(user.vipExpiry).toDateString()}`
  : `❌ <b>No VIP</b> · Subscribe for $${settings.subscriptionAmount} / ${settings.subscriptionDuration} days`}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();

  await bot.sendMessage(chatId, text, { parse_mode: 'HTML', ...USER_KB });
}

// ─── Pair selector inline keyboard ─────────────────────────────────────────────
const PAIR_SELECTOR = {
  inline_keyboard: [
    [{ text: 'XAUUSD 🥇', callback_data: 'sp:XAUUSD' }, { text: 'EURUSD 🇪🇺', callback_data: 'sp:EURUSD' }],
    [{ text: 'GBPUSD 🇬🇧', callback_data: 'sp:GBPUSD' }, { text: 'USDJPY 🇯🇵', callback_data: 'sp:USDJPY' }],
    [{ text: 'AUDUSD 🇦🇺', callback_data: 'sp:AUDUSD' }, { text: 'NAS100 📊',  callback_data: 'sp:NAS100'  }],
    [{ text: 'US30 🏛️',    callback_data: 'sp:US30'   }, { text: '🎲 Best Setup',callback_data: 'sp:AUTO'   }],
  ],
};

// ─── Bot factory ───────────────────────────────────────────────────────────────
function createBot() {
  if (!BOT_TOKEN) throw new Error('BOT_TOKEN is not set in .env');
  const bot = new TelegramBot(BOT_TOKEN, { polling: true });
  tracker.init(bot);

  // ── Message handler ──────────────────────────────────────────────────────────
  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const text   = msg.text || '';

    if (rateLimit(userId) && !isAdmin(userId)) return;

    // Register / update user
    let user = db.getUser(userId);
    if (!user) {
      user = db.saveUser(userId, {
        username:  msg.from.username   || null,
        firstName: msg.from.first_name || null,
        isVIP: false, vipExpiry: null,
        joinedAt: new Date().toISOString(),
      });
    } else if (msg.from.username && user.username !== msg.from.username) {
      db.saveUser(userId, { username: msg.from.username });
      user = db.getUser(userId);
    }
    const isVIP = user.isVIP && user.vipExpiry && user.vipExpiry > Date.now();

    // ── Admin text-state machine (broadcast, vip grant, settings edit) ────────
    if (isAdmin(userId)) {
      const handled = await handleAdminText(bot, msg);
      if (handled) return;
    }

    // ── Photo / document: payment proof ─────────────────────────────────────
    if (msg.photo || msg.document) {
      await handleProofSubmission(bot, msg, user);
      return;
    }

    // ── /start ──
    if (text === '/start' || text === '/menu') {
      if (isAdmin(userId)) {
        await sendAdminPanel(bot, chatId, userId);
      } else {
        await sendWelcome(bot, chatId, user, isVIP);
      }
      return;
    }

    // ── Signal button ──
    if (text === '📊 Get Signal' || text === '/signal') {
      await handleGetSignal(bot, chatId, userId, user, isVIP);
      return;
    }

    // ── Market pairs ──
    if (text === '📈 Market Pairs') {
      const pairs = PAIRS.map(p => `  • <code>${p}</code>`).join('\n');
      await bot.sendMessage(chatId, `
📈 <b>AVAILABLE PAIRS</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━
${pairs}

📊 Timeframes: M5, M15, H1, H4
🧠 Strategy: Smart Money Concepts
🎯 TP1: 10 pips · TP2: 20 pips · TP3: 30 pips

${isVIP ? '✅ VIP active — tap 📊 Get Signal to trade!' : '🔒 Subscribe to access premium signals.'}
`.trim(), { parse_mode: 'HTML' });
      return;
    }

    // ── VIP status ──
    if (text === '👑 My VIP Status') {
      await handleVIPStatus(bot, chatId, user, isVIP);
      return;
    }

    // ── Subscribe ──
    if (text === '💳 Subscribe / Pay' || text === '/subscribe') {
      await handleSubscribe(bot, chatId, user, isVIP);
      return;
    }

    // ── Active signals ──
    if (text === '📋 Active Signals') {
      await handleActiveSignals(bot, chatId, isVIP);
      return;
    }

    // ── Support ──
    if (text === '📞 Support') {
      await bot.sendMessage(chatId, `
📞 <b>SUPPORT</b>
━━━━━━━━━━━━━━━━━━━━━━━━
For help with your subscription or any issue:

• Send your payment proof via the bot
• Use 💳 <b>Subscribe / Pay</b> to start
• Admin responds within 24 hours

💡 <i>Make sure to send your TXID or screenshot after payment.</i>
`.trim(), { parse_mode: 'HTML' });
      return;
    }

    if (text === '/help') {
      await bot.sendMessage(chatId, `
📖 <b>COMMANDS</b>
━━━━━━━━━━━━━━━━
/start    — Main menu
/signal   — Get a signal
/subscribe— Subscribe to VIP
/help     — This list
`.trim(), { parse_mode: 'HTML' });
    }
  });

  // ── Callback handler ─────────────────────────────────────────────────────────
  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const userId = query.from.id;
    const data   = query.data;

    // Admin callbacks (a: prefix)
    if (isAdmin(userId) && data.startsWith('a:')) {
      await handleAdminCallback(bot, query);
      return;
    }

    try { await bot.answerCallbackQuery(query.id); } catch {}

    const user  = db.getUser(userId) || {};
    const isVIP = user.isVIP && user.vipExpiry && user.vipExpiry > Date.now();

    // ── Pair signal selection ──
    if (data.startsWith('sp:') && isVIP) {
      const pair = data.replace('sp:', '');
      // Edit the selector message to show "Analyzing…"
      try {
        await bot.editMessageText(
          `⏳ <b>Analyzing ${pair === 'AUTO' ? 'best setup' : pair}…</b>\n\n🔍 Fetching live price…\n📊 Running SMC analysis…\n💧 Checking liquidity…`,
          { chat_id: chatId, message_id: query.message.message_id, parse_mode: 'HTML' }
        );
      } catch {}
      await generateAndSendSignal(bot, chatId, userId, pair, query.message.message_id);
      return;
    }

    if (data === 'subscribe') {
      await handleSubscribe(bot, chatId, user, isVIP);
      return;
    }

    if (data === 'submit_proof') {
      await bot.sendMessage(chatId, '📸 Send your payment screenshot or transaction ID as a photo now.');
      return;
    }

    if (data === 'get_signal') {
      await handleGetSignal(bot, chatId, userId, user, isVIP);
      return;
    }
  });

  bot.on('polling_error', (err) => {
    console.error('[POLL ERROR]', err.message || err);
  });

  return bot;
}

// ─── Signal flow ───────────────────────────────────────────────────────────────
async function handleGetSignal(bot, chatId, userId, user, isVIP) {
  if (!isVIP) {
    const settings = db.getSettings();
    await bot.sendMessage(chatId, `
🔒 <b>VIP ACCESS REQUIRED</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

This feature is available only for VIP members.

💰 Price:     <b>$${settings.subscriptionAmount} ${settings.paymentMethod}</b>
⏳ Duration:  <b>${settings.subscriptionDuration} days</b>
🌐 Network:   ${settings.network}

Subscribe now to get professional signals powered by Smart Money Concepts!
`.trim(), {
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: '💳 Subscribe Now', callback_data: 'subscribe' }]] },
    });
    return;
  }

  // Send pair selector (edit if there's an existing message, otherwise fresh)
  const m = await bot.sendMessage(chatId, '📊 <b>Select a pair for live analysis:</b>', {
    parse_mode: 'HTML',
    reply_markup: PAIR_SELECTOR,
  });
  userLastMsg.set(userId, m.message_id);
}

async function generateAndSendSignal(bot, chatId, userId, pair, editMsgId) {
  try {
    const signal    = pair === 'AUTO' ? await generateBestSignal() : await generateSignalForPair(pair);
    const formatted = formatSignalMessage(signal);

    // Delete the "Analyzing…" message
    try { await bot.deleteMessage(chatId, editMsgId); } catch {}
    userLastMsg.delete(userId);

    // Try to send signal card image first
    const imgBuf = await generateSignalCard(signal);
    if (imgBuf) {
      await bot.sendPhoto(chatId, imgBuf, {
        caption: formatted,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '🔄 New Signal', callback_data: 'get_signal' }]] },
      });
    } else {
      await bot.sendMessage(chatId, formatted, {
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '🔄 New Signal', callback_data: 'get_signal' }]] },
      });
    }
  } catch (err) {
    try { await bot.editMessageText('❌ Error generating signal. Please try again.', { chat_id: chatId, message_id: editMsgId, parse_mode: 'HTML' }); } catch {}
    console.error('[SIGNAL ERROR]', err.message);
  }
}

// ─── VIP status ───────────────────────────────────────────────────────────────
async function handleVIPStatus(bot, chatId, user, isVIP) {
  const settings = db.getSettings();
  if (isVIP) {
    const days = Math.ceil((user.vipExpiry - Date.now()) / 86400000);
    await bot.sendMessage(chatId, `
👑 <b>VIP STATUS — ACTIVE</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Status:     <b>ACTIVE</b>
📅 Expires:    ${new Date(user.vipExpiry).toDateString()}
⏳ Days Left:  <b>${days} day${days !== 1 ? 's' : ''}</b>

💎 <b>Full access:</b>
  • Professional Forex Signals
  • SMC Analysis (BOS, FVG, CHoCH)
  • Auto Tracker Alerts
  • Multi-Pair Coverage
`.trim(), { parse_mode: 'HTML' });
  } else {
    await bot.sendMessage(chatId, `
❌ <b>VIP STATUS — INACTIVE</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💰 Plan:      $${settings.subscriptionAmount} ${settings.paymentMethod}
⏳ Duration:  ${settings.subscriptionDuration} days
🌐 Network:   ${settings.network}

Subscribe to unlock premium signals!
`.trim(), {
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: '💳 Subscribe Now', callback_data: 'subscribe' }]] },
    });
  }
}

// ─── Subscribe flow ───────────────────────────────────────────────────────────
async function handleSubscribe(bot, chatId, user, isVIP) {
  if (isVIP) {
    await bot.sendMessage(chatId, `✅ You already have an active VIP subscription!\nExpires: ${new Date(user.vipExpiry).toDateString()}`);
    return;
  }
  const uid     = user.id || user.userId || chatId;
  const existing = getUserPendingPayment(uid);
  const payment  = existing || createPaymentRequest(uid, user.username);
  await bot.sendMessage(chatId, formatPaymentInstructions(payment), {
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: '📸 Submit Payment Proof', callback_data: 'submit_proof' }]] },
  });
}

// ─── Active signals ───────────────────────────────────────────────────────────
async function handleActiveSignals(bot, chatId, isVIP) {
  if (!isVIP) {
    await bot.sendMessage(chatId, '🔒 VIP access required to view active signals.', {
      reply_markup: { inline_keyboard: [[{ text: '💳 Subscribe', callback_data: 'subscribe' }]] },
    });
    return;
  }
  const active = db.getActiveSignals().slice(0, 5);
  if (!active.length) {
    await bot.sendMessage(chatId, '📋 No active signals at the moment.\nTap 📊 <b>Get Signal</b> to generate one!', { parse_mode: 'HTML' });
    return;
  }
  for (const s of active) {
    const dir = s.direction === 'BUY' ? '🟢 BUY' : '🔴 SELL';
    await bot.sendMessage(chatId, `
📋 <b>${s.pair} — ${dir}</b>
💰 Entry: <code>${s.entry}</code>  🛑 SL: <code>${s.sl}</code>
🎯 TP1: <code>${s.tp1}</code>  TP2: <code>${s.tp2}</code>  TP3: <code>${s.tp3}</code>
📊 Confidence: <b>${s.confidence}%</b>  |  ${s.strength}
${s.tp1Hit ? '✅ TP1 Hit' : '⏳ TP1 Pending'}${s.tp2Hit ? ' · ✅ TP2' : ''}${s.tp3Hit ? ' · ✅ TP3' : ''}
`.trim(), { parse_mode: 'HTML' });
  }
}

// ─── Payment proof submission ─────────────────────────────────────────────────
async function handleProofSubmission(bot, msg, user) {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const uid    = user.id || userId;
  const payment = getUserPendingPayment(uid);

  if (!payment) {
    await bot.sendMessage(chatId, '⚠️ No pending payment found.\nPlease tap 💳 <b>Subscribe / Pay</b> first to create a request.', { parse_mode: 'HTML' });
    return;
  }

  const fileId = msg.photo
    ? msg.photo[msg.photo.length - 1].file_id
    : msg.document?.file_id;
  if (!fileId) return;

  submitProof(payment.id, fileId);

  await bot.sendMessage(chatId, `
✅ <b>Payment Proof Received!</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Your proof is under review.
⏳ Admin will verify within 24 hours.

Once approved, your VIP access will activate automatically!

🆔 ID: <code>${payment.id.split('-')[0]}</code>
`.trim(), { parse_mode: 'HTML' });

  // Forward to admin
  try {
    await bot.sendPhoto(ADMIN_ID, fileId, {
      caption: `💳 <b>PAYMENT PROOF</b>\n👤 User: ${uid} (@${user.username || 'N/A'})\n💰 ${payment.amount} ${payment.currency}\n🆔 <code>${payment.id}</code>`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Approve', callback_data: `a:approve:${payment.id}` },
          { text: '❌ Reject',  callback_data: `a:reject:${payment.id}`  },
        ]],
      },
    });
  } catch {}
}

module.exports = { createBot };
