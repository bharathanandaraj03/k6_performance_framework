import { sleep } from 'k6';
import type { Response } from 'k6/http';
import type { AuthSession } from '../domain/types.ts';
import { postJson as postJsonRequest, type ApiRequestOptions } from './http.ts';
import {
  createSession as createSessionCore,
  logout as logoutCore,
  type SessionDeps,
  type SessionRequestOptions,
  type SessionResponse,
} from './session.ts';

function adaptResponse(res: Response): SessionResponse {
  return {
    status: res.status,
    body: typeof res.body === 'string' ? res.body : '',
    json<T = unknown>(): T | null {
      try {
        return res.json() as unknown as T;
      } catch {
        return null;
      }
    },
  };
}

const k6Deps: SessionDeps = {
  postJson(url: string, body: unknown, options?: SessionRequestOptions): SessionResponse {
    return adaptResponse(postJsonRequest(url, body, options as ApiRequestOptions | undefined));
  },
  sleep: (seconds: number) => sleep(seconds),
  now: () => Date.now(),
  random: Math.random,
};

export function createSession(baseUrl: string): AuthSession {
  return createSessionCore(baseUrl, k6Deps);
}

export function logout(baseUrl: string, token: string): void {
  logoutCore(baseUrl, token, k6Deps);
}
