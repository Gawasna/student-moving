import { resolveApiPath } from './api-url';

/**
 * Customer Authentication Service
 * Manages customer registration, login, and session persistence in Secure LocalStorage.
 * Follows contracts:
 * - contracts/CONTRACT-AUTH-SIGNUP.md (Section 14, 17)
 * - contracts/CONTRACT-HTTP-API.md (Section 12a)
 */

export interface CustomerSignupPayload {
  phone: string;
  displayName: string;
  password: string;
}

export interface CustomerLoginPayload {
  phone: string;
  password: string;
}

export interface CustomerProfile {
  id: string;
  phone: string;
  displayName: string;
  createdAt: string;
}

export interface CustomerSession {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  customer: CustomerProfile;
}

export interface StaffProfile {
  id: string;
  phone: string;
  displayName: string;
  role: 'STAFF' | 'COORDINATOR';
  status: 'ACTIVE' | 'INACTIVE';
  mustChangePassword?: boolean;
  avatarKey?: string | null;
}

export interface StaffSession {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  staff: StaffProfile;
}

export interface AuthError {
  code: string;
  message: string;
  details?: Record<string, string>;
}

export interface PhoneAvailabilityResult {
  phone: string;
  available: boolean;
  registered: boolean;
}

const SESSION_STORAGE_KEY = 'student_moving_customer_session';
const STAFF_SESSION_STORAGE_KEY = 'student_moving_staff_session';

class AuthService {
  private customerLogoutInFlight: Promise<void> | null = null;
  private staffLogoutInFlight: Promise<void> | null = null;
  private customerRefreshInFlight: Promise<string | null> | null = null;
  private staffRefreshInFlight: Promise<string | null> | null = null;
  private listeners = new Set<() => void>();

  /**
   * Subscribe to customer/staff session updates (set, refresh, clear)
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
        // Ignore subscriber errors so other listeners still receive updates
      }
    }
  }

  private async notifyServerLogout(token: string | undefined, refreshToken?: string): Promise<void> {
    if ((!token && !refreshToken) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return;
    }
    try {
      await fetch(resolveApiPath('/api/v1/auth/logout'), {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(refreshToken ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(refreshToken ? { body: JSON.stringify({ refreshToken }) } : {}),
      });
    } catch {
      // Best-effort server logout
    }
  }
  /**
   * Safely validate redirect target
   * AC-SU-11: Missing/invalid redirect safely falls back to /booking.
   * External destinations must not be accepted (prevent open redirect).
   */
  validateRedirect(target: string | null | undefined): string {
    if (!target) return '/booking';
    const trimmed = target.trim();
    // Only allow internal absolute paths that do not start with '//' (protocol-relative URLs)
    if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
      return trimmed;
    }
    return '/booking';
  }

  /**
   * Phone number format validation (Vietnamese mobile regex)
   * Matches 10 digits starting with 03, 05, 07, 08, 09
   */
  validatePhone(phone: string | null | undefined): boolean {
    if (!phone) return false;
    const trimmed = phone.trim();
    return /^(0[3|5|7|8|9])[0-9]{8}$/.test(trimmed);
  }

  /**
   * Minimum password length validation
   * Requires >= 6 characters
   */
  validatePassword(password: string | null | undefined): boolean {
    if (!password) return false;
    return password.length >= 6;
  }

  /**
   * Display name / Alias validation
   * Requires >= 2 non-whitespace characters
   */
  validateDisplayName(displayName: string | null | undefined): boolean {
    if (!displayName) return false;
    return displayName.trim().length >= 2;
  }

  /**
   * Check whether a JWT token is expired based on its exp claim
   */
  isTokenExpired(token: string | null | undefined, leewayMs = 0): boolean {
    if (!token) return true;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payloadJson = atob(base64);
      const payload = JSON.parse(payloadJson) as { exp?: number };
      if (typeof payload.exp === 'number') {
        return Date.now() + leewayMs >= payload.exp * 1000;
      }
      return false;
    } catch {
      return false;
    }
  }

  private isRefreshSessionExpired(expiresAt?: string): boolean {
    if (!expiresAt) return false;
    const ms = Date.parse(expiresAt);
    return Number.isFinite(ms) && Date.now() >= ms;
  }

  /**
   * Get active customer session if present
   */
  getSession(): CustomerSession | null {
    try {
      const stored = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!stored) return null;
      const parsed = JSON.parse(stored) as CustomerSession;
      if (parsed && parsed.token && parsed.customer?.id) {
        if (this.isRefreshSessionExpired(parsed.expiresAt)) {
          this.clearSession();
          return null;
        }
        if (this.isTokenExpired(parsed.token) && !parsed.refreshToken) {
          this.clearSession();
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Set customer session
   */
  setSession(session: CustomerSession): void {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    this.notifyListeners();
  }

  /**
   * Clear session on logout
   */
  clearSession(): void {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    this.notifyListeners();
  }

  /**
   * Customer Logout (best-effort API notification + local session clear, guarded against concurrent calls)
   */
  async logout(): Promise<void> {
    if (this.customerLogoutInFlight) {
      return this.customerLogoutInFlight;
    }
    this.customerLogoutInFlight = (async () => {
      try {
        const session = this.getSession();
        await this.notifyServerLogout(session?.token, session?.refreshToken);
        this.clearSession();
      } finally {
        this.customerLogoutInFlight = null;
      }
    })();
    return this.customerLogoutInFlight;
  }

  /**
   * Staff / Coordinator Logout (best-effort API notification + local staff session clear, guarded against concurrent calls)
   */
  async staffLogout(): Promise<void> {
    if (this.staffLogoutInFlight) {
      return this.staffLogoutInFlight;
    }
    this.staffLogoutInFlight = (async () => {
      try {
        const session = this.getStaffSession();
        await this.notifyServerLogout(session?.token, session?.refreshToken);
        this.clearStaffSession();
      } finally {
        this.staffLogoutInFlight = null;
      }
    })();
    return this.staffLogoutInFlight;
  }

  /**
   * Check if customer is authenticated
   */
  isAuthenticated(): boolean {
    return this.getSession() !== null;
  }

  /**
   * Check whether a Vietnamese phone number is available for signup.
   * Fail-safe: returns available=true on offline/error so signup is never blocked.
   */
  async checkPhoneAvailability(
    phone: string,
    signal?: AbortSignal
  ): Promise<PhoneAvailabilityResult> {
    const trimmed = phone.trim();
    if (!this.validatePhone(trimmed)) {
      return { phone: trimmed, available: true, registered: false };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { phone: trimmed, available: true, registered: false };
    }

    try {
      const res = await fetch(
        resolveApiPath(`/api/v1/auth/check-phone?phone=${encodeURIComponent(trimmed)}`),
        signal ? { signal } : undefined
      );

      if (!res.ok) {
        return { phone: trimmed, available: true, registered: false };
      }

      const json = await res.json().catch(() => null);
      if (json?.success && json?.data && typeof json.data.available === 'boolean') {
        return {
          phone: typeof json.data.phone === 'string' ? json.data.phone : trimmed,
          available: json.data.available,
          registered: Boolean(json.data.registered ?? !json.data.available),
        };
      }

      return { phone: trimmed, available: true, registered: false };
    } catch {
      return { phone: trimmed, available: true, registered: false };
    }
  }

  /**
   * Customer Signup Request
   * AC-SU-01, AC-SU-07, AC-SU-12
   */
  async signup(payload: CustomerSignupPayload): Promise<{ success: boolean; data?: CustomerSession; error?: AuthError }> {
    // Offline boundary check
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Bạn đang ngoại tuyến. Không thể tạo tài khoản lúc này.',
        },
      };
    }

    try {
      const res = await fetch(resolveApiPath('/api/v1/auth/customer/signup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (res.status === 201 && json?.data?.token) {
        const session: CustomerSession = {
          token: json.data.token,
          refreshToken: json.data.refreshToken,
          expiresAt: json.data.expiresAt,
          customer: json.data.customer,
        };
        this.setSession(session);
        return { success: true, data: session };
      }

      if (res.status === 409 || json?.error?.code === 'PHONE_ALREADY_EXISTS') {
        return {
          success: false,
          error: {
            code: 'PHONE_ALREADY_EXISTS',
            message: json?.error?.message || 'Số điện thoại này đã có tài khoản trên hệ thống.',
          },
        };
      }

      if (res.status === 400 || json?.error?.code === 'VALIDATION_ERROR') {
        return {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: json?.error?.message || 'Thông tin đăng ký không hợp lệ.',
            details: json?.error?.details,
          },
        };
      }

      // If backend route is not reachable (404/500/offline mock during local dev transition)
      if (res.status === 404 || res.status === 502 || res.status === 503) {
        return {
          success: false,
          error: {
            code: 'SERVER_ERROR',
            message: 'Máy chủ dịch vụ tạm thời không phản hồi. Vui lòng thử lại sau giây lát.',
          },
        };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'SERVER_ERROR',
          message: json?.error?.message || 'Đăng ký tài khoản thất bại. Vui lòng thử lại.',
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Không thể kết nối để tạo tài khoản. Kiểm tra kết nối mạng rồi thử lại.',
        },
      };
    }
  }

  /**
   * Customer Login Request
   */
  async login(payload: CustomerLoginPayload): Promise<{ success: boolean; data?: CustomerSession; error?: AuthError }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Bạn đang ngoại tuyến. Không thể đăng nhập lúc này.',
        },
      };
    }

    try {
      const res = await fetch(resolveApiPath('/api/v1/auth/customer/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (res.status === 200 && json?.data?.token) {
        const session: CustomerSession = {
          token: json.data.token,
          refreshToken: json.data.refreshToken,
          expiresAt: json.data.expiresAt,
          customer: json.data.customer,
        };
        this.setSession(session);
        return { success: true, data: session };
      }

      if (res.status === 401 || json?.error?.code === 'INVALID_CREDENTIALS') {
        return {
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Số điện thoại hoặc mật khẩu không chính xác.',
          },
        };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'AUTH_FAILED',
          message: json?.error?.message || 'Đăng nhập không thành công. Vui lòng thử lại.',
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Không thể kết nối máy chủ. Kiểm tra kết nối mạng rồi thử lại.',
        },
      };
    }
  }

  /**
   * Internal Staff Session Management
   */
  getStaffSession(): StaffSession | null {
    try {
      const stored = localStorage.getItem(STAFF_SESSION_STORAGE_KEY);
      if (!stored) return null;
      const parsed = JSON.parse(stored) as StaffSession;
      if (parsed && parsed.token && parsed.staff?.id) {
        if (this.isRefreshSessionExpired(parsed.expiresAt)) {
          this.clearStaffSession();
          return null;
        }
        if (this.isTokenExpired(parsed.token) && !parsed.refreshToken) {
          this.clearStaffSession();
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  setStaffSession(session: StaffSession): void {
    localStorage.setItem(STAFF_SESSION_STORAGE_KEY, JSON.stringify(session));
    this.notifyListeners();
  }

  clearStaffSession(): void {
    localStorage.removeItem(STAFF_SESSION_STORAGE_KEY);
    this.notifyListeners();
  }

  updateStaffAvatarInSession(avatarKey: string | null): void {
    const current = this.getStaffSession();
    if (!current) return;
    this.setStaffSession({
      ...current,
      staff: {
        ...current.staff,
        avatarKey,
      },
    });
  }

  async uploadMyAvatar(
    file: File
  ): Promise<{ avatarKey: string | null; mimeType: 'image/webp' | null; fileSize: number | null }> {
    const session = this.getStaffSession();
    if (!session) {
      throw new Error('Phiên đăng nhập nhân sự đã hết hạn.');
    }

    const sendRequest = async (token: string) => {
      const formData = new FormData();
      formData.append('file', file);
      return fetch(resolveApiPath('/api/staff/me/avatar'), {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
    };

    let res = await sendRequest(session.token);
    if (res.status === 401) {
      const refreshed = await this.performTokenRefresh('staff');
      if (refreshed) {
        res = await sendRequest(refreshed);
      }
    }

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: { avatarKey: string | null; mimeType: 'image/webp' | null; fileSize: number | null };
      error?: { message?: string };
    } | null;

    if (!res.ok || !json?.success || !json.data) {
      throw new Error(json?.error?.message || `Không thể tải lên ảnh đại diện (${res.status}).`);
    }

    this.updateStaffAvatarInSession(json.data.avatarKey ?? null);
    return json.data;
  }

  async deleteMyAvatar(): Promise<void> {
    const session = this.getStaffSession();
    if (!session) {
      throw new Error('Phiên đăng nhập nhân sự đã hết hạn.');
    }

    const sendRequest = async (token: string) =>
      fetch(resolveApiPath('/api/staff/me/avatar'), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

    let res = await sendRequest(session.token);
    if (res.status === 401) {
      const refreshed = await this.performTokenRefresh('staff');
      if (refreshed) {
        res = await sendRequest(refreshed);
      }
    }

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      error?: { message?: string };
    } | null;

    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || `Không thể xóa ảnh đại diện (${res.status}).`);
    }

    this.updateStaffAvatarInSession(null);
  }

  isStaffAuthenticated(): boolean {
    return this.getStaffSession() !== null;
  }

  /**
   * Check if active session belongs to Coordinator
   */
  isCoordinatorAuthenticated(): boolean {
    const session = this.getStaffSession();
    return session !== null && session.staff?.role === 'COORDINATOR';
  }

  /**
   * Check if active session belongs to Field Staff
   */
  isFieldStaffAuthenticated(): boolean {
    const session = this.getStaffSession();
    return session !== null && session.staff?.role === 'STAFF';
  }

  /**
   * Resolve currently active role across all 3 actors (customer, staff, coordinator)
   */
  getCurrentUserRole(): 'customer' | 'staff' | 'coordinator' | null {
    const staffSession = this.getStaffSession();
    if (staffSession && staffSession.staff?.role) {
      return staffSession.staff.role === 'COORDINATOR' ? 'coordinator' : 'staff';
    }
    const customerSession = this.getSession();
    if (customerSession && customerSession.customer?.id) {
      return 'customer';
    }
    return null;
  }

  private async performTokenRefresh(actor: 'customer' | 'staff'): Promise<string | null> {
    const inFlight = actor === 'staff' ? this.staffRefreshInFlight : this.customerRefreshInFlight;
    if (inFlight) return inFlight;

    const promise = (async (): Promise<string | null> => {
      const session = actor === 'staff' ? this.getStaffSession() : this.getSession();
      if (!session?.refreshToken) return null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return null;
      }

      try {
        const res = await fetch(resolveApiPath('/api/v1/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });

        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json?.data?.token) {
            if (actor === 'staff') {
              const staffSession = session as StaffSession;
              this.setStaffSession({
                ...staffSession,
                token: json.data.token,
                refreshToken: json.data.refreshToken ?? staffSession.refreshToken,
                expiresAt: json.data.expiresAt ?? staffSession.expiresAt,
              });
            } else {
              const customerSession = session as CustomerSession;
              this.setSession({
                ...customerSession,
                token: json.data.token,
                refreshToken: json.data.refreshToken ?? customerSession.refreshToken,
                expiresAt: json.data.expiresAt ?? customerSession.expiresAt,
              });
            }
            return json.data.token as string;
          }
        }

        if (res.status === 401 || res.status === 403) {
          if (actor === 'staff') {
            this.clearStaffSession();
          } else {
            this.clearSession();
          }
        }
        return null;
      } catch {
        // Offline or transient network failure: keep existing session
        return null;
      } finally {
        if (actor === 'staff') {
          this.staffRefreshInFlight = null;
        } else {
          this.customerRefreshInFlight = null;
        }
      }
    })();

    if (actor === 'staff') {
      this.staffRefreshInFlight = promise;
    } else {
      this.customerRefreshInFlight = promise;
    }
    return promise;
  }

  async ensureValidCustomerToken(): Promise<string | null> {
    const session = this.getSession();
    if (!session) return null;
    if (!this.isTokenExpired(session.token, 60_000)) {
      return session.token;
    }
    return this.performTokenRefresh('customer');
  }

  async ensureValidStaffToken(): Promise<string | null> {
    const session = this.getStaffSession();
    if (!session) return null;
    if (!this.isTokenExpired(session.token, 60_000)) {
      return session.token;
    }
    return this.performTokenRefresh('staff');
  }

  /**
   * Refresh access token for the given actor using the in-flight deduplication lock
   */
  async refreshToken(actor: 'customer' | 'staff'): Promise<string | null> {
    return this.performTokenRefresh(actor);
  }

  /**
   * Verify and maintain active session against backend authority
   * Automatically refreshes expired access tokens when a refresh token is present,
   * and clears corrupted/revoked sessions if unauthorized.
   */
  async verifySession(): Promise<boolean> {
    const staffSession = this.getStaffSession();
    const customerSession = this.getSession();
    const actor: 'staff' | 'customer' | null = staffSession ? 'staff' : customerSession ? 'customer' : null;
    let token = staffSession?.token || customerSession?.token;
    if (!token || !actor) return false;

    if (this.isTokenExpired(token)) {
      const refreshed = await this.performTokenRefresh(actor);
      if (!refreshed) {
        if (actor === 'staff') this.clearStaffSession();
        else this.clearSession();
        return false;
      }
      token = refreshed;
    }

    try {
      let res = await fetch(resolveApiPath('/api/v1/auth/me'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        const refreshed = await this.performTokenRefresh(actor);
        if (refreshed) {
          res = await fetch(resolveApiPath('/api/v1/auth/me'), {
            headers: { Authorization: `Bearer ${refreshed}` },
          });
        }
      }

      if (res.ok) {
        const json = await res.json().catch(() => null);
        const latestCustomer = this.getSession();
        if (json?.data?.role === 'customer' && json?.data?.user && latestCustomer) {
          this.setSession({
            ...latestCustomer,
            customer: {
              ...latestCustomer.customer,
              id: json.data.user.id || latestCustomer.customer.id,
              phone: json.data.user.phone || latestCustomer.customer.phone,
              displayName: json.data.user.displayName || latestCustomer.customer.displayName,
            },
          });
        } else if (actor === 'staff' && json?.data?.user) {
          const latestStaff = this.getStaffSession();
          if (latestStaff) {
            this.setStaffSession({
              ...latestStaff,
              staff: {
                ...latestStaff.staff,
                displayName: json.data.user.displayName || latestStaff.staff.displayName,
                avatarKey: json.data.user.avatarKey ?? latestStaff.staff.avatarKey ?? null,
              },
            });
          }
        }
        return true;
      }
      if (res.status === 401 || res.status === 403) {
        if (actor === 'staff') this.clearStaffSession();
        else this.clearSession();
      }
      return false;
    } catch {
      // Retain cached session when offline or network fails
      return true;
    }
  }

  /**
   * Staff / Coordinator Login Request
   * Follows STAFF_ENTRY_PAGE_DESIGN.md (Section 13, 14, 20)
   */
  async staffLogin(payload: {
    phone: string;
    password?: string;
    intendedRole: 'staff' | 'coordinator';
  }): Promise<{
    success: boolean;
    data?: StaffSession;
    roleMismatch?: boolean;
    error?: AuthError;
  }> {
    if (!payload.password || payload.password.length === 0) {
      return {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Vui lòng nhập mật khẩu nhân sự.',
        },
      };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Bạn đang ngoại tuyến. Không thể đăng nhập tài khoản nội bộ lúc này.',
        },
      };
    }

    try {
      const res = await fetch(resolveApiPath('/api/v1/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: payload.phone.trim(),
          role: payload.intendedRole,
          password: payload.password,
        }),
      });

      const json = await res.json().catch(() => null);

      if (res.ok && json?.data?.user) {
        const staffRole = (json.data.user.role || (json.data.role === 'coordinator' ? 'COORDINATOR' : 'STAFF')).toUpperCase() as 'STAFF' | 'COORDINATOR';

        // Section 14: Role Mismatch Check
        const intendedUpper = payload.intendedRole.toUpperCase();
        if (staffRole !== intendedUpper) {
          return {
            success: false,
            roleMismatch: true,
            error: {
              code: 'ROLE_MISMATCH',
              message: `Tài khoản hiện tại không có quyền truy cập với vai trò ${payload.intendedRole === 'coordinator' ? 'Điều phối' : 'Nhân viên'}.`,
            },
          };
        }

        const session: StaffSession = {
          token: json.data.token,
          refreshToken: json.data.refreshToken,
          expiresAt: json.data.expiresAt,
          staff: {
            id: json.data.user.id,
            phone: json.data.user.phone,
            displayName: json.data.user.displayName,
            role: staffRole,
            status: json.data.user.status || 'ACTIVE',
            mustChangePassword: Boolean(json.data.user.mustChangePassword),
            avatarKey: json.data.user.avatarKey ?? null,
          },
        };

        this.setStaffSession(session);
        return { success: true, data: session };
      }

      if (res.status === 403 && json?.error?.code === 'ROLE_MISMATCH') {
        return {
          success: false,
          roleMismatch: true,
          error: {
            code: 'ROLE_MISMATCH',
            message: json?.error?.message || `Tài khoản hiện tại không có quyền truy cập với vai trò ${payload.intendedRole === 'coordinator' ? 'Điều phối' : 'Nhân viên'}.`,
          },
        };
      }

      if (res.status === 404 || res.status === 401 || json?.error?.code === 'STAFF_NOT_FOUND') {
        return {
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Thông tin đăng nhập nội bộ không chính xác hoặc nhân sự chưa được cấp quyền.',
          },
        };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'AUTH_FAILED',
          message: json?.error?.message || 'Đăng nhập nội bộ không thành công. Vui lòng thử lại.',
        },
      };
    } catch {
      // Demo / Local development fallback if backend is temporarily disconnected
      const trimmed = payload.phone.trim();
      const isCoordinatorDemo = trimmed === '0988000999';
      const isStaffDemo = trimmed === '0988000111' || trimmed === '0988000222' || trimmed === 'staff-001';

      if (isCoordinatorDemo || isStaffDemo) {
        const staffRole: 'STAFF' | 'COORDINATOR' = isCoordinatorDemo ? 'COORDINATOR' : 'STAFF';
        if (staffRole !== payload.intendedRole.toUpperCase()) {
          return {
            success: false,
            roleMismatch: true,
            error: {
              code: 'ROLE_MISMATCH',
              message: `Tài khoản hiện tại không có quyền truy cập với vai trò ${payload.intendedRole === 'coordinator' ? 'Điều phối' : 'Nhân viên'}.`,
            },
          };
        }

        const session: StaffSession = {
          token: `dev-token-${trimmed}`,
          staff: {
            id: isCoordinatorDemo ? 'coord-001' : 'staff-001',
            phone: trimmed,
            displayName: isCoordinatorDemo ? 'Trần Quốc Tuấn (Điều phối)' : 'Lê Văn Cường',
            role: staffRole,
            status: 'ACTIVE',
          },
        };
        this.setStaffSession(session);
        return { success: true, data: session };
      }

      return {
        success: false,
        roleMismatch: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Thông tin đăng nhập nội bộ không chính xác hoặc nhân sự chưa được cấp quyền.',
        },
      };
    }
  }

  async changeStaffPassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{
    success: boolean;
    requiresRelogin?: boolean;
    message?: string;
    error?: AuthError;
  }> {
    const session = this.getStaffSession();
    if (!session?.token) {
      return {
        success: false,
        error: { code: 'AUTH_REQUIRED', message: 'Phiên đăng nhập đã hết hạn.' },
      };
    }

    try {
      const res = await fetch(resolveApiPath('/api/v1/auth/staff/change-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        return {
          success: true,
          requiresRelogin: Boolean(json.data?.requiresRelogin ?? true),
          message: json.data?.message || 'Đổi mật khẩu thành công.',
        };
      }
      return {
        success: false,
        error: {
          code: json?.error?.code || 'CHANGE_PASSWORD_FAILED',
          message: json?.error?.message || 'Không thể đổi mật khẩu.',
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Lỗi kết nối máy chủ. Vui lòng thử lại.',
        },
      };
    }
  }
}

export const authService = new AuthService();
