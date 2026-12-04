import type {
  WorkoutPlan,
  WorkoutPlanExercise,
  WorkoutPlanRoutine,
} from '@prisma/client';
import type { WorkoutPlanStructure, WorkoutPlanSummary } from '@kinetix/types';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';

type WorkoutPlanWithDetails = WorkoutPlan & {
  routines: (WorkoutPlanRoutine & {
    exercises: WorkoutPlanExercise[];
  })[];
};

const planInclude = {
  routines: {
    include: {
      exercises: true,
    },
  },
};

function serializePlan(plan: WorkoutPlanWithDetails): WorkoutPlanSummary {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description ?? undefined,
    sourcePdfFilename: plan.sourcePdfFilename ?? undefined,
    active: plan.active,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    routines: plan.routines.map((routine) => ({
      id: routine.id,
      dayName: routine.dayName,
      routineName: routine.routineName,
      notes: routine.notes ?? undefined,
      exercises: routine.exercises.map((exercise) => ({
        id: exercise.id,
        name: exercise.name,
        targetSets: exercise.targetSets,
        targetReps: exercise.targetReps,
        targetRpe: exercise.targetRpe ?? undefined,
        notes: exercise.notes ?? undefined,
      })),
    })),
  };
}

export class WorkoutPlanService {
  async listPlans(userId: string): Promise<WorkoutPlanSummary[]> {
    const plans = await prisma.workoutPlan.findMany({
      where: { userId },
      include: planInclude,
      orderBy: [{ active: 'desc' }, { updatedAt: 'desc' }],
    });

    return plans.map(serializePlan);
  }

  async getActivePlan(userId: string): Promise<WorkoutPlanSummary | null> {
    const plan = await prisma.workoutPlan.findFirst({
      where: { userId, active: true },
      include: planInclude,
    });

    return plan ? serializePlan(plan) : null;
  }

  async getPlan(userId: string, planId: string): Promise<WorkoutPlanSummary> {
    const plan = await prisma.workoutPlan.findFirst({
      where: { id: planId, userId },
      include: planInclude,
    });

    if (!plan) {
      throw new HttpError(404, 'WORKOUT_PLAN_NOT_FOUND', 'Workout plan was not found');
    }

    return serializePlan(plan);
  }

  async createPlan(
    userId: string,
    input: WorkoutPlanStructure & { active?: boolean }
  ): Promise<WorkoutPlanSummary> {
    const shouldActivate = input.active ?? false;

    const created = await prisma.$transaction(async (tx) => {
      if (shouldActivate) {
        await tx.workoutPlan.updateMany({
          where: { userId, active: true },
          data: { active: false },
        });
      }

      return tx.workoutPlan.create({
        data: {
          userId,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          sourcePdfFilename: input.sourcePdfFilename?.trim() || null,
          active: shouldActivate,
          routines: {
            create: input.routines.map((routine) => ({
              dayName: routine.dayName.trim(),
              routineName: routine.routineName.trim(),
              notes: routine.notes?.trim() || null,
              exercises: {
                create: routine.targetExercises.map((ex) => ({
                  name: ex.name.trim(),
                  targetSets: ex.targetSets,
                  targetReps: ex.targetReps.trim(),
                  targetRpe: ex.targetRpe ?? null,
                  notes: ex.notes?.trim() || null,
                })),
              },
            })),
          },
        },
        include: planInclude,
      });
    });

    return serializePlan(created);
  }

  async updatePlan(
    userId: string,
    planId: string,
    input: WorkoutPlanStructure & { active?: boolean }
  ): Promise<WorkoutPlanSummary> {
    const existing = await prisma.workoutPlan.findFirst({
      where: { id: planId, userId },
      select: { id: true, active: true },
    });

    if (!existing) {
      throw new HttpError(404, 'WORKOUT_PLAN_NOT_FOUND', 'Workout plan was not found');
    }

    const nextActive = input.active ?? existing.active;

    const updated = await prisma.$transaction(async (tx) => {
      if (nextActive) {
        await tx.workoutPlan.updateMany({
          where: { userId, active: true, id: { not: planId } },
          data: { active: false },
        });
      }

      await tx.workoutPlanRoutine.deleteMany({
        where: { workoutPlanId: planId },
      });

      return tx.workoutPlan.update({
        where: { id: planId },
        data: {
          name: input.name.trim(),
          description: input.description?.trim() || null,
          sourcePdfFilename: input.sourcePdfFilename?.trim() || null,
          active: nextActive,
          routines: {
            create: input.routines.map((routine) => ({
              dayName: routine.dayName.trim(),
              routineName: routine.routineName.trim(),
              notes: routine.notes?.trim() || null,
              exercises: {
                create: routine.targetExercises.map((ex) => ({
                  name: ex.name.trim(),
                  targetSets: ex.targetSets,
                  targetReps: ex.targetReps.trim(),
                  targetRpe: ex.targetRpe ?? null,
                  notes: ex.notes?.trim() || null,
                })),
              },
            })),
          },
        },
        include: planInclude,
      });
    });

    return serializePlan(updated);
  }

  async activatePlan(userId: string, planId: string): Promise<WorkoutPlanSummary> {
    const existing = await prisma.workoutPlan.findFirst({
      where: { id: planId, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new HttpError(404, 'WORKOUT_PLAN_NOT_FOUND', 'Workout plan was not found');
    }

    const activated = await prisma.$transaction(async (tx) => {
      await tx.workoutPlan.updateMany({
        where: { userId, active: true },
        data: { active: false },
      });

      return tx.workoutPlan.update({
        where: { id: planId },
        data: { active: true },
        include: planInclude,
      });
    });

    return serializePlan(activated);
  }

  async deletePlan(userId: string, planId: string): Promise<void> {
    const result = await prisma.workoutPlan.deleteMany({
      where: { id: planId, userId },
    });

    if (result.count === 0) {
      throw new HttpError(404, 'WORKOUT_PLAN_NOT_FOUND', 'Workout plan was not found');
    }
  }
}

export const workoutPlanService = new WorkoutPlanService();
