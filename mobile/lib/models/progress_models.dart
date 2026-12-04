class WeightEntrySummary {
  const WeightEntrySummary({
    required this.id,
    required this.date,
    required this.weightKg,
    this.notes,
  });

  final String id;
  final String date;
  final double weightKg;
  final String? notes;

  factory WeightEntrySummary.fromJson(Map<String, dynamic> json) =>
      WeightEntrySummary(
        id: json['id'] as String,
        date: json['date'] as String,
        weightKg: (json['weightKg'] as num).toDouble(),
        notes: json['notes'] as String?,
      );
}

class WeightTrendPoint {
  const WeightTrendPoint({
    required this.date,
    required this.actualKg,
    this.movingAverageKg,
  });

  final String date;
  final double actualKg;
  final double? movingAverageKg;

  factory WeightTrendPoint.fromJson(Map<String, dynamic> json) =>
      WeightTrendPoint(
        date: json['date'] as String,
        actualKg: (json['actualKg'] as num).toDouble(),
        movingAverageKg: (json['movingAverageKg'] as num?)?.toDouble(),
      );
}

class WeightProgressSummary {
  const WeightProgressSummary({
    required this.entries,
    required this.trends,
    this.latestWeightKg,
    this.startWeightKg,
    this.minWeightKg,
    this.maxWeightKg,
    this.changeKg,
    this.targetWeightKg,
    this.remainingToTargetKg,
  });

  final List<WeightEntrySummary> entries;
  final List<WeightTrendPoint> trends;
  final double? latestWeightKg;
  final double? startWeightKg;
  final double? minWeightKg;
  final double? maxWeightKg;
  final double? changeKg;
  final double? targetWeightKg;
  final double? remainingToTargetKg;

  factory WeightProgressSummary.fromJson(Map<String, dynamic> json) =>
      WeightProgressSummary(
        entries: (json['entries'] as List<dynamic>? ?? [])
            .map((e) => WeightEntrySummary.fromJson(e as Map<String, dynamic>))
            .toList(),
        trends: (json['trends'] as List<dynamic>? ?? [])
            .map((e) => WeightTrendPoint.fromJson(e as Map<String, dynamic>))
            .toList(),
        latestWeightKg: (json['latestWeightKg'] as num?)?.toDouble(),
        startWeightKg: (json['startWeightKg'] as num?)?.toDouble(),
        minWeightKg: (json['minWeightKg'] as num?)?.toDouble(),
        maxWeightKg: (json['maxWeightKg'] as num?)?.toDouble(),
        changeKg: (json['changeKg'] as num?)?.toDouble(),
        targetWeightKg: (json['targetWeightKg'] as num?)?.toDouble(),
        remainingToTargetKg: (json['remainingToTargetKg'] as num?)?.toDouble(),
      );
}

class ProgressMediaDetail {
  const ProgressMediaDetail({
    required this.id,
    required this.date,
    required this.mediaType,
    required this.cloudinaryPublicId,
    required this.secureUrl,
    this.signedUrl,
    this.notes,
  });

  final String id;
  final String date;
  final String mediaType;
  final String cloudinaryPublicId;
  final String secureUrl;
  final String? signedUrl;
  final String? notes;

  factory ProgressMediaDetail.fromJson(Map<String, dynamic> json) =>
      ProgressMediaDetail(
        id: json['id'] as String,
        date: json['date'] as String,
        mediaType: json['mediaType'] as String,
        cloudinaryPublicId: json['cloudinaryPublicId'] as String,
        secureUrl: json['secureUrl'] as String,
        signedUrl: json['signedUrl'] as String?,
        notes: json['notes'] as String?,
      );
}

class SignedMediaUpload {
  const SignedMediaUpload({
    required this.cloudName,
    required this.apiKey,
    required this.uploadUrl,
    required this.publicId,
    required this.folder,
    required this.type,
    required this.timestamp,
    required this.signature,
  });

  final String cloudName;
  final String apiKey;
  final String uploadUrl;
  final String publicId;
  final String folder;
  final String type;
  final int timestamp;
  final String signature;

  factory SignedMediaUpload.fromJson(Map<String, dynamic> json) =>
      SignedMediaUpload(
        cloudName: json['cloudName'] as String,
        apiKey: json['apiKey'] as String,
        uploadUrl: json['uploadUrl'] as String,
        publicId: json['publicId'] as String,
        folder: json['folder'] as String,
        type: json['type'] as String,
        timestamp: (json['timestamp'] as num).toInt(),
        signature: json['signature'] as String,
      );
}
