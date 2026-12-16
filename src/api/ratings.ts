import type { Response } from 'k6/http';
import { apiUrl, postJson } from './http.ts';

export function submitRating(
  baseUrl: string,
  token: string,
  pizzaId: number,
  stars: number,
): Response {
  return postJson(
    apiUrl(baseUrl, '/api/ratings'),
    { pizza_id: pizzaId, stars },
    {
      token,
      tags: { name: 'POST /api/ratings', step: 'rating_submission', journey: 'order_pizza' },
    },
  );
}
