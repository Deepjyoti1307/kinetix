import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type {
  ApiResponse,
  CreateGoalInput,
  GoalData,
  ProfileResponse,
  UpdateGoalInput,
  UpdateProfileInput,
  UpdateUserPreferencesInput,
  UserPreferencesData,
} from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { accountService } from '../../services/account.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { isDateOnly } from '../../utils/date.js';

const router = Router();
const goalTypes = [
  'WEIGHT_LOSS',
  'WEIGHT_GAIN',
  'MAINTENANCE',
  'CALORIE_TARGET',
  'PROTEIN_TARGET',
  'PROTEIN_MINIMUM',
  'WORKOUT_FREQUENCY',
] as const;
const dateOnlySchema = z.string().refine(isDateOnly, 'Use a valid YYYY-MM-DD date');

router.use(requireAuth);

function createPrivacyRateLimiter(limit: number, code: string, message: string) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: { code, message },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    },
  });
}

const exportRateLimit = createPrivacyRateLimiter(
  5,
  'EXPORT_RATE_LIMITED',
  'Too many data export requests. Try again later.'
);
const deletionRateLimit = createPrivacyRateLimiter(
  2,
  'DATA_DELETION_RATE_LIMITED',
  'Too many data deletion requests. Try again later.'
);

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    birthDate: dateOnlySchema.nullable().optional(),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullable().optional(),
    heightCm: z.number().finite().min(30).max(300).nullable().optional(),
    targetWeightKg: z.number().finite().positive().max(1000).nullable().optional(),
    calorieTarget: z.number().int().min(500).max(10000).optional(),
    proteinTarget: z.number().int().min(0).max(1000).optional(),
    carbsTarget: z.number().int().min(0).max(2000).optional(),
    fatTarget: z.number().int().min(0).max(1000).optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat('en', { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, 'Timezone must be a supported IANA timezone')
      .optional(),
    unitSystem: z.enum(['METRIC', 'IMPERIAL']).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one profile field to update',
  })
  .refine(
    (value) =>
      value.birthDate == null ||
      value.birthDate <= new Date().toISOString().slice(0, 10),
    {
      path: ['birthDate'],
      message: 'Birth date cannot be in the future',
    }
  );

const updatePreferencesSchema = z
  .object({
    theme: z.enum(['dark', 'light', 'system']).optional(),
    hapticFeedback: z.boolean().optional(),
    soundEffects: z.boolean().optional(),
    notificationsEnabled: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one preference to update',
  });

const createGoalSchema = z.object({
  type: z.enum(goalTypes),
  targetValue: z.number().finite().positive().max(100000),
  unit: z.string().trim().min(1).max(32),
  startDate: dateOnlySchema.optional(),
  endDate: dateOnlySchema.nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const updateGoalSchema = createGoalSchema
  .partial()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one goal field to update',
  });

const deletePersonalDataSchema = z.object({
  currentPin: z.string().regex(/^\d{4,12}$/, 'Current PIN must be 4-12 digits'),
});

router.get(
  '/profile',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ProfileResponse>>) => {
    const profile = await accountService.getProfile(req.user!.id);
    res.status(200).json({
      success: true,
      data: profile,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/profile',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ProfileResponse>>) => {
    const input: UpdateProfileInput = updateProfileSchema.parse(req.body);
    const profile = await accountService.updateProfile(req.user!.id, input);
    res.status(200).json({
      success: true,
      data: profile,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/preferences',
  asyncHandler(async (req: Request, res: Response<ApiResponse<UserPreferencesData>>) => {
    const preferences = await accountService.getPreferences(req.user!.id);
    res.status(200).json({
      success: true,
      data: preferences,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/preferences',
  asyncHandler(async (req: Request, res: Response<ApiResponse<UserPreferencesData>>) => {
    const input: UpdateUserPreferencesInput = updatePreferencesSchema.parse(req.body);
    const preferences = await accountService.updatePreferences(req.user!.id, input);
    res.status(200).json({
      success: true,
      data: preferences,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/goals',
  asyncHandler(async (req: Request, res: Response<ApiResponse<GoalData[]>>) => {
    const goals = await accountService.listGoals(req.user!.id);
    res.status(200).json({
      success: true,
      data: goals,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/goals',
  asyncHandler(async (req: Request, res: Response<ApiResponse<GoalData>>) => {
    const input: CreateGoalInput = createGoalSchema.parse(req.body);
    const goal = await accountService.createGoal(req.user!.id, input);
    res.status(201).json({
      success: true,
      data: goal,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.patch(
  '/goals/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<GoalData>>) => {
    const input: UpdateGoalInput = updateGoalSchema.parse(req.body);
    const goal = await accountService.updateGoal(req.user!.id, req.params.id, input);
    res.status(200).json({
      success: true,
      data: goal,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/goals/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    await accountService.deleteGoal(req.user!.id, req.params.id);
    res.status(200).json({
      success: true,
      data: { deleted: true },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/export',
  exportRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const data = await accountService.exportPersonalData(req.user!.id);
    const date = new Date().toISOString().slice(0, 10);
    res
      .status(200)
      .set('Cache-Control', 'no-store')
      .type('application/json')
      .attachment(`kinetix-personal-data-${date}.json`)
      .send(JSON.stringify(data));
  })
);

router.delete(
  '/data',
  deletionRateLimit,
  asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const { currentPin } = deletePersonalDataSchema.parse(req.body);
    const result = await accountService.deletePersonalData(req.user!.id, currentPin);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
