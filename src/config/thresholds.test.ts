import { describe, expect, it } from 'vitest';
import { thresholdsFor } from './thresholds.ts';

const loadThresholds = {
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
  http_req_duration: ['p(95)<3000', 'p(99)<5000'],
  pizza_recommendation_duration: ['p(95)<3000'],
  rating_submission_duration: ['p(95)<3000'],
  business_flow_success: ['rate>0.99'],
};

describe('thresholdsFor', () => {
  it('defines strict smoke thresholds', () => {
    expect(thresholdsFor('smoke')).toEqual({
      http_req_failed: ['rate==0'],
      checks: ['rate==1'],
      http_req_duration: ['p(95)<3000'],
      pizza_recommendation_duration: ['p(95)<3000'],
      rating_submission_duration: ['p(95)<3000'],
      business_flow_success: ['rate==1'],
    });
  });

  it('defines load thresholds', () => {
    expect(thresholdsFor('load')).toEqual(loadThresholds);
  });

  it('defines stress thresholds', () => {
    expect(thresholdsFor('stress')).toEqual({
      http_req_failed: ['rate<0.02'],
      checks: ['rate>0.98'],
      http_req_duration: ['p(95)<3000'],
      business_flow_success: ['rate>0.98'],
    });
  });

  it('defines spike thresholds', () => {
    expect(thresholdsFor('spike')).toEqual({
      http_req_failed: ['rate<0.02'],
      checks: ['rate>0.98'],
      http_req_duration: ['p(95)<3000'],
      business_flow_success: ['rate>0.98'],
    });
  });

  it('defines soak thresholds identical to load', () => {
    expect(thresholdsFor('soak')).toEqual(loadThresholds);
  });

  it('returns fresh objects each call', () => {
    const first = thresholdsFor('load');
    first.http_req_duration.push('p(99)<9999');
    first.http_req_failed.length = 0;
    expect(thresholdsFor('load')).toEqual(loadThresholds);
  });
});
