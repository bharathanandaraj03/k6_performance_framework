import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  pickRestrictionPreset,
  pickStars,
  pickThinkTimeSeconds,
  toRestrictionPayload,
} from './data.ts';
import { validateRestrictionPreset } from './validate.ts';

const presets = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];

describe('pickRestrictionPreset', () => {
  it('cycles deterministically by VU and iteration', () => {
    expect(pickRestrictionPreset(presets, 1, 0).name).toBe('a');
    expect(pickRestrictionPreset(presets, 2, 0).name).toBe('b');
    expect(pickRestrictionPreset(presets, 1, 1).name).toBe('b');
    expect(pickRestrictionPreset(presets, 1, 3).name).toBe('a');
    expect(pickRestrictionPreset(presets, 3, 2).name).toBe('b');
  });
  it('throws when empty', () => {
    expect(() => pickRestrictionPreset([], 1, 0)).toThrow(/No restriction presets/);
  });
});

describe('pickStars', () => {
  it('maps [0, 1) to 1..5', () => {
    expect(pickStars(() => 0)).toBe(1);
    expect(pickStars(() => 0.5)).toBe(3);
    expect(pickStars(() => 0.999999)).toBe(5);
    expect(pickStars(() => 1)).toBe(5);
  });
});

describe('pickThinkTimeSeconds', () => {
  it('stays within [0.5, 1.5]', () => {
    expect(pickThinkTimeSeconds(() => 0)).toBe(0.5);
    expect(pickThinkTimeSeconds(() => 0.5)).toBe(1);
    expect(pickThinkTimeSeconds(() => 1)).toBeLessThanOrEqual(1.5);
    expect(pickThinkTimeSeconds(() => 0.999999)).toBeGreaterThan(1.49);
  });
});

describe('toRestrictionPayload', () => {
  it('sends only restriction fields and drops preset metadata', () => {
    const preset = {
      name: 'classic',
      maxCaloriesPerSlice: 800,
      mustBeVegetarian: false,
      excludedIngredients: ['anchovies', 'bacon'],
      excludedTools: ['knife'],
      maxNumberOfToppings: 5,
      minNumberOfToppings: 2,
    };
    const payload = toRestrictionPayload(preset);
    expect(payload).toEqual({
      maxCaloriesPerSlice: 800,
      mustBeVegetarian: false,
      excludedIngredients: ['anchovies', 'bacon'],
      excludedTools: ['knife'],
      maxNumberOfToppings: 5,
      minNumberOfToppings: 2,
    });
    expect('name' in payload).toBe(false);
  });

  it('returns a shallow copy without mutating the input', () => {
    const input = {
      maxCaloriesPerSlice: 700,
      mustBeVegetarian: true,
      excludedIngredients: [],
      excludedTools: [],
      maxNumberOfToppings: 3,
      minNumberOfToppings: 1,
    };
    const payload = toRestrictionPayload(input);
    expect(payload).not.toBe(input);
    expect(payload).toEqual(input);
  });
});

describe('data/pizza-restrictions.json', () => {
  it('contains only valid presets with unique names', () => {
    const raw = JSON.parse(readFileSync('data/pizza-restrictions.json', 'utf8')) as {
      presets: unknown[];
    };
    expect(raw.presets).toHaveLength(4);
    for (const preset of raw.presets) {
      expect(validateRestrictionPreset(preset)).toBe(true);
    }
    const names = raw.presets.map((p) => (p as { name: string }).name);
    expect(new Set(names).size).toBe(names.length);
  });
});
