import { createApp } from './app';
import { ENV } from './config/env';

const app = createApp();

app.listen(ENV.PORT, () => {
  console.log(`[Backend Server] Running on http://localhost:${ENV.PORT}`);
  console.log(`[Health Endpoint] http://localhost:${ENV.PORT}/health`);
  console.log(`[API Base] http://localhost:${ENV.PORT}/api`);
});
