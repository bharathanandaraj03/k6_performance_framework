# k6 Performance Framework

[![CI](https://github.com/bharathanandaraj03/k6_performance_framework/actions/workflows/ci.yml/badge.svg)](https://github.com/bharathanandaraj03/k6_performance_framework/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A portfolio-grade **k6 + TypeScript** performance-testing framework built around a realistic
QuickPizza user journey, with SLO thresholds as code, layered reporting (terminal, Markdown, JSON,
built-in HTML dashboard), an optional Prometheus + Grafana stack, and pragmatic GitHub Actions
quality gates.

It runs out of the box against Grafana's public QuickPizza demo (`https://quickpizza.grafana.com`,
small-scale load only) and switches to a local QuickPizza container for deterministic CI and heavier
runs.

---

## What this demonstrates

- **Framework architecture, not loose scripts** — typed config and options builders, a domain API
  client layer, a shared user journey, data-driven inputs, custom metrics, and reporting are cleanly
  separated under `src/`; the five suite entry points in `tests/` stay tiny.
- **Auth resilience for a real shared demo instance** — `setup()` registers a unique user per run,
  retries login to absorb public-instance propagation delay, shares the token across VUs, and logs
  out on a best-effort basis in `teardown()`.
- **SLOs and thresholds as code** — per-suite thresholds live in `src/config/thresholds.ts`,
  surfaced in every summary and enforced as the process exit code.
- **Safety guard for a public target** — refuses load plans above 50 peak VUs or 5 minutes on
  `quickpizza.grafana.com` unless `ALLOW_PUBLIC_LOAD=true` is explicitly set; lookalike hosts are
  never treated as public.
- **Observability depth** — optional Docker Compose stack with local QuickPizza, Prometheus remote
  write, provisioned Grafana datasource, and an 8-panel k6 dashboard captured from a real run.
- **CI quality gates** — format check, strict typecheck, and unit tests on pushes to `main` and on
  pull requests, plus a deterministic local-QuickPizza smoke test, scheduled local load regression,
  and manual report publishing.
- **Reproducible local runs** — one cross-platform Node runner works on Windows, macOS, and Linux;
  no runtime dependencies, no accounts, no secrets.

---

## Architecture

```mermaid
flowchart LR
  subgraph Suites["tests/ (k6 entry points)"]
    SM[smoke.ts]
    LD[load.ts]
    ST[stress.ts]
    SP[spike.ts]
    SO[soak.ts]
  end

  subgraph Framework["src/ (shared framework)"]
    CFG[config/env + profiles + options + thresholds]
    SAFE[lib/guards public-target guard]
    AUTH[api/auth setup user + retry login]
    JOURNEY[journeys/order-pizza]
    API[api/http + pizza + ratings + contract]
    DATA[data/pizza-restrictions.json]
    METRICS[metrics/custom.ts]
    REPORT[reporting/summary.ts]
  end

  subgraph Targets
    PUBLIC[Public QuickPizza<br/>quickpizza.grafana.com]
    LOCAL[Local QuickPizza<br/>localhost:3333]
  end

  subgraph Observability["Optional observability stack"]
    PROM[Prometheus :9090]
    GRAF[Grafana :3000<br/>k6 Performance Overview]
  end

  Suites --> CFG --> SAFE
  Suites --> AUTH --> API
  Suites --> JOURNEY --> API
  JOURNEY --> DATA
  JOURNEY --> METRICS
  Suites --> REPORT
  API --> Target
  Target --> PUBLIC
  Target --> LOCAL
  Suites -. "--prometheus" .-> PROM --> GRAF --> Observability
```

**Pipeline:** `tests/<suite>.ts` → `readEnv()` + `buildOptions(suite, env)` (public guard, profile,
thresholds) → `setup()` registers/logs in a unique user → each VU runs `orderPizzaJourney()` (pick
restrictions → `POST /api/pizza` → think → `POST /api/ratings` → think) with checks, tags and custom
metrics → `handleSummary()` writes stdout, `reports/<suite>.summary.md`,
`reports/<suite>.summary.json`, while the runner exports `reports/<suite>-report.html`. Optional
`--prometheus` streams metrics to Prometheus for Grafana.

---

## Quick start

**Requirements:** Node.js 22+ and k6 **v1.0+** (verified with k6 **v2.4.0**; CI pins v2.4.0).
`reports/` is created automatically. If `k6` on `PATH` is older, set `K6_BIN` to a v1.0+ executable;
the runner fails with an actionable message instead of running an unsupported version.

```bash
npm ci
npm run smoke
```

`npm run smoke` targets the public QuickPizza demo by default: 1 VU, 1 iteration, one order flow
plus contract/negative checks (health check, unauthenticated pizza request rejected, bad login
rejected). It takes a few seconds and is safe small-scale etiquette.

### Run against a local QuickPizza instead (recommended for load, stress, spike, soak)

Start QuickPizza on port 3333 using the Compose stack (also starts Prometheus/Grafana):

```bash
npm run observability:up
# Grafana is at http://localhost:3000 (admin/admin, local demo only)
```

Or start only the QuickPizza container with Docker:

```bash
docker run -d --name quickpizza -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest
```

Then point the runner at it:

```bash
npm run smoke -- --target http://localhost:3333
npm run load -- --target http://localhost:3333
```

Runner options:

```text
node scripts/run.mjs <smoke|load|stress|spike|soak> [options]

  --target <url>         Target base URL (sets BASE_URL)
  --vus <n>              Virtual users override (load/soak only)
  --duration <dur>       Duration override, e.g. 30s or 2m (load/soak only)
  --prometheus           Stream metrics to Prometheus (experimental-prometheus-rw)
  --live-dashboard       Keep k6's live web dashboard bound to a port
  --no-report            Skip the HTML report export
  --allow-public-load    Bypass the public QuickPizza load guard
  -h, --help             Show usage
```

Raw `k6 run tests/<suite>.ts` also works if you set the needed environment variables yourself; the
runner just makes the common paths consistent across shells.

---

## Suites

All suites share the same `orderPizzaJourney`; thresholds live in `src/config/thresholds.ts`.

| Suite    | Purpose                              | Default profile                                                   | Thresholds (illustrative SLOs)                                                                                                                       | When to run                                           |
| -------- | ------------------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `smoke`  | Fast confidence + contract checks    | 1 VU, 1 iteration (≤30s)                                          | `http_req_failed == 0`, `checks == 100%`, `business_flow_success == 100%`, `http_req_duration p95 < 3000ms`, step trends `p95 < 3000ms`              | Every PR/commit and after deploys                     |
| `load`   | Expected steady traffic              | 10 VUs for 1m (`VUS`/`DURATION` override)                         | `http_req_failed < 1%`, `checks > 99%`, `business_flow_success > 99%`, `http_req_duration p95 < 3000ms` & `p99 < 5000ms`, step trends `p95 < 3000ms` | Pre-release, weekly local regression                  |
| `stress` | Find behavior beyond expected load   | Ramp 0→30 VUs (1m), hold 30 VUs (1m), down (30s)                  | `http_req_failed < 2%`, `checks > 98%`, `business_flow_success > 98%`, `http_req_duration p95 < 3000ms`                                              | Before capacity changes, on a controlled target       |
| `spike`  | Sudden traffic burst and recovery    | Ramp 0→5 (20s) → 25 (20s) → 5 (20s) → 0 (10s)                     | `http_req_failed < 2%`, `checks > 98%`, `business_flow_success > 98%`, `http_req_duration p95 < 3000ms`                                              | Before launches/events, on a controlled target        |
| `soak`   | Sustained stability / leak detection | 5 VUs for 5m (`VUS`/`DURATION` override; consider longer locally) | Same as `load`: error/check/flow gates, `http_req_duration p95 < 3000ms` & `p99 < 5000ms`, step trends `p95 < 3000ms`                                | Nightly or on demand against local/authorized targets |

**Overrides:** `--vus` / `--duration` (and `VUS` / `DURATION`) apply to `load` and `soak` only.

**Public-target guard:** on `quickpizza.grafana.com`, plans above **50 peak VUs** or **300 seconds**
are rejected before any traffic unless `ALLOW_PUBLIC_LOAD=true` is set. Every default profile passes
the guard, so all five suites are runnable out of the box, but the public instance is a shared demo —
use the local container for heavy, long, or repeated runs. `--allow-public-load` is a deliberate
override, not a default. No scheduled workflow runs load tests against the public host.

### Why the latency thresholds are 3000ms p95

The SLO values are intentionally illustrative and were tuned from real runs, not copied from a
textbook. The public QuickPizza demo is a shared instance whose latency varies substantially:

- Public `smoke`: HTTP p95 ranged from ~338ms to ~626ms on passing runs, but one run spiked to
  **1533ms** HTTP p95 / **2045ms** pizza p95 while still returning 0% failed requests and 100%
  checks.
- Public `load`: passing runs measured HTTP p95 of ~499–955ms, while other runs breached the initial
  1000ms/800ms thresholds at **1358ms** and **1788ms** HTTP p95 (p99 up to ~4271ms, pizza/rating
  p95 up to ~2279ms), again with **0% failed requests and 100% checks/flow success**.
- Local QuickPizza is consistently fast: ~110–120ms p95 across load/stress/spike/soak (see the real
  `docs/samples/local-*.summary.md` runs), comfortably below the thresholds.

To keep the showcase's hard gates meaningful but not flaky against a shared public demo, latency
thresholds were tuned to `p95 < 3000ms` (and `p99 < 5000ms` for load/soak) while keeping error,
check, and business-flow-success thresholds strict. On a controlled environment you should tighten
these to match your own SLOs.

---

## Configuration

Environment variables can be set in the shell or in a repo-root `.env` file (loaded automatically by
`scripts/run.mjs` via Node's `process.loadEnvFile`). See `.env.example`.

| Variable                       | Default                               | Purpose                                                                                                                 |
| ------------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `BASE_URL`                     | `https://quickpizza.grafana.com`      | Target base URL (`http`/`https` only; normalized). `--target` sets it.                                                  |
| `VUS`                          | suite default                         | Override VUs for `load`/`soak` (`--vus` sets it). Positive integer.                                                     |
| `DURATION`                     | suite default                         | Override duration for `load`/`soak` (`--duration` sets it), e.g. `30s`, `2m`, `1h`.                                     |
| `ALLOW_PUBLIC_LOAD`            | `false`                               | Set to `true` to bypass the public-target guard (50 VUs / 300s). `--allow-public-load` sets it.                         |
| `K6_BIN`                       | `k6` on `PATH`                        | Path to the k6 executable; the runner requires k6 **v1.0+**.                                                            |
| `PROMETHEUS_RW_URL`            | `http://localhost:9090/api/v1/write`  | Remote-write endpoint used by `--prometheus` when `K6_PROMETHEUS_RW_SERVER_URL` is not already set.                     |
| `K6_PROMETHEUS_RW_SERVER_URL`  | runner default above                  | k6 native remote-write endpoint (takes precedence if already set).                                                      |
| `K6_PROMETHEUS_RW_TREND_STATS` | `p(95),p(99),avg,max` (set by runner) | Trend stats exported by k6 remote-write so the Grafana panels have percentiles.                                         |
| `K6_WEB_DASHBOARD`             | `true` (set by runner)                | Enables k6 built-in web dashboard/export. Not set by the runner when `--no-report` is passed.                           |
| `K6_WEB_DASHBOARD_PERIOD`      | `500ms` (set by runner)               | HTML report sampling period.                                                                                            |
| `K6_WEB_DASHBOARD_EXPORT`      | `reports/<suite>-report.html`         | Path for the exported HTML report.                                                                                      |
| `K6_WEB_DASHBOARD_PORT`        | `-1` (set by runner)                  | Disables the live local port during normal runs; `--live-dashboard` leaves it unset so k6 can serve the live dashboard. |
| `GRAFANA_PORT`                 | `3000`                                | Host port mapped to Grafana in Compose (use e.g. `3001` if port 3000 is already taken).                                 |

Root npm scripts in `package.json`: `smoke`, `load`, `stress`, `spike`, `soak`, `typecheck`,
`test`, `format`, `format:check`, `observability:up`, `observability:down`.

---

## Reporting

Every run produces layered results (all under the gitignored `reports/` directory unless noted):

- **Terminal** — k6's native summary plus a Markdown summary printed to stdout from
  `handleSummary()`.
- **Markdown summary** — `reports/<suite>.summary.md`: suite, target, run ID, duration, key
  metrics, and a table of every threshold with PASS/FAIL.
- **JSON summary** — `reports/<suite>.summary.json`: structured `passed` flag, duration,
  flattened threshold results, and numeric metrics for automation.
- **HTML report** — `reports/<suite>-report.html`: k6's built-in web dashboard report with
  time-series charts (written by the runner on passing and failing threshold runs alike, unless
  `--no-report`).

Custom metrics recorded per journey iteration: `pizza_recommendation_duration`,
`rating_submission_duration`, `business_flow_duration` (Trends, ms), `pizzas_generated`,
`ratings_submitted` (Counters), and `business_flow_success` (Rate). Requests are tagged with
`name`, `step`, and `journey` so built-in metrics can be sliced per step.

### Sample output

Excerpt from a real public run ([`docs/samples/load.summary.md`](docs/samples/load.summary.md)):

```markdown
# k6 load test summary

- **Target:** https://quickpizza.grafana.com
- **Run ID:** k6_mxqaomo67kq0c986
- **Duration:** 65.2 s
- **Result:** PASS

| Metric                    | Value    |
| ------------------------- | -------- |
| HTTP requests             | 461      |
| HTTP request failed rate  | 0.00%    |
| Checks pass rate          | 100.00%  |
| HTTP request duration p95 | 499.2 ms |
| HTTP request duration p99 | 586.3 ms |
| Business flow success     | 100.00%  |
| Pizza recommendation p95  | 520.4 ms |
| Rating submission p95     | 455.3 ms |
| Pizzas generated          | 229      |
| Ratings submitted         | 229      |
```

Real sample files in [`docs/samples/`](docs/samples):

- [`smoke.summary.md`](docs/samples/smoke.summary.md) — public smoke run.
- [`load.summary.md`](docs/samples/load.summary.md) / [`load.summary.json`](docs/samples/load.summary.json)
  — public load run.
- [`local-smoke.summary.md`](docs/samples/local-smoke.summary.md),
  [`local-load.summary.md`](docs/samples/local-load.summary.md),
  [`local-stress.summary.md`](docs/samples/local-stress.summary.md),
  [`local-spike.summary.md`](docs/samples/local-spike.summary.md),
  [`local-soak.summary.md`](docs/samples/local-soak.summary.md) — all five suites against the local
  QuickPizza container.
- [`html-report.png`](docs/samples/html-report.png) — captured from the real exported k6 HTML
  report.
- [`observability-dashboard.png`](docs/samples/observability-dashboard.png) — captured from the
  provisioned Grafana dashboard with live metrics.

![k6 HTML report](docs/samples/html-report.png)

> **Known limitation:** `--prometheus` uses k6's `experimental-prometheus-rw` output, which emits a
> deprecation warning and is intended to be replaced by OpenTelemetry output in future k6 versions.
> The runner isolates this flag so migration is a small change.

---

## Observability (optional)

Everything runs locally in Docker Compose; no cloud accounts are required.

```bash
npm run observability:up
# QuickPizza: http://localhost:3333
# Prometheus: http://localhost:9090
# Grafana:    http://localhost:3000 (admin / admin, local demo credentials)
```

If host port 3000 is already in use (for example by another local Grafana service), pick another
host port for Grafana:

```powershell
# PowerShell
$env:GRAFANA_PORT = '3001'; npm run observability:up
```

```bash
# bash/zsh
GRAFANA_PORT=3001 npm run observability:up
```

Stream a local run into Prometheus and Grafana:

```bash
npm run load -- --target http://localhost:3333 --prometheus
```

`--prometheus` adds `-o experimental-prometheus-rw`, sets `K6_PROMETHEUS_RW_TREND_STATS` to
`p(95),p(99),avg,max`, and defaults `K6_PROMETHEUS_RW_SERVER_URL` to `PROMETHEUS_RW_URL` or
`http://localhost:9090/api/v1/write`.

The provisioned dashboard **k6 Performance Overview** (folder **k6 Performance**, UID
`k6-performance`) has 8 panels:

1. Request rate (`sum(rate(k6_http_reqs_total[30s]))`)
2. Error rate (worst request failed rate)
3. Active VUs
4. Response time p95 / p99 (worst request)
5. Checks pass rate (average across checks)
6. Business flow success rate
7. Business step latency p95 (pizza recommendation and rating submission)
8. Business throughput (pizzas generated/s and ratings submitted/s)

Implementation notes from verification:

- k6 remote-write exports duration trends in **seconds** (e.g. 115.9ms appears as `0.1159`), so the
  latency panels use Grafana unit `s`.
- Tagged series are aggregated with `max()`/`avg()` for readable panels.
- The dashboard is provisioned from a file; after editing
  `observability/grafana/dashboards/k6-performance.json`, restart Grafana to reload it:
  `docker compose -f observability/docker-compose.yml restart grafana`.

![Grafana k6 dashboard](docs/samples/observability-dashboard.png)

Stop and remove the stack containers/network with:

```bash
npm run observability:down
```

---

## CI/CD (GitHub Actions)

Workflows live in `.github/workflows/` and pin actions plus k6 **v2.4.0** via
`grafana/setup-k6-action@v1`. The workflow commands mirror the locally verified steps (Node 22,
local QuickPizza container, k6 v2.4.0). Each job appends its Markdown summary to
`$GITHUB_STEP_SUMMARY` and uploads `reports/` as artifacts; the sample Markdown files in
`docs/samples/` are the same format.

| Workflow             | Triggers                                      | What it does                                                                                                                                                                                                                                                               |
| -------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`             | `push` to `main`, pull requests               | **quality** job (Node 22): `npm ci`, `format:check`, `typecheck`, `test`. **smoke** job: starts local QuickPizza, waits for `/ready`, runs smoke against `http://localhost:3333`, writes the summary to the job summary, uploads `reports/` artifacts.                     |
| `load.yml`           | weekly `schedule`, manual `workflow_dispatch` | **local-load** (schedule only): load suite against local QuickPizza, summary + artifacts. **public-load** (manual only): choose suite, target URL, optional VUs/duration; runs the chosen suite, publishes summary + artifacts. Never an unattended public-host load test. |
| `publish-report.yml` | manual `workflow_dispatch` only               | Runs load against local QuickPizza, assembles `_site` with the HTML report, Markdown summary and an index page, then deploys to GitHub Pages. Requires Pages enabled on the repo (`github-pages` environment); opt-in and not run automatically.                           |

---

## Design decisions and trade-offs

- **One journey shared by all suites.** Smoke/load/stress/spike/soak exercise the same pizza
  recommendation → rating business flow, so thresholds and metrics are comparable. Smoke adds
  contract/negative checks; the trade-off is slightly longer smoke setup, offset by a fast 1-VU run.
- **Setup registers one unique user and retries login.** The public instance is eventually
  consistent (fresh users can briefly get `401` on login), so `AUTH_POLICY` in
  `src/api/session.ts` retries up to 3 registration attempts and up to 6 login attempts, 1s apart;
  the run reuses that token across VUs and logs out best-effort in `teardown()`. This avoids
  per-VU login races and keeps public footprint low.
- **Local container for heavy and CI runs.** The public demo is shared and explicitly meant for
  small-scale tests; deterministic CI and long soak/stress/spike runs go against
  `ghcr.io/grafana/quickpizza-local:latest`. The guard enforces the boundary on the public host.
- **Explicit safety guard in pure code.** `src/lib/guards.ts` + `src/lib/url.ts` are unit-tested,
  including lookalike hostnames, ports, IPv6, and the fact that k6 v2.4.0 has no global WHATWG `URL`
  (`parseUrl` is a small dependency-free parser). `node scripts/run.mjs load --vus 100` exits with
  code 107 and a clear refusal before generating traffic.
- **Reporting layers without extra runtime dependencies.** Built-in k6 HTML export gives rich charts
  for stakeholders; a custom `handleSummary` adds Markdown/JSON for CI summaries and automation.
  The trade-off is that the HTML report only exists when the runner exports it, and raw `k6 run`
  users get the stdout/Markdown/JSON summary but not the HTML file unless they set the dashboard env
  vars.
- **TypeScript strict, Prettier, Vitest, minimal dev dependencies.** Only `typescript`, `@types/k6`,
  `vitest`, and `prettier` are devDependencies; runtime dependencies are zero. Pure modules (URL,
  guards, duration parsing, env, profiles, options, thresholds, data pickers, summary formatter,
  auth/session logic) are unit-tested — currently 116 tests across 11 files.
- **No k6 Browser module in v1.** API/HTTP performance is the focus; browser scenarios are
  documented as future work.
- **Payload quirk handled explicitly.** QuickPizza rejects unknown `name` metadata on
  `POST /api/pizza`; `toRestrictionPayload()` strips preset metadata so presets can stay descriptive
  in `data/pizza-restrictions.json`.
- **Small typed filesystem declaration.** `src/types/node-fs.d.ts` declares the minimal
  `readFileSync` shape used by unit tests instead of adding `@types/node` to the constrained
  devDependency list.

---

## Adapting this framework to your own API

1. **Auth** — replace `src/api/auth.ts` (and the retry/session logic in `src/api/session.ts`) with
   your registration/login/logout endpoints and token header format, adjusting `AUTH_POLICY` if
   needed.
2. **API clients** — update `src/api/pizza.ts`, `src/api/ratings.ts`, and `src/api/http.ts`
   request helpers; keep checks and custom metric boundaries clear. Update `src/api/contract.ts` for
   smoke contract checks.
3. **Journey** — edit `src/journeys/order-pizza.ts` to model your business flow and think times;
   keep iteration success tied to the checks that define a successful flow.
4. **Data** — replace `data/pizza-restrictions.json` and `src/lib/data.ts` pickers with your own
   data-driven inputs.
5. **Metrics and thresholds** — rename/extend metrics in `src/metrics/custom.ts`, then set
   per-suite SLOs in `src/config/thresholds.ts` and update `src/config/profiles.ts` / `options.ts`
   for your traffic profiles. Run a baseline first, then tighten thresholds based on evidence.
6. **Guard/env** — update `PUBLIC_HOST`/limits in `src/lib/guards.ts` if your shared demo host
   differs, and document any new environment variables in `.env.example` and the README.
7. **Tests** — add/extend Vitest tests for pure helpers and update summary expectations if you add
   metrics.

---

## Limitations and future work

- No k6 Browser (UI) scenarios yet; this is an API/HTTP performance framework.
- `experimental-prometheus-rw` is deprecated in favor of OpenTelemetry; migrate by swapping the
  runner output flag/env and adding an OTel collector if needed.
- The public QuickPizza instance is shared, rate-limited by etiquette, and latency-noisy; treat
  those runs as demos and use a controlled/local target for real SLO decisions.
- GitHub Actions workflows are validated statically (YAML parsing) and mirrored by local runs; they
  have not been executed on GitHub from the local build environment. `publish-report.yml` requires
  GitHub Pages to be enabled and is manual-only.
- If host port 3000 is already in use, start Compose with `GRAFANA_PORT=3001` (or another free
  port); the Grafana container still listens on 3000 and only the host mapping changes.
- Thresholds are illustrative defaults tuned for public-demo stability, not production SLOs.
- Auth tokens are shared across VUs by design; if your API requires per-VU sessions or token
  rotation, extend the journey/setup accordingly.
- `node-fs.d.ts` is a minimal local declaration for unit tests rather than a full Node typings setup.

---

## Project structure

```text
k6_performance_framework/
├─ src/
│  ├─ api/              # http helper, auth setup/logout, pizza, ratings, contract checks
│  ├─ config/           # env parsing, profiles, options builder, thresholds, suite names
│  ├─ domain/           # shared domain types (AuthSession, Pizza, Rating, PizzaRestrictions...)
│  ├─ journeys/         # order-pizza.ts shared business journey + think time
│  ├─ lib/              # pure helpers: duration, url parser, guards, data, identity, summary, validate
│  ├─ metrics/          # custom Trends, Counters, Rate
│  ├─ reporting/        # handleSummary wiring for stdout + Markdown + JSON
│  └─ types/            # minimal env/node-fs declarations
├─ tests/               # k6 entry points: smoke.ts, load.ts, stress.ts, spike.ts, soak.ts
├─ data/                # pizza-restrictions.json presets
├─ scripts/             # run.mjs cross-platform k6 runner CLI
├─ observability/       # docker-compose.yml, prometheus.yml, Grafana provisioning + dashboard JSON
├─ .github/workflows/   # ci.yml, load.yml, publish-report.yml
├─ docs/
│  ├─ samples/          # real summary excerpts, HTML report screenshot, Grafana dashboard screenshot
│  └─ superpowers/      # design spec and implementation plan
├─ reports/             # generated reports (gitignored)
├─ package.json, package-lock.json, tsconfig.json, vitest.config.ts
├─ .prettierrc, .prettierignore, .gitignore, .env.example
├─ LICENSE
└─ README.md
```

---

## License

MIT — see [`LICENSE`](LICENSE).

## Credits

- [Grafana QuickPizza](https://quickpizza.grafana.com) demo API and local container
  (`ghcr.io/grafana/quickpizza-local:latest`) for providing a realistic public/local target.
- [Grafana k6](https://k6.io/) for the load-testing runtime and built-in HTML web dashboard.
- [Prometheus](https://prometheus.io/) and [Grafana](https://grafana.com/) for the optional local
  observability stack.
