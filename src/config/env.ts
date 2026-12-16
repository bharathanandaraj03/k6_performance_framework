import { parseDurationSeconds } from '../lib/duration.ts';

export const DEFAULT_BASE_URL = 'https://quickpizza.grafana.com';

export interface RuntimeEnv {
  baseUrl: string;
  allowPublicLoad: boolean;
  vusOverride?: number;
  durationOverride?: string;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Invalid BASE_URL "${raw}": must be a valid absolute URL`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Invalid BASE_URL "${raw}": only http and https are supported`);
  }
  return url.toString().replace(/\/+$/, '');
}

export function readEnv(env: Record<string, string | undefined> = __ENV): RuntimeEnv {
  const baseUrl = normalizeBaseUrl(env.BASE_URL ?? DEFAULT_BASE_URL);
  const allowPublicLoad = env.ALLOW_PUBLIC_LOAD === 'true';

  let vusOverride: number | undefined;
  if (env.VUS !== undefined && env.VUS !== '') {
    if (!/^\d+$/.test(env.VUS) || Number(env.VUS) < 1) {
      throw new Error(`Invalid VUS "${env.VUS}": must be a positive integer`);
    }
    vusOverride = Number(env.VUS);
  }

  let durationOverride: string | undefined;
  if (env.DURATION !== undefined && env.DURATION !== '') {
    parseDurationSeconds(env.DURATION);
    durationOverride = env.DURATION.trim();
  }

  return { baseUrl, allowPublicLoad, vusOverride, durationOverride };
}
