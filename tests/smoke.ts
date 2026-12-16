import { createSession, logout } from '../src/api/auth.ts';
import { runContractChecks } from '../src/api/contract.ts';
import { readEnv } from '../src/config/env.ts';
import { buildOptions } from '../src/config/options.ts';
import type { AuthSession } from '../src/domain/types.ts';
import { orderPizzaJourney } from '../src/journeys/order-pizza.ts';
import type { K6SummaryData } from '../src/lib/summary.ts';
import { summaryFor } from '../src/reporting/summary.ts';

const env = readEnv();
export const options = buildOptions('smoke', env);

export function setup(): AuthSession {
  return createSession(env.baseUrl);
}

export function teardown(session: AuthSession): void {
  if (session?.token) logout(env.baseUrl, session.token);
}

export default function (session: AuthSession): void {
  orderPizzaJourney(env.baseUrl, session);
  runContractChecks(env.baseUrl);
}

export function handleSummary(data: K6SummaryData): Record<string, string> {
  return summaryFor('smoke', data);
}
