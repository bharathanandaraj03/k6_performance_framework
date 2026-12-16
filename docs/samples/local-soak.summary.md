# k6 soak test summary

- **Target:** http://localhost:3333
- **Run ID:** k6_mxqafre2iu9tkbvi
- **Duration:** 302.1 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 1453 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 117.5 ms |
| HTTP request duration p99 | 133.9 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 2774.2 ms |
| Pizza recommendation p95 | 124.0 ms |
| Rating submission p95 | 21.6 ms |
| Pizzas generated | 725 |
| Ratings submitted | 725 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| http_req_duration | p(99)<5000 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| http_req_failed | rate<0.01 | PASS |
| business_flow_success | rate>0.99 | PASS |
| checks | rate>0.99 | PASS |
| pizza_recommendation_duration | p(95)<3000 | PASS |
| rating_submission_duration | p(95)<3000 | PASS |
