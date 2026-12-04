import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse, FoodScanSummary } from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { foodScanService } from '../../services/foodScan.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const mealCategories = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;
const nonNegative = z.number().finite().nonnegative().max(100000);

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const createScanSchema = z
  .object({
    cloudinaryPublicId: z.string().trim().min(1).max(255).optional(),
    secureUrl: z.string().trim().url().max(1000).optional(),
    hintText: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.cloudinaryPublicId || data.hintText), {
    message: 'Provide either an uploaded image or a meal description hint',
  });

const confirmScanSchema = z.object({
  date: dateOnlySchema.optional(),
  category: z.enum(mealCategories),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        servingQuantity: z.number().finite().positive().max(100000),
        servingUnit: z.string().trim().min(1).max(32),
        calories: nonNegative,
        protein: nonNegative,
        carbs: nonNegative,
        fat: nonNegative,
        fiber: nonNegative.optional(),
      })
    )
    .min(1)
    .max(50),
});

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodScanSummary[]>>) => {
    const query = listQuerySchema.parse(req.query);
    const scans = await foodScanService.listScans(req.user!.id, query.limit);

    res.status(200).json({
      success: true,
      data: scans,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodScanSummary>>) => {
    const input = createScanSchema.parse(req.body);
    const scan = await foodScanService.createScan(req.user!.id, input);

    res.status(201).json({
      success: true,
      data: scan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodScanSummary>>) => {
    const scan = await foodScanService.getScan(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: scan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/:id/confirm',
  asyncHandler(async (req: Request, res: Response<ApiResponse<FoodScanSummary>>) => {
    const input = confirmScanSchema.parse(req.body);
    const scan = await foodScanService.confirmScan(
      req.user!.id,
      req.params.id as string,
      input
    );

    res.status(200).json({
      success: true,
      data: scan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<null>>) => {
    await foodScanService.deleteScan(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: null,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
