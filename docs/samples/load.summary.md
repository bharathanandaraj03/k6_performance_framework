# k6 load test summary

- **Target:** https://quickpizza.grafana.com
- **Run ID:** k6_mxqaomo67kq0c986
- **Duration:** 65.2 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 461 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 499.2 ms |
| HTTP request duration p99 | 586.3 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 3314.2 ms |
| Pizza recommendation p95 | 520.4 ms |
| Rating submission p95 | 455.3 ms |
| Pizzas generated | 229 |
| Ratings submitted | 229 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| rating_submission_duration | p(95)<3000 | PASS |
| http_req_failed | rate<0.01 | PASS |
| pizza_recommendation_duration | p(95)<3000 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| http_req_duration | p(99)<5000 | PASS |
| business_flow_success | rate>0.99 | PASS |
| checks | rate>0.99 | PASS |
