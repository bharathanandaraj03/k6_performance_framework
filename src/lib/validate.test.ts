import { describe, expect, it } from 'vitest';
import {
  validatePizzaRecommendation,
  validateRating,
  validateRestrictionPreset,
} from './validate.ts';

const validPizza = {
  pizza: {
    id: 1,
    name: 'The Savory Margherita',
    dough: { id: 1, name: 'Traditional' },
    ingredients: [{ id: 1, name: 'Mozzarella' }],
  },
  calories: 505,
  vegetarian: true,
};

describe('validatePizzaRecommendation', () => {
  it('accepts a valid recommendation', () => {
    expect(validatePizzaRecommendation(validPizza)).toBe(true);
  });
  it.each([
    ['null', null],
    ['empty object', {}],
    ['missing pizza', { calories: 100 }],
    ['non-numeric id', { pizza: { ...validPizza.pizza, id: '1' } }],
    ['blank name', { pizza: { ...validPizza.pizza, name: '  ' } }],
    ['missing dough', { pizza: { ...validPizza.pizza, dough: null } }],
    ['empty ingredients', { pizza: { ...validPizza.pizza, ingredients: [] } }],
    ['ingredient without name', { pizza: { ...validPizza.pizza, ingredients: [{}] } }],
  ])('rejects %s', (_label, value) => {
    expect(validatePizzaRecommendation(value)).toBe(false);
  });
});

describe('validateRating', () => {
  it('accepts a valid rating', () => {
    expect(validateRating({ id: 10, stars: 5, pizza_id: 3 })).toBe(true);
  });
  it.each([
    ['null', null],
    ['missing id', { stars: 5, pizza_id: 3 }],
    ['stars too low', { id: 1, stars: 0, pizza_id: 3 }],
    ['stars too high', { id: 1, stars: 6, pizza_id: 3 }],
    ['non-integer stars', { id: 1, stars: 4.5, pizza_id: 3 }],
    ['string pizza_id', { id: 1, stars: 4, pizza_id: '3' }],
  ])('rejects %s', (_label, value) => {
    expect(validateRating(value)).toBe(false);
  });
});

describe('validateRestrictionPreset', () => {
  const preset = {
    name: 'classic',
    maxCaloriesPerSlice: 800,
    mustBeVegetarian: false,
    excludedIngredients: ['bacon'],
    excludedTools: ['knife'],
    maxNumberOfToppings: 5,
    minNumberOfToppings: 2,
  };
  it('accepts a valid preset', () => {
    expect(validateRestrictionPreset(preset)).toBe(true);
  });
  it.each([
    ['missing name', { ...preset, name: '' }],
    ['bad bool', { ...preset, mustBeVegetarian: 'no' }],
    ['bad array', { ...preset, excludedIngredients: 'bacon' }],
    ['min over max', { ...preset, minNumberOfToppings: 6, maxNumberOfToppings: 5 }],
    ['zero calories', { ...preset, maxCaloriesPerSlice: 0 }],
  ])('rejects %s', (_label, value) => {
    expect(validateRestrictionPreset(value)).toBe(false);
  });
});
