import type { StaffModuleTab } from '@/design-system';
import type { StaffJobFilterGroup } from './jobQuickHelpers';

export type StaffInboxRoleFilter = 'ALL' | 'CUSTOMER' | 'COORDINATOR' | 'STAFF';

export interface StaffUiState {
  activeTab: StaffModuleTab;
  selectedJobId: string | null;
  jobSearch: string;
  jobFilterGroup: StaffJobFilterGroup;
  inboxSelectedContactKey: string | null;
  inboxSearch: string;
  inboxRoleFilter: StaffInboxRoleFilter;
  isSyncDrawerOpen: boolean;
  executionStepByJobId: Record<string, number>;
}

const VALID_TABS = new Set<StaffModuleTab>([
  'jobs',
  'checkin',
  'active',
  'history',
  'inbox',
  'incident',
]);
const VALID_JOB_FILTERS = new Set<StaffJobFilterGroup>([
  'ALL',
  'ACTIVE',
  'ASSIGNED',
  'COMPLETED',
  'ABANDONED',
]);
const VALID_INBOX_FILTERS = new Set<StaffInboxRoleFilter>(['ALL', 'CUSTOMER', 'COORDINATOR', 'STAFF']);

export const DEFAULT_STAFF_UI_STATE: StaffUiState = {
  activeTab: 'jobs',
  selectedJobId: null,
  jobSearch: '',
  jobFilterGroup: 'ALL',
  inboxSelectedContactKey: null,
  inboxSearch: '',
  inboxRoleFilter: 'ALL',
  isSyncDrawerOpen: false,
  executionStepByJobId: {},
};

function getStorageKey(staffId: string): string {
  return `staff.uiState.${staffId}`;
}

export function readStaffUiState(staffId: string | null | undefined): StaffUiState {
  if (!staffId || typeof window === 'undefined') {
    return { ...DEFAULT_STAFF_UI_STATE, executionStepByJobId: {} };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(staffId));
    if (!raw) return { ...DEFAULT_STAFF_UI_STATE, executionStepByJobId: {} };
    const parsed = JSON.parse(raw) as Partial<StaffUiState>;

    const activeTab =
      parsed.activeTab && VALID_TABS.has(parsed.activeTab)
        ? parsed.activeTab
        : DEFAULT_STAFF_UI_STATE.activeTab;

    const jobFilterGroup =
      parsed.jobFilterGroup && VALID_JOB_FILTERS.has(parsed.jobFilterGroup)
        ? parsed.jobFilterGroup
        : DEFAULT_STAFF_UI_STATE.jobFilterGroup;

    const inboxRoleFilter =
      parsed.inboxRoleFilter && VALID_INBOX_FILTERS.has(parsed.inboxRoleFilter)
        ? parsed.inboxRoleFilter
        : DEFAULT_STAFF_UI_STATE.inboxRoleFilter;

    const executionStepByJobId: Record<string, number> = {};
    if (parsed.executionStepByJobId && typeof parsed.executionStepByJobId === 'object') {
      for (const [k, v] of Object.entries(parsed.executionStepByJobId)) {
        if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4) {
          executionStepByJobId[k] = v;
        }
      }
    }

    return {
      activeTab,
      selectedJobId: typeof parsed.selectedJobId === 'string' ? parsed.selectedJobId : null,
      jobSearch: typeof parsed.jobSearch === 'string' ? parsed.jobSearch : '',
      jobFilterGroup,
      inboxSelectedContactKey:
        typeof parsed.inboxSelectedContactKey === 'string'
          ? parsed.inboxSelectedContactKey
          : null,
      inboxSearch: typeof parsed.inboxSearch === 'string' ? parsed.inboxSearch : '',
      inboxRoleFilter,
      isSyncDrawerOpen: Boolean(parsed.isSyncDrawerOpen),
      executionStepByJobId,
    };
  } catch {
    return { ...DEFAULT_STAFF_UI_STATE, executionStepByJobId: {} };
  }
}

export function patchStaffUiState(
  staffId: string | null | undefined,
  patch: Partial<StaffUiState>
): StaffUiState {
  const current = readStaffUiState(staffId);
  const next: StaffUiState = {
    ...current,
    ...patch,
    executionStepByJobId: patch.executionStepByJobId
      ? { ...current.executionStepByJobId, ...patch.executionStepByJobId }
      : current.executionStepByJobId,
  };
  if (staffId && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStorageKey(staffId), JSON.stringify(next));
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }
  return next;
}

export function clearStaffUiState(staffId: string | null | undefined): void {
  if (!staffId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getStorageKey(staffId));
  } catch {
    // Ignore storage errors
  }
}
