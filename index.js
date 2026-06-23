require('dotenv').config();
const { createBot } = require('./bot');
const tracker = require('./tracker');
const db = require('./database');

console.log('');
console.log('╔══════════════════════════════════╗');
console.log('║    💎 FOREX VIP SIGNAL BOT 💎    ║');
console.log('╚══════════════════════════════════╝');
console.log('');

function validateConfig() {
  const errors = [];
  if (!process.env.BOT_TOKEN) errors.push('❌ BOT_TOKEN is missing from .env');
  if (!process.env.ADMIN_ID) errors.push('❌ ADMIN_ID is missing from .env');
  if (!process.env.TWELVE_DATA_KEY) errors.push('⚠️  TWELVE_DATA_KEY is missing — will use fallback pricing');
  if (errors.length) {
    errors.forEach(e => console.error(e));
    if (errors.some(e => e.startsWith('❌'))) {
      console.error('\nFix the above errors and restart.');
      process.exit(1);
    }
  }
}

function printStartupInfo() {
  const settings = db.getSettings();
  const users = Object.values(db.getAllUsers());
  const vip = db.getVIPUsers();
  console.log('📊 Bot Settings:');
  console.log(`   Plan: $${settings.subscriptionAmount} ${settings.paymentMethod} / ${settings.subscriptionDuration} days`);
  console.log(`   Network: ${settings.network}`);
  console.log(`   Wallet: ${settings.walletAddress.substring(0, 16)}...`);
  console.log('');
  console.log('👥 Database:');
  console.log(`   Total users: ${users.length}`);
  console.log(`   VIP users:   ${vip.length}`);
  console.log('');
}

async function main() {
  try {
    validateConfig();
    printStartupInfo();

    console.log('🤖 Starting Telegram bot...');
    const bot = createBot();

    console.log('📡 Starting signal tracker...');
    tracker.startTracker();

    console.log('');
    console.log('✅ Bot is running! Press Ctrl+C to stop.');
    console.log('');

    process.on('SIGINT', () => {
      console.log('\n🛑 Shutting down gracefully...');
      tracker.stopTracker();
      try { bot.stopPolling(); } catch {}
      console.log('👋 Goodbye!');
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      tracker.stopTracker();
      try { bot.stopPolling(); } catch {}
      process.exit(0);
    });

    process.on('uncaughtException', (err) => {
      console.error('[UNCAUGHT EXCEPTION]', err.message);
    });

    process.on('unhandledRejection', (reason) => {
      console.error('[UNHANDLED REJECTION]', reason);
    });

  } catch (err) {
    console.error('❌ Failed to start bot:', err.message);
    process.exit(1);
  }
}

main();
