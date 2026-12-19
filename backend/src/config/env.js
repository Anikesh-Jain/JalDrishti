const path = require('path');
const dotenv = require('dotenv');

// Load .env file from backend root directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT, 10) || 5000,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jaldrishti',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  JWT_SECRET: process.env.JWT_SECRET || 'jaldrishti_default_dev_secret_key_2026',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  RATE_LIMIT_AUTH_WINDOW_MS: parseInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 10) || 15 * 60 * 1000,
  RATE_LIMIT_AUTH_MAX: parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10) || 20,
  RATE_LIMIT_API_WINDOW_MS: parseInt(process.env.RATE_LIMIT_API_WINDOW_MS, 10) || 15 * 60 * 1000,
  RATE_LIMIT_API_MAX: parseInt(process.env.RATE_LIMIT_API_MAX, 10) || 200,
  BODY_LIMIT: process.env.BODY_LIMIT || '10kb',
  ALERT_DEBOUNCE_WINDOW_MS: parseInt(process.env.ALERT_DEBOUNCE_WINDOW_MS, 10) || 15 * 60 * 1000,
  // Phase 10: SMS Gateway & Notification Configuration
  SMS_ENABLED: process.env.SMS_ENABLED === 'false' ? false : true,
  SMS_PROVIDER: (process.env.SMS_PROVIDER || 'mock').toLowerCase(),
  SMS_API_KEY: process.env.SMS_API_KEY || '',
  SMS_API_SECRET: process.env.SMS_API_SECRET || '',
  SMS_SENDER: process.env.SMS_SENDER || 'JALDRISHTI',
  SMS_RECIPIENT: process.env.SMS_RECIPIENT || '+919876543210',
  // Phase 23: AI Water Image Screening Configuration
  AI_SCREENING_PROVIDER: (process.env.AI_SCREENING_PROVIDER || 'gemini').toLowerCase(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  AI_SCREENING_MODEL: (() => {
    const configuredModel = process.env.AI_SCREENING_MODEL;
    if (!configuredModel || configuredModel === 'gemini-2.5-flash' || configuredModel === 'models/gemini-2.5-flash') {
      return 'gemini-3.8-flash';
    }
    return configuredModel.replace(/^models\//, '');
  })(),
  IMAGE_MAX_SIZE_BYTES: parseInt(process.env.IMAGE_MAX_SIZE_BYTES, 10) || 5 * 1024 * 1024,
  RATE_LIMIT_IMAGE_WINDOW_MS: parseInt(process.env.RATE_LIMIT_IMAGE_WINDOW_MS, 10) || 15 * 60 * 1000,
  RATE_LIMIT_IMAGE_MAX: parseInt(process.env.RATE_LIMIT_IMAGE_MAX, 10) || 20,
  // Software-Only Water-Quality Simulation & Scheduler Configuration (Phase 2)
  SIMULATION_ENABLED: process.env.SIMULATION_ENABLED === 'false' ? false : true,
  SIMULATION_ALLOW_IN_TEST: process.env.SIMULATION_ALLOW_IN_TEST === 'true',
  SIMULATION_INTERVAL_MS: (() => {
    const parsed = parseInt(process.env.SIMULATION_INTERVAL_MS, 10);
    return Number.isFinite(parsed) && parsed >= 1000 ? parsed : 30000;
  })(),
  SIMULATION_BACKFILL_HOURS: (() => {
    const parsed = parseInt(process.env.SIMULATION_BACKFILL_HOURS, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 6;
  })(),
  SIMULATION_BACKFILL_STEP_MINUTES: (() => {
    const parsed = parseInt(process.env.SIMULATION_BACKFILL_STEP_MINUTES, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 15;
  })(),
  SIMULATION_RETENTION_DAYS: (() => {
    const parsed = parseInt(process.env.SIMULATION_RETENTION_DAYS, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 30;
  })(),
  SIMULATION_MAX_READINGS_PER_NODE: (() => {
    const parsed = parseInt(process.env.SIMULATION_MAX_READINGS_PER_NODE, 10);
    return Number.isFinite(parsed) && parsed >= 100 ? parsed : 10000;
  })(),
  SIMULATION_RETENTION_CHECK_INTERVAL_MS: (() => {
    const parsed = parseInt(process.env.SIMULATION_RETENTION_CHECK_INTERVAL_MS, 10);
    return Number.isFinite(parsed) && parsed >= 10000 ? parsed : 60 * 60 * 1000;
  })(),
  DEMO_MODE_DEFAULT: (() => {
    const inTest = process.env.NODE_ENV === 'test' || Boolean(process.env.TEST_MONGODB_URI);
    if (process.env.DEMO_MODE_DEFAULT === 'false') return false;
    if (process.env.DEMO_MODE_DEFAULT === 'true') return true;
    return !inTest;
  })(),
  isTest: process.env.NODE_ENV === 'test' || Boolean(process.env.TEST_MONGODB_URI),
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production'
};

// Security validation: verify essential configuration without printing secrets
if (env.isProduction) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'jaldrishti_default_dev_secret_key_2026') {
    console.warn('[SECURITY WARNING] Production environment detected with insecure/default JWT_SECRET!');
  }
}

module.exports = env;

