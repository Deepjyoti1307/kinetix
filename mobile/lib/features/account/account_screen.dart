import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../../core/providers.dart';
import '../../models/account_models.dart';
import '../../shared/widgets/async_state_view.dart';
import '../../theme/kinetix_theme.dart';

class AccountScreen extends ConsumerStatefulWidget {
  const AccountScreen({super.key});

  @override
  ConsumerState<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends ConsumerState<AccountScreen> {
  AccountProfileResponse? _profile;
  UserPreferences? _prefs;
  List<GoalItem> _goals = [];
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
        api.get<AccountProfileResponse>(
          '/account/profile',
          decoder: (json) =>
              AccountProfileResponse.fromJson(json as Map<String, dynamic>),
        ),
        api.get<UserPreferences>(
          '/account/preferences',
          decoder: (json) =>
              UserPreferences.fromJson(json as Map<String, dynamic>),
        ),
        api.get<List<GoalItem>>(
          '/account/goals',
          decoder: (json) => (json as List<dynamic>)
              .map((e) => GoalItem.fromJson(e as Map<String, dynamic>))
              .toList(),
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _profile = results[0] as AccountProfileResponse;
        _prefs = results[1] as UserPreferences;
        _goals = results[2] as List<GoalItem>;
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

  Future<void> _editTargets() async {
    final current = _profile?.profile;
    final calCtrl = TextEditingController(
      text: '${current?.calorieTarget ?? 2400}',
    );
    final proCtrl = TextEditingController(
      text: '${current?.proteinTarget ?? 160}',
    );
    final carbCtrl = TextEditingController(
      text: '${current?.carbsTarget ?? 240}',
    );
    final fatCtrl = TextEditingController(
      text: '${current?.fatTarget ?? 65}',
    );
    final weightCtrl = TextEditingController(
      text: current?.targetWeightKg?.toStringAsFixed(1) ?? '',
    );

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Nutrition & Weight Targets'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: calCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Calories (kcal)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: proCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Protein (g)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: carbCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Carbs (g)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: fatCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Fat (g)'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: weightCtrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Target Weight (kg)'),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Save'),
          ),
        ],
      ),
    );

    final targetWeight = double.tryParse(weightCtrl.text.trim());
    final payload = <String, dynamic>{
      'calorieTarget': int.tryParse(calCtrl.text.trim()) ?? 2400,
      'proteinTarget': int.tryParse(proCtrl.text.trim()) ?? 160,
      'carbsTarget': int.tryParse(carbCtrl.text.trim()) ?? 240,
      'fatTarget': int.tryParse(fatCtrl.text.trim()) ?? 65,
      'targetWeightKg': ?targetWeight,
    };
    calCtrl.dispose();
    proCtrl.dispose();
    carbCtrl.dispose();
    fatCtrl.dispose();
    weightCtrl.dispose();

    if (saved != true) return;
    await ref.read(apiClientProvider).patch<dynamic>(
          '/account/profile',
          data: payload,
        );
    await _load();
  }

  Future<void> _exportData() async {
    final exported =
        await ref.read(apiClientProvider).get<Map<String, dynamic>>(
              '/account/export',
              decoder: (json) => Map<String, dynamic>.from(json as Map),
            );
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/kinetix-export.json');
    await file.writeAsString(const JsonEncoder.withIndent('  ').convert(exported));
    await SharePlus.instance.share(ShareParams(files: [XFile(file.path)]));
  }

  Future<void> _confirmPurge() async {
    final pinController = TextEditingController();
    final pin = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Purge Personal Data'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'This permanently deletes meals, workouts, weight logs, plans, and media while retaining your account and PIN.',
            ),
            const SizedBox(height: 12),
            TextField(
              controller: pinController,
              keyboardType: TextInputType.number,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Confirm PIN'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: KinetixColors.danger),
            onPressed: () => Navigator.pop(ctx, pinController.text.trim()),
            child: const Text('Delete Data'),
          ),
        ],
      ),
    );
    pinController.dispose();
    if (pin == null || pin.isEmpty) return;

    await ref.read(apiClientProvider).delete<dynamic>(
      '/account/data',
      data: {'currentPin': pin},
    );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Personal fitness data purged.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? AsyncErrorBanner(message: _error!, onRetry: _load)
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (_profile != null)
                      Card(
                        child: ListTile(
                          leading: const CircleAvatar(
                            child: Icon(Icons.person_outline_rounded),
                          ),
                          title: Text(_profile!.name),
                          subtitle: Text(_profile!.email),
                          trailing: TextButton(
                            onPressed: _editTargets,
                            child: const Text('Targets'),
                          ),
                        ),
                      ),
                    if (_goals.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Card(
                        child: Column(
                          children: _goals
                              .map(
                                (g) => ListTile(
                                  title: Text(g.type),
                                  subtitle: Text('${g.targetValue} ${g.unit}'),
                                  trailing: Icon(
                                    g.active
                                        ? Icons.check_circle_outline_rounded
                                        : Icons.pause_circle_outline_rounded,
                                  ),
                                ),
                              )
                              .toList(),
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    if (_prefs != null)
                      Card(
                        child: SwitchListTile(
                          title: const Text('Haptic Feedback'),
                          value: _prefs!.hapticFeedback,
                          onChanged: (val) async {
                            final updated = await ref
                                .read(apiClientProvider)
                                .patch<UserPreferences>(
                                  '/account/preferences',
                                  data: {'hapticFeedback': val},
                                  decoder: (json) => UserPreferences.fromJson(
                                    json as Map<String, dynamic>,
                                  ),
                                );
                            if (mounted) setState(() => _prefs = updated);
                          },
                        ),
                      ),
                    const SizedBox(height: 12),
                    Card(
                      child: Column(
                        children: [
                          ListTile(
                            leading: const Icon(Icons.download_rounded),
                            title: const Text('Export Personal Data (JSON)'),
                            onTap: _exportData,
                          ),
                          const Divider(height: 1),
                          ListTile(
                            leading: const Icon(
                              Icons.delete_forever_rounded,
                              color: KinetixColors.danger,
                            ),
                            title: const Text(
                              'Purge Personal Data',
                              style: TextStyle(color: KinetixColors.danger),
                            ),
                            onTap: _confirmPurge,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    OutlinedButton.icon(
                      onPressed: () =>
                          ref.read(authControllerProvider.notifier).logout(),
                      icon: const Icon(Icons.logout_rounded),
                      label: const Text('Sign Out'),
                    ),
                  ],
                ),
    );
  }
}
