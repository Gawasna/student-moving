#!/usr/bin/env node
/**
 * Homelab Automation CLI (MSI dev laptop -> HP homelab via SSH/Tailscale).
 * Keeps Docker DB, Storage, and Adminer managed on HP without running DB/Storage on MSI.
 */

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const LOCAL_INFRA_DIR = path.join(ROOT_DIR, 'infra', 'homelab');
const BACKUPS_DIR = path.join(ROOT_DIR, 'backups');

const SSH_TARGET = process.env.HOMELAB_SSH || 'gawasyu@hp';
const HOMELAB_HOST = process.env.HOMELAB_HOST || 'hp';
const REMOTE_INFRA_DIR = process.env.HOMELAB_DIR || '~/student-moving-infra';
const EXPECTED_TAILSCALE_IP = '100.103.109.18';

// Non-secret config artifacts synced between local infra/homelab and HP:~/student-moving-infra
const SYNC_FILES = [
  { rel: 'docker-compose.yml', executable: false },
  { rel: 'storage-server.js', executable: false },
  { rel: 'scripts/allow-firewall.sh', executable: true },
  { rel: 'scripts/install-systemd.sh', executable: true },
  { rel: 'systemd/student-moving-infra.service', executable: false },
];

function parseArgs(argv) {
  const [command = 'check', ...rest] = argv;
  const flags = new Set();
  const options = {};
  for (const token of rest) {
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx === -1) {
      flags.add(token.slice(2));
    } else {
      options[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
    }
  }
  // Support npm on Windows PowerShell where `--` can be consumed by the shell and forwarded via npm_config_*
  if (process.env.npm_config_dry_run === 'true') flags.add('dry-run');
  if (process.env.npm_config_no_restart === 'true') flags.add('no-restart');
  if (process.env.npm_config_service && !options.service) options.service = process.env.npm_config_service;
  if (process.env.npm_config_tail && !options.tail) options.tail = process.env.npm_config_tail;
  return { command, flags, options };
}

function toLf(bufOrStr) {
  const str = Buffer.isBuffer(bufOrStr) ? bufOrStr.toString('utf8') : String(bufOrStr);
  return Buffer.from(str.replace(/\r\n/g, '\n'), 'utf8');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readLocalEnvMap() {
  const envPath = path.join(ROOT_DIR, '.env');
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    map[key] = val;
  }
  return map;
}

function runSsh(remoteCmd, { input, capture = false } = {}) {
  const args = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', SSH_TARGET, remoteCmd];
  const res = spawnSync('ssh', args, {
    input,
    encoding: capture ? 'utf8' : undefined,
    stdio: capture ? ['pipe', 'pipe', 'pipe'] : 'inherit',
  });
  return res;
}

function checkTcpPort(host, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: timeoutMs }, () => {
      socket.destroy();
      resolve({ ok: true });
    });
    socket.on('error', (err) => resolve({ ok: false, error: err.message }));
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
  });
}

async function checkHttpJson(url, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { ok: res.ok, status: res.status, json, text };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

function fetchRemoteFile(relPath) {
  const remotePath = `${REMOTE_INFRA_DIR}/${relPath}`.replace(/\\/g, '/');
  const res = runSsh(`if [ -f ${remotePath} ]; then cat ${remotePath}; else exit 44; fi`, { capture: true });
  if (res.status === 44) return { exists: false, content: null };
  if (res.status !== 0) {
    throw new Error(`Failed reading remote ${remotePath}: ${res.stderr || `exit ${res.status}`}`);
  }
  return { exists: true, content: toLf(res.stdout) };
}

function uploadRemoteFile(relPath, lfBuffer, executable) {
  const remotePath = `${REMOTE_INFRA_DIR}/${relPath}`.replace(/\\/g, '/');
  const remoteDir = path.posix.dirname(remotePath);
  const cmd = [
    `mkdir -p ${remoteDir}`,
    `if [ -f ${remotePath} ]; then cp ${remotePath} ${remotePath}.bak; fi`,
    `cat > ${remotePath}`,
    executable ? `chmod +x ${remotePath}` : 'true',
  ].join(' && ');
  const res = runSsh(cmd, { input: lfBuffer, capture: true });
  if (res.status !== 0) {
    throw new Error(`Failed uploading ${relPath} to ${SSH_TARGET}: ${res.stderr || `exit ${res.status}`}`);
  }
}

async function cmdCheck() {
  let hasFailure = false;
  console.log('=== [1/5] DNS / Tailscale Resolution ===');
  try {
    const { address } = await dns.lookup(HOMELAB_HOST);
    const tailscaleMatch = address === EXPECTED_TAILSCALE_IP ? 'Tailscale' : 'Non-Tailscale IP';
    console.log(`[OK] ${HOMELAB_HOST} -> ${address} (${tailscaleMatch})`);
  } catch (err) {
    console.error(`[FAIL] DNS lookup '${HOMELAB_HOST}': ${err.message}`);
    hasFailure = true;
  }

  console.log('\n=== [2/5] TCP Ports on HP ===');
  for (const [label, port] of [['PostgreSQL', 5432], ['Storage', 5050], ['Adminer', 8088]]) {
    const probe = await checkTcpPort(HOMELAB_HOST, port);
    if (probe.ok) {
      console.log(`[OK] ${label} (${HOMELAB_HOST}:${port}) -> OPEN`);
    } else {
      console.error(`[FAIL] ${label} (${HOMELAB_HOST}:${port}) -> ${probe.error}`);
      hasFailure = true;
    }
  }

  console.log('\n=== [3/5] Storage HTTP Health ===');
  const storageHealth = await checkHttpJson(`http://${HOMELAB_HOST}:5050/health`);
  if (storageHealth.ok && storageHealth.json?.status === 'ok') {
    const ns = Array.isArray(storageHealth.json.namespaces) ? storageHealth.json.namespaces.join(', ') : 'unknown';
    console.log(`[OK] http://${HOMELAB_HOST}:5050/health -> 200 (namespaces: ${ns})`);
    if (!storageHealth.json.namespaces?.includes('evidences')) {
      console.warn('[WARN] Storage server is missing "evidences" namespace; run homelab:sync.');
    }
  } else {
    console.error(`[FAIL] Storage /health -> ${storageHealth.error || `HTTP ${storageHealth.status}`}`);
    hasFailure = true;
  }

  console.log('\n=== [4/5] Remote Docker Compose & Auto-Start Unit ===');
  const psRes = runSsh(
    `cd ${REMOTE_INFRA_DIR} && docker compose ps -a --format 'table {{.Name}}\t{{.Status}}\t{{.Ports}}' && echo '---SYSTEMD---' && (systemctl is-enabled student-moving-infra.service 2>/dev/null | tail -n 1 || true)`,
    { capture: true }
  );
  if (psRes.status === 0) {
    const [composeOut, systemdOut = ''] = psRes.stdout.split('---SYSTEMD---');
    console.log(composeOut.trim());
    const unitState = systemdOut.trim() || 'not-installed';
    if (unitState === 'enabled') {
      console.log('[OK] systemd unit student-moving-infra.service is enabled');
    } else {
      console.warn(`[WARN] systemd unit student-moving-infra.service is '${unitState}'. Run 'ssh -t ${SSH_TARGET} "sudo ${REMOTE_INFRA_DIR}/scripts/install-systemd.sh"' on HP for reboot auto-start.`);
    }
  } else {
    console.error(`[FAIL] SSH check failed: ${psRes.stderr}`);
    hasFailure = true;
  }

  console.log('\n=== [5/5] Prisma Schema Drift (Read-Only) ===');
  const diffRes = spawnSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['prisma', 'migrate', 'diff', '--from-schema-datasource', './prisma/schema.prisma', '--to-schema-datamodel', './prisma/schema.prisma', '--exit-code'],
    { cwd: ROOT_DIR, encoding: 'utf8', shell: process.platform === 'win32' }
  );
  if (diffRes.status === 0) {
    console.log('[OK] Database schema matches prisma/schema.prisma');
  } else {
    console.error('[FAIL] Schema drift detected or Prisma unreachable:');
    console.error(diffRes.stderr || diffRes.stdout);
    hasFailure = true;
  }

  if (hasFailure) process.exit(1);
}

function cmdPull(dryRun) {
  console.log(`=== Reverse-Sync (${SSH_TARGET}:${REMOTE_INFRA_DIR} -> infra/homelab) ${dryRun ? '[DRY-RUN]' : ''} ===`);
  let changed = 0;
  for (const item of SYNC_FILES) {
    const localPath = path.join(LOCAL_INFRA_DIR, item.rel);
    const remote = fetchRemoteFile(item.rel);
    if (!remote.exists) {
      console.log(`[SKIP] Missing on HP: ${item.rel}`);
      continue;
    }
    const localBuf = fs.existsSync(localPath) ? toLf(fs.readFileSync(localPath)) : null;
    if (localBuf && sha256(localBuf) === sha256(remote.content)) {
      console.log(`[SAME] ${item.rel}`);
      continue;
    }
    changed++;
    if (dryRun) {
      console.log(`[DRY-RUN] Would update local ${item.rel} (${remote.content.length} bytes)`);
    } else {
      fs.mkdirSync(path.dirname(localPath), { recursive: true });
      fs.writeFileSync(localPath, remote.content);
      console.log(`[PULLED] ${item.rel} (${remote.content.length} bytes)`);
    }
  }
  console.log(`Done. ${changed} file(s) ${dryRun ? 'would change' : 'updated'}.`);
}

function cmdSync(dryRun, noRestart) {
  console.log(`=== Forward-Sync (infra/homelab -> ${SSH_TARGET}:${REMOTE_INFRA_DIR}) ${dryRun ? '[DRY-RUN]' : ''} ===`);
  let changed = 0;
  for (const item of SYNC_FILES) {
    const localPath = path.join(LOCAL_INFRA_DIR, item.rel);
    if (!fs.existsSync(localPath)) {
      console.warn(`[WARN] Local template missing, skipping: ${item.rel}`);
      continue;
    }
    const localBuf = toLf(fs.readFileSync(localPath));
    const remote = fetchRemoteFile(item.rel);
    if (remote.exists && sha256(remote.content) === sha256(localBuf)) {
      console.log(`[SAME] ${item.rel}`);
      continue;
    }
    changed++;
    const statusLabel = remote.exists ? 'UPDATE' : 'CREATE';
    if (dryRun) {
      console.log(`[DRY-RUN] Would ${statusLabel} remote ${item.rel} (${localBuf.length} bytes)`);
    } else {
      uploadRemoteFile(item.rel, localBuf, item.executable);
      console.log(`[SYNCED:${statusLabel}] ${item.rel}`);
    }
  }

  if (dryRun) {
    console.log(`[DRY-RUN] Total changed files: ${changed}. Remote containers not restarted.`);
    return;
  }

  if (!noRestart) {
    console.log('\nApplying docker compose up -d on HP...');
    const upRes = runSsh(`cd ${REMOTE_INFRA_DIR} && docker compose up -d --remove-orphans`);
    if (upRes.status !== 0) process.exit(upRes.status || 1);
  }
}

function cmdUp() {
  console.log(`Starting homelab containers on ${SSH_TARGET}...`);
  const res = runSsh(`cd ${REMOTE_INFRA_DIR} && docker compose up -d --remove-orphans && docker compose ps`);
  if (res.status !== 0) process.exit(res.status || 1);
}

function cmdDown() {
  console.log(`Stopping homelab containers on ${SSH_TARGET}...`);
  const res = runSsh(`cd ${REMOTE_INFRA_DIR} && docker compose down`);
  if (res.status !== 0) process.exit(res.status || 1);
}

function cmdLogs(options) {
  const service = options.service ? ` ${options.service}` : '';
  const tail = options.tail || '100';
  const res = runSsh(`cd ${REMOTE_INFRA_DIR} && docker compose logs --tail=${tail}${service}`);
  if (res.status !== 0) process.exit(res.status || 1);
}

function cmdBackup(dryRun) {
  const envMap = readLocalEnvMap();
  const dbUser = envMap.POSTGRES_USER || 'lynxdecross';
  const dbName = envMap.POSTGRES_DB || 'student_moving_db';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(BACKUPS_DIR, `${dbName}_${stamp}.sql`);

  if (dryRun) {
    console.log(`[DRY-RUN] Would dump '${dbName}' as user '${dbUser}' from ${SSH_TARGET} (student_moving_postgres)`);
    console.log(`[DRY-RUN] Output file: ${outFile}`);
    const probe = runSsh(`docker exec student_moving_postgres pg_isready -U ${dbUser} -d ${dbName}`, { capture: true });
    if (probe.status !== 0) {
      console.error(`[FAIL] Postgres probe failed: ${probe.stderr || probe.stdout}`);
      process.exit(1);
    }
    console.log('[DRY-RUN] Postgres readiness verified.');
    return;
  }

  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const dumpRes = runSsh(
    `docker exec student_moving_postgres pg_dump -U ${dbUser} -d ${dbName} --clean --if-exists --no-owner`,
    { capture: true }
  );
  if (dumpRes.status !== 0) {
    console.error(`[FAIL] pg_dump failed: ${dumpRes.stderr}`);
    process.exit(1);
  }
  fs.writeFileSync(outFile, dumpRes.stdout, 'utf8');
  console.log(`[OK] Database backup written to ${outFile} (${Buffer.byteLength(dumpRes.stdout)} bytes)`);
}

async function cmdStorageSmoke() {
  const key = `evidences/_smoke/probe-${Date.now()}.txt`;
  const url = `http://${HOMELAB_HOST}:5050/${key}`;
  const payload = `homelab-smoke-${new Date().toISOString()}`;

  console.log(`Testing storage round-trip: ${url}`);
  const putRes = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: payload,
  });
  if (!putRes.ok) throw new Error(`PUT failed with HTTP ${putRes.status}`);

  const getRes = await fetch(url);
  if (!getRes.ok) throw new Error(`GET failed with HTTP ${getRes.status}`);
  const got = await getRes.text();
  if (got !== payload) throw new Error(`Payload mismatch: expected '${payload}', got '${got}'`);

  const delRes = await fetch(url, { method: 'DELETE' });
  if (!delRes.ok) throw new Error(`DELETE failed with HTTP ${delRes.status}`);

  const verifyGone = await fetch(url);
  if (verifyGone.status !== 404) throw new Error(`Cleanup failed; expected 404, got ${verifyGone.status}`);

  console.log('[OK] Storage PUT -> GET -> DELETE round-trip passed with clean teardown.');
}

async function main() {
  const { command, flags, options } = parseArgs(process.argv.slice(2));
  const dryRun = flags.has('dry-run');

  switch (command) {
    case 'check':
      await cmdCheck();
      break;
    case 'pull':
      cmdPull(dryRun);
      break;
    case 'sync':
      cmdSync(dryRun, flags.has('no-restart'));
      break;
    case 'up':
      cmdUp();
      break;
    case 'down':
      cmdDown();
      break;
    case 'logs':
      cmdLogs(options);
      break;
    case 'backup':
      cmdBackup(dryRun);
      break;
    case 'storage-smoke':
      await cmdStorageSmoke();
      break;
    default:
      console.error(`Unknown homelab command: '${command}'`);
      console.error('Available: check, pull, sync, up, down, logs, backup, storage-smoke');
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
