'use client';

import { useState, useEffect } from 'react';
import { TopBar } from '@/components/navigation/TopBar';
import {
  Plus,
  Sparkles,
  Search,
  Trash2,
  FileText,
  UploadCloud,
  Check,
  X,
  AlertCircle,
  Utensils,
} from 'lucide-react';
import {
  DayNutritionSummary,
  MealCategory,
  FoodItemSummary,
  FoodEstimateResponse,
} from '@kinetix/types';

export default function FoodPage() {
  const [summary, setSummary] = useState<DayNutritionSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Quick Add Drawer State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ESTIMATE' | 'CATALOGUE'>('ESTIMATE');
  const [selectedCategory, setSelectedCategory] = useState<MealCategory>('LUNCH');

  // Estimator Tab State
  const [estimateQuery, setEstimateQuery] = useState('');
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [estimateResult, setEstimateResult] = useState<FoodEstimateResponse | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  // Catalogue Search Tab State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItemSummary[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodItemSummary | null>(null);
  const [quantity, setQuantity] = useState<number>(1);

  // Load daily meal ledger
  const loadDayMeals = () => {
    setLoading(true);
    fetch('/api/v1/meals/today')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          setSummary(json.data);
        }
      })
      .catch((err) => console.warn('Could not load meals:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDayMeals();
  }, []);

  // Handle ad-hoc natural language estimation
  const handleEstimate = async () => {
    if (!estimateQuery.trim()) return;
    setEstimateLoading(true);
    setEstimateError(null);

    try {
      const res = await fetch('/api/v1/foods/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: estimateQuery }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || 'Estimation failed');
      setEstimateResult(json.data);
    } catch (err: any) {
      setEstimateError(err.message || 'Could not estimate food macros');
    } finally {
      setEstimateLoading(false);
    }
  };

  // Commit estimated items to meal slot
  const handleLogEstimated = async () => {
    if (!estimateResult || estimateResult.estimates.length === 0) return;

    for (const item of estimateResult.estimates) {
      await fetch('/api/v1/meals/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: selectedCategory,
          foodId: item.matchedFood?.id,
          name: item.name,
          servingQuantity: item.servingQuantity,
          servingUnit: item.servingUnit,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
        }),
      });
    }

    setIsModalOpen(false);
    setEstimateQuery('');
    setEstimateResult(null);
    loadDayMeals();
  };

  // Search catalogue
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/v1/foods/search?q=${encodeURIComponent(searchQuery)}`)
        .then((res) => res.json())
        .then((json) => {
          if (json.success && json.data) setSearchResults(json.data);
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Log single item from catalogue
  const handleLogCatalogueItem = async () => {
    if (!selectedFood) return;

    await fetch('/api/v1/meals/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: selectedCategory,
        foodId: selectedFood.isCustom ? undefined : selectedFood.id,
        customFoodId: selectedFood.isCustom ? selectedFood.id : undefined,
        name: selectedFood.name,
        servingQuantity: quantity,
        servingUnit: selectedFood.servingUnit,
      }),
    });

    setIsModalOpen(false);
    setSelectedFood(null);
    setSearchQuery('');
    loadDayMeals();
  };

  // Delete item
  const handleDeleteItem = async (itemId: string) => {
    await fetch(`/api/v1/meals/items/${itemId}`, { method: 'DELETE' });
    loadDayMeals();
  };

  const categories: MealCategory[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
  const categoryLabels: Record<MealCategory, string> = {
    BREAKFAST: 'Breakfast',
    LUNCH: 'Lunch',
    DINNER: 'Dinner',
    SNACK: 'Snacks & Evening',
  };

  return (
    <div className="space-y-6">
      <TopBar
        title="Food Diary & Diet"
        subtitle="Daily ledger, whole food nutrition & ad-hoc logging"
        action={
          <button
            onClick={() => {
              setSelectedCategory('LUNCH');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-canvas text-xs font-semibold hover:bg-accent-hover transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 stroke-[3]" />
            <span>Fast Log / Estimate</span>
          </button>
        }
      />

      {/* Active Diet Plan Banner */}
      <div className="p-4 rounded-xl bg-card border border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-elevated border border-border flex items-center justify-center text-accent">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-text-primary">
                {summary?.activeDietPlanName || 'Home Diet Plan (Whole Foods)'}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-accent/10 border border-accent/30 text-accent font-medium">
                ACTIVE
              </span>
            </div>
            <div className="text-xs text-text-muted mt-0.5">
              Daily Target: {summary?.targetCalories || 2450} kcal • Protein:{' '}
              {summary?.targetMacros.protein || 170}g • Real Whole Foods
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-elevated hover:bg-elevated/80 border border-border text-xs text-text-primary cursor-pointer transition-colors">
            <UploadCloud className="w-3.5 h-3.5 text-accent" />
            <span>Upload Diet PDF</span>
            <input type="file" accept=".pdf" className="hidden" />
          </label>
        </div>
      </div>

      {/* Meal Ledger Slots */}
      <div className="space-y-4">
        {categories.map((cat) => {
          const meal = summary?.meals.find((m) => m.category === cat);
          const items = meal?.items || [];
          const totalKcal = meal?.totalMacros.calories || 0;
          const targetKcal = meal?.targetCalories;

          return (
            <div key={cat} className="p-5 rounded-xl bg-card border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-text-primary tracking-wide">
                      {categoryLabels[cat]}
                    </h3>
                    <span className="text-xs text-text-muted">
                      ({items.length} {items.length === 1 ? 'item' : 'items'})
                    </span>
                  </div>
                  <div className="text-xs text-text-secondary mt-0.5">
                    <span className="font-mono text-text-primary font-semibold">{totalKcal}</span> kcal
                    {targetKcal ? ` / ${targetKcal} kcal planned` : ''} • P:{' '}
                    {meal?.totalMacros.protein || 0}g • C: {meal?.totalMacros.carbs || 0}g • F:{' '}
                    {meal?.totalMacros.fat || 0}g
                  </div>
                </div>

                <button
                  onClick={() => {
                    setSelectedCategory(cat);
                    setIsModalOpen(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-elevated hover:bg-elevated/80 border border-border text-xs text-text-primary transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Add Item</span>
                </button>
              </div>

              {/* Items List */}
              {items.length === 0 ? (
                <div className="py-4 text-center border border-dashed border-border/50 rounded-lg text-xs text-text-muted">
                  No food logged in {categoryLabels[cat].toLowerCase()} yet.
                </div>
              ) : (
                <div className="divide-y divide-border/40 border border-border/60 rounded-lg overflow-hidden bg-elevated/20">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 flex items-center justify-between text-xs hover:bg-elevated/40 transition-colors"
                    >
                      <div>
                        <div className="font-medium text-text-primary">{item.name}</div>
                        <div className="text-[11px] text-text-muted mt-0.5">
                          {item.servingQuantity} {item.servingUnit} • {item.calories} kcal (P:{' '}
                          {item.protein}g, C: {item.carbs}g, F: {item.fat}g)
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteItem(item.id)}
                        className="text-text-muted hover:text-critical p-1 transition-colors"
                        title="Delete item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* QUICK ADD & AUTO-ESTIMATOR MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-card border border-border rounded-2xl p-6 space-y-5 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Utensils className="w-4 h-4 text-accent" />
                <h3 className="text-base font-semibold text-text-primary">
                  Add to {categoryLabels[selectedCategory]}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEstimateResult(null);
                  setSelectedFood(null);
                }}
                className="text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tab Toggles */}
            <div className="flex rounded-lg bg-elevated p-1 text-xs">
              <button
                onClick={() => setActiveTab('ESTIMATE')}
                className={`flex-1 py-1.5 rounded-md font-medium transition-all ${
                  activeTab === 'ESTIMATE'
                    ? 'bg-card text-accent shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Auto-Estimator (No BS)
              </button>
              <button
                onClick={() => setActiveTab('CATALOGUE')}
                className={`flex-1 py-1.5 rounded-md font-medium transition-all ${
                  activeTab === 'CATALOGUE'
                    ? 'bg-card text-accent shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Verified Catalogue Search
              </button>
            </div>

            {/* TAB 1: AUTO-ESTIMATOR */}
            {activeTab === 'ESTIMATE' ? (
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-text-secondary block mb-1.5">
                    What did you eat? Type naturally:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      placeholder="e.g., 2 rotis and 1 bowl dal, or 3 boiled eggs and rice"
                      value={estimateQuery}
                      onChange={(e) => setEstimateQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleEstimate()}
                      className="flex-1 px-3 py-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                    />
                    <button
                      onClick={handleEstimate}
                      disabled={estimateLoading || !estimateQuery.trim()}
                      className="px-4 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-canvas font-semibold text-xs transition-all disabled:opacity-40"
                    >
                      {estimateLoading ? 'Calculating...' : 'Estimate'}
                    </button>
                  </div>
                  <p className="text-[11px] text-text-muted mt-1.5">
                    Uses Atwater system and verified ICMR-NIN whole foods data with real-world cooking factors.
                  </p>
                </div>

                {estimateError && (
                  <div className="p-3 rounded-lg bg-critical/10 border border-critical/30 text-xs text-critical flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{estimateError}</span>
                  </div>
                )}

                {estimateResult && (
                  <div className="p-4 rounded-xl bg-elevated/40 border border-accent/30 space-y-3">
                    <div className="text-xs font-semibold text-accent flex items-center justify-between">
                      <span>Calculated Breakdown:</span>
                      <span className="font-mono">
                        {estimateResult.totalEstimatedMacros.calories} kcal total
                      </span>
                    </div>

                    <div className="space-y-2">
                      {estimateResult.estimates.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-card border border-border text-xs space-y-1"
                        >
                          <div className="flex justify-between items-center">
                            <span className="font-medium text-text-primary">
                              {item.servingQuantity} {item.servingUnit} {item.name}
                            </span>
                            <span className="font-mono text-text-primary font-semibold">
                              {item.calories} kcal
                            </span>
                          </div>
                          <div className="text-[11px] text-text-secondary">
                            Protein: {item.protein}g • Carbs: {item.carbs}g • Fat: {item.fat}g
                          </div>
                          {item.assumptions.length > 0 && (
                            <div className="text-[10px] text-text-muted italic">
                              Note: {item.assumptions.join(' • ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-between items-center text-xs font-mono text-text-primary pt-2 border-t border-border">
                      <span>Total P: {estimateResult.totalEstimatedMacros.protein}g</span>
                      <span>Total C: {estimateResult.totalEstimatedMacros.carbs}g</span>
                      <span>Total F: {estimateResult.totalEstimatedMacros.fat}g</span>
                    </div>

                    <button
                      onClick={handleLogEstimated}
                      className="w-full py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-canvas font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Confirm & Log to {categoryLabels[selectedCategory]}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* TAB 2: CATALOGUE SEARCH */
              <div className="space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search chicken, rohu, katla, eggs, paneer, dal, rice..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {searchResults.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFood(f)}
                      className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between ${
                        selectedFood?.id === f.id
                          ? 'bg-elevated border-accent text-accent'
                          : 'bg-card border-border hover:border-border/80 text-text-primary'
                      }`}
                    >
                      <div>
                        <div className="font-medium">{f.name}</div>
                        <div className="text-[11px] text-text-muted">
                          Per {f.servingSize}
                          {f.servingUnit}: {f.calories} kcal • P: {f.protein}g, C: {f.carbs}g, F:{' '}
                          {f.fat}g
                        </div>
                      </div>
                      {f.isIndianCuisine && (
                        <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-elevated text-text-muted">
                          ICMR-NIN
                        </span>
                      )}
                    </div>
                  ))}
                  {searchQuery && searchResults.length === 0 && (
                    <div className="text-center py-4 text-xs text-text-muted">
                      No matching catalogue food found. Try the Auto-Estimator tab!
                    </div>
                  )}
                </div>

                {selectedFood && (
                  <div className="p-3.5 rounded-xl bg-elevated/50 border border-border space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-primary font-medium">{selectedFood.name}</span>
                      <div className="flex items-center gap-1.5">
                        <label className="text-text-muted text-[11px]">Quantity:</label>
                        <input
                          type="number"
                          min="0.1"
                          step="0.5"
                          value={quantity}
                          onChange={(e) => setQuantity(parseFloat(e.target.value) || 1)}
                          className="w-16 px-2 py-1 rounded bg-card border border-border text-xs text-center font-mono text-text-primary"
                        />
                        <span className="text-text-muted text-[11px]">{selectedFood.servingUnit}</span>
                      </div>
                    </div>

                    <button
                      onClick={handleLogCatalogueItem}
                      className="w-full py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-canvas font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Log Item</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
