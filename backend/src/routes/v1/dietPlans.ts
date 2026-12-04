import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse, DietPlanStructure, MealCategory } from '@kinetix/types';
import { prisma } from '../../db/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();
const mealCategories = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;
const nonNegative = z.number().finite().nonnegative();

router.use(requireAuth);

router.get(
  '/active',
  asyncHandler(async (req: Request, res: Response<ApiResponse<DietPlanStructure | null>>) => {
    const plan = await prisma.dietPlan.findFirst({
      where: { userId: req.user!.id, active: true },
      include: {
        meals: {
          include: { items: true },
          orderBy: { category: 'asc' },
        },
      },
    });

    const structure: DietPlanStructure | null = plan
      ? {
          id: plan.id,
          name: plan.name,
          description: plan.description ?? undefined,
          sourcePdfFilename: plan.sourcePdfFilename ?? undefined,
          active: plan.active,
          meals: plan.meals.map((meal) => ({
            category: meal.category,
            targetCalories: meal.targetCalories ?? undefined,
            items: meal.items.map((item) => ({
              name: item.name,
              estimatedQuantity: item.estimatedQuantity,
              unit: item.unit,
              calories: item.calories ?? undefined,
              protein: item.protein ?? undefined,
              carbs: item.carbs ?? undefined,
              fat: item.fat ?? undefined,
              fiber: item.fiber ?? undefined,
              notes: item.notes ?? undefined,
            })),
          })),
        }
      : null;

    res.status(200).json({
      success: true,
      data: structure,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

const saveDietPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    sourcePdfFilename: z.string().trim().max(255).optional(),
    meals: z
      .array(
        z.object({
          category: z.enum(mealCategories),
          targetCalories: z.number().int().nonnegative().max(10000).optional(),
          notes: z.string().trim().max(1000).optional(),
          items: z.array(
            z.object({
              name: z.string().trim().min(1).max(120),
              estimatedQuantity: z.number().finite().positive().max(100000),
              unit: z.string().trim().min(1).max(32),
              calories: nonNegative.optional(),
              protein: nonNegative.optional(),
              carbs: nonNegative.optional(),
              fat: nonNegative.optional(),
              fiber: nonNegative.optional(),
              notes: z.string().trim().max(1000).optional(),
            })
          ).max(100),
        })
      )
      .max(4),
  })
  .superRefine((plan, context) => {
    const categories = new Set<MealCategory>();
    plan.meals.forEach((meal, index) => {
      if (categories.has(meal.category)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['meals', index, 'category'],
          message: 'Each meal category may appear only once',
        });
      }
      categories.add(meal.category);
    });
  });

router.post(
  '/active',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const input = saveDietPlanSchema.parse(req.body);
    const userId = req.user!.id;

    const createdPlan = await prisma.$transaction(async (tx) => {
      await tx.dietPlan.updateMany({
        where: { userId, active: true },
        data: { active: false },
      });

      return tx.dietPlan.create({
        data: {
          userId,
          name: input.name,
          description: input.description,
          sourcePdfFilename: input.sourcePdfFilename,
          active: true,
          meals: {
            create: input.meals.map((meal) => ({
              category: meal.category,
              targetCalories: meal.targetCalories,
              notes: meal.notes,
              items: {
                create: meal.items.map((item) => ({
                  name: item.name,
                  estimatedQuantity: item.estimatedQuantity,
                  unit: item.unit,
                  calories: item.calories,
                  protein: item.protein,
                  carbs: item.carbs,
                  fat: item.fat,
                  fiber: item.fiber,
                  notes: item.notes,
                })),
              },
            })),
          },
        },
      });
    });

    res.status(201).json({
      success: true,
      data: { message: 'Diet plan activated successfully', planId: createdPlan.id },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
