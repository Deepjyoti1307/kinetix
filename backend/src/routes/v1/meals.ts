import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { mealService } from '../../services/meal.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiResponse, DayNutritionSummary } from '@kinetix/types';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();
const mealCategories = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;

// Protect all meal ledger endpoints
router.use(requireAuth);

// ----------------------------------------------------------------------------
// Get Today's Summary & Ledger
// ----------------------------------------------------------------------------
router.get(
  '/today',
  asyncHandler(async (req: Request, res: Response<ApiResponse<DayNutritionSummary>>) => {
    const query = z.object({ date: z.string().optional() }).parse(req.query);
    const summary = await mealService.getDaySummary(req.user!.id, query.date);

    res.status(200).json({
      success: true,
      data: summary,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

// ----------------------------------------------------------------------------
// Log Meal Item
// ----------------------------------------------------------------------------
const createMealItemSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  category: z.enum(mealCategories),
  foodId: z.string().min(1).optional(),
  customFoodId: z.string().min(1).optional(),
  name: z.string().trim().min(1),
  servingQuantity: z.number().finite().positive(),
  servingUnit: z.string().trim().min(1),
  calories: z.number().finite().nonnegative().optional(),
  protein: z.number().finite().nonnegative().optional(),
  carbs: z.number().finite().nonnegative().optional(),
  fat: z.number().finite().nonnegative().optional(),
  fiber: z.number().finite().nonnegative().optional(),
});

router.post(
  '/items',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const parsed = createMealItemSchema.parse(req.body);
    const item = await mealService.addMealItem(req.user!.id, parsed);
    res.status(201).json({
      success: true,
      data: item,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

// ----------------------------------------------------------------------------
// Update Meal Item Quantity or Category
// ----------------------------------------------------------------------------
const updateMealItemSchema = z.object({
  servingQuantity: z.number().finite().positive().optional(),
  category: z.enum(mealCategories).optional(),
}).refine((value) => value.servingQuantity !== undefined || value.category !== undefined);

router.patch(
  '/items/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const parsed = updateMealItemSchema.parse(req.body);
    const updated = await mealService.updateMealItem(req.user!.id, req.params.id, parsed);
    res.status(200).json({
      success: true,
      data: updated,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

// ----------------------------------------------------------------------------
// Delete Meal Item
// ----------------------------------------------------------------------------
router.delete(
  '/items/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    await mealService.deleteMealItem(req.user!.id, req.params.id);
    res.status(200).json({
      success: true,
      data: { message: 'Meal item deleted' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
