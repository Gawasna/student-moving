import dotenv from 'dotenv';
import path from 'path';

// Load root .env or local .env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

if (process.env.NODE_ENV !== 'test') {
  if (!process.env.DATABASE_URL) {
    console.warn('[env] DATABASE_URL is not set; falling back to localhost:5432 (expected HP homelab in .env).');
  }
  if (process.env.STORAGE_DRIVER === 'http' && !process.env.STORAGE_ENDPOINT) {
    console.warn('[env] STORAGE_DRIVER=http but STORAGE_ENDPOINT is empty; storage requests will fail.');
  }
}

function parseEnvInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseEnvBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return raw.trim().toLowerCase() === 'true';
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
  NODE_ENV: nodeEnv,
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/student_moving_db?schema=public',
  API_URL: process.env.API_URL || 'http://localhost:4000/api',
  AUTH_SECRET: process.env.AUTH_SECRET || 'dev-secret-student-moving-jwt-key-2026',
  AUTH_CUSTOMER_ACCESS_TTL_SEC: parseEnvInt('AUTH_CUSTOMER_ACCESS_TTL_SEC', 1800),
  AUTH_CUSTOMER_REFRESH_TTL_SEC: parseEnvInt('AUTH_CUSTOMER_REFRESH_TTL_SEC', 2592000),
  AUTH_STAFF_ACCESS_TTL_SEC: parseEnvInt('AUTH_STAFF_ACCESS_TTL_SEC', 900),
  AUTH_STAFF_REFRESH_TTL_SEC: parseEnvInt('AUTH_STAFF_REFRESH_TTL_SEC', 43200),
  STORAGE_DRIVER: process.env.STORAGE_DRIVER || 'filesystem',
  STORAGE_PATH: process.env.STORAGE_PATH || path.resolve(__dirname, '../../uploads'),
  STORAGE_ENDPOINT: process.env.STORAGE_ENDPOINT || '',
  JOB_AUTO_CONFIRM_HOURS: parseEnvInt('JOB_AUTO_CONFIRM_HOURS', 48),
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '',
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || 'mailto:admin@student-moving.local',
  FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '',
  UPLOAD_POLICY_ENFORCE: parseEnvBool('UPLOAD_POLICY_ENFORCE', nodeEnv !== 'development'),
  UPLOAD_RATE_LIMIT_MAX: parseEnvInt('UPLOAD_RATE_LIMIT_MAX', 5),
  UPLOAD_RATE_LIMIT_WINDOW_SEC: parseEnvInt('UPLOAD_RATE_LIMIT_WINDOW_SEC', 60),
  UPLOAD_MAX_CONCURRENT_PER_USER: parseEnvInt('UPLOAD_MAX_CONCURRENT_PER_USER', 2),
  UPLOAD_SHORT_CAP_MB: parseEnvInt('UPLOAD_SHORT_CAP_MB', 30),
  UPLOAD_SHORT_CAP_COUNT: parseEnvInt('UPLOAD_SHORT_CAP_COUNT', 10),
  UPLOAD_SHORT_CAP_WINDOW_HOURS: parseEnvInt('UPLOAD_SHORT_CAP_WINDOW_HOURS', 1),
  UPLOAD_LONG_CAP_MB: parseEnvInt('UPLOAD_LONG_CAP_MB', 150),
  UPLOAD_LONG_CAP_COUNT: parseEnvInt('UPLOAD_LONG_CAP_COUNT', 40),
  UPLOAD_ORPHAN_TTL_MINUTES: parseEnvInt('UPLOAD_ORPHAN_TTL_MINUTES', 15),
  UPLOAD_STRIKE_LIMIT: parseEnvInt('UPLOAD_STRIKE_LIMIT', 5),
  UPLOAD_STRIKE_WINDOW_MINUTES: parseEnvInt('UPLOAD_STRIKE_WINDOW_MINUTES', 10),
  UPLOAD_BAN_MINUTES: parseEnvInt('UPLOAD_BAN_MINUTES', 60),
};
