import type { Goal, Profile, UserPreference } from '@prisma/client';
import type {
  CreateGoalInput,
  GoalData,
  ProfileData,
  ProfileResponse,
  UpdateGoalInput,
  UpdateProfileInput,
  UpdateUserPreferencesInput,
  UserPreferencesData,
} from '@kinetix/types';
import { prisma } from '../db/prisma.js';
import { authService } from './auth.service.js';
import { HttpError } from '../utils/httpError.js';
import { parseDateOnly } from '../utils/date.js';

function serializeProfile(profile: Profile): ProfileData {
  return {
    ...profile,
    birthDate: profile.birthDate?.toISOString().slice(0, 10) ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

function serializePreferences(preferences: UserPreference): UserPreferencesData {
  return {
    ...preferences,
    updatedAt: preferences.updatedAt.toISOString(),
  };
}

function serializeGoal(goal: Goal): GoalData {
  return {
    ...goal,
    startDate: goal.startDate.toISOString(),
    endDate: goal.endDate?.toISOString() ?? null,
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
  };
}

function goalDates(startDate?: string, endDate?: string | null) {
  const parsedStart = startDate === undefined ? undefined : parseDateOnly(startDate);
  const parsedEnd = endDate == null ? endDate : parseDateOnly(endDate);
  if (parsedStart && parsedEnd instanceof Date && parsedEnd < parsedStart) {
    throw new HttpError(400, 'INVALID_GOAL_DATES', 'Goal end date must not be before its start date');
  }
  return { startDate: parsedStart, endDate: parsedEnd };
}

function todayAtUtcMidnight(): Date {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return today;
}

export class AccountService {
  async getProfile(userId: string): Promise<ProfileResponse> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        profile: true,
      },
    });

    if (!user) {
      throw new HttpError(404, 'ACCOUNT_NOT_FOUND', 'Account was not found');
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt.toISOString(),
      },
      profile: user.profile ? serializeProfile(user.profile) : null,
    };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<ProfileResponse> {
    const { name, birthDate, ...profileFields } = input;
    const profileData = {
      ...profileFields,
      birthDate:
        birthDate === undefined
          ? undefined
          : birthDate === null
            ? null
            : parseDateOnly(birthDate),
    };

    await prisma.$transaction(async (tx) => {
      if (name !== undefined) {
        await tx.user.update({ where: { id: userId }, data: { name } });
      }

      if (Object.values(profileData).some((value) => value !== undefined)) {
        await tx.profile.upsert({
          where: { userId },
          create: { userId, ...profileData },
          update: profileData,
        });
      }
    });

    return this.getProfile(userId);
  }

  async getPreferences(userId: string): Promise<UserPreferencesData> {
    const preferences = await prisma.userPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    return serializePreferences(preferences);
  }

  async updatePreferences(
    userId: string,
    input: UpdateUserPreferencesInput
  ): Promise<UserPreferencesData> {
    const preferences = await prisma.userPreference.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return serializePreferences(preferences);
  }

  async listGoals(userId: string): Promise<GoalData[]> {
    const goals = await prisma.goal.findMany({
      where: { userId },
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    });
    return goals.map(serializeGoal);
  }

  async createGoal(userId: string, input: CreateGoalInput): Promise<GoalData> {
    const dates = goalDates(input.startDate, input.endDate);
    const startDate = dates.startDate ?? todayAtUtcMidnight();
    if (dates.endDate instanceof Date && dates.endDate < startDate) {
      throw new HttpError(400, 'INVALID_GOAL_DATES', 'Goal end date must not be before its start date');
    }
    const goal = await prisma.goal.create({
      data: {
        userId,
        type: input.type,
        targetValue: input.targetValue,
        unit: input.unit,
        startDate,
        endDate: dates.endDate,
        active: input.active,
        notes: input.notes,
      },
    });
    return serializeGoal(goal);
  }

  async updateGoal(userId: string, goalId: string, input: UpdateGoalInput): Promise<GoalData> {
    return prisma.$transaction(async (tx) => {
      const current = await tx.goal.findFirst({ where: { id: goalId, userId } });
      if (!current) {
        throw new HttpError(404, 'GOAL_NOT_FOUND', 'Goal was not found');
      }

      const dates = goalDates(input.startDate, input.endDate);
      const startDate = dates.startDate ?? current.startDate;
      const endDate = dates.endDate === undefined ? current.endDate : dates.endDate;
      if (endDate && endDate < startDate) {
        throw new HttpError(400, 'INVALID_GOAL_DATES', 'Goal end date must not be before its start date');
      }

      const goal = await tx.goal.update({
        where: { id: current.id },
        data: {
          type: input.type,
          targetValue: input.targetValue,
          unit: input.unit,
          startDate: dates.startDate,
          endDate: dates.endDate,
          active: input.active,
          notes: input.notes,
        },
      });
      return serializeGoal(goal);
    });
  }

  async deleteGoal(userId: string, goalId: string): Promise<void> {
    const result = await prisma.goal.deleteMany({ where: { id: goalId, userId } });
    if (result.count === 0) {
      throw new HttpError(404, 'GOAL_NOT_FOUND', 'Goal was not found');
    }
  }

  async exportPersonalData(userId: string) {
    const account = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        profile: true,
        preferences: true,
        goals: { orderBy: { createdAt: 'asc' } },
        customFoods: { orderBy: { createdAt: 'asc' } },
        favoriteFoods: {
          orderBy: { createdAt: 'asc' },
          include: { food: true, customFood: true },
        },
        meals: {
          orderBy: [{ date: 'asc' }, { category: 'asc' }],
          include: { items: { orderBy: { createdAt: 'asc' } } },
        },
        foodScans: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            mealId: true,
            cloudinaryPublicId: true,
            secureUrl: true,
            status: true,
            rawAiResponse: true,
            provider: true,
            model: true,
            createdAt: true,
          },
        },
        dietPlans: {
          orderBy: { createdAt: 'asc' },
          include: {
            meals: {
              orderBy: { category: 'asc' },
              include: { items: { orderBy: { name: 'asc' } } },
            },
          },
        },
        workoutPlans: {
          orderBy: { createdAt: 'asc' },
          include: {
            routines: {
              orderBy: { dayName: 'asc' },
              include: { exercises: { orderBy: { name: 'asc' } } },
            },
          },
        },
        workoutSessions: {
          orderBy: { startedAt: 'asc' },
          include: {
            exercises: {
              orderBy: { order: 'asc' },
              include: {
                exercise: true,
                sets: { orderBy: { setNumber: 'asc' } },
              },
            },
          },
        },
        weightEntries: { orderBy: { date: 'asc' } },
        progressMedia: {
          orderBy: { date: 'asc' },
          select: {
            id: true,
            date: true,
            mediaType: true,
            cloudinaryPublicId: true,
            secureUrl: true,
            notes: true,
            createdAt: true,
          },
        },
      },
    });

    if (!account) {
      throw new HttpError(404, 'ACCOUNT_NOT_FOUND', 'Account was not found');
    }

    return {
      format: 'kinetix-personal-data',
      version: 1,
      exportedAt: new Date().toISOString(),
      account,
    };
  }

  async deletePersonalData(userId: string, currentPin: string) {
    await authService.verifyPinForSensitiveAction(userId, currentPin);

    return prisma.$transaction(async (tx) => {
      const foodScans = await tx.foodScan.findMany({
        where: { userId, cloudinaryPublicId: { not: null } },
        select: { cloudinaryPublicId: true },
      });
      const progressMedia = await tx.progressMedia.findMany({
        where: { userId },
        select: { cloudinaryPublicId: true },
      });
      const publicIds = [
        ...new Set([
          ...foodScans.map((scan) => scan.cloudinaryPublicId),
          ...progressMedia.map((media) => media.cloudinaryPublicId),
        ].filter((publicId): publicId is string => Boolean(publicId))),
      ];

      const cleanupJobsCreated =
        publicIds.length === 0
          ? 0
          : (
              await tx.cloudinaryCleanupJob.createMany({
                data: publicIds.map((publicId) => ({ publicId })),
                skipDuplicates: true,
              })
            ).count;

      const deleted = {
        foodScans: (await tx.foodScan.deleteMany({ where: { userId } })).count,
        progressMedia: (await tx.progressMedia.deleteMany({ where: { userId } })).count,
        favorites: (await tx.favoriteFood.deleteMany({ where: { userId } })).count,
        meals: (await tx.meal.deleteMany({ where: { userId } })).count,
        customFoods: (await tx.customFood.deleteMany({ where: { userId } })).count,
        dietPlans: (await tx.dietPlan.deleteMany({ where: { userId } })).count,
        workoutPlans: (await tx.workoutPlan.deleteMany({ where: { userId } })).count,
        workoutSessions: (await tx.workoutSession.deleteMany({ where: { userId } })).count,
        weightEntries: (await tx.weightEntry.deleteMany({ where: { userId } })).count,
        goals: (await tx.goal.deleteMany({ where: { userId } })).count,
      };

      return {
        deleted,
        cleanupAssetsQueued: publicIds.length,
        cleanupJobsCreated,
        retained: ['account', 'authentication credentials', 'profile', 'preferences'],
      };
    });
  }
}

export const accountService = new AccountService();
