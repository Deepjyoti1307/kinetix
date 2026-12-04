import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type {
  ApiResponse,
  WeightEntrySummary,
  WeightProgressSummary,
} from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { progressService } from '../../services/progress.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const weightQuerySchema = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
});

const createWeightSchema = z.object({
  date: dateOnlySchema.optional(),
  weightKg: z.number().finite().positive().max(500),
  notes: z.string().trim().max(1000).optional(),
});

const updateWeightSchema = z
  .object({
    date: dateOnlySchema.optional(),
    weightKg: z.number().finite().positive().max(500).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

router.use(requireAuth);

router.get(
  '/weight',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WeightEntrySummary[]>>) => {
    const query = weightQuerySchema.parse(req.query);
    const entries = await progressService.listWeightEntries(req.user!.id, query);

    res.status(200).json({
      success: true,
      data: entries,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/weight',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WeightEntrySummary>>) => {
    const input = createWeightSchema.parse(req.body);
    const entry = await progressService.createWeightEntry(req.user!.id, input);

    res.status(201).json({
      success: true,
      data: entry,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/weight/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WeightEntrySummary>>) => {
    const input = updateWeightSchema.parse(req.body);
    const entry = await progressService.updateWeightEntry(
      req.user!.id,
      req.params.id as string,
      input
    );

    res.status(200).json({
      success: true,
      data: entry,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/weight/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<null>>) => {
    await progressService.deleteWeightEntry(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: null,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/weight/trends',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WeightProgressSummary>>) => {
    const query = weightQuerySchema.parse(req.query);
    const summary = await progressService.getWeightTrends(req.user!.id, query);

    res.status(200).json({
      success: true,
      data: summary,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
