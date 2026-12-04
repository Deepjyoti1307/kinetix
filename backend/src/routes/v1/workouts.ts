import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type {
  ApiResponse,
  WorkoutHistoryResponse,
  WorkoutSessionSummary,
} from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { workoutService } from '../../services/workout.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const nonNegativeFloat = z.number().finite().nonnegative().max(100000);

const historyQuerySchema = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const createSessionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  startedAt: z.string().datetime().optional(),
  notes: z.string().trim().max(2000).optional(),
  routineId: z.string().uuid().optional(),
});

const updateSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

const addExerciseSchema = z.object({
  exerciseId: z.string().uuid(),
  order: z.number().int().min(0).max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

const reorderExercisesSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1).max(200),
});

const createSetSchema = z.object({
  setNumber: z.number().int().min(1).max(200).optional(),
  weightKg: nonNegativeFloat.optional(),
  reps: z.number().int().min(0).max(10000).optional(),
  rpe: z.number().finite().min(1).max(10).optional(),
  durationSeconds: z.number().int().min(0).max(86400).optional(),
  distanceMeters: nonNegativeFloat.optional(),
  completed: z.boolean().optional(),
});

const updateSetSchema = z
  .object({
    setNumber: z.number().int().min(1).max(200).optional(),
    weightKg: nonNegativeFloat.nullable().optional(),
    reps: z.number().int().min(0).max(10000).nullable().optional(),
    rpe: z.number().finite().min(1).max(10).nullable().optional(),
    durationSeconds: z.number().int().min(0).max(86400).nullable().optional(),
    distanceMeters: nonNegativeFloat.nullable().optional(),
    completed: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutHistoryResponse>>) => {
    const query = historyQuerySchema.parse(req.query);
    const history = await workoutService.listSessions(req.user!.id, query);

    res.status(200).json({
      success: true,
      data: history,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = createSessionSchema.parse(req.body);
    const session = await workoutService.createSession(req.user!.id, input);

    res.status(201).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/:sessionId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const session = await workoutService.getSession(
      req.user!.id,
      req.params.sessionId as string
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/:sessionId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = updateSessionSchema.parse(req.body);
    const session = await workoutService.updateSession(
      req.user!.id,
      req.params.sessionId as string,
      input
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/:sessionId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<null>>) => {
    await workoutService.deleteSession(req.user!.id, req.params.sessionId as string);

    res.status(200).json({
      success: true,
      data: null,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/:sessionId/exercises',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = addExerciseSchema.parse(req.body);
    const session = await workoutService.addExerciseToSession(
      req.user!.id,
      req.params.sessionId as string,
      input
    );

    res.status(201).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.put(
  '/:sessionId/exercises/reorder',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = reorderExercisesSchema.parse(req.body);
    const session = await workoutService.reorderSessionExercises(
      req.user!.id,
      req.params.sessionId as string,
      input.orderedIds
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/:sessionId/exercises/:workoutExerciseId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const session = await workoutService.removeExerciseFromSession(
      req.user!.id,
      req.params.sessionId as string,
      req.params.workoutExerciseId as string
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/:sessionId/exercises/:workoutExerciseId/sets',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = createSetSchema.parse(req.body);
    const session = await workoutService.addSet(
      req.user!.id,
      req.params.sessionId as string,
      req.params.workoutExerciseId as string,
      input
    );

    res.status(201).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/:sessionId/exercises/:workoutExerciseId/sets/:setId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const input = updateSetSchema.parse(req.body);
    const session = await workoutService.updateSet(
      req.user!.id,
      req.params.sessionId as string,
      req.params.workoutExerciseId as string,
      req.params.setId as string,
      input
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/:sessionId/exercises/:workoutExerciseId/sets/:setId',
  asyncHandler(async (req: Request, res: Response<ApiResponse<WorkoutSessionSummary>>) => {
    const session = await workoutService.deleteSet(
      req.user!.id,
      req.params.sessionId as string,
      req.params.workoutExerciseId as string,
      req.params.setId as string
    );

    res.status(200).json({
      success: true,
      data: session,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
