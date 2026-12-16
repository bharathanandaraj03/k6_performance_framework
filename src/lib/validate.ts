import type { PizzaRecommendation, PizzaRestrictionsPreset, Rating } from '../domain/types.ts';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function validatePizzaRecommendation(value: unknown): value is PizzaRecommendation {
  if (!isPlainObject(value)) return false;
  const pizza = value.pizza;
  if (!isPlainObject(pizza)) return false;
  if (!isFiniteNumber(pizza.id) || !isNonBlankString(pizza.name)) return false;
  if (!isPlainObject(pizza.dough) || !isNonBlankString(pizza.dough.name)) return false;
  const ingredients = pizza.ingredients;
  if (!Array.isArray(ingredients) || ingredients.length === 0) return false;
  return ingredients.every(
    (ingredient) => isPlainObject(ingredient) && isNonBlankString(ingredient.name),
  );
}

export function validateRating(value: unknown): value is Rating {
  if (!isPlainObject(value)) return false;
  const { id, stars, pizza_id } = value;
  return (
    isFiniteNumber(id) &&
    isFiniteNumber(pizza_id) &&
    typeof stars === 'number' &&
    Number.isInteger(stars) &&
    stars >= 1 &&
    stars <= 5
  );
}

export function validateRestrictionPreset(value: unknown): value is PizzaRestrictionsPreset {
  if (!isPlainObject(value)) return false;
  const {
    name,
    maxCaloriesPerSlice,
    mustBeVegetarian,
    excludedIngredients,
    excludedTools,
    maxNumberOfToppings,
    minNumberOfToppings,
  } = value;
  return (
    isNonBlankString(name) &&
    typeof maxCaloriesPerSlice === 'number' &&
    Number.isInteger(maxCaloriesPerSlice) &&
    maxCaloriesPerSlice > 0 &&
    typeof mustBeVegetarian === 'boolean' &&
    isStringArray(excludedIngredients) &&
    isStringArray(excludedTools) &&
    typeof minNumberOfToppings === 'number' &&
    Number.isInteger(minNumberOfToppings) &&
    minNumberOfToppings >= 0 &&
    typeof maxNumberOfToppings === 'number' &&
    Number.isInteger(maxNumberOfToppings) &&
    maxNumberOfToppings >= minNumberOfToppings
  );
}
