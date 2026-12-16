export interface Credentials {
  username: string;
  password: string;
}

function clampedRandom(random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 0.999999;
  return value;
}

function base36Digits(random: () => number, length: number): string {
  return Math.floor(clampedRandom(random) * 36 ** length)
    .toString(36)
    .padStart(length, '0');
}

/**
 * Builds unique, k6-username-safe credentials. Usernames are deterministic for
 * the same `now` and random sequence, at most 32 characters, and contain only
 * lowercase alphanumerics.
 */
export function makeCredentials(now: number, random: () => number): Credentials {
  const timestamp = Math.max(0, Math.floor(now)).toString(36);
  const suffix = base36Digits(random, 8);
  const passwordPart = base36Digits(random, 10);
  return {
    username: `k6_${timestamp}${suffix}`,
    password: `pw_${passwordPart}`,
  };
}
