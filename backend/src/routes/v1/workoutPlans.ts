import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse, WorkoutPlanSummary } from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { workoutPlanService } from '../../services/workoutPlan.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const saveWorkoutPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  sourcePdfFilename: z.string().trim().max(255).optional(),
  active: z.boolean().optional(),
  routines: z
    .array(
      z.object({
        dayName: z.string().trim().min(1).max(60),
        routineName: z.string().trim().min(1).max(120),
        notes: z.string().trim().max(1000).optional(),
        targetExercises: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(120),
              targetSets: z.number().int().min(1).max(50),
              targetReps: z.string().trim().min(1).max(40),
              targetRpe: z.number().finite().min(1).max(10).optional(),
              notes: z.string().trim().max(1000).optional(),
            })
          )
          .max(50),
      })
    )
    .max(14),
});

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary[]>>) => {
    const plans = await workoutPlanService.listPlans(req.user!.id);

    res.status(200).json({
      success: true,
      data: plans,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/active',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary | null>>) => {
    const plan = await workoutPlanService.getActivePlan(req.user!.id);

    res.status(200).json({
      success: true,
      data: plan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary>>) => {
    const plan = await workoutPlanService.getPlan(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: plan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary>>) => {
    const input = saveWorkoutPlanSchema.parse(req.body);
    const plan = await workoutPlanService.createPlan(req.user!.id, input);

    res.status(201).json({
      success: true,
      data: plan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary>>) => {
    const input = saveWorkoutPlanSchema.parse(req.body);
    const plan = await workoutPlanService.updatePlan(
      req.user!.id,
      req.params.id as string,
      input
    );

    res.status(200).json({
      success: true,
      data: plan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/:id/activate',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutPlanSummary>>) => {
    const plan = await workoutPlanService.activatePlan(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: plan,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<null>>) => {
    await workoutPlanService.deletePlan(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: null,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
