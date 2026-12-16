# k6 smoke test summary

- **Target:** http://localhost:3333
- **Run ID:** k6_mxqao09ttn0s55mz
- **Duration:** 2.7 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 8 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 64.4 ms |
| HTTP request duration p99 | 65.1 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 2516.0 ms |
| Pizza recommendation p95 | 42.9 ms |
| Rating submission p95 | 22.5 ms |
| Pizzas generated | 1 |
| Ratings submitted | 1 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| business_flow_success | rate==1 | PASS |
| rating_submission_duration | p(95)<3000 | PASS |
| checks | rate==1 | PASS |
| pizza_recommendation_duration | p(95)<3000 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| http_req_failed | rate==0 | PASS |
