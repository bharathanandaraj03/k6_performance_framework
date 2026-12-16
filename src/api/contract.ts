import { check } from 'k6';
import http from 'k6/http';
import { apiUrl, postJson } from './http.ts';

export function runContractChecks(baseUrl: string): void {
  const healthRes = http.get(apiUrl(baseUrl, '/healthz'), {
    tags: { name: 'GET /healthz', step: 'contract_check', journey: 'contract' },
  });
  check(healthRes, {
    'healthz responds 200': (r) => r.status === 200,
  });

  const unauthenticatedPizzaRes = postJson(
    apiUrl(baseUrl, '/api/pizza'),
    {
      maxCaloriesPerSlice: 800,
      mustBeVegetarian: false,
      excludedIngredients: [],
      excludedTools: [],
      maxNumberOfToppings: 5,
      minNumberOfToppings: 2,
    },
    {
      tags: {
        name: 'POST /api/pizza (unauthenticated)',
        step: 'contract_check',
        journey: 'contract',
      },
      expectedStatuses: [401],
    },
  );
  check(unauthenticatedPizzaRes, {
    'unauthenticated pizza request is rejected (401)': (r) => r.status === 401,
  });

  const invalidLoginRes = postJson(
    apiUrl(baseUrl, '/api/users/token/login'),
    { username: 'k6_invalid_user_probe', password: 'wrong-password' },
    {
      tags: {
        name: 'POST /api/users/token/login (invalid)',
        step: 'contract_check',
        journey: 'contract',
      },
      expectedStatuses: [401],
    },
  );
  check(invalidLoginRes, {
    'login with wrong credentials is rejected (401)': (r) => r.status === 401,
  });
}
