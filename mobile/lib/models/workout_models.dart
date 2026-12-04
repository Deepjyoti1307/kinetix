class ExerciseSummary {
  const ExerciseSummary({
    required this.id,
    required this.name,
    required this.muscleGroup,
    required this.equipment,
    this.instructions,
    this.isCustom = false,
  });

  final String id;
  final String name;
  final String muscleGroup;
  final String equipment;
  final String? instructions;
  final bool isCustom;

  factory ExerciseSummary.fromJson(Map<String, dynamic> json) =>
      ExerciseSummary(
        id: json['id'] as String,
        name: json['name'] as String,
        muscleGroup: json['muscleGroup'] as String,
        equipment: json['equipment'] as String,
        instructions: json['instructions'] as String?,
        isCustom: json['isCustom'] as bool? ?? false,
      );
}

class WorkoutSetEntry {
  const WorkoutSetEntry({
    required this.id,
    required this.setNumber,
    this.weightKg,
    this.reps,
    this.rpe,
    this.durationSeconds,
    this.distanceMeters,
    required this.completed,
    this.completedAt,
  });

  final String id;
  final int setNumber;
  final double? weightKg;
  final int? reps;
  final double? rpe;
  final int? durationSeconds;
  final double? distanceMeters;
  final bool completed;
  final String? completedAt;

  factory WorkoutSetEntry.fromJson(Map<String, dynamic> json) =>
      WorkoutSetEntry(
        id: json['id'] as String,
        setNumber: (json['setNumber'] as num).toInt(),
        weightKg: (json['weightKg'] as num?)?.toDouble(),
        reps: (json['reps'] as num?)?.toInt(),
        rpe: (json['rpe'] as num?)?.toDouble(),
        durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
        distanceMeters: (json['distanceMeters'] as num?)?.toDouble(),
        completed: json['completed'] as bool? ?? false,
        completedAt: json['completedAt'] as String?,
      );
}

class WorkoutExerciseEntry {
  const WorkoutExerciseEntry({
    required this.id,
    required this.exerciseId,
    required this.exerciseName,
    required this.muscleGroup,
    required this.order,
    this.notes,
    required this.sets,
  });

  final String id;
  final String exerciseId;
  final String exerciseName;
  final String muscleGroup;
  final int order;
  final String? notes;
  final List<WorkoutExerciseSet> setsAlias = const [];
  final List<WorkoutSetEntry> sets;

  factory WorkoutExerciseEntry.fromJson(Map<String, dynamic> json) =>
      WorkoutExerciseEntry(
        id: json['id'] as String,
        exerciseId: json['exerciseId'] as String,
        exerciseName: json['exerciseName'] as String,
        muscleGroup: json['muscleGroup'] as String,
        order: (json['order'] as num).toInt(),
        notes: json['notes'] as String?,
        sets: (json['sets'] as List<dynamic>? ?? [])
            .map((e) => WorkoutSetEntry.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}

typedef WorkoutExerciseSet = WorkoutSetEntry;

class WorkoutSessionSummary {
  const WorkoutSessionSummary({
    required this.id,
    required this.title,
    required this.startedAt,
    this.completedAt,
    this.notes,
    required this.totalVolumeKg,
    required this.exercises,
  });

  final String id;
  final String title;
  final String startedAt;
  final String? completedAt;
  final String? notes;
  final double totalVolumeKg;
  final List<WorkoutExerciseEntry> exercises;

  factory WorkoutSessionSummary.fromJson(Map<String, dynamic> json) =>
      WorkoutSessionSummary(
        id: json['id'] as String,
        title: json['title'] as String,
        startedAt: json['startedAt'] as String,
        completedAt: json['completedAt'] as String?,
        notes: json['notes'] as String?,
        totalVolumeKg: (json['totalVolumeKg'] as num?)?.toDouble() ?? 0,
        exercises: (json['exercises'] as List<dynamic>? ?? [])
            .map(
              (e) => WorkoutExerciseEntry.fromJson(e as Map<String, dynamic>),
            )
            .toList(),
      );
}

class WorkoutPlanSummary {
  const WorkoutPlanSummary({
    required this.id,
    required this.name,
    this.description,
    required this.active,
    required this.routines,
  });

  final String id;
  final String name;
  final String? description;
  final bool active;
  final List<Map<String, dynamic>> routines;

  factory WorkoutPlanSummary.fromJson(Map<String, dynamic> json) =>
      WorkoutPlanSummary(
        id: json['id'] as String,
        name: json['name'] as String,
        description: json['description'] as String?,
        active: json['active'] as bool? ?? false,
        routines: (json['routines'] as List<dynamic>? ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList(),
      );
}
