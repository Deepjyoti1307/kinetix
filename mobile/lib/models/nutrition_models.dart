class MacroNutrients {
  const MacroNutrients({
    required this.calories,
    required this.protein,
    required this.carbs,
    required this.fat,
    this.fiber,
  });

  final double calories;
  final double protein;
  final double carbs;
  final double fat;
  final double? fiber;

  factory MacroNutrients.fromJson(Map<String, dynamic> json) => MacroNutrients(
        calories: (json['calories'] as num?)?.toDouble() ?? 0,
        protein: (json['protein'] as num?)?.toDouble() ?? 0,
        carbs: (json['carbs'] as num?)?.toDouble() ?? 0,
        fat: (json['fat'] as num?)?.toDouble() ?? 0,
        fiber: (json['fiber'] as num?)?.toDouble(),
      );
}

class FoodItemSummary {
  const FoodItemSummary({
    required this.id,
    required this.name,
    this.brand,
    required this.servingSize,
    required this.servingUnit,
    required this.calories,
    required this.protein,
    required this.carbs,
    required this.fat,
    this.fiber,
    this.isCustom = false,
  });

  final String id;
  final String name;
  final String? brand;
  final double servingSize;
  final String servingUnit;
  final double calories;
  final double protein;
  final double carbs;
  final double fat;
  final double? fiber;
  final bool isCustom;

  factory FoodItemSummary.fromJson(Map<String, dynamic> json) =>
      FoodItemSummary(
        id: json['id'] as String,
        name: json['name'] as String,
        brand: json['brand'] as String?,
        servingSize: (json['servingSize'] as num?)?.toDouble() ?? 1,
        servingUnit: json['servingUnit'] as String? ?? 'serving',
        calories: (json['calories'] as num?)?.toDouble() ?? 0,
        protein: (json['protein'] as num?)?.toDouble() ?? 0,
        carbs: (json['carbs'] as num?)?.toDouble() ?? 0,
        fat: (json['fat'] as num?)?.toDouble() ?? 0,
        fiber: (json['fiber'] as num?)?.toDouble(),
        isCustom: json['isCustom'] as bool? ?? false,
      );
}

class MealItemEntry {
  const MealItemEntry({
    required this.id,
    required this.mealId,
    this.foodId,
    this.customFoodId,
    required this.name,
    required this.servingQuantity,
    required this.servingUnit,
    required this.calories,
    required this.protein,
    required this.carbs,
    required this.fat,
    this.fiber,
  });

  final String id;
  final String mealId;
  final String? foodId;
  final String? customFoodId;
  final String name;
  final double servingQuantity;
  final String servingUnit;
  final double calories;
  final double protein;
  final double carbs;
  final double fat;
  final double? fiber;

  factory MealItemEntry.fromJson(Map<String, dynamic> json) => MealItemEntry(
        id: json['id'] as String,
        mealId: json['mealId'] as String,
        foodId: json['foodId'] as String?,
        customFoodId: json['customFoodId'] as String?,
        name: json['name'] as String,
        servingQuantity: (json['servingQuantity'] as num).toDouble(),
        servingUnit: json['servingUnit'] as String,
        calories: (json['calories'] as num).toDouble(),
        protein: (json['protein'] as num).toDouble(),
        carbs: (json['carbs'] as num).toDouble(),
        fat: (json['fat'] as num).toDouble(),
        fiber: (json['fiber'] as num?)?.toDouble(),
      );
}

class MealSummary {
  const MealSummary({
    required this.id,
    required this.date,
    required this.category,
    required this.items,
    required this.totalMacros,
    this.targetCalories,
  });

  final String id;
  final String date;
  final String category;
  final List<MealItemEntry> items;
  final MacroNutrients totalMacros;
  final int? targetCalories;

  factory MealSummary.fromJson(Map<String, dynamic> json) => MealSummary(
        id: json['id'] as String,
        date: json['date'] as String,
        category: json['category'] as String,
        items: (json['items'] as List<dynamic>? ?? [])
            .map((e) => MealItemEntry.fromJson(e as Map<String, dynamic>))
            .toList(),
        totalMacros: MacroNutrients.fromJson(
          json['totalMacros'] as Map<String, dynamic>,
        ),
        targetCalories: (json['targetCalories'] as num?)?.toInt(),
      );
}

class DayNutritionSummary {
  const DayNutritionSummary({
    required this.date,
    required this.targetCalories,
    required this.targetMacros,
    required this.consumedMacros,
    required this.remainingCalories,
    required this.remainingMacros,
    required this.meals,
    this.activeDietPlanName,
  });

  final String date;
  final int targetCalories;
  final MacroNutrients targetMacros;
  final MacroNutrients consumedMacros;
  final double remainingCalories;
  final MacroNutrients remainingMacros;
  final List<MealSummary> meals;
  final String? activeDietPlanName;

  factory DayNutritionSummary.fromJson(Map<String, dynamic> json) =>
      DayNutritionSummary(
        date: json['date'] as String,
        targetCalories: (json['targetCalories'] as num).toInt(),
        targetMacros: MacroNutrients.fromJson(
          json['targetMacros'] as Map<String, dynamic>,
        ),
        consumedMacros: MacroNutrients.fromJson(
          json['consumedMacros'] as Map<String, dynamic>,
        ),
        remainingCalories: (json['remainingCalories'] as num).toDouble(),
        remainingMacros: MacroNutrients.fromJson(
          json['remainingMacros'] as Map<String, dynamic>,
        ),
        meals: (json['meals'] as List<dynamic>? ?? [])
            .map((e) => MealSummary.fromJson(e as Map<String, dynamic>))
            .toList(),
        activeDietPlanName: json['activeDietPlanName'] as String?,
      );
}

class FoodScanCandidate {
  const FoodScanCandidate({
    required this.name,
    required this.servingQuantity,
    required this.servingUnit,
    required this.calories,
    required this.protein,
    required this.carbs,
    required this.fat,
    required this.confidence,
    this.fiber,
    this.uncertaintyNotes,
  });

  final String name;
  final double servingQuantity;
  final String servingUnit;
  final double calories;
  final double protein;
  final double carbs;
  final double fat;
  final double? fiber;
  final double confidence;
  final String? uncertaintyNotes;

  factory FoodScanCandidate.fromJson(Map<String, dynamic> json) =>
      FoodScanCandidate(
        name: json['name'] as String,
        servingQuantity: (json['servingQuantity'] as num).toDouble(),
        servingUnit: json['servingUnit'] as String,
        calories: (json['calories'] as num).toDouble(),
        protein: (json['protein'] as num).toDouble(),
        carbs: (json['carbs'] as num).toDouble(),
        fat: (json['fat'] as num).toDouble(),
        fiber: (json['fiber'] as num?)?.toDouble(),
        confidence: (json['confidence'] as num?)?.toDouble() ?? 0.5,
        uncertaintyNotes: json['uncertaintyNotes'] as String?,
      );

  Map<String, dynamic> toConfirmJson() => {
        'name': name,
        'servingQuantity': servingQuantity,
        'servingUnit': servingUnit,
        'calories': calories,
        'protein': protein,
        'carbs': carbs,
        'fat': fat,
        if (fiber != null) 'fiber': fiber,
      };
}

class FoodScanSummary {
  const FoodScanSummary({
    required this.id,
    required this.status,
    required this.candidates,
    required this.warnings,
    required this.manualFallbackAvailable,
    required this.createdAt,
    this.mealId,
    this.provider,
    this.model,
    this.signedUrl,
  });

  final String id;
  final String status;
  final List<FoodScanCandidate> candidates;
  final List<String> warnings;
  final bool manualFallbackAvailable;
  final String createdAt;
  final String? mealId;
  final String? provider;
  final String? model;
  final String? signedUrl;

  factory FoodScanSummary.fromJson(Map<String, dynamic> json) =>
      FoodScanSummary(
        id: json['id'] as String,
        status: json['status'] as String,
        candidates: (json['candidates'] as List<dynamic>? ?? [])
            .map((e) => FoodScanCandidate.fromJson(e as Map<String, dynamic>))
            .toList(),
        warnings: (json['warnings'] as List<dynamic>? ?? [])
            .map((e) => e as String)
            .toList(),
        manualFallbackAvailable:
            json['manualFallbackAvailable'] as bool? ?? true,
        createdAt: json['createdAt'] as String,
        mealId: json['mealId'] as String?,
        provider: json['provider'] as String?,
        model: json['model'] as String?,
        signedUrl: json['signedUrl'] as String?,
      );
}

class DietPlanSummary {
  const DietPlanSummary({
    this.id,
    required this.name,
    this.description,
    required this.active,
    required this.meals,
  });

  final String? id;
  final String name;
  final String? description;
  final bool active;
  final List<Map<String, dynamic>> meals;

  factory DietPlanSummary.fromJson(Map<String, dynamic> json) =>
      DietPlanSummary(
        id: json['id'] as String?,
        name: json['name'] as String,
        description: json['description'] as String?,
        active: json['active'] as bool? ?? false,
        meals: (json['meals'] as List<dynamic>? ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList(),
      );
}
