import { authService } from './auth.service';
import { resolveApiUrl } from './api-url';

export type AuthActor = 'staff' | 'customer';

export interface AuthFetchOptions {
  actor?: AuthActor;
  init?: RequestInit;
  fallbackToken?: string;
}

export function resolveAuthActor(actor?: AuthActor): AuthActor {
  if (actor) return actor;
  const role = authService.getCurrentUserRole();
  return role === 'staff' || role === 'coordinator' ? 'staff' : 'customer';
}

function buildAuthHeaders(initHeaders: HeadersInit | undefined, token: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (initHeaders) {
    new Headers(initHeaders).forEach((value, key) => {
      if (key.toLowerCase() !== 'authorization') {
        result[key] = value;
      }
    });
  }
  result['Authorization'] = `Bearer ${token}`;
  return result;
}
function buildUnauthorizedResponse(): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      },
    }),
    {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

/**
 * Centralized authenticated fetch wrapper.
 * - Ensures a valid access token before sending the request (pre-emptive refresh).
 * - Preserves caller headers and FormData bodies without forcing Content-Type.
 * - On 401, refreshes via authService.refreshToken(actor) (deduplicated) and retries once.
 * - Clears session only when refresh fails with 401/403 or the retried request still returns 401.
 */
export async function authFetch(
  input: RequestInfo | URL,
  options: AuthFetchOptions = {}
): Promise<Response> {
  const actor = resolveAuthActor(options.actor);
  const init = options.init ?? {};

  const token =
    (actor === 'staff'
      ? await authService.ensureValidStaffToken()
      : await authService.ensureValidCustomerToken()) ?? options.fallbackToken;

  if (!token) {
    return buildUnauthorizedResponse();
  }

  const headers = buildAuthHeaders(init.headers, token);

  const resolvedInput = resolveApiUrl(input);
  const res = await fetch(resolvedInput, { ...init, headers });
  if (res.status !== 401) {
    return res;
  }

  // Attempt deduplicated token refresh and retry once
  const refreshedToken = await authService.refreshToken(actor);
  if (!refreshedToken) {
    // If online and no refresh token exists to recover the rejected session, clear it
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    const currentSession =
      actor === 'staff' ? authService.getStaffSession() : authService.getSession();
    if (isOnline && currentSession && !currentSession.refreshToken) {
      if (actor === 'staff') {
        authService.clearStaffSession();
      } else {
        authService.clearSession();
      }
    }
    return res;
  }

  const retryHeaders = buildAuthHeaders(init.headers, refreshedToken);

  const retryRes = await fetch(resolvedInput, { ...init, headers: retryHeaders });
  if (retryRes.status === 401) {
    if (actor === 'staff') {
      authService.clearStaffSession();
    } else {
      authService.clearSession();
    }
  }

  return retryRes;
}
