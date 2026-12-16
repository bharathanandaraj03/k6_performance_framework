import { describe, expect, it } from 'vitest';
import { getSuiteLimits } from './profiles.ts';
import type { RuntimeEnv } from './env.ts';

const baseEnv: RuntimeEnv = {
  baseUrl: 'https://quickpizza.grafana.com',
  allowPublicLoad: false,
  vusOverride: undefined,
  durationOverride: undefined,
};

describe('getSuiteLimits', () => {
  it('returns defaults for each suite', () => {
    expect(getSuiteLimits('smoke', baseEnv)).toEqual({ peakVus: 1, totalDurationSeconds: 30 });
    expect(getSuiteLimits('load', baseEnv)).toEqual({ peakVus: 10, totalDurationSeconds: 60 });
    expect(getSuiteLimits('stress', baseEnv)).toEqual({ peakVus: 30, totalDurationSeconds: 150 });
    expect(getSuiteLimits('spike', baseEnv)).toEqual({ peakVus: 25, totalDurationSeconds: 70 });
    expect(getSuiteLimits('soak', baseEnv)).toEqual({ peakVus: 5, totalDurationSeconds: 300 });
  });

  it('applies VUS and DURATION overrides to load and soak only', () => {
    const env = { ...baseEnv, vusOverride: 20, durationOverride: '2m30s' };
    expect(getSuiteLimits('load', env)).toEqual({ peakVus: 20, totalDurationSeconds: 150 });
    expect(getSuiteLimits('soak', env)).toEqual({ peakVus: 20, totalDurationSeconds: 150 });
    expect(getSuiteLimits('stress', env)).toEqual({ peakVus: 30, totalDurationSeconds: 150 });
    expect(getSuiteLimits('smoke', env)).toEqual({ peakVus: 1, totalDurationSeconds: 30 });
  });
});
