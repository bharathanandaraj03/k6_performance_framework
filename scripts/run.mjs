#!/usr/bin/env node
// Cross-platform k6 runner for this repository. Usage:
//   node scripts/run.mjs <smoke|load|stress|spike|soak> [options]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SUITES = ['smoke', 'load', 'stress', 'spike', 'soak'];
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const USAGE = `Usage: node scripts/run.mjs <suite> [options]

Suites: ${SUITES.join(', ')}

Options:
  --target <url>         Target base URL (sets BASE_URL)
  --vus <n>              Virtual users override (load/soak)
  --duration <dur>       Duration override, e.g. 30s or 2m (load/soak)
  --prometheus           Stream metrics to Prometheus (experimental-prometheus-rw)
  --live-dashboard       Keep k6's live web dashboard bound to a port
  --no-report            Skip the HTML report export
  --allow-public-load    Bypass the public QuickPizza load guard
  -h, --help             Show this help

Environment:
  K6_BIN                 Path to k6 v1.0+ (defaults to "k6" on PATH)
  BASE_URL               Target base URL (default: https://quickpizza.grafana.com)
`;

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = {
    suite: undefined,
    target: undefined,
    vus: undefined,
    duration: undefined,
    prometheus: false,
    liveDashboard: false,
    noReport: false,
    allowPublicLoad: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const takeValue = () => {
      const value = argv[i + 1];
      if (value === undefined) fail(`Missing value for ${arg}\n\n${USAGE}`);
      i += 1;
      return value;
    };

    switch (arg) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '--target':
        options.target = takeValue();
        break;
      case '--vus':
        options.vus = takeValue();
        break;
      case '--duration':
        options.duration = takeValue();
        break;
      case '--prometheus':
        options.prometheus = true;
        break;
      case '--live-dashboard':
        options.liveDashboard = true;
        break;
      case '--no-report':
        options.noReport = true;
        break;
      case '--allow-public-load':
        options.allowPublicLoad = true;
        break;
      default:
        if (arg.startsWith('-')) fail(`Unknown option: ${arg}\n\n${USAGE}`);
        if (options.suite !== undefined) fail(`Unexpected argument: ${arg}\n\n${USAGE}`);
        options.suite = arg;
    }
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  process.stdout.write(USAGE);
  process.exit(0);
}
if (!options.suite || !SUITES.includes(options.suite)) {
  const label = options.suite ? `Unknown suite: ${options.suite}` : 'Missing suite';
  fail(`${label}\n\n${USAGE}`);
}

const envPath = join(REPO_ROOT, '.env');
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const suite = options.suite;
const env = { ...process.env };
const reportPath = join(REPO_ROOT, 'reports', `${suite}-report.html`);

mkdirSync(join(REPO_ROOT, 'reports'), { recursive: true });

if (options.target !== undefined) env.BASE_URL = options.target;
if (options.vus !== undefined) env.VUS = options.vus;
if (options.duration !== undefined) env.DURATION = options.duration;
if (options.allowPublicLoad) env.ALLOW_PUBLIC_LOAD = 'true';

if (!options.noReport) {
  env.K6_WEB_DASHBOARD = 'true';
  env.K6_WEB_DASHBOARD_PERIOD = '500ms';
  env.K6_WEB_DASHBOARD_EXPORT = `reports/${suite}-report.html`;
  if (!options.liveDashboard) {
    env.K6_WEB_DASHBOARD_PORT = '-1';
  }
}

const outArgs = [];
if (options.prometheus) {
  outArgs.push('-o', 'experimental-prometheus-rw');
  if (!env.K6_PROMETHEUS_RW_SERVER_URL) {
    env.K6_PROMETHEUS_RW_SERVER_URL =
      process.env.PROMETHEUS_RW_URL ?? 'http://localhost:9090/api/v1/write';
  }
  env.K6_PROMETHEUS_RW_TREND_STATS = 'p(95),p(99),avg,max';
}

const k6Bin = env.K6_BIN || 'k6';
const versionResult = spawnSync(k6Bin, ['version'], { encoding: 'utf8' });
if (versionResult.error) {
  fail(
    `Unable to run k6 (${k6Bin}): ${versionResult.error.message}\n` +
      'Install k6 v1.0+ and make it available on PATH, or set K6_BIN to the k6 executable.',
  );
}
if (versionResult.status !== 0) {
  fail(
    `k6 version check failed (${k6Bin}): ${(versionResult.stderr || versionResult.stdout || '').trim()}\n` +
      'Install k6 v1.0+ or set K6_BIN to a working k6 executable.',
  );
}
const versionOutput = `${versionResult.stdout ?? ''}${versionResult.stderr ?? ''}`;
const versionMatch = /v(\d+)\.(\d+)\.(\d+)/.exec(versionOutput);
if (!versionMatch) {
  fail(
    `Could not determine k6 version from "${versionOutput.trim()}".\n` +
      'k6 v1.0+ is required; set K6_BIN to a k6 v1.0+ executable.',
  );
}
const major = Number(versionMatch[1]);
if (major < 1) {
  fail(
    `k6 v1.0+ is required, but ${k6Bin} reported v${versionMatch.slice(1).join('.')}.\n` +
      'Install k6 v1.0+ or point K6_BIN at a newer k6 executable.',
  );
}

const reportExistedBefore = existsSync(reportPath);
const reportMtimeBefore = reportExistedBefore ? statSync(reportPath).mtimeMs : 0;

const runResult = spawnSync(k6Bin, ['run', ...outArgs, `tests/${suite}.ts`], {
  cwd: REPO_ROOT,
  env,
  stdio: 'inherit',
});
const exitCode = runResult.status ?? 1;
if (
  !options.noReport &&
  existsSync(reportPath) &&
  (!reportExistedBefore || statSync(reportPath).mtimeMs !== reportMtimeBefore)
) {
  process.stdout.write(`\nHTML report: reports/${suite}-report.html\n`);
}
process.exit(exitCode);
