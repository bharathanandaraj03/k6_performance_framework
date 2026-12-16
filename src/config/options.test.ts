import { describe, expect, it } from 'vitest';
import { buildOptions } from './options.ts';
import type { RuntimeEnv } from './env.ts';

const publicEnv: RuntimeEnv = {
  baseUrl: 'https://quickpizza.grafana.com',
  allowPublicLoad: false,
  vusOverride: undefined,
  durationOverride: undefined,
};

type ScenarioMap = Record<string, Record<string, unknown>>;

describe('buildOptions', () => {
  it('builds a load profile honoring overrides', () => {
    const options = buildOptions('load', {
      ...publicEnv,
      vusOverride: 20,
      durationOverride: '30s',
    });
    const scenario = (options.scenarios as unknown as ScenarioMap).default;
    expect(scenario.executor).toBe('constant-vus');
    expect(scenario.vus).toBe(20);
    expect(scenario.duration).toBe('30s');
    expect(options.tags).toEqual({ test_suite: 'load' });
    expect(options.thresholds).toEqual({
      http_req_failed: ['rate<0.01'],
      checks: ['rate>0.99'],
      http_req_duration: ['p(95)<3000', 'p(99)<5000'],
      pizza_recommendation_duration: ['p(95)<3000'],
      rating_submission_duration: ['p(95)<3000'],
      business_flow_success: ['rate>0.99'],
    });
    expect(options.setupTimeout).toBe('2m');
    expect(options.teardownTimeout).toBe('30s');
    expect(options.summaryTrendStats).toEqual([
      'avg',
      'min',
      'med',
      'max',
      'p(90)',
      'p(95)',
      'p(99)',
    ]);
  });

  it('builds the smoke, stress, spike and soak profiles', () => {
    const smoke = (buildOptions('smoke', publicEnv).scenarios as unknown as ScenarioMap).default;
    expect(smoke).toEqual({
      executor: 'shared-iterations',
      vus: 1,
      iterations: 1,
      maxDuration: '30s',
    });

    const stress = (buildOptions('stress', publicEnv).scenarios as unknown as ScenarioMap).default;
    expect(stress).toEqual({
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 30 },
        { duration: '1m', target: 30 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '15s',
    });

    const spike = (buildOptions('spike', publicEnv).scenarios as unknown as ScenarioMap).default;
    expect(spike).toEqual({
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: 5 },
        { duration: '20s', target: 25 },
        { duration: '20s', target: 5 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '15s',
    });

    const soak = (buildOptions('soak', publicEnv).scenarios as unknown as ScenarioMap).default;
    expect(soak).toEqual({
      executor: 'constant-vus',
      vus: 5,
      duration: '5m',
      gracefulStop: '30s',
    });
  });

  it('refuses public plans over the guard limits', () => {
    expect(() => buildOptions('load', { ...publicEnv, vusOverride: 100 })).toThrow(
      /Refusing to run/,
    );
    expect(() => buildOptions('soak', { ...publicEnv, durationOverride: '10m' })).toThrow(
      /Refusing to run/,
    );
  });

  it('allows overrides on non-public targets and with allowPublicLoad', () => {
    const local = buildOptions('load', {
      ...publicEnv,
      baseUrl: 'http://localhost:3333',
      vusOverride: 100,
    });
    expect((local.scenarios as unknown as ScenarioMap).default.vus).toBe(100);
    expect(() =>
      buildOptions('load', { ...publicEnv, vusOverride: 100, allowPublicLoad: true }),
    ).not.toThrow();
  });
});
