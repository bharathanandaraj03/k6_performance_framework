import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BASE_URL, normalizeBaseUrl, readEnv } from './env.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('normalizeBaseUrl', () => {
  it('strips trailing slashes and normalizes', () => {
    expect(normalizeBaseUrl('https://quickpizza.grafana.com///')).toBe(
      'https://quickpizza.grafana.com',
    );
    expect(normalizeBaseUrl('HTTP://LocalHost:3333/')).toBe('http://localhost:3333');
  });
  it.each(['not-a-url', 'ftp://example.com', ''])('rejects %j', (raw) => {
    expect(() => normalizeBaseUrl(raw)).toThrow(/Invalid BASE_URL/);
  });
  it('works without a global URL constructor (k6 runtime)', () => {
    vi.stubGlobal('URL', undefined);
    expect(normalizeBaseUrl('HTTP://LocalHost:3333/')).toBe('http://localhost:3333');
    expect(normalizeBaseUrl('https://quickpizza.grafana.com///')).toBe(
      'https://quickpizza.grafana.com',
    );
  });
  it.each([
    'not-a-url',
    'ftp://example.com',
    '',
    'https://',
    'http://exa mple.com',
    'http://example.com:99999',
  ])('rejects %j without a global URL constructor', (raw) => {
    vi.stubGlobal('URL', undefined);
    expect(() => normalizeBaseUrl(raw)).toThrow(/Invalid BASE_URL/);
  });
});

describe('readEnv', () => {
  it('uses defaults when env is empty', () => {
    expect(readEnv({})).toEqual({
      baseUrl: DEFAULT_BASE_URL,
      allowPublicLoad: false,
      vusOverride: undefined,
      durationOverride: undefined,
    });
  });
  it('reads and normalizes overrides', () => {
    expect(
      readEnv({
        BASE_URL: 'http://localhost:3333/',
        ALLOW_PUBLIC_LOAD: 'true',
        VUS: '20',
        DURATION: '30s',
      }),
    ).toEqual({
      baseUrl: 'http://localhost:3333',
      allowPublicLoad: true,
      vusOverride: 20,
      durationOverride: '30s',
    });
  });
  it('normalizes whitespace out of DURATION for k6 scenario durations', () => {
    expect(readEnv({ DURATION: ' 1m 30s ' }).durationOverride).toBe('1m30s');
  });
  it('only treats exact "true" as allow', () => {
    expect(readEnv({ ALLOW_PUBLIC_LOAD: 'yes' }).allowPublicLoad).toBe(false);
  });
  it.each(['0', '-1', 'abc', '1.5', '10vus'])('rejects invalid VUS %j', (VUS) => {
    expect(() => readEnv({ VUS })).toThrow(/Invalid VUS/);
  });
  it('rejects invalid DURATION', () => {
    expect(() => readEnv({ DURATION: 'garbage' })).toThrow(/Invalid duration/);
  });
});
