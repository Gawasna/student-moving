import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ConfigProvider, message } from 'antd';
import {
  antdTheme,
  AuthEntryShell,
  CoordinatorModuleTab,
  CoordinatorShell,
  CustomerShell,
  isCoordinatorModuleTab,
  NavKey,
  resolveSeasonalTheme,
  StaffFieldShell,
  StaffModuleTab,
  SyncQueueDrawer,
  TopPushBanner,
  type TopPushBannerItem,
} from '@/design-system';
import { HomePage } from './routes/home';
import { ServicePage } from './routes/services';
import { PricingPage } from './routes/pricing';
import { SignupPage } from './routes/signup';
import { LoginPage } from './routes/login';
import { MyBookingsPage, BookingDetailPage } from './routes/bookings';
import {
  buildLoginRedirectPath,
  isCustomerProtectedNav,
  isCustomerProtectedPath,
  isStaffPortalNav,
  resolveCustomerRouteGuard,
  resolveStaffPortalRouteGuard,
} from './routes/bookingAuthGuard';
import {
  StaffEntryPage,
  StaffForceChangePasswordView,
  StaffWorkspace,
  CoordinatorWorkspace,
} from './routes/staff';
import { StaffAvatar } from './routes/staff/components/StaffAvatar';
import { StaffAvatarModal } from './routes/staff/components/StaffAvatarModal';
import {
  clearStaffUiState,
  patchStaffUiState,
  readStaffUiState,
} from './routes/staff/workspace/staffUiState';
import { StaffCheckinGate } from './routes/staff/workspace/StaffCheckinGate';
import {
  shouldShowCheckinGate,
  useStaffAttendance,
} from './routes/staff/workspace/useStaffAttendance';
import type { DispatchOverviewMetrics } from './routes/staff/coordinator/types';
import { CustomerBookingPage } from './features/customer/CustomerBookingPage';
import { FieldExecutionPage } from './features/jobs/FieldExecutionPage';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useDexieLiveQuery } from './hooks/useDexieLiveQuery';
import { authService, CustomerSession, StaffSession } from './services/auth.service';
import { authFetch } from './services/http';
import { FloatingChatAndNotifyDock } from './features/chat/FloatingChatAndNotifyDock';
import { chatService, connectRealtimeSocket, disconnectRealtimeSocket } from './features/chat/chat.service';
import { notificationService } from './features/notifications/notification.service';
import { isStaffMobileTarget } from './services/api-url';
import { showNativeSystemNotification } from '@student-moving/android';
import { localDb } from './services/db';
import { fieldExecutionService } from './services/field-execution.service';
import { syncService } from './services/sync.service';
import {
  ChatMessageDTO,
  ChatRoomType,
  JobModel,
  JobStatus,
  NotificationDTO,
  NotificationType,
  StaffDutyStatus,
  SyncQueueItem,
  SyncStatus,
  getPendingSyncItems,
} from '@student-moving/shared';

// Initial demo jobs for local development
const initialDemoJobs: JobModel[] = [
  {
    id: 'job-demo-001',
    bookingId: 'booking-001',
    assignedStaffId: 'staff-001',
    scheduledAt: new Date().toISOString(),
    status: JobStatus.IN_PROGRESS,
    version: 1,
    pickupCheckinAt: new Date().toISOString(),
    deliveryAt: null,
    abandonedReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    booking: {
      id: 'booking-001',
      customerId: 'cust-001',
      pickupAddress: 'KTX Khu A, DHQG TP.HCM, Linh Trung, Thu Duc',
      dropoffAddress: '123 Vo Van Ngan, Linh Chieu, Thu Duc',
      estimatedVolume: 4.5,
      preferredTime: new Date().toISOString(),
      status: 'CONVERTED' as unknown as JobModel['booking'] extends infer B
        ? B extends { status: infer S }
          ? S
          : never
        : never,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      customer: {
        id: 'cust-001',
        phone: '0901234567',
        displayName: 'Nguyen Van A (Sinh vien)',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    },
    items: [
      {
        id: 'item-01',
        jobId: 'job-demo-001',
        name: 'Tu lanh mini Aqua 90L',
        quantity: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        inspections: [],
      },
      {
        id: 'item-02',
        jobId: 'job-demo-001',
        name: 'Thung sach vo & tai lieu hoc tap (3 thung)',
        quantity: 3,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        inspections: [],
      },
      {
        id: 'item-03',
        jobId: 'job-demo-001',
        name: 'Ban hoc gap go cao su',
        quantity: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        inspections: [],
      },
    ],
  },
  {
    id: 'job-demo-002',
    bookingId: 'booking-002',
    assignedStaffId: 'staff-001',
    scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    status: JobStatus.ASSIGNED,
    version: 1,
    pickupCheckinAt: null,
    deliveryAt: null,
    abandonedReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    booking: {
      id: 'booking-002',
      customerId: 'cust-002',
      pickupAddress: 'KTX Khu B, DHQG TP.HCM, Di An, Binh Duong',
      dropoffAddress: '45/2 Duong so 8, Tang Nhon Phu B, Q9',
      estimatedVolume: 3.0,
      preferredTime: new Date(Date.now() + 86400000).toISOString(),
      status: 'CONVERTED' as unknown as JobModel['booking'] extends infer B
        ? B extends { status: infer S }
          ? S
          : never
        : never,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      customer: {
        id: 'cust-002',
        phone: '0912345678',
        displayName: 'Tran Thi B (Sinh vien)',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    },
    items: [],
  },
];

export const App: React.FC = () => {
  const { isOnline } = useNetworkStatus();
  const [messageApi, messageContextHolder] = message.useMessage();
  const [staffPushBanner, setStaffPushBanner] = useState<TopPushBannerItem | null>(null);
  const staffPushTargetRef = useRef<'inbox' | 'jobs' | 'coordinator-dispatch'>('inbox');
  const dismissStaffPushBanner = useCallback(() => setStaffPushBanner(null), []);
  const isLoggingOutRef = useRef(false);
  const seasonalTheme = useMemo(() => resolveSeasonalTheme(), []);

  const staffMobileOnly = isStaffMobileTarget();
  const [customerSession, setCustomerSession] = useState<CustomerSession | null>(() =>
    authService.getSession()
  );
  const initialStaffSession = authService.getStaffSession();
  const initialStaffRoute =
    typeof window === 'undefined'
      ? null
      : resolveStaffPortalRouteGuard(
          staffMobileOnly && !window.location.pathname.startsWith('/staff')
            ? initialStaffSession?.staff.role === 'STAFF'
              ? '/staff'
              : '/staff-login'
            : window.location.pathname,
          staffMobileOnly && !window.location.pathname.startsWith('/staff')
            ? '?role=staff'
            : window.location.search,
          initialStaffSession?.staff.role
        );

  // Initialize navigation and query params from browser URL
  const initialRoute =
    typeof window === 'undefined'
      ? { nav: 'home' as NavKey, redirectUrl: '/', bookingId: null }
      : resolveCustomerRouteGuard(
          window.location.pathname,
          window.location.search,
          Boolean(authService.getSession())
        );

  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(initialRoute.bookingId);
  const [activeNav, setActiveNav] = useState<NavKey>(
    initialStaffRoute ? initialStaffRoute.nav : initialRoute.nav
  );
  const [redirectUrl, setRedirectUrl] = useState<string>(initialRoute.redirectUrl);

  const [staffSession, setStaffSession] = useState<StaffSession | null>(() => initialStaffSession);
  const [roleParam, setRoleParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    if (initialStaffRoute) return initialStaffRoute.roleParam;
    const params = new URLSearchParams(window.location.search);
    return params.get('role');
  });

  const [prefilledPhone, setPrefilledPhone] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('phone')?.trim() || '';
  });
  const initialStaffUi =
    initialStaffSession?.staff.role === 'STAFF'
      ? readStaffUiState(initialStaffSession.staff.id)
      : null;

  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    () => initialStaffUi?.selectedJobId ?? null
  );
  const selectedJobIdRef = useRef<string | null>(null);
  selectedJobIdRef.current = selectedJobId;
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [isSyncDrawerOpen, setIsSyncDrawerOpen] = useState(
    () => initialStaffUi?.isSyncDrawerOpen ?? false
  );
  const [staffAvatarModalOpen, setStaffAvatarModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [chatOpenTrigger, setChatOpenTrigger] = useState(0);
  const [staffTab, setStaffTab] = useState<StaffModuleTab>(
    () => initialStaffUi?.activeTab ?? 'jobs'
  );
  const [staffUnreadCount, setStaffUnreadCount] = useState(0);
  const staffTabRef = useRef(staffTab);
  staffTabRef.current = staffTab;
  const notifiedStaffMsgIdsRef = useRef<Set<string>>(new Set());
  const [coordinatorTab, setCoordinatorTab] = useState<CoordinatorModuleTab>(() => {
    if (typeof window === 'undefined') return 'dispatch';
    try {
      const stored = window.localStorage.getItem('coordinator.activeTab');
      return stored && isCoordinatorModuleTab(stored) ? stored : 'dispatch';
    } catch {
      return 'dispatch';
    }
  });
  const coordinatorTabRef = useRef(coordinatorTab);
  coordinatorTabRef.current = coordinatorTab;

  const handleCoordinatorTabChange = (tab: CoordinatorModuleTab) => {
    setCoordinatorTab(tab);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('coordinator.activeTab', tab);
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  };
  const [coordinatorMetrics, setCoordinatorMetrics] = useState<DispatchOverviewMetrics>({
    totalJobs: 0,
    pendingAssignment: 0,
    assignedCount: 0,
    inProgressCount: 0,
    incidentCount: 0,
    completedToday: 0,
    totalStaff: 0,
    availableStaffCount: 0,
    onDutyStaffCount: 0,
    offDutyStaffCount: 0,
    activeStaffCount: 0,
  });

  const { data: jobs } = useDexieLiveQuery<JobModel[]>(
    async () => {
      const count = await localDb.jobs.count();
      if (count === 0) {
        await fieldExecutionService.seedOrMergeServerJobs(initialDemoJobs);
      }
      return localDb.jobs.toArray();
    },
    [],
    initialDemoJobs
  );

  const { data: syncQueue } = useDexieLiveQuery<SyncQueueItem[]>(
    () => localDb.syncQueue.orderBy('createdAt').toArray(),
    [],
    []
  );

  // Fetch server jobs when staff or coordinator is authenticated and online
  const loadStaffJobs = async () => {
    if (!staffSession) return;
    if (!isOnline) return;

    try {
      setIsLoadingJobs(true);
      const url =
        staffSession.staff.role === 'STAFF'
          ? `/api/jobs?staffId=${staffSession.staff.id}`
          : '/api/jobs';
      const res = await authFetch(url, { actor: 'staff' });
      if (res.status === 401) {
        return;
      }
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          await fieldExecutionService.seedOrMergeServerJobs(json.data);
        }
      }
    } catch {
      // Retain cached jobs if offline or fetch fails
    } finally {
      setIsLoadingJobs(false);
    }
  };

  const syncSessionsFromStorage = () => {
    const nextCustomer = authService.getSession();
    setCustomerSession((prev) => {
      if (
        prev?.token === nextCustomer?.token &&
        prev?.refreshToken === nextCustomer?.refreshToken &&
        prev?.expiresAt === nextCustomer?.expiresAt &&
        prev?.customer?.id === nextCustomer?.customer?.id &&
        prev?.customer?.displayName === nextCustomer?.customer?.displayName &&
        prev?.customer?.phone === nextCustomer?.customer?.phone
      ) {
        return prev;
      }
      return nextCustomer;
    });

    const nextStaff = authService.getStaffSession();
    setStaffSession((prev) => {
      if (
        prev?.token === nextStaff?.token &&
        prev?.refreshToken === nextStaff?.refreshToken &&
        prev?.expiresAt === nextStaff?.expiresAt &&
        prev?.staff?.id === nextStaff?.staff?.id &&
        prev?.staff?.role === nextStaff?.staff?.role &&
        prev?.staff?.status === nextStaff?.staff?.status &&
        prev?.staff?.displayName === nextStaff?.staff?.displayName &&
        prev?.staff?.avatarKey === nextStaff?.staff?.avatarKey &&
        prev?.staff?.mustChangePassword === nextStaff?.staff?.mustChangePassword
      ) {
        return prev;
      }
      return nextStaff;
    });
  };

  useEffect(() => {
    return authService.subscribe(syncSessionsFromStorage);
  }, []);

  useEffect(() => {
    loadStaffJobs();
  }, [staffSession, isOnline]);

  // Register realtime online presence, push notifications, and incoming message alerts for field staff
  useEffect(() => {
    if (!isOnline || !staffSession?.token) return;

    const token = staffSession.token;
    const staffId = staffSession.staff.id;
    const staffRole = staffSession.staff.role;
    const socket = connectRealtimeSocket(token);
    void notificationService.registerDevicePush(token);

    const syncUnreadFromContacts = async () => {
      if (staffRole !== 'STAFF') return;
      try {
        const [contacts, rooms] = await Promise.all([
          chatService.listStaffContacts(token),
          chatService.listRooms(token).catch(() => []),
        ]);
        const contactUnread = contacts.reduce((sum, item) => sum + (item.unreadCount ?? 0), 0);
        const customerRoomUnread = rooms
          .filter((room) => room.roomType === ChatRoomType.CUSTOMER_SUPPORT)
          .reduce((sum, room) => sum + (room.unreadCount ?? 0), 0);
        setStaffUnreadCount(contactUnread + customerRoomUnread);
      } catch {
        // Ignore transient fetch errors
      }
    };

    void syncUnreadFromContacts();

    const notifyStaffIncoming = (msgId: string, senderLabel: string, preview: string) => {
      const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const isOutsideInbox =
        staffRole === 'STAFF'
          ? staffTabRef.current !== 'inbox' || Boolean(selectedJobIdRef.current)
          : coordinatorTabRef.current !== 'inbox';
      if (!isHidden && !isOutsideInbox) return;
      if (notifiedStaffMsgIdsRef.current.has(msgId)) return;
      notifiedStaffMsgIdsRef.current.add(msgId);

      void syncUnreadFromContacts();

      staffPushTargetRef.current = 'inbox';
      setStaffPushBanner({
        id: msgId,
        title: `Tin nhắn mới từ ${senderLabel}`,
        body: preview.slice(0, 100),
      });

      void showNativeSystemNotification(
        `Tin nhắn mới từ ${senderLabel}`,
        preview.slice(0, 120)
      );

      if (
        isHidden &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          const osNoti = new window.Notification(`Tin nhắn mới từ ${senderLabel}`, {
            body: preview.slice(0, 120),
          });
          osNoti.onclick = () => {
            window.focus();
            if (staffRole === 'COORDINATOR') {
              setCoordinatorTab('inbox');
            } else {
              setSelectedJobId(null);
              setStaffTab('inbox');
            }
            osNoti.close();
          };
        } catch {
          // Ignore browser Notification constructor errors
        }
      }
    };

    const handleChatMessage = (msg: ChatMessageDTO) => {
      if (msg.senderId === staffId) return;
      notifyStaffIncoming(msg.id, msg.senderName || 'Đồng nghiệp', msg.content);
    };

    const handleNewNotification = (n: NotificationDTO) => {
      if (n.type !== NotificationType.NEW_MESSAGE) {
        const hasJobId = typeof n.data?.jobId === 'string' && n.data.jobId.length > 0;
        const hasBookingId = typeof n.data?.bookingId === 'string' && n.data.bookingId.length > 0;
        if (hasJobId) {
          void loadStaffJobs();
        }
        if (!notifiedStaffMsgIdsRef.current.has(n.id)) {
          notifiedStaffMsgIdsRef.current.add(n.id);
          staffPushTargetRef.current =
            staffRole === 'COORDINATOR' && (hasBookingId || hasJobId)
              ? 'coordinator-dispatch'
              : staffRole === 'STAFF' && hasJobId
                ? 'jobs'
                : 'inbox';
          setStaffPushBanner({
            id: n.id,
            title: n.title,
            body: n.body.slice(0, 100),
          });
          void showNativeSystemNotification(n.title, n.body.slice(0, 120));
        }
        return;
      }
      const msgId = typeof n.data?.messageId === 'string' ? n.data.messageId : n.id;
      notifyStaffIncoming(
        msgId,
        n.title.replace(/^Tin nhắn mới từ\s*/i, '') || 'Đồng nghiệp',
        n.body
      );
    };

    const handleJobUpdated = () => {
      if (staffRole === 'COORDINATOR') {
        void loadStaffJobs();
      }
    };

    const handleReconnect = () => {
      void syncUnreadFromContacts();
      void loadStaffJobs();
    };

    socket.on('chat:message', handleChatMessage);
    socket.on('notification:new', handleNewNotification);
    socket.on('coordinator:job_updated', handleJobUpdated);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('chat:message', handleChatMessage);
      socket.off('notification:new', handleNewNotification);
      socket.off('coordinator:job_updated', handleJobUpdated);
      socket.off('connect', handleReconnect);
    };
  }, [isOnline, staffSession?.token, staffSession?.staff.id, staffSession?.staff.role]);

  // Verify and maintain session integrity on mount and online sync
  useEffect(() => {
    if (isOnline) {
      authService.verifySession().then((isValid) => {
        if (!isValid) {
          if (staffSession) setStaffSession(null);
          if (customerSession) setCustomerSession(null);
        } else {
          syncSessionsFromStorage();
        }
      });
    }
  }, [isOnline]);

  // Sync browser URL on initial load if unauthenticated user landed directly on a protected route
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (staffMobileOnly && !window.location.pathname.startsWith('/staff')) {
      const target =
        authService.getStaffSession()?.staff.role === 'STAFF'
          ? '/staff'
          : '/staff-login?role=staff';
      window.history.replaceState(null, '', target);
      return;
    }
    if (isCustomerProtectedPath(window.location.pathname) && !authService.getSession()) {
      const target = `${window.location.pathname}${window.location.search || ''}`;
      window.history.replaceState(null, '', buildLoginRedirectPath(target));
      return;
    }
    const staffResolution = resolveStaffPortalRouteGuard(
      window.location.pathname,
      window.location.search,
      authService.getStaffSession()?.staff.role
    );
    if (staffResolution?.shouldReplaceUrl) {
      window.history.replaceState(null, '', staffResolution.path);
    }
  }, []);

  // Keep staff portal URL & activeNav strictly aligned with current staffSession role
  useEffect(() => {
    if (typeof window === 'undefined' || !isStaffPortalNav(activeNav)) return;
    const currentPath = `/${activeNav}`;
    const staffResolution = resolveStaffPortalRouteGuard(
      currentPath,
      window.location.search,
      staffSession?.staff.role
    );
    if (!staffResolution) return;
    if (staffResolution.nav !== activeNav) {
      setActiveNav(staffResolution.nav);
      setRoleParam(staffResolution.roleParam);
      setSelectedJobId(null);
      if (window.location.pathname + window.location.search !== staffResolution.path) {
        window.history.replaceState(null, '', staffResolution.path);
      }
    }
  }, [activeNav, staffSession]);

  // Synchronize browser history and activeNav with Route Guard for customer & staff portal routes
  const navigateTo = (nav: NavKey, urlPath?: string) => {
    const targetNav: NavKey =
      staffMobileOnly && nav !== 'staff' && nav !== 'staff-login' ? 'staff-login' : nav;
    const targetUrl =
      staffMobileOnly && nav !== 'staff' && nav !== 'staff-login'
        ? '/staff-login?role=staff'
        : urlPath;

    if (isStaffPortalNav(targetNav)) {
      const rawTarget = targetUrl || `/${targetNav}`;
      const queryIndex = rawTarget.indexOf('?');
      const pathname = queryIndex >= 0 ? rawTarget.slice(0, queryIndex) : rawTarget;
      const search = queryIndex >= 0 ? rawTarget.slice(queryIndex) : '';
      const resolvedStaff = resolveStaffPortalRouteGuard(
        pathname,
        search,
        authService.getStaffSession()?.staff.role
      );
      if (resolvedStaff) {
        setActiveNav(resolvedStaff.nav);
        setRoleParam(resolvedStaff.roleParam);
        setSelectedJobId(null);
        setSelectedBookingId(null);
        if (
          typeof window !== 'undefined' &&
          window.location.pathname + window.location.search !== resolvedStaff.path
        ) {
          window.history.pushState(null, '', resolvedStaff.path);
        }
        return;
      }
    }
    const currentCustomer = authService.getSession();
    if (isCustomerProtectedNav(nav) && !currentCustomer) {
      const defaultTarget = nav === 'customer' ? '/booking' : '/bookings';
      const intendedTarget = urlPath || defaultTarget;
      setRedirectUrl(intendedTarget);
      setActiveNav('login');
      const loginPath = buildLoginRedirectPath(intendedTarget);
      if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== loginPath) {
        window.history.pushState(null, '', loginPath);
      }
      return;
    }

    setActiveNav(nav);
    setSelectedJobId(null);
    if (nav !== 'booking-detail') {
      setSelectedBookingId(null);
    }
    if (nav === 'home' || nav === 'services' || nav === 'pricing') {
      setRedirectUrl('/');
    } else if (nav === 'login' || nav === 'signup') {
      const queryIndex = urlPath?.indexOf('?') ?? -1;
      const search = queryIndex >= 0 && urlPath ? urlPath.slice(queryIndex) : '';
      const explicitRedirect = search ? new URLSearchParams(search).get('redirect') : null;
      setRedirectUrl(explicitRedirect || '/');
    }
    const targetPath =
      urlPath ||
      (nav === 'home'
        ? '/'
        : nav === 'customer'
        ? '/booking'
        : `/${nav}`);

    if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const staffResolution = resolveStaffPortalRouteGuard(
        path,
        window.location.search,
        authService.getStaffSession()?.staff.role
      );
      if (staffResolution) {
        setRoleParam(staffResolution.roleParam);
        setSelectedJobId(null);
        setSelectedBookingId(null);
        setActiveNav(staffResolution.nav);
        if (
          staffResolution.shouldReplaceUrl &&
          window.location.pathname + window.location.search !== staffResolution.path
        ) {
          window.history.replaceState(null, '', staffResolution.path);
        }
        return;
      }

      const roleP = params.get('role');
      setRoleParam(roleP);

      const resolved = resolveCustomerRouteGuard(
        path,
        window.location.search,
        Boolean(authService.getSession())
      );
      setPrefilledPhone(params.get('phone')?.trim() || '');
      setRedirectUrl(resolved.redirectUrl);
      setSelectedBookingId(resolved.bookingId);
      setActiveNav(resolved.nav);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleNavigateBooking = () => {
    navigateTo('customer', '/booking');
  };

  const handleAuthSuccess = (targetRedirect: string) => {
    setCustomerSession(authService.getSession());
    const rawTarget = targetRedirect?.trim();
    const validated = rawTarget ? authService.validateRedirect(rawTarget) : '/';
    const bookingMatch = validated.match(/^\/bookings\/([^/]+)$/);
    if (validated === '/bookings') {
      navigateTo('bookings', '/bookings');
    } else if (bookingMatch) {
      setSelectedBookingId(decodeURIComponent(bookingMatch[1]));
      navigateTo('booking-detail', validated);
    } else if (validated === '/services') {
      navigateTo('services', '/services');
    } else if (validated === '/pricing') {
      navigateTo('pricing', '/pricing');
    } else if (validated.startsWith('/booking')) {
      navigateTo('customer', validated);
    } else {
      navigateTo('home', '/');
    }
  };

  const handleLogoutCustomer = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      const currentToken = customerSession?.token;
      if (currentToken) {
        await notificationService.unregisterDevicePush(currentToken);
      }
      disconnectRealtimeSocket();
      await authService.logout();
      setCustomerSession(null);
      setSelectedBookingId(null);
      setRedirectUrl('/');
      setIsSyncDrawerOpen(false);
      if (isCustomerProtectedNav(activeNav)) {
        navigateTo('home', '/');
      }
      messageApi.success('Đã đăng xuất an toàn khỏi tài khoản khách hàng.');
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  const handleUnauthorizedBooking = () => {
    authService.clearSession();
    setCustomerSession(null);
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/bookings';
    navigateTo('login', `/login?redirect=${encodeURIComponent(currentPath || '/bookings')}`);
  };

  const lastHydratedStaffIdRef = useRef<string | null>(
    initialStaffSession?.staff.role === 'STAFF' ? initialStaffSession.staff.id : null
  );

  useEffect(() => {
    const activeStaffId =
      staffSession?.staff.role === 'STAFF' ? staffSession.staff.id : null;
    if (!activeStaffId) {
      lastHydratedStaffIdRef.current = null;
      return;
    }
    if (lastHydratedStaffIdRef.current !== activeStaffId) {
      lastHydratedStaffIdRef.current = activeStaffId;
      const saved = readStaffUiState(activeStaffId);
      setStaffTab(saved.activeTab);
      setSelectedJobId(saved.selectedJobId);
      setIsSyncDrawerOpen(saved.isSyncDrawerOpen);
    }
  }, [staffSession?.staff.id, staffSession?.staff.role]);

  useEffect(() => {
    if (staffSession?.staff.role !== 'STAFF') return;
    patchStaffUiState(staffSession.staff.id, {
      activeTab: staffTab,
      selectedJobId,
      isSyncDrawerOpen,
    });
  }, [staffSession?.staff.id, staffSession?.staff.role, staffTab, selectedJobId, isSyncDrawerOpen]);

  const handleLogoutStaff = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      const currentToken = staffSession?.token;
      const currentStaffId = staffSession?.staff.id;
      if (currentToken) {
        await notificationService.unregisterDevicePush(currentToken);
      }
      disconnectRealtimeSocket();
      await authService.staffLogout();
      await fieldExecutionService.clearLocalWorkspaceData();
      clearStaffUiState(currentStaffId);
      setStaffSession(null);
      setRoleParam(staffMobileOnly ? 'staff' : null);
      setSelectedJobId(null);
      setStaffTab('jobs');
      setIsSyncDrawerOpen(false);
      handleCoordinatorTabChange('dispatch');
      navigateTo('staff-login', staffMobileOnly ? '/staff-login?role=staff' : '/staff-login');
      messageApi.success('Đã đăng xuất an toàn khỏi cổng vận hành.');
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  const handleTriggerSync = async () => {
    if (!staffSession || !isOnline || isSyncing) return;
    const pending = getPendingSyncItems(syncQueue);
    if (pending.length === 0) return;

    setIsSyncing(true);
    try {
      const validToken = (await authService.ensureValidStaffToken()) ?? staffSession.token;
      await syncService.runSync(validToken);
      await loadStaffJobs();
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (isOnline && staffSession && getPendingSyncItems(syncQueue).length > 0 && !isSyncing) {
      handleTriggerSync();
    }
  }, [isOnline, staffSession?.token]);

  const handleNavigateSection = (sectionId: string) => {
    if (typeof document === 'undefined') return;
    if (activeNav !== 'home') {
      navigateTo('home', '/');
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const selectedJob = jobs.find((j) => j.id === selectedJobId);
  const unsyncedCount = syncQueue.filter((item) => item.status !== SyncStatus.SYNCED).length;
  const hasInProgressStaffWork = Boolean(
    selectedJob ||
      (staffSession &&
        jobs.some(
          (j) =>
            j.assignedStaffId === staffSession.staff.id &&
            j.status === JobStatus.IN_PROGRESS
        ))
  );
  const hasSyncError = syncQueue.some((item) => item.status === SyncStatus.FAILED);
  const hasSyncConflict = syncQueue.some(
    (item) =>
      item.status === SyncStatus.CONFLICT ||
      (item.errorMessage || '').toLowerCase().includes('conflict')
  );

  const isAuthRoute =
    activeNav === 'login' ||
    activeNav === 'signup' ||
    (isCustomerProtectedNav(activeNav) && !customerSession) ||
    (isStaffPortalNav(activeNav) && !staffSession);

  const isCoordinatorRoute =
    activeNav === 'coordinator' && staffSession?.staff.role === 'COORDINATOR';

  const isStaffFieldRoute =
    activeNav === 'staff' && staffSession?.staff.role === 'STAFF';

  const staffAttendance = useStaffAttendance({
    staffId: staffSession?.staff.role === 'STAFF' ? staffSession.staff.id : null,
    authToken: staffSession?.staff.role === 'STAFF' ? staffSession.token : null,
    enabled: isStaffFieldRoute,
    isOffline: !isOnline,
  });

  const showStaffCheckinGate = shouldShowCheckinGate({
    isStaffFieldRoute,
    dutyStatus: staffAttendance.attendance.dutyStatus,
  });

  const syncDrawer = (
    <SyncQueueDrawer
      open={isSyncDrawerOpen}
      onClose={() => setIsSyncDrawerOpen(false)}
      queue={syncQueue}
      onRetrySync={handleTriggerSync}
      isSyncing={isSyncing}
      isOffline={!isOnline}
    />
  );

  const renderContent = () => {
    if (isAuthRoute) {
      return (
        <AuthEntryShell
          isOffline={!isOnline}
          onBackHome={() => navigateTo('home', '/')}
          maxWidth={activeNav === 'staff-login' ? 680 : 480}
          seasonalTheme={seasonalTheme}
        >
          {activeNav === 'signup' && (
            <SignupPage
              redirect={redirectUrl}
              isOffline={!isOnline}
              onSuccess={handleAuthSuccess}
              onNavigateLogin={(phone) => {
                const trimmedPhone = phone?.trim();
                setPrefilledPhone(trimmedPhone || '');
                const params = new URLSearchParams();
                if (redirectUrl && redirectUrl !== '/') {
                  params.set('redirect', redirectUrl);
                }
                if (trimmedPhone) {
                  params.set('phone', trimmedPhone);
                }
                const query = params.toString();
                const loginPath = query ? `/login?${query}` : '/login';
                navigateTo('login', loginPath);
              }}
              onNavigateStaff={() => navigateTo('staff-login', '/staff-login')}
            />
          )}

          {(activeNav === 'login' || (isCustomerProtectedNav(activeNav) && !customerSession)) && (
            <LoginPage
              redirect={redirectUrl}
              prefilledPhone={prefilledPhone}
              isOffline={!isOnline}
              onSuccess={handleAuthSuccess}
              onNavigateSignup={() => {
                const signupPath =
                  redirectUrl && redirectUrl !== '/'
                    ? `/signup?redirect=${encodeURIComponent(redirectUrl)}`
                    : '/signup';
                navigateTo('signup', signupPath);
              }}
              onNavigateStaff={() => navigateTo('staff-login', '/staff-login')}
            />
          )}

          {activeNav === 'staff-login' && !staffSession && (
            <StaffEntryPage
              roleParam={roleParam}
              isOffline={!isOnline}
              staffOnlyMode={staffMobileOnly}
              onSelectRole={(role) => {
                setRoleParam(role);
                navigateTo('staff-login', role ? `/staff-login?role=${role}` : '/staff-login');
              }}
              onAuthSuccess={(session) => {
                setStaffSession(session);
                const targetNav = session.staff.role === 'COORDINATOR' ? 'coordinator' : 'staff';
                navigateTo(targetNav, `/${targetNav}`);
              }}
              onExitToPublic={() => navigateTo('home', '/')}
            />
          )}
        </AuthEntryShell>
      );
    }

    if (staffSession && staffSession.staff.mustChangePassword) {
      return (
        <StaffForceChangePasswordView
          staffDisplayName={staffSession.staff.displayName}
          onCompleted={handleLogoutStaff}
          onLogout={handleLogoutStaff}
        />
      );
    }

    if (isStaffFieldRoute && staffSession) {
      const activeStaffJobsCount = jobs.filter(
        (j) =>
          j.status === JobStatus.IN_PROGRESS ||
          j.status === JobStatus.PICKUP_COMPLETED ||
          j.status === JobStatus.IN_TRANSIT ||
          j.status === JobStatus.DELIVERY_INSPECTION
      ).length;

      return (
        <StaffFieldShell
          staffName={staffSession.staff.displayName}
          roleLabel={staffSession.staff.role === 'COORDINATOR' ? 'Điều phối' : 'Nhân viên'}
          staffAvatar={
            <StaffAvatar
              avatarKey={staffSession.staff.avatarKey}
              displayName={staffSession.staff.displayName}
              size={28}
              roleVariant={staffSession.staff.role === 'COORDINATOR' ? 'coordinator' : 'staff'}
            />
          }
          onEditAvatar={() => setStaffAvatarModalOpen(true)}
          isOnline={isOnline}
          isSyncing={isSyncing}
          pendingSyncCount={unsyncedCount}
          activeJobsCount={activeStaffJobsCount}
          unreadInboxCount={staffUnreadCount}
          hasInProgressWork={hasInProgressStaffWork}
          hasSyncError={hasSyncError}
          hasSyncConflict={hasSyncConflict}
          activeTab={staffTab}
          onTabChange={setStaffTab}
          onOpenSyncDrawer={() => setIsSyncDrawerOpen(true)}
          onBack={selectedJob ? () => setSelectedJobId(null) : undefined}
          onRefresh={selectedJob ? undefined : loadStaffJobs}
          onLogout={handleLogoutStaff}
        >
          {selectedJob ? (
            <FieldExecutionPage
              job={selectedJob}
              staffId={staffSession.staff.id}
              staffDisplayName={staffSession.staff.displayName}
              authToken={staffSession.token}
              onBack={() => setSelectedJobId(null)}
              onTriggerSync={handleTriggerSync}
              onOpenCustomerChat={(customerId) => {
                patchStaffUiState(staffSession.staff.id, {
                  inboxSelectedContactKey: `customer:${customerId}`,
                });
                setSelectedJobId(null);
                setStaffTab('inbox');
              }}
              isOffline={!isOnline}
            />
          ) : (
            <StaffWorkspace
              session={staffSession}
              jobs={jobs}
              isLoading={isLoadingJobs}
              isOffline={!isOnline}
              isSyncing={isSyncing}
              pendingSyncCount={syncQueue.length}
              activeTab={staffTab}
              attendanceController={staffAttendance}
              onSelectJob={(id) => setSelectedJobId(id)}
              onTriggerSync={handleTriggerSync}
              onOpenSyncDrawer={() => setIsSyncDrawerOpen(true)}
              onInboxUnreadChange={setStaffUnreadCount}
              onLogout={handleLogoutStaff}
              onRefresh={loadStaffJobs}
              hideHeader
            />
          )}
          {showStaffCheckinGate ? (
            <StaffCheckinGate
              staffName={staffSession.staff.displayName}
              isOnline={isOnline}
              isLoading={staffAttendance.isLoading}
              isSubmitting={staffAttendance.isSubmitting}
              error={staffAttendance.error}
              onClearError={staffAttendance.clearError}
              onCheckIn={(coords) =>
                staffAttendance.transitionDuty(
                  StaffDutyStatus.AVAILABLE,
                  'Check-in Sẵn sàng nhận việc',
                  coords
                )
              }
              onLogout={handleLogoutStaff}
            />
          ) : null}
          <StaffAvatarModal
            open={staffAvatarModalOpen}
            onClose={() => setStaffAvatarModalOpen(false)}
            displayName={staffSession.staff.displayName}
            currentAvatarKey={staffSession.staff.avatarKey}
            roleVariant={staffSession.staff.role === 'COORDINATOR' ? 'coordinator' : 'staff'}
            onUpdated={() => syncSessionsFromStorage()}
          />
        </StaffFieldShell>
      );
    }

    if (isCoordinatorRoute && staffSession) {
      return (
        <CoordinatorShell
          coordinatorName={staffSession.staff.displayName}
          isOnline={isOnline}
          activeTab={coordinatorTab}
          onTabChange={handleCoordinatorTabChange}
          pendingCount={coordinatorMetrics.pendingAssignment}
          incidentCount={coordinatorMetrics.incidentCount}
          pendingSyncCount={unsyncedCount}
          onLogout={handleLogoutStaff}
        >
          <CoordinatorWorkspace
            session={staffSession}
            jobs={jobs}
            isLoading={isLoadingJobs}
            isOffline={!isOnline}
            onLogout={handleLogoutStaff}
            onRefresh={loadStaffJobs}
            activeTab={coordinatorTab}
            onTabChange={handleCoordinatorTabChange}
            onMetricsChange={setCoordinatorMetrics}
            hideHeader
          />
        </CoordinatorShell>
      );
    }

    return (
      <CustomerShell
        activeNav={activeNav}
        onSelectNav={(nav) => navigateTo(nav)}
        onNavigateSection={handleNavigateSection}
        isOnline={isOnline}
        isSyncing={isSyncing}
        pendingSyncCount={unsyncedCount}
        onOpenSyncDrawer={() => setIsSyncDrawerOpen(true)}
        customerSession={customerSession}
        onLogoutCustomer={handleLogoutCustomer}
        onNavigateLogin={() => {
          setRedirectUrl('/');
          navigateTo('login', '/login');
        }}
        seasonalTheme={seasonalTheme}
      >
        {activeNav === 'home' && (
          <HomePage
            onNavigateBooking={handleNavigateBooking}
            onNavigateServices={() => navigateTo('services', '/services')}
          />
        )}

        {activeNav === 'services' && (
          <ServicePage
            onNavigateBooking={handleNavigateBooking}
            onNavigatePricing={() => navigateTo('pricing', '/pricing')}
          />
        )}

        {activeNav === 'pricing' && (
          <PricingPage
            onNavigateBooking={handleNavigateBooking}
            onNavigateServices={() => navigateTo('services', '/services')}
          />
        )}

        {activeNav === 'customer' && customerSession && (
          <CustomerBookingPage
            isOffline={!isOnline}
            onNavigateBookings={() => navigateTo('bookings', '/bookings')}
            onNavigateLogin={() => navigateTo('login', buildLoginRedirectPath('/booking'))}
            onUnauthorized={handleUnauthorizedBooking}
            onOpenChatWithBooking={() => setChatOpenTrigger((n) => n + 1)}
          />
        )}

        {activeNav === 'bookings' && customerSession && (
          <MyBookingsPage
            isOffline={!isOnline}
            onSelectBooking={(id) => {
              setSelectedBookingId(id);
              navigateTo('booking-detail', `/bookings/${encodeURIComponent(id)}`);
            }}
            onNavigateCreateBooking={handleNavigateBooking}
            onUnauthorized={handleUnauthorizedBooking}
          />
        )}

        {activeNav === 'booking-detail' && customerSession && selectedBookingId && (
          <BookingDetailPage
            bookingId={selectedBookingId}
            isOffline={!isOnline}
            onBack={() => navigateTo('bookings', '/bookings')}
            onUnauthorized={handleUnauthorizedBooking}
          />
        )}
      </CustomerShell>
    );
  };

  const activeDockAuth = useMemo(() => {
    const isStaffPortal = isStaffFieldRoute || isCoordinatorRoute;
    if (!isStaffPortal && customerSession) {
      return {
        token: customerSession.token,
        userId: customerSession.customer.id,
        role: 'customer' as const,
      };
    }
    return null;
  }, [isStaffFieldRoute, isCoordinatorRoute, customerSession]);

  return (
    <ConfigProvider theme={antdTheme}>
      {messageContextHolder}
      <TopPushBanner
        item={staffPushBanner}
        onDismiss={dismissStaffPushBanner}
        onPress={() => {
          if (staffPushTargetRef.current === 'coordinator-dispatch') {
            setCoordinatorTab('dispatch');
            return;
          }
          setSelectedJobId(null);
          if (staffPushTargetRef.current === 'jobs') {
            patchStaffUiState(staffSession?.staff.id, { jobFilterGroup: 'ALL', jobSearch: '' });
            setStaffTab('jobs');
            void loadStaffJobs();
            return;
          }
          setStaffTab('inbox');
        }}
      />
      {renderContent()}
      {syncDrawer}
      {activeDockAuth && (
        <FloatingChatAndNotifyDock
          token={activeDockAuth.token}
          userId={activeDockAuth.userId}
          role={activeDockAuth.role}
          isOffline={!isOnline}
          jobs={jobs}
          onJobsRefresh={loadStaffJobs}
          openTrigger={chatOpenTrigger}
        />
      )}
    </ConfigProvider>
  );
};

export default App;
