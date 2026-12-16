import type { Options } from 'k6/options';
import { assertPublicLoadSafe } from '../lib/guards.ts';
import type { RuntimeEnv } from './env.ts';
import { getSuiteLimits, type SuiteLimits } from './profiles.ts';
import type { SuiteName } from './suites.ts';
import { thresholdsFor } from './thresholds.ts';

const SUMMARY_TREND_STATS = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];

function buildScenarios(
  suite: SuiteName,
  limits: SuiteLimits,
  env: RuntimeEnv,
): NonNullable<Options['scenarios']> {
  switch (suite) {
    case 'smoke':
      return {
        default: {
          executor: 'shared-iterations',
          vus: 1,
          iterations: 1,
          maxDuration: '30s',
        },
      };
    case 'load':
      return {
        default: {
          executor: 'constant-vus',
          vus: limits.peakVus,
          duration: env.durationOverride ?? '1m',
          gracefulStop: '15s',
        },
      };
    case 'stress':
      return {
        default: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '1m', target: 30 },
            { duration: '1m', target: 30 },
            { duration: '30s', target: 0 },
          ],
          gracefulRampDown: '15s',
        },
      };
    case 'spike':
      return {
        default: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '20s', target: 5 },
            { duration: '20s', target: 25 },
            { duration: '20s', target: 5 },
            { duration: '10s', target: 0 },
          ],
          gracefulRampDown: '15s',
        },
      };
    case 'soak':
      return {
        default: {
          executor: 'constant-vus',
          vus: limits.peakVus,
          duration: env.durationOverride ?? '5m',
          gracefulStop: '30s',
        },
      };
  }
}

export function buildOptions(suite: SuiteName, env: RuntimeEnv): Options {
  const limits = getSuiteLimits(suite, env);
  assertPublicLoadSafe({
    baseUrl: env.baseUrl,
    peakVus: limits.peakVus,
    totalDurationSeconds: limits.totalDurationSeconds,
    allowPublicLoad: env.allowPublicLoad,
  });

  return {
    thresholds: thresholdsFor(suite),
    tags: { test_suite: suite },
    setupTimeout: '2m',
    teardownTimeout: '30s',
    summaryTrendStats: SUMMARY_TREND_STATS,
    scenarios: buildScenarios(suite, limits, env),
  };
}
