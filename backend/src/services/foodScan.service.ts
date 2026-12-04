import type { FoodScan, Prisma } from '@prisma/client';
import type {
  ConfirmFoodScanInput,
  CreateFoodScanInput,
  FoodScanCandidateItem,
  FoodScanSummary,
} from '@kinetix/types';
import { prisma } from '../db/prisma.js';
import { dateOnlyInTimeZone, parseDateOnly } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';
import { cloudinaryService } from './cloudinary.service.js';
import { getFoodScanProvider } from './foodScanProvider.js';

interface StoredScanPayload {
  candidates?: FoodScanCandidateItem[];
  warnings?: string[];
  error?: string;
}

function serializeFoodScan(scan: FoodScan): FoodScanSummary {
  const payload = (scan.rawAiResponse ?? {}) as StoredScanPayload;
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];

  return {
    id: scan.id,
    mealId: scan.mealId,
    cloudinaryPublicId: scan.cloudinaryPublicId,
    secureUrl: scan.secureUrl,
    signedUrl:
      scan.cloudinaryPublicId && cloudinaryService.isConfigured()
        ? cloudinaryService.getPrivateDownloadUrl(scan.cloudinaryPublicId)
        : null,
    status: scan.status,
    provider: scan.provider,
    model: scan.model,
    candidates,
    warnings,
    manualFallbackAvailable: true,
    createdAt: scan.createdAt.toISOString(),
  };
}

export class FoodScanService {
  async createScan(userId: string, input: CreateFoodScanInput): Promise<FoodScanSummary> {
    let validatedPublicId: string | null = null;
    let validatedSecureUrl: string | null = null;

    if (input.cloudinaryPublicId || input.secureUrl) {
      if (!input.cloudinaryPublicId || !input.secureUrl) {
        throw new HttpError(
          400,
          'INVALID_MEDIA_PAYLOAD',
          'Both cloudinaryPublicId and secureUrl must be provided together'
        );
      }

      const validated = cloudinaryService.validateUploadedAsset(
        userId,
        input.cloudinaryPublicId,
        input.secureUrl
      );
      validatedPublicId = validated.cloudinaryPublicId;
      validatedSecureUrl = validated.secureUrl;
    }

    const provider = getFoodScanProvider();
    const pending = await prisma.foodScan.create({
      data: {
        userId,
        cloudinaryPublicId: validatedPublicId,
        secureUrl: validatedSecureUrl,
        status: 'PENDING',
        provider: provider.name,
      },
    });

    try {
      const imageUrl =
        validatedPublicId && cloudinaryService.isConfigured()
          ? cloudinaryService.getPrivateDownloadUrl(validatedPublicId)
          : validatedSecureUrl ?? undefined;

      const result = await provider.analyze({
        imageUrl,
        hintText: input.hintText,
      });

      const updated = await prisma.foodScan.update({
        where: { id: pending.id },
        data: {
          status: 'REVIEW_REQUIRED',
          provider: result.provider,
          model: result.model,
          rawAiResponse: {
            candidates: result.candidates,
            warnings: result.warnings,
            providerOutput: result.rawResponse,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return serializeFoodScan(updated);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Food scan analysis failed';
      const failed = await prisma.foodScan.update({
        where: { id: pending.id },
        data: {
          status: 'FAILED',
          rawAiResponse: {
            candidates: [],
            warnings: [
              'Automated food recognition was unavailable. You can still enter meal items manually.',
            ],
            error: message,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return serializeFoodScan(failed);
    }
  }

  async listScans(userId: string, limit = 20): Promise<FoodScanSummary[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const scans = await prisma.foodScan.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return scans.map(serializeFoodScan);
  }

  async getScan(userId: string, scanId: string): Promise<FoodScanSummary> {
    const scan = await prisma.foodScan.findFirst({
      where: { id: scanId, userId },
    });

    if (!scan) {
      throw new HttpError(404, 'FOOD_SCAN_NOT_FOUND', 'Food scan was not found');
    }

    return serializeFoodScan(scan);
  }

  async confirmScan(
    userId: string,
    scanId: string,
    input: ConfirmFoodScanInput
  ): Promise<FoodScanSummary> {
    const existing = await prisma.foodScan.findFirst({
      where: { id: scanId, userId },
    });

    if (!existing) {
      throw new HttpError(404, 'FOOD_SCAN_NOT_FOUND', 'Food scan was not found');
    }

    if (existing.status === 'CONFIRMED') {
      throw new HttpError(409, 'FOOD_SCAN_ALREADY_CONFIRMED', 'Food scan has already been confirmed');
    }

    const targetDate = input.date
      ? parseDateOnly(input.date)
      : await (async () => {
          const profile = await prisma.profile.findUnique({
            where: { userId },
            select: { timezone: true },
          });
          return parseDateOnly(dateOnlyInTimeZone(new Date(), profile?.timezone ?? 'UTC'));
        })();

    const confirmed = await prisma.$transaction(async (tx) => {
      const meal = await tx.meal.upsert({
        where: {
          userId_date_category: {
            userId,
            date: targetDate,
            category: input.category,
          },
        },
        update: {},
        create: {
          userId,
          date: targetDate,
          category: input.category,
        },
      });

      await tx.mealItem.createMany({
        data: input.items.map((item) => ({
          mealId: meal.id,
          name: item.name.trim(),
          servingQuantity: item.servingQuantity,
          servingUnit: item.servingUnit.trim(),
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          fiber: item.fiber ?? null,
        })),
      });

      return tx.foodScan.update({
        where: { id: scanId },
        data: {
          status: 'CONFIRMED',
          mealId: meal.id,
        },
      });
    });

    return serializeFoodScan(confirmed);
  }

  async deleteScan(userId: string, scanId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.foodScan.findFirst({
        where: { id: scanId, userId },
        select: { id: true, cloudinaryPublicId: true },
      });

      if (!existing) {
        throw new HttpError(404, 'FOOD_SCAN_NOT_FOUND', 'Food scan was not found');
      }

      if (existing.cloudinaryPublicId) {
        await tx.cloudinaryCleanupJob.createMany({
          data: [{ publicId: existing.cloudinaryPublicId }],
          skipDuplicates: true,
        });
      }

      await tx.foodScan.delete({ where: { id: existing.id } });
    });
  }
}

export const foodScanService = new FoodScanService();
