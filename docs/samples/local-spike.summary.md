# k6 spike test summary

- **Target:** http://localhost:3333
- **Run ID:** k6_mxqae7jdfqfwx21r
- **Duration:** 70.9 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 683 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 119.1 ms |
| HTTP request duration p99 | 149.5 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 2762.1 ms |
| Pizza recommendation p95 | 125.1 ms |
| Rating submission p95 | 24.6 ms |
| Pizzas generated | 340 |
| Ratings submitted | 340 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| checks | rate>0.98 | PASS |
| http_req_failed | rate<0.02 | PASS |
| business_flow_success | rate>0.98 | PASS |
| http_req_duration | p(95)<3000 | PASS |
