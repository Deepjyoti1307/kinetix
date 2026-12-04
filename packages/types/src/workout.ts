export type MuscleGroup =
  | 'CHEST'
  | 'BACK'
  | 'LEGS'
  | 'SHOULDERS'
  | 'ARMS'
  | 'CORE'
  | 'FULL_BODY';

export type EquipmentType =
  | 'BARBELL'
  | 'DUMBBELL'
  | 'CABLE'
  | 'MACHINE'
  | 'BODYWEIGHT'
  | 'BAND'
  | 'OTHER';

export interface ExerciseSummary {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  movementPattern?: string;
  instructions?: string;
  isCustom?: boolean;
}

export interface CreateExerciseInput {
  name: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  movementPattern?: string;
  instructions?: string;
}

export interface ExerciseListQuery {
  q?: string;
  muscleGroup?: MuscleGroup;
  equipment?: EquipmentType;
  limit?: number;
}

export interface WorkoutSetEntry {
  id: string;
  setNumber: number;
  weightKg?: number;
  reps?: number;
  rpe?: number;
  durationSeconds?: number;
  distanceMeters?: number;
  completed: boolean;
  completedAt?: string;
}

export interface WorkoutExerciseEntry {
  id: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  order: number;
  notes?: string;
  sets: WorkoutSetEntry[];
}

export interface WorkoutSessionSummary {
  id: string;
  title: string;
  startedAt: string;
  completedAt?: string;
  notes?: string;
  totalVolumeKg: number;
  exercises: WorkoutExerciseEntry[];
}

export interface WorkoutPlanRoutine {
  dayName: string;
  routineName: string;
  notes?: string;
  targetExercises: {
    name: string;
    targetSets: number;
    targetReps: string;
    targetRpe?: number;
    notes?: string;
  }[];
}

export interface WorkoutPlanStructure {
  name: string;
  description?: string;
  sourcePdfFilename?: string;
  routines: WorkoutPlanRoutine[];
}

export interface WorkoutPlanExerciseDetail {
  id: string;
  name: string;
  targetSets: number;
  targetReps: string;
  targetRpe?: number;
  notes?: string;
}

export interface WorkoutPlanRoutineDetail {
  id: string;
  dayName: string;
  routineName: string;
  notes?: string;
  exercises: WorkoutPlanExerciseDetail[];
}

export interface WorkoutPlanSummary {
  id: string;
  name: string;
  description?: string;
  sourcePdfFilename?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  routines: WorkoutPlanRoutineDetail[];
}

export interface CreateWorkoutSessionInput {
  title: string;
  startedAt?: string;
  notes?: string;
  routineId?: string;
}

export interface UpdateWorkoutSessionInput {
  title?: string;
  startedAt?: string;
  completedAt?: string | null;
  notes?: string | null;
}

export interface AddWorkoutExerciseInput {
  exerciseId: string;
  order?: number;
  notes?: string;
}

export interface ReorderWorkoutExercisesInput {
  orderedIds: string[];
}

export interface CreateWorkoutSetInput {
  setNumber?: number;
  weightKg?: number;
  reps?: number;
  rpe?: number;
  durationSeconds?: number;
  distanceMeters?: number;
  completed?: boolean;
}

export interface UpdateWorkoutSetInput {
  setNumber?: number;
  weightKg?: number | null;
  reps?: number | null;
  rpe?: number | null;
  durationSeconds?: number | null;
  distanceMeters?: number | null;
  completed?: boolean;
}

export interface WorkoutHistoryQuery {
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface WorkoutHistoryResponse {
  sessions: WorkoutSessionSummary[];
  total: number;
  limit: number;
  offset: number;
}
