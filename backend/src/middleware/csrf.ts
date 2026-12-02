import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '@kinetix/types';
import { env } from '../config/env.js';
import { getBearerToken, SESSION_COOKIE_NAME } from './auth.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
const allowedOrigins = new Set([
  env.CLIENT_ORIGIN,
  ...(env.NODE_ENV === 'production' ? [] : ['http://localhost:3000']),
]);

export function csrfProtection(req: Request, res: Response<ApiResponse>, next: NextFunction): void {
  if (
    safeMethods.has(req.method) ||
    getBearerToken(req) ||
    !req.cookies?.[SESSION_COOKIE_NAME]
  ) {
    next();
    return;
  }

  const origin = req.get('origin');
  if (origin && allowedOrigins.has(origin)) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    error: {
      code: 'CSRF_VALIDATION_FAILED',
      message: 'Request origin is not allowed',
    },
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
}
