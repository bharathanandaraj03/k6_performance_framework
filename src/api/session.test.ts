import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_POLICY,
  createSession,
  logout,
  type SessionDeps,
  type SessionRequestOptions,
  type SessionResponse,
} from './session.ts';

const response = (status: number, body: unknown = {}): SessionResponse => ({
  status,
  body: JSON.stringify(body),
  json: <T>() => body as T,
});

type Responder = (url: string, body: unknown, options?: SessionRequestOptions) => SessionResponse;

function setup(responder: Responder) {
  const postJson = vi.fn(responder);
  const sleep = vi.fn();
  let tick = 0;
  const random = vi.fn(() => {
    tick += 1;
    return (tick % 10) / 10;
  });
  const deps: SessionDeps = {
    postJson,
    sleep,
    now: () => 1700000000000,
    random,
  };
  return { deps, postJson, sleep };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AUTH_POLICY', () => {
  it('defines bounded register and login retries', () => {
    expect(AUTH_POLICY).toEqual({
      maxRegisterAttempts: 3,
      maxLoginAttempts: 6,
      loginRetryDelaySeconds: 1,
    });
  });
});

describe('createSession', () => {
  it('registers and logs in on the happy path without sleeping', () => {
    const { deps, postJson, sleep } = setup((url) =>
      url.endsWith('/api/users') ? response(201, {}) : response(200, { token: 'abc123' }),
    );

    const session = createSession('https://quickpizza.grafana.com', deps);

    expect(session.token).toBe('abc123');
    const registerBody = postJson.mock.calls[0][1] as { username: string; password: string };
    expect(session.username).toBe(registerBody.username);
    expect(session.runId).toBe(session.username);
    expect(postJson).toHaveBeenCalledTimes(2);
    expect(postJson.mock.calls[0][0]).toBe('https://quickpizza.grafana.com/api/users');
    expect(postJson.mock.calls[0][2]).toEqual({
      tags: { step: 'register', journey: 'session' },
      expectedStatuses: [201, 400],
    });
    expect(postJson.mock.calls[1][0]).toBe('https://quickpizza.grafana.com/api/users/token/login');
    expect(postJson.mock.calls[1][1]).toEqual(registerBody);
    expect(postJson.mock.calls[1][2]).toEqual({
      tags: { step: 'login', journey: 'session' },
      expectedStatuses: [200, 401],
    });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries login after transient 401s from propagation delay', () => {
    let loginCalls = 0;
    const { deps, sleep } = setup((url) => {
      if (url.endsWith('/api/users')) return response(201);
      loginCalls += 1;
      return loginCalls < 3 ? response(401) : response(200, { token: 'abc123' });
    });

    const session = createSession('https://quickpizza.grafana.com', deps);

    expect(session.token).toBe('abc123');
    expect(loginCalls).toBe(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenNthCalledWith(1, 1);
    expect(sleep).toHaveBeenNthCalledWith(2, 1);
  });

  it('throws after exhausting login attempts on persistent 401', () => {
    const { deps, postJson, sleep } = setup((url) =>
      url.endsWith('/api/users') ? response(201) : response(401),
    );

    expect(() => createSession('https://quickpizza.grafana.com', deps)).toThrow(
      /Login for .* failed after 6 attempts/,
    );
    const loginCalls = postJson.mock.calls.filter(([url]) =>
      url.endsWith('/api/users/token/login'),
    );
    expect(loginCalls).toHaveLength(6);
    expect(sleep).toHaveBeenCalledTimes(5);
  });

  it('retries registration with fresh credentials after a 400', () => {
    let registerCalls = 0;
    const { deps, postJson } = setup((url) => {
      if (url.endsWith('/api/users')) {
        registerCalls += 1;
        return registerCalls === 1 ? response(400) : response(201);
      }
      return response(200, { token: 'tok' });
    });

    const session = createSession('https://quickpizza.grafana.com', deps);

    const registerBodies = postJson.mock.calls
      .filter(([url]) => url.endsWith('/api/users'))
      .map(([, body]) => body as { username: string });
    expect(registerBodies).toHaveLength(2);
    expect(registerBodies[0].username).not.toBe(registerBodies[1].username);

    const loginCall = postJson.mock.calls.find(([url]) => url.endsWith('/api/users/token/login'));
    const loginBody = loginCall?.[1] as { username: string };
    expect(loginBody.username).toBe(registerBodies[1].username);
    expect(session.username).toBe(registerBodies[1].username);
  });

  it('throws after exhausting registration attempts on persistent 400', () => {
    const { deps, postJson, sleep } = setup(() => response(400));

    expect(() => createSession('https://quickpizza.grafana.com', deps)).toThrow(
      /Could not register a unique user after 3 attempts/,
    );
    expect(postJson.mock.calls.filter(([url]) => url.endsWith('/api/users'))).toHaveLength(3);
    expect(postJson.mock.calls.some(([url]) => url.endsWith('/api/users/token/login'))).toBe(false);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('fails immediately on unexpected registration status', () => {
    const { deps, postJson } = setup(() => response(500, { error: 'boom' }));

    expect(() => createSession('https://quickpizza.grafana.com', deps)).toThrow(
      /Registration for .* failed with unexpected HTTP 500/,
    );
    expect(postJson).toHaveBeenCalledTimes(1);
  });

  it('fails when login returns 200 without a token', () => {
    const { deps } = setup((url) =>
      url.endsWith('/api/users') ? response(201) : response(200, {}),
    );

    expect(() => createSession('https://quickpizza.grafana.com', deps)).toThrow(
      /returned 200 without a token/,
    );
  });
});

describe('logout', () => {
  it('posts to the logout endpoint with the token', () => {
    const { deps, postJson } = setup(() => response(200));

    logout('https://quickpizza.grafana.com', 'tok-123', deps);

    expect(postJson).toHaveBeenCalledTimes(1);
    expect(postJson.mock.calls[0][0]).toBe('https://quickpizza.grafana.com/api/users/token/logout');
    expect(postJson.mock.calls[0][1]).toEqual({});
    expect(postJson.mock.calls[0][2]).toEqual({
      token: 'tok-123',
      tags: { step: 'logout', journey: 'session' },
      expectedStatuses: [200, 401],
    });
  });

  it('warns without throwing when logout returns a non-200 status', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { deps } = setup(() => response(500));

    expect(() => logout('https://quickpizza.grafana.com', 'tok-123', deps)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('warns without throwing when the logout request throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { deps } = setup(() => {
      throw new Error('network down');
    });

    expect(() => logout('https://quickpizza.grafana.com', 'tok-123', deps)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
