import { prisma } from '../db/prisma.js';
import { cloudinaryService } from './cloudinary.service.js';

const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 60_000;

export interface CleanupWorkerBatchResult {
  processed: number;
  completed: number;
  failed: number;
}

export function computeNextAttemptAt(attempts: number, now: Date): Date {
  const backoffMs = BASE_BACKOFF_MS * Math.pow(2, Math.max(0, attempts - 1));
  return new Date(now.getTime() + backoffMs);
}

export async function processPendingCleanupJobs(options?: {
  batchSize?: number;
  now?: Date;
}): Promise<CleanupWorkerBatchResult> {
  const batchSize = options?.batchSize ?? 10;
  const now = options?.now ?? new Date();

  if (!cloudinaryService.isConfigured()) {
    return { processed: 0, completed: 0, failed: 0 };
  }

  const jobs = await prisma.cloudinaryCleanupJob.findMany({
    where: {
      OR: [
        { status: 'PENDING', nextAttemptAt: { lte: now } },
        {
          status: 'FAILED',
          attempts: { lt: MAX_ATTEMPTS },
          nextAttemptAt: { lte: now },
        },
      ],
    },
    orderBy: { nextAttemptAt: 'asc' },
    take: batchSize,
  });

  let completed = 0;
  let failed = 0;

  for (const job of jobs) {
    const claim = await prisma.cloudinaryCleanupJob.updateMany({
      where: {
        id: job.id,
        status: job.status,
      },
      data: {
        status: 'PROCESSING',
      },
    });

    if (claim.count === 0) {
      continue;
    }

    try {
      await cloudinaryService.destroyAsset(job.publicId);
      await prisma.cloudinaryCleanupJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          lastError: null,
        },
      });
      completed += 1;
    } catch (error) {
      const nextAttempts = job.attempts + 1;
      const message = error instanceof Error ? error.message : 'Unknown Cloudinary cleanup error';
      await prisma.cloudinaryCleanupJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          attempts: nextAttempts,
          lastError: message.slice(0, 1000),
          nextAttemptAt: computeNextAttemptAt(nextAttempts, now),
        },
      });
      failed += 1;
    }
  }

  return {
    processed: completed + failed,
    completed,
    failed,
  };
}

let intervalHandle: NodeJS.Timeout | null = null;

export function startCleanupWorker(intervalMs = 60_000): void {
  if (intervalHandle) {
    return;
  }

  intervalHandle = setInterval(() => {
    void processPendingCleanupJobs().catch((err) => {
      console.error('Cloudinary cleanup worker error:', err);
    });
  }, intervalMs);
  intervalHandle.unref();
}

export function stopCleanupWorker(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
