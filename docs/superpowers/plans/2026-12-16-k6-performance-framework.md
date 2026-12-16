# k6 Performance Testing Framework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a portfolio-grade k6 + TypeScript performance-testing framework for QuickPizza (public target by default, local container for deterministic CI/heavy runs) with five suites, SLO thresholds, reports, optional Prometheus+Grafana observability, CI workflows, and a showcase README.

**Architecture:** Entry scripts in `tests/` wire typed config (`src/config/`), thin QuickPizza API clients (`src/api/`), one shared business journey (`src/journeys/order-pizza.ts`), custom metrics (`src/metrics/custom.ts`), and a custom summary (`src/reporting/summary.ts`). Pure, k6-free helper modules under `src/lib/` and config builders carry the logic that is unit tested with Vitest. A small cross-platform Node runner (`scripts/run.mjs`) wraps `k6 run` with reports, env handling, version check, and Prometheus output. Local observability lives in `observability/`.

**Tech Stack:** k6 v2.4.0 (baseline v1.0+, native TypeScript), TypeScript (strict), Node.js 22+ (runner + tooling), Vitest, Prettier, Docker Compose (Prometheus v3.17.0, Grafana 13.2.8, `ghcr.io/grafana/quickpizza-local:latest`), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-16-k6-performance-framework-design.md`

## Global Constraints

- **No remote side effects:** commit locally only. Do NOT `git push`, enable GitHub Pages, dispatch workflows, or modify `origin`/repo settings. User reviews and pushes manually.
- **k6 versions:** baseline k6 v1.0+. CI pins k6 v2.4.0. Do not modify or replace the installed k6 v0.55.2 (`k6.exe` on PATH). For verification use the pinned binary already extracted to `C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe` via `$env:K6_BIN="..."` (or `K6_BIN=...` in other shells). If missing, re-download `k6-v2.4.0-windows-amd64.zip` from GitHub releases and verify against `k6-v2.4.0-checksums.txt`.
- **k6 TypeScript imports:** every relative import in files loaded by k6 MUST include the `.ts` extension (confirmed: k6 cannot resolve extensionless imports). Vitest-only test files also import with `.ts` to match.
- **k6 `open()` paths resolve relative to the calling script file** (confirmed). Journey loads presets with `open('../../data/pizza-restrictions.json')`.
- **`handleSummary` does NOT create parent directories** (confirmed: fails with "path not found"). Commit `reports/.gitkeep`; the runner also `mkdir -p` `reports/`.
- **Dashboard export flags (confirmed working on v2.4.0):** `K6_WEB_DASHBOARD=true`, `K6_WEB_DASHBOARD_PERIOD=500ms`, `K6_WEB_DASHBOARD_EXPORT=reports/<suite>-report.html`, `K6_WEB_DASHBOARD_PORT=-1` (avoids port/hang; omit `-1` only for `--live-dashboard`). Short runs skip export if duration ≤ 3× period; `500ms` period makes normal smoke runs export.
- **Prometheus output:** `-o experimental-prometheus-rw` still works in v2.4.0 (emits deprecation warning; document as known limitation). Env: `K6_PROMETHEUS_RW_SERVER_URL`, `K6_PROMETHEUS_RW_TREND_STATS=p(95),p(99),avg,max`.
- **`__ENV` includes process env plus `-e` flags** (confirmed). `__ENV` typing should come from `@types/k6`; if missing, add `src/types/k6-env.d.ts` declaring `__ENV`.
- **Platform:** runner and npm scripts must work on Windows, macOS, Linux. No bash-only assumptions in package scripts or runner.
- **Prettier:** config `.prettierrc` (`singleQuote: true`, `trailingComma: "all"`, `printWidth: 100`, `semi: true`); `.prettierignore` includes `package-lock.json`, `node_modules/`, `reports/`, `docs/`, `.env`, `coverage/`. Run `npm run format` before commits that add code.
- **Dependencies:** devDependencies only: `typescript`, `@types/k6`, `vitest`, `prettier` (lockfile committed). Node engines `>=22`. No runtime dependencies.
- **License:** MIT, `Copyright (c) 2026 Bharath Anandaraj`.
- **Commits:** conventional commits (`chore:`, `feat:`, `test:`, `ci:`, `docs:`), one per task (more only if a task says so).
- **Default suite values (verbatim):**
  - smoke: 1 VU, 1 shared iteration, `maxDuration: '30s'`, peak 1 / 30s limit.
  - load: 10 VUs, `1m` constant (overrides `VUS`, `DURATION`), peak 10 / 60s default limit.
  - stress: ramping 0→30 over 1m, hold 30 for 1m, down to 0 over 30s (peak 30 / 150s; ignores overrides).
  - spike: ramping 0→5 over 20s → 25 over 20s → 5 over 20s → 0 over 10s (peak 25 / 70s; ignores overrides).
  - soak: 5 VUs, `5m` constant (overrides `VUS`, `DURATION`), peak 5 / 300s default limit.
- **Public guard limits (verbatim):** host `quickpizza.grafana.com` only; max 50 peak VUs and 300 seconds per run; exact limit values allowed; bypass only when `ALLOW_PUBLIC_LOAD=true`.
- **GitHub Actions versions:** `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `grafana/setup-k6-action@v1` (`k6-version: '2.4.0'`), `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`.
- **Docker images:** `prom/prometheus:v3.17.0`, `grafana/grafana:13.2.8`, `ghcr.io/grafana/quickpizza-local:latest`, `grafana/k6:2.4.0` (fallback verification). Grafana local creds `admin`/`admin` + anonymous admin (local demo only; document).
- **Observed public API facts (use these, no re-probing needed):** register `POST /api/users` → 201 `{id, username}`; login `POST /api/users/token/login` → 200 `{token}` or 401; login may 401 for a few seconds after registration (retry); logout `POST /api/users/token/logout` → 200; `POST /api/pizza` authed → 200 `{pizza: {id, name, dough: {id, name}, ingredients: [{name, ...}], tool?}, calories?, vegetarian?}`, unauthenticated → 401; `POST /api/ratings` authed `{pizza_id, stars}` (stars 1–5) → 201 `{id, stars, pizza_id}`; `GET /healthz` → 200; bad login → 401.
- **Docker daemon:** currently not reachable (`dockerDesktopLinuxEngine` pipe missing) though Docker Desktop is installed. Tasks 11–13 attempt to start it (`Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"` then poll `docker info` up to ~180s). If it still cannot start, do not fake results: validate compose files statically, complete everything else, and report the runtime verification gap honestly.

## Review Focus

Failure modes the spec implies but happy-path tests don't naturally cover — each is pinned by a test in the owning task:

1. **Malformed / non-JSON / partial API response bodies** (e.g., 200 with HTML, `{}`, empty ingredients, non-numeric id): journey checks must fail cleanly without throwing away the VU iteration; business flow success records 0. Pinned by `validatePizzaRecommendation` / `validateRating` / `parseJson` tests in Task 5 and their use in Task 7.
2. **Hostile or lookalike target hostnames and case/trailing-dot variants** (e.g., `https://QUICKPIZZA.GRAFANA.COM./`, `quickpizza.grafana.com.evil.test`, `evilquickpizza.grafana.com`, `api.quickpizza.grafana.com`): only exact normalized hostname matches count as public; lookalikes must not be refused or misclassified. Pinned by `isPublicTarget` tests in Task 3.
3. **Invalid config overrides** (`BASE_URL=not-a-url`, `BASE_URL=ftp://x`, `VUS=0`, `VUS=-1`, `VUS=abc`, `VUS=1.5`, `DURATION=garbage`, `DURATION=0s`, `DURATION=5`): fail fast with a clear error and never let `NaN`/0 silently bypass the guard. Pinned by `env.test.ts` + `duration.test.ts` tests in Task 2.
4. **Guard boundary values and bypass** (exactly 50 VUs and 300s allowed; 51 VUs or 301s refused; non-public host unrestricted; `ALLOW_PUBLIC_LOAD=true` bypasses; non-positive/non-integer plan values rejected): pinned by `assertPublicLoadSafe` tests in Task 3 and `buildOptions` test in Task 4.
5. **Auth retry boundaries** (login returns 401 transiently then 200; exhausted retries throw a descriptive error after exactly 6 attempts and 5 sleeps; register 400 (username taken) retries with fresh credentials; register 500 fails immediately; 200 without token fails): pinned by `session.test.ts` tests in Task 6.

---

### Task 1: Project scaffold and tooling

**Files:**
- Create: `package.json`, `package-lock.json` (via install), `tsconfig.json`, `vitest.config.ts`, `.prettierrc`, `.prettierignore`, `.gitignore`, `.env.example`, `reports/.gitkeep`, `LICENSE`
- Include: `src/`, `tests/`, `scripts/`, `data/`, `observability/`, `.github/workflows/`, `docs/samples/` directories created as needed by later tasks (create empty dirs only when a file lands in them).

**Interfaces:**
- Consumes: none.
- Produces: npm scripts `smoke`, `load`, `stress`, `spike`, `soak` (`node scripts/run.mjs <suite>`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `format` (`prettier --write .`), `format:check` (`prettier --check .`), `observability:up` (`docker compose -f observability/docker-compose.yml up -d`), `observability:down` (`docker compose -f observability/docker-compose.yml down`); devDependencies installed; `reports/` must exist in clones.

- [ ] **Step 1: Create `package.json`** with `name: "k6-performance-framework"`, `"private": true`, `"type": "module"`, `"engines": {"node": ">=22"}`, the scripts above, and install devDependencies.

Run: `npm install --save-dev typescript @types/k6 vitest prettier`
Expected: `package-lock.json` created, exit 0.

- [ ] **Step 2: Create tooling config files**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*.ts", "tests/**/*.ts", "vitest.config.ts"]
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
```

`.prettierrc`: `{ "singleQuote": true, "trailingComma": "all", "printWidth": 100, "semi": true }`

`.prettierignore`: `node_modules/`, `package-lock.json`, `reports/`, `docs/`, `coverage/`, `.env`, `*.html`

`.gitignore`: `node_modules/`, `.env`, `coverage/`, `reports/*`, `!reports/.gitkeep`, `.DS_Store`, `Thumbs.db`

`.env.example`:
```
# Target under test (default: public QuickPizza demo)
BASE_URL=https://quickpizza.grafana.com
# Optional overrides (load and soak suites only)
# VUS=10
# DURATION=1m
# Set to true to bypass the public QuickPizza load guard (use with care)
# ALLOW_PUBLIC_LOAD=false
# Path to a k6 v1.0+ binary (defaults to `k6` on PATH)
# K6_BIN=
# Prometheus remote-write endpoint used by `--prometheus`
# PROMETHEUS_RW_URL=http://localhost:9090/api/v1/write
```

`reports/.gitkeep`: empty file. `LICENSE`: MIT text with `Copyright (c) 2026 Bharath Anandaraj`.

- [ ] **Step 3: Verify format check passes and files are tracked properly**

Run: `npm run format` then `npm run format:check`
Expected: "All matched files use Prettier code style!" (exit 0).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: scaffold k6 performance framework project"
```

---

### Task 2: Domain types, duration parser, and env parsing

**Files:**
- Create: `src/domain/types.ts`, `src/config/suites.ts`, `src/lib/duration.ts`, `src/lib/duration.test.ts`, `src/config/env.ts`, `src/config/env.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `src/domain/types.ts`: `PizzaRestrictions` (fields: `maxCaloriesPerSlice: number; mustBeVegetarian: boolean; excludedIngredients: string[]; excludedTools: string[]; maxNumberOfToppings: number; minNumberOfToppings: number`), `PizzaRestrictionsPreset extends PizzaRestrictions { name: string }`, `Pizza { id: number; name: string; dough: { id: number; name: string; caloriesPerSlice?: number }; ingredients: Array<{ id: number; name: string; caloriesPerSlice?: number; vegetarian?: boolean }>; tool?: string }`, `PizzaRecommendation { pizza: Pizza; calories?: number; vegetarian?: boolean }`, `Rating { id: number; stars: number; pizza_id: number }`, `AuthSession { token: string; username: string; runId: string }`.
  - `src/config/suites.ts`: `SUITE_NAMES = ['smoke', 'load', 'stress', 'spike', 'soak'] as const`, `type SuiteName = (typeof SUITE_NAMES)[number]`.
  - `src/lib/duration.ts`: `parseDurationSeconds(value: string): number`.
  - `src/config/env.ts`: `DEFAULT_BASE_URL = 'https://quickpizza.grafana.com'`, `interface RuntimeEnv { baseUrl: string; allowPublicLoad: boolean; vusOverride?: number; durationOverride?: string }`, `normalizeBaseUrl(raw: string): string`, `readEnv(env?: Record<string, string | undefined>): RuntimeEnv`.

- [ ] **Step 1: Write failing tests** — `src/lib/duration.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { parseDurationSeconds } from './duration.ts';

describe('parseDurationSeconds', () => {
  it.each([
    ['30s', 30],
    ['1m', 60],
    ['2m30s', 150],
    ['500ms', 0.5],
    ['1h', 3600],
    ['1m 30s', 90],
  ])('parses %s', (input, expected) => {
    expect(parseDurationSeconds(input)).toBeCloseTo(expected);
  });

  it.each(['', 'abc', '90', '0s', '-5s', '1d', '1m30', 'garbage1s'])('rejects %j', (input) => {
    expect(() => parseDurationSeconds(input)).toThrow(/Invalid duration/);
  });
});
```

(Allow internal spaces between segments in implementation: strip/ignore whitespace while validating tokens; `'1m 30s'` → 90. Everything else malformed throws `Error('Invalid duration "<value>"')`; also allow decimals like `'1.5m'`.)

`src/config/env.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_BASE_URL, normalizeBaseUrl, readEnv } from './env.ts';

describe('normalizeBaseUrl', () => {
  it('strips trailing slashes and normalizes', () => {
    expect(normalizeBaseUrl('https://quickpizza.grafana.com///')).toBe(
      'https://quickpizza.grafana.com',
    );
    expect(normalizeBaseUrl('HTTP://LocalHost:3333/')).toBe('http://localhost:3333');
  });
  it.each(['not-a-url', 'ftp://example.com', ''])('rejects %j', (raw) => {
    expect(() => normalizeBaseUrl(raw)).toThrow(/Invalid BASE_URL/);
  });
});

describe('readEnv', () => {
  it('uses defaults when env is empty', () => {
    expect(readEnv({})).toEqual({
      baseUrl: DEFAULT_BASE_URL,
      allowPublicLoad: false,
      vusOverride: undefined,
      durationOverride: undefined,
    });
  });
  it('reads and normalizes overrides', () => {
    expect(
      readEnv({
        BASE_URL: 'http://localhost:3333/',
        ALLOW_PUBLIC_LOAD: 'true',
        VUS: '20',
        DURATION: '30s',
      }),
    ).toEqual({
      baseUrl: 'http://localhost:3333',
      allowPublicLoad: true,
      vusOverride: 20,
      durationOverride: '30s',
    });
  });
  it('only treats exact "true" as allow', () => {
    expect(readEnv({ ALLOW_PUBLIC_LOAD: 'yes' }).allowPublicLoad).toBe(false);
  });
  it.each(['0', '-1', 'abc', '1.5', '10vus'])('rejects invalid VUS %j', (VUS) => {
    expect(() => readEnv({ VUS })).toThrow(/Invalid VUS/);
  });
  it('rejects invalid DURATION', () => {
    expect(() => readEnv({ DURATION: 'garbage' })).toThrow(/Invalid duration/);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/duration.test.ts src/config/env.test.ts`
Expected: FAIL — modules `./duration.ts` / `./env.ts` not found.

- [ ] **Step 3: Implement**

`src/lib/duration.ts` — parse concatenated `<number><unit>` segments (`ms|s|m|h`), Whitespace between segments allowed, reject empty/invalid/zero-or-negative totals with `Error(\`Invalid duration "${value}"\`)`; return seconds.

`src/config/env.ts`:
```ts
import { parseDurationSeconds } from '../lib/duration.ts';

export const DEFAULT_BASE_URL = 'https://quickpizza.grafana.com';

export interface RuntimeEnv {
  baseUrl: string;
  allowPublicLoad: boolean;
  vusOverride?: number;
  durationOverride?: string;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Invalid BASE_URL "${raw}": must be a valid absolute URL`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Invalid BASE_URL "${raw}": only http and https are supported`);
  }
  return url.toString().replace(/\/+$/, '');
}

export function readEnv(env: Record<string, string | undefined> = __ENV): RuntimeEnv {
  const baseUrl = normalizeBaseUrl(env.BASE_URL ?? DEFAULT_BASE_URL);
  const allowPublicLoad = env.ALLOW_PUBLIC_LOAD === 'true';
  let vusOverride: number | undefined;
  if (env.VUS !== undefined && env.VUS !== '') {
    if (!/^\d+$/.test(env.VUS) || Number(env.VUS) < 1) {
      throw new Error(`Invalid VUS "${env.VUS}": must be a positive integer`);
    }
    vusOverride = Number(env.VUS);
  }
  let durationOverride: string | undefined;
  if (env.DURATION !== undefined && env.DURATION !== '') {
    parseDurationSeconds(env.DURATION);
    durationOverride = env.DURATION.trim();
  }
  return { baseUrl, allowPublicLoad, vusOverride, durationOverride };
}
```

Create `src/domain/types.ts` and `src/config/suites.ts` exactly per Interfaces above. If `__ENV` is not typed globally by `@types/k6`, add `src/types/k6-env.d.ts` with `declare const __ENV: Record<string, string | undefined>;` (only if `tsc --noEmit` reports it missing).

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/lib/duration.test.ts src/config/env.test.ts && npm run typecheck`
Expected: all tests PASS, typecheck exit 0.

- [ ] **Step 5: Commit**

```bash
git add src package-lock.json package.json
git commit -m "feat: add domain types, duration parser and env config"
```

---

### Task 3: Public-target safety guard

**Files:**
- Create: `src/lib/guards.ts`, `src/lib/guards.test.ts`

**Interfaces:**
- Consumes: nothing (pure; uses global `URL`).
- Produces:
  - `PUBLIC_HOST = 'quickpizza.grafana.com'`, `PUBLIC_MAX_PEAK_VUS = 50`, `PUBLIC_MAX_DURATION_SECONDS = 300`.
  - `isPublicTarget(baseUrl: string): boolean` — throws `Error(\`Invalid base URL "${baseUrl}"\`)` on unparsable URL; normalizes hostname (lowercase, strip single trailing dot); exact match only (no subdomains/suffixes).
  - `interface LoadPlan { baseUrl: string; peakVus: number; totalDurationSeconds: number; allowPublicLoad: boolean }`
  - `assertPublicLoadSafe(plan: LoadPlan): void` — rejects non-integer/<1 `peakVus` and non-finite/≤0 duration with `Error('Invalid load plan: ...')`; returns for non-public or `allowPublicLoad`; throws when public and over either limit with message containing `Refusing to run`, the limits (`50 peak VUs`, `5 minutes`), requested values, `http://localhost:3333`, and `ALLOW_PUBLIC_LOAD=true`.

- [ ] **Step 1: Write failing tests** — `src/lib/guards.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { assertPublicLoadSafe, isPublicTarget } from './guards.ts';

const publicPlan = {
  baseUrl: 'https://quickpizza.grafana.com',
  peakVus: 10,
  totalDurationSeconds: 60,
  allowPublicLoad: false,
};

describe('isPublicTarget', () => {
  it.each([
    'https://quickpizza.grafana.com',
    'http://quickpizza.grafana.com/',
    'https://QUICKPIZZA.GRAFANA.COM./',
    'https://quickpizza.grafana.com/api/pizza?x=1',
  ])('matches %s', (url) => expect(isPublicTarget(url)).toBe(true));

  it.each([
    'http://localhost:3333',
    'https://quickpizza.grafana.com.evil.test',
    'https://evilquickpizza.grafana.com',
    'https://api.quickpizza.grafana.com',
    'https://grafana.com',
  ])('does not match %s', (url) => expect(isPublicTarget(url)).toBe(false));

  it('throws on invalid URLs', () => {
    expect(() => isPublicTarget('not-a-url')).toThrow(/Invalid base URL/);
  });
});

describe('assertPublicLoadSafe', () => {
  it('allows plans within public limits, including exact boundaries', () => {
    expect(() =>
      assertPublicLoadSafe({ ...publicPlan, peakVus: 50, totalDurationSeconds: 300 }),
    ).not.toThrow();
  });

  it('refuses 51 peak VUs on the public target with an actionable message', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 51 })).toThrow(
      /Refusing to run.*50 peak VUs.*5 minutes.*51.*ALLOW_PUBLIC_LOAD=true/s,
    );
  });

  it('refuses 301 seconds on the public target', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, totalDurationSeconds: 301 })).toThrow(
      /Refusing to run/,
    );
  });

  it('allows any size on non-public targets', () => {
    expect(() =>
      assertPublicLoadSafe({
        ...publicPlan,
        baseUrl: 'http://localhost:3333',
        peakVus: 500,
        totalDurationSeconds: 3600,
      }),
    ).not.toThrow();
  });

  it('bypasses the guard when allowPublicLoad is true', () => {
    expect(() =>
      assertPublicLoadSafe({ ...publicPlan, peakVus: 200, totalDurationSeconds: 600, allowPublicLoad: true }),
    ).not.toThrow();
  });

  it('rejects invalid plan values', () => {
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 0 })).toThrow(/Invalid load plan/);
    expect(() => assertPublicLoadSafe({ ...publicPlan, peakVus: 1.5 })).toThrow(/Invalid load plan/);
    expect(() => assertPublicLoadSafe({ ...publicPlan, totalDurationSeconds: NaN })).toThrow(
      /Invalid load plan/,
    );
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run src/lib/guards.test.ts`
Expected: FAIL — `./guards.ts` not found.

- [ ] **Step 3: Implement `src/lib/guards.ts`** per Interfaces. Guard message template:

```
Refusing to run against the public QuickPizza instance (quickpizza.grafana.com): it allows at most 50 peak VUs and 5 minutes per run (requested: <peakVus> peak VUs, <totalDurationSeconds> s). Use a local QuickPizza (BASE_URL=http://localhost:3333) or set ALLOW_PUBLIC_LOAD=true to override.
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/guards.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/guards.ts src/lib/guards.test.ts
git commit -m "feat: add public QuickPizza load safety guard"
```

---

### Task 4: Suite thresholds, profiles, and k6 options builder

**Files:**
- Create: `src/config/thresholds.ts`, `src/config/thresholds.test.ts`, `src/config/profiles.ts`, `src/config/profiles.test.ts`, `src/config/options.ts`, `src/config/options.test.ts`

**Interfaces:**
- Consumes: `SuiteName` (`src/config/suites.ts`), `RuntimeEnv` (`src/config/env.ts`), `parseDurationSeconds` (`src/lib/duration.ts`), `assertPublicLoadSafe` (`src/lib/guards.ts`).
- Produces:
  - `thresholdsFor(suite: SuiteName): Record<string, string[]>` — returns fresh objects:
    - smoke: `{ http_req_failed: ['rate==0'], checks: ['rate==1'], http_req_duration: ['p(95)<1000'], pizza_recommendation_duration: ['p(95)<800'], rating_submission_duration: ['p(95)<800'], business_flow_success: ['rate==1'] }`
    - load: `{ http_req_failed: ['rate<0.01'], checks: ['rate>0.99'], http_req_duration: ['p(95)<1000', 'p(99)<2500'], pizza_recommendation_duration: ['p(95)<800'], rating_submission_duration: ['p(95)<800'], business_flow_success: ['rate>0.99'] }`
    - stress & spike: `{ http_req_failed: ['rate<0.02'], checks: ['rate>0.98'], http_req_duration: ['p(95)<1500'], business_flow_success: ['rate>0.98'] }`
    - soak: same as load.
  - `interface SuiteLimits { peakVus: number; totalDurationSeconds: number }`
  - `getSuiteLimits(suite: SuiteName, env: RuntimeEnv): SuiteLimits` — smoke `{1, 30}`; load `{env.vusOverride ?? 10, durationOverride ? parseDurationSeconds : 60}`; stress `{30, 150}`; spike `{25, 70}`; soak `{env.vusOverride ?? 5, durationOverride ? parseDurationSeconds : 300}`. Stress/spike/smoke ignore overrides.
  - `buildOptions(suite: SuiteName, env: RuntimeEnv): Options` (k6 `Options` type imported **type-only** from `'k6/options'`; file must not import k6 runtime modules so Vitest can call it). Calls guard first with limits. Common options: `thresholds: thresholdsFor(suite)`, `tags: { test_suite: suite }`, `setupTimeout: '2m'`, `teardownTimeout: '30s'`, `summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)']`. Scenarios under key `default`:
    - smoke: `{ executor: 'shared-iterations', vus: 1, iterations: 1, maxDuration: '30s' }`
    - load: `{ executor: 'constant-vus', vus: limits.peakVus, duration: env.durationOverride ?? '1m', gracefulStop: '15s' }`
    - stress: `{ executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '1m', target: 30 }, { duration: '1m', target: 30 }, { duration: '30s', target: 0 }], gracefulRampDown: '15s' }`
    - spike: `{ executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '20s', target: 5 }, { duration: '20s', target: 25 }, { duration: '20s', target: 5 }, { duration: '10s', target: 0 }], gracefulRampDown: '15s' }`
    - soak: `{ executor: 'constant-vus', vus: limits.peakVus, duration: env.durationOverride ?? '5m', gracefulStop: '30s' }`

- [ ] **Step 1: Write failing tests**

`src/config/profiles.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { getSuiteLimits } from './profiles.ts';
import type { RuntimeEnv } from './env.ts';

const baseEnv: RuntimeEnv = {
  baseUrl: 'https://quickpizza.grafana.com',
  allowPublicLoad: false,
  vusOverride: undefined,
  durationOverride: undefined,
};

describe('getSuiteLimits', () => {
  it('returns defaults for each suite', () => {
    expect(getSuiteLimits('smoke', baseEnv)).toEqual({ peakVus: 1, totalDurationSeconds: 30 });
    expect(getSuiteLimits('load', baseEnv)).toEqual({ peakVus: 10, totalDurationSeconds: 60 });
    expect(getSuiteLimits('stress', baseEnv)).toEqual({ peakVus: 30, totalDurationSeconds: 150 });
    expect(getSuiteLimits('spike', baseEnv)).toEqual({ peakVus: 25, totalDurationSeconds: 70 });
    expect(getSuiteLimits('soak', baseEnv)).toEqual({ peakVus: 5, totalDurationSeconds: 300 });
  });

  it('applies VUS and DURATION overrides to load and soak only', () => {
    const env = { ...baseEnv, vusOverride: 20, durationOverride: '2m30s' };
    expect(getSuiteLimits('load', env)).toEqual({ peakVus: 20, totalDurationSeconds: 150 });
    expect(getSuiteLimits('soak', env)).toEqual({ peakVus: 20, totalDurationSeconds: 150 });
    expect(getSuiteLimits('stress', env)).toEqual({ peakVus: 30, totalDurationSeconds: 150 });
    expect(getSuiteLimits('smoke', env)).toEqual({ peakVus: 1, totalDurationSeconds: 30 });
  });
});
```

`src/config/thresholds.test.ts`: assert exact records for smoke, load, stress, spike, soak, and that mutating a returned object does not affect the next call (`thresholdsFor('load')` returns fresh object).

`src/config/options.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { buildOptions } from './options.ts';
import type { RuntimeEnv } from './env.ts';

const publicEnv: RuntimeEnv = {
  baseUrl: 'https://quickpizza.grafana.com',
  allowPublicLoad: false,
  vusOverride: undefined,
  durationOverride: undefined,
};

describe('buildOptions', () => {
  it('builds a load profile honoring overrides', () => {
    const options = buildOptions('load', { ...publicEnv, vusOverride: 20, durationOverride: '30s' });
    const scenario = (options.scenarios as Record<string, Record<string, unknown>>).default;
    expect(scenario.executor).toBe('constant-vus');
    expect(scenario.vus).toBe(20);
    expect(scenario.duration).toBe('30s');
    expect(options.tags).toEqual({ test_suite: 'load' });
    expect(options.thresholds).toEqual({
      http_req_failed: ['rate<0.01'],
      checks: ['rate>0.99'],
      http_req_duration: ['p(95)<1000', 'p(99)<2500'],
      pizza_recommendation_duration: ['p(95)<800'],
      rating_submission_duration: ['p(95)<800'],
      business_flow_success: ['rate>0.99'],
    });
  });

  it('refuses public plans over the guard limits', () => {
    expect(() => buildOptions('load', { ...publicEnv, vusOverride: 100 })).toThrow(
      /Refusing to run/,
    );
    expect(() => buildOptions('soak', { ...publicEnv, durationOverride: '10m' })).toThrow(
      /Refusing to run/,
    );
  });

  it('allows overrides on non-public targets and with allowPublicLoad', () => {
    const local = buildOptions('load', {
      ...publicEnv,
      baseUrl: 'http://localhost:3333',
      vusOverride: 100,
    });
    expect(
      (local.scenarios as Record<string, Record<string, unknown>>).default.vus,
    ).toBe(100);
    expect(() =>
      buildOptions('load', { ...publicEnv, vusOverride: 100, allowPublicLoad: true }),
    ).not.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/config/thresholds.test.ts src/config/profiles.test.ts src/config/options.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `thresholds.ts`, `profiles.ts`, `options.ts`** per Interfaces.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/config && npm run typecheck`
Expected: all PASS, exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/config
git commit -m "feat: add suite thresholds, profiles and options builder"
```

---

### Task 5: Custom metrics, HTTP helpers, QuickPizza clients, validators, and contract checks

**Files:**
- Create: `src/metrics/custom.ts`, `src/lib/validate.ts`, `src/lib/validate.test.ts`, `src/api/http.ts`, `src/api/pizza.ts`, `src/api/ratings.ts`, `src/api/contract.ts`

**Interfaces:**
- Consumes: `PizzaRestrictions`, `PizzaRecommendation`, `Rating`, `PizzaRestrictionsPreset` (`src/domain/types.ts`).
- Produces:
  - `src/metrics/custom.ts` (k6 runtime): `pizzaRecommendationDuration = new Trend('pizza_recommendation_duration', true)`, `ratingSubmissionDuration = new Trend('rating_submission_duration', true)`, `businessFlowDuration = new Trend('business_flow_duration', true)`, `pizzasGenerated = new Counter('pizzas_generated')`, `ratingsSubmitted = new Counter('ratings_submitted')`, `businessFlowSuccess = new Rate('business_flow_success')`.
  - `src/lib/validate.ts` (pure): `validatePizzaRecommendation(value: unknown): value is PizzaRecommendation`, `validateRating(value: unknown): value is Rating`, `validateRestrictionPreset(value: unknown): value is PizzaRestrictionsPreset`.
  - `src/api/http.ts`: `apiUrl(baseUrl: string, path: string): string` (join with exactly one `/`), `interface ApiRequestOptions { token?: string; tags?: Record<string, string>; expectedStatuses?: number[] }`, `postJson(url: string, body: unknown, options?: ApiRequestOptions): Response`, `getJson(url: string, options?: ApiRequestOptions): Response`, `parseJson<T>(res: Response): T | null` (never throws).
  - `src/api/pizza.ts`: `recommendPizza(baseUrl: string, token: string, restrictions: PizzaRestrictions): Response` → `POST {baseUrl}/api/pizza` with `Authorization: token <token>`, tags `{ name: 'POST /api/pizza', step: 'pizza_recommendation' }`.
  - `src/api/ratings.ts`: `submitRating(baseUrl: string, token: string, pizzaId: number, stars: number): Response` → `POST {baseUrl}/api/ratings` body `{ pizza_id: pizzaId, stars }`, tags `{ name: 'POST /api/ratings', step: 'rating_submission' }`.
  - `src/api/contract.ts`: `runContractChecks(baseUrl: string): void` — three k6 `check()` calls:
    1. `GET /healthz` tagged `{ name: 'GET /healthz', step: 'contract_check' }` → check name `'healthz responds 200'` (`r.status === 200`).
    2. `POST /api/pizza` unauthenticated with valid restriction body `{ maxCaloriesPerSlice: 800, mustBeVegetarian: false, excludedIngredients: [], excludedTools: [], maxNumberOfToppings: 5, minNumberOfToppings: 2 }`, `expectedStatuses: [401]`, tags `{ name: 'POST /api/pizza (unauthenticated)', step: 'contract_check' }` → check name `'unauthenticated pizza request is rejected (401)'`.
    3. `POST /api/users/token/login` with `{ username: 'k6_invalid_user_probe', password: 'wrong-password' }`, `expectedStatuses: [401]`, tags `{ name: 'POST /api/users/token/login (invalid)', step: 'contract_check' }` → check name `'login with wrong credentials is rejected (401)'`.

`http.ts` details: `buildParams` sets `headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: \`token ${token}\` } : {}) }`, `tags` when provided, and `responseCallback: http.expectedStatuses(...expectedStatuses)` when provided. `parseJson` wraps `res.json()` in try/catch returning `null`.

- [ ] **Step 1: Write failing validator tests** — `src/lib/validate.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import {
  validatePizzaRecommendation,
  validateRating,
  validateRestrictionPreset,
} from './validate.ts';

const validPizza = {
  pizza: {
    id: 1,
    name: 'The Savory Margherita',
    dough: { id: 1, name: 'Traditional' },
    ingredients: [{ id: 1, name: 'Mozzarella' }],
  },
  calories: 505,
  vegetarian: true,
};

describe('validatePizzaRecommendation', () => {
  it('accepts a valid recommendation', () => {
    expect(validatePizzaRecommendation(validPizza)).toBe(true);
  });
  it.each([
    ['null', null],
    ['empty object', {}],
    ['missing pizza', { calories: 100 }],
    ['non-numeric id', { pizza: { ...validPizza.pizza, id: '1' } }],
    ['blank name', { pizza: { ...validPizza.pizza, name: '  ' } }],
    ['missing dough', { pizza: { ...validPizza.pizza, dough: null } }],
    ['empty ingredients', { pizza: { ...validPizza.pizza, ingredients: [] } }],
    ['ingredient without name', { pizza: { ...validPizza.pizza, ingredients: [{}] } }],
  ])('rejects %s', (_label, value) => {
    expect(validatePizzaRecommendation(value)).toBe(false);
  });
});

describe('validateRating', () => {
  it('accepts a valid rating', () => {
    expect(validateRating({ id: 10, stars: 5, pizza_id: 3 })).toBe(true);
  });
  it.each([
    ['null', null],
    ['missing id', { stars: 5, pizza_id: 3 }],
    ['stars too low', { id: 1, stars: 0, pizza_id: 3 }],
    ['stars too high', { id: 1, stars: 6, pizza_id: 3 }],
    ['non-integer stars', { id: 1, stars: 4.5, pizza_id: 3 }],
    ['string pizza_id', { id: 1, stars: 4, pizza_id: '3' }],
  ])('rejects %s', (_label, value) => {
    expect(validateRating(value)).toBe(false);
  });
});

describe('validateRestrictionPreset', () => {
  const preset = {
    name: 'classic',
    maxCaloriesPerSlice: 800,
    mustBeVegetarian: false,
    excludedIngredients: ['bacon'],
    excludedTools: ['knife'],
    maxNumberOfToppings: 5,
    minNumberOfToppings: 2,
  };
  it('accepts a valid preset', () => {
    expect(validateRestrictionPreset(preset)).toBe(true);
  });
  it.each([
    ['missing name', { ...preset, name: '' }],
    ['bad bool', { ...preset, mustBeVegetarian: 'no' }],
    ['bad array', { ...preset, excludedIngredients: 'bacon' }],
    ['min over max', { ...preset, minNumberOfToppings: 6, maxNumberOfToppings: 5 }],
    ['zero calories', { ...preset, maxCaloriesPerSlice: 0 }],
  ])('rejects %s', (_label, value) => {
    expect(validateRestrictionPreset(value)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run src/lib/validate.test.ts`
Expected: FAIL — `./validate.ts` not found.

- [ ] **Step 3: Implement validators** in `src/lib/validate.ts` per Interfaces (plain object guard `typeof v === 'object' && v !== null && !Array.isArray(v)`; pizza: finite numeric id, non-blank string name, dough object with non-blank string name, ingredients non-empty array each object with non-blank string name; rating: finite numeric id and pizza_id, integer stars 1–5; preset: non-blank name, integer `maxCaloriesPerSlice > 0`, boolean `mustBeVegetarian`, string arrays `excludedIngredients`/`excludedTools`, integer `minNumberOfToppings >= 0`, integer `maxNumberOfToppings >= minNumberOfToppings`).

- [ ] **Step 4: Implement k6 runtime modules** (`src/metrics/custom.ts`, `src/api/http.ts`, `src/api/pizza.ts`, `src/api/ratings.ts`, `src/api/contract.ts`) per Interfaces. Keep them thin (no business logic beyond tags/headers/checks).

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run src/lib/validate.test.ts && npm run typecheck`
Expected: PASS, typecheck exit 0.

- [ ] **Step 6: Commit**

```bash
git add src/metrics src/api src/lib/validate.ts src/lib/validate.test.ts
git commit -m "feat: add metrics, QuickPizza API clients, validators and contract checks"
```

---

### Task 6: Auth session core (retry policy) and k6 adapter

**Files:**
- Create: `src/lib/identity.ts`, `src/lib/identity.test.ts`, `src/api/session.ts`, `src/api/session.test.ts`, `src/api/auth.ts`

**Interfaces:**
- Consumes: `AuthSession` (`src/domain/types.ts`), `postJson` (`src/api/http.ts`), k6 `sleep`.
- Produces:
  - `src/lib/identity.ts`: `interface Credentials { username: string; password: string }`, `makeCredentials(now: number, random: () => number): Credentials` — username `k6_` + base36 timestamp + base36 random digits, lowercase alphanumeric, length ≤ 32, non-empty password; deterministic for same inputs.
  - `src/api/session.ts` (pure, no k6 imports):
    ```ts
    export interface SessionResponse {
      status: number;
      body: string;
      json<T = unknown>(): T | null;
    }
    export interface SessionRequestOptions {
      token?: string;
      tags?: Record<string, string>;
      expectedStatuses?: number[];
    }
    export interface SessionDeps {
      postJson(url: string, body: unknown, options?: SessionRequestOptions): SessionResponse;
      sleep(seconds: number): void;
      now(): number;
      random(): number;
    }
    export const AUTH_POLICY = {
      maxRegisterAttempts: 3,
      maxLoginAttempts: 6,
      loginRetryDelaySeconds: 1,
    } as const;
    export function createSession(baseUrl: string, deps: SessionDeps): AuthSession;
    export function logout(baseUrl: string, token: string, deps: Pick<SessionDeps, 'postJson'>): void;
    ```
    `createSession` behavior:
    1. Up to `maxRegisterAttempts`: build fresh credentials with `makeCredentials(deps.now() + attempt, deps.random)`; `POST ${baseUrl}/api/users` with `{ username, password }`, options `{ tags: { step: 'register' }, expectedStatuses: [201, 400] }`.
    2. If status 201: up to `maxLoginAttempts`: `POST ${baseUrl}/api/users/token/login` with `{ username, password }`, options `{ tags: { step: 'login' }, expectedStatuses: [200, 401] }`. On 200: read `json<{ token?: unknown }>()`; if token is a non-empty string return `{ token, username, runId: username }`; otherwise throw `Error('Login for <username> returned 200 without a token')`. On 401: `deps.sleep(loginRetryDelaySeconds)` between attempts (NOT after the last attempt); after exhausting throw `Error('Login for <username> failed after 6 attempts (HTTP 401)')`. Any other status throws `Error('Login for <username> failed with unexpected HTTP <status>: <body>')`.
    3. If register status 400: retry with fresh credentials; other status throws `Error('Registration for <username> failed with unexpected HTTP <status>: <body>')`. Exhausted → throw `Error('Could not register a unique user after 3 attempts (HTTP 400)')`.
    `logout`: best effort; posts `{}` to `${baseUrl}/api/users/token/logout` with `{ token, tags: { step: 'logout' }, expectedStatuses: [200, 401] }`; if status ≠ 200 logs `console.warn`; catches any thrown error and logs `console.warn` (never throws).
  - `src/api/auth.ts` (k6 runtime): `createSession(baseUrl: string): AuthSession`, `logout(baseUrl: string, token: string): void` — adapt k6 `postJson` `Response` to `SessionResponse` (body `res.body ?? ''`, `json` try/catch → null), deps: `{ sleep, now: () => Date.now(), random: Math.random }`.

- [ ] **Step 1: Write failing tests** — `src/lib/identity.test.ts`:
  - username starts with `k6_`, matches `/^k6_[a-z0-9]+$/`, length ≤ 32 for `now` values `0`, `Date.now()`, `4102444800000`; different `random()` results produce different usernames; deterministic for same inputs; password non-empty (contains no whitespace).

`src/api/session.test.ts` — build fake deps:
```ts
const response = (status: number, body: unknown = {}): SessionResponse => ({
  status,
  body: JSON.stringify(body),
  json: <T,>() => body as T,
});
```
Tests:
1. happy path: register 201 then login 200 `{ token: 'abc123' }` → returns `{ token: 'abc123', username, runId: username }`; asserts register options expectedStatuses `[201, 400]` and login `[200, 401]`; no sleeps.
2. transient propagation delay: login returns 401, 401, then 200 → succeeds; `sleep` called twice with `1`; login call count 3.
3. persistent login 401 → throws `/Login for .* failed after 6 attempts/`; login calls 6; sleep calls 5.
4. register 400 then 201: first register attempt gets 400 (e.g., username taken), second gets 201; asserts 2 different usernames sent to register; login uses the second username; succeeds.
5. register persistent 400 → throws `/Could not register a unique user after 3 attempts/`, register calls 3, no login calls.
6. register 500 → throws `/Registration for .* failed with unexpected HTTP 500/`, register calls 1.
7. login 200 without token (`{}`) → throws `/returned 200 without a token/`.
8. logout 200 → one call with `token` option; logout 500 warns only; logout where deps throws warns only (use `vi.spyOn(console, 'warn').mockImplementation(() => {})` and assert not thrown).

- [ ] **Step 2: Run tests to verify failure**

Run: `npx vitest run src/lib/identity.test.ts src/api/session.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement** `identity.ts`, `session.ts`, `auth.ts` per Interfaces.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/lib/identity.test.ts src/api/session.test.ts && npm run typecheck`
Expected: PASS, exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/lib/identity.ts src/lib/identity.test.ts src/api/session.ts src/api/session.test.ts src/api/auth.ts
git commit -m "feat: add auth session retry policy and k6 adapter"
```

---

### Task 7: Restriction presets, journey data helpers, order-pizza journey, and smoke entry

**Files:**
- Create: `data/pizza-restrictions.json`, `src/lib/data.ts`, `src/lib/data.test.ts`, `src/journeys/order-pizza.ts`, `tests/smoke.ts`

**Interfaces:**
- Consumes: `PizzaRestrictionsPreset`, `AuthSession` (`src/domain/types.ts`); `validatePizzaRecommendation`, `validateRating`, `validateRestrictionPreset` (`src/lib/validate.ts`); `recommendPizza` (`src/api/pizza.ts`); `submitRating` (`src/api/ratings.ts`); `parseJson` (`src/api/http.ts`); custom metrics (`src/metrics/custom.ts`); `createSession`, `logout` (`src/api/auth.ts`); `readEnv` (`src/config/env.ts`); `buildOptions` (`src/config/options.ts`); `runContractChecks` (`src/api/contract.ts`).
- Produces:
  - `data/pizza-restrictions.json`: `{ "presets": [ ...4 presets... ] }` with names `classic`, `vegetarian-light`, `no-restrictions`, `knife-free`:
    - classic: `{ maxCaloriesPerSlice: 800, mustBeVegetarian: false, excludedIngredients: ['anchovies', 'bacon'], excludedTools: ['knife'], maxNumberOfToppings: 5, minNumberOfToppings: 2 }`
    - vegetarian-light: `{ maxCaloriesPerSlice: 600, mustBeVegetarian: true, excludedIngredients: ['pepperoni'], excludedTools: [], maxNumberOfToppings: 4, minNumberOfToppings: 2 }`
    - no-restrictions: `{ maxCaloriesPerSlice: 1000, mustBeVegetarian: false, excludedIngredients: [], excludedTools: [], maxNumberOfToppings: 5, minNumberOfToppings: 3 }`
    - knife-free: `{ maxCaloriesPerSlice: 900, mustBeVegetarian: false, excludedIngredients: ['anchovies'], excludedTools: ['knife'], maxNumberOfToppings: 6, minNumberOfToppings: 2 }`
  - `src/lib/data.ts` (pure): `pickRestrictionPreset<T extends { name: string }>(presets: readonly T[], vuId: number, iterationInTest: number): T` — index `((Math.max(1, vuId) - 1) + Math.max(0, iterationInTest)) % presets.length`; throws `Error('No restriction presets available')` when empty. `pickStars(random?: () => number): number` — clamped random in `[0, 0.999999]`, returns `1 + Math.floor(r * 5)`. `pickThinkTimeSeconds(random?: () => number): number` — `0.5 + clampedRandom * 1.0`.
  - `src/journeys/order-pizza.ts` (k6 runtime): `orderPizzaJourney(baseUrl: string, session: AuthSession): void`.
  - `tests/smoke.ts`: smoke entry for now without `handleSummary` (added in Task 9).

- [ ] **Step 1: Write failing tests** — `src/lib/data.test.ts`

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickRestrictionPreset, pickStars, pickThinkTimeSeconds } from './data.ts';
import { validateRestrictionPreset } from './validate.ts';

const presets = [ { name: 'a' }, { name: 'b' }, { name: 'c' } ];

describe('pickRestrictionPreset', () => {
  it('cycles deterministically by VU and iteration', () => {
    expect(pickRestrictionPreset(presets, 1, 0).name).toBe('a');
    expect(pickRestrictionPreset(presets, 2, 0).name).toBe('b');
    expect(pickRestrictionPreset(presets, 1, 1).name).toBe('b');
    expect(pickRestrictionPreset(presets, 1, 3).name).toBe('a');
    expect(pickRestrictionPreset(presets, 3, 2).name).toBe('b');
  });
  it('throws when empty', () => {
    expect(() => pickRestrictionPreset([], 1, 0)).toThrow(/No restriction presets/);
  });
});

describe('pickStars', () => {
  it('maps [0, 1) to 1..5', () => {
    expect(pickStars(() => 0)).toBe(1);
    expect(pickStars(() => 0.5)).toBe(3);
    expect(pickStars(() => 0.999999)).toBe(5);
    expect(pickStars(() => 1)).toBe(5);
  });
});

describe('pickThinkTimeSeconds', () => {
  it('stays within [0.5, 1.5]', () => {
    expect(pickThinkTimeSeconds(() => 0)).toBe(0.5);
    expect(pickThinkTimeSeconds(() => 0.5)).toBe(1);
    expect(pickThinkTimeSeconds(() => 1)).toBeLessThanOrEqual(1.5);
    expect(pickThinkTimeSeconds(() => 0.999999)).toBeGreaterThan(1.49);
  });
});

describe('data/pizza-restrictions.json', () => {
  it('contains only valid presets with unique names', () => {
    const raw = JSON.parse(readFileSync('data/pizza-restrictions.json', 'utf8')) as {
      presets: unknown[];
    };
    expect(raw.presets).toHaveLength(4);
    for (const preset of raw.presets) {
      expect(validateRestrictionPreset(preset)).toBe(true);
    }
    const names = raw.presets.map((p) => (p as { name: string }).name);
    expect(new Set(names).size).toBe(names.length);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run src/lib/data.test.ts`
Expected: FAIL — `./data.ts` and/or `data/pizza-restrictions.json` missing.

- [ ] **Step 3: Implement data JSON and `src/lib/data.ts`** per Interfaces.

- [ ] **Step 4: Implement journey** — `src/journeys/order-pizza.ts`:
  - Load presets at init: `const presets = new SharedArray('pizza-restriction-presets', () => { const parsed = JSON.parse(open('../../data/pizza-restrictions.json')) as { presets: unknown[] }; parsed.presets.forEach((p) => { if (!validateRestrictionPreset(p)) throw new Error('Invalid restriction preset in data/pizza-restrictions.json'); }); return parsed.presets as PizzaRestrictionsPreset[]; });`
  - `orderPizzaJourney(baseUrl, session)` wraps work in `group('order_pizza', ...)`:
    1. `preset = pickRestrictionPreset(presets, exec.vu.idInTest, exec.scenario.iterationInTest)`.
    2. Time `pizzaRes = recommendPizza(baseUrl, session.token, preset)`, parse with `parseJson<PizzaRecommendation>(pizzaRes)`. Add `pizzaRes.timings.duration` to `pizzaRecommendationDuration`. Checks (using `check`): `'pizza: status is 200'` (`pizzaRes.status === 200`) and `'pizza: response has valid recommendation'` applied to parsed value via `validatePizzaRecommendation`. Both must pass for `pizzaOk`.
    3. If `pizzaOk` and parsed value available: `pizzasGenerated.add(1)`, `sleep(pickThinkTimeSeconds())`, time `ratingRes = submitRating(baseUrl, session.token, pizza.id, pickStars())`, add `ratingRes.timings.duration` to `ratingSubmissionDuration`, parse with `parseJson<Rating>`, checks `'rating: status is 201'` and `'rating: response has valid rating'`. If ok: `ratingsSubmitted.add(1)` and `flowOk` stays true; else `flowOk = false`; `sleep(pickThinkTimeSeconds())`.
    4. If pizza failed: `flowOk = false` (do not rate).
    5. Always at end: `businessFlowDuration.add(Date.now() - startedAt)` and `businessFlowSuccess.add(flowOk ? 1 : 0)`. No uncaught throw path for malformed responses or non-2xx.
  - If `pizzaRes.json()` fails, `parseJson` returns null and validation check fails cleanly.

- [ ] **Step 5: Implement smoke entry** — `tests/smoke.ts`:

```ts
import { createSession, logout } from '../api/auth.ts';
import { runContractChecks } from '../api/contract.ts';
import { readEnv } from '../config/env.ts';
import { buildOptions } from '../config/options.ts';
import type { AuthSession } from '../domain/types.ts';
import { orderPizzaJourney } from '../journeys/order-pizza.ts';

const env = readEnv();
export const options = buildOptions('smoke', env);

export function setup(): AuthSession {
  return createSession(env.baseUrl);
}

export function teardown(session: AuthSession): void {
  if (session?.token) logout(env.baseUrl, session.token);
}

export default function (session: AuthSession): void {
  orderPizzaJourney(env.baseUrl, session);
  runContractChecks(env.baseUrl);
}
```

- [ ] **Step 6: Verify smoke against the public target using pinned k6**

Run (PowerShell, repo root):
```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
& $env:K6_BIN run tests/smoke.ts
```
Expected: exit 0; 1 iteration complete; setup registers/logs in and teardown logs out; all checks pass; thresholds pass (custom check names appear under checks). If any check fails, investigate (do not loosen thresholds to make it pass without justification; record observed latencies for tuning).

- [ ] **Step 7: Format, typecheck, commit**

Run: `npm run format && npm run typecheck`
```bash
git add data src/lib/data.ts src/lib/data.test.ts src/journeys tests/smoke.ts
git commit -m "feat: add QuickPizza presets, order-pizza journey and smoke suite"
```

---

### Task 8: Cross-platform k6 runner CLI

**Files:**
- Create: `scripts/run.mjs`

**Interfaces:**
- Consumes: `package.json` scripts (already wired), k6 binary (PATH or `K6_BIN`).
- Produces: CLI `node scripts/run.mjs <suite> [options]` with suites `smoke|load|stress|spike|soak` and options:
  - `--target <url>` → `BASE_URL`
  - `--vus <n>` → `VUS`
  - `--duration <dur>` → `DURATION`
  - `--prometheus` → adds `-o experimental-prometheus-rw`; sets `K6_PROMETHEUS_RW_SERVER_URL` to `process.env.PROMETHEUS_RW_URL ?? 'http://localhost:9090/api/v1/write'` (unless already set via `K6_PROMETHEUS_RW_SERVER_URL`) and `K6_PROMETHEUS_RW_TREND_STATS='p(95),p(99),avg,max'`
  - `--live-dashboard` → do not set `K6_WEB_DASHBOARD_PORT=-1`
  - `--no-report` → skip `K6_WEB_DASHBOARD*` export env
  - `--allow-public-load` → `ALLOW_PUBLIC_LOAD=true`
  - `--help` / `-h` → usage text, exit 0
  - Defaults: load `.env` from repo root if present via `process.loadEnvFile`; ensure `reports/` exists (`mkdirSync recursive`); set `K6_WEB_DASHBOARD=true`, `K6_WEB_DASHBOARD_PERIOD=500ms`, `K6_WEB_DASHBOARD_EXPORT=reports/<suite>-report.html`, `K6_WEB_DASHBOARD_PORT=-1`; cwd = repo root (derived from `import.meta.url`).
  - k6 version check: `spawnSync(k6Bin, ['version'], { encoding: 'utf8' })`; if missing/fails print actionable error (install k6 v1.0+, or set `K6_BIN`) and exit 1; parse `/v(\d+)\.(\d+)\.(\d+)/`; if major < 1 print error explaining k6 v1.0+ is required and how to set `K6_BIN`, exit 1.
  - Spawn `k6 run [...outArgs, 'tests/<suite>.ts']` with `stdio: 'inherit'`, inherited/modified env; propagate exit code (`status ?? 1`); print generated report paths if they exist.

- [ ] **Step 1: Implement `scripts/run.mjs`** per Interfaces. Unknown suite / missing suite → print usage to stderr and exit 1. Keep it readable (~100–150 lines), no external deps.

- [ ] **Step 2: Verify runner behavior**

Run (PowerShell, repo root):
```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
node scripts/run.mjs smoke
```
Expected: exit 0; `reports/smoke-report.html` created (non-trivial size); summary files come in Task 9; runner prints report path.

Also verify:
- `node scripts/run.mjs nope` → usage/error, exit non-zero.
- `node scripts/run.mjs load --vus 100` → guard message (`Refusing to run...`), exit non-zero, no traffic run.
- `Remove-Item Env:K6_BIN; node scripts/run.mjs smoke` → clear "requires k6 v1.0+" style error (installed k6 is v0.55.2), exit non-zero.

- [ ] **Step 3: Format and commit**

```bash
npm run format
git add scripts/run.mjs
git commit -m "feat: add cross-platform k6 runner CLI"
```

---

### Task 9: Summary formatter, handleSummary reporting, and smoke wiring

**Files:**
- Create: `src/lib/summary.ts`, `src/lib/summary.test.ts`, `src/reporting/summary.ts`
- Modify: `tests/smoke.ts` (add `handleSummary`)

**Interfaces:**
- Consumes: `SuiteName` (`src/config/suites.ts`), `AuthSession` shape in `setup_data`, `DEFAULT_BASE_URL` (`src/config/env.ts`).
- Produces:
  - `src/lib/summary.ts` (pure):
    - `interface K6MetricEntry { type: string; contains?: string; values: Record<string, number>; thresholds?: Record<string, { ok: boolean }> }`
    - `interface K6SummaryData { metrics: Record<string, K6MetricEntry>; state?: { testRunDurationMs?: number }; setup_data?: { runId?: string }; [key: string]: unknown }`
    - `interface SummaryMeta { suite: SuiteName; target: string; runId: string }`
    - `interface SummaryThreshold { metric: string; threshold: string; ok: boolean }`
    - `interface SummaryJson { suite: SuiteName; target: string; runId: string; passed: boolean; durationMs: number; thresholds: SummaryThreshold[]; metrics: Record<string, number | null> }`
    - `extractSummaryJson(data: K6SummaryData, meta: SummaryMeta): SummaryJson` — thresholds flattened from all metrics in `Object.entries(data.metrics)` order then threshold key order; `passed` = every threshold ok (true when no thresholds); `durationMs` = `state?.testRunDurationMs ?? 0`; metric keys/values (null if missing):
      - `http_requests_count` ← `http_reqs.values.count`
      - `http_req_failed_rate` ← `http_req_failed.values.rate`
      - `checks_rate` ← `checks.values.rate`
      - `http_req_duration_p95_ms` ← `http_req_duration.values['p(95)']`
      - `http_req_duration_p99_ms` ← `http_req_duration.values['p(99)']`
      - `business_flow_success_rate` ← `business_flow_success.values.rate`
      - `business_flow_duration_p95_ms` ← `business_flow_duration.values['p(95)']`
      - `pizza_recommendation_duration_p95_ms` ← `pizza_recommendation_duration.values['p(95)']`
      - `rating_submission_duration_p95_ms` ← `rating_submission_duration.values['p(95)']`
      - `pizzas_generated_count` ← `pizzas_generated.values.count`
      - `ratings_submitted_count` ← `ratings_submitted.values.count`
    - `formatMarkdownSummary(data: K6SummaryData, meta: SummaryMeta): string` — exact template:
      ```
      # k6 <suite> test summary

      - **Target:** <target>
      - **Run ID:** <runId>
      - **Duration:** <seconds to 1 decimal> s
      - **Result:** PASS|FAIL

      ## Key metrics

      | Metric | Value |
      | --- | --- |
      | HTTP requests | <count or n/a> |
      | HTTP request failed rate | <rate as %> |
      | Checks pass rate | <rate as %> |
      | HTTP request duration p95 | <ms to 1 decimal> ms |
      | HTTP request duration p99 | <ms to 1 decimal> ms |
      | Business flow success | <rate as %> |
      | Business flow duration p95 | <ms to 1 decimal> ms |
      | Pizza recommendation p95 | <ms to 1 decimal> ms |
      | Rating submission p95 | <ms to 1 decimal> ms |
      | Pizzas generated | <count or n/a> |
      | Ratings submitted | <count or n/a> |

      ## Thresholds

      | Metric | Threshold | Result |
      | --- | --- | --- |
      | <metric> | <threshold> | PASS|FAIL |
      ```
      Percent format `(rate * 100).toFixed(2) + '%'`; ms format `value.toFixed(1) + ' ms'`; counts `String(Math.round(value))`; missing → `n/a`. If no thresholds, table has a single row `| - | - | - |` or empty body; tests only assert present thresholds.
  - `src/reporting/summary.ts` (k6 runtime): `summaryFor(suite: SuiteName, data: K6SummaryData): Record<string, string>` — meta `{ suite, target: __ENV.BASE_URL ?? DEFAULT_BASE_URL, runId: data.setup_data?.runId ?? 'n/a' }`; returns `{ stdout: md, [`reports/${suite}.summary.json`]: JSON.stringify(json, null, 2) + '\n', [`reports/${suite}.summary.md`]: md }`.

- [ ] **Step 1: Write failing tests** — `src/lib/summary.test.ts`

Use fixture data:
```ts
const data = {
  metrics: {
    http_reqs: { type: 'counter', values: { count: 42 } },
    http_req_failed: { type: 'rate', values: { rate: 0 }, thresholds: { 'rate<0.01': { ok: true } } },
    checks: { type: 'rate', values: { rate: 1 }, thresholds: { 'rate>0.99': { ok: true } } },
    http_req_duration: { type: 'trend', values: { 'p(95)': 312.47, 'p(99)': 488.12 }, thresholds: { 'p(95)<1000': { ok: true } } },
    business_flow_success: { type: 'rate', values: { rate: 1 }, thresholds: { 'rate>0.99': { ok: true } } },
    business_flow_duration: { type: 'trend', values: { 'p(95)': 850 } },
    pizza_recommendation_duration: { type: 'trend', values: { 'p(95)': 300 } },
    rating_submission_duration: { type: 'trend', values: { 'p(95)': 250 } },
    pizzas_generated: { type: 'counter', values: { count: 20 } },
    ratings_submitted: { type: 'counter', values: { count: 20 } },
  },
  state: { testRunDurationMs: 61200 },
};
const meta = { suite: 'load' as const, target: 'https://quickpizza.grafana.com', runId: 'k6_abc' };
```
Assertions:
- `extractSummaryJson` → `passed: true`, `durationMs: 61200`, threshold entry `{ metric: 'http_req_failed', threshold: 'rate<0.01', ok: true }`, metrics `http_req_duration_p95_ms` === 312.47, `pizzas_generated_count` === 20.
- `passed` false when one threshold `ok: false`; missing metrics become `null`; markdown shows `n/a`; empty metrics does not throw.
- `formatMarkdownSummary` contains `# k6 load test summary`, `| HTTP request duration p95 | 312.5 ms |`, `| Checks pass rate | 100.00% |`, `| http_req_failed | rate<0.01 | PASS |`, `**Result:** PASS`; with failing threshold contains `| rate<0.01 | FAIL |` and `**Result:** FAIL`.

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run src/lib/summary.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/summary.ts` and `src/reporting/summary.ts`** per Interfaces.

- [ ] **Step 4: Wire `handleSummary` into `tests/smoke.ts`**

Modify `tests/smoke.ts`: import `summaryFor` from `../reporting/summary.ts` and `type K6SummaryData` from `../lib/summary.ts`; add:
```ts
export function handleSummary(data: K6SummaryData) {
  return summaryFor('smoke', data);
}
```

- [ ] **Step 5: Verify smoke generates all reports**

Run (PowerShell):
```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
npm run smoke
Get-ChildItem reports | Select-Object Name, Length
Get-Content reports/smoke.summary.md
```
Expected: exit 0; `reports/smoke-report.html`, `reports/smoke.summary.json`, `reports/smoke.summary.md` exist; markdown shows `**Result:** PASS`, run ID `k6_...`, real metrics/threshold rows.

- [ ] **Step 6: Run tests, format, commit**

Run: `npx vitest run src/lib/summary.test.ts && npm run format && npm run typecheck`
```bash
git add src/lib/summary.ts src/lib/summary.test.ts src/reporting tests/smoke.ts
git commit -m "feat: add markdown and JSON summary reporting"
```

---

### Task 10: Remaining suite entry points (load, stress, spike, soak)

**Files:**
- Create: `tests/load.ts`, `tests/stress.ts`, `tests/spike.ts`, `tests/soak.ts`

**Interfaces:**
- Consumes: same modules as `tests/smoke.ts` (minus `runContractChecks`).
- Produces: four entries, each identical wiring to smoke except suite name and no contract checks:
  - `const env = readEnv();`
  - `export const options = buildOptions('<suite>', env);`
  - `setup` → `createSession(env.baseUrl)`; `teardown` → logout when token present; `default(session)` → `orderPizzaJourney(env.baseUrl, session)`.
  - `handleSummary(data: K6SummaryData)` → `summaryFor('<suite>', data)`.

- [ ] **Step 1: Create the four entry files** (`load.ts`, `stress.ts`, `spike.ts`, `soak.ts`) with suite names `'load'`, `'stress'`, `'spike'`, `'soak'`.

- [ ] **Step 2: Verify bundling of all entries with `k6 inspect`**

Run (PowerShell):
```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
foreach ($s in 'smoke','load','stress','spike','soak') { & $env:K6_BIN inspect "tests/$s.ts" > $null; "$s exit=$LASTEXITCODE" }
```
Expected: each `exit=0`.

- [ ] **Step 3: Verify load suite with default public-safe profile**

Run: `npm run load` with `K6_BIN` set.
Expected: exit 0 after ~1m; thresholds pass; `reports/load-report.html`, `load.summary.json`, `load.summary.md` created; summary Result PASS. Record observed p95/p99 numbers for README and threshold tuning notes.

- [ ] **Step 4: Format, typecheck, commit**

Run: `npm run format && npm run typecheck`
```bash
git add tests
git commit -m "feat: add load, stress, spike and soak suite entries"
```

---

### Task 11: Verify suites locally and tune SLOs (if needed)

**Files:**
- Create: `observability/docker-compose.yml` initially (for the `quickpizza` service only? No — full stack in Task 12; this task can use `docker run` directly for QuickPizza, or create a minimal compose in Task 12. Simplest: use `docker run -d --name quickpizza -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest`).
- Modify (only if evidence requires): `src/config/thresholds.ts`, `src/config/thresholds.test.ts`, `src/config/options.test.ts` (threshold assertions), and README notes later.

- [ ] **Step 1: Try to make Docker available**

Run: `docker info` (expected currently to fail). If it fails:
```powershell
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
```
Poll `docker info` every ~5s for up to ~180s. If still down, skip Steps 2–3 and record clearly that local-container verification is pending; continue with Task 12 static validation notes and final report. Do not fabricate results.

- [ ] **Step 2: Start local QuickPizza and verify auth/journey against it**

```powershell
docker run -d --name quickpizza -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest
# wait until (Invoke-WebRequest http://localhost:3333/ready).StatusCode -eq 200
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
npm run smoke -- --target http://localhost:3333
```
Expected: exit 0, Result PASS, HTML + summaries generated. This also confirms local QuickPizza supports register→login→pizza→rating flow.

- [ ] **Step 3: Run all five suites against local QuickPizza**

Run: `npm run stress`, `npm run spike`, `npm run soak`, `npm run load` with `--target http://localhost:3333` (load/stress/spike/soak total ~10 minutes; run sequentially; capture summary results). If a default threshold fails on local due to genuine environment behavior, record actual metrics and either (a) leave thresholds as SLOs and note local run failure, or (b) tune only with documented justification. Keep public defaults within guard limits at all times.
Expected: all suites complete with PASS summaries (or documented, justified tuning committed with tests updated).

- [ ] **Step 4: Commit any threshold tuning**

```bash
git add src/config tests reports/.gitkeep
git commit -m "chore: tune thresholds from local verification runs"
```
(Skip commit if no changes.)

---

### Task 12: Observability stack (Compose, Prometheus, Grafana provisioning + dashboard)

**Files:**
- Create: `observability/docker-compose.yml`, `observability/prometheus.yml`, `observability/grafana/provisioning/datasources/prometheus.yml`, `observability/grafana/provisioning/dashboards/dashboards.yml`, `observability/grafana/dashboards/k6-performance.json`

**Interfaces:**
- Consumes: k6 runner `--prometheus` (Task 8), local QuickPizza service.
- Produces:
  - Compose services:
    - `quickpizza`: `ghcr.io/grafana/quickpizza-local:latest`, ports `3333:3333`.
    - `prometheus`: `prom/prometheus:v3.17.0`, command `--config.file=/etc/prometheus/prometheus.yml`, `--web.enable-remote-write-receiver`; volume `./prometheus.yml:/etc/prometheus/prometheus.yml:ro`; port `9090:9090`.
    - `grafana`: `grafana/grafana:13.2.8`, env `GF_SECURITY_ADMIN_USER: admin`, `GF_SECURITY_ADMIN_PASSWORD: admin`, `GF_AUTH_ANONYMOUS_ENABLED: "true"`, `GF_AUTH_ANONYMOUS_ORG_ROLE: Admin`; volumes `./grafana/provisioning:/etc/grafana/provisioning:ro` and `./grafana/dashboards:/var/lib/grafana/dashboards:ro`; port `3000:3000`; `depends_on: [prometheus]`. `name: k6-performance-framework`.
  - `prometheus.yml`: `global.scrape_interval: 15s`; self-scrape job `prometheus` → `localhost:9090`.
  - Datasource provisioning YAML: name `Prometheus`, type `prometheus`, uid `prometheus`, `isDefault: true`, url `http://prometheus:9090`.
  - Dashboard provider YAML: file provider, name `k6`, folder `k6 Performance`, options path `/var/lib/grafana/dashboards`.
  - `k6-performance.json`: Grafana dashboard schema, `uid: "k6-performance"`, title `k6 Performance Overview`, time range last 15m, refresh `5s` (or `5m`? use `5s` for live demo), panels using datasource `{ "type": "prometheus", "uid": "prometheus" }`, gridPos layout. Panels (metric names MUST be verified against Prometheus after the first remote-write run via `http://localhost:9090/api/v1/label/__name__/values`; use the discovered `k6_*` names):
    1. Request rate (timeseries): `sum(rate(k6_http_reqs_total[30s]))`
    2. Error rate (stat/timeseries): failed rate gauge from `k6_http_req_failed_rate`
    3. Active VUs (timeseries): `k6_vus`
    4. Response time p95/p99 (timeseries): trend-derived `k6_http_req_duration_p95`/`_p99` (confirm actual names; include avg/max if present)
    5. Checks pass rate (stat/timeseries): `k6_checks_rate`
    6. Business flow success (timeseries): `k6_business_flow_success_rate`
    7. Business step latency p95 (timeseries): pizza recommendation + rating submission trends
    8. Business throughput (timeseries): `k6_pizzas_generated_total`, `k6_ratings_submitted_total` (confirm counter naming; counters may have `_total`)
    Use `legendFormat` and units (req/s, percent 0–1 or 0–100 as applicable, ms, short) consistent with discovered values. Keep queries simple/robust.

- [ ] **Step 1: Create compose, prometheus, and Grafana provisioning files** per Interfaces. Start the stack: `npm run observability:up`. If Docker daemon is unavailable (see Task 11), run `docker compose -f observability/docker-compose.yml config > $null` to validate syntax and note runtime verification pending; still write the provisioning files and a best-effort dashboard JSON from the documented mapping, marked as unverified at runtime? Prefer: if Docker unavailable, explain in final report; dashboard JSON still authored, clearly marked unverified.

- [ ] **Step 2: Run a test with Prometheus output and discover metric names**

```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
npm run load -- --target http://localhost:3333 --vus 2 --duration 30s --prometheus
(Invoke-RestMethod "http://localhost:9090/api/v1/label/__name__/values").data | Where-Object { $_ -like 'k6_*' }
```
Expected: run completes; list of `k6_*` metric names printed. Capture the exact names for dashboard queries.

- [ ] **Step 3: Author `k6-performance.json`** with panels/queries per discovered names and Interfaces. Restart Grafana if needed (`docker compose -f observability/docker-compose.yml restart grafana`), then verify provisioning:
```powershell
(Invoke-RestMethod -Uri "http://localhost:3000/api/dashboards/uid/k6-performance" -Headers @{ Authorization = "Basic " + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("admin:admin")) }).dashboard.title
```
Expected: `k6 Performance Overview`. Also spot-check each panel's PromQL via `http://localhost:9090/api/v1/query?query=...` returns data after a new `--prometheus` run (or check via Grafana dashboard JSON that queries match discovered metric names).

- [ ] **Step 4: Verification run with full stack**

Run `npm run load -- --target http://localhost:3333 --vus 5 --duration 1m --prometheus` and confirm metrics visible in Prometheus + dashboard provisioned. Capture a screenshot for Task 14 if a browser is available (Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`, Edge at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`; headless `--headless=new --screenshot=... --window-size=1600,1000 --virtual-time-budget=8000 http://localhost:3000/d/k6-performance`), verify the image shows panels with data rather than an error page.

- [ ] **Step 5: Commit**

```bash
git add observability
git commit -m "feat: add Prometheus and Grafana observability stack with k6 dashboard"
```

---

### Task 13: GitHub Actions workflows

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/load.yml`, `.github/workflows/publish-report.yml`

**Interfaces:**
- Consumes: npm scripts (`format:check`, `typecheck`, `test`, `smoke`, `load`), runner CLI, local QuickPizza image, pinned actions per Global Constraints.
- Produces:
  - `ci.yml`: triggers `push` (branches `[main]`) and `pull_request`.
    - Job `quality` (ubuntu-latest): checkout@v7 → setup-node@v7 (`node-version: '22'`, `cache: 'npm'`) → `npm ci` → `npm run format:check` → `npm run typecheck` → `npm test`.
    - Job `smoke` (ubuntu-latest): checkout@v7 → setup-node@v7 (node 22, cache npm) → `grafana/setup-k6-action@v1` with `k6-version: '2.4.0'` → `npm ci` → `docker run -d --name quickpizza -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest` → wait loop for `http://localhost:3333/ready` (up to 60×1s, dump `docker logs quickpizza` and fail on timeout) → `npm run smoke` with env `BASE_URL: http://localhost:3333` → job summary step (`if: always()`: append `reports/smoke.summary.md` to `$GITHUB_STEP_SUMMARY` if it exists) → `actions/upload-artifact@v7` (`if: always()`, name `smoke-reports`, path `reports/`, `if-no-files-found: warn`).
  - `load.yml`: triggers weekly `schedule` (`cron: '0 6 * * 1'`) and `workflow_dispatch` inputs: `suite` (choice: `load`, `smoke`, `stress`, `spike`, `soak`; default `load`), `base_url` (string, default `https://quickpizza.grafana.com`), `vus` (string, optional), `duration` (string, optional).
    - Job `local-load` (`if: github.event_name == 'schedule'`): checkout@v7 → setup-node@v7 → setup-k6-action → `npm ci` → start local QuickPizza & wait ready → `npm run load` env `BASE_URL: http://localhost:3333` → job summary + upload artifact `local-load-reports` (always()).
    - Job `public-load` (`if: github.event_name == 'workflow_dispatch'`): checkout@v7 → setup-node@v7 → setup-k6-action → `npm ci` → run chosen suite: `node scripts/run.mjs "${{ inputs.suite }}" --target "${{ inputs.base_url }}"` plus conditional `--vus` / `--duration` when inputs non-empty (shell step building args array safely) → job summary (`if: always()`, cat `reports/*.summary.md` if present) → upload artifact `k6-reports` path `reports/` (always(), warn if missing). Never scheduled against public target.
  - `publish-report.yml`: trigger `workflow_dispatch` only. Permissions `contents: read`, `pages: write`, `id-token: write`; concurrency group `pages`, cancel-in-progress false; job `build-and-deploy` environment `github-pages` (url from deploy step): checkout@v7 → setup-node@v7 → setup-k6-action → `npm ci` → start local QuickPizza & wait ready → `npm run load` with `BASE_URL: http://localhost:3333` → assemble `_site/` containing `index.html` (simple styled landing page linking `report.html` and `summary.md`, summarizing what was run) and copies of `reports/load-report.html` → `_site/report.html` and `reports/load.summary.md` → `_site/summary.md` → `actions/configure-pages@v6` → `actions/upload-pages-artifact@v5` (`path: _site`) → `actions/deploy-pages@v5` (id `deployment`, step uses `steps.deployment.outputs.page_url`). Document in README that it is manual and requires Pages configured to GitHub Actions.

- [ ] **Step 1: Create the three workflow files** per Interfaces.

- [ ] **Step 2: Validate YAML syntax and referenced scripts/paths**

Run (repo root): `npx --yes js-yaml .github/workflows/ci.yml > $null; npx --yes js-yaml .github/workflows/load.yml > $null; npx --yes js-yaml .github/workflows/publish-report.yml > $null; "yaml ok"`
Expected: exit 0. Also grep workflow files for `push`/Pages actions in unintended triggers, and ensure `load.yml` schedule job targets localhost only, never the public host.

- [ ] **Step 3: Mirror CI checks locally**

Run: `npm run format:check && npm run typecheck && npm test`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows
git commit -m "ci: add quality, load and report publishing workflows"
```

---

### Task 14: README, samples, and final verification

**Files:**
- Create: `README.md`, `docs/samples/*` (real screenshots/sample summaries from verification runs)
- Possibly modify: `.prettierignore` (ensure `docs/` stays ignored), any docs wording.

**Interfaces:**
- Consumes: everything from prior tasks.
- Produces: showcase README with:
  - Title, one-liner, badges (CI badge pointing to `https://github.com/bharathanandaraj03/k6_performance_framework/actions/workflows/ci.yml/badge.svg`; include only if accurate path — repo remote is `origin` `bharathanandaraj03/k6_performance_framework`).
  - "What this demonstrates" bullets (framework architecture, auth resilience, SLOs/thresholds, observability, CI quality gates, reproducible local runs).
  - Architecture diagram (mermaid or ASCII) showing tests → config/journey/API/metrics/reporting → target (public QuickPizza or local container) → Prometheus/Grafana.
  - Quick start (requires k6 v1.0+ and Node 22+): `npm ci`, `npm run smoke`; note public target default and small-scale etiquette; local target via `npm run observability:up` or `docker run ...` then `npm run smoke -- --target http://localhost:3333`.
  - Suites table (purpose, default profile, thresholds emphasis, when to run) + note overrides apply to load/soak, guard limits 50 VUs / 5 min public with `ALLOW_PUBLIC_LOAD=true`, no unattended public runs.
  - Configuration reference table (`BASE_URL`, `VUS`, `DURATION`, `ALLOW_PUBLIC_LOAD`, `K6_BIN`, `PROMETHEUS_RW_URL`, dashboard envs, `K6_PROMETHEUS_RW_*`) + `runner --help` summary.
  - Reporting section: terminal/Markdown/JSON summary files, HTML report path, sample summary excerpt, screenshots from `docs/samples/` (real captures; if Docker/browser capture unavailable, include real smoke summary excerpt and state screenshots unavailable instead of inventing). Mention `experimental-prometheus-rw` deprecation warning as a known limitation.
  - Observability section: `npm run observability:up`, Grafana `http://localhost:3000` (admin/admin local demo), Prometheus `http://localhost:9090`, `npm run load -- --target http://localhost:3333 --prometheus`, dashboard description; `npm run observability:down`.
  - CI section: ci.yml (quality + local smoke), load.yml (weekly local regression + manual dispatch against chosen target), publish-report.yml (manual Pages deploy; requires Pages enabled; not run automatically).
  - Design decisions & trade-offs (single journey shared across suites; setup registers unique user with login retries for public consistency; local container for heavy/CI tests; guard; custom summary; TypeScript strict; pure helpers unit-tested; no browser tests yet).
  - Adapting to your own API (where to change clients/journey/data/thresholds).
  - Limitations / future work (no browser module, experimental Prometheus output deprecated in k6 v3 favor OTel, public instance scope, Pages opt-in).
  - Project structure tree, license, credits (Grafana QuickPizza demo API).
- Verify `docs/samples/` files exist and are real (copy `reports/smoke.summary.md` etc. from actual runs; screenshots from Chrome/Edge headless if captured successfully).

- [ ] **Step 1: Write README** covering all sections above.

- [ ] **Step 2: Capture/copy real samples** into `docs/samples/` (e.g., `smoke.summary.md`, `load.summary.md`, dashboard screenshot, HTML report screenshot if browser capture succeeds; verify files are non-trivial and show real data).

- [ ] **Step 3: Final full verification matrix** (PowerShell, repo root; `K6_BIN` set to pinned v2.4.0 binary):

```powershell
$env:K6_BIN = "C:\Users\Bharath\AppData\Local\Temp\opencode\k6-v2.4.0\k6-v2.4.0-windows-amd64\k6.exe"
npm run format:check
npm run typecheck
npm test
npm run smoke
npm run load
node scripts/run.mjs load --vus 100   # expect guard refusal, non-zero
```
Also (if Docker was available) verify local-target smoke/load and observability stack; if not, note it. Confirm `git status --short` shows only intended tracked files (reports ignored, `.env` absent) and review `git log --oneline`.

- [ ] **Step 4: Format and commit**

```bash
npm run format
git add README.md docs/samples
git commit -m "docs: add portfolio README and real sample results"
```

---

## Self-Review Notes (completed during planning)

- Spec coverage mapped: goals §8.2–8.12 → Tasks 2–13; architecture files → Tasks 2–12; auth resilience/public propagation → Tasks 5–6; safety guard → Tasks 3–4; CI/Pages → Task 13; docs/samples → Task 14; pending decision (no push/Pages side effects) → Global Constraints.
- All interfaces use consistent names (`RuntimeEnv`, `getSuiteLimits`, `buildOptions`, `thresholdsFor`, `createSession`/`AUTH_POLICY`, `SessionDeps`, `summaryFor`, `K6SummaryData`, `SuiteName`) across tasks.
- Review Focus items each have an explicit test in the owning task (Tasks 5, 3, 2–3, 3–4, 6).
