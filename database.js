const fs = require('fs');
const path = require('path');
const { DB_DIR } = require('./config');

const FILES = {
  users: path.join(DB_DIR, 'users.json'),
  signals: path.join(DB_DIR, 'signals.json'),
  payments: path.join(DB_DIR, 'payments.json'),
  settings: path.join(DB_DIR, 'settings.json'),
  tracker: path.join(DB_DIR, 'tracker.json'),
};

const DEFAULTS = {
  users: {},
  signals: [],
  payments: [],
  settings: {
    walletAddress: 'TRX_WALLET_ADDRESS_HERE',
    network: 'TRC20',
    paymentMethod: 'USDT',
    subscriptionAmount: 30,
    subscriptionDuration: 30,
    botName: 'ForexVIP Signals',
    welcomeMessage: 'Welcome to the #1 Forex Signal Bot! Get professional trading signals powered by Smart Money Concepts.',
  },
  tracker: [],
};

function ensureDir() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
}

function load(key) {
  ensureDir();
  if (!fs.existsSync(FILES[key])) {
    fs.writeFileSync(FILES[key], JSON.stringify(DEFAULTS[key], null, 2));
    return JSON.parse(JSON.stringify(DEFAULTS[key]));
  }
  try {
    return JSON.parse(fs.readFileSync(FILES[key], 'utf8'));
  } catch {
    fs.writeFileSync(FILES[key], JSON.stringify(DEFAULTS[key], null, 2));
    return JSON.parse(JSON.stringify(DEFAULTS[key]));
  }
}

function save(key, data) {
  ensureDir();
  fs.writeFileSync(FILES[key], JSON.stringify(data, null, 2));
}

const db = {
  getUser(id) {
    const users = load('users');
    return users[id] || null;
  },
  saveUser(id, data) {
    const users = load('users');
    users[id] = { ...users[id], ...data, id };
    save('users', users);
    return users[id];
  },
  getAllUsers() {
    return load('users');
  },
  getVIPUsers() {
    const users = load('users');
    const now = Date.now();
    return Object.values(users).filter(u => u.isVIP && u.vipExpiry && u.vipExpiry > now);
  },

  getSignals() { return load('signals'); },
  saveSignal(signal) {
    const signals = load('signals');
    signals.unshift(signal);
    if (signals.length > 500) signals.splice(500);
    save('signals', signals);
    return signal;
  },
  updateSignal(id, update) {
    const signals = load('signals');
    const idx = signals.findIndex(s => s.id === id);
    if (idx !== -1) { signals[idx] = { ...signals[idx], ...update }; save('signals', signals); }
  },
  getActiveSignals() {
    return load('signals').filter(s => s.status === 'active');
  },

  getPayments() { return load('payments'); },
  addPayment(payment) {
    const payments = load('payments');
    payments.unshift(payment);
    save('payments', payments);
    return payment;
  },
  updatePayment(id, update) {
    const payments = load('payments');
    const idx = payments.findIndex(p => p.id === id);
    if (idx !== -1) { payments[idx] = { ...payments[idx], ...update }; save('payments', payments); }
  },
  getPendingPayments() {
    return load('payments').filter(p => p.status === 'pending');
  },

  getSettings() { return load('settings'); },
  saveSettings(data) {
    const s = load('settings');
    save('settings', { ...s, ...data });
  },

  getTracker() { return load('tracker'); },
  addTrackerEntry(entry) {
    const tracker = load('tracker');
    tracker.unshift(entry);
    if (tracker.length > 1000) tracker.splice(1000);
    save('tracker', tracker);
  },
  updateTracker(signalId, update) {
    const tracker = load('tracker');
    const idx = tracker.findIndex(t => t.signalId === signalId);
    if (idx !== -1) { tracker[idx] = { ...tracker[idx], ...update }; save('tracker', tracker); }
  },
};

module.exports = db;
