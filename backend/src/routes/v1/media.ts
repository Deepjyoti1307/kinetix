import { Router, Request, Response } from 'express';
import { z } from 'zod';
import type {
  ApiResponse,
  ProgressMediaDetail,
  SignedMediaUploadResponse,
} from '@kinetix/types';
import { requireAuth } from '../../middleware/auth.js';
import { cloudinaryService } from '../../services/cloudinary.service.js';
import { progressService } from '../../services/progress.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const mediaPurposes = ['PROGRESS_MEDIA', 'FOOD_SCAN'] as const;
const mediaTypes = ['FRONT', 'SIDE', 'BACK', 'OTHER'] as const;

const signUploadSchema = z.object({
  purpose: z.enum(mediaPurposes),
  mimeType: z.string().trim().min(3).max(100),
  fileSizeBytes: z.number().int().positive(),
});

const listProgressMediaSchema = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  mediaType: z.enum(mediaTypes).optional(),
});

const createProgressMediaSchema = z.object({
  date: dateOnlySchema.optional(),
  mediaType: z.enum(mediaTypes).optional(),
  cloudinaryPublicId: z.string().trim().min(1).max(255),
  secureUrl: z.string().trim().url().max(1000),
  notes: z.string().trim().max(1000).optional(),
});

router.use(requireAuth);

router.post(
  '/sign-upload',
  asyncHandler(async (req: Request, res: Response<ApiResponse<SignedMediaUploadResponse>>) => {
    const input = signUploadSchema.parse(req.body);
    const signed = cloudinaryService.createSignedUploadParams(req.user!.id, input);

    res.status(200).json({
      success: true,
      data: signed,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/progress',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ProgressMediaDetail[]>>) => {
    const query = listProgressMediaSchema.parse(req.query);
    const media = await progressService.listProgressMedia(req.user!.id, query);

    res.status(200).json({
      success: true,
      data: media,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.post(
  '/progress',
  asyncHandler(async (req: Request, res: Response<ApiResponse<ProgressMediaDetail>>) => {
    const input = createProgressMediaSchema.parse(req.body);
    const media = await progressService.createProgressMedia(req.user!.id, input);

    res.status(201).json({
      success: true,
      data: media,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/progress/:id/url',
  asyncHandler(async (req: Request, res: Response<ApiResponse<{ signedUrl: string }>>) => {
    const signedUrl = await progressService.getProgressMediaSignedUrl(
      req.user!.id,
      req.params.id as string
    );

    res.status(200).json({
      success: true,
      data: { signedUrl },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

router.delete(
  '/progress/:id',
  asyncHandler(async (req: Request, res: Response<ApiResponse<null>>) => {
    await progressService.deleteProgressMedia(req.user!.id, req.params.id as string);

    res.status(200).json({
      success: true,
      data: null,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
