import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { authService } from '../src/services/auth.service.js';
import { progressService } from '../src/services/progress.service.js';

const now = new Date();
const ownerId = 'phase3-owner-id';
const validSession = {
  id: 'phase3-session-id',
  userId: ownerId,
  tokenHash: 'phase3-token-hash',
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
});

describe('Phase 3 progress tracking routes & service', () => {
  it('requires authentication on weight progress endpoints', async () => {
    const app = createApp();
    const [listRes, trendsRes] = await Promise.all([
      request(app).get('/api/v1/progress/weight'),
      request(app).get('/api/v1/progress/weight/trends'),
    ]);

    expect(listRes.status).toBe(401);
    expect(trendsRes.status).toBe(401);
  });

  it('rejects invalid weight entry payloads with 400', async () => {
    authenticate();
    const createWeightEntry = vi.spyOn(progressService, 'createWeightEntry');

    const response = await request(createApp())
      .post('/api/v1/progress/weight')
      .set('Authorization', 'Bearer phase3-token')
      .send({
        date: '12-04-2026',
        weightKg: -5,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(createWeightEntry).not.toHaveBeenCalled();
  });

  it('returns 404 when updating or deleting another user’s weight entry', async () => {
    vi.spyOn(prisma.weightEntry, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.weightEntry, 'deleteMany').mockResolvedValue({ count: 0 });

    await expect(
      progressService.updateWeightEntry(ownerId, 'other-entry', { weightKg: 74.5 })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'WEIGHT_ENTRY_NOT_FOUND',
    });

    await expect(
      progressService.deleteWeightEntry(ownerId, 'other-entry')
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'WEIGHT_ENTRY_NOT_FOUND',
    });
  });

  it('computes rolling moving average, delta, and target gap for weight trends', async () => {
    vi.spyOn(prisma.weightEntry, 'findMany').mockResolvedValue([
      {
        id: 'w-1',
        userId: ownerId,
        date: new Date('2026-12-01T00:00:00.000Z'),
        weightKg: 80.0,
        notes: null,
        createdAt: now,
      },
      {
        id: 'w-2',
        userId: ownerId,
        date: new Date('2026-12-02T00:00:00.000Z'),
        weightKg: 79.4,
        notes: null,
        createdAt: now,
      },
      {
        id: 'w-3',
        userId: ownerId,
        date: new Date('2026-12-03T00:00:00.000Z'),
        weightKg: 79.1,
        notes: 'Morning',
        createdAt: now,
      },
    ]);
    vi.spyOn(prisma.profile, 'findUnique').mockResolvedValue({
      targetWeightKg: 75.0,
    } as never);

    const summary = await progressService.getWeightTrends(ownerId);

    expect(summary.startWeightKg).toBe(80);
    expect(summary.latestWeightKg).toBe(79.1);
    expect(summary.minWeightKg).toBe(79.1);
    expect(summary.maxWeightKg).toBe(80);
    expect(summary.changeKg).toBe(-0.9);
    expect(summary.targetWeightKg).toBe(75);
    expect(summary.remainingToTargetKg).toBe(4.1);
    expect(summary.trends).toEqual([
      { date: '2026-12-01', actualKg: 80, movingAverageKg: 80 },
      { date: '2026-12-02', actualKg: 79.4, movingAverageKg: 79.7 },
      { date: '2026-12-03', actualKg: 79.1, movingAverageKg: 79.5 },
    ]);
  });
});
