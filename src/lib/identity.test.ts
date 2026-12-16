import { describe, expect, it } from 'vitest';
import { makeCredentials } from './identity.ts';

describe('makeCredentials', () => {
  it.each([0, Date.now(), 4102444800000])(
    'makes a valid username and password for now=%d',
    (now) => {
      const { username, password } = makeCredentials(now, () => 0.5);
      expect(username.startsWith('k6_')).toBe(true);
      expect(username).toMatch(/^k6_[a-z0-9]+$/);
      expect(username.length).toBeLessThanOrEqual(32);
      expect(password.length).toBeGreaterThan(0);
      expect(password).not.toMatch(/\s/);
    },
  );

  it('is deterministic for the same inputs', () => {
    const first = makeCredentials(123456789, () => 0.42);
    const second = makeCredentials(123456789, () => 0.42);
    expect(first).toEqual(second);
  });

  it('produces different usernames for different random results', () => {
    const a = makeCredentials(123456789, () => 0.1).username;
    const b = makeCredentials(123456789, () => 0.9).username;
    expect(a).not.toBe(b);
  });

  it('clamps out-of-range random values to valid alphanumeric usernames', () => {
    const low = makeCredentials(1000, () => 0).username;
    const high = makeCredentials(1000, () => 1).username;
    expect(low).toMatch(/^k6_[a-z0-9]+$/);
    expect(high).toMatch(/^k6_[a-z0-9]+$/);
    expect(high.length).toBeLessThanOrEqual(32);
  });
});
