import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { authService } from '../src/services/auth.service.js';
import { workoutService } from '../src/services/workout.service.js';
import { workoutPlanService } from '../src/services/workoutPlan.service.js';

const now = new Date();
const ownerId = 'phase3-owner-id';
const validSession = {
  id: 'phase3-session-id',
  userId: ownerId,
  tokenHash: 'phase3-token-hash',
  userAgent: null,
  ipAddress: null,
  expiresAt: new Date(Date.now() + 60_000),
  createdAt: now,
  user: {
    id: ownerId,
    email: 'owner@kinetix.local',
    name: 'Owner',
    role: 'OWNER',
    createdAt: now,
    updatedAt: now,
    profile: null,
    passkeys: [],
    pinCredential: { id: 'pin-id', updatedAt: now },
  },
} satisfies NonNullable<Awaited<ReturnType<typeof authService.validateSession>>>;

function authenticate() {
  vi.spyOn(authService, 'validateSession').mockResolvedValue(validSession);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 3 workout routes & authorization', () => {
  it('requires authentication on exercises, workout plans, and workouts', async () => {
    const app = createApp();
    const [exercises, plans, workouts] = await Promise.all([
      request(app).get('/api/v1/exercises'),
      request(app).get('/api/v1/workout-plans'),
      request(app).get('/api/v1/workouts'),
    ]);

    expect(exercises.status).toBe(401);
    expect(plans.status).toBe(401);
    expect(workouts.status).toBe(401);
  });

  it('rejects invalid exercise creation payloads with 400', async () => {
    authenticate();
    const createCustomExercise = vi.spyOn(workoutService, 'createCustomExercise');

    const response = await request(createApp())
      .post('/api/v1/exercises')
      .set('Authorization', 'Bearer phase3-token')
      .send({
        name: 'A',
        muscleGroup: 'INVALID_GROUP',
        equipment: 'BARBELL',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(createCustomExercise).not.toHaveBeenCalled();
  });

  it('rejects negative set weight or reps with 400', async () => {
    authenticate();
    const addSet = vi.spyOn(workoutService, 'addSet');

    const response = await request(createApp())
      .post('/api/v1/workouts/session-1/exercises/we-1/sets')
      .set('Authorization', 'Bearer phase3-token')
      .send({
        weightKg: -10,
        reps: 8,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(addSet).not.toHaveBeenCalled();
  });

  it('returns 404 when accessing another user’s workout session or plan', async () => {
    vi.spyOn(prisma.workoutSession, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.workoutPlan, 'findFirst').mockResolvedValue(null);

    await expect(workoutService.getSession(ownerId, 'other-session')).rejects.toMatchObject({
      statusCode: 404,
      code: 'WORKOUT_SESSION_NOT_FOUND',
    });

    await expect(workoutPlanService.getPlan(ownerId, 'other-plan')).rejects.toMatchObject({
      statusCode: 404,
      code: 'WORKOUT_PLAN_NOT_FOUND',
    });
  });

  it('rejects completing a session earlier than its start timestamp', async () => {
    vi.spyOn(prisma.workoutSession, 'findFirst').mockResolvedValue({
      id: 'session-1',
      userId: ownerId,
      title: 'Push Day',
      startedAt: new Date('2026-12-04T10:00:00.000Z'),
      completedAt: null,
      totalVolumeKg: 0,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      workoutService.updateSession(ownerId, 'session-1', {
        completedAt: '2026-12-04T09:00:00.000Z',
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_SESSION_DATES',
    });
  });

  it('recalculates session totalVolumeKg from completed sets when adding a set', async () => {
    const workoutExerciseFindFirst = vi.fn().mockResolvedValue({
      id: 'we-1',
      sessionId: 'session-1',
      exerciseId: 'ex-1',
      order: 0,
      notes: null,
      sets: [{ setNumber: 1 }],
    });
    const workoutSetCreate = vi.fn().mockResolvedValue({ id: 'set-2' });
    const workoutSetFindMany = vi.fn().mockResolvedValue([
      { weightKg: 80, reps: 8 },
      { weightKg: 85, reps: 6 },
    ]);
    const workoutSessionUpdate = vi.fn().mockResolvedValue({ id: 'session-1' });

    vi.spyOn(prisma, '$transaction').mockImplementation((async (
      callback: (tx: Prisma.TransactionClient) => Promise<unknown>
    ) => {
      return callback({
        workoutExercise: { findFirst: workoutExerciseFindFirst },
        workoutSet: { create: workoutSetCreate, findMany: workoutSetFindMany },
        workoutSession: { update: workoutSessionUpdate },
      } as unknown as Prisma.TransactionClient);
    }) as never);

    vi.spyOn(prisma.workoutSession, 'findFirst').mockResolvedValue({
      id: 'session-1',
      userId: ownerId,
      title: 'Push Day',
      startedAt: new Date('2026-12-04T10:00:00.000Z'),
      completedAt: null,
      totalVolumeKg: 1150,
      notes: null,
      createdAt: now,
      updatedAt: now,
      exercises: [
        {
          id: 'we-1',
          sessionId: 'session-1',
          exerciseId: 'ex-1',
          order: 0,
          notes: null,
          exercise: {
            id: 'ex-1',
            name: 'Bench Press',
            muscleGroup: 'CHEST',
            equipment: 'BARBELL',
            movementPattern: null,
            instructions: null,
            isCustom: false,
            createdAt: now,
          },
          sets: [
            {
              id: 'set-1',
              workoutExerciseId: 'we-1',
              setNumber: 1,
              weightKg: 80,
              reps: 8,
              rpe: 8,
              durationSeconds: null,
              distanceMeters: null,
              completed: true,
              completedAt: now,
            },
            {
              id: 'set-2',
              workoutExerciseId: 'we-1',
              setNumber: 2,
              weightKg: 85,
              reps: 6,
              rpe: 9,
              durationSeconds: null,
              distanceMeters: null,
              completed: true,
              completedAt: now,
            },
          ],
        },
      ],
    } as never);

    const session = await workoutService.addSet(ownerId, 'session-1', 'we-1', {
      weightKg: 85,
      reps: 6,
      rpe: 9,
      completed: true,
    });

    expect(workoutSetCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workoutExerciseId: 'we-1',
          setNumber: 2,
          weightKg: 85,
          reps: 6,
          completed: true,
        }),
      })
    );
    expect(workoutSessionUpdate).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: { totalVolumeKg: 1150 },
    });
    expect(session.totalVolumeKg).toBe(1150);
    expect(session.exercises[0].sets).toHaveLength(2);
  });

  it('activates a workout plan transactionally while deactivating other plans', async () => {
    vi.spyOn(prisma.workoutPlan, 'findFirst').mockResolvedValue({
      id: 'plan-2',
      userId: ownerId,
      name: 'Upper/Lower',
      description: null,
      sourcePdfFilename: null,
      active: false,
      createdAt: now,
      updatedAt: now,
    });

    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const update = vi.fn().mockResolvedValue({
      id: 'plan-2',
      userId: ownerId,
      name: 'Upper/Lower',
      description: null,
      sourcePdfFilename: null,
      active: true,
      createdAt: now,
      updatedAt: now,
      routines: [],
    });

    vi.spyOn(prisma, '$transaction').mockImplementation((async (
      callback: (tx: Prisma.TransactionClient) => Promise<unknown>
    ) => {
      return callback({
        workoutPlan: { updateMany, update },
      } as unknown as Prisma.TransactionClient);
    }) as never);

    const activated = await workoutPlanService.activatePlan(ownerId, 'plan-2');

    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: ownerId, active: true },
      data: { active: false },
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'plan-2' },
        data: { active: true },
      })
    );
    expect(activated.active).toBe(true);
  });
});
