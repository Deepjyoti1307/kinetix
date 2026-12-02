import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiResponse, DietPlanStructure } from '@kinetix/types';

const router = Router();

router.use(requireAuth);

// ----------------------------------------------------------------------------
// Get Active Diet Plan
// ----------------------------------------------------------------------------
router.get('/active', async (req: Request, res: Response<ApiResponse<DietPlanStructure | null>>) => {
  try {
    const plan = await prisma.dietPlan.findFirst({
      where: {
        userId: req.user!.id,
        active: true,
      },
      include: {
        meals: {
          include: { items: true },
          orderBy: { category: 'asc' },
        },
      },
    });

    if (!plan) {
      res.status(200).json({
        success: true,
        data: null,
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const structure: DietPlanStructure = {
      id: plan.id,
      name: plan.name,
      description: plan.description || undefined,
      sourcePdfFilename: plan.sourcePdfFilename || undefined,
      active: plan.active,
      meals: plan.meals.map((m) => ({
        category: m.category,
        targetCalories: m.targetCalories || undefined,
        items: m.items.map((i) => ({
          name: i.name,
          estimatedQuantity: i.estimatedQuantity,
          unit: i.unit,
          calories: i.calories || undefined,
          protein: i.protein || undefined,
          carbs: i.carbs || undefined,
          fat: i.fat || undefined,
          notes: i.notes || undefined,
        })),
      })),
    };

    res.status(200).json({
      success: true,
      data: structure,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { code: 'FETCH_DIET_PLAN_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

// ----------------------------------------------------------------------------
// Set or Replace Active Diet Plan
// ----------------------------------------------------------------------------
const saveDietPlanSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  sourcePdfFilename: z.string().optional(),
  meals: z.array(
    z.object({
      category: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']),
      targetCalories: z.number().optional(),
      items: z.array(
        z.object({
          name: z.string(),
          estimatedQuantity: z.number().positive(),
          unit: z.string(),
          calories: z.number().optional(),
          protein: z.number().optional(),
          carbs: z.number().optional(),
          fat: z.number().optional(),
          notes: z.string().optional(),
        })
      ),
    })
  ),
});

router.post('/active', async (req: Request, res: Response<ApiResponse>) => {
  const parsed = saveDietPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid diet plan structure', details: parsed.error.flatten() },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    const userId = req.user!.id;

    // Deactivate existing active plans
    await prisma.dietPlan.updateMany({
      where: { userId, active: true },
      data: { active: false },
    });

    // Create new active plan with nested meals & items in transaction
    const createdPlan = await prisma.dietPlan.create({
      data: {
        userId,
        name: parsed.data.name,
        description: parsed.data.description,
        sourcePdfFilename: parsed.data.sourcePdfFilename,
        active: true,
        meals: {
          create: parsed.data.meals.map((m) => ({
            category: m.category,
            targetCalories: m.targetCalories,
            items: {
              create: m.items.map((i) => ({
                name: i.name,
                estimatedQuantity: i.estimatedQuantity,
                unit: i.unit,
                calories: i.calories,
                protein: i.protein,
                carbs: i.carbs,
                fat: i.fat,
                notes: i.notes,
              })),
            },
          })),
        },
      },
    });

    res.status(201).json({
      success: true,
      data: { message: 'Diet plan activated successfully', planId: createdPlan.id },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { code: 'ACTIVATE_DIET_PLAN_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
