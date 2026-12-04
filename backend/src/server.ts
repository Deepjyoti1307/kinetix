import { createApp } from './app.js';
import { env } from './config/env.js';
import {
  startCleanupWorker,
  stopCleanupWorker,
} from './services/cloudinaryCleanup.worker.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`🚀 [Kinetix API] Server running at http://localhost:${env.PORT}`);
  console.log(`📡 Environment: ${env.NODE_ENV}`);
  console.log(`🔒 Allowed Origin: ${env.CLIENT_ORIGIN}`);
  if (env.NODE_ENV !== 'test') {
    startCleanupWorker();
  }
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  stopCleanupWorker();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  stopCleanupWorker();
  server.close(() => {
    console.log('HTTP server closed');
  });
});
