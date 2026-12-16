# k6 Performance Testing Framework — Portfolio Design

- Date: 2026-12-16
- Status: Draft for approval
- Repo: `k6_performance_framework` (greenfield, `main` has no commits yet)

## 1. Intent and why

Build a portfolio-grade k6 performance-testing framework that proves expertise as a
performance tester and is compelling to two audiences:

- **Hiring managers / tech leads**: framework architecture, reusable modules, type
  safety, quality gates in CI, observability depth, and documentation of trade-offs.
- **Freelance clients**: realistic business scenarios, clear results, downloadable
  reports, and a live dashboard walkthrough they can follow with zero accounts.

The reviewer should be able to clone the repo and get a meaningful result in a few
minutes, without credentials, paid services, or a private API.

## 2. Target system

Default target: `https://quickpizza.grafana.com` (public QuickPizza demo, explicitly
provided for small-scale k6 tests). `BASE_URL` overrides the target.

Facts established from QuickPizza's repo, OpenAPI spec, and live probes:

- API surface includes: `POST /api/pizza` (pizza recommendation, authenticated),
  `POST /api/ratings` (authenticated), `POST /api/users` (register),
  `POST /api/users/token/login` (returns `{ token }`), `POST /api/users/token/logout`,
  `GET /healthz`, `GET /ready`, plus catalog/config/echo endpoints.
- Auth header format: `Authorization: token <token>`; token is 16 chars.
- Public instance is eventually consistent: a freshly registered user's login
  returned `401` briefly, then `200` a few seconds later. Pre-seeded example users
  (`user1` / `quickpizza`) return `401` on the public instance.
- Public instance is for small-scale load only (per its README). The official
  QuickPizza k6 examples use up to 50 VUs for 5s.
- Local QuickPizza runs in Docker (`ghcr.io/grafana/quickpizza-local:latest`, port
  3333), enabling deterministic CI and heavier local load tests.

## 3. Goals

- One-command reviewer experience: run a smoke or load test and get a terminal
  summary, HTML report, and Markdown/JSON summary.
- A real framework, not loose scripts: typed config, domain API client layer,
  reusable journey, data-driven inputs, shared thresholds, custom metrics.
- Five test types sharing one journey: smoke, load, stress, spike, soak.
- Thresholds as code (SLOs), tailored per test type, with clear pass/fail behavior.
- Multi-layer results: built-in k6 web dashboard + exported HTML report, custom
  `handleSummary` output (Markdown + JSON + stdout), optional Prometheus + Grafana
  stack with a provisioned k6 dashboard and a repeatable screenshot.
- CI on GitHub Actions: typecheck, format check, unit tests on PR/push; smoke test
  against local QuickPizza container; scheduled/manual load test against the public
  target publishing report artifacts and a job summary; optional manual workflow to
  publish the latest HTML report to GitHub Pages for an external showcase link.
- Excellent README: badges, architecture diagram, quick start, test-type table,
  config reference, sample results, design decisions, and a "use this with your own
  API" section.

## 4. Non-goals

- Not a k6 extension or custom xk6 binary; no Go plugins.
- No k6 Browser (UI) tests in v1 — API/HTTP only. Documented as a future extension.
- No k6 Cloud / Grafana Cloud account requirement; everything demo-able locally.
- No Kubernetes, Terraform, or cloud infrastructure provisioning.
- Not a load test of the public QuickPizza at production scale.

## 5. Anti-goals (failure conditions)

- Requires secrets, accounts, or a private API to demo.
- Fails out of the box on a fresh clone because of flaky dependence on pre-seeded
  public accounts, fixed pizza IDs, or external timing.
- A pile of disconnected scripts with no shared architecture or docs.
- Results only visible in a CI log; no artifacts a client can open.
- Over-engineered to the point a reviewer cannot grasp it in five minutes.

## 6. Constraints

- k6 **v1.0+** baseline (README / docs). CI pins a tested version (**v2.4.0**,
  confirmed latest release at design time). Local dev machine currently has k6
  v0.55.2; scripts must be verified locally and any v1/v2-only feature must be
  checked against the pinned CI version via Docker (`grafana/k6`).
- TypeScript, run natively by k6. Node 22+ for tooling (dev machine has Node 26).
- Must work on Windows, macOS, and Linux. Any ergonomic wrapper must be
  cross-platform (Node CLI, not bash env-prefix scripts or Makefile-only).
- Repo will be public. No secrets; local observability credentials only.
- Docker available locally (26.1.4), so local QuickPizza, Prometheus + Grafana, and
  screenshots can be verified for real. Reference verification runs use the pinned
  `grafana/k6:2.4.0` Docker image; the developer's installed k6 v0.55.2 is left
  untouched (the runner honors a `K6_BIN` override, and local v0.55.2 compatibility
  is kept wherever free).
- Everything in §8 is in scope for this build; "optional" only means a reviewer does
  not need the observability stack or GitHub Pages to use the framework.

## 7. Approaches considered

1. **Self-contained showcase (chosen)** — TS k6 framework targeting QuickPizza by
   default, built-in web dashboard/HTML export, optional Docker Compose
   observability stack, GitHub Actions, strong docs. Trades a bit more repo content
   for a fully reproducible demo and visible depth.
2. **Grafana Cloud / k6 Cloud-first** — hosted dashboards only; requires accounts,
   cannot be reproduced offline, and public load is constrained. Rejected as primary.
3. **Framework-library-only** — nice code review but weak client demo, no
   dashboards/reports to show at a glance. Rejected as primary.

## 8. Architecture and design

### 8.1 Repository layout (indicative)

```
k6_performance_framework/
├─ src/
│  ├─ config/
│  │  ├─ env.ts                 # typed env parsing + defaults
│  │  ├─ options.ts             # per-suite k6 options builders
│  │  ├─ thresholds.ts          # SLO threshold definitions per suite
│  │  └─ safety.ts              # public-target load guard
│  ├─ api/
│  │  ├─ http.ts                # request helper: JSON, auth, tags, checks
│  │  ├─ auth.ts                # setup(): register unique user + login retry; logout
│  │  ├─ pizza.ts               # pizza recommendation call
│  │  └─ ratings.ts             # rating submission call
│  ├─ journeys/
│  │  └─ order-pizza.ts         # generate pizza -> think -> rate -> think
│  ├─ metrics/
│  │  └─ custom.ts              # Trend/Counter/Rate registration
│  ├─ reporting/
│  │  └─ summary.ts             # handleSummary -> stdout, JSON, Markdown
│  └─ lib/
│     ├─ data.ts                # pure restriction/rating pickers (unit tested)
│     ├─ guards.ts              # pure public-target safety logic (unit tested)
│     └─ format.ts              # pure formatting helpers (unit tested)
├─ tests/                       # k6 entry points
│  ├─ smoke.ts
│  ├─ load.ts
│  ├─ stress.ts
│  ├─ spike.ts
│  └─ soak.ts
├─ data/
│  └─ pizza-restrictions.json   # restriction presets (SharedArray)
├─ scripts/
│  └─ run.mjs                   # cross-platform runner around k6
├─ observability/
│  ├─ docker-compose.yml        # Prometheus + Grafana (and local QuickPizza)
│  ├─ prometheus.yml
│  └─ grafana/                  # provisioning + k6 dashboard JSON
├─ .github/workflows/
│  ├─ ci.yml                    # PR/push: checks + local smoke
│  ├─ load.yml                  # schedule/manual: public load + artifacts
│  └─ publish-report.yml        # manual: deploy latest report to Pages
├─ docs/
│  ├─ samples/                  # real screenshots of report/dashboard
│  └─ superpowers/specs/        # this design doc
├─ reports/                     # generated output (gitignored)
├─ package.json, package-lock.json, tsconfig.json, vitest.config.ts
├─ .prettierrc, .prettierignore, .gitignore, .env.example
├─ README.md, LICENSE (MIT)
```

### 8.2 Configuration

- `BASE_URL`: default `https://quickpizza.grafana.com`.
- `VUS`, `DURATION` (and suite-specific knobs if needed): override suite defaults;
  each suite has safe defaults documented in README.
- `PROMETHEUS_RW_URL` (or runner `--prometheus`): enables Prometheus remote-write
  output.
- `ALLOW_PUBLIC_LOAD=true`: opt-out of the public-target safety guard.
- Runner (Node, `scripts/run.mjs`) loads `.env` if present (Node `loadEnvFile`),
  checks k6 exists on PATH (actionable error if not), sets dashboard/report env vars,
  spawns k6 with `-e` pass-through, propagates exit code. Raw `k6 run tests/<suite>.ts`
  also works without the runner. Suite names map to npm scripts:
  `smoke`, `load`, `stress`, `spike`, `soak`, plus `typecheck`, `test`, `format`,
  `format:check`.

### 8.3 Auth and resilience

- `setup()` runs once per test run:
  1. Generate a unique username (e.g., `k6_<base36 timestamp><random suffix>`,
     ≤32 chars) and password.
  2. `POST /api/users`; expect `201`. If username conflict (`400`), retry with a
     fresh username (small bounded retries).
  3. `POST /api/users/token/login` with retry/backoff (e.g., up to 6 attempts, 1s
     apart) to absorb the public instance's registration→login propagation delay.
     Expect `200` and a `token`.
  4. Return `{ token, username, runId }` as setup data for VUs.
- `teardown()` calls `POST /api/users/token/logout` with the token (best effort,
  does not fail the run if it errors).
- No dependence on pre-seeded users or fixed pizza IDs.
- No fixed `sleep` before starting tests beyond what setup needs.

### 8.4 Journey and checks

Per iteration (VU), wrapped in a `group` and titled with tags:

1. Pick a random restriction preset from `data/pizza-restrictions.json`
   (data-driven, validated against the OpenAPI restrictions schema).
2. `POST /api/pizza` with `Authorization: token <token>` and restriction body.
   - Check: status `200`; body has `pizza.id`, `pizza.name`, non-empty
     `pizza.ingredients`, and `pizza.dough`.
   - Record `pizza_recommendation_duration` Trend (ms) and increment
     `pizzas_generated` Counter.
3. Think time (randomized ~0.5–1.5s).
4. `POST /api/ratings` with `{ pizza_id, stars }` (stars drawn from 1–5 or a
   weighted happy-path set; exact field names verified against OpenAPI).
   - Check: status `201` and response contains a rating identifier.
   - Record `rating_submission_duration` Trend (ms), increment `ratings_submitted`
     Counter.
5. Think time.
6. Record `business_flow_duration` Trend and `business_flow_success` Rate
   (success = all checks in the iteration passed).

Smoke suite additionally runs contract/negative checks (with
`http.expectedStatuses` so expected 4xx do not pollute `http_req_failed`):
`GET /healthz` → 200; `POST /api/pizza` without auth → 401; login with wrong
password → 401.

### 8.5 Custom metrics and tags

- Trends: `pizza_recommendation_duration`, `rating_submission_duration`,
  `business_flow_duration` (ms).
- Counters: `pizzas_generated`, `ratings_submitted`.
- Rate: `business_flow_success`.
- Requests tagged (`name`, `step`, `journey`) so built-in metrics can be sliced per
  step (e.g., `http_req_duration{step:pizza_recommendation}`).

### 8.6 Suite profiles and illustrative SLO thresholds

Thresholds live in code (`src/config/thresholds.ts`), derived per suite. Values are
starting SLOs, tuned against real observations and documented as illustrative.

| Suite  | Default profile (public-safe)                                                    | Thresholds (initial) |
|--------|----------------------------------------------------------------------------------|----------------------|
| smoke  | 1 VU, 1 iteration (journey + contract checks)                                    | `http_req_failed==0`, `checks==100%`, `p95<1000ms`, step trends `p95<800ms` |
| load   | 10 VUs, 1m constant                                                              | `http_req_failed<1%`, `checks>99%`, `p95<1000ms`, `p99<2500ms`, step trends `p95<800ms`, `business_flow_success>99%` |
| stress | ramp 0→30 VUs (1m), hold 1m, down 30s                                            | `http_req_failed<2%`, `checks>98%`, `p95<1500ms` |
| spike  | baseline 5 VUs 20s → spike 25 VUs 20s → back to 5 VUs 20s                        | `http_req_failed<2%`, `checks>98%`, `p95<1500ms` |
| soak   | 5 VUs, 5m (override `DURATION` longer on local/authorized targets)               | `http_req_failed<1%`, `checks>99%`, `p95<1000ms`, step trends `p95<800ms` |

### 8.7 Public-target safety guard

- Pure function (unit tested) evaluates target host, suite profile, overrides:
  - If host is `quickpizza.grafana.com` and (`effective peak VUs > 50` OR
    `planned duration > 5 minutes`) and `ALLOW_PUBLIC_LOAD !== 'true'`: abort before
    traffic with a clear message explaining how to use a local target or opt out.
- All default profiles above satisfy the guard, so every suite is runnable
  out-of-the-box against the public target. README recommends local QuickPizza for
  heavier or longer tests.
- Runner surfaces the guard error cleanly (non-zero exit).

### 8.8 Reporting

- **HTML report**: built-in k6 web dashboard export via
  `K6_WEB_DASHBOARD=true` + `K6_WEB_DASHBOARD_EXPORT=reports/<suite>-report.html`
  (runner sets these; dashboard port disabled in CI to avoid hanging).
- **Summary**: custom `handleSummary` in `src/reporting/summary.ts` returning:
  - `stdout`: human-readable terminal summary,
  - `reports/<run>.summary.json`: structured metrics/threshold results,
  - `reports/<run>.summary.md`: concise Markdown (suite, target, run ID, key
    percentiles, checks, threshold pass/fail) suitable for CI job summaries.
- `reports/` is gitignored; selected real outputs/screenshots are copied to
  `docs/samples/` for the README.

### 8.9 Optional observability stack (`observability/`)

- `docker-compose.yml` with:
  - `prometheus` (remote-write receiver enabled, port 9090),
  - `grafana` (port 3000, anonymous admin access for local demo, provisioned
    Prometheus datasource + provisioned k6 dashboard JSON),
  - `quickpizza` local target (port 3333) for deterministic/heavier tests.
- k6 → Prometheus via `K6_PROMETHEUS_RW_SERVER_URL=http://localhost:9090/api/v1/write`
  and `-o experimental-prometheus-rw` (runner `--prometheus`), with trend stats
  `p(95),p(99),avg,max` to populate the dashboard.
- Dashboard panels: request rate, error rate, VU count, duration percentiles
  (p95/p99), checks rate, custom business trends and counters.
- Verified locally with Docker; screenshot goes in `docs/samples/`.

### 8.10 CI (GitHub Actions)

- `ci.yml` (push/PR):
  1. Node 22 + `npm ci`;
  2. `npm run format:check`, `npm run typecheck`, `npm test` (vitest);
  3. Start local QuickPizza container; run smoke suite against it (deterministic, no
     third-party dependency in PR CI) — hard threshold gate;
  4. Upload smoke HTML report + summaries as artifacts (always, even on failure).
- `load.yml`:
  - weekly `schedule`: runs the load suite against a local QuickPizza container on
    the runner (deterministic regression, hard threshold gate) — never an unattended
    recurring job against the public third-party host;
  - `workflow_dispatch` inputs (suite, base URL defaulting to the public target,
    optional VUs/duration overrides): runs the chosen suite against the chosen
    target. Threshold breaches fail the workflow (k6 exit code propagates) while
    HTML report, summaries, and `$GITHUB_STEP_SUMMARY` are always published.
- `publish-report.yml` (manual): deploys the latest report artifact/site to GitHub
  Pages for a permanent external showcase link; documented as opt-in (requires
  Pages enabled on the repo).
- k6 installed via official `grafana/setup-k6-action` pinned to v2.4.0 (fallback:
  `grafana/k6` Docker image if the action/version is unavailable at build time;
  verified during implementation).

### 8.11 Tooling and unit tests

- TypeScript `strict`, `tsc --noEmit` via `npm run typecheck`.
- Prettier check only (no ESLint noise).
- Vitest unit tests for pure modules that do not import k6 runtime modules:
  public-target guard logic, restriction/star pickers (seeded/randomized pure
  functions), summary Markdown formatter. Target: the safety-critical/algorithmic
  pieces, not coverage theater.
- `@types/k6` for typings.

### 8.12 Documentation

- **README**: hero, badges (CI), "what this demonstrates", architecture diagram,
  quick start (public smoke, local load), test-type table, configuration reference,
  reports and dashboards with real screenshots, CI overview, design decisions and
  trade-offs, extending/adapting to your own API, local observability setup, repo
  structure, limitations, license.
- **docs/samples/**: real HTML report sample (or link), dashboard screenshot, CI job
  summary screenshot.
- `.env.example` documenting every variable.

## 9. Decisions made by the builder (my calls — check these)

- TypeScript over JavaScript; k6 v1.0+ baseline, CI pinned to v2.4.0.
- QuickPizza public default target plus local QuickPizza container for CI/heavy runs
  (no custom mock API).
- Single shared journey across all suites; smoke additionally runs contract checks.
- Setup registers one unique run user per test run and retries login; logout in
  teardown. Tokens shared across VUs rather than per-VU logins (keeps public footprint
  low and avoids propagation race; auth correctness is still validated in setup and
  smoke negative checks).
- Runner is a small cross-platform Node CLI (`scripts/run.mjs`) rather than
  bash/Makefile scripts; raw `k6 run` remains first-class.
- Custom `handleSummary` produces Markdown + JSON in addition to the built-in HTML
  dashboard report.
- Prometheus + Grafana (not InfluxDB) for the optional observability stack, using
  `experimental-prometheus-rw`.
- Initial SLO numbers are illustrative defaults, tuned after first real runs against
  the public target and local container.
- MIT license.

## 10. Left to the builder / to verify during implementation

- Exact response schemas and status codes for pizza/ratings via OpenAPI and live
  probes (e.g., rating response identifier field; valid restriction ranges/presets;
  whether any additional authenticated GET is worth including).
- Verify local QuickPizza container supports the same auth flow; verify k6 version
  feature compatibility with the pinned `grafana/k6:2.4.0` Docker image (and keep
  installed v0.55.2 working where free) — especially TS bundling, `handleSummary`,
  dashboard export flags, `expectedStatuses`, and Prometheus output flag name.
- Tune default profiles and thresholds after observing real latency from the public
  target; keep them conservative and documented.
- Compose provisioning details and dashboard JSON composition; capture screenshots.
- Confirm GitHub Actions syntax and the setup-k6-action pinned version; CI cannot be
  executed end-to-end locally, so workflow steps are mirrored by local commands.
- Decide whether to include sample report HTML in `docs/samples/` (or link via Pages)
  based on file size.
- Create initial commit(s); confirm git author config for the repo before committing.

## 11. Pending user decision (side effects outside the local repo)

The repo has an `origin` remote configured and `gh` is authenticated on this machine.
Pushing to the public GitHub repo, enabling GitHub Pages, and dispatching workflows
are external side effects awaiting the user's explicit go-ahead. If approved, the
build will end with pushed commit(s), a green `ci.yml` run on GitHub, and verification
of `load.yml`/`publish-report.yml` against the live repository; otherwise the build
stops at committed local files with workflows validated by mirrored local steps.
