import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';
import { accountService } from '../src/services/account.service.js';
import { authService } from '../src/services/auth.service.js';
import { cloudinaryService } from '../src/services/cloudinary.service.js';
import { processPendingCleanupJobs } from '../src/services/cloudinaryCleanup.worker.js';
import { mealService } from '../src/services/meal.service.js';
import { progressService } from '../src/services/progress.service.js';
import { workoutService } from '../src/services/workout.service.js';

const now = new Date();
const ownerId = 'phase5-owner-id';
const validSession = {
  id: 'phase5-session-id',
  userId: ownerId,
  tokenHash: 'phase5-token-hash',
  userAgent: null,
  ipAddress: null,
  expiresAt: new Date(Date.now() + 60_000),
  createdAt: now,
  user: {
    id: ownerId,
    email: 'owner@kinetix.local',
    name: 'Owner',
    role: 'OWNER',
    createdAt: now,
    updatedAt: now,
    profile: null,
    passkeys: [],
    pinCredential: { id: 'pin-id', updatedAt: now },
  },
} satisfies NonNullable<Awaited<ReturnType<typeof authService.validateSession>>>;

function authenticate() {
  vi.spyOn(authService, 'validateSession').mockResolvedValue(validSession);
}

afterEach(() => {
  vi.restoreAllMocks();
  delete env.DATABASE_URL;
  delete env.CLOUDINARY_CLOUD_NAME;
  delete env.CLOUDINARY_API_KEY;
  delete env.CLOUDINARY_API_SECRET;
});

describe('Phase 5 integration & production readiness', () => {
  it('reports liveness on /health and DB connectivity on /health/ready', async () => {
    env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/kinetix';
    const app = createApp();

    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.status).toBe('healthy');
    expect(healthRes.headers['x-request-id']).toBeTruthy();

    vi.spyOn(prisma, '$queryRaw').mockResolvedValueOnce([{ '?column?': 1 }] as never);
    const readyOk = await request(app).get('/api/v1/health/ready');
    expect(readyOk.status).toBe(200);
    expect(readyOk.body.data.services.database).toBe('connected');

    vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB offline'));
    const readyFail = await request(app).get('/api/v1/health/ready');
    expect(readyFail.status).toBe(503);
    expect(readyFail.body.success).toBe(false);
    expect(readyFail.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('enforces CSRF on cookie-auth writes while allowing bearer-auth writes', async () => {
    authenticate();
    env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    env.CLOUDINARY_API_KEY = 'demo-key';
    env.CLOUDINARY_API_SECRET = 'demo-secret';

    const app = createApp();

    const cookieNoOrigin = await request(app)
      .post('/api/v1/media/sign-upload')
      .set('Cookie', ['kinetix_session=cookie-token'])
      .send({
        purpose: 'PROGRESS_MEDIA',
        mimeType: 'image/jpeg',
        fileSizeBytes: 1024,
      });

    expect(cookieNoOrigin.status).toBe(403);

    const bearerRes = await request(app)
      .post('/api/v1/media/sign-upload')
      .set('Authorization', 'Bearer native-token')
      .send({
        purpose: 'PROGRESS_MEDIA',
        mimeType: 'image/jpeg',
        fileSizeBytes: 1024,
      });

    expect(bearerRes.status).toBe(200);
    expect(bearerRes.body.success).toBe(true);
  });

  it('returns structured 404, 400 INVALID_JSON, and 409 CONFLICT error envelopes', async () => {
    authenticate();
    const app = createApp();

    const notFound = await request(app).get('/api/v1/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
    expect(notFound.body.requestId).toBeTruthy();

    const badJson = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', 'Bearer token')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    vi.spyOn(workoutService, 'createCustomExercise').mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.4.1',
      })
    );

    const conflict = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', 'Bearer token')
      .send({
        name: 'Bench Press',
        muscleGroup: 'CHEST',
        equipment: 'BARBELL',
      });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('CONFLICT');
  });

  it('supports authenticated cross-domain reads across account, nutrition, workouts, progress, and scans', async () => {
    authenticate();
    const app = createApp();

    vi.spyOn(accountService, 'getProfile').mockResolvedValue({
      user: {
        id: ownerId,
        email: 'owner@kinetix.local',
        name: 'Owner',
        createdAt: now.toISOString(),
      },
      profile: null,
    });
    vi.spyOn(mealService, 'getDaySummary').mockResolvedValue({
      date: '2026-12-04',
      targetCalories: 2400,
      targetMacros: { calories: 2400, protein: 160, carbs: 240, fat: 65 },
      consumedMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      remainingCalories: 2400,
      remainingMacros: { calories: 2400, protein: 160, carbs: 240, fat: 65 },
      meals: [],
      activeDietPlanName: null,
    });
    vi.spyOn(workoutService, 'listSessions').mockResolvedValue({
      sessions: [],
      total: 0,
      limit: 20,
      offset: 0,
    });
    vi.spyOn(progressService, 'getWeightTrends').mockResolvedValue({
      entries: [],
      trends: [],
      latestWeightKg: null,
      startWeightKg: null,
      minWeightKg: null,
      maxWeightKg: null,
      changeKg: null,
      targetWeightKg: null,
      remainingToTargetKg: null,
    });

    const headers = { Authorization: 'Bearer phase5-token' };
    const [profileRes, mealsRes, workoutsRes, trendsRes] = await Promise.all([
      request(app).get('/api/v1/account/profile').set(headers),
      request(app).get('/api/v1/meals/today').set(headers),
      request(app).get('/api/v1/workouts').set(headers),
      request(app).get('/api/v1/progress/weight/trends').set(headers),
    ]);

    expect(profileRes.status).toBe(200);
    expect(mealsRes.status).toBe(200);
    expect(workoutsRes.status).toBe(200);
    expect(trendsRes.status).toBe(200);
  });

  it('connects personal-data purge cleanup jobs to the Cloudinary cleanup worker', async () => {
    env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    env.CLOUDINARY_API_KEY = 'demo-key';
    env.CLOUDINARY_API_SECRET = 'demo-secret';

    vi.spyOn(authService, 'verifyPinForSensitiveAction').mockResolvedValue(undefined);
    const queuedJobs: string[] = [];

    vi.spyOn(prisma, '$transaction').mockImplementation((async (
      callback: (tx: Prisma.TransactionClient) => Promise<unknown>
    ) => {
      return callback({
        foodScan: {
          findMany: vi.fn().mockResolvedValue([
            { cloudinaryPublicId: `kinetix/${ownerId}/food-scans/1` },
          ]),
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        progressMedia: {
          findMany: vi.fn().mockResolvedValue([
            { cloudinaryPublicId: `kinetix/${ownerId}/progress/1` },
          ]),
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        cloudinaryCleanupJob: {
          createMany: vi.fn().mockImplementation(async (args: { data: { publicId: string }[] }) => {
            queuedJobs.push(...args.data.map((d) => d.publicId));
            return { count: args.data.length };
          }),
        },
        favoriteFood: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        meal: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        customFood: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        dietPlan: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        workoutPlan: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        workoutSession: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        weightEntry: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        goal: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      } as unknown as Prisma.TransactionClient);
    }) as never);

    const purgeResult = await accountService.deletePersonalData(ownerId, '1234');
    expect(purgeResult.cleanupAssetsQueued).toBe(2);
    expect(queuedJobs).toHaveLength(2);

    vi.spyOn(prisma.cloudinaryCleanupJob, 'findMany').mockResolvedValue(
      queuedJobs.map((publicId, idx) => ({
        id: `job-${idx}`,
        publicId,
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: now,
        lastError: null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      }))
    );
    vi.spyOn(prisma.cloudinaryCleanupJob, 'updateMany').mockResolvedValue({ count: 1 });
    vi.spyOn(prisma.cloudinaryCleanupJob, 'update').mockResolvedValue({} as never);
    vi.spyOn(cloudinaryService, 'destroyAsset').mockResolvedValue(undefined);

    const workerResult = await processPendingCleanupJobs({ batchSize: 10, now });
    expect(workerResult).toEqual({ processed: 2, completed: 2, failed: 0 });
  });
});
