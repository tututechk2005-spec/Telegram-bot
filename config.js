require('dotenv').config();

module.exports = {
  BOT_TOKEN: process.env.BOT_TOKEN || '',
  ADMIN_ID: parseInt(process.env.ADMIN_ID || '0'),
  TWELVE_DATA_KEY: process.env.TWELVE_DATA_KEY || '',

  PAIRS: ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'NAS100', 'US30'],

  TRACKER_INTERVAL_MS: 60 * 1000,

  TWELVE_DATA_SYMBOLS: {
    XAUUSD: 'XAU/USD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY',
    AUDUSD: 'AUD/USD',
    NAS100: 'IXIC',
    US30: 'DJI',
  },

  // Pip value per pair (1 pip = X price units)
  PIP_SIZE: {
    XAUUSD: 0.10,
    EURUSD: 0.0001,
    GBPUSD: 0.0001,
    USDJPY: 0.01,
    AUDUSD: 0.0001,
    NAS100: 1.0,
    US30: 1.0,
  },

  // Decimal precision per pair
  PRECISION: {
    XAUUSD: 2,
    EURUSD: 5,
    GBPUSD: 5,
    USDJPY: 3,
    AUDUSD: 5,
    NAS100: 2,
    US30: 2,
  },

  DB_DIR: './database',
};
