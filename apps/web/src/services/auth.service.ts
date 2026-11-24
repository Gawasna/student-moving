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
  customer: CustomerProfile;
}

export interface StaffProfile {
  id: string;
  phone: string;
  displayName: string;
  role: 'STAFF' | 'COORDINATOR';
  status: 'ACTIVE' | 'INACTIVE';
}

export interface StaffSession {
  token: string;
  staff: StaffProfile;
}

export interface AuthError {
  code: string;
  message: string;
  details?: Record<string, string>;
}

const SESSION_STORAGE_KEY = 'student_moving_customer_session';
const STAFF_SESSION_STORAGE_KEY = 'student_moving_staff_session';

class AuthService {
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
  isTokenExpired(token: string | null | undefined): boolean {
    if (!token) return true;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payloadJson = atob(base64);
      const payload = JSON.parse(payloadJson) as { exp?: number };
      if (typeof payload.exp === 'number') {
        return Date.now() >= payload.exp * 1000;
      }
      return false;
    } catch {
      return false;
    }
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
        if (this.isTokenExpired(parsed.token)) {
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
  }

  /**
   * Clear session on logout
   */
  clearSession(): void {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  /**
   * Customer Logout (best-effort API notification + local session clear)
   */
  async logout(): Promise<void> {
    const session = this.getSession();
    if (session?.token && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      try {
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.token}` },
        });
      } catch {
        // Best-effort server logout
      }
    }
    this.clearSession();
  }

  /**
   * Check if customer is authenticated
   */
  isAuthenticated(): boolean {
    return this.getSession() !== null;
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
      const res = await fetch('/api/v1/auth/customer/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (res.status === 201 && json?.data?.token) {
        const session: CustomerSession = {
          token: json.data.token,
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
      const res = await fetch('/api/v1/auth/customer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);

      if (res.status === 200 && json?.data?.token) {
        const session: CustomerSession = {
          token: json.data.token,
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
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  setStaffSession(session: StaffSession): void {
    localStorage.setItem(STAFF_SESSION_STORAGE_KEY, JSON.stringify(session));
  }

  clearStaffSession(): void {
    localStorage.removeItem(STAFF_SESSION_STORAGE_KEY);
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

  /**
   * Verify and maintain active session against backend authority
   * Automatically clears corrupted/expired session if unauthorized
   */
  async verifySession(): Promise<boolean> {
    const staffSession = this.getStaffSession();
    const customerSession = this.getSession();
    const token = staffSession?.token || customerSession?.token;
    if (!token) return false;

    if (this.isTokenExpired(token)) {
      if (staffSession) this.clearStaffSession();
      if (customerSession) this.clearSession();
      return false;
    }

    try {
      const res = await fetch('/api/v1/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.data?.role === 'customer' && json?.data?.user && customerSession) {
          this.setSession({
            token: customerSession.token,
            customer: {
              ...customerSession.customer,
              id: json.data.user.id || customerSession.customer.id,
              phone: json.data.user.phone || customerSession.customer.phone,
              displayName: json.data.user.displayName || customerSession.customer.displayName,
            },
          });
        }
        return true;
      }
      if (res.status === 401) {
        if (staffSession) this.clearStaffSession();
        if (customerSession) this.clearSession();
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
      const res = await fetch('/api/v1/auth/login', {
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
          staff: {
            id: json.data.user.id,
            phone: json.data.user.phone,
            displayName: json.data.user.displayName,
            role: staffRole,
            status: json.data.user.status || 'ACTIVE',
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
}

export const authService = new AuthService();
