import express, { Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { errorHandler } from './middleware/errorHandler.js';
import { csrfProtection } from './middleware/csrf.js';
import v1Router from './routes/v1/index.js';

export function createApp(): Express {
  const app = express();
  const allowedOrigins = [
    ...(env.CLIENT_ORIGIN ? [env.CLIENT_ORIGIN] : []),
    ...(env.NODE_ENV === 'production' ? [] : ['http://localhost:3000']),
  ];

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  app.use(requestIdMiddleware);
  if (env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(
          JSON.stringify({
            level: 'info',
            requestId: req.id,
            method: req.method,
            path: req.originalUrl,
            status: res.statusCode,
            durationMs: Date.now() - startedAt,
          })
        );
      });
      next();
    });
  }
  app.use(csrfProtection);

  // Mount API v1
  app.use('/api/v1', v1Router);

  // Fallback 404
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Endpoint ${req.method} ${req.path} not found`,
      },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(errorHandler);

  return app;
}
