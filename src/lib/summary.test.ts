import { describe, expect, it } from 'vitest';
import {
  extractSummaryJson,
  formatMarkdownSummary,
  type K6SummaryData,
  type SummaryMeta,
} from './summary.ts';

const data: K6SummaryData = {
  metrics: {
    http_reqs: { type: 'counter', values: { count: 42 } },
    http_req_failed: {
      type: 'rate',
      values: { rate: 0 },
      thresholds: { 'rate<0.01': { ok: true } },
    },
    checks: { type: 'rate', values: { rate: 1 }, thresholds: { 'rate>0.99': { ok: true } } },
    http_req_duration: {
      type: 'trend',
      values: { 'p(95)': 312.47, 'p(99)': 488.12 },
      thresholds: { 'p(95)<1000': { ok: true } },
    },
    business_flow_success: {
      type: 'rate',
      values: { rate: 1 },
      thresholds: { 'rate>0.99': { ok: true } },
    },
    business_flow_duration: { type: 'trend', values: { 'p(95)': 850 } },
    pizza_recommendation_duration: { type: 'trend', values: { 'p(95)': 300 } },
    rating_submission_duration: { type: 'trend', values: { 'p(95)': 250 } },
    pizzas_generated: { type: 'counter', values: { count: 20 } },
    ratings_submitted: { type: 'counter', values: { count: 20 } },
  },
  state: { testRunDurationMs: 61200 },
};

const meta: SummaryMeta = {
  suite: 'load',
  target: 'https://quickpizza.grafana.com',
  runId: 'k6_abc',
};

describe('extractSummaryJson', () => {
  it('flattens thresholds and extracts key metrics', () => {
    const summary = extractSummaryJson(data, meta);

    expect(summary).toMatchObject({
      suite: 'load',
      target: 'https://quickpizza.grafana.com',
      runId: 'k6_abc',
      passed: true,
      durationMs: 61200,
    });
    expect(summary.thresholds).toEqual([
      { metric: 'http_req_failed', threshold: 'rate<0.01', ok: true },
      { metric: 'checks', threshold: 'rate>0.99', ok: true },
      { metric: 'http_req_duration', threshold: 'p(95)<1000', ok: true },
      { metric: 'business_flow_success', threshold: 'rate>0.99', ok: true },
    ]);
    expect(summary.metrics).toMatchObject({
      http_requests_count: 42,
      http_req_failed_rate: 0,
      checks_rate: 1,
      http_req_duration_p95_ms: 312.47,
      http_req_duration_p99_ms: 488.12,
      business_flow_success_rate: 1,
      business_flow_duration_p95_ms: 850,
      pizza_recommendation_duration_p95_ms: 300,
      rating_submission_duration_p95_ms: 250,
      pizzas_generated_count: 20,
      ratings_submitted_count: 20,
    });
  });

  it('marks the run failed when any threshold failed', () => {
    const failing: K6SummaryData = {
      ...data,
      metrics: {
        ...data.metrics,
        http_req_failed: {
          type: 'rate',
          values: { rate: 0.05 },
          thresholds: { 'rate<0.01': { ok: false } },
        },
      },
    };

    const summary = extractSummaryJson(failing, meta);

    expect(summary.passed).toBe(false);
    expect(summary.thresholds).toContainEqual({
      metric: 'http_req_failed',
      threshold: 'rate<0.01',
      ok: false,
    });
  });

  it('returns null for missing metrics and passes with no thresholds', () => {
    const summary = extractSummaryJson({ metrics: {} }, meta);

    expect(summary.passed).toBe(true);
    expect(summary.durationMs).toBe(0);
    expect(summary.thresholds).toEqual([]);
    expect(Object.values(summary.metrics).every((value) => value === null)).toBe(true);
  });
});

describe('formatMarkdownSummary', () => {
  it('renders a passing markdown summary with key metrics and thresholds', () => {
    const markdown = formatMarkdownSummary(data, meta);

    expect(markdown).toContain('# k6 load test summary');
    expect(markdown).toContain('- **Target:** https://quickpizza.grafana.com');
    expect(markdown).toContain('- **Run ID:** k6_abc');
    expect(markdown).toContain('- **Duration:** 61.2 s');
    expect(markdown).toContain('**Result:** PASS');
    expect(markdown).toContain('| HTTP request duration p95 | 312.5 ms |');
    expect(markdown).toContain('| Checks pass rate | 100.00% |');
    expect(markdown).toContain('| http_req_failed | rate<0.01 | PASS |');
  });

  it('shows failing thresholds and n/a for missing metrics', () => {
    const failing: K6SummaryData = {
      metrics: {
        http_req_failed: {
          type: 'rate',
          values: { rate: 0.05 },
          thresholds: { 'rate<0.01': { ok: false } },
        },
      },
    };

    const markdown = formatMarkdownSummary(failing, meta);

    expect(markdown).toContain('**Result:** FAIL');
    expect(markdown).toContain('| rate<0.01 | FAIL |');
    expect(markdown).toContain('| HTTP requests | n/a |');
    expect(markdown).toContain('| HTTP request duration p95 | n/a |');
  });

  it('does not throw when metrics are empty', () => {
    expect(() => formatMarkdownSummary({ metrics: {} }, meta)).not.toThrow();
  });
});
