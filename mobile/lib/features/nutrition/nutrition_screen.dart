import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import '../../core/providers.dart';
import '../../models/nutrition_models.dart';
import '../../models/progress_models.dart';
import '../../shared/widgets/async_state_view.dart';
import '../../theme/kinetix_theme.dart';

class NutritionScreen extends ConsumerStatefulWidget {
  const NutritionScreen({super.key});

  @override
  ConsumerState<NutritionScreen> createState() => _NutritionScreenState();
}

class _NutritionScreenState extends ConsumerState<NutritionScreen> {
  DateTime _selectedDate = DateTime.now();
  DayNutritionSummary? _summary;
  DietPlanSummary? _activePlan;
  bool _loading = true;
  String? _error;

  String get _dateKey => DateFormat('yyyy-MM-dd').format(_selectedDate);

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
        api.get<DayNutritionSummary>(
          '/meals/today',
          queryParameters: {'date': _dateKey},
          decoder: (json) =>
              DayNutritionSummary.fromJson(json as Map<String, dynamic>),
        ),
        api.get<DietPlanSummary?>(
          '/diet-plans/active',
          decoder: (json) => json != null
              ? DietPlanSummary.fromJson(json as Map<String, dynamic>)
              : null,
        ),
      ]);

      if (!mounted) return;
      setState(() {
        _summary = results[0] as DayNutritionSummary;
        _activePlan = results[1] as DietPlanSummary?;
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

  Future<void> _openAddFoodDialog(String category) async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _AddMealItemSheet(date: _dateKey, category: category),
    );
    if (added == true) {
      await _load();
    }
  }

  Future<void> _openFoodScanSheet() async {
    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _FoodScanSheet(date: _dateKey),
    );
    if (confirmed == true) {
      await _load();
    }
  }

  Future<void> _deleteItem(String itemId) async {
    await ref.read(apiClientProvider).delete<dynamic>('/meals/items/$itemId');
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Nutrition'),
        actions: [
          IconButton(
            tooltip: 'Food Scan',
            icon: const Icon(Icons.document_scanner_outlined),
            onPressed: _openFoodScanSheet,
          ),
          IconButton(
            tooltip: 'Previous Day',
            icon: const Icon(Icons.chevron_left_rounded),
            onPressed: () {
              setState(
                () => _selectedDate =
                    _selectedDate.subtract(const Duration(days: 1)),
              );
              _load();
            },
          ),
          Center(
            child: Text(
              _dateKey,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
            ),
          ),
          IconButton(
            tooltip: 'Next Day',
            icon: const Icon(Icons.chevron_right_rounded),
            onPressed: () {
              setState(
                () =>
                    _selectedDate = _selectedDate.add(const Duration(days: 1)),
              );
              _load();
            },
          ),
        ],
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
                              Icons.restaurant_menu_rounded,
                              color: KinetixColors.accent,
                            ),
                            title: Text('Active Plan: ${_activePlan!.name}'),
                            subtitle: Text(
                              _activePlan!.description ??
                                  '${_activePlan!.meals.length} planned meal templates',
                            ),
                          ),
                        ),
                      if (_summary != null)
                        ..._summary!.meals.map(
                          (meal) => Card(
                            margin: const EdgeInsets.only(top: 12),
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        meal.category,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 15,
                                        ),
                                      ),
                                      Row(
                                        children: [
                                          Text(
                                            '${meal.totalMacros.calories.toStringAsFixed(0)} kcal',
                                            style: const TextStyle(
                                              color:
                                                  KinetixColors.textSecondary,
                                            ),
                                          ),
                                          IconButton(
                                            icon: const Icon(
                                              Icons.add_circle_outline_rounded,
                                              color: KinetixColors.primary,
                                            ),
                                            onPressed: () =>
                                                _openAddFoodDialog(
                                                  meal.category,
                                                ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                  if (meal.items.isEmpty)
                                    const Text(
                                      'No items logged',
                                      style: TextStyle(
                                        color: KinetixColors.textSecondary,
                                        fontSize: 13,
                                      ),
                                    )
                                  else
                                    ...meal.items.map(
                                      (item) => ListTile(
                                        contentPadding: EdgeInsets.zero,
                                        title: Text(item.name),
                                        subtitle: Text(
                                          '${item.servingQuantity} ${item.servingUnit} • P ${item.protein.toStringAsFixed(0)}g • C ${item.carbs.toStringAsFixed(0)}g • F ${item.fat.toStringAsFixed(0)}g',
                                        ),
                                        trailing: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Text(
                                              '${item.calories.toStringAsFixed(0)} kcal',
                                            ),
                                            IconButton(
                                              icon: const Icon(
                                                Icons.delete_outline_rounded,
                                                size: 18,
                                              ),
                                              onPressed: () =>
                                                  _deleteItem(item.id),
                                            ),
                                          ],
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
                ),
    );
  }
}

class _AddMealItemSheet extends ConsumerStatefulWidget {
  const _AddMealItemSheet({required this.date, required this.category});

  final String date;
  final String category;

  @override
  ConsumerState<_AddMealItemSheet> createState() => _AddMealItemSheetState();
}

class _AddMealItemSheetState extends ConsumerState<_AddMealItemSheet> {
  final _searchController = TextEditingController();
  final _nameController = TextEditingController();
  final _qtyController = TextEditingController(text: '1');
  final _unitController = TextEditingController(text: 'serving');
  final _calController = TextEditingController(text: '250');
  final _proController = TextEditingController(text: '20');
  final _carbController = TextEditingController(text: '25');
  final _fatController = TextEditingController(text: '8');
  List<FoodItemSummary> _results = [];
  bool _submitting = false;

  @override
  void dispose() {
    _searchController.dispose();
    _nameController.dispose();
    _qtyController.dispose();
    _unitController.dispose();
    _calController.dispose();
    _proController.dispose();
    _carbController.dispose();
    _fatController.dispose();
    super.dispose();
  }

  Future<void> _search(String q) async {
    if (q.trim().isEmpty) return;
    final items = await ref
        .read(apiClientProvider)
        .get<List<FoodItemSummary>>(
          '/foods/search',
          queryParameters: {'q': q.trim()},
          decoder: (json) => (json as List<dynamic>)
              .map((e) => FoodItemSummary.fromJson(e as Map<String, dynamic>))
              .toList(),
        );
    if (!mounted) return;
    setState(() => _results = items);
  }

  Future<void> _logFood(FoodItemSummary food) async {
    setState(() => _submitting = true);
    await ref.read(apiClientProvider).post<dynamic>(
      '/meals/items',
      data: {
        'date': widget.date,
        'category': widget.category,
        if (food.isCustom) 'customFoodId': food.id else 'foodId': food.id,
        'name': food.name,
        'servingQuantity': food.servingSize,
        'servingUnit': food.servingUnit,
      },
    );
    if (mounted) Navigator.pop(context, true);
  }

  Future<void> _logManual() async {
    if (_nameController.text.trim().isEmpty) return;
    setState(() => _submitting = true);
    await ref.read(apiClientProvider).post<dynamic>(
      '/meals/items',
      data: {
        'date': widget.date,
        'category': widget.category,
        'name': _nameController.text.trim(),
        'servingQuantity': double.tryParse(_qtyController.text) ?? 1,
        'servingUnit': _unitController.text.trim(),
        'calories': double.tryParse(_calController.text) ?? 0,
        'protein': double.tryParse(_proController.text) ?? 0,
        'carbs': double.tryParse(_carbController.text) ?? 0,
        'fat': double.tryParse(_fatController.text) ?? 0,
      },
    );
    if (mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Add to ${widget.category}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _searchController,
              decoration: InputDecoration(
                labelText: 'Search food database',
                suffixIcon: IconButton(
                  icon: const Icon(Icons.search_rounded),
                  onPressed: () => _search(_searchController.text),
                ),
              ),
              onSubmitted: _search,
            ),
            if (_results.isNotEmpty) ...[
              const SizedBox(height: 8),
              ..._results.take(5).map(
                    (f) => ListTile(
                      title: Text(f.name),
                      subtitle: Text(
                        '${f.servingSize} ${f.servingUnit} • ${f.calories.toStringAsFixed(0)} kcal',
                      ),
                      trailing: const Icon(Icons.add_rounded),
                      onTap: _submitting ? null : () => _logFood(f),
                    ),
                  ),
            ],
            const Divider(height: 24),
            const Text('Or enter manually'),
            const SizedBox(height: 8),
            TextField(
              controller: _nameController,
              decoration: const InputDecoration(labelText: 'Food name'),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _qtyController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Qty'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _unitController,
                    decoration: const InputDecoration(labelText: 'Unit'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _calController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'kcal'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _proController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Protein (g)'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _carbController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Carbs (g)'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _fatController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Fat (g)'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _submitting ? null : _logManual,
              child: const Text('Log Manual Item'),
            ),
          ],
        ),
      ),
    );
  }
}

class _FoodScanSheet extends ConsumerStatefulWidget {
  const _FoodScanSheet({required this.date});

  final String date;

  @override
  ConsumerState<_FoodScanSheet> createState() => _FoodScanSheetState();
}

class _FoodScanSheetState extends ConsumerState<_FoodScanSheet> {
  final _hintController = TextEditingController();
  String _category = 'LUNCH';
  FoodScanSummary? _scan;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _hintController.dispose();
    super.dispose();
  }

  Future<void> _runHintOrPhotoScan({bool withPhoto = false}) async {
    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      final api = ref.read(apiClientProvider);
      String? publicId;
      String? secureUrl;

      if (withPhoto) {
        final picked = await ImagePicker().pickImage(
          source: ImageSource.gallery,
          imageQuality: 85,
        );
        if (picked == null) {
          setState(() => _busy = false);
          return;
        }
        final file = File(picked.path);
        final bytes = await file.length();
        final signed = await api.post<SignedMediaUpload>(
          '/media/sign-upload',
          data: {
            'purpose': 'FOOD_SCAN',
            'mimeType': 'image/jpeg',
            'fileSizeBytes': bytes,
          },
          decoder: (json) =>
              SignedMediaUpload.fromJson(json as Map<String, dynamic>),
        );
        secureUrl = await api.uploadFileToCloudinary(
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
        publicId = signed.publicId;
      }

      final scan = await api.post<FoodScanSummary>(
        '/food-scans',
        data: {
          'cloudinaryPublicId': ?publicId,
          'secureUrl': ?secureUrl,
          if (_hintController.text.trim().isNotEmpty)
            'hintText': _hintController.text.trim(),
        },
        decoder: (json) =>
            FoodScanSummary.fromJson(json as Map<String, dynamic>),
      );

      if (!mounted) return;
      setState(() {
        _scan = scan;
        _busy = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = err.toString();
        _busy = false;
      });
    }
  }

  Future<void> _confirm() async {
    if (_scan == null || _scan!.candidates.isEmpty) return;
    setState(() => _busy = true);
    await ref.read(apiClientProvider).post<dynamic>(
      '/food-scans/${_scan!.id}/confirm',
      data: {
        'date': widget.date,
        'category': _category,
        'items': _scan!.candidates.map((c) => c.toConfirmJson()).toList(),
      },
    );
    if (mounted) Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Food Scan', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 12),
            TextField(
              controller: _hintController,
              decoration: const InputDecoration(
                labelText: 'Meal description or hint (optional with photo)',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed:
                        _busy ? null : () => _runHintOrPhotoScan(withPhoto: true),
                    icon: const Icon(Icons.photo_library_outlined),
                    label: const Text('Pick Photo'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : () => _runHintOrPhotoScan(),
                    child: const Text('Analyze'),
                  ),
                ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: KinetixColors.danger)),
            ],
            if (_scan != null) ...[
              const SizedBox(height: 16),
              for (final w in _scan!.warnings)
                Text(
                  w,
                  style: const TextStyle(
                    color: KinetixColors.warning,
                    fontSize: 12,
                  ),
                ),
              const SizedBox(height: 8),
              ..._scan!.candidates.map(
                (c) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(c.name),
                  subtitle: Text(
                    '${c.calories.toStringAsFixed(0)} kcal • ${(c.confidence * 100).toStringAsFixed(0)}% confidence',
                  ),
                ),
              ),
              DropdownButtonFormField<String>(
                initialValue: _category,
                items: const ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']
                    .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _category = v);
                },
                decoration: const InputDecoration(labelText: 'Log to meal'),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _busy || _scan!.candidates.isEmpty ? null : _confirm,
                child: const Text('Confirm & Log Meal'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
