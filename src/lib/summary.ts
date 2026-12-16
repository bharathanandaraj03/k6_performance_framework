import type { SuiteName } from '../config/suites.ts';

export interface K6MetricEntry {
  type: string;
  contains?: string;
  values: Record<string, number>;
  thresholds?: Record<string, { ok: boolean }>;
}

export interface K6SummaryData {
  metrics: Record<string, K6MetricEntry>;
  state?: { testRunDurationMs?: number };
  setup_data?: { runId?: string };
  [key: string]: unknown;
}

export interface SummaryMeta {
  suite: SuiteName;
  target: string;
  runId: string;
}

export interface SummaryThreshold {
  metric: string;
  threshold: string;
  ok: boolean;
}

export interface SummaryJson {
  suite: SuiteName;
  target: string;
  runId: string;
  passed: boolean;
  durationMs: number;
  thresholds: SummaryThreshold[];
  metrics: Record<string, number | null>;
}

function metricValue(data: K6SummaryData, metric: string, value: string): number | null {
  const raw = data.metrics[metric]?.values[value];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

function formatPercent(value: number | null): string {
  if (value === null) return 'n/a';
  return `${(value * 100).toFixed(2)}%`;
}

function formatMs(value: number | null): string {
  if (value === null) return 'n/a';
  return `${value.toFixed(1)} ms`;
}

function formatCount(value: number | null): string {
  if (value === null) return 'n/a';
  return String(Math.round(value));
}

export function extractSummaryJson(data: K6SummaryData, meta: SummaryMeta): SummaryJson {
  const thresholds: SummaryThreshold[] = [];
  for (const [metric, entry] of Object.entries(data.metrics)) {
    for (const [threshold, result] of Object.entries(entry.thresholds ?? {})) {
      thresholds.push({ metric, threshold, ok: result.ok });
    }
  }

  return {
    suite: meta.suite,
    target: meta.target,
    runId: meta.runId,
    passed: thresholds.every((threshold) => threshold.ok),
    durationMs: data.state?.testRunDurationMs ?? 0,
    thresholds,
    metrics: {
      http_requests_count: metricValue(data, 'http_reqs', 'count'),
      http_req_failed_rate: metricValue(data, 'http_req_failed', 'rate'),
      checks_rate: metricValue(data, 'checks', 'rate'),
      http_req_duration_p95_ms: metricValue(data, 'http_req_duration', 'p(95)'),
      http_req_duration_p99_ms: metricValue(data, 'http_req_duration', 'p(99)'),
      business_flow_success_rate: metricValue(data, 'business_flow_success', 'rate'),
      business_flow_duration_p95_ms: metricValue(data, 'business_flow_duration', 'p(95)'),
      pizza_recommendation_duration_p95_ms: metricValue(
        data,
        'pizza_recommendation_duration',
        'p(95)',
      ),
      rating_submission_duration_p95_ms: metricValue(data, 'rating_submission_duration', 'p(95)'),
      pizzas_generated_count: metricValue(data, 'pizzas_generated', 'count'),
      ratings_submitted_count: metricValue(data, 'ratings_submitted', 'count'),
    },
  };
}

export function formatMarkdownSummary(data: K6SummaryData, meta: SummaryMeta): string {
  const summary = extractSummaryJson(data, meta);
  const durationSeconds = (summary.durationMs / 1000).toFixed(1);
  const rows: Array<[string, string]> = [
    ['HTTP requests', formatCount(summary.metrics.http_requests_count)],
    ['HTTP request failed rate', formatPercent(summary.metrics.http_req_failed_rate)],
    ['Checks pass rate', formatPercent(summary.metrics.checks_rate)],
    ['HTTP request duration p95', formatMs(summary.metrics.http_req_duration_p95_ms)],
    ['HTTP request duration p99', formatMs(summary.metrics.http_req_duration_p99_ms)],
    ['Business flow success', formatPercent(summary.metrics.business_flow_success_rate)],
    ['Business flow duration p95', formatMs(summary.metrics.business_flow_duration_p95_ms)],
    ['Pizza recommendation p95', formatMs(summary.metrics.pizza_recommendation_duration_p95_ms)],
    ['Rating submission p95', formatMs(summary.metrics.rating_submission_duration_p95_ms)],
    ['Pizzas generated', formatCount(summary.metrics.pizzas_generated_count)],
    ['Ratings submitted', formatCount(summary.metrics.ratings_submitted_count)],
  ];

  const thresholdRows =
    summary.thresholds.length > 0
      ? summary.thresholds.map(
          (threshold) =>
            `| ${threshold.metric} | ${threshold.threshold} | ${threshold.ok ? 'PASS' : 'FAIL'} |`,
        )
      : ['| - | - | - |'];

  return [
    `# k6 ${summary.suite} test summary`,
    '',
    `- **Target:** ${summary.target}`,
    `- **Run ID:** ${summary.runId}`,
    `- **Duration:** ${durationSeconds} s`,
    `- **Result:** ${summary.passed ? 'PASS' : 'FAIL'}`,
    '',
    '## Key metrics',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    ...rows.map(([label, value]) => `| ${label} | ${value} |`),
    '',
    '## Thresholds',
    '',
    '| Metric | Threshold | Result |',
    '| --- | --- | --- |',
    ...thresholdRows,
    '',
  ].join('\n');
}
