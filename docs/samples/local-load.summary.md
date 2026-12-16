# k6 load test summary

- **Target:** http://localhost:3333
- **Run ID:** k6_mxqa9jfuvbj9pvjz
- **Duration:** 62.1 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 589 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 113.6 ms |
| HTTP request duration p99 | 143.5 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 2752.0 ms |
| Pizza recommendation p95 | 120.4 ms |
| Rating submission p95 | 13.0 ms |
| Pizzas generated | 293 |
| Ratings submitted | 293 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| business_flow_success | rate>0.99 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| http_req_duration | p(99)<5000 | PASS |
| http_req_failed | rate<0.01 | PASS |
| rating_submission_duration | p(95)<3000 | PASS |
| pizza_recommendation_duration | p(95)<3000 | PASS |
| checks | rate>0.99 | PASS |
