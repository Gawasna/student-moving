import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prismaLogger = createLogger('Prisma');
const PRISMA_EVENT_COOLDOWN_MS = 60_000;

export const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'warn' },
    { emit: 'event', level: 'error' },
  ],
});

prisma.$on('warn', (e) => {
  prismaLogger.warnOnce('prisma:warn', PRISMA_EVENT_COOLDOWN_MS, e.message);
});

prisma.$on('error', (e) => {
  const firstLine = e.message.split('\n').find((line) => line.trim().length > 0) || e.message;
  prismaLogger.warnOnce('prisma:error', PRISMA_EVENT_COOLDOWN_MS, firstLine);
});

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
