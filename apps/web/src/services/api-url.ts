interface CapacitorWindowLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

function getImportMetaEnv(): Record<string, string | undefined> {
  try {
    return ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {});
  } catch {
    return {};
  }
}

export function isCapacitorNativePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as CapacitorWindowLike).Capacitor?.isNativePlatform?.());
}

export function isStaffMobileTarget(): boolean {
  const env = getImportMetaEnv();
  return isCapacitorNativePlatform() || env.VITE_APP_TARGET === 'staff-mobile';
}

export function normalizeApiOrigin(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/v1)?$/, '');
}

/**
 * Resolves the backend origin for HTTP and Socket.IO calls.
 * - On Web / test runners without VITE_API_ORIGIN, returns '' so relative '/api/...' routes
 *   continue to work via Vite proxy or same-origin hosting.
 * - On Capacitor native Android/iOS, resolves VITE_API_ORIGIN or VITE_API_URL (defaulting to
 *   'http://localhost:4000' for adb reverse / local backend).
 */
export function getApiOrigin(): string {
  const env = getImportMetaEnv();
  const explicitOrigin = normalizeApiOrigin(env.VITE_API_ORIGIN);
  if (explicitOrigin) {
    return explicitOrigin;
  }

  if (isCapacitorNativePlatform()) {
    return normalizeApiOrigin(env.VITE_API_URL) || 'http://localhost:4000';
  }

  return '';
}

export function resolveApiUrl(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input === 'string' && input.startsWith('/')) {
    const origin = getApiOrigin();
    return origin ? `${origin}${input}` : input;
  }
  return input;
}

export function resolveApiPath(path: string): string {
  const resolved = resolveApiUrl(path);
  return typeof resolved === 'string' ? resolved : path;
}

export function getSocketOrigin(): string {
  return getApiOrigin() || '/';
}
