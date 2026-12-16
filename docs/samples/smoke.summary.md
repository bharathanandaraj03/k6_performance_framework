# k6 smoke test summary

- **Target:** https://quickpizza.grafana.com
- **Run ID:** k6_mxqaogcufyjhiysc
- **Duration:** 6.7 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 8 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 496.4 ms |
| HTTP request duration p99 | 562.9 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 3058.0 ms |
| Pizza recommendation p95 | 342.0 ms |
| Rating submission p95 | 306.2 ms |
| Pizzas generated | 1 |
| Ratings submitted | 1 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| checks | rate==1 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| business_flow_success | rate==1 | PASS |
| pizza_recommendation_duration | p(95)<3000 | PASS |
| rating_submission_duration | p(95)<3000 | PASS |
| http_req_failed | rate==0 | PASS |
