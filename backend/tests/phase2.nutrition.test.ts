import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { mealService } from '../src/services/meal.service.js';
import { nutritionService } from '../src/services/nutrition.service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 2 food ownership', () => {
  it('requires authentication for food search and personal food history', async () => {
    const app = createApp();
    const search = await request(app).get('/api/v1/foods/search?q=rice');
    const recent = await request(app).get('/api/v1/foods/recent');

    expect(search.status).toBe(401);
    expect(recent.status).toBe(401);
  });

  it("does not allow favoriting another user's custom food", async () => {
    const findCustomFood = vi
      .spyOn(prisma.customFood, 'findFirst')
      .mockResolvedValue(null);

    await expect(
      nutritionService.addFavorite('owner-id', { customFoodId: 'private-food-id' })
    ).rejects.toMatchObject({ code: 'CUSTOM_FOOD_NOT_FOUND' });

    expect(findCustomFood).toHaveBeenCalledWith({
      where: { id: 'private-food-id', userId: 'owner-id' },
    });
  });

  it('deletes only the authenticated owner’s custom food', async () => {
    const deleteCustomFood = vi
      .spyOn(prisma.customFood, 'deleteMany')
      .mockResolvedValue({ count: 0 });

    await expect(
      nutritionService.deleteCustomFood('owner-id', 'private-food-id')
    ).rejects.toMatchObject({ code: 'CUSTOM_FOOD_NOT_FOUND' });

    expect(deleteCustomFood).toHaveBeenCalledWith({
      where: { id: 'private-food-id', userId: 'owner-id' },
    });
  });

  it('returns recent foods only from the requesting owner’s meal history', async () => {
    const findMealItems = vi.spyOn(prisma.mealItem, 'findMany').mockResolvedValue([
      {
        id: 'meal-item-1',
        mealId: 'meal-1',
        foodId: null,
        customFoodId: null,
        name: 'Manual snack',
        servingQuantity: 2,
        servingUnit: 'piece',
        calories: 200,
        protein: 10,
        carbs: 20,
        fat: 4,
        fiber: 6,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        food: null,
        customFood: null,
        meal: { category: 'SNACK' },
      },
    ] as never);

    const recent = await nutritionService.listRecentFoods('owner-id', 5);

    expect(findMealItems).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { meal: { is: { userId: 'owner-id' } } },
        orderBy: { createdAt: 'desc' },
      })
    );
    expect(recent).toEqual([
      expect.objectContaining({
        name: 'Manual snack',
        servingSize: 2,
        calories: 100,
        protein: 5,
        fiber: 3,
        isManual: true,
      }),
    ]);
  });
});

describe('Phase 2 meal ownership', () => {
  it('resolves a legacy foodId to an owner-scoped custom food', async () => {
    const customFood = {
      id: 'custom-food-id',
      userId: 'owner-id',
      name: 'My snack',
      servingSize: 1,
      servingUnit: 'piece',
      calories: 90,
      protein: 3,
      carbs: 12,
      fat: 4,
      fiber: null,
    };
    vi.spyOn(prisma.food, 'findUnique').mockResolvedValue(null);
    const findCustomFood = vi
      .spyOn(prisma.customFood, 'findFirst')
      .mockResolvedValue(customFood as never);
    const tx = {
      meal: { upsert: vi.fn().mockResolvedValue({ id: 'meal-id' }) },
      mealItem: {
        create: vi.fn().mockImplementation(({ data }) => ({ id: 'item-id', ...data })),
      },
    };
    vi.spyOn(prisma, '$transaction').mockImplementation(async (operation) =>
      (operation as (client: Prisma.TransactionClient) => Promise<unknown>)(
        tx as unknown as Prisma.TransactionClient
      ) as never
    );

    await mealService.addMealItem('owner-id', {
      date: '2026-02-02',
      category: 'SNACK',
      foodId: customFood.id,
      name: 'My snack',
      servingQuantity: 2,
      servingUnit: 'piece',
    });

    expect(findCustomFood).toHaveBeenCalledWith({
      where: { id: customFood.id, userId: 'owner-id' },
    });
    expect(tx.mealItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        foodId: null,
        customFoodId: customFood.id,
        name: customFood.name,
        calories: 180,
      }),
    });
  });

  it('rejects custom foods that do not belong to the meal owner', async () => {
    vi.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);
    const findCustomFood = vi
      .spyOn(prisma.customFood, 'findFirst')
      .mockResolvedValue(null);
    const transaction = vi.spyOn(prisma, '$transaction');

    await expect(
      mealService.addMealItem('owner-id', {
        category: 'LUNCH',
        customFoodId: 'private-food-id',
        name: 'Spoofed food',
        servingQuantity: 1,
        servingUnit: 'serving',
      })
    ).rejects.toMatchObject({ code: 'CUSTOM_FOOD_NOT_FOUND' });

    expect(findCustomFood).toHaveBeenCalledWith({
      where: { id: 'private-food-id', userId: 'owner-id' },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns matched estimates with canonical serving units and quantities', async () => {
    vi.spyOn(nutritionService, 'searchFoods').mockResolvedValue([
      {
        id: 'custom-food-id',
        name: 'Apples',
        servingSize: 2,
        servingUnit: 'pieces',
        calories: 100,
        protein: 1,
        carbs: 25,
        fat: 0,
        isCustom: true,
      },
    ]);

    const result = await nutritionService.estimateAdHocFood('2 apples', 'owner-id');

    expect(result.estimates[0]).toMatchObject({
      matchedFood: { id: 'custom-food-id', isCustom: true },
      servingQuantity: 4,
      servingUnit: 'pieces',
      calories: 200,
    });
  });
});
