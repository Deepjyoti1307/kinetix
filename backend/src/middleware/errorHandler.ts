import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ApiResponse } from '@kinetix/types';
import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError.js';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response<ApiResponse>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const requestId = req.id;
  const timestamp = new Date().toISOString();

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request payload validation failed',
        details: err.flatten(),
      },
      requestId,
      timestamp,
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
      requestId,
      timestamp,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with the provided unique value already exists',
        },
        requestId,
        timestamp,
      });
      return;
    }

    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found',
        },
        requestId,
        timestamp,
      });
      return;
    }
  }

  const bodyParseStatus = (err as { status?: number; type?: string }).type === 'entity.parse.failed';
  if (err instanceof SyntaxError && bodyParseStatus) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
      requestId,
      timestamp,
    });
    return;
  }

  console.error(`[Error] [RequestID: ${requestId}]`, err);

  const statusCode = (err as { status?: number }).status || 500;
  const message =
    process.env.NODE_ENV === 'production' && statusCode === 500
      ? 'An unexpected internal server error occurred'
      : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
    requestId,
    timestamp,
  });
}
