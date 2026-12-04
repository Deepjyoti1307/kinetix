import type { FoodScanCandidateItem } from '@kinetix/types';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export interface FoodScanProviderInput {
  imageUrl?: string;
  hintText?: string;
}

export interface FoodScanProviderOutput {
  provider: string;
  model: string;
  candidates: FoodScanCandidateItem[];
  warnings: string[];
  rawResponse: unknown;
}

export interface FoodScanProvider {
  readonly name: string;
  analyze(input: FoodScanProviderInput): Promise<FoodScanProviderOutput>;
}

export class MockFoodScanProvider implements FoodScanProvider {
  readonly name = 'mock';

  async analyze(input: FoodScanProviderInput): Promise<FoodScanProviderOutput> {
    const label = input.hintText?.trim() || 'Mixed meal plate';
    const candidates: FoodScanCandidateItem[] = [
      {
        name: label,
        servingQuantity: 1,
        servingUnit: 'serving',
        calories: 420,
        protein: 28,
        carbs: 44,
        fat: 14,
        fiber: 6,
        confidence: 0.65,
        uncertaintyNotes:
          'Estimated from visual portion size; verify weight and cooking oil before confirming.',
      },
    ];

    const warnings = [
      'AI nutrition estimates are approximate. Review, edit, or switch to manual entry before logging.',
    ];

    return {
      provider: this.name,
      model: 'mock-food-scan-v1',
      candidates,
      warnings,
      rawResponse: {
        provider: this.name,
        candidates,
        warnings,
      },
    };
  }
}

export class GeminiFoodScanProvider implements FoodScanProvider {
  readonly name = 'gemini';

  async analyze(input: FoodScanProviderInput): Promise<FoodScanProviderOutput> {
    if (!env.GEMINI_API_KEY) {
      throw new HttpError(
        503,
        'FOOD_SCAN_PROVIDER_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured'
      );
    }

    const model = env.FOOD_SCAN_MODEL || 'gemini-2.0-flash';
    const prompt = [
      'Identify food items in this meal and return strict JSON with keys:',
      'candidates (array of { name, servingQuantity, servingUnit, calories, protein, carbs, fat, fiber, confidence, uncertaintyNotes })',
      'and warnings (array of strings).',
      input.hintText ? `User hint: ${input.hintText}` : '',
      input.imageUrl ? `Image URL: ${input.imageUrl}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Gemini food-scan request failed (${response.status}): ${text}`.trim());
    }

    const raw = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = raw.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText) as {
      candidates?: FoodScanCandidateItem[];
      warnings?: string[];
    };

    return {
      provider: this.name,
      model,
      candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
      warnings: Array.isArray(parsed.warnings)
        ? parsed.warnings
        : ['Verify AI-estimated portions before confirming.'],
      rawResponse: raw,
    };
  }
}

export function getFoodScanProvider(): FoodScanProvider {
  if (env.FOOD_SCAN_PROVIDER === 'gemini') {
    return new GeminiFoodScanProvider();
  }
  return new MockFoodScanProvider();
}
