import type { MediaType, ProgressMedia, WeightEntry } from '@prisma/client';
import type {
  CreateProgressMediaInput,
  CreateWeightEntryInput,
  ProgressMediaDetail,
  UpdateWeightEntryInput,
  WeightEntrySummary,
  WeightHistoryQuery,
  WeightProgressSummary,
  WeightTrendPoint,
} from '@kinetix/types';
import { prisma } from '../db/prisma.js';
import { cloudinaryService } from './cloudinary.service.js';
import { dateOnlyInTimeZone, formatDateOnly, parseDateOnly } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function serializeProgressMedia(media: ProgressMedia): ProgressMediaDetail {
  return {
    id: media.id,
    date: formatDateOnly(media.date),
    mediaType: media.mediaType,
    cloudinaryPublicId: media.cloudinaryPublicId,
    secureUrl: media.secureUrl,
    signedUrl: cloudinaryService.isConfigured()
      ? cloudinaryService.getPrivateDownloadUrl(media.cloudinaryPublicId)
      : undefined,
    notes: media.notes ?? undefined,
    createdAt: media.createdAt.toISOString(),
  };
}

function serializeWeightEntry(entry: WeightEntry): WeightEntrySummary {
  return {
    id: entry.id,
    date: formatDateOnly(entry.date),
    weightKg: entry.weightKg,
    notes: entry.notes ?? undefined,
    createdAt: entry.createdAt.toISOString(),
  };
}

export class ProgressService {
  private async resolveDateForUser(userId: string, date?: string): Promise<Date> {
    if (date) {
      return parseDateOnly(date);
    }

    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { timezone: true },
    });
    const today = dateOnlyInTimeZone(new Date(), profile?.timezone ?? 'UTC');
    return parseDateOnly(today);
  }

  async listWeightEntries(
    userId: string,
    query: WeightHistoryQuery = {}
  ): Promise<WeightEntrySummary[]> {
    const fromDate = query.from ? parseDateOnly(query.from) : undefined;
    const toDate = query.to ? parseDateOnly(query.to) : undefined;

    if (fromDate && toDate && fromDate > toDate) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Start date must not be after end date');
    }

    const entries = await prisma.weightEntry.findMany({
      where: {
        userId,
        ...(fromDate || toDate
          ? {
              date: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    return entries.map(serializeWeightEntry);
  }

  async createWeightEntry(
    userId: string,
    input: CreateWeightEntryInput
  ): Promise<WeightEntrySummary> {
    const targetDate = await this.resolveDateForUser(userId, input.date);
    const created = await prisma.weightEntry.create({
      data: {
        userId,
        date: targetDate,
        weightKg: round2(input.weightKg),
        notes: input.notes?.trim() || null,
      },
    });

    return serializeWeightEntry(created);
  }

  async updateWeightEntry(
    userId: string,
    entryId: string,
    input: UpdateWeightEntryInput
  ): Promise<WeightEntrySummary> {
    const existing = await prisma.weightEntry.findFirst({
      where: { id: entryId, userId },
    });

    if (!existing) {
      throw new HttpError(404, 'WEIGHT_ENTRY_NOT_FOUND', 'Weight entry was not found');
    }

    const updated = await prisma.weightEntry.update({
      where: { id: entryId },
      data: {
        ...(input.date !== undefined ? { date: parseDateOnly(input.date) } : {}),
        ...(input.weightKg !== undefined ? { weightKg: round2(input.weightKg) } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      },
    });

    return serializeWeightEntry(updated);
  }

  async deleteWeightEntry(userId: string, entryId: string): Promise<void> {
    const result = await prisma.weightEntry.deleteMany({
      where: { id: entryId, userId },
    });

    if (result.count === 0) {
      throw new HttpError(404, 'WEIGHT_ENTRY_NOT_FOUND', 'Weight entry was not found');
    }
  }

  async getWeightTrends(
    userId: string,
    query: WeightHistoryQuery = {}
  ): Promise<WeightProgressSummary> {
    const [entries, profile] = await Promise.all([
      this.listWeightEntries(userId, query),
      prisma.profile.findUnique({
        where: { userId },
        select: { targetWeightKg: true },
      }),
    ]);

    const trends: WeightTrendPoint[] = entries.map((entry, index) => {
      const windowStart = Math.max(0, index - 6);
      const windowEntries = entries.slice(windowStart, index + 1);
      const average =
        windowEntries.reduce((sum, item) => sum + item.weightKg, 0) / windowEntries.length;

      return {
        date: entry.date,
        actualKg: entry.weightKg,
        movingAverageKg: round2(average),
      };
    });

    const startWeightKg = entries.length > 0 ? entries[0].weightKg : null;
    const latestWeightKg = entries.length > 0 ? entries[entries.length - 1].weightKg : null;
    const minWeightKg =
      entries.length > 0 ? Math.min(...entries.map((item) => item.weightKg)) : null;
    const maxWeightKg =
      entries.length > 0 ? Math.max(...entries.map((item) => item.weightKg)) : null;
    const changeKg =
      startWeightKg !== null && latestWeightKg !== null
        ? round2(latestWeightKg - startWeightKg)
        : null;
    const targetWeightKg = profile?.targetWeightKg ?? null;
    const remainingToTargetKg =
      targetWeightKg !== null && latestWeightKg !== null
        ? round2(latestWeightKg - targetWeightKg)
        : null;

    return {
      entries,
      trends,
      latestWeightKg,
      startWeightKg,
      minWeightKg,
      maxWeightKg,
      changeKg,
      targetWeightKg,
      remainingToTargetKg,
    };
  }

  async listProgressMedia(
    userId: string,
    query: WeightHistoryQuery & { mediaType?: MediaType } = {}
  ): Promise<ProgressMediaDetail[]> {
    const fromDate = query.from ? parseDateOnly(query.from) : undefined;
    const toDate = query.to ? parseDateOnly(query.to) : undefined;

    if (fromDate && toDate && fromDate > toDate) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Start date must not be after end date');
    }

    const mediaList = await prisma.progressMedia.findMany({
      where: {
        userId,
        ...(query.mediaType ? { mediaType: query.mediaType } : {}),
        ...(fromDate || toDate
          ? {
              date: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    return mediaList.map(serializeProgressMedia);
  }

  async createProgressMedia(
    userId: string,
    input: CreateProgressMediaInput
  ): Promise<ProgressMediaDetail> {
    const { cloudinaryPublicId, secureUrl } = cloudinaryService.validateUploadedAsset(
      userId,
      input.cloudinaryPublicId,
      input.secureUrl
    );
    const targetDate = await this.resolveDateForUser(userId, input.date);

    const created = await prisma.progressMedia.create({
      data: {
        userId,
        date: targetDate,
        mediaType: input.mediaType ?? 'FRONT',
        cloudinaryPublicId,
        secureUrl,
        notes: input.notes?.trim() || null,
      },
    });

    return serializeProgressMedia(created);
  }

  async getProgressMediaSignedUrl(userId: string, mediaId: string): Promise<string> {
    const media = await prisma.progressMedia.findFirst({
      where: { id: mediaId, userId },
      select: { cloudinaryPublicId: true },
    });

    if (!media) {
      throw new HttpError(404, 'PROGRESS_MEDIA_NOT_FOUND', 'Progress media was not found');
    }

    return cloudinaryService.getPrivateDownloadUrl(media.cloudinaryPublicId);
  }

  async deleteProgressMedia(userId: string, mediaId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.progressMedia.findFirst({
        where: { id: mediaId, userId },
        select: { id: true, cloudinaryPublicId: true },
      });

      if (!existing) {
        throw new HttpError(404, 'PROGRESS_MEDIA_NOT_FOUND', 'Progress media was not found');
      }

      await tx.cloudinaryCleanupJob.createMany({
        data: [{ publicId: existing.cloudinaryPublicId }],
        skipDuplicates: true,
      });

      await tx.progressMedia.delete({ where: { id: existing.id } });
    });
  }
}

export const progressService = new ProgressService();
