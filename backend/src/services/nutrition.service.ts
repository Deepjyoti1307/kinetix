import { prisma } from '../db/prisma.js';
import {
  CustomFoodInput,
  FavoriteFoodEntry,
  FavoriteFoodInput,
  MacroNutrients,
  FoodItemSummary,
  FoodEstimateResponse,
  FoodEstimateResult,
  RecentFoodEntry,
  UpdateCustomFoodInput,
} from '@kinetix/types';
import type { CustomFood, Food } from '@prisma/client';
import { HttpError } from '../utils/httpError.js';
import { areServingUnitsCompatible, isGramServingUnit } from '../utils/nutritionUnits.js';

export class NutritionService {
  private mapFoodItem(food: Food | CustomFood, isCustom: boolean): FoodItemSummary {
    return {
      id: food.id,
      name: food.name,
      brand: 'brand' in food ? food.brand ?? undefined : undefined,
      servingSize: food.servingSize,
      servingUnit: food.servingUnit,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      fiber: food.fiber ?? undefined,
      isIndianCuisine: 'isIndianCuisine' in food ? food.isIndianCuisine : undefined,
      verified: 'verified' in food ? food.verified : undefined,
      isCustom,
    };
  }

  private mapFavorite(favorite: {
    id: string;
    createdAt: Date;
    food: Food | null;
    customFood: CustomFood | null;
  }): FavoriteFoodEntry {
    const food = favorite.food ?? favorite.customFood;
    if (!food) {
      throw new HttpError(500, 'INVALID_FAVORITE', 'Favorite food reference is missing');
    }

    return {
      ...this.mapFoodItem(food, favorite.customFood !== null),
      favoriteId: favorite.id,
      createdAt: favorite.createdAt.toISOString(),
    };
  }

  /**
   * Universal Atwater General Factor System (FAO / WHO Standard)
   * Energy (kcal) = (4 * Protein) + (4 * Carbs) + (9 * Fat) + (2 * Fiber)
   */
  calculateAtwaterCalories(protein: number, carbs: number, fat: number, fiber = 0): number {
    const raw = 4 * protein + 4 * carbs + 9 * fat + 2 * fiber;
    return Math.round(raw * 10) / 10;
  }

  /**
   * Scales base nutritional values by requested quantity
   */
  scaleMacros(
    base: MacroNutrients,
    baseServingSize: number,
    requestedQuantity: number
  ): MacroNutrients {
    if (!Number.isFinite(baseServingSize) || baseServingSize <= 0) {
      throw new HttpError(500, 'INVALID_FOOD_SERVING', 'Food serving data is invalid');
    }

    const ratio = requestedQuantity / baseServingSize;
    return {
      calories: Math.round(base.calories * ratio * 10) / 10,
      protein: Math.round(base.protein * ratio * 10) / 10,
      carbs: Math.round(base.carbs * ratio * 10) / 10,
      fat: Math.round(base.fat * ratio * 10) / 10,
      fiber: base.fiber !== undefined ? Math.round(base.fiber * ratio * 10) / 10 : undefined,
    };
  }

  /**
   * Search foods across standard catalogue and owner's custom foods
   */
  async searchFoods(query: string, userId?: string): Promise<FoodItemSummary[]> {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery) return [];

    const [catalogueMatches, customMatches] = await Promise.all([
      prisma.food.findMany({
        where: {
          name: { contains: cleanQuery, mode: 'insensitive' },
        },
        take: 20,
      }),
      userId
        ? prisma.customFood.findMany({
            where: {
              userId,
              name: { contains: cleanQuery, mode: 'insensitive' },
            },
            take: 10,
          })
        : Promise.resolve([]),
    ]);

    return [
      ...customMatches.map((food) => this.mapFoodItem(food, true)),
      ...catalogueMatches.map((food) => this.mapFoodItem(food, false)),
    ];
  }

  async listCustomFoods(userId: string): Promise<FoodItemSummary[]> {
    const foods = await prisma.customFood.findMany({
      where: { userId },
      orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
    });
    return foods.map((food) => this.mapFoodItem(food, true));
  }

  async createCustomFood(userId: string, input: CustomFoodInput): Promise<FoodItemSummary> {
    const food = await prisma.customFood.create({
      data: {
        userId,
        name: input.name.trim(),
        servingSize: input.servingSize,
        servingUnit: input.servingUnit.trim(),
        calories: input.calories,
        protein: input.protein,
        carbs: input.carbs,
        fat: input.fat,
        fiber: input.fiber,
      },
    });
    return this.mapFoodItem(food, true);
  }

  async updateCustomFood(
    userId: string,
    foodId: string,
    input: UpdateCustomFoodInput
  ): Promise<FoodItemSummary> {
    const current = await prisma.customFood.findFirst({ where: { id: foodId, userId } });
    if (!current) {
      throw new HttpError(404, 'CUSTOM_FOOD_NOT_FOUND', 'Custom food was not found');
    }

    const food = await prisma.customFood.update({
      where: { id: current.id },
      data: {
        name: input.name?.trim(),
        servingSize: input.servingSize,
        servingUnit: input.servingUnit?.trim(),
        calories: input.calories,
        protein: input.protein,
        carbs: input.carbs,
        fat: input.fat,
        fiber: input.fiber,
      },
    });
    return this.mapFoodItem(food, true);
  }

  async deleteCustomFood(userId: string, foodId: string): Promise<void> {
    const result = await prisma.customFood.deleteMany({ where: { id: foodId, userId } });
    if (result.count === 0) {
      throw new HttpError(404, 'CUSTOM_FOOD_NOT_FOUND', 'Custom food was not found');
    }
  }

  async listFavorites(userId: string): Promise<FavoriteFoodEntry[]> {
    const favorites = await prisma.favoriteFood.findMany({
      where: { userId },
      include: { food: true, customFood: true },
      orderBy: { createdAt: 'desc' },
    });
    return favorites.map((favorite) => this.mapFavorite(favorite));
  }

  async addFavorite(userId: string, input: FavoriteFoodInput): Promise<FavoriteFoodEntry> {
    if (Boolean(input.foodId) === Boolean(input.customFoodId)) {
      throw new HttpError(400, 'INVALID_FAVORITE', 'Choose exactly one catalogue or custom food');
    }

    if (input.foodId) {
      const food = await prisma.food.findUnique({ where: { id: input.foodId } });
      if (!food) {
        throw new HttpError(404, 'FOOD_NOT_FOUND', 'Catalogue food was not found');
      }
      const favorite = await prisma.favoriteFood.upsert({
        where: { userId_foodId: { userId, foodId: food.id } },
        create: { userId, foodId: food.id },
        update: {},
        include: { food: true, customFood: true },
      });
      return this.mapFavorite(favorite);
    }

    const customFoodId = input.customFoodId;
    if (!customFoodId) {
      throw new HttpError(400, 'INVALID_FAVORITE', 'Choose exactly one catalogue or custom food');
    }
    const customFood = await prisma.customFood.findFirst({
      where: { id: customFoodId, userId },
    });
    if (!customFood) {
      throw new HttpError(404, 'CUSTOM_FOOD_NOT_FOUND', 'Custom food was not found');
    }

    const favorite = await prisma.favoriteFood.upsert({
      where: { userId_customFoodId: { userId, customFoodId: customFood.id } },
      create: { userId, customFoodId: customFood.id },
      update: {},
      include: { food: true, customFood: true },
    });
    return this.mapFavorite(favorite);
  }

  async deleteFavorite(userId: string, favoriteId: string): Promise<void> {
    const result = await prisma.favoriteFood.deleteMany({
      where: { id: favoriteId, userId },
    });
    if (result.count === 0) {
      throw new HttpError(404, 'FAVORITE_NOT_FOUND', 'Favorite food was not found');
    }
  }

  async listRecentFoods(userId: string, limit = 20): Promise<RecentFoodEntry[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new HttpError(400, 'INVALID_LIMIT', 'Recent food limit must be between 1 and 100');
    }

    const items = await prisma.mealItem.findMany({
      where: { meal: { is: { userId } } },
      include: {
        food: true,
        customFood: true,
        meal: { select: { category: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit * 10, 500),
    });
    const seen = new Set<string>();
    const recent: RecentFoodEntry[] = [];

    for (const item of items) {
      const source = item.food ?? item.customFood;
      const key = item.foodId
        ? `food:${item.foodId}`
        : item.customFoodId
          ? `custom:${item.customFoodId}`
          : `manual:${item.name.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const quantity = item.servingQuantity > 0 ? item.servingQuantity : 1;
      recent.push({
        id: source?.id ?? item.id,
        foodId: item.foodId,
        customFoodId: item.customFoodId,
        name: source?.name ?? item.name,
        servingSize: source?.servingSize ?? quantity,
        servingUnit: source?.servingUnit ?? item.servingUnit,
        calories: source?.calories ?? item.calories / quantity,
        protein: source?.protein ?? item.protein / quantity,
        carbs: source?.carbs ?? item.carbs / quantity,
        fat: source?.fat ?? item.fat / quantity,
        fiber:
          source?.fiber ?? (item.fiber === null ? undefined : item.fiber / quantity),
        isCustom: item.customFood !== null,
        isManual: !source,
        lastLoggedAt: item.createdAt.toISOString(),
      });
      if (recent.length >= limit) break;
    }

    return recent;
  }

  /**
   * Ad-hoc On-the-Fly Food Estimation (Features #3 & #4)
   * Parses natural text (e.g. "2 rotis and chicken curry", "3 boiled eggs, 100g rice")
   * and auto-estimates nutritional breakdown using ICMR-NIN & USDA catalogue data.
   */
  async estimateAdHocFood(query: string, userId?: string): Promise<FoodEstimateResponse> {
    const clean = query.trim();
    if (!clean) {
      return {
        query,
        estimates: [],
        totalEstimatedMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      };
    }

    // Split compound inputs joined by "and", ",", "+", "with"
    const segments = clean
      .split(/\band\b|,|\+|\bwith\b/gi)
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length > 10) {
      throw new HttpError(400, 'TOO_MANY_FOOD_ITEMS', 'Enter no more than 10 foods at a time');
    }

    const estimates: FoodEstimateResult[] = [];

    for (const segment of segments) {
      const match = segment.match(/^(\d+(?:\.\d+)?)\s*(g|gm|grams|kg|piece|pieces|roti|rotis|bowl|bowls|katori|katoris|cup|cups|plate|plates)?\s*(.*)$/i);

      let quantity = 1;
      let unit = 'serving';
      let foodName = segment;

      if (match) {
        quantity = parseFloat(match[1]);
        const detectedUnit = match[2]?.toLowerCase();
        foodName = match[3]?.trim() || segment;

        if (detectedUnit) {
          if (['g', 'gm', 'grams'].includes(detectedUnit)) unit = 'g';
          else if (detectedUnit === 'kg') {
            quantity *= 1000;
            unit = 'g';
          } else if (['roti', 'rotis', 'piece', 'pieces'].includes(detectedUnit)) {
            unit = 'piece';
            if (!foodName && detectedUnit.includes('roti')) foodName = 'roti';
          } else if (['bowl', 'bowls', 'katori', 'katoris'].includes(detectedUnit)) unit = 'katori (150g)';
        }
      }

      // Search database for best candidate
      const matches = await this.searchFoods(foodName || segment, userId);
      const best = matches[0];
      let loggedQuantity = quantity;
      let loggedUnit = unit;
      let scaledMacros: MacroNutrients | undefined;
      const assumptions: string[] = [];

      if (best) {
        if (unit === 'g' && isGramServingUnit(best.servingUnit)) {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity);
          loggedUnit = best.servingUnit;
          assumptions.push(`Scaled directly by weight: ${quantity}g`);
        } else if (unit === 'piece' && areServingUnitsCompatible(unit, best.servingUnit)) {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity);
          loggedUnit = best.servingUnit;
          assumptions.push(`Scaled by count: ${quantity} piece(s)`);
        } else if (
          unit === 'katori (150g)' &&
          areServingUnitsCompatible(unit, best.servingUnit)
        ) {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity);
          loggedUnit = best.servingUnit;
          assumptions.push('One katori is the catalogue serving basis (~150g cooked portion)');
        } else if (unit === 'katori (150g)' && isGramServingUnit(best.servingUnit)) {
          loggedQuantity = quantity * 150;
          loggedUnit = best.servingUnit;
          scaledMacros = this.scaleMacros(best, best.servingSize, loggedQuantity);
          assumptions.push('Standard katori estimated at ~150g cooked portion');
        } else if (unit === 'serving') {
          loggedQuantity = quantity * best.servingSize;
          loggedUnit = best.servingUnit;
          scaledMacros = this.scaleMacros(best, best.servingSize, loggedQuantity);
          assumptions.push(`Calculated as ${quantity} standard serving(s)`);
        } else {
          assumptions.push(
            `Catalogue serving unit ${best.servingUnit} does not match requested unit ${unit}; using a manual estimate`
          );
        }

        if (
          scaledMacros &&
          best.isIndianCuisine &&
          (best.name.toLowerCase().includes('curry') || best.name.toLowerCase().includes('jhol'))
        ) {
          assumptions.push('Includes ~5-8g cooking oil (mustard oil/ghee) absorption');
        }

      }

      if (best && scaledMacros) {
        estimates.push({
          matchedFood: best,
          name: best.name,
          servingQuantity: loggedQuantity,
          servingUnit: loggedUnit,
          calories: scaledMacros.calories,
          protein: scaledMacros.protein,
          carbs: scaledMacros.carbs,
          fat: scaledMacros.fat,
          confidence: 0.92,
          assumptions,
        });
      } else {
        const portionFactor =
          unit === 'g' ? quantity / 100 : unit === 'katori (150g)' ? quantity * 1.5 : quantity;
        const protein = Math.round(portionFactor * 8 * 10) / 10;
        const carbs = Math.round(portionFactor * 22 * 10) / 10;
        const fat = Math.round(portionFactor * 6 * 10) / 10;
        estimates.push({
          name: segment,
          servingQuantity: quantity,
          servingUnit: unit,
          calories: this.calculateAtwaterCalories(protein, carbs, fat),
          protein,
          carbs,
          fat,
          confidence: 0.65,
          assumptions: [
            ...(assumptions ?? []),
            'Generic editable portion estimate; catalogue match unavailable or unit-incompatible',
          ],
        });
      }
    }

    const totalEstimatedMacros = estimates.reduce(
      (acc, curr) => ({
        calories: Math.round((acc.calories + curr.calories) * 10) / 10,
        protein: Math.round((acc.protein + curr.protein) * 10) / 10,
        carbs: Math.round((acc.carbs + curr.carbs) * 10) / 10,
        fat: Math.round((acc.fat + curr.fat) * 10) / 10,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );

    return {
      query,
      estimates,
      totalEstimatedMacros,
    };
  }
}

export const nutritionService = new NutritionService();
