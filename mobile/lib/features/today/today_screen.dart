import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/providers.dart';
import '../../models/nutrition_models.dart';
import '../../models/progress_models.dart';
import '../../models/workout_models.dart';
import '../../shared/widgets/async_state_view.dart';
import '../../theme/kinetix_theme.dart';

final todaySummaryProvider = FutureProvider.autoDispose<DayNutritionSummary>(
  (ref) => ref.watch(apiClientProvider).get<DayNutritionSummary>(
        '/meals/today',
        decoder: (json) =>
            DayNutritionSummary.fromJson(json as Map<String, dynamic>),
      ),
);

final latestWeightProvider = FutureProvider.autoDispose<WeightProgressSummary>(
  (ref) => ref.watch(apiClientProvider).get<WeightProgressSummary>(
        '/progress/weight/trends',
        decoder: (json) =>
            WeightProgressSummary.fromJson(json as Map<String, dynamic>),
      ),
);

final recentWorkoutProvider =
    FutureProvider.autoDispose<List<WorkoutSessionSummary>>(
  (ref) => ref.watch(apiClientProvider).get<List<WorkoutSessionSummary>>(
        '/workouts?limit=3',
        decoder: (json) {
          final map = json as Map<String, dynamic>;
          return (map['sessions'] as List<dynamic>? ?? [])
              .map(
                (e) =>
                    WorkoutSessionSummary.fromJson(e as Map<String, dynamic>),
              )
              .toList();
        },
      ),
);

class TodayScreen extends ConsumerWidget {
  const TodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final nutritionAsync = ref.watch(todaySummaryProvider);
    final weightAsync = ref.watch(latestWeightProvider);
    final workoutsAsync = ref.watch(recentWorkoutProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Today'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              ref.invalidate(todaySummaryProvider);
              ref.invalidate(latestWeightProvider);
              ref.invalidate(recentWorkoutProvider);
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(todaySummaryProvider);
          ref.invalidate(latestWeightProvider);
          ref.invalidate(recentWorkoutProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            nutritionAsync.when(
              loading: () => const Card(
                child: Padding(
                  padding: EdgeInsets.all(32),
                  child: Center(child: CircularProgressIndicator()),
                ),
              ),
              error: (err, _) => AsyncErrorBanner(
                message: err.toString(),
                onRetry: () => ref.invalidate(todaySummaryProvider),
              ),
              data: (summary) => _CalorieMacroCard(summary: summary),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _QuickStatCard(
                    title: 'Weight',
                    value: weightAsync.maybeWhen(
                      data: (w) => w.latestWeightKg != null
                          ? '${w.latestWeightKg!.toStringAsFixed(1)} kg'
                          : 'No entries',
                      orElse: () => '—',
                    ),
                    subtitle: weightAsync.maybeWhen(
                      data: (w) => w.targetWeightKg != null
                          ? 'Target ${w.targetWeightKg!.toStringAsFixed(1)} kg'
                          : 'Tap to log weight',
                      orElse: () => 'Loading...',
                    ),
                    icon: Icons.monitor_weight_outlined,
                    onTap: () => context.go('/progress'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _QuickStatCard(
                    title: 'Workouts',
                    value: workoutsAsync.maybeWhen(
                      data: (list) => list.isNotEmpty
                          ? '${list.first.totalVolumeKg.toStringAsFixed(0)} kg'
                          : 'Ready',
                      orElse: () => '—',
                    ),
                    subtitle: workoutsAsync.maybeWhen(
                      data: (list) => list.isNotEmpty
                          ? list.first.title
                          : 'Start a session',
                      orElse: () => 'Loading...',
                    ),
                    icon: Icons.fitness_center_rounded,
                    onTap: () => context.go('/workouts'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Card(
              child: ListTile(
                leading: const Icon(
                  Icons.camera_alt_outlined,
                  color: KinetixColors.accent,
                ),
                title: const Text('Log a Meal or Food Scan'),
                subtitle: const Text(
                  'Search foods, estimate macros, or scan a meal photo',
                ),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => context.go('/nutrition'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CalorieMacroCard extends StatelessWidget {
  const _CalorieMacroCard({required this.summary});

  final DayNutritionSummary summary;

  @override
  Widget build(BuildContext context) {
    final consumed = summary.consumedMacros.calories;
    final target = summary.targetCalories.toDouble();
    final progress = target > 0 ? (consumed / target).clamp(0.0, 1.0) : 0.0;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Daily Nutrition',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                ),
                Text(
                  summary.date,
                  style: const TextStyle(
                    color: KinetixColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                SizedBox(
                  height: 88,
                  width: 88,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      CircularProgressIndicator(
                        value: progress,
                        strokeWidth: 8,
                        backgroundColor: KinetixColors.border,
                        color: KinetixColors.primary,
                      ),
                      Center(
                        child: Text(
                          '${consumed.toStringAsFixed(0)}\nkcal',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 20),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${summary.remainingCalories.toStringAsFixed(0)} kcal remaining',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 8),
                      _MacroBar(
                        label: 'Protein',
                        value: summary.consumedMacros.protein,
                        target: summary.targetMacros.protein,
                        color: KinetixColors.success,
                      ),
                      _MacroBar(
                        label: 'Carbs',
                        value: summary.consumedMacros.carbs,
                        target: summary.targetMacros.carbs,
                        color: KinetixColors.warning,
                      ),
                      _MacroBar(
                        label: 'Fat',
                        value: summary.consumedMacros.fat,
                        target: summary.targetMacros.fat,
                        color: KinetixColors.accent,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _MacroBar extends StatelessWidget {
  const _MacroBar({
    required this.label,
    required this.value,
    required this.target,
    required this.color,
  });

  final String label;
  final double value;
  final double target;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final ratio = target > 0 ? (value / target).clamp(0.0, 1.0) : 0.0;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: const TextStyle(fontSize: 12)),
              Text(
                '${value.toStringAsFixed(0)} / ${target.toStringAsFixed(0)}g',
                style: const TextStyle(
                  fontSize: 12,
                  color: KinetixColors.textSecondary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 3),
          LinearProgressIndicator(
            value: ratio,
            minHeight: 5,
            backgroundColor: KinetixColors.border,
            color: color,
            borderRadius: BorderRadius.circular(4),
          ),
        ],
      ),
    );
  }
}

class _QuickStatCard extends StatelessWidget {
  const _QuickStatCard({
    required this.title,
    required this.value,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  final String title;
  final String value;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: KinetixColors.primary),
              const SizedBox(height: 10),
              Text(
                title,
                style: const TextStyle(
                  color: KinetixColors.textSecondary,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: KinetixColors.textSecondary,
                  fontSize: 12,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
