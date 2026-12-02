import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { nutritionService } from '../../services/nutrition.service.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiResponse, FoodItemSummary, FoodEstimateResponse } from '@kinetix/types';
import { prisma } from '../../db/prisma.js';

const router = Router();

// ----------------------------------------------------------------------------
// Search Catalogue & Custom Foods
// ----------------------------------------------------------------------------
router.get('/search', async (req: Request, res: Response<ApiResponse<FoodItemSummary[]>>) => {
  const query = (req.query.q as string) || '';
  const userId = req.user?.id;

  try {
    const results = await nutritionService.searchFoods(query, userId);
    res.status(200).json({
      success: true,
      data: results,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { code: 'SEARCH_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

// ----------------------------------------------------------------------------
// Ad-Hoc On-The-Fly Food & Calorie Estimator (Features #3 & #4)
// ----------------------------------------------------------------------------
const estimateSchema = z.object({
  query: z.string().min(1, 'Please provide food name or description'),
});

router.post('/estimate', async (req: Request, res: Response<ApiResponse<FoodEstimateResponse>>) => {
  const parsed = estimateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_QUERY', message: 'Food description query is required' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    const estimates = await nutritionService.estimateAdHocFood(parsed.data.query, req.user?.id);
    res.status(200).json({
      success: true,
      data: estimates,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { code: 'ESTIMATION_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

// ----------------------------------------------------------------------------
// Create Custom Food
// ----------------------------------------------------------------------------
const customFoodSchema = z.object({
  name: z.string().min(2),
  servingSize: z.number().positive(),
  servingUnit: z.string().min(1),
  calories: z.number().nonnegative(),
  protein: z.number().nonnegative(),
  carbs: z.number().nonnegative(),
  fat: z.number().nonnegative(),
});

router.post('/custom', requireAuth, async (req: Request, res: Response<ApiResponse>) => {
  const parsed = customFoodSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid custom food data', details: parsed.error.flatten() },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    const customFood = await prisma.customFood.create({
      data: {
        userId: req.user!.id,
        ...parsed.data,
      },
    });

    res.status(201).json({
      success: true,
      data: customFood,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { code: 'CUSTOM_FOOD_CREATION_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
