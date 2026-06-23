const db = require('./database');
const { ADMIN_ID, PAIRS } = require('./config');
const tracker = require('./tracker');

function isAdmin(userId) {
  return parseInt(userId) === parseInt(ADMIN_ID);
}

// ─── Admin state: track the ONE active panel message per admin ─────────────────
const adminSession = new Map(); // userId -> { messageId, step, data }

function getSession(userId) {
  if (!adminSession.has(userId)) adminSession.set(userId, { messageId: null, step: 'main', data: {} });
  return adminSession.get(userId);
}
function setSession(userId, patch) {
  const s = getSession(userId);
  adminSession.set(userId, { ...s, ...patch });
}

// ─── Keyboards ─────────────────────────────────────────────────────────────────
const KB = {
  main: {
    inline_keyboard: [
      [{ text: '📊 Dashboard',      callback_data: 'a:dashboard' }, { text: '📈 Generate Signal', callback_data: 'a:gen_pick' }],
      [{ text: '📤 Send to VIPs',   callback_data: 'a:send_pick' }, { text: '📢 Broadcast',       callback_data: 'a:broadcast' }],
      [{ text: '👥 Users',           callback_data: 'a:users'    }, { text: '💳 Payments',         callback_data: 'a:payments' }],
      [{ text: '📊 Statistics',      callback_data: 'a:stats'    }, { text: '⚙️ Settings',          callback_data: 'a:settings' }],
      [{ text: '🔄 Tracker Logs',    callback_data: 'a:tracker'  }],
    ],
  },
  pairPick: (prefix) => ({
    inline_keyboard: [
      [{ text: 'XAUUSD 🥇', callback_data: `${prefix}:XAUUSD` }, { text: 'EURUSD 🇪🇺', callback_data: `${prefix}:EURUSD` }],
      [{ text: 'GBPUSD 🇬🇧', callback_data: `${prefix}:GBPUSD` }, { text: 'USDJPY 🇯🇵', callback_data: `${prefix}:USDJPY` }],
      [{ text: 'AUDUSD 🇦🇺', callback_data: `${prefix}:AUDUSD` }, { text: 'NAS100 📊', callback_data: `${prefix}:NAS100` }],
      [{ text: 'US30 🏛️',    callback_data: `${prefix}:US30`   }, { text: '🎲 Random',  callback_data: `${prefix}:AUTO`   }],
      [{ text: '⬅️ Back',    callback_data: 'a:main' }],
    ],
  }),
  back: { inline_keyboard: [[{ text: '⬅️ Back to Menu', callback_data: 'a:main' }]] },
  settingsMenu: {
    inline_keyboard: [
      [{ text: '💳 Wallet Address',       callback_data: 'a:set:walletAddress'       }],
      [{ text: '🌐 Network (TRC20/ERC20)',callback_data: 'a:set:network'              }],
      [{ text: '💰 Payment Method',       callback_data: 'a:set:paymentMethod'        }],
      [{ text: '💵 Subscription Amount',  callback_data: 'a:set:subscriptionAmount'   }],
      [{ text: '⏳ Subscription Duration',callback_data: 'a:set:subscriptionDuration' }],
      [{ text: '🤖 Bot Name',             callback_data: 'a:set:botName'              }],
      [{ text: '⬅️ Back',                 callback_data: 'a:main'                     }],
    ],
  },
};

// ─── Build panel content ────────────────────────────────────────────────────────
async function buildDashboard() {
  const allUsers   = Object.values(db.getAllUsers());
  const vip        = db.getVIPUsers();
  const signals    = db.getSignals();
  const payments   = db.getPayments();
  const pending    = db.getPendingPayments();
  const settings   = db.getSettings();
  const stats      = tracker.getStats();
  const revenue    = payments.filter(p => p.status === 'approved').length * settings.subscriptionAmount;

  return `
👑 <b>ADMIN DASHBOARD</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

👥 <b>USERS</b>
  • Total:       <b>${allUsers.length}</b>
  • VIP Active:  <b>${vip.length}</b>
  • Free:        <b>${allUsers.length - vip.length}</b>

📊 <b>SIGNALS</b>
  • Active:      <b>${stats.active}</b>
  • Closed:      <b>${signals.filter(s => s.status === 'closed').length}</b>
  • Total:       <b>${signals.length}</b>

🎯 <b>PERFORMANCE</b>
  • Wins:        <b>${stats.wins}</b>  |  Losses: <b>${stats.losses}</b>
  • Win Rate:    <b>${stats.winRate}%</b>
  • TP1 / TP2 / TP3:  ${stats.tp1Hits} / ${stats.tp2Hits} / ${stats.tp3Hits}

💰 <b>REVENUE</b>
  • Pending:     <b>${pending.length}</b> payment(s)
  • Earned:      <b>~$${revenue} ${settings.paymentMethod}</b>

⚙️ Plan: <b>$${settings.subscriptionAmount} / ${settings.subscriptionDuration} days</b>  •  ${settings.network}

<i>Last refresh: ${new Date().toUTCString()}</i>
`.trim();
}

function buildStats() {
  const stats    = tracker.getStats();
  const settings = db.getSettings();
  const approved = db.getPayments().filter(p => p.status === 'approved');
  const revenue  = approved.length * settings.subscriptionAmount;
  return `
📈 <b>TRADING STATISTICS</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🏆 Total Closed:  <b>${stats.total}</b>
✅ Wins:          <b>${stats.wins}</b>
❌ Losses:        <b>${stats.losses}</b>
📊 Win Rate:      <b>${stats.winRate}%</b>
🔵 Active Now:    <b>${stats.active}</b>

🎯 <b>TP Performance:</b>
  TP1 Hit:  <b>${stats.tp1Hits}</b> times
  TP2 Hit:  <b>${stats.tp2Hits}</b> times
  TP3 Hit:  <b>${stats.tp3Hits}</b> times

💰 <b>Revenue:</b>
  Subscriptions:  <b>${approved.length}</b>
  Total Earned:   <b>~$${revenue} ${settings.paymentMethod}</b>
`.trim();
}

function buildSettings() {
  const s = db.getSettings();
  return `
⚙️ <b>BOT SETTINGS</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💳 Wallet:    <code>${s.walletAddress}</code>
🌐 Network:   <b>${s.network}</b>
💰 Method:    <b>${s.paymentMethod}</b>
💵 Amount:    <b>$${s.subscriptionAmount}</b>
⏳ Duration:  <b>${s.subscriptionDuration} days</b>
🤖 Bot Name:  <b>${s.botName}</b>

<i>Tap a button below to change a value.</i>
`.trim();
}

function buildTrackerText() {
  const stats = tracker.getStats();
  const logs  = db.getTracker().slice(0, 8);
  const lines = logs.map(t =>
    `${t.direction === 'BUY' ? '🟢' : '🔴'} <b>${t.pair}</b> ${t.direction} — ${t.status.toUpperCase()} ${t.result ? `| ${t.result}` : ''}`
  );
  return `
🔄 <b>TRACKER LOGS</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Active: <b>${stats.active}</b> | Wins: <b>${stats.wins}</b> | Losses: <b>${stats.losses}</b>

<b>Recent signals:</b>
${lines.join('\n') || 'No signals tracked yet.'}
`.trim();
}

function buildUsers() {
  const users = Object.values(db.getAllUsers()).slice(0, 15);
  if (!users.length) return '👥 No users yet.';
  const now = Date.now();
  const lines = users.map(u => {
    const vip = u.isVIP && u.vipExpiry && u.vipExpiry > now;
    return `${vip ? '👑' : '👤'} <code>${u.id}</code> @${u.username || 'N/A'}${vip ? ` | until ${new Date(u.vipExpiry).toDateString()}` : ''}`;
  });
  return `<b>👥 USERS (latest ${users.length})</b>\n━━━━━━━━━━━━━━━━━━━━━━━\n${lines.join('\n')}`;
}

// ─── Panel editor – always edits the ONE panel message ─────────────────────────
async function editPanel(bot, chatId, userId, text, keyboard) {
  const sess = getSession(userId);
  if (sess.messageId) {
    try {
      await bot.editMessageText(text, {
        chat_id: chatId, message_id: sess.messageId,
        parse_mode: 'HTML', reply_markup: keyboard,
      });
      return sess.messageId;
    } catch {}
  }
  // Send fresh if edit fails (first time or message deleted)
  const m = await bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: keyboard });
  setSession(userId, { messageId: m.message_id });
  return m.message_id;
}

// ─── Main handler ──────────────────────────────────────────────────────────────
async function handleAdminCallback(bot, query) {
  const chatId  = query.message.chat.id;
  const userId  = query.from.id;
  const msgId   = query.message.message_id;
  const data    = query.data;

  if (!isAdmin(userId)) return false;

  // Ensure our tracked messageId matches what was clicked
  setSession(userId, { messageId: msgId });

  try { await bot.answerCallbackQuery(query.id); } catch {}

  // ── Main menu ──
  if (data === 'a:main') {
    const text = await buildDashboard();
    await editPanel(bot, chatId, userId, text, KB.main);
    return true;
  }

  // ── Dashboard ──
  if (data === 'a:dashboard') {
    const text = await buildDashboard();
    await editPanel(bot, chatId, userId, text, KB.main);
    return true;
  }

  // ── Generate signal – pick pair ──
  if (data === 'a:gen_pick') {
    await editPanel(bot, chatId, userId, '📈 <b>Generate Signal</b>\n\nSelect a pair:', KB.pairPick('a:gen'));
    return true;
  }

  // ── Generate + send to VIP – pick pair ──
  if (data === 'a:send_pick') {
    await editPanel(bot, chatId, userId, '📤 <b>Send Signal to All VIP Users</b>\n\nSelect a pair:', KB.pairPick('a:send'));
    return true;
  }

  // ── Generate only (no broadcast) ──
  if (data.startsWith('a:gen:')) {
    const pair = data.split(':')[2];
    await editPanel(bot, chatId, userId, `⏳ Analyzing <b>${pair === 'AUTO' ? 'best setup' : pair}</b>...`, KB.back);
    const { generateSignalForPair, generateBestSignal, formatSignalMessage } = require('./signals');
    const signal    = pair === 'AUTO' ? await generateBestSignal() : await generateSignalForPair(pair);
    const formatted = formatSignalMessage(signal);
    await bot.sendMessage(chatId, formatted, { parse_mode: 'HTML' });
    await editPanel(bot, chatId, userId, await buildDashboard(), KB.main);
    return true;
  }

  // ── Generate + send to all VIP ──
  if (data.startsWith('a:send:')) {
    const pair = data.split(':')[2];
    await editPanel(bot, chatId, userId, `⏳ Generating <b>${pair === 'AUTO' ? 'best setup' : pair}</b> and broadcasting...`, KB.back);
    const { generateSignalForPair, generateBestSignal, formatSignalMessage } = require('./signals');
    const signal    = pair === 'AUTO' ? await generateBestSignal() : await generateSignalForPair(pair);
    const formatted = formatSignalMessage(signal);
    await bot.sendMessage(chatId, formatted, { parse_mode: 'HTML' });
    const result    = await sendToAllVIP(bot, formatted, { parse_mode: 'HTML' });
    await bot.sendMessage(chatId, `📤 Signal sent!\n✅ Delivered: ${result.sent} VIP users\n❌ Failed: ${result.failed}`);
    await editPanel(bot, chatId, userId, await buildDashboard(), KB.main);
    return true;
  }

  // ── Broadcast ──
  if (data === 'a:broadcast') {
    setSession(userId, { step: 'broadcast' });
    await editPanel(bot, chatId, userId,
      '📢 <b>Broadcast Message</b>\n\nType your message below and send it.\nI will forward it to all VIP users.',
      KB.back
    );
    return true;
  }

  // ── Users ──
  if (data === 'a:users') {
    await editPanel(bot, chatId, userId, buildUsers(), {
      inline_keyboard: [
        [{ text: '👑 Grant VIP', callback_data: 'a:vip_grant' }, { text: '🚫 Remove VIP', callback_data: 'a:vip_remove' }],
        [{ text: '⬅️ Back',      callback_data: 'a:main' }],
      ]
    });
    return true;
  }

  // ── Grant VIP ──
  if (data === 'a:vip_grant') {
    setSession(userId, { step: 'vip_grant' });
    await editPanel(bot, chatId, userId,
      '👑 <b>Grant VIP</b>\n\nSend message in format:\n<code>USER_ID DAYS</code>\n\nExample: <code>123456789 30</code>',
      KB.back
    );
    return true;
  }

  // ── Remove VIP ──
  if (data === 'a:vip_remove') {
    setSession(userId, { step: 'vip_remove' });
    await editPanel(bot, chatId, userId,
      '🚫 <b>Remove VIP</b>\n\nSend the <b>User ID</b> to remove:', KB.back
    );
    return true;
  }

  // ── Payments ──
  if (data === 'a:payments') {
    const pending = db.getPendingPayments();
    if (!pending.length) {
      await editPanel(bot, chatId, userId, '💳 <b>Payments</b>\n\n✅ No pending payments.', KB.back);
      return true;
    }
    await editPanel(bot, chatId, userId,
      `💳 <b>Payments</b>\n\n${pending.length} pending payment(s).\nSending them now...`,
      KB.back
    );
    for (const p of pending.slice(0, 8)) {
      const msg = `💳 <b>PENDING PAYMENT</b>\n👤 User: ${p.userId} (@${p.username || 'N/A'})\n💰 Amount: ${p.amount} ${p.currency}\n📅 Date: ${new Date(p.createdAt).toDateString()}\n🆔 ID: <code>${p.id}</code>`;
      const kb  = { inline_keyboard: [[{ text: '✅ Approve', callback_data: `a:approve:${p.id}` }, { text: '❌ Reject', callback_data: `a:reject:${p.id}` }]] };
      if (p.proofFileId) {
        try { await bot.sendPhoto(chatId, p.proofFileId, { caption: msg, parse_mode: 'HTML', reply_markup: kb }); continue; } catch {}
      }
      await bot.sendMessage(chatId, msg, { parse_mode: 'HTML', reply_markup: kb });
    }
    return true;
  }

  // ── Approve payment ──
  if (data.startsWith('a:approve:')) {
    const id = data.split(':')[2];
    const { approvePayment } = require('./payments');
    const result = approvePayment(id);
    if (!result) { await bot.answerCallbackQuery(query.id, { text: '❌ Not found.' }); return true; }
    const expDate = new Date(result.expiry).toDateString();
    try { await bot.editMessageReplyMarkup({ inline_keyboard: [[{ text: `✅ Approved — ${expDate}`, callback_data: 'noop' }]] }, { chat_id: chatId, message_id: msgId }); } catch {}
    try {
      await bot.sendMessage(result.payment.userId,
        `🎉 <b>VIP Access Approved!</b>\n\n✅ Subscription active!\n📅 Expires: ${expDate}\n\nUse 📊 <b>Get Signal</b> to start!`, { parse_mode: 'HTML' });
    } catch {}
    return true;
  }

  // ── Reject payment ──
  if (data.startsWith('a:reject:')) {
    const id = data.split(':')[2];
    const { rejectPayment } = require('./payments');
    const payment = rejectPayment(id, 'Payment could not be verified.');
    try { await bot.editMessageReplyMarkup({ inline_keyboard: [[{ text: '❌ Rejected', callback_data: 'noop' }]] }, { chat_id: chatId, message_id: msgId }); } catch {}
    if (payment) {
      try { await bot.sendMessage(payment.userId, `❌ <b>Payment Rejected</b>\n\nYour payment could not be verified. Please resubmit.`, { parse_mode: 'HTML' }); } catch {}
    }
    return true;
  }

  // ── Stats ──
  if (data === 'a:stats') {
    await editPanel(bot, chatId, userId, buildStats(), KB.back);
    return true;
  }

  // ── Tracker ──
  if (data === 'a:tracker') {
    await editPanel(bot, chatId, userId, buildTrackerText(), KB.back);
    return true;
  }

  // ── Settings ──
  if (data === 'a:settings') {
    await editPanel(bot, chatId, userId, buildSettings(), KB.settingsMenu);
    return true;
  }

  // ── Edit a specific setting ──
  if (data.startsWith('a:set:')) {
    const key = data.split(':')[2];
    const labels = {
      walletAddress: 'Wallet Address',
      network: 'Network (e.g. TRC20, ERC20)',
      paymentMethod: 'Payment Method (e.g. USDT, BTC)',
      subscriptionAmount: 'Subscription Amount (number)',
      subscriptionDuration: 'Subscription Duration in days',
      botName: 'Bot Name',
    };
    setSession(userId, { step: `set:${key}` });
    await editPanel(bot, chatId, userId,
      `⚙️ <b>Edit: ${labels[key] || key}</b>\n\nCurrent: <code>${db.getSettings()[key]}</code>\n\nSend the new value:`,
      KB.back
    );
    return true;
  }

  return false;
}

// ─── Handle text messages from admin (state machine) ──────────────────────────
async function handleAdminText(bot, msg) {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const text   = (msg.text || '').trim();
  if (!isAdmin(userId)) return false;

  const sess = getSession(userId);

  // Delete what the admin typed to keep chat clean
  try { await bot.deleteMessage(chatId, msg.message_id); } catch {}

  if (sess.step === 'broadcast') {
    setSession(userId, { step: 'main' });
    const result = await sendToAllVIP(bot, `📢 <b>Admin Message</b>\n\n${text}`, { parse_mode: 'HTML' });
    await bot.sendMessage(chatId, `✅ Broadcast sent to <b>${result.sent}</b> VIP users.`, { parse_mode: 'HTML' });
    await editPanel(bot, chatId, userId, await buildDashboard(), KB.main);
    return true;
  }

  if (sess.step === 'vip_grant') {
    setSession(userId, { step: 'main' });
    const [targetId, daysStr] = text.split(' ');
    const days = parseInt(daysStr) || 30;
    if (!targetId) { await bot.sendMessage(chatId, '⚠️ Format: USER_ID DAYS'); return true; }
    const expiry = Date.now() + days * 86400000;
    db.saveUser(targetId, { isVIP: true, vipExpiry: expiry, vipGrantedByAdmin: true });
    await bot.sendMessage(chatId, `✅ VIP granted to <code>${targetId}</code> for ${days} days.`, { parse_mode: 'HTML' });
    try { await bot.sendMessage(targetId, `👑 <b>VIP Access Granted!</b>\n\nYou have VIP for <b>${days} days</b>.\n\nUse 📊 <b>Get Signal</b>!`, { parse_mode: 'HTML' }); } catch {}
    await editPanel(bot, chatId, userId, await buildDashboard(), KB.main);
    return true;
  }

  if (sess.step === 'vip_remove') {
    setSession(userId, { step: 'main' });
    db.saveUser(text, { isVIP: false, vipExpiry: null });
    await bot.sendMessage(chatId, `✅ VIP removed from <code>${text}</code>.`, { parse_mode: 'HTML' });
    await editPanel(bot, chatId, userId, buildUsers(), {
      inline_keyboard: [[{ text: '⬅️ Back', callback_data: 'a:main' }]]
    });
    return true;
  }

  if (sess.step && sess.step.startsWith('set:')) {
    const key = sess.step.replace('set:', '');
    setSession(userId, { step: 'main' });
    const numKeys = ['subscriptionAmount', 'subscriptionDuration'];
    const val = numKeys.includes(key) ? parseFloat(text) : text;
    db.saveSettings({ [key]: val });
    await bot.sendMessage(chatId, `✅ <b>${key}</b> updated to <code>${val}</code>`, { parse_mode: 'HTML' });
    await editPanel(bot, chatId, userId, buildSettings(), KB.settingsMenu);
    return true;
  }

  return false;
}

// ─── Send message to all VIP users ────────────────────────────────────────────
async function sendToAllVIP(bot, message, opts = {}) {
  const vipUsers = db.getVIPUsers();
  let sent = 0, failed = 0;
  for (const user of vipUsers) {
    try { await bot.sendMessage(user.id, message, opts); sent++; await sleep(60); } catch { failed++; }
  }
  return { sent, failed };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ─── Admin keyboard (shown on /start instead of typing commands) ───────────────
async function sendAdminPanel(bot, chatId, userId) {
  const text = await buildDashboard();
  const m = await bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: KB.main });
  setSession(userId, { messageId: m.message_id, step: 'main' });
}

module.exports = { isAdmin, handleAdminCallback, handleAdminText, sendAdminPanel, sendToAllVIP, getSession, setSession };
