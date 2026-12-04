import { prisma } from '../db/prisma.js';
import {
  MealCategory,
  CreateMealItemInput,
  UpdateMealItemInput,
  DayNutritionSummary,
  MealSummary,
  MacroNutrients,
} from '@kinetix/types';
import { nutritionService } from './nutrition.service.js';
import { dateOnlyInTimeZone, formatDateOnly, parseDateOnly } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';
import { areServingUnitsCompatible } from '../utils/nutritionUnits.js';

export class MealService {
  private assertCompatibleUnit(inputUnit: string, foodUnit: string): void {
    if (!areServingUnitsCompatible(inputUnit, foodUnit)) {
      throw new HttpError(400, 'SERVING_UNIT_MISMATCH', 'Serving unit does not match the selected food');
    }
  }

  private async getDateForUser(userId: string, date?: string): Promise<Date> {
    if (date) {
      return parseDateOnly(date);
    }

    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { timezone: true },
    });
    const today = dateOnlyInTimeZone(new Date(), profile?.timezone ?? 'UTC');
    return parseDateOnly(today);
  }

  /**
   * Get or initialize all 4 default meal categories for a given day
   */
  async getOrCreateDayMeals(userId: string, targetDate: Date) {
    const categories: MealCategory[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
    const date = parseDateOnly(formatDateOnly(targetDate));

    await prisma.$transaction(
      categories.map((category) =>
        prisma.meal.upsert({
          where: {
            userId_date_category: { userId, date, category },
          },
          update: {},
          create: { userId, date, category },
        })
      )
    );

    return await prisma.meal.findMany({
      where: { userId, date },
      include: { items: true },
      orderBy: { category: 'asc' },
    });
  }

  /**
   * Fetch complete telemetry day summary including targets, planned vs actual, and meal items
   */
  async getDaySummary(userId: string, dateStr?: string): Promise<DayNutritionSummary> {
    // Fetch user profile targets
    const profile = await prisma.profile.findUnique({
      where: { userId },
    });

    const targetDate = dateStr
      ? parseDateOnly(dateStr)
      : parseDateOnly(dateOnlyInTimeZone(new Date(), profile?.timezone ?? 'UTC'));
    const dateOnly = formatDateOnly(targetDate);
    const targetCalories = profile?.calorieTarget ?? 2400;
    const targetMacros: MacroNutrients = {
      calories: targetCalories,
      protein: profile?.proteinTarget ?? 160,
      carbs: profile?.carbsTarget ?? 240,
      fat: profile?.fatTarget ?? 65,
    };

    // Fetch active diet plan if any
    const activeDietPlan = await prisma.dietPlan.findFirst({
      where: { userId, active: true },
      include: {
        meals: {
          include: { items: true },
        },
      },
    });

    // Ensure day meals exist
    const rawMeals = await this.getOrCreateDayMeals(userId, targetDate);

    // Build meal summaries
    const meals: MealSummary[] = rawMeals.map((m) => {
      const items = m.items.map((i) => ({
        id: i.id,
        mealId: i.mealId,
        foodId: i.foodId,
        customFoodId: i.customFoodId,
        name: i.name,
        servingQuantity: i.servingQuantity,
        servingUnit: i.servingUnit,
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        fiber: i.fiber ?? undefined,
        createdAt: i.createdAt.toISOString(),
      }));

      const totalMacros = items.reduce(
        (acc, curr) => ({
          calories: Math.round((acc.calories + curr.calories) * 10) / 10,
          protein: Math.round((acc.protein + curr.protein) * 10) / 10,
          carbs: Math.round((acc.carbs + curr.carbs) * 10) / 10,
          fat: Math.round((acc.fat + curr.fat) * 10) / 10,
          fiber: Math.round(((acc.fiber ?? 0) + (curr.fiber ?? 0)) * 10) / 10,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
      );

      // Find planned target calories from diet plan for this category
      const plannedMeal = activeDietPlan?.meals.find((dm) => dm.category === m.category);

      return {
        id: m.id,
        date: dateOnly,
        category: m.category,
        notes: m.notes,
        items,
        totalMacros,
        targetCalories: plannedMeal?.targetCalories || undefined,
      };
    });

    // Aggregate consumed totals
    const consumedMacros = meals.reduce(
      (acc, curr) => ({
        calories: Math.round((acc.calories + curr.totalMacros.calories) * 10) / 10,
        protein: Math.round((acc.protein + curr.totalMacros.protein) * 10) / 10,
        carbs: Math.round((acc.carbs + curr.totalMacros.carbs) * 10) / 10,
        fat: Math.round((acc.fat + curr.totalMacros.fat) * 10) / 10,
        fiber: Math.round(((acc.fiber ?? 0) + (curr.totalMacros.fiber ?? 0)) * 10) / 10,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );

    const remainingCalories = Math.round((targetCalories - consumedMacros.calories) * 10) / 10;
    const remainingMacros: MacroNutrients = {
      calories: remainingCalories,
      protein: Math.round((targetMacros.protein - consumedMacros.protein) * 10) / 10,
      carbs: Math.round((targetMacros.carbs - consumedMacros.carbs) * 10) / 10,
      fat: Math.round((targetMacros.fat - consumedMacros.fat) * 10) / 10,
      fiber: Math.round(((targetMacros.fiber ?? 0) - (consumedMacros.fiber ?? 0)) * 10) / 10,
    };

    return {
      date: dateOnly,
      targetCalories,
      targetMacros,
      consumedMacros,
      remainingCalories,
      remainingMacros,
      meals,
      activeDietPlanName: activeDietPlan?.name || null,
    };
  }

  /**
   * Add item to a meal slot with authoritative server calculation
   */
  async addMealItem(userId: string, input: CreateMealItemInput) {
    if (input.foodId && input.customFoodId) {
      throw new HttpError(400, 'INVALID_FOOD_REFERENCE', 'Choose either a catalogue or custom food');
    }

    const targetDate = await this.getDateForUser(userId, input.date);
    let name = input.name.trim();
    let macros: MacroNutrients;
    let catalogueFoodId: string | null = null;
    let ownerCustomFoodId: string | null = null;

    if (input.foodId) {
      const food = await prisma.food.findUnique({ where: { id: input.foodId } });
      if (food) {
        catalogueFoodId = food.id;
        this.assertCompatibleUnit(input.servingUnit, food.servingUnit);
        name = food.name;
        macros = nutritionService.scaleMacros(
          {
            calories: food.calories,
            protein: food.protein,
            carbs: food.carbs,
            fat: food.fat,
            fiber: food.fiber ?? undefined,
          },
          food.servingSize,
          input.servingQuantity
        );
      } else {
        const customFood = await prisma.customFood.findFirst({
          where: { id: input.foodId, userId },
        });
        if (!customFood) {
          throw new HttpError(404, 'FOOD_NOT_FOUND', 'Food was not found');
        }
        ownerCustomFoodId = customFood.id;
        this.assertCompatibleUnit(input.servingUnit, customFood.servingUnit);
        name = customFood.name;
        macros = nutritionService.scaleMacros(
          {
            calories: customFood.calories,
            protein: customFood.protein,
            carbs: customFood.carbs,
            fat: customFood.fat,
            fiber: customFood.fiber ?? undefined,
          },
          customFood.servingSize,
          input.servingQuantity
        );
      }
    } else if (input.customFoodId) {
      const customFood = await prisma.customFood.findFirst({
        where: { id: input.customFoodId, userId },
      });
      if (!customFood) {
        throw new HttpError(404, 'CUSTOM_FOOD_NOT_FOUND', 'Custom food was not found');
      }
      ownerCustomFoodId = customFood.id;
      this.assertCompatibleUnit(input.servingUnit, customFood.servingUnit);
      name = customFood.name;
      macros = nutritionService.scaleMacros(
        {
          calories: customFood.calories,
          protein: customFood.protein,
          carbs: customFood.carbs,
          fat: customFood.fat,
          fiber: customFood.fiber ?? undefined,
        },
        customFood.servingSize,
        input.servingQuantity
      );
    } else {
      const protein = input.protein ?? 0;
      const carbs = input.carbs ?? 0;
      const fat = input.fat ?? 0;
      const fiber = input.fiber ?? 0;
      macros = {
        calories: nutritionService.calculateAtwaterCalories(protein, carbs, fat, fiber),
        protein,
        carbs,
        fat,
        fiber,
      };
    }

    return await prisma.$transaction(async (tx) => {
      const meal = await tx.meal.upsert({
        where: {
          userId_date_category: {
            userId,
            date: targetDate,
            category: input.category,
          },
        },
        update: {},
        create: {
          userId,
          date: targetDate,
          category: input.category,
        },
      });

      return tx.mealItem.create({
        data: {
          mealId: meal.id,
          foodId: catalogueFoodId,
          customFoodId: ownerCustomFoodId,
          name,
          servingQuantity: input.servingQuantity,
          servingUnit: input.servingUnit,
          calories: macros.calories,
          protein: macros.protein,
          carbs: macros.carbs,
          fat: macros.fat,
          fiber: macros.fiber ?? null,
        },
      });
    });
  }

  /**
   * Update quantity and/or meal category of an existing owner meal item
   */
  async updateMealItem(userId: string, itemId: string, input: UpdateMealItemInput) {
    if (input.servingQuantity === undefined && input.category === undefined) {
      throw new HttpError(400, 'EMPTY_UPDATE', 'Provide a quantity or meal category to update');
    }

    return await prisma.$transaction(async (tx) => {
      const item = await tx.mealItem.findFirst({
        where: {
          id: itemId,
          meal: { is: { userId } },
        },
        include: {
          meal: true,
          food: true,
          customFood: true,
        },
      });

      if (!item) {
        throw new HttpError(404, 'MEAL_ITEM_NOT_FOUND', 'Meal item was not found');
      }

      const quantity = input.servingQuantity ?? item.servingQuantity;
      let macros: MacroNutrients;

      if (item.food) {
        macros = nutritionService.scaleMacros(
          {
            calories: item.food.calories,
            protein: item.food.protein,
            carbs: item.food.carbs,
            fat: item.food.fat,
            fiber: item.food.fiber ?? undefined,
          },
          item.food.servingSize,
          quantity
        );
      } else if (item.customFood) {
        macros = nutritionService.scaleMacros(
          {
            calories: item.customFood.calories,
            protein: item.customFood.protein,
            carbs: item.customFood.carbs,
            fat: item.customFood.fat,
            fiber: item.customFood.fiber ?? undefined,
          },
          item.customFood.servingSize,
          quantity
        );
      } else {
        const ratio = quantity / item.servingQuantity;
        macros = {
          calories: Math.round(item.calories * ratio * 10) / 10,
          protein: Math.round(item.protein * ratio * 10) / 10,
          carbs: Math.round(item.carbs * ratio * 10) / 10,
          fat: Math.round(item.fat * ratio * 10) / 10,
          fiber:
            item.fiber === null ? undefined : Math.round(item.fiber * ratio * 10) / 10,
        };
      }

      let mealId = item.mealId;
      const category = input.category ?? item.meal.category;
      if (category !== item.meal.category) {
        const meal = await tx.meal.upsert({
          where: {
            userId_date_category: {
              userId,
              date: item.meal.date,
              category,
            },
          },
          update: {},
          create: {
            userId,
            date: item.meal.date,
            category,
          },
        });
        mealId = meal.id;
      }

      return tx.mealItem.update({
        where: { id: item.id },
        data: {
          mealId,
          servingQuantity: quantity,
          calories: macros.calories,
          protein: macros.protein,
          carbs: macros.carbs,
          fat: macros.fat,
          fiber: macros.fiber ?? null,
        },
      });
    });
  }

  /**
   * Delete an item from a meal
   */
  async deleteMealItem(userId: string, itemId: string) {
    const result = await prisma.mealItem.deleteMany({
      where: {
        id: itemId,
        meal: { is: { userId } },
      },
    });
    if (result.count === 0) {
      throw new HttpError(404, 'MEAL_ITEM_NOT_FOUND', 'Meal item was not found');
    }
    return { deleted: true };
  }
}

export const mealService = new MealService();
