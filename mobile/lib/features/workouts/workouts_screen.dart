import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/providers.dart';
import '../../models/workout_models.dart';
import '../../shared/widgets/async_state_view.dart';
import '../../theme/kinetix_theme.dart';

class WorkoutsScreen extends ConsumerStatefulWidget {
  const WorkoutsScreen({super.key});

  @override
  ConsumerState<WorkoutsScreen> createState() => _WorkoutsScreenState();
}

class _WorkoutsScreenState extends ConsumerState<WorkoutsScreen> {
  List<WorkoutSessionSummary> _sessions = [];
  WorkoutPlanSummary? _activePlan;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.get<List<WorkoutSessionSummary>>(
          '/workouts',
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
        api.get<WorkoutPlanSummary?>(
          '/workout-plans/active',
          decoder: (json) => json != null
              ? WorkoutPlanSummary.fromJson(json as Map<String, dynamic>)
              : null,
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _sessions = results[0] as List<WorkoutSessionSummary>;
        _activePlan = results[1] as WorkoutPlanSummary?;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = err.toString();
        _loading = false;
      });
    }
  }

  Future<void> _startSession() async {
    final titleController = TextEditingController(text: 'Training Session');
    final title = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Start Workout'),
        content: TextField(
          controller: titleController,
          decoration: const InputDecoration(labelText: 'Session title'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, titleController.text.trim()),
            child: const Text('Start'),
          ),
        ],
      ),
    );
    titleController.dispose();
    if (title == null || title.isEmpty) return;

    final created = await ref.read(apiClientProvider).post<WorkoutSessionSummary>(
          '/workouts',
          data: {'title': title},
          decoder: (json) =>
              WorkoutSessionSummary.fromJson(json as Map<String, dynamic>),
        );
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => _WorkoutSessionDetailScreen(sessionId: created.id),
      ),
    );
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Workouts')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _startSession,
        icon: const Icon(Icons.play_arrow_rounded),
        label: const Text('Start Workout'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? AsyncErrorBanner(message: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_activePlan != null)
                        Card(
                          child: ListTile(
                            leading: const Icon(
                              Icons.calendar_today_rounded,
                              color: KinetixColors.accent,
                            ),
                            title: Text('Active Plan: ${_activePlan!.name}'),
                            subtitle: Text(
                              '${_activePlan!.routines.length} routines configured',
                            ),
                          ),
                        ),
                      const SizedBox(height: 12),
                      if (_sessions.isEmpty)
                        EmptyStateCard(
                          icon: Icons.fitness_center_rounded,
                          title: 'No workout sessions yet',
                          subtitle:
                              'Start a session to log exercises, sets, and total volume.',
                          action: FilledButton(
                            onPressed: _startSession,
                            child: const Text('Start First Workout'),
                          ),
                        )
                      else
                        ..._sessions.map(
                          (session) => Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            child: ListTile(
                              title: Text(session.title),
                              subtitle: Text(
                                '${session.exercises.length} exercises • ${session.totalVolumeKg.toStringAsFixed(0)} kg volume',
                              ),
                              trailing: Icon(
                                session.completedAt != null
                                    ? Icons.check_circle_rounded
                                    : Icons.timelapse_rounded,
                                color: session.completedAt != null
                                    ? KinetixColors.success
                                    : KinetixColors.warning,
                              ),
                              onTap: () async {
                                await Navigator.push(
                                  context,
                                  MaterialPageRoute<void>(
                                    builder: (_) => _WorkoutSessionDetailScreen(
                                      sessionId: session.id,
                                    ),
                                  ),
                                );
                                await _load();
                              },
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
    );
  }
}

class _WorkoutSessionDetailScreen extends ConsumerStatefulWidget {
  const _WorkoutSessionDetailScreen({required this.sessionId});

  final String sessionId;

  @override
  ConsumerState<_WorkoutSessionDetailScreen> createState() =>
      _WorkoutSessionDetailScreenState();
}

class _WorkoutSessionDetailScreenState
    extends ConsumerState<_WorkoutSessionDetailScreen> {
  WorkoutSessionSummary? _session;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final session = await ref.read(apiClientProvider).get<WorkoutSessionSummary>(
          '/workouts/${widget.sessionId}',
          decoder: (json) =>
              WorkoutSessionSummary.fromJson(json as Map<String, dynamic>),
        );
    if (!mounted) return;
    setState(() {
      _session = session;
      _loading = false;
    });
  }

  Future<void> _addExercise() async {
    final exercises = await ref
        .read(apiClientProvider)
        .get<List<ExerciseSummary>>(
          '/exercises?limit=50',
          decoder: (json) => (json as List<dynamic>)
              .map((e) => ExerciseSummary.fromJson(e as Map<String, dynamic>))
              .toList(),
        );
    if (!mounted || exercises.isEmpty) return;

    final selected = await showModalBottomSheet<ExerciseSummary>(
      context: context,
      builder: (ctx) => ListView.builder(
        itemCount: exercises.length,
        itemBuilder: (_, i) => ListTile(
          title: Text(exercises[i].name),
          subtitle: Text(
            '${exercises[i].muscleGroup} • ${exercises[i].equipment}',
          ),
          onTap: () => Navigator.pop(ctx, exercises[i]),
        ),
      ),
    );
    if (selected == null) return;

    final updated =
        await ref.read(apiClientProvider).post<WorkoutSessionSummary>(
              '/workouts/${widget.sessionId}/exercises',
              data: {'exerciseId': selected.id},
              decoder: (json) =>
                  WorkoutSessionSummary.fromJson(json as Map<String, dynamic>),
            );
    if (!mounted) return;
    setState(() => _session = updated);
  }

  Future<void> _addSet(String workoutExerciseId) async {
    final weightCtrl = TextEditingController(text: '60');
    final repsCtrl = TextEditingController(text: '10');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Log Set'),
        content: Row(
          children: [
            Expanded(
              child: TextField(
                controller: weightCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Weight (kg)'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: repsCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Reps'),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Save Set'),
          ),
        ],
      ),
    );
    final weight = double.tryParse(weightCtrl.text) ?? 0;
    final reps = int.tryParse(repsCtrl.text) ?? 0;
    weightCtrl.dispose();
    repsCtrl.dispose();
    if (confirmed != true) return;

    final updated =
        await ref.read(apiClientProvider).post<WorkoutSessionSummary>(
              '/workouts/${widget.sessionId}/exercises/$workoutExerciseId/sets',
              data: {
                'weightKg': weight,
                'reps': reps,
                'completed': true,
              },
              decoder: (json) =>
                  WorkoutSessionSummary.fromJson(json as Map<String, dynamic>),
            );
    if (!mounted) return;
    setState(() => _session = updated);
  }

  Future<void> _completeSession() async {
    final updated =
        await ref.read(apiClientProvider).patch<WorkoutSessionSummary>(
              '/workouts/${widget.sessionId}',
              data: {'completedAt': DateTime.now().toUtc().toIso8601String()},
              decoder: (json) =>
                  WorkoutSessionSummary.fromJson(json as Map<String, dynamic>),
            );
    if (!mounted) return;
    setState(() => _session = updated);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_session?.title ?? 'Workout'),
        actions: [
          if (_session != null && _session!.completedAt == null)
            TextButton(
              onPressed: _completeSession,
              child: const Text('Finish'),
            ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addExercise,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Add Exercise'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Card(
                  child: ListTile(
                    title: const Text('Total Volume'),
                    trailing: Text(
                      '${_session!.totalVolumeKg.toStringAsFixed(1)} kg',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                ..._session!.exercises.map(
                  (ex) => Card(
                    margin: const EdgeInsets.only(bottom: 12),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                ex.exerciseName,
                                style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 15,
                                ),
                              ),
                              TextButton.icon(
                                onPressed: () => _addSet(ex.id),
                                icon: const Icon(Icons.add_rounded, size: 18),
                                label: const Text('Set'),
                              ),
                            ],
                          ),
                          ...ex.sets.map(
                            (set) => Padding(
                              padding: const EdgeInsets.symmetric(vertical: 4),
                              child: Text(
                                'Set ${set.setNumber}: ${set.weightKg ?? 0} kg × ${set.reps ?? 0} reps',
                                style: const TextStyle(
                                  color: KinetixColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
