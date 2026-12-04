import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_mobile/models/nutrition_models.dart';
import 'package:kinetix_mobile/models/progress_models.dart';
import 'package:kinetix_mobile/models/workout_models.dart';

void main() {
  test('parses DayNutritionSummary and FoodScanSummary from API JSON', () {
    final day = DayNutritionSummary.fromJson({
      'date': '2026-12-04',
      'targetCalories': 2400,
      'targetMacros': {'calories': 2400, 'protein': 160, 'carbs': 240, 'fat': 65},
      'consumedMacros': {'calories': 500, 'protein': 40, 'carbs': 50, 'fat': 15},
      'remainingCalories': 1900,
      'remainingMacros': {'calories': 1900, 'protein': 120, 'carbs': 190, 'fat': 50},
      'meals': [],
    });

    expect(day.targetCalories, 2400);
    expect(day.remainingCalories, 1900);

    final scan = FoodScanSummary.fromJson({
      'id': 'scan-1',
      'status': 'REVIEW_REQUIRED',
      'candidates': [
        {
          'name': 'Chicken Bowl',
          'servingQuantity': 1,
          'servingUnit': 'bowl',
          'calories': 450,
          'protein': 35,
          'carbs': 45,
          'fat': 12,
          'confidence': 0.72,
        }
      ],
      'warnings': ['Verify portion size'],
      'manualFallbackAvailable': true,
      'createdAt': '2026-12-04T10:00:00Z',
    });

    expect(scan.status, 'REVIEW_REQUIRED');
    expect(scan.candidates.first.name, 'Chicken Bowl');
  });

  test('parses WorkoutSessionSummary and WeightProgressSummary', () {
    final session = WorkoutSessionSummary.fromJson({
      'id': 'sess-1',
      'title': 'Push Day',
      'startedAt': '2026-12-04T09:00:00Z',
      'totalVolumeKg': 1200,
      'exercises': [],
    });
    expect(session.totalVolumeKg, 1200);

    final progress = WeightProgressSummary.fromJson({
      'entries': [],
      'trends': [
        {'date': '2026-12-04', 'actualKg': 78.5, 'movingAverageKg': 78.8}
      ],
      'latestWeightKg': 78.5,
      'targetWeightKg': 75.0,
    });
    expect(progress.latestWeightKg, 78.5);
    expect(progress.trends.first.movingAverageKg, 78.8);
  });
}
