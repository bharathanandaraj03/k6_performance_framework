import { parseUrl } from './url.ts';

export const PUBLIC_HOST = 'quickpizza.grafana.com';
export const PUBLIC_MAX_PEAK_VUS = 50;
export const PUBLIC_MAX_DURATION_SECONDS = 300;

export interface LoadPlan {
  baseUrl: string;
  peakVus: number;
  totalDurationSeconds: number;
  allowPublicLoad: boolean;
}

/**
 * Returns true only when `baseUrl` points at the shared public QuickPizza
 * instance. Hostnames are compared exactly (case-insensitive, optional single
 * trailing dot) so lookalike subdomains and suffixes are never classified as
 * public.
 */
export function isPublicTarget(baseUrl: string): boolean {
  const parsed = parseUrl(baseUrl);
  if (!parsed) {
    throw new Error(`Invalid base URL "${baseUrl}"`);
  }
  const hostname = parsed.hostname.replace(/\.$/, '');
  return hostname === PUBLIC_HOST;
}

/**
 * Refuses load plans that exceed the public QuickPizza instance's etiquette
 * limits unless the caller explicitly opted out via ALLOW_PUBLIC_LOAD=true.
 */
export function assertPublicLoadSafe(plan: LoadPlan): void {
  if (!Number.isInteger(plan.peakVus) || plan.peakVus < 1) {
    throw new Error(`Invalid load plan: peak VUs must be a positive integer (got ${plan.peakVus})`);
  }
  if (!Number.isFinite(plan.totalDurationSeconds) || plan.totalDurationSeconds <= 0) {
    throw new Error(
      `Invalid load plan: total duration must be a positive number of seconds (got ${plan.totalDurationSeconds})`,
    );
  }

  const isPublic = isPublicTarget(plan.baseUrl);
  if (!isPublic || plan.allowPublicLoad) {
    return;
  }

  if (
    plan.peakVus > PUBLIC_MAX_PEAK_VUS ||
    plan.totalDurationSeconds > PUBLIC_MAX_DURATION_SECONDS
  ) {
    throw new Error(
      `Refusing to run against the public QuickPizza instance (${PUBLIC_HOST}): it allows at most ` +
        `${PUBLIC_MAX_PEAK_VUS} peak VUs and ${PUBLIC_MAX_DURATION_SECONDS / 60} minutes per run ` +
        `(requested: ${plan.peakVus} peak VUs, ${plan.totalDurationSeconds} s). ` +
        `Use a local QuickPizza (BASE_URL=http://localhost:3333) or set ALLOW_PUBLIC_LOAD=true to override.`,
    );
  }
}
