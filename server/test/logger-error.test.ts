import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyError } from '../src/utils/error-classifier';
import { redactContext, resetLogCooldowns, warnOnce } from '../src/utils/logger';

test('redactContext masks sensitive fields recursively', () => {
  const input = {
    userId: 'u-1',
    password: 'secret-password',
    nested: {
      accessToken: 'jwt-token',
      authorization: 'Bearer abc',
      ok: true,
    },
  };

  const out = redactContext(input) as Record<string, unknown>;
  assert.equal(out.userId, 'u-1');
  assert.equal(out.password, '[REDACTED]');
  assert.deepEqual(out.nested, {
    accessToken: '[REDACTED]',
    authorization: '[REDACTED]',
    ok: true,
  });
});

test('warnOnce suppresses repeated logs within cooldown and emits suppressed count after expiry', () => {
  resetLogCooldowns();
  const originalLevel = process.env.LOG_LEVEL;
  const originalWarn = console.warn;
  const lines: string[] = [];
  process.env.LOG_LEVEL = 'warn';
  console.warn = (...args: unknown[]) => {
    lines.push(args.map(String).join(' '));
  };

  try {
    const first = warnOnce('db:P1001', 60_000, 'Sweep', 'DB down', { code: 'P1001' }, 1000);
    const second = warnOnce('db:P1001', 60_000, 'Sweep', 'DB down', { code: 'P1001' }, 10_000);
    const third = warnOnce('db:P1001', 60_000, 'Sweep', 'DB down', { code: 'P1001' }, 70_000);

    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(third, true);
    assert.equal(lines.length, 2);
    assert.match(lines[1], /suppressed=1/);
  } finally {
    console.warn = originalWarn;
    if (originalLevel === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = originalLevel;
    }
    resetLogCooldowns();
  }
});

test('classifyError identifies Prisma P1001 as db_unreachable without stack', () => {
  const err = Object.assign(
    new Error("Invalid `prisma.job.findMany()` invocation\nCan't reach database server at `hp:5432`"),
    {
      name: 'PrismaClientKnownRequestError',
      code: 'P1001',
      meta: { modelName: 'Job', database_location: 'hp:5432' },
    }
  );

  const classified = classifyError(err);
  assert.equal(classified.kind, 'db_unreachable');
  assert.equal(classified.statusCode, 503);
  assert.equal(classified.code, 'P1001');
  assert.equal(classified.dedupeKey, 'db:P1001');
  assert.equal(classified.message, 'Database unreachable at hp:5432');
  assert.equal(classified.shortStack, undefined);
});

test('classifyError keeps 4xx operational without stack and truncates 5xx stack', () => {
  const opErr = Object.assign(new Error('Invalid status transition'), {
    statusCode: 400,
    code: 'INVALID_TRANSITION',
  });
  const opClassified = classifyError(opErr);
  assert.equal(opClassified.kind, 'operational');
  assert.equal(opClassified.statusCode, 400);
  assert.equal(opClassified.shortStack, undefined);

  const unexpectedErr = new Error('Boom');
  const unexpectedClassified = classifyError(unexpectedErr);
  assert.equal(unexpectedClassified.kind, 'unexpected');
  assert.equal(unexpectedClassified.statusCode, 500);
  assert.ok(unexpectedClassified.shortStack);
});
