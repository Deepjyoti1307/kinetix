import { prisma } from '../db/prisma.js';
import {
  MacroNutrients,
  FoodItemSummary,
  FoodEstimateResponse,
  FoodEstimateResult,
} from '@kinetix/types';
import { HttpError } from '../utils/httpError.js';

export class NutritionService {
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
      ...customMatches.map((c) => ({
        id: c.id,
        name: c.name,
        servingSize: c.servingSize,
        servingUnit: c.servingUnit,
        calories: c.calories,
        protein: c.protein,
        carbs: c.carbs,
        fat: c.fat,
        fiber: c.fiber ?? undefined,
        isCustom: true,
      })),
      ...catalogueMatches.map((f) => ({
        id: f.id,
        name: f.name,
        brand: f.brand || undefined,
        servingSize: f.servingSize,
        servingUnit: f.servingUnit,
        calories: f.calories,
        protein: f.protein,
        carbs: f.carbs,
        fat: f.fat,
        fiber: f.fiber ?? undefined,
        isIndianCuisine: f.isIndianCuisine,
        verified: f.verified,
        isCustom: false,
      })),
    ];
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

      if (best) {
        let scaledMacros: MacroNutrients;
        const assumptions: string[] = [];

        if (unit === 'g') {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity);
          assumptions.push(`Scaled directly by weight: ${quantity}g`);
        } else if (unit === 'piece' && best.servingUnit.toLowerCase().includes('piece')) {
          scaledMacros = this.scaleMacros(best, 1, quantity);
          assumptions.push(`Scaled by count: ${quantity} piece(s)`);
        } else if (
          unit === 'katori (150g)' &&
          best.servingUnit.toLowerCase().includes('katori')
        ) {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity);
          assumptions.push('One katori is the catalogue serving basis (~150g cooked portion)');
        } else if (unit === 'katori (150g)') {
          scaledMacros = this.scaleMacros(best, best.servingSize, quantity * 150);
          assumptions.push('Standard katori estimated at ~150g cooked portion');
        } else {
          scaledMacros = this.scaleMacros(best, 1, quantity);
          assumptions.push(`Calculated as ${quantity} standard serving(s) of ${best.servingSize}${best.servingUnit}`);
        }

        if (best.isIndianCuisine && (best.name.toLowerCase().includes('curry') || best.name.toLowerCase().includes('jhol'))) {
          assumptions.push('Includes ~5-8g cooking oil (mustard oil/ghee) absorption');
        }

        estimates.push({
          matchedFood: best,
          name: best.name,
          servingQuantity: quantity,
          servingUnit: unit,
          calories: scaledMacros.calories,
          protein: scaledMacros.protein,
          carbs: scaledMacros.carbs,
          fat: scaledMacros.fat,
          confidence: 0.92,
          assumptions,
        });
      } else {
        // Fallback heuristic estimation when food isn't in database yet
        // Whole food baseline: ~180 kcal, 8g protein, 22g carbs, 6g fat per unit
        estimates.push({
          name: segment,
          servingQuantity: quantity,
          servingUnit: unit,
          calories: Math.round(quantity * 180),
          protein: Math.round(quantity * 8),
          carbs: Math.round(quantity * 22),
          fat: Math.round(quantity * 6),
          confidence: 0.65,
          assumptions: ['Whole food standard portion estimate; editable before final save'],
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
