import type { NavKey } from '@/design-system';

export interface CustomerRouteResolution {
  nav: NavKey;
  redirectUrl: string;
  bookingId: string | null;
}

export type StaffPortalRole = 'STAFF' | 'COORDINATOR';

export interface StaffPortalRouteResolution {
  nav: 'staff-login' | 'staff' | 'coordinator';
  path: string;
  roleParam: string | null;
  shouldReplaceUrl: boolean;
}

export function isStaffPortalNav(nav: NavKey): boolean {
  return nav === 'staff-login' || nav === 'staff' || nav === 'coordinator';
}

export function resolveStaffPortalRouteGuard(
  path: string,
  search: string,
  staffRole: StaffPortalRole | string | null | undefined
): StaffPortalRouteResolution | null {
  if (path !== '/staff-login' && path !== '/staff' && path !== '/coordinator') {
    return null;
  }

  const normalizedRole =
    staffRole === 'COORDINATOR' || staffRole === 'STAFF' ? staffRole : null;

  if (!normalizedRole) {
    if (path === '/staff') {
      return {
        nav: 'staff-login',
        path: '/staff-login?role=staff',
        roleParam: 'staff',
        shouldReplaceUrl: true,
      };
    }
    if (path === '/coordinator') {
      return {
        nav: 'staff-login',
        path: '/staff-login?role=coordinator',
        roleParam: 'coordinator',
        shouldReplaceUrl: true,
      };
    }
    const params = new URLSearchParams(search);
    return {
      nav: 'staff-login',
      path: `/staff-login${search || ''}`,
      roleParam: params.get('role'),
      shouldReplaceUrl: false,
    };
  }

  if (normalizedRole === 'COORDINATOR') {
    return {
      nav: 'coordinator',
      path: '/coordinator',
      roleParam: null,
      shouldReplaceUrl: path !== '/coordinator',
    };
  }

  return {
    nav: 'staff',
    path: '/staff',
    roleParam: null,
    shouldReplaceUrl: path !== '/staff',
  };
}

const BOOKING_DETAIL_PATTERN = /^\/bookings\/([^/]+)$/;

export function isCustomerProtectedNav(nav: NavKey): boolean {
  return nav === 'customer' || nav === 'bookings' || nav === 'booking-detail';
}

export function isCustomerProtectedPath(path: string): boolean {
  return path === '/booking' || path === '/bookings' || BOOKING_DETAIL_PATTERN.test(path);
}

export function buildLoginRedirectPath(targetPath: string): string {
  return `/login?redirect=${encodeURIComponent(targetPath)}`;
}

export function resolveCustomerRouteGuard(
  path: string,
  search: string,
  isAuthenticated: boolean
): CustomerRouteResolution {
  const params = new URLSearchParams(search);
  const fullPath = `${path}${search || ''}`;

  if (path === '/booking') {
    if (!isAuthenticated) {
      return {
        nav: 'login',
        redirectUrl: fullPath,
        bookingId: null,
      };
    }
    return {
      nav: 'customer',
      redirectUrl: fullPath,
      bookingId: null,
    };
  }

  const bookingMatch = path.match(BOOKING_DETAIL_PATTERN);
  if (path === '/bookings' || bookingMatch) {
    if (!isAuthenticated) {
      return {
        nav: 'login',
        redirectUrl: fullPath,
        bookingId: null,
      };
    }
    if (bookingMatch) {
      return {
        nav: 'booking-detail',
        redirectUrl: params.get('redirect') || '/booking',
        bookingId: decodeURIComponent(bookingMatch[1]),
      };
    }
    return {
      nav: 'bookings',
      redirectUrl: params.get('redirect') || '/booking',
      bookingId: null,
    };
  }

  const fallbackRedirect = params.get('redirect') || '/';
  if (path === '/signup') return { nav: 'signup', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/login') return { nav: 'login', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/services') return { nav: 'services', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/pricing') return { nav: 'pricing', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/staff-login') return { nav: 'staff-login', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/staff') return { nav: 'staff', redirectUrl: fallbackRedirect, bookingId: null };
  if (path === '/coordinator') return { nav: 'coordinator', redirectUrl: fallbackRedirect, bookingId: null };

  return { nav: 'home', redirectUrl: fallbackRedirect, bookingId: null };
}
