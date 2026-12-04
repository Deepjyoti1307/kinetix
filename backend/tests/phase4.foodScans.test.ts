import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { authService } from '../src/services/auth.service.js';
import { foodScanService } from '../src/services/foodScan.service.js';
import * as foodScanProviderModule from '../src/services/foodScanProvider.js';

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 4 food scans & review confirmation', () => {
  it('requires authentication for food-scan endpoints', async () => {
    const app = createApp();
    const [listRes, createRes] = await Promise.all([
      request(app).get('/api/v1/food-scans'),
      request(app).post('/api/v1/food-scans').send({ hintText: 'Paneer bowl' }),
    ]);

    expect(listRes.status).toBe(401);
    expect(createRes.status).toBe(401);
  });

  it('rejects empty scan requests without an image or hint', async () => {
    authenticate();
    const createScan = vi.spyOn(foodScanService, 'createScan');

    const response = await request(createApp())
      .post('/api/v1/food-scans')
      .set('Authorization', 'Bearer phase4-token')
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(createScan).not.toHaveBeenCalled();
  });

  it('creates a REVIEW_REQUIRED food scan with uncertainty metadata using the mock provider', async () => {
    vi.spyOn(prisma.foodScan, 'create').mockResolvedValue({
      id: 'scan-1',
      userId: ownerId,
      mealId: null,
      cloudinaryPublicId: null,
      secureUrl: null,
      status: 'PENDING',
      rawAiResponse: null,
      provider: 'mock',
      model: null,
      createdAt: now,
    });

    const updateScan = vi.spyOn(prisma.foodScan, 'update').mockImplementation((async (args: {
      data: {
        status: 'REVIEW_REQUIRED';
        provider: string;
        model: string;
        rawAiResponse: Prisma.JsonValue;
      };
    }) => ({
      id: 'scan-1',
      userId: ownerId,
      mealId: null,
      cloudinaryPublicId: null,
      secureUrl: null,
      status: args.data.status,
      rawAiResponse: args.data.rawAiResponse,
      provider: args.data.provider,
      model: args.data.model,
      createdAt: now,
    })) as never);

    const scan = await foodScanService.createScan(ownerId, {
      hintText: 'Grilled chicken and rice',
    });

    expect(updateScan).toHaveBeenCalled();
    expect(scan.status).toBe('REVIEW_REQUIRED');
    expect(scan.provider).toBe('mock');
    expect(scan.manualFallbackAvailable).toBe(true);
    expect(scan.candidates[0].name).toBe('Grilled chicken and rice');
    expect(scan.candidates[0].confidence).toBeLessThan(1);
    expect(scan.warnings.length).toBeGreaterThan(0);
  });

  it('marks a scan FAILED and preserves manual-entry fallback when the provider errors', async () => {
    vi.spyOn(foodScanProviderModule, 'getFoodScanProvider').mockReturnValue({
      name: 'mock',
      analyze: vi.fn().mockRejectedValue(new Error('Provider timeout')),
    });

    vi.spyOn(prisma.foodScan, 'create').mockResolvedValue({
      id: 'scan-2',
      userId: ownerId,
      mealId: null,
      cloudinaryPublicId: null,
      secureUrl: null,
      status: 'PENDING',
      rawAiResponse: null,
      provider: 'mock',
      model: null,
      createdAt: now,
    });

    vi.spyOn(prisma.foodScan, 'update').mockResolvedValue({
      id: 'scan-2',
      userId: ownerId,
      mealId: null,
      cloudinaryPublicId: null,
      secureUrl: null,
      status: 'FAILED',
      rawAiResponse: {
        candidates: [],
        warnings: [
          'Automated food recognition was unavailable. You can still enter meal items manually.',
        ],
        error: 'Provider timeout',
      },
      provider: 'mock',
      model: null,
      createdAt: now,
    });

    const scan = await foodScanService.createScan(ownerId, { hintText: 'Oatmeal' });

    expect(scan.status).toBe('FAILED');
    expect(scan.manualFallbackAvailable).toBe(true);
    expect(scan.candidates).toEqual([]);
    expect(scan.warnings[0]).toMatch(/manually/i);
  });

  it('confirms user-edited scan items into a meal transactionally', async () => {
    vi.spyOn(prisma.foodScan, 'findFirst').mockResolvedValue({
      id: 'scan-3',
      userId: ownerId,
      mealId: null,
      cloudinaryPublicId: null,
      secureUrl: null,
      status: 'REVIEW_REQUIRED',
      rawAiResponse: { candidates: [], warnings: [] },
      provider: 'mock',
      model: 'mock-food-scan-v1',
      createdAt: now,
    });

    const mealUpsert = vi.fn().mockResolvedValue({ id: 'meal-99' });
    const mealItemCreateMany = vi.fn().mockResolvedValue({ count: 1 });
    const scanUpdate = vi.fn().mockResolvedValue({
      id: 'scan-3',
      userId: ownerId,
      mealId: 'meal-99',
      cloudinaryPublicId: null,
      secureUrl: null,
      status: 'CONFIRMED',
      rawAiResponse: { candidates: [], warnings: [] },
      provider: 'mock',
      model: 'mock-food-scan-v1',
      createdAt: now,
    });

    vi.spyOn(prisma, '$transaction').mockImplementation((async (
      callback: (tx: Prisma.TransactionClient) => Promise<unknown>
    ) => {
      return callback({
        meal: { upsert: mealUpsert },
        mealItem: { createMany: mealItemCreateMany },
        foodScan: { update: scanUpdate },
      } as unknown as Prisma.TransactionClient);
    }) as never);

    const confirmed = await foodScanService.confirmScan(ownerId, 'scan-3', {
      date: '2026-12-04',
      category: 'LUNCH',
      items: [
        {
          name: 'Edited Chicken Bowl',
          servingQuantity: 1,
          servingUnit: 'bowl',
          calories: 480,
          protein: 36,
          carbs: 48,
          fat: 15,
        },
      ],
    });

    expect(mealUpsert).toHaveBeenCalled();
    expect(mealItemCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          mealId: 'meal-99',
          name: 'Edited Chicken Bowl',
          calories: 480,
        }),
      ],
    });
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.mealId).toBe('meal-99');
  });

  it('prevents confirming another user’s food scan', async () => {
    vi.spyOn(prisma.foodScan, 'findFirst').mockResolvedValue(null);

    await expect(
      foodScanService.confirmScan(ownerId, 'other-scan', {
        date: '2026-12-04',
        category: 'DINNER',
        items: [
          {
            name: 'Salad',
            servingQuantity: 1,
            servingUnit: 'bowl',
            calories: 200,
            protein: 10,
            carbs: 20,
            fat: 8,
          },
        ],
      })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'FOOD_SCAN_NOT_FOUND',
    });
  });
});
