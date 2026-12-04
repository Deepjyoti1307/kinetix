import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '@prisma/client';
import { prisma } from '../src/db/prisma.js';
import { createApp } from '../src/app.js';
import { accountService } from '../src/services/account.service.js';
import { authService } from '../src/services/auth.service.js';

const now = new Date();
const ownerId = 'phase2-owner-id';
const validSession = {
  id: 'phase2-session-id',
  userId: ownerId,
  tokenHash: 'phase2-token-hash',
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

describe('Phase 2 account routes', () => {
  it('requires authentication before returning a profile', async () => {
    const getProfile = vi.spyOn(accountService, 'getProfile');
    const response = await request(createApp()).get('/api/v1/account/profile');

    expect(response.status).toBe(401);
    expect(getProfile).not.toHaveBeenCalled();
  });

  it('rejects unsupported timezones before updating the profile', async () => {
    authenticate();
    const updateProfile = vi.spyOn(accountService, 'updateProfile');

    const response = await request(createApp())
      .patch('/api/v1/account/profile')
      .set('Authorization', 'Bearer phase2-token')
      .send({ timezone: 'Not/A_Timezone' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('requires a valid current PIN and passes it to the purge service', async () => {
    authenticate();
    const deletePersonalData = vi.spyOn(accountService, 'deletePersonalData').mockResolvedValue({
      deleted: {
        foodScans: 0,
        progressMedia: 0,
        favorites: 0,
        meals: 0,
        customFoods: 0,
        dietPlans: 0,
        workoutPlans: 0,
        workoutSessions: 0,
        weightEntries: 0,
        goals: 0,
      },
      cleanupAssetsQueued: 0,
      cleanupJobsCreated: 0,
      retained: ['account', 'authentication credentials', 'profile', 'preferences'],
    });

    const response = await request(createApp())
      .delete('/api/v1/account/data')
      .set('Authorization', 'Bearer phase2-token')
      .send({ currentPin: '12ab' });

    expect(response.status).toBe(400);
    expect(deletePersonalData).not.toHaveBeenCalled();

    const validResponse = await request(createApp())
      .delete('/api/v1/account/data')
      .set('Authorization', 'Bearer phase2-token')
      .send({ currentPin: '123456' });

    expect(validResponse.status).toBe(200);
    expect(deletePersonalData).toHaveBeenCalledWith(ownerId, '123456');
  });

  it('serves exports as non-cacheable JSON attachments', async () => {
    authenticate();
    const exportedAccount: Awaited<ReturnType<typeof accountService.exportPersonalData>>['account'] =
      {
        id: ownerId,
        email: 'owner@kinetix.local',
        name: 'Owner',
        createdAt: now,
        updatedAt: now,
        profile: null,
        preferences: null,
        goals: [],
        customFoods: [],
        favoriteFoods: [],
        meals: [],
        foodScans: [],
        dietPlans: [],
        workoutPlans: [],
        workoutSessions: [],
        weightEntries: [],
        progressMedia: [],
      };
    vi.spyOn(accountService, 'exportPersonalData').mockResolvedValue({
      format: 'kinetix-personal-data',
      version: 1,
      exportedAt: now.toISOString(),
      account: exportedAccount,
    });

    const response = await request(createApp())
      .get('/api/v1/account/export')
      .set('Authorization', 'Bearer phase2-token');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['content-disposition']).toContain('attachment;');
    expect(response.headers['content-type']).toContain('application/json');
  });
});

describe('Phase 2 account service privacy', () => {
  it('does not start data deletion when current-PIN verification fails', async () => {
    vi.spyOn(authService, 'verifyPinForSensitiveAction').mockRejectedValue(
      new Error('Invalid PIN')
    );
    const transaction = vi.spyOn(prisma, '$transaction');

    await expect(accountService.deletePersonalData(ownerId, '000000')).rejects.toThrow(
      'Invalid PIN'
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('queues unique Cloudinary assets before purging personal records', async () => {
    vi.spyOn(authService, 'verifyPinForSensitiveAction').mockResolvedValue();
    const operations: string[] = [];
    const tx = {
      foodScan: {
        findMany: vi.fn().mockResolvedValue([
          { cloudinaryPublicId: 'scan/public-id' },
          { cloudinaryPublicId: null },
        ]),
        deleteMany: vi.fn().mockImplementation(async () => {
          operations.push('delete-food-scans');
          return { count: 2 };
        }),
      },
      progressMedia: {
        findMany: vi.fn().mockResolvedValue([
          { cloudinaryPublicId: 'scan/public-id' },
          { cloudinaryPublicId: 'progress/public-id' },
        ]),
        deleteMany: vi.fn().mockImplementation(async () => {
          operations.push('delete-progress-media');
          return { count: 2 };
        }),
      },
      cloudinaryCleanupJob: {
        createMany: vi.fn().mockImplementation(async () => {
          operations.push('queue-cloudinary-assets');
          return { count: 2 };
        }),
      },
      favoriteFood: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      meal: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      customFood: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      dietPlan: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      workoutPlan: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      workoutSession: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      weightEntry: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      goal: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const transactionCallback = vi
      .spyOn(prisma, '$transaction')
      .mockImplementation(async (operation) =>
        (operation as (client: Prisma.TransactionClient) => Promise<unknown>)(
          tx as unknown as Prisma.TransactionClient
        ) as never
      );

    const result = await accountService.deletePersonalData(ownerId, '123456');

    expect(transactionCallback).toHaveBeenCalledOnce();
    expect(tx.cloudinaryCleanupJob.createMany).toHaveBeenCalledWith({
      data: [{ publicId: 'scan/public-id' }, { publicId: 'progress/public-id' }],
      skipDuplicates: true,
    });
    expect(operations.indexOf('queue-cloudinary-assets')).toBeLessThan(
      operations.indexOf('delete-food-scans')
    );
    expect(result.cleanupAssetsQueued).toBe(2);
    expect(result.deleted.goals).toBe(1);
    expect(result.retained).toContain('profile');
  });

  it('does not select authentication credentials or sessions for export', async () => {
    const findUser = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);

    await expect(accountService.exportPersonalData(ownerId)).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_FOUND',
    });

    const select = findUser.mock.calls[0]?.[0]?.select;
    expect(select).toHaveProperty('profile');
    expect(select).toHaveProperty('meals');
    expect(select).not.toHaveProperty('passkeys');
    expect(select).not.toHaveProperty('pinCredential');
    expect(select).not.toHaveProperty('sessions');
    expect(select).not.toHaveProperty('webAuthnChallenges');
  });

  it('deletes a goal only within its owner scope', async () => {
    const deleteMany = vi.spyOn(prisma.goal, 'deleteMany').mockResolvedValue({ count: 0 });

    await expect(accountService.deleteGoal(ownerId, 'other-users-goal')).rejects.toMatchObject({
      code: 'GOAL_NOT_FOUND',
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: 'other-users-goal', userId: ownerId },
    });
  });
});
