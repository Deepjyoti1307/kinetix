import { Router, Request, Response } from 'express';
import { ApiResponse, HealthCheckData } from '@kinetix/types';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { cloudinaryService } from '../../services/cloudinary.service.js';

const router = Router();

function getStorageStatus(): 'configured' | 'pending' {
  return cloudinaryService.isConfigured() ? 'configured' : 'pending';
}

function getAiStatus(): 'configured' | 'pending' {
  if (env.FOOD_SCAN_PROVIDER === 'gemini') {
    return env.GEMINI_API_KEY ? 'configured' : 'pending';
  }
  return 'configured';
}

router.get('/health', (req: Request, res: Response<ApiResponse<HealthCheckData>>) => {
  const healthData: HealthCheckData = {
    status: 'healthy',
    version: '0.1.0',
    environment: env.NODE_ENV,
    uptime: Math.floor(process.uptime()),
    services: {
      database: env.DATABASE_URL ? 'connected' : 'pending',
      storage: getStorageStatus(),
      ai: getAiStatus(),
    },
  };

  res.status(200).json({
    success: true,
    data: healthData,
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
});

router.get(
  '/health/ready',
  async (req: Request, res: Response<ApiResponse<HealthCheckData>>) => {
    let dbStatus: 'connected' | 'disconnected' | 'pending' = 'pending';

    if (env.DATABASE_URL) {
      try {
        await prisma.$queryRaw`SELECT 1`;
        dbStatus = 'connected';
      } catch {
        dbStatus = 'disconnected';
      }
    }

    const isReady = dbStatus === 'connected';
    const healthData: HealthCheckData = {
      status: isReady ? 'healthy' : 'unhealthy',
      version: '0.1.0',
      environment: env.NODE_ENV,
      uptime: Math.floor(process.uptime()),
      services: {
        database: dbStatus,
        storage: getStorageStatus(),
        ai: getAiStatus(),
      },
    };

    res.status(isReady ? 200 : 503).json({
      success: isReady,
      data: healthData,
      ...(isReady
        ? {}
        : {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Database connectivity check failed',
            },
          }),
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
);

export default router;
