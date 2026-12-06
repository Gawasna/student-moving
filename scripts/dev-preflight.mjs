#!/usr/bin/env node
/**
 * Pre-flight status check executed before `npm run dev` starts SERVER and WEB.
 * Verifies environment sanity, PostgreSQL reachability, Storage HTTP health,
 * and local dev port availability without printing any secrets.
 */

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DEFAULT_DB_URL = 'postgresql://postgres:postgres@localhost:5432/student_moving_db?schema=public';
const DEFAULT_STORAGE_ENDPOINT = 'http://hp:5050';
const DEFAULT_SERVER_PORT = 4000;
const DEFAULT_WEB_PORT = 3000;
const PROBE_TIMEOUT_MS = 3000;

function parseArgs(argv) {
  const flags = new Set();
  for (const token of argv) {
    if (token.startsWith('--')) {
      flags.add(token.slice(2));
    }
  }
  if (process.env.npm_config_no_strict === 'true' || process.env.PREFLIGHT_NO_STRICT === '1') {
    flags.add('no-strict');
  }
  return { noStrict: flags.has('no-strict') };
}

function loadEnvContext() {
  const envPath = path.join(ROOT_DIR, '.env');
  const hasDotEnv = fs.existsSync(envPath);
  const fileEnv = {};

  if (hasDotEnv) {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const normalized = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
      const eqIdx = normalized.indexOf('=');
      if (eqIdx === -1) continue;
      const key = normalized.slice(0, eqIdx).trim();
      const value = normalized.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (key) fileEnv[key] = value;
    }
  }

  // Runtime process.env overrides .env file values, matching dotenv behavior.
  const merged = { ...fileEnv };
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) merged[k] = v;
  }

  return { hasDotEnv, env: merged };
}

function parseTargetFromUrl(rawUrl, defaultPort) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname;
    const port = parsed.port ? Number.parseInt(parsed.port, 10) : defaultPort;
    if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) {
      return { ok: false, error: 'invalid host or port' };
    }
    return {
      ok: true,
      host,
      port,
      origin: `${parsed.protocol}//${host}:${port}`,
    };
  } catch {
    return { ok: false, error: 'invalid URL format' };
  }
}

function checkEnvConfig(hasDotEnv, env) {
  const warnings = [];
  const summaryParts = [];

  if (!hasDotEnv) {
    warnings.push('.env missing (copy .env.example)');
  }

  const hasDbUrl = Boolean(env.DATABASE_URL?.trim());
  if (!hasDbUrl) {
    warnings.push('DATABASE_URL unset (fallback localhost:5432)');
  } else {
    const dbTarget = parseTargetFromUrl(env.DATABASE_URL.trim(), 5432);
    if (!dbTarget.ok) {
      return {
        name: 'Env Config',
        status: 'FAIL',
        latencyMs: null,
        detail: `DATABASE_URL invalid (${dbTarget.error})`,
        hints: ['Verify DATABASE_URL format in .env (see .env.example).'],
      };
    }
    summaryParts.push(`DB=${dbTarget.host}:${dbTarget.port}`);
  }

  const authSecret = env.AUTH_SECRET?.trim() || '';
  if (!authSecret) {
    warnings.push('AUTH_SECRET unset (dev fallback active)');
  } else if (authSecret.startsWith('change_me')) {
    warnings.push('AUTH_SECRET uses example placeholder');
  } else {
    summaryParts.push('AUTH_SECRET=set');
  }

  const storageDriver = (env.STORAGE_DRIVER || 'filesystem').trim();
  const storageEndpoint = (env.STORAGE_ENDPOINT || env.STORAGE_URL || '').trim();
  summaryParts.push(`STORAGE=${storageDriver}`);

  if (storageDriver === 'http' && !storageEndpoint) {
    warnings.push('STORAGE_ENDPOINT unset for STORAGE_DRIVER=http');
  }

  if (warnings.length > 0) {
    return {
      name: 'Env Config',
      status: 'WARN',
      latencyMs: null,
      detail: warnings.join('; '),
      hints: hasDotEnv ? [] : ['Create .env from .env.example before running backend features.'],
    };
  }

  return {
    name: 'Env Config',
    status: 'PASS',
    latencyMs: null,
    detail: summaryParts.join(', '),
    hints: [],
  };
}

function checkTcpPort(host, port, timeoutMs = PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const started = performance.now();
    let settled = false;
    const socket = net.connect({ host, port });

    const finish = (ok, error = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({
        ok,
        error,
        latencyMs: Math.round(performance.now() - started),
      });
    };

    const timer = setTimeout(() => finish(false, `timeout (${timeoutMs}ms)`), timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('error', (err) => finish(false, err.code || err.message));
  });
}

async function checkPostgres(env) {
  const rawDbUrl = env.DATABASE_URL?.trim() || DEFAULT_DB_URL;
  const target = parseTargetFromUrl(rawDbUrl, 5432);
  if (!target.ok) {
    return {
      name: 'PostgreSQL',
      status: 'FAIL',
      latencyMs: null,
      detail: `Cannot parse DATABASE_URL (${target.error})`,
      hints: ['Fix DATABASE_URL in .env, then run: npm run homelab:check'],
    };
  }

  const probe = await checkTcpPort(target.host, target.port);
  if (probe.ok) {
    return {
      name: 'PostgreSQL',
      status: 'PASS',
      latencyMs: probe.latencyMs,
      detail: `${target.host}:${target.port} reachable`,
      hints: [],
    };
  }

  return {
    name: 'PostgreSQL',
    status: 'FAIL',
    latencyMs: probe.latencyMs,
    detail: `${target.host}:${target.port} unreachable (${probe.error})`,
    hints: [
      'Check HP homelab status: npm run homelab:check',
      'Start HP DB & Storage containers: npm run homelab:up',
    ],
  };
}

async function checkStorageHttp(env, timeoutMs = PROBE_TIMEOUT_MS) {
  const driver = (env.STORAGE_DRIVER || 'filesystem').trim();
  const configuredEndpoint = (env.STORAGE_ENDPOINT || env.STORAGE_URL || '').trim();

  if (driver !== 'http' && !configuredEndpoint) {
    return {
      name: 'Storage HTTP',
      status: 'PASS',
      latencyMs: null,
      detail: `driver=${driver} (${env.STORAGE_PATH || './uploads'})`,
      hints: [],
    };
  }

  const endpoint = configuredEndpoint || DEFAULT_STORAGE_ENDPOINT;
  let parsedBase;
  try {
    parsedBase = new URL(endpoint);
  } catch {
    return {
      name: 'Storage HTTP',
      status: 'WARN',
      latencyMs: null,
      detail: `Invalid STORAGE_ENDPOINT (${endpoint})`,
      hints: ['Set STORAGE_ENDPOINT="http://hp:5050" in .env.'],
    };
  }

  const baseDisplay = `${parsedBase.protocol}//${parsedBase.host}`;
  const healthUrl = `${endpoint.replace(/\/+$/, '')}/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();

  try {
    const res = await fetch(healthUrl, { signal: controller.signal });
    const latencyMs = Math.round(performance.now() - started);
    const bodyText = await res.text();
    let json = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      // Non-JSON response handled below
    }

    if (res.ok && json?.status === 'ok') {
      const ns = Array.isArray(json.namespaces) ? json.namespaces.join(', ') : 'ok';
      return {
        name: 'Storage HTTP',
        status: 'PASS',
        latencyMs,
        detail: `${baseDisplay} healthy (namespaces: ${ns})`,
        hints: [],
      };
    }

    if (res.ok) {
      return {
        name: 'Storage HTTP',
        status: 'PASS',
        latencyMs,
        detail: `${baseDisplay} responded HTTP ${res.status}`,
        hints: [],
      };
    }

    return {
      name: 'Storage HTTP',
      status: 'WARN',
      latencyMs,
      detail: `${baseDisplay}/health returned HTTP ${res.status}`,
      hints: ['Verify HP storage service: npm run homelab:check'],
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const reason = err?.name === 'AbortError' ? `timeout (${timeoutMs}ms)` : (err?.cause?.code || err?.message || 'unreachable');
    return {
      name: 'Storage HTTP',
      status: 'WARN',
      latencyMs,
      detail: `${baseDisplay} unreachable (${reason})`,
      hints: [
        'File uploads/evidences may fail until storage is up: npm run homelab:up',
      ],
    };
  } finally {
    clearTimeout(timer);
  }
}

function tryBindPort(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();

    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
        resolve({ available: false, reason: err.code });
      } else if (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL') {
        // Ignore if host family (e.g. IPv6) is disabled on this machine
        resolve({ available: true });
      } else {
        resolve({ available: false, reason: err.code || err.message });
      }
    });

    const listenOpts = host ? { port, host, exclusive: true } : { port, exclusive: true };
    server.listen(listenOpts, () => {
      server.close(() => resolve({ available: true }));
    });
  });
}

async function checkLocalPort(name, port) {
  const started = performance.now();
  const ipv4Check = await tryBindPort(port, '127.0.0.1');
  const dualCheck = ipv4Check.available ? await tryBindPort(port, undefined) : ipv4Check;
  const latencyMs = Math.round(performance.now() - started);

  if (dualCheck.available) {
    return {
      name,
      status: 'PASS',
      latencyMs,
      detail: `localhost:${port} available`,
      hints: [],
    };
  }

  return {
    name,
    status: 'WARN',
    latencyMs,
    detail: `localhost:${port} already in use (${dualCheck.reason})`,
    hints: [`Free port ${port} or stop the existing process before starting dev servers.`],
  };
}

function formatTable(results) {
  const rows = results.map((r) => ({
    check: r.name,
    status: `[${r.status}]`,
    latency: r.latencyMs === null ? '-' : `${r.latencyMs}ms`,
    detail: r.detail,
  }));

  const widths = {
    check: Math.max(5, ...rows.map((r) => r.check.length)),
    status: Math.max(6, ...rows.map((r) => r.status.length)),
    latency: Math.max(7, ...rows.map((r) => r.latency.length)),
  };

  const lines = [];
  const header = `${'Check'.padEnd(widths.check)}  ${'Status'.padEnd(widths.status)}  ${'Latency'.padEnd(widths.latency)}  Details`;
  lines.push(header);
  lines.push('-'.repeat(Math.min(100, header.length + 24)));

  for (const row of rows) {
    lines.push(
      `${row.check.padEnd(widths.check)}  ${row.status.padEnd(widths.status)}  ${row.latency.padEnd(widths.latency)}  ${row.detail}`
    );
  }
  return lines.join('\n');
}

async function main() {
  const { noStrict } = parseArgs(process.argv.slice(2));
  const { hasDotEnv, env } = loadEnvContext();

  const parsedServerPort = Number.parseInt(env.PORT || String(DEFAULT_SERVER_PORT), 10);
  const serverPort = Number.isInteger(parsedServerPort) && parsedServerPort > 0 ? parsedServerPort : DEFAULT_SERVER_PORT;

  const envResult = checkEnvConfig(hasDotEnv, env);
  const [pgResult, storageResult, serverPortResult, webPortResult] = await Promise.all([
    checkPostgres(env),
    checkStorageHttp(env),
    checkLocalPort('Server Port', serverPort),
    checkLocalPort('Web Port', DEFAULT_WEB_PORT),
  ]);

  const results = [envResult, pgResult, storageResult, serverPortResult, webPortResult];

  console.log('=== Dev Preflight Status ===');
  console.log(formatTable(results));

  const hints = [...new Set(results.flatMap((r) => r.hints))];
  if (hints.length > 0) {
    console.log('\nHints:');
    for (const hint of hints) {
      console.log(`  - ${hint}`);
    }
  }

  const failCount = results.filter((r) => r.status === 'FAIL').length;
  const warnCount = results.filter((r) => r.status === 'WARN').length;

  console.log(`\nSummary: ${results.length - failCount - warnCount} passed, ${warnCount} warning(s), ${failCount} failed.`);

  if (failCount > 0 && !noStrict) {
    console.error('[FAIL] Critical dependency check failed. Pass --no-strict or run `npm run dev:web` for frontend-only dev.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[FAIL] Preflight error: ${err.message}`);
  process.exit(1);
});
