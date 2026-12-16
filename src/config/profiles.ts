import { parseDurationSeconds } from '../lib/duration.ts';
import type { RuntimeEnv } from './env.ts';
import type { SuiteName } from './suites.ts';

export interface SuiteLimits {
  peakVus: number;
  totalDurationSeconds: number;
}

/**
 * Returns the effective peak VUs and total duration of a suite, honoring
 * VUS/DURATION overrides for load and soak only.
 */
export function getSuiteLimits(suite: SuiteName, env: RuntimeEnv): SuiteLimits {
  switch (suite) {
    case 'smoke':
      return { peakVus: 1, totalDurationSeconds: 30 };
    case 'load':
      return {
        peakVus: env.vusOverride ?? 10,
        totalDurationSeconds: env.durationOverride
          ? parseDurationSeconds(env.durationOverride)
          : 60,
      };
    case 'stress':
      return { peakVus: 30, totalDurationSeconds: 150 };
    case 'spike':
      return { peakVus: 25, totalDurationSeconds: 70 };
    case 'soak':
      return {
        peakVus: env.vusOverride ?? 5,
        totalDurationSeconds: env.durationOverride
          ? parseDurationSeconds(env.durationOverride)
          : 300,
      };
  }
}
