export type ErrorKind = 'db_unreachable' | 'db_known' | 'operational' | 'unexpected';

export interface ClassifiedError {
  kind: ErrorKind;
  statusCode: number;
  code: string;
  message: string;
  dedupeKey?: string;
  modelName?: string;
  shortStack?: string;
}

type ErrorLike = {
  name?: string;
  message?: string;
  stack?: string;
  status?: number;
  statusCode?: number;
  code?: string;
  meta?: {
    modelName?: string;
    database_location?: string;
    target?: unknown;
  };
};

const DB_UNREACHABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT']);

function extractShortStack(stack?: string, maxFrames = 5): string | undefined {
  if (!stack) return undefined;
  const lines = stack
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '));

  if (lines.length === 0) return undefined;

  const appFrames = lines.filter(
    (line) => !line.includes('node_modules') && !line.includes('node:internal')
  );
  const selected = (appFrames.length > 0 ? appFrames : lines).slice(0, maxFrames);
  return selected.map((frame) => `    ${frame}`).join('\n');
}

function compactMessage(raw?: string): string {
  if (!raw) return 'An unexpected error occurred';
  const cleaned = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith('Invalid `') &&
        !line.startsWith('→') &&
        !/^\d+\s+/.test(line)
    );
  return (cleaned[0] || raw.split('\n')[0] || 'An unexpected error occurred').slice(0, 240);
}

export function classifyError(err: unknown): ClassifiedError {
  if (!err || typeof err !== 'object') {
    return {
      kind: 'unexpected',
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: typeof err === 'string' ? err : 'An unexpected error occurred',
    };
  }

  const e = err as ErrorLike;
  const code = e.code;
  const statusCode = e.status ?? e.statusCode ?? 500;
  const isPrismaError =
    typeof e.name === 'string' && e.name.startsWith('PrismaClient');

  if ((code && DB_UNREACHABLE_CODES.has(code)) || (isPrismaError && e.message?.includes("Can't reach database server"))) {
    const dbLocation = e.meta?.database_location;
    const errorCode = code || 'P1001';
    return {
      kind: 'db_unreachable',
      statusCode: 503,
      code: errorCode,
      message: dbLocation
        ? `Database unreachable at ${dbLocation}`
        : compactMessage(e.message),
      dedupeKey: `db:${errorCode}`,
      modelName: e.meta?.modelName,
    };
  }

  if (isPrismaError && code) {
    const mappedStatus = code === 'P2025' ? 404 : code === 'P2002' ? 409 : 500;
    return {
      kind: 'db_known',
      statusCode: mappedStatus,
      code,
      message: compactMessage(e.message),
      modelName: e.meta?.modelName,
      shortStack: mappedStatus >= 500 ? extractShortStack(e.stack) : undefined,
    };
  }

  if (statusCode >= 400 && statusCode < 500) {
    return {
      kind: 'operational',
      statusCode,
      code: code || 'BAD_REQUEST',
      message: compactMessage(e.message),
    };
  }

  return {
    kind: 'unexpected',
    statusCode: statusCode >= 500 ? statusCode : 500,
    code: code || 'INTERNAL_SERVER_ERROR',
    message: compactMessage(e.message),
    shortStack: extractShortStack(e.stack),
  };
}
