import http from 'http';
import { createApp } from './app';
import { ENV } from './config/env';
import { prisma } from './db/prisma';
import { initRealtime } from './realtime/socket';
import { autoConfirmExpiredCompletedJobs } from './services/job-mutation.service';
import { phoneBloomService } from './services/phone-bloom.service';
import { startOrphanCleanupScheduler, stopOrphanCleanupScheduler } from './services/upload-policy.service';

const app = createApp();
const httpServer = http.createServer(app);
const io = initRealtime(httpServer);

phoneBloomService.initialize().catch((err) => {
  console.warn('[PhoneBloomService] Warmup failed, will lazy-init on demand:', err);
});

const AUTO_CONFIRM_INTERVAL_MS = 15 * 60 * 1000;
const autoConfirmTimer = setInterval(() => {
  autoConfirmExpiredCompletedJobs().catch((err) => {
    console.warn('[AutoConfirmJobs] Sweep failed:', err);
  });
}, AUTO_CONFIRM_INTERVAL_MS);
autoConfirmTimer.unref();

startOrphanCleanupScheduler();

httpServer.listen(ENV.PORT, () => {
  console.log(`[Backend Server] Running on http://localhost:${ENV.PORT}`);
  console.log(`[Health Endpoint] http://localhost:${ENV.PORT}/health`);
  console.log(`[API Base] http://localhost:${ENV.PORT}/api`);
});

const SHUTDOWN_TIMEOUT_MS = 5000;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[Backend Server] Received ${signal}, shutting down gracefully...`);
  clearInterval(autoConfirmTimer);
  stopOrphanCleanupScheduler();

  const forceExitTimer = setTimeout(() => {
    console.warn('[Backend Server] Graceful shutdown timed out, forcing exit.');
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
    console.log('[Backend Server] Shutdown complete.');
    process.exit(0);
  } catch (err) {
    console.error('[Backend Server] Error during shutdown:', err);
    process.exit(1);
  }
}

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});
