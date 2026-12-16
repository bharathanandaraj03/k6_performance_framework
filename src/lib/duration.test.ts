import { describe, expect, it } from 'vitest';
import { parseDurationSeconds } from './duration.ts';

describe('parseDurationSeconds', () => {
  it.each([
    ['30s', 30],
    ['1m', 60],
    ['2m30s', 150],
    ['500ms', 0.5],
    ['1h', 3600],
    ['1m 30s', 90],
  ])('parses %s', (input, expected) => {
    expect(parseDurationSeconds(input)).toBeCloseTo(expected);
  });

  it.each(['', 'abc', '90', '0s', '-5s', '1d', '1m30', 'garbage1s'])('rejects %j', (input) => {
    expect(() => parseDurationSeconds(input)).toThrow(/Invalid duration/);
  });
});
