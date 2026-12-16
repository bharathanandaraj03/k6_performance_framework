import { DEFAULT_BASE_URL, normalizeBaseUrl } from '../config/env.ts';
import type { SuiteName } from '../config/suites.ts';
import { extractSummaryJson, formatMarkdownSummary, type K6SummaryData } from '../lib/summary.ts';

export function summaryFor(suite: SuiteName, data: K6SummaryData): Record<string, string> {
  const meta = {
    suite,
    target: normalizeBaseUrl(__ENV.BASE_URL ?? DEFAULT_BASE_URL),
    runId: data.setup_data?.runId ?? 'n/a',
  };
  const markdown = formatMarkdownSummary(data, meta);
  const json = extractSummaryJson(data, meta);

  return {
    stdout: markdown,
    [`reports/${suite}.summary.json`]: `${JSON.stringify(json, null, 2)}\n`,
    [`reports/${suite}.summary.md`]: markdown,
  };
}
