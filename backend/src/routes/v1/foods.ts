import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type {
  ApiResponse,
  CustomFoodInput,
  FavoriteFoodEntry,
  FavoriteFoodInput,
  FoodEstimateResponse,
  FoodItemSummary,
  RecentFoodEntry,
  UpdateCustomFoodInput,
} from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { nutritionService } from '../../services/nutrition.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();
const finiteNonNegative = z.number().finite().nonnegative();

router.use(requireAuth);

const estimateRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: { code: 'ESTIMATE_RATE_LIMITED', message: 'Too many estimate requests. Try again shortly.' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  },
});

const estimateSchema = z.object({
  query: z.string().trim().min(1).max(500),
});

const customFoodSchema = z.object({
  name: z.string().trim().min(2).max(120),
  servingSize: z.number().finite().positive().max(100000),
  servingUnit: z.string().trim().min(1).max(32),
  calories: finiteNonNegative,
  protein: finiteNonNegative,
  carbs: finiteNonNegative,
  fat: finiteNonNegative,
  fiber: finiteNonNegative.optional(),
});

const updateCustomFoodSchema = customFoodSchema
  .partial()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one custom food field to update',
  });

const favoriteSchema = z
  .object({
    foodId: z.string().min(1).optional(),
    customFoodId: z.string().min(1).optional(),
  })
  .refine((value) => Boolean(value.foodId) !== Boolean(value.customFoodId), {
    message: 'Choose exactly one catalogue or custom food',
  });

router.get(
  '/search',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodItemSummary[]>>) => {
    const query = z.object({ q: z.string().trim().max(100).optional() }).parse(req.query);
    const foods = await nutritionService.searchFoods(query.q ?? '', req.user!.id);
    res.status(200).json({
      success: true,
      data: foods,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/estimate',
  estimateRateLimit,
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodEstimateResponse>>) => {
    const { query } = estimateSchema.parse(req.body);
    const estimate = await nutritionService.estimateAdHocFood(query, req.user!.id);
    res.status(200).json({
      success: true,
      data: estimate,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/custom',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodItemSummary[]>>) => {
    const foods = await nutritionService.listCustomFoods(req.user!.id);
    res.status(200).json({
      success: true,
      data: foods,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/custom',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodItemSummary>>) => {
    const input: CustomFoodInput = customFoodSchema.parse(req.body);
    const food = await nutritionService.createCustomFood(req.user!.id, input);
    res.status(201).json({
      success: true,
      data: food,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/custom/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodItemSummary>>) => {
    const input: UpdateCustomFoodInput = updateCustomFoodSchema.parse(req.body);
    const food = await nutritionService.updateCustomFood(req.user!.id, req.params.id, input);
    res.status(200).json({
      success: true,
      data: food,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/custom/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    await nutritionService.deleteCustomFood(req.user!.id, req.params.id);
    res.status(200).json({
      success: true,
      data: { deleted: true },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/favorites',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FavoriteFoodEntry[]>>) => {
    const favorites = await nutritionService.listFavorites(req.user!.id);
    res.status(200).json({
      success: true,
      data: favorites,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/favorites',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FavoriteFoodEntry>>) => {
    const input: FavoriteFoodInput = favoriteSchema.parse(req.body);
    const favorite = await nutritionService.addFavorite(req.user!.id, input);
    res.status(201).json({
      success: true,
      data: favorite,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/favorites/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    await nutritionService.deleteFavorite(req.user!.id, req.params.id);
    res.status(200).json({
      success: true,
      data: { deleted: true },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/recent',
  asyncHandler(async (req: Request, res: Response<ApiResponse<RecentFoodEntry[]>>) => {
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }).parse(req.query);
    const foods = await nutritionService.listRecentFoods(req.user!.id, query.limit);
    res.status(200).json({
      success: true,
      data: foods,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
