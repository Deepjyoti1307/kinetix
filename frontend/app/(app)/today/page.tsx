'use client';

import { useState, useEffect } from 'react';
import { TopBar } from '@/components/navigation/TopBar';
import { Flame, Dumbbell, Scale, Plus, Sparkles, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { DayNutritionSummary } from '@kinetix/types';

export default function TodayPage() {
  const [summary, setSummary] = useState<DayNutritionSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/meals/today')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          setSummary(json.data);
        }
      })
      .catch((err) => console.warn('Could not load today summary:', err))
      .finally(() => setLoading(false));
  }, []);

  const targetKcal = summary?.targetCalories || 2450;
  const consumedKcal = summary?.consumedMacros.calories || 0;
  const remainingKcal = Math.max(0, targetKcal - consumedKcal);
  const caloriePercent = Math.min(100, Math.round((consumedKcal / targetKcal) * 100));

  const targetProtein = summary?.targetMacros.protein || 170;
  const consumedProtein = summary?.consumedMacros.protein || 0;
  const proteinPercent = Math.min(100, Math.round((consumedProtein / targetProtein) * 100));

  const targetCarbs = summary?.targetMacros.carbs || 240;
  const consumedCarbs = summary?.consumedMacros.carbs || 0;
  const carbsPercent = Math.min(100, Math.round((consumedCarbs / targetCarbs) * 100));

  const targetFat = summary?.targetMacros.fat || 65;
  const consumedFat = summary?.consumedMacros.fat || 0;
  const fatPercent = Math.min(100, Math.round((consumedFat / targetFat) * 100));

  return (
    <div className="space-y-6">
      <TopBar
        title="Today Dashboard"
        subtitle="Daily Energy & Biometric Telemetry"
        action={
          <Link
            href="/food"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-canvas text-xs font-semibold hover:bg-accent-hover transition-colors"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Log Food</span>
          </Link>
        }
      />

      {/* Active Diet Plan Notification Banner */}
      {summary?.activeDietPlanName && (
        <div className="p-3.5 rounded-xl bg-card border border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-accent" />
            <span className="text-xs text-text-primary">
              Following Diet Plan: <strong className="text-accent">{summary.activeDietPlanName}</strong>
            </span>
          </div>
          <Link href="/food" className="text-xs text-accent hover:underline flex items-center gap-1">
            <span>View Schedule</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Telemetry Hero Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Calorie Progress Card */}
        <div className="p-5 rounded-xl bg-card border border-border relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-text-muted uppercase tracking-wider mb-2">
            <span>Energy Load (Atwater Standard)</span>
            <Flame className="w-4 h-4 text-accent" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl text-text-primary">
              {loading ? '...' : consumedKcal.toLocaleString()}
            </span>
            <span className="text-xs text-text-secondary">/ {targetKcal.toLocaleString()} kcal</span>
          </div>
          <div className="w-full bg-elevated h-2.5 rounded-full mt-4 overflow-hidden border border-border/40">
            <div
              className="bg-accent h-full rounded-full transition-all duration-500"
              style={{ width: `${caloriePercent}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-xs text-text-secondary mt-2">
            <span>{remainingKcal} kcal remaining</span>
            <span className="text-accent font-mono text-[11px] font-semibold">{caloriePercent}%</span>
          </div>
        </div>

        {/* Macro Distribution Card (Real Whole Foods) */}
        <div className="p-5 rounded-xl bg-card border border-border">
          <div className="text-xs text-text-muted uppercase tracking-wider mb-2">
            Macro Telemetry (Whole Foods)
          </div>
          <div className="space-y-2.5 mt-3">
            <div>
              <div className="flex justify-between text-xs text-text-secondary mb-1">
                <span>Protein</span>
                <span className="font-mono text-text-primary font-medium">
                  {consumedProtein}g / {targetProtein}g
                </span>
              </div>
              <div className="w-full bg-elevated h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-accent h-full rounded-full transition-all duration-500"
                  style={{ width: `${proteinPercent}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs text-text-secondary mb-1">
                <span>Carbohydrates</span>
                <span className="font-mono text-text-primary font-medium">
                  {consumedCarbs}g / {targetCarbs}g
                </span>
              </div>
              <div className="w-full bg-elevated h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-text-secondary h-full rounded-full transition-all duration-500"
                  style={{ width: `${carbsPercent}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs text-text-secondary mb-1">
                <span>Fats</span>
                <span className="font-mono text-text-primary font-medium">
                  {consumedFat}g / {targetFat}g
                </span>
              </div>
              <div className="w-full bg-elevated h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-text-muted h-full rounded-full transition-all duration-500"
                  style={{ width: `${fatPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Biometric Status Snapshot */}
        <div className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-text-muted uppercase tracking-wider mb-2">
              <span>Biometric Status</span>
              <Scale className="w-4 h-4 text-accent" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl text-text-primary">76.4</span>
              <span className="text-xs text-text-secondary">kg (EWMA: 76.6 kg)</span>
            </div>
            <p className="text-[11px] text-text-muted mt-1">Mifflin-St Jeor target calibrated</p>
          </div>

          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              <span className="text-xs text-text-primary font-medium">Hypertrophy Upper Body</span>
            </div>
            <Link
              href="/workout"
              className="text-xs text-accent hover:underline flex items-center gap-0.5"
            >
              <span>Session Ready</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/food"
          className="p-4 rounded-xl bg-card hover:bg-elevated border border-border transition-all flex flex-col items-center justify-center text-center gap-2 group"
        >
          <div className="w-10 h-10 rounded-lg bg-elevated group-hover:bg-accent/10 border border-border group-hover:border-accent/40 flex items-center justify-center text-accent transition-colors">
            <Plus className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-text-primary">Log Food</div>
            <div className="text-[10px] text-text-muted">Whole Food & Ad-Hoc</div>
          </div>
        </Link>

        <Link
          href="/food"
          className="p-4 rounded-xl bg-card hover:bg-elevated border border-border transition-all flex flex-col items-center justify-center text-center gap-2 group"
        >
          <div className="w-10 h-10 rounded-lg bg-elevated group-hover:bg-accent/10 border border-border group-hover:border-accent/40 flex items-center justify-center text-accent transition-colors">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-text-primary">Auto-Estimator</div>
            <div className="text-[10px] text-text-muted">No-Math Fast Log</div>
          </div>
        </Link>

        <Link
          href="/workout"
          className="p-4 rounded-xl bg-card hover:bg-elevated border border-border transition-all flex flex-col items-center justify-center text-center gap-2 group"
        >
          <div className="w-10 h-10 rounded-lg bg-elevated group-hover:bg-accent/10 border border-border group-hover:border-accent/40 flex items-center justify-center text-accent transition-colors">
            <Dumbbell className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-text-primary">Active Workout</div>
            <div className="text-[10px] text-text-muted">Begin Routine</div>
          </div>
        </Link>

        <Link
          href="/progress"
          className="p-4 rounded-xl bg-card hover:bg-elevated border border-border transition-all flex flex-col items-center justify-center text-center gap-2 group"
        >
          <div className="w-10 h-10 rounded-lg bg-elevated group-hover:bg-accent/10 border border-border group-hover:border-accent/40 flex items-center justify-center text-accent transition-colors">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-text-primary">Weigh-in</div>
            <div className="text-[10px] text-text-muted">EWMA Trend</div>
          </div>
        </Link>
      </div>
    </div>
  );
}
