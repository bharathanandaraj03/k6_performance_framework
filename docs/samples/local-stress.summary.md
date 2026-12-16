# k6 stress test summary

- **Target:** http://localhost:3333
- **Run ID:** k6_mxqaawl3k7dhdk7r
- **Duration:** 152.6 s
- **Result:** PASS

## Key metrics

| Metric | Value |
| --- | --- |
| HTTP requests | 3075 |
| HTTP request failed rate | 0.00% |
| Checks pass rate | 100.00% |
| HTTP request duration p95 | 110.2 ms |
| HTTP request duration p99 | 127.6 ms |
| Business flow success | 100.00% |
| Business flow duration p95 | 2748.3 ms |
| Pizza recommendation p95 | 116.9 ms |
| Rating submission p95 | 16.4 ms |
| Pizzas generated | 1536 |
| Ratings submitted | 1536 |

## Thresholds

| Metric | Threshold | Result |
| --- | --- | --- |
| business_flow_success | rate>0.98 | PASS |
| http_req_duration | p(95)<3000 | PASS |
| checks | rate>0.98 | PASS |
| http_req_failed | rate<0.02 | PASS |
