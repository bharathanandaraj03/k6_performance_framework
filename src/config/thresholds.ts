import type { SuiteName } from './suites.ts';

/**
 * Illustrative SLO thresholds per suite. They are starting values and can be
 * tuned from real observations against the target under test.
 */
export function thresholdsFor(suite: SuiteName): Record<string, string[]> {
  switch (suite) {
    case 'smoke':
      return {
        http_req_failed: ['rate==0'],
        checks: ['rate==1'],
        http_req_duration: ['p(95)<3000'],
        pizza_recommendation_duration: ['p(95)<3000'],
        rating_submission_duration: ['p(95)<3000'],
        business_flow_success: ['rate==1'],
      };
    case 'load':
    case 'soak':
      return {
        http_req_failed: ['rate<0.01'],
        checks: ['rate>0.99'],
        http_req_duration: ['p(95)<3000', 'p(99)<5000'],
        pizza_recommendation_duration: ['p(95)<3000'],
        rating_submission_duration: ['p(95)<3000'],
        business_flow_success: ['rate>0.99'],
      };
    case 'stress':
    case 'spike':
      return {
        http_req_failed: ['rate<0.02'],
        checks: ['rate>0.98'],
        http_req_duration: ['p(95)<3000'],
        business_flow_success: ['rate>0.98'],
      };
  }
}
