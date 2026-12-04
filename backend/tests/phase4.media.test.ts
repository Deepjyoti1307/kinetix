import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';
import { authService } from '../src/services/auth.service.js';
import { cloudinaryService } from '../src/services/cloudinary.service.js';
import { processPendingCleanupJobs } from '../src/services/cloudinaryCleanup.worker.js';
import { progressService } from '../src/services/progress.service.js';

const now = new Date();
const ownerId = 'phase4-owner-id';
const validSession = {
  id: 'phase4-session-id',
  userId: ownerId,
  tokenHash: 'phase4-token-hash',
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

function configureCloudinary() {
  env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
  env.CLOUDINARY_API_KEY = 'demo-key';
  env.CLOUDINARY_API_SECRET = 'demo-secret';
}

afterEach(() => {
  vi.restoreAllMocks();
  delete env.CLOUDINARY_CLOUD_NAME;
  delete env.CLOUDINARY_API_KEY;
  delete env.CLOUDINARY_API_SECRET;
});

describe('Phase 4 private media & Cloudinary cleanup worker', () => {
  it('requires authentication for media endpoints', async () => {
    const app = createApp();
    const [signRes, listRes] = await Promise.all([
      request(app).post('/api/v1/media/sign-upload').send({}),
      request(app).get('/api/v1/media/progress'),
    ]);

    expect(signRes.status).toBe(401);
    expect(listRes.status).toBe(401);
  });

  it('rejects unsupported MIME types and oversized files when signing uploads', () => {
    configureCloudinary();

    expect(() =>
      cloudinaryService.createSignedUploadParams(ownerId, {
        purpose: 'PROGRESS_MEDIA',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
      })
    ).toThrowError(/JPEG, PNG, WebP, and HEIC/i);

    expect(() =>
      cloudinaryService.createSignedUploadParams(ownerId, {
        purpose: 'FOOD_SCAN',
        mimeType: 'image/jpeg',
        fileSizeBytes: 20 * 1024 * 1024,
      })
    ).toThrowError(/10 MB/i);
  });

  it('generates owner-scoped authenticated upload signatures and private download URLs', () => {
    configureCloudinary();

    const signed = cloudinaryService.createSignedUploadParams(ownerId, {
      purpose: 'PROGRESS_MEDIA',
      mimeType: 'image/jpeg',
      fileSizeBytes: 512_000,
    });

    expect(signed.cloudName).toBe('demo-cloud');
    expect(signed.type).toBe('authenticated');
    expect(signed.folder).toBe(`kinetix/${ownerId}/progress`);
    expect(signed.publicId).toMatch(new RegExp(`^kinetix/${ownerId}/progress/`));
    expect(signed.signature).toMatch(/^[a-f0-9]{40}$/);

    const privateUrl = cloudinaryService.getPrivateDownloadUrl(signed.publicId, 300);
    expect(privateUrl).toContain('https://res.cloudinary.com/demo-cloud/image/authenticated/s--');
    expect(privateUrl).toContain(signed.publicId);
  });

  it('rejects registering progress media with another user’s publicId or untrusted URL', () => {
    configureCloudinary();

    expect(() =>
      cloudinaryService.validateUploadedAsset(
        ownerId,
        'kinetix/other-user/progress/photo-1',
        'https://res.cloudinary.com/demo-cloud/image/authenticated/v1/kinetix/other-user/progress/photo-1'
      )
    ).toThrowError(/does not belong/i);

    expect(() =>
      cloudinaryService.validateUploadedAsset(
        ownerId,
        `kinetix/${ownerId}/progress/photo-1`,
        'https://evil.example.com/photo-1.jpg'
      )
    ).toThrowError(/configured Cloudinary cloud/i);
  });

  it('queues a CloudinaryCleanupJob when deleting owned progress media', async () => {
    const findFirst = vi.fn().mockResolvedValue({
      id: 'media-1',
      cloudinaryPublicId: `kinetix/${ownerId}/progress/photo-1`,
    });
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const remove = vi.fn().mockResolvedValue({ id: 'media-1' });

    vi.spyOn(prisma, '$transaction').mockImplementation((async (
      callback: (tx: Prisma.TransactionClient) => Promise<unknown>
    ) => {
      return callback({
        progressMedia: { findFirst, delete: remove },
        cloudinaryCleanupJob: { createMany },
      } as unknown as Prisma.TransactionClient);
    }) as never);

    await progressService.deleteProgressMedia(ownerId, 'media-1');

    expect(createMany).toHaveBeenCalledWith({
      data: [{ publicId: `kinetix/${ownerId}/progress/photo-1` }],
      skipDuplicates: true,
    });
    expect(remove).toHaveBeenCalledWith({ where: { id: 'media-1' } });
  });

  it('processes cleanup jobs with idempotent success and exponential backoff on failures', async () => {
    configureCloudinary();
    const fixedNow = new Date('2026-12-04T12:00:00.000Z');

    vi.spyOn(prisma.cloudinaryCleanupJob, 'findMany').mockResolvedValue([
      {
        id: 'job-ok',
        publicId: `kinetix/${ownerId}/progress/1`,
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: fixedNow,
        lastError: null,
        createdAt: fixedNow,
        updatedAt: fixedNow,
        completedAt: null,
      },
      {
        id: 'job-fail',
        publicId: `kinetix/${ownerId}/progress/2`,
        status: 'PENDING',
        attempts: 1,
        nextAttemptAt: fixedNow,
        lastError: null,
        createdAt: fixedNow,
        updatedAt: fixedNow,
        completedAt: null,
      },
    ]);

    vi.spyOn(prisma.cloudinaryCleanupJob, 'updateMany').mockResolvedValue({ count: 1 });
    const jobUpdate = vi
      .spyOn(prisma.cloudinaryCleanupJob, 'update')
      .mockResolvedValue({} as never);

    vi.spyOn(cloudinaryService, 'destroyAsset')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Cloudinary 503 unavailable'));

    const result = await processPendingCleanupJobs({ batchSize: 10, now: fixedNow });

    expect(result).toEqual({ processed: 2, completed: 1, failed: 1 });
    expect(jobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-ok' },
        data: expect.objectContaining({ status: 'COMPLETED', lastError: null }),
      })
    );
    expect(jobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-fail' },
        data: expect.objectContaining({
          status: 'FAILED',
          attempts: 2,
          lastError: 'Cloudinary 503 unavailable',
          nextAttemptAt: new Date('2026-12-04T12:02:00.000Z'),
        }),
      })
    );
  });

  it('returns signed upload params from POST /api/v1/media/sign-upload when authenticated', async () => {
    authenticate();
    configureCloudinary();

    const response = await request(createApp())
      .post('/api/v1/media/sign-upload')
      .set('Authorization', 'Bearer phase4-token')
      .send({
        purpose: 'FOOD_SCAN',
        mimeType: 'image/png',
        fileSizeBytes: 250_000,
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.folder).toBe(`kinetix/${ownerId}/food-scans`);
  });
});
