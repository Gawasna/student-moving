import http from 'http';
import { createApp } from './app';
import { ENV } from './config/env';
import { prisma } from './db/prisma';
import { initRealtime } from './realtime/socket';
import {
  clearPendingQueueTimers,
  processExpiredPendingAssignments,
} from './services/coordinator-queue.service';
import { autoConfirmExpiredCompletedJobs } from './services/job-mutation.service';
import { sweepPickupDelaySla } from './services/eta-sla.service';
import { phoneBloomService } from './services/phone-bloom.service';
import { startOrphanCleanupScheduler, stopOrphanCleanupScheduler } from './services/upload-policy.service';
import { classifyError } from './utils/error-classifier';
import { createLogger } from './utils/logger';

const serverLogger = createLogger('Backend');
const bloomLogger = createLogger('PhoneBloom');
const autoConfirmLogger = createLogger('AutoConfirmJobs');
const SWEEP_ERROR_COOLDOWN_MS = 60_000;

const app = createApp();
const httpServer = http.createServer(app);
const io = initRealtime(httpServer);

phoneBloomService.initialize().catch((err) => {
  const classified = classifyError(err);
  bloomLogger.warn('Warmup failed, will lazy-init on demand', {
    code: classified.code,
    detail: classified.message,
  });
});

const AUTO_CONFIRM_INTERVAL_MS = 15 * 60 * 1000;
const autoConfirmTimer = setInterval(() => {
  autoConfirmExpiredCompletedJobs()
    .then((confirmedCount) => {
      if (confirmedCount > 0) {
        autoConfirmLogger.info('Auto-confirmed expired completed jobs', { count: confirmedCount });
      }
    })
    .catch((err) => {
      const classified = classifyError(err);
      if (classified.kind === 'db_unreachable') {
        autoConfirmLogger.warnOnce(
          classified.dedupeKey || 'auto-confirm:db',
          SWEEP_ERROR_COOLDOWN_MS,
          'Sweep skipped (database unreachable)',
          { code: classified.code, detail: classified.message }
        );
        return;
      }
      autoConfirmLogger.error(
        'Sweep failed',
        { code: classified.code, detail: classified.message },
        classified.shortStack
      );
    });
}, AUTO_CONFIRM_INTERVAL_MS);
autoConfirmTimer.unref();

startOrphanCleanupScheduler();

const PENDING_QUEUE_SWEEP_INTERVAL_MS = 30_000;
const pendingQueueSweepTimer = setInterval(() => {
  processExpiredPendingAssignments().catch((err) => {
    const classified = classifyError(err);
    if (classified.kind === 'db_unreachable') return;
    serverLogger.error(
      'Pending queue sweep failed',
      { code: classified.code, detail: classified.message },
      classified.shortStack
    );
  });
}, PENDING_QUEUE_SWEEP_INTERVAL_MS);
pendingQueueSweepTimer.unref();

const SLA_SWEEP_INTERVAL_MS = 60_000;
const slaSweepTimer = setInterval(() => {
  sweepPickupDelaySla().catch((err) => {
    const classified = classifyError(err);
    if (classified.kind === 'db_unreachable') return;
    serverLogger.error(
      'Pickup delay SLA sweep failed',
      { code: classified.code, detail: classified.message },
      classified.shortStack
    );
  });
}, SLA_SWEEP_INTERVAL_MS);
slaSweepTimer.unref();

httpServer.listen(ENV.PORT, () => {
  serverLogger.info('Running', {
    url: `http://localhost:${ENV.PORT}`,
    health: `http://localhost:${ENV.PORT}/health`,
    api: `http://localhost:${ENV.PORT}/api`,
  });
});

const SHUTDOWN_TIMEOUT_MS = 5000;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  serverLogger.info('Received shutdown signal, closing gracefully', { signal });
  clearInterval(autoConfirmTimer);
  clearInterval(pendingQueueSweepTimer);
  clearInterval(slaSweepTimer);
  clearPendingQueueTimers();
  stopOrphanCleanupScheduler();

  const forceExitTimer = setTimeout(() => {
    serverLogger.warn('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    await prisma.$disconnect();
    clearTimeout(forceExitTimer);
    serverLogger.info('Shutdown complete');
    process.exit(0);
  } catch (err) {
    const classified = classifyError(err);
    serverLogger.error('Error during shutdown', { code: classified.code, detail: classified.message }, classified.shortStack);
    process.exit(1);
  }
}

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});
