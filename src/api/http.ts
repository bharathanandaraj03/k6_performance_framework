import http from 'k6/http';
import type { Params, Response } from 'k6/http';

export interface ApiRequestOptions {
  token?: string;
  tags?: Record<string, string>;
  expectedStatuses?: number[];
}

export function apiUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function buildParams(options: ApiRequestOptions = {}): Params {
  const params: Params = {
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `token ${options.token}` } : {}),
    },
  };
  if (options.tags) {
    params.tags = options.tags;
  }
  if (options.expectedStatuses) {
    params.responseCallback = http.expectedStatuses(...options.expectedStatuses);
  }
  return params;
}

export function postJson(url: string, body: unknown, options?: ApiRequestOptions): Response {
  return http.post(url, JSON.stringify(body), buildParams(options));
}

export function getJson(url: string, options?: ApiRequestOptions): Response {
  return http.get(url, buildParams(options));
}

export function parseJson<T>(res: Response): T | null {
  try {
    return res.json() as unknown as T;
  } catch {
    return null;
  }
}
