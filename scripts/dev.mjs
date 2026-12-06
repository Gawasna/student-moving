#!/usr/bin/env node
/**
 * Cross-platform dev runner for SERVER and WEB without cmd.exe / npm.cmd wrappers.
 * Avoids Windows "Terminate batch job (Y/N)?" prompts on Ctrl+C and waits for
 * child processes to complete graceful shutdown before returning the shell prompt.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const RESET = '\x1b[0m';
const BLUE = '\x1b[34m';
const GREEN = '\x1b[32m';
const FORCE_KILL_TIMEOUT_MS = 6000;

function resolveBin(fromPkgJson, pkgName, binName = pkgName) {
  const req = createRequire(fromPkgJson);
  const pkgPath = req.resolve(`${pkgName}/package.json`);
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const binRel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[binName];
  if (!binRel) {
    throw new Error(`Could not resolve bin "${binName}" for ${pkgName}`);
  }
  return path.resolve(path.dirname(pkgPath), binRel);
}

function attachPrefixedOutput(stream, label, color, target) {
  if (!stream) return;
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  const prefix = `${color}[${label}]${RESET}`;
  rl.on('line', (line) => {
    target.write(`${prefix} ${line}\n`);
  });
}

function runPreflight() {
  const preflightPath = path.join(ROOT_DIR, 'scripts', 'dev-preflight.mjs');
  const result = spawnSync(process.execPath, [preflightPath, ...process.argv.slice(2)], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: false,
  });

  if (result.error) {
    console.error(`[dev] Failed to run preflight: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

runPreflight();

const tsxBin = resolveBin(path.join(ROOT_DIR, 'server', 'package.json'), 'tsx');
const viteBin = resolveBin(path.join(ROOT_DIR, 'apps', 'web', 'package.json'), 'vite');

const specs = [
  {
    name: 'SERVER',
    color: BLUE,
    args: [tsxBin, 'watch', 'src/index.ts'],
    cwd: path.join(ROOT_DIR, 'server'),
  },
  {
    name: 'WEB',
    color: GREEN,
    args: [viteBin],
    cwd: path.join(ROOT_DIR, 'apps', 'web'),
  },
];

const children = new Map();
let shuttingDown = false;
let forceTimer = null;

function allExited() {
  return children.size === 0;
}

function forceKillRemaining(exitCode = 1) {
  for (const [, child] of children) {
    if (!child.killed) {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore already-exited processes
      }
    }
  }
  process.exit(exitCode);
}

function initiateShutdown(reasonSignal, targetExitCode = 0) {
  if (shuttingDown) {
    forceKillRemaining(130);
    return;
  }
  shuttingDown = true;

  if (allExited()) {
    process.exit(targetExitCode);
  }

  // On Windows, Ctrl+C (SIGINT) is broadcast by the console to all attached children.
  // Calling child.kill('SIGINT') on Windows terminates the process immediately via
  // TerminateProcess, bypassing graceful shutdown handlers.
  const shouldForwardSignal = process.platform !== 'win32' || reasonSignal !== 'SIGINT';
  if (shouldForwardSignal) {
    for (const [, child] of children) {
      if (!child.killed) {
        try {
          child.kill(reasonSignal === 'SIGINT' ? 'SIGINT' : 'SIGTERM');
        } catch {
          // Ignore already-exited processes
        }
      }
    }
  }

  forceTimer = setTimeout(() => {
    console.warn('[dev] Graceful shutdown timed out, terminating remaining processes...');
    forceKillRemaining(targetExitCode || 1);
  }, FORCE_KILL_TIMEOUT_MS);
  forceTimer.unref();
}

for (const spec of specs) {
  const child = spawn(process.execPath, spec.args, {
    cwd: spec.cwd,
    env: {
      ...process.env,
      FORCE_COLOR: process.env.FORCE_COLOR ?? '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  children.set(spec.name, child);
  attachPrefixedOutput(child.stdout, spec.name, spec.color, process.stdout);
  attachPrefixedOutput(child.stderr, spec.name, spec.color, process.stderr);

  child.on('exit', (code, signal) => {
    children.delete(spec.name);
    const detail = signal ? `signal ${signal}` : `code ${code ?? 0}`;
    process.stdout.write(`${spec.color}[${spec.name}]${RESET} exited with ${detail}\n`);

    if (shuttingDown) {
      if (allExited()) {
        if (forceTimer) clearTimeout(forceTimer);
        process.exit(0);
      }
      return;
    }

    // One service exited unexpectedly: stop the sibling cleanly.
    const exitCode = code && code !== 0 ? code : 0;
    initiateShutdown('SIGTERM', exitCode);
  });

  child.on('error', (err) => {
    process.stderr.write(`${spec.color}[${spec.name}]${RESET} failed to start: ${err.message}\n`);
    children.delete(spec.name);
    initiateShutdown('SIGTERM', 1);
  });
}

process.on('SIGINT', () => {
  initiateShutdown('SIGINT', 0);
});

process.on('SIGTERM', () => {
  initiateShutdown('SIGTERM', 0);
});
