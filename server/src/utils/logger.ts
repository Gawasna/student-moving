export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 50,
};

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'secret',
  'pin',
]);

interface CooldownEntry {
  lastLoggedAt: number;
  suppressedCount: number;
}

const cooldownCache = new Map<string, CooldownEntry>();

function resolveLogLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL?.trim().toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error' || raw === 'silent') {
    return raw;
  }
  return process.env.NODE_ENV === 'test' ? 'warn' : 'info';
}

function formatTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function redactContext(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 4) return '[Truncated]';

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactContext(item, depth + 1));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactContext(v, depth + 1);
      }
    }
    return out;
  }

  return value;
}

function formatContext(context?: Record<string, unknown>): string {
  if (!context) return '';
  const sanitized = redactContext(context) as Record<string, unknown>;
  const entries = Object.entries(sanitized).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '';

  const parts = entries.map(([key, val]) => {
    if (typeof val === 'string') {
      const compact = val.replace(/\s+/g, ' ').trim();
      return `${key}=${compact.includes(' ') ? JSON.stringify(compact) : compact}`;
    }
    if (typeof val === 'number' || typeof val === 'boolean') {
      return `${key}=${String(val)}`;
    }
    return `${key}=${JSON.stringify(val)}`;
  });

  return ` | ${parts.join(' ')}`;
}

function shouldLog(level: Exclude<LogLevel, 'silent'>): boolean {
  const active = resolveLogLevel();
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[active];
}

function emit(
  level: Exclude<LogLevel, 'silent'>,
  scope: string,
  message: string,
  context?: Record<string, unknown>,
  extraLines?: string
): void {
  if (!shouldLog(level)) return;

  const line = `[${formatTime(new Date())}] [${level.toUpperCase()}] [${scope}] ${message}${formatContext(context)}`;
  const output = extraLines ? `${line}\n${extraLines}` : line;

  if (level === 'error') {
    console.error(output);
  } else if (level === 'warn') {
    console.warn(output);
  } else {
    console.log(output);
  }
}

export function warnOnce(
  key: string,
  cooldownMs: number,
  scope: string,
  message: string,
  context?: Record<string, unknown>,
  nowMs: number = Date.now()
): boolean {
  if (!shouldLog('warn')) return false;

  const existing = cooldownCache.get(key);
  if (existing && nowMs - existing.lastLoggedAt < cooldownMs) {
    existing.suppressedCount += 1;
    return false;
  }

  const suppressed = existing?.suppressedCount ?? 0;
  cooldownCache.set(key, { lastLoggedAt: nowMs, suppressedCount: 0 });

  const mergedContext =
    suppressed > 0 ? { ...context, suppressed } : context;
  emit('warn', scope, message, mergedContext);
  return true;
}

export function resetLogCooldowns(): void {
  cooldownCache.clear();
}

export interface ScopedLogger {
  debug: (message: string, context?: Record<string, unknown>) => void;
  info: (message: string, context?: Record<string, unknown>) => void;
  warn: (message: string, context?: Record<string, unknown>) => void;
  error: (message: string, context?: Record<string, unknown>, extraLines?: string) => void;
  warnOnce: (key: string, cooldownMs: number, message: string, context?: Record<string, unknown>) => boolean;
}

export function createLogger(scope: string): ScopedLogger {
  return {
    debug: (message, context) => emit('debug', scope, message, context),
    info: (message, context) => emit('info', scope, message, context),
    warn: (message, context) => emit('warn', scope, message, context),
    error: (message, context, extraLines) => emit('error', scope, message, context, extraLines),
    warnOnce: (key, cooldownMs, message, context) => warnOnce(key, cooldownMs, scope, message, context),
  };
}

export const logger = createLogger('Server');
