import 'dart:io';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/providers.dart';
import '../../models/progress_models.dart';
import '../../shared/widgets/async_state_view.dart';
import '../../theme/kinetix_theme.dart';

class ProgressScreen extends ConsumerStatefulWidget {
  const ProgressScreen({super.key});

  @override
  ConsumerState<ProgressScreen> createState() => _ProgressScreenState();
}

class _ProgressScreenState extends ConsumerState<ProgressScreen> {
  WeightProgressSummary? _summary;
  List<ProgressMediaDetail> _media = [];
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
        api.get<WeightProgressSummary>(
          '/progress/weight/trends',
          decoder: (json) =>
              WeightProgressSummary.fromJson(json as Map<String, dynamic>),
        ),
        api.get<List<ProgressMediaDetail>>(
          '/media/progress',
          decoder: (json) => (json as List<dynamic>)
              .map(
                (e) =>
                    ProgressMediaDetail.fromJson(e as Map<String, dynamic>),
              )
              .toList(),
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _summary = results[0] as WeightProgressSummary;
        _media = results[1] as List<ProgressMediaDetail>;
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

  Future<void> _logWeight() async {
    final controller = TextEditingController();
    final weight = await showDialog<double>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Log Body Weight'),
        content: TextField(
          controller: controller,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Weight (kg)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(ctx, double.tryParse(controller.text.trim())),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (weight == null || weight <= 0) return;

    await ref.read(apiClientProvider).post<dynamic>(
      '/progress/weight',
      data: {'weightKg': weight},
    );
    await _load();
  }

  Future<void> _uploadProgressPhoto() async {
    final picked = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      imageQuality: 85,
    );
    if (picked == null) return;

    final file = File(picked.path);
    final bytes = await file.length();
    final api = ref.read(apiClientProvider);

    final signed = await api.post<SignedMediaUpload>(
      '/media/sign-upload',
      data: {
        'purpose': 'PROGRESS_MEDIA',
        'mimeType': 'image/jpeg',
        'fileSizeBytes': bytes,
      },
      decoder: (json) =>
          SignedMediaUpload.fromJson(json as Map<String, dynamic>),
    );

    final secureUrl = await api.uploadFileToCloudinary(
      uploadUrl: signed.uploadUrl,
      file: file,
      fields: {
        'api_key': signed.apiKey,
        'timestamp': signed.timestamp,
        'signature': signed.signature,
        'public_id': signed.publicId,
        'type': signed.type,
      },
    );

    await api.post<dynamic>(
      '/media/progress',
      data: {
        'mediaType': 'FRONT',
        'cloudinaryPublicId': signed.publicId,
        'secureUrl': secureUrl,
      },
    );
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Progress'),
        actions: [
          IconButton(
            tooltip: 'Add Progress Photo',
            icon: const Icon(Icons.add_a_photo_outlined),
            onPressed: _uploadProgressPhoto,
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _logWeight,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Log Weight'),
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
                      if (_summary != null) _WeightTrendCard(summary: _summary!),
                      const SizedBox(height: 16),
                      Text(
                        'Private Progress Media',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 8),
                      if (_media.isEmpty)
                        const EmptyStateCard(
                          icon: Icons.photo_library_outlined,
                          title: 'No progress photos yet',
                          subtitle:
                              'Uploaded photos are stored privately with signed Cloudinary URLs.',
                        )
                      else
                        GridView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemCount: _media.length,
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 2,
                            crossAxisSpacing: 10,
                            mainAxisSpacing: 10,
                          ),
                          itemBuilder: (_, i) {
                            final item = _media[i];
                            return Card(
                              clipBehavior: Clip.antiAlias,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Expanded(
                                    child: Image.network(
                                      item.signedUrl ?? item.secureUrl,
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, _, _) => const Center(
                                        child: Icon(Icons.broken_image_outlined),
                                      ),
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.all(8),
                                    child: Text(
                                      '${item.date} • ${item.mediaType}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                    ],
                  ),
                ),
    );
  }
}

class _WeightTrendCard extends StatelessWidget {
  const _WeightTrendCard({required this.summary});

  final WeightProgressSummary summary;

  @override
  Widget build(BuildContext context) {
    final spots = summary.trends
        .asMap()
        .entries
        .map((e) => FlSpot(e.key.toDouble(), e.value.actualKg))
        .toList();

    final avgSpots = summary.trends
        .asMap()
        .entries
        .where((e) => e.value.movingAverageKg != null)
        .map((e) => FlSpot(e.key.toDouble(), e.value.movingAverageKg!))
        .toList();

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Weight Trend',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                Text(
                  summary.latestWeightKg != null
                      ? '${summary.latestWeightKg!.toStringAsFixed(1)} kg'
                      : 'No data',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (spots.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: Center(child: Text('Log your first weight to see trends.')),
              )
            else
              SizedBox(
                height: 180,
                child: LineChart(
                  LineChartData(
                    gridData: const FlGridData(show: false),
                    titlesData: const FlTitlesData(show: false),
                    borderData: FlBorderData(show: false),
                    lineBarsData: [
                      LineChartBarData(
                        spots: spots,
                        isCurved: true,
                        color: KinetixColors.primary,
                        barWidth: 3,
                      ),
                      if (avgSpots.isNotEmpty)
                        LineChartBarData(
                          spots: avgSpots,
                          isCurved: true,
                          color: KinetixColors.accent,
                          barWidth: 2,
                          dotData: const FlDotData(show: false),
                        ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
