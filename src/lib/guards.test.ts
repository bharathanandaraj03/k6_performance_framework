import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertPublicLoadSafe, isPublicTarget } from './guards.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

const publicPlan = {
  baseUrl: 'https://quickpizza.grafana.com',
  peakVus: 10,
  totalDurationSeconds: 60,
  allowPublicLoad: false,
};

describe('isPublicTarget', () => {
  it.each([
    'https://quickpizza.grafana.com',
    'http://quickpizza.grafana.com/',
    'https://QUICKPIZZA.GRAFANA.COM./',
    'https://quickpizza.grafana.com/api/pizza?x=1',
  ])('matches %s', (url) => expect(isPublicTarget(url)).toBe(true));

  it.each([
    'http://localhost:3333',
    'https://quickpizza.grafana.com.evil.test',
    'https://evilquickpizza.grafana.com',
    'https://api.quickpizza.grafana.com',
    'https://grafana.com',
  ])('does not match %s', (url) => expect(isPublicTarget(url)).toBe(false));

  it('throws on invalid URLs', () => {
    expect(() => isPublicTarget('not-a-url')).toThrow(/Invalid base URL/);
  });

  it('classifies hosts without a global URL constructor (k6 runtime)', () => {
    vi.stubGlobal('URL', undefined);
    expect(isPublicTarget('https://QUICKPIZZA.GRAFANA.COM./')).toBe(true);
    expect(isPublicTarget('https://quickpizza.grafana.com/api/pizza?x=1')).toBe(true);
    expect(isPublicTarget('http://localhost:3333')).toBe(false);
    expect(isPublicTarget('https://quickpizza.grafana.com@evil.test')).toBe(false);
    expect(isPublicTarget('https://evil.test@quickpizza.grafana.com')).toBe(true);
    expect(() => isPublicTarget('not-a-url')).toThrow(/Invalid base URL/);
  });
});

describe('assertPublicLoadSafe', () => {
  it('allows plans within public limits, including exact boundaries', () => {
    expect(() =>
      assertPublicLoadSafe({ ...publicPlan, peakVus: 50, totalDurationSeconds: 300 }),
    ).not.toThrow();
  });

  it('refuses 51 peak VUs on the public target with an actionable message', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 51 })).toThrow(
      /Refusing to run.*50 peak VUs.*5 minutes.*51.*ALLOW_PUBLIC_LOAD=true/s,
    );
  });

  it('refuses 301 seconds on the public target', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, totalDurationSeconds: 301 })).toThrow(
      /Refusing to run/,
    );
  });

  it('allows any size on non-public targets', () => {
    expect(() =>
      assertPublicLoadSafe({
        ...publicPlan,
        baseUrl: 'http://localhost:3333',
        peakVus: 500,
        totalDurationSeconds: 3600,
      }),
    ).not.toThrow();
  });

  it('bypasses the guard when allowPublicLoad is true', () => {
    expect(() =>
      assertPublicLoadSafe({
        ...publicPlan,
        peakVus: 200,
        totalDurationSeconds: 600,
        allowPublicLoad: true,
      }),
    ).not.toThrow();
  });

  it('rejects invalid plan values', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 0 })).toThrow(/Invalid load plan/);
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 1.5 })).toThrow(
      /Invalid load plan/,
    );
    expect(() => assertPublicLoadSafe({ ...publicPlan, totalDurationSeconds: NaN })).toThrow(
      /Invalid load plan/,
    );
  });
});
