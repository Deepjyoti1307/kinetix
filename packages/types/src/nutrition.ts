export type MealCategory = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';

export interface MacroNutrients {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface FoodItemSummary extends MacroNutrients {
  id: string;
  name: string;
  brand?: string;
  servingSize: number;
  servingUnit: string;
  isIndianCuisine?: boolean;
  verified?: boolean;
  isCustom?: boolean;
}

export interface FavoriteFoodEntry extends FoodItemSummary {
  favoriteId: string;
  createdAt: string;
}

export interface RecentFoodEntry extends FoodItemSummary {
  foodId?: string | null;
  customFoodId?: string | null;
  isManual: boolean;
  lastLoggedAt: string;
}

export interface MealItemEntry extends MacroNutrients {
  id: string;
  mealId: string;
  foodId?: string | null;
  customFoodId?: string | null;
  name: string;
  servingQuantity: number;
  servingUnit: string;
  createdAt: string;
}

export interface MealSummary {
  id: string;
  date: string;
  category: MealCategory;
  notes?: string | null;
  items: MealItemEntry[];
  totalMacros: MacroNutrients;
  targetCalories?: number;
}

export interface DayNutritionSummary {
  date: string;
  targetCalories: number;
  targetMacros: MacroNutrients;
  consumedMacros: MacroNutrients;
  remainingCalories: number;
  remainingMacros: MacroNutrients;
  meals: MealSummary[];
  activeDietPlanName?: string | null;
}

export interface FoodEstimateRequest {
  query: string;
}

export interface FoodEstimateResult {
  matchedFood?: FoodItemSummary;
  name: string;
  servingQuantity: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: number;
  assumptions: string[];
}

export interface FoodEstimateResponse {
  query: string;
  estimates: FoodEstimateResult[];
  totalEstimatedMacros: MacroNutrients;
}

export interface CreateMealItemInput {
  date?: string; // YYYY-MM-DD, defaults to today
  category: MealCategory;
  foodId?: string;
  customFoodId?: string;
  name: string;
  servingQuantity: number;
  servingUnit: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
}

export interface UpdateMealItemInput {
  servingQuantity?: number;
  category?: MealCategory;
}

export interface CustomFoodInput extends MacroNutrients {
  name: string;
  servingSize: number;
  servingUnit: string;
}

export type UpdateCustomFoodInput = Partial<CustomFoodInput> & {
  fiber?: number | null;
};

export interface FavoriteFoodInput {
  foodId?: string;
  customFoodId?: string;
}

export interface DietPlanParsedItem {
  name: string;
  estimatedQuantity: number;
  unit: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  notes?: string;
}

export interface DietPlanParsedMeal {
  category: MealCategory;
  items: DietPlanParsedItem[];
  targetCalories?: number;
}

export interface DietPlanStructure {
  id?: string;
  name: string;
  description?: string;
  sourcePdfFilename?: string;
  active: boolean;
  meals: DietPlanParsedMeal[];
  targetDailyCalories?: number;
  targetDailyMacros?: Partial<MacroNutrients>;
}
