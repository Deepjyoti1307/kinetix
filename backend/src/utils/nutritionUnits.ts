export function normalizeServingUnit(value: string): string {
  const unit = value.toLowerCase().trim().replace(/\s*\([^)]*\)/g, '').trim();
  if (/^(g|gm|gram|grams)(\b|$)/.test(unit)) return 'g';
  if (/\b(piece|pieces|egg|eggs|roti|rotis)\b/.test(unit)) return 'piece';
  if (/\b(katori|bowl|bowls)\b/.test(unit)) return 'bowl';
  if (/\b(serving|portion|portions)\b/.test(unit)) return 'serving';
  return unit.endsWith('s') ? unit.slice(0, -1) : unit;
}

export function areServingUnitsCompatible(inputUnit: string, foodUnit: string): boolean {
  return normalizeServingUnit(inputUnit) === normalizeServingUnit(foodUnit);
}

export function isGramServingUnit(value: string): boolean {
  return normalizeServingUnit(value) === 'g';
}
