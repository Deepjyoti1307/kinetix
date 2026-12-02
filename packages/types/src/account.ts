export type ProfileGender = 'MALE' | 'FEMALE' | 'OTHER';
export type UnitSystem = 'METRIC' | 'IMPERIAL';

export type GoalType =
  | 'WEIGHT_LOSS'
  | 'WEIGHT_GAIN'
  | 'MAINTENANCE'
  | 'CALORIE_TARGET'
  | 'PROTEIN_TARGET'
  | 'PROTEIN_MINIMUM'
  | 'WORKOUT_FREQUENCY';

export interface ProfileData {
  id: string;
  userId: string;
  birthDate: string | null;
  gender: ProfileGender | null;
  heightCm: number | null;
  targetWeightKg: number | null;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  timezone: string;
  unitSystem: UnitSystem;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferencesData {
  id: string;
  userId: string;
  theme: string;
  hapticFeedback: boolean;
  soundEffects: boolean;
  notificationsEnabled: boolean;
  updatedAt: string;
}

export interface ProfileResponse {
  user: {
    id: string;
    email: string;
    name: string;
    createdAt: string;
  };
  profile: ProfileData | null;
}

export interface UpdateProfileInput {
  name?: string;
  birthDate?: string | null;
  gender?: ProfileGender | null;
  heightCm?: number | null;
  targetWeightKg?: number | null;
  calorieTarget?: number;
  proteinTarget?: number;
  carbsTarget?: number;
  fatTarget?: number;
  timezone?: string;
  unitSystem?: UnitSystem;
}

export interface UpdateUserPreferencesInput {
  theme?: string;
  hapticFeedback?: boolean;
  soundEffects?: boolean;
  notificationsEnabled?: boolean;
}

export interface GoalData {
  id: string;
  userId: string;
  type: GoalType;
  targetValue: number;
  unit: string;
  startDate: string;
  endDate: string | null;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGoalInput {
  type: GoalType;
  targetValue: number;
  unit: string;
  startDate?: string;
  endDate?: string | null;
  active?: boolean;
  notes?: string | null;
}

export type UpdateGoalInput = Partial<CreateGoalInput>;
