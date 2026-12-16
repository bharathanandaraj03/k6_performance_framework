import type { Response } from 'k6/http';
import type { PizzaRestrictions } from '../domain/types.ts';
import { apiUrl, postJson } from './http.ts';

export function recommendPizza(
  baseUrl: string,
  token: string,
  restrictions: PizzaRestrictions,
): Response {
  return postJson(apiUrl(baseUrl, '/api/pizza'), restrictions, {
    token,
    tags: { name: 'POST /api/pizza', step: 'pizza_recommendation' },
  });
}
