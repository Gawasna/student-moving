import dotenv from 'dotenv';
import path from 'path';

// Load root .env or local .env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/student_moving_db?schema=public',
  API_URL: process.env.API_URL || 'http://localhost:4000/api',
  AUTH_SECRET: process.env.AUTH_SECRET || 'dev-secret-student-moving-jwt-key-2026',
  STORAGE_DRIVER: process.env.STORAGE_DRIVER || 'filesystem',
  STORAGE_PATH: process.env.STORAGE_PATH || path.resolve(__dirname, '../../uploads'),
  STORAGE_ENDPOINT: process.env.STORAGE_ENDPOINT || '',
};
