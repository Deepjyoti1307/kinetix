class UserProfile {
  const UserProfile({
    required this.id,
    required this.userId,
    this.birthDate,
    this.gender,
    this.heightCm,
    this.targetWeightKg,
    required this.calorieTarget,
    required this.proteinTarget,
    required this.carbsTarget,
    required this.fatTarget,
    required this.timezone,
    required this.unitSystem,
  });

  final String id;
  final String userId;
  final String? birthDate;
  final String? gender;
  final double? heightCm;
  final double? targetWeightKg;
  final int calorieTarget;
  final int proteinTarget;
  final int carbsTarget;
  final int fatTarget;
  final String timezone;
  final String unitSystem;

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
        id: json['id'] as String,
        userId: json['userId'] as String,
        birthDate: json['birthDate'] as String?,
        gender: json['gender'] as String?,
        heightCm: (json['heightCm'] as num?)?.toDouble(),
        targetWeightKg: (json['targetWeightKg'] as num?)?.toDouble(),
        calorieTarget: (json['calorieTarget'] as num?)?.toInt() ?? 2400,
        proteinTarget: (json['proteinTarget'] as num?)?.toInt() ?? 160,
        carbsTarget: (json['carbsTarget'] as num?)?.toInt() ?? 240,
        fatTarget: (json['fatTarget'] as num?)?.toInt() ?? 65,
        timezone: json['timezone'] as String? ?? 'UTC',
        unitSystem: json['unitSystem'] as String? ?? 'METRIC',
      );
}

class AccountProfileResponse {
  const AccountProfileResponse({
    required this.id,
    required this.email,
    required this.name,
    this.profile,
  });

  final String id;
  final String email;
  final String name;
  final UserProfile? profile;

  factory AccountProfileResponse.fromJson(Map<String, dynamic> json) {
    final user = json['user'] as Map<String, dynamic>;
    return AccountProfileResponse(
      id: user['id'] as String,
      email: user['email'] as String,
      name: user['name'] as String,
      profile: json['profile'] != null
          ? UserProfile.fromJson(json['profile'] as Map<String, dynamic>)
          : null,
    );
  }
}

class UserPreferences {
  const UserPreferences({
    required this.theme,
    required this.hapticFeedback,
    required this.soundEffects,
    required this.notificationsEnabled,
  });

  final String theme;
  final bool hapticFeedback;
  final bool soundEffects;
  final bool notificationsEnabled;

  factory UserPreferences.fromJson(Map<String, dynamic> json) => UserPreferences(
        theme: json['theme'] as String? ?? 'dark',
        hapticFeedback: json['hapticFeedback'] as bool? ?? true,
        soundEffects: json['soundEffects'] as bool? ?? true,
        notificationsEnabled: json['notificationsEnabled'] as bool? ?? false,
      );
}

class GoalItem {
  const GoalItem({
    required this.id,
    required this.type,
    required this.targetValue,
    required this.unit,
    required this.active,
    this.notes,
  });

  final String id;
  final String type;
  final double targetValue;
  final String unit;
  final bool active;
  final String? notes;

  factory GoalItem.fromJson(Map<String, dynamic> json) => GoalItem(
        id: json['id'] as String,
        type: json['type'] as String,
        targetValue: (json['targetValue'] as num).toDouble(),
        unit: json['unit'] as String,
        active: json['active'] as bool? ?? true,
        notes: json['notes'] as String?,
      );
}
