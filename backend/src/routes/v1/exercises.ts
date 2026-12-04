import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse, ExerciseSummary } from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { workoutService } from '../../services/workout.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const muscleGroups = [
  'CHEST',
  'BACK',
  'LEGS',
  'SHOULDERS',
  'ARMS',
  'CORE',
  'FULL_BODY',
] as const;

const equipmentTypes = [
  'BARBELL',
  'DUMBBELL',
  'CABLE',
  'MACHINE',
  'BODYWEIGHT',
  'BAND',
  'OTHER',
] as const;

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  muscleGroup: z.enum(muscleGroups).optional(),
  equipment: z.enum(equipmentTypes).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const createExerciseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  muscleGroup: z.enum(muscleGroups),
  equipment: z.enum(equipmentTypes),
  movementPattern: z.string().trim().max(80).optional(),
  instructions: z.string().trim().max(2000).optional(),
});

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ExerciseSummary[]>>) => {
    const query = listQuerySchema.parse(req.query);
    const exercises = await workoutService.listExercises(query);

    res.status(200).json({
      success: true,
      data: exercises,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ExerciseSummary>>) => {
    const input = createExerciseSchema.parse(req.body);
    const exercise = await workoutService.createCustomExercise(input);

    res.status(201).json({
      success: true,
      data: exercise,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
