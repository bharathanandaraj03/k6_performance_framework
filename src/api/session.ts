import type { AuthSession } from '../domain/types.ts';
import { makeCredentials } from '../lib/identity.ts';

export interface SessionResponse {
  status: number;
  body: string;
  json<T = unknown>(): T | null;
}

export interface SessionRequestOptions {
  token?: string;
  tags?: Record<string, string>;
  expectedStatuses?: number[];
}

export interface SessionDeps {
  postJson(url: string, body: unknown, options?: SessionRequestOptions): SessionResponse;
  sleep(seconds: number): void;
  now(): number;
  random(): number;
}

export const AUTH_POLICY = {
  maxRegisterAttempts: 3,
  maxLoginAttempts: 6,
  loginRetryDelaySeconds: 1,
} as const;

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function createSession(baseUrl: string, deps: SessionDeps): AuthSession {
  for (let attempt = 0; attempt < AUTH_POLICY.maxRegisterAttempts; attempt += 1) {
    const credentials = makeCredentials(deps.now() + attempt, deps.random);
    const registerRes = deps.postJson(joinUrl(baseUrl, '/api/users'), credentials, {
      tags: { step: 'register', journey: 'session' },
      expectedStatuses: [201, 400],
    });

    if (registerRes.status === 400) {
      continue;
    }
    if (registerRes.status !== 201) {
      throw new Error(
        `Registration for ${credentials.username} failed with unexpected HTTP ${registerRes.status}: ${registerRes.body}`,
      );
    }

    for (let loginAttempt = 0; loginAttempt < AUTH_POLICY.maxLoginAttempts; loginAttempt += 1) {
      const loginRes = deps.postJson(joinUrl(baseUrl, '/api/users/token/login'), credentials, {
        tags: { step: 'login', journey: 'session' },
        expectedStatuses: [200, 401],
      });

      if (loginRes.status === 401) {
        if (loginAttempt < AUTH_POLICY.maxLoginAttempts - 1) {
          deps.sleep(AUTH_POLICY.loginRetryDelaySeconds);
        }
        continue;
      }
      if (loginRes.status !== 200) {
        throw new Error(
          `Login for ${credentials.username} failed with unexpected HTTP ${loginRes.status}: ${loginRes.body}`,
        );
      }

      const payload = loginRes.json<{ token?: unknown }>();
      const token = payload?.token;
      if (typeof token === 'string' && token.length > 0) {
        return { token, username: credentials.username, runId: credentials.username };
      }
      throw new Error(`Login for ${credentials.username} returned 200 without a token`);
    }

    throw new Error(
      `Login for ${credentials.username} failed after ${AUTH_POLICY.maxLoginAttempts} attempts (HTTP 401)`,
    );
  }

  throw new Error(
    `Could not register a unique user after ${AUTH_POLICY.maxRegisterAttempts} attempts (HTTP 400)`,
  );
}

export function logout(baseUrl: string, token: string, deps: Pick<SessionDeps, 'postJson'>): void {
  try {
    const res = deps.postJson(
      joinUrl(baseUrl, '/api/users/token/logout'),
      {},
      {
        token,
        tags: { step: 'logout', journey: 'session' },
        expectedStatuses: [200, 401],
      },
    );
    if (res.status !== 200) {
      console.warn(`Logout failed with unexpected HTTP ${res.status}: ${res.body}`);
    }
  } catch (error) {
    console.warn(`Logout failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
