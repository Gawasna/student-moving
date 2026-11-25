import { Router } from 'express';
import { healthRouter } from './health.routes';
import { authRouter } from './auth.routes';
import { bookingRouter } from './booking.routes';
import { jobRouter } from './job.routes';
import { itemRouter } from './item.routes';
import { syncRouter } from './sync.routes';
import { fileRouter } from './file.routes';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/bookings', bookingRouter);
apiRouter.use('/jobs', jobRouter);
apiRouter.use('/items', itemRouter);
apiRouter.use('/sync', syncRouter);
apiRouter.use('/files', fileRouter);
