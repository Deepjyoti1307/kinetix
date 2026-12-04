import type {
  Exercise,
  Prisma,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet,
} from '@prisma/client';
import type {
  AddWorkoutExerciseInput,
  CreateExerciseInput,
  CreateWorkoutSessionInput,
  CreateWorkoutSetInput,
  ExerciseListQuery,
  ExerciseSummary,
  UpdateWorkoutSessionInput,
  UpdateWorkoutSetInput,
  WorkoutExerciseEntry,
  WorkoutHistoryQuery,
  WorkoutHistoryResponse,
  WorkoutSessionSummary,
  WorkoutSetEntry,
} from '@kinetix/types';
import { prisma } from '../db/prisma.js';
import { parseDateOnly } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';

type WorkoutExerciseWithDetails = WorkoutExercise & {
  exercise: Exercise;
  sets: WorkoutSet[];
};

type WorkoutSessionWithDetails = WorkoutSession & {
  exercises: WorkoutExerciseWithDetails[];
};

const sessionInclude = {
  exercises: {
    orderBy: { order: 'asc' as const },
    include: {
      exercise: true,
      sets: {
        orderBy: { setNumber: 'asc' as const },
      },
    },
  },
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function serializeExercise(exercise: Exercise): ExerciseSummary {
  return {
    id: exercise.id,
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    equipment: exercise.equipment,
    movementPattern: exercise.movementPattern ?? undefined,
    instructions: exercise.instructions ?? undefined,
    isCustom: exercise.isCustom,
  };
}

function serializeSet(set: WorkoutSet): WorkoutSetEntry {
  return {
    id: set.id,
    setNumber: set.setNumber,
    weightKg: set.weightKg ?? undefined,
    reps: set.reps ?? undefined,
    rpe: set.rpe ?? undefined,
    durationSeconds: set.durationSeconds ?? undefined,
    distanceMeters: set.distanceMeters ?? undefined,
    completed: set.completed,
    completedAt: set.completedAt?.toISOString(),
  };
}

function serializeWorkoutExercise(entry: WorkoutExerciseWithDetails): WorkoutExerciseEntry {
  return {
    id: entry.id,
    exerciseId: entry.exerciseId,
    exerciseName: entry.exercise.name,
    muscleGroup: entry.exercise.muscleGroup,
    order: entry.order,
    notes: entry.notes ?? undefined,
    sets: entry.sets.map(serializeSet),
  };
}

function serializeSession(session: WorkoutSessionWithDetails): WorkoutSessionSummary {
  return {
    id: session.id,
    title: session.title,
    startedAt: session.startedAt.toISOString(),
    completedAt: session.completedAt?.toISOString(),
    notes: session.notes ?? undefined,
    totalVolumeKg: session.totalVolumeKg,
    exercises: session.exercises.map(serializeWorkoutExercise),
  };
}

export class WorkoutService {
  private async recalculateSessionVolume(
    tx: Prisma.TransactionClient,
    sessionId: string
  ): Promise<void> {
    const completedSets = await tx.workoutSet.findMany({
      where: {
        completed: true,
        workoutExercise: { sessionId },
      },
      select: {
        weightKg: true,
        reps: true,
      },
    });

    const totalVolumeKg = round2(
      completedSets.reduce((sum, set) => {
        if (set.weightKg != null && set.reps != null) {
          return sum + set.weightKg * set.reps;
        }
        return sum;
      }, 0)
    );

    await tx.workoutSession.update({
      where: { id: sessionId },
      data: { totalVolumeKg },
    });
  }

  private async getOwnedSessionOrThrow(
    userId: string,
    sessionId: string
  ): Promise<WorkoutSessionWithDetails> {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
      include: sessionInclude,
    });

    if (!session) {
      throw new HttpError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session was not found');
    }

    return session;
  }

  async listExercises(query: ExerciseListQuery): Promise<ExerciseSummary[]> {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const trimmedQuery = query.q?.trim();

    const exercises = await prisma.exercise.findMany({
      where: {
        ...(trimmedQuery
          ? { name: { contains: trimmedQuery, mode: 'insensitive' } }
          : {}),
        ...(query.muscleGroup ? { muscleGroup: query.muscleGroup } : {}),
        ...(query.equipment ? { equipment: query.equipment } : {}),
      },
      orderBy: { name: 'asc' },
      take: limit,
    });

    return exercises.map(serializeExercise);
  }

  async createCustomExercise(input: CreateExerciseInput): Promise<ExerciseSummary> {
    const name = input.name.trim();
    const existing = await prisma.exercise.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });

    if (existing) {
      throw new HttpError(
        409,
        'EXERCISE_ALREADY_EXISTS',
        'An exercise with this name already exists'
      );
    }

    const exercise = await prisma.exercise.create({
      data: {
        name,
        muscleGroup: input.muscleGroup,
        equipment: input.equipment,
        movementPattern: input.movementPattern?.trim() || null,
        instructions: input.instructions?.trim() || null,
        isCustom: true,
      },
    });

    return serializeExercise(exercise);
  }

  async listSessions(
    userId: string,
    query: WorkoutHistoryQuery
  ): Promise<WorkoutHistoryResponse> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);

    const fromDate = query.from ? parseDateOnly(query.from) : undefined;
    const toDateExclusive = query.to
      ? new Date(parseDateOnly(query.to).getTime() + 24 * 60 * 60 * 1000)
      : undefined;

    if (fromDate && toDateExclusive && fromDate >= toDateExclusive) {
      throw new HttpError(400, 'INVALID_DATE_RANGE', 'Start date must not be after end date');
    }

    const where: Prisma.WorkoutSessionWhereInput = {
      userId,
      ...(fromDate || toDateExclusive
        ? {
            startedAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDateExclusive ? { lt: toDateExclusive } : {}),
            },
          }
        : {}),
    };

    const [sessions, total] = await Promise.all([
      prisma.workoutSession.findMany({
        where,
        include: sessionInclude,
        orderBy: { startedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.workoutSession.count({ where }),
    ]);

    return {
      sessions: sessions.map(serializeSession),
      total,
      limit,
      offset,
    };
  }

  async getSession(userId: string, sessionId: string): Promise<WorkoutSessionSummary> {
    const session = await this.getOwnedSessionOrThrow(userId, sessionId);
    return serializeSession(session);
  }

  async createSession(
    userId: string,
    input: CreateWorkoutSessionInput
  ): Promise<WorkoutSessionSummary> {
    const startedAt = input.startedAt ? new Date(input.startedAt) : new Date();
    if (!Number.isFinite(startedAt.getTime())) {
      throw new HttpError(400, 'INVALID_TIMESTAMP', 'startedAt must be a valid ISO timestamp');
    }

    let matchedExerciseIds: { exerciseId: string; notes: string | null }[] = [];
    if (input.routineId) {
      const routine = await prisma.workoutPlanRoutine.findFirst({
        where: {
          id: input.routineId,
          workoutPlan: { userId },
        },
        include: { exercises: true },
      });

      if (!routine) {
        throw new HttpError(
          404,
          'WORKOUT_PLAN_ROUTINE_NOT_FOUND',
          'Workout plan routine was not found'
        );
      }

      if (routine.exercises.length > 0) {
        const catalogue = await prisma.exercise.findMany({
          where: {
            name: {
              in: routine.exercises.map((item) => item.name),
              mode: 'insensitive',
            },
          },
        });
        const byLowerName = new Map(
          catalogue.map((ex) => [ex.name.trim().toLowerCase(), ex.id])
        );
        matchedExerciseIds = routine.exercises
          .map((item) => {
            const exerciseId = byLowerName.get(item.name.trim().toLowerCase());
            return exerciseId ? { exerciseId, notes: item.notes ?? null } : null;
          })
          .filter((item): item is { exerciseId: string; notes: string | null } => item !== null);
      }
    }

    const created = await prisma.workoutSession.create({
      data: {
        userId,
        title: input.title.trim(),
        startedAt,
        notes: input.notes?.trim() || null,
        exercises:
          matchedExerciseIds.length > 0
            ? {
                create: matchedExerciseIds.map((item, index) => ({
                  exerciseId: item.exerciseId,
                  order: index,
                  notes: item.notes,
                })),
              }
            : undefined,
      },
      include: sessionInclude,
    });

    return serializeSession(created);
  }

  async updateSession(
    userId: string,
    sessionId: string,
    input: UpdateWorkoutSessionInput
  ): Promise<WorkoutSessionSummary> {
    const existing = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
    });
    if (!existing) {
      throw new HttpError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session was not found');
    }

    const nextStartedAt = input.startedAt ? new Date(input.startedAt) : existing.startedAt;
    const nextCompletedAt =
      input.completedAt === undefined
        ? existing.completedAt
        : input.completedAt === null
          ? null
          : new Date(input.completedAt);

    if (!Number.isFinite(nextStartedAt.getTime())) {
      throw new HttpError(400, 'INVALID_TIMESTAMP', 'startedAt must be a valid ISO timestamp');
    }
    if (nextCompletedAt !== null && !Number.isFinite(nextCompletedAt.getTime())) {
      throw new HttpError(400, 'INVALID_TIMESTAMP', 'completedAt must be a valid ISO timestamp');
    }
    if (nextCompletedAt !== null && nextCompletedAt < nextStartedAt) {
      throw new HttpError(
        400,
        'INVALID_SESSION_DATES',
        'completedAt must not be earlier than startedAt'
      );
    }

    const updated = await prisma.workoutSession.update({
      where: { id: sessionId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.startedAt !== undefined ? { startedAt: nextStartedAt } : {}),
        ...(input.completedAt !== undefined ? { completedAt: nextCompletedAt } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      },
      include: sessionInclude,
    });

    return serializeSession(updated);
  }

  async deleteSession(userId: string, sessionId: string): Promise<void> {
    const result = await prisma.workoutSession.deleteMany({
      where: { id: sessionId, userId },
    });

    if (result.count === 0) {
      throw new HttpError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session was not found');
    }
  }

  async addExerciseToSession(
    userId: string,
    sessionId: string,
    input: AddWorkoutExerciseInput
  ): Promise<WorkoutSessionSummary> {
    const [session, exercise] = await Promise.all([
      prisma.workoutSession.findFirst({
        where: { id: sessionId, userId },
        include: { exercises: { select: { order: true } } },
      }),
      prisma.exercise.findUnique({ where: { id: input.exerciseId } }),
    ]);

    if (!session) {
      throw new HttpError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session was not found');
    }
    if (!exercise) {
      throw new HttpError(404, 'EXERCISE_NOT_FOUND', 'Exercise was not found');
    }

    const maxOrder = session.exercises.reduce((max, item) => Math.max(max, item.order), -1);
    const order = input.order ?? maxOrder + 1;

    await prisma.workoutExercise.create({
      data: {
        sessionId,
        exerciseId: input.exerciseId,
        order,
        notes: input.notes?.trim() || null,
      },
    });

    return this.getSession(userId, sessionId);
  }

  async reorderSessionExercises(
    userId: string,
    sessionId: string,
    orderedIds: string[]
  ): Promise<WorkoutSessionSummary> {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
      include: { exercises: { select: { id: true } } },
    });

    if (!session) {
      throw new HttpError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session was not found');
    }

    const existingIds = new Set(session.exercises.map((item) => item.id));
    const uniqueInputIds = new Set(orderedIds);
    if (
      orderedIds.length !== existingIds.size ||
      uniqueInputIds.size !== existingIds.size ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new HttpError(
        400,
        'INVALID_EXERCISE_ORDER',
        'orderedIds must contain every exercise in the session exactly once'
      );
    }

    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.workoutExercise.update({
          where: { id },
          data: { order: index },
        })
      )
    );

    return this.getSession(userId, sessionId);
  }

  async removeExerciseFromSession(
    userId: string,
    sessionId: string,
    workoutExerciseId: string
  ): Promise<WorkoutSessionSummary> {
    await prisma.$transaction(async (tx) => {
      const target = await tx.workoutExercise.findFirst({
        where: {
          id: workoutExerciseId,
          sessionId,
          session: { userId },
        },
        select: { id: true },
      });

      if (!target) {
        throw new HttpError(
          404,
          'WORKOUT_EXERCISE_NOT_FOUND',
          'Workout exercise was not found'
        );
      }

      await tx.workoutExercise.delete({ where: { id: workoutExerciseId } });
      await this.recalculateSessionVolume(tx, sessionId);
    });

    return this.getSession(userId, sessionId);
  }

  async addSet(
    userId: string,
    sessionId: string,
    workoutExerciseId: string,
    input: CreateWorkoutSetInput
  ): Promise<WorkoutSessionSummary> {
    await prisma.$transaction(async (tx) => {
      const workoutExercise = await tx.workoutExercise.findFirst({
        where: {
          id: workoutExerciseId,
          sessionId,
          session: { userId },
        },
        include: { sets: { select: { setNumber: true } } },
      });

      if (!workoutExercise) {
        throw new HttpError(
          404,
          'WORKOUT_EXERCISE_NOT_FOUND',
          'Workout exercise was not found'
        );
      }

      const maxSetNumber = workoutExercise.sets.reduce(
        (max, set) => Math.max(max, set.setNumber),
        0
      );
      const completed = input.completed ?? false;

      await tx.workoutSet.create({
        data: {
          workoutExerciseId,
          setNumber: input.setNumber ?? maxSetNumber + 1,
          weightKg: input.weightKg ?? null,
          reps: input.reps ?? null,
          rpe: input.rpe ?? null,
          durationSeconds: input.durationSeconds ?? null,
          distanceMeters: input.distanceMeters ?? null,
          completed,
          completedAt: completed ? new Date() : null,
        },
      });

      await this.recalculateSessionVolume(tx, sessionId);
    });

    return this.getSession(userId, sessionId);
  }

  async updateSet(
    userId: string,
    sessionId: string,
    workoutExerciseId: string,
    setId: string,
    input: UpdateWorkoutSetInput
  ): Promise<WorkoutSessionSummary> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.workoutSet.findFirst({
        where: {
          id: setId,
          workoutExerciseId,
          workoutExercise: {
            sessionId,
            session: { userId },
          },
        },
      });

      if (!existing) {
        throw new HttpError(404, 'WORKOUT_SET_NOT_FOUND', 'Workout set was not found');
      }

      const nextCompleted = input.completed ?? existing.completed;
      const nextCompletedAt =
        input.completed === undefined
          ? existing.completedAt
          : input.completed
            ? existing.completedAt ?? new Date()
            : null;

      await tx.workoutSet.update({
        where: { id: setId },
        data: {
          ...(input.setNumber !== undefined ? { setNumber: input.setNumber } : {}),
          ...(input.weightKg !== undefined ? { weightKg: input.weightKg } : {}),
          ...(input.reps !== undefined ? { reps: input.reps } : {}),
          ...(input.rpe !== undefined ? { rpe: input.rpe } : {}),
          ...(input.durationSeconds !== undefined
            ? { durationSeconds: input.durationSeconds }
            : {}),
          ...(input.distanceMeters !== undefined
            ? { distanceMeters: input.distanceMeters }
            : {}),
          completed: nextCompleted,
          completedAt: nextCompletedAt,
        },
      });

      await this.recalculateSessionVolume(tx, sessionId);
    });

    return this.getSession(userId, sessionId);
  }

  async deleteSet(
    userId: string,
    sessionId: string,
    workoutExerciseId: string,
    setId: string
  ): Promise<WorkoutSessionSummary> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.workoutSet.findFirst({
        where: {
          id: setId,
          workoutExerciseId,
          workoutExercise: {
            sessionId,
            session: { userId },
          },
        },
        select: { id: true },
      });

      if (!existing) {
        throw new HttpError(404, 'WORKOUT_SET_NOT_FOUND', 'Workout set was not found');
      }

      await tx.workoutSet.delete({ where: { id: setId } });
      await this.recalculateSessionVolume(tx, sessionId);
    });

    return this.getSession(userId, sessionId);
  }
}

export const workoutService = new WorkoutService();
