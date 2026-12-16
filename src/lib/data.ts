import type { PizzaRestrictions } from '../domain/types.ts';

export function toRestrictionPayload(restrictions: PizzaRestrictions): PizzaRestrictions {
  return {
    maxCaloriesPerSlice: restrictions.maxCaloriesPerSlice,
    mustBeVegetarian: restrictions.mustBeVegetarian,
    excludedIngredients: restrictions.excludedIngredients,
    excludedTools: restrictions.excludedTools,
    maxNumberOfToppings: restrictions.maxNumberOfToppings,
    minNumberOfToppings: restrictions.minNumberOfToppings,
  };
}

function clampedRandom(random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 0.999999;
  return value;
}

export function pickRestrictionPreset<T extends { name: string }>(
  presets: readonly T[],
  vuId: number,
  iterationInTest: number,
): T {
  if (presets.length === 0) {
    throw new Error('No restriction presets available');
  }
  const index = (Math.max(1, vuId) - 1 + Math.max(0, iterationInTest)) % presets.length;
  return presets[index];
}

export function pickStars(random: () => number = Math.random): number {
  return 1 + Math.floor(clampedRandom(random) * 5);
}

export function pickThinkTimeSeconds(random: () => number = Math.random): number {
  return 0.5 + clampedRandom(random) * 1.0;
}
