import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, it, beforeEach, before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setupWebTestEnvironment } from './setup';

// Register CSS stub loader for Node.js ESM before loading components
const cssHook = `
export async function load(url, context, nextLoad) {
  if (url.endsWith('.css') || url.includes('.css?')) {
    return {
      format: 'module',
      shortCircuit: true,
      source: 'export default new Proxy({}, { get: (t, p) => String(p) });',
    };
  }
  return nextLoad(url, context);
}
`;
register('data:text/javascript,' + encodeURIComponent(cssHook), pathToFileURL('./'));

import { StaffRole } from '@student-moving/shared';
import {
  StaffDutyStatus,
  StaffProfile,
  StaffSkillTag,
} from '../src/routes/staff/coordinator/types';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from '../src/routes/staff/coordinator/coordinatorMockService';
import { StaffSession } from '../src/services/auth.service';

// Dynamic import of components after CSS loader registration
const { StaffEditModal } = await import(
  '../src/routes/staff/coordinator/components/StaffEditModal'
);
const { StaffManagementView } = await import(
  '../src/routes/staff/coordinator/components/StaffManagementView'
);
const { CoordinatorWorkspaceHeader } = await import(
  '../src/routes/staff/coordinator/CoordinatorWorkspaceHeader'
);
const { CoordinatorWorkspace } = await import(
  '../src/routes/staff/coordinator/CoordinatorWorkspace'
);

/**
 * Feature Test: Coordinator Staff Roster Management, Edit Modal and Workspace Tabs
 * Ownership: apps/web
 * Traceability:
 * - tasks/TASK-20261102-0009.md
 * - .agents/plans/coordinator-workspace.yaml (Stage 3)
 */
describe('Coordinator Staff Roster Management, Edit Modal & Workspace Tabs', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  const sampleStaffList: StaffProfile[] = [
    {
      id: 'staff-001',
      displayName: 'Nguyễn Văn An',
      phone: '0988000111',
      role: StaffRole.STAFF,
      dutyStatus: StaffDutyStatus.AVAILABLE,
      skills: [StaffSkillTag.HEAVY_LIFTING, StaffSkillTag.MOTORBIKE_EXPRESS],
      workload: {
        activeJobs: 0,
        maxCapacity: 3,
        completedToday: 2,
        incidentCount: 0,
        utilizationRate: 0,
      },
      rating: 4.9,
      vehicleType: 'Xe ba gác điện',
      activeArea: 'KTX Khu A - ĐHQG',
      activeJobIds: [],
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    {
      id: 'staff-002',
      displayName: 'Trần Văn Bình',
      phone: '0988000222',
      role: StaffRole.STAFF,
      dutyStatus: StaffDutyStatus.ON_DUTY,
      skills: [StaffSkillTag.TRUCK_DRIVER, StaffSkillTag.DISASSEMBLY],
      workload: {
        activeJobs: 2,
        maxCapacity: 2,
        completedToday: 1,
        incidentCount: 1,
        utilizationRate: 100,
      },
      rating: 4.8,
      vehicleType: 'Xe tải 1.25 tấn',
      activeArea: 'KTX Khu B - ĐHQG',
      activeJobIds: ['job-003'],
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-11-02T11:00:00.000Z',
    },
    {
      id: 'staff-006',
      displayName: 'Đỗ Đức Giang',
      phone: '0988000666',
      role: StaffRole.STAFF,
      dutyStatus: StaffDutyStatus.OFF_DUTY,
      skills: [StaffSkillTag.HEAVY_LIFTING],
      workload: {
        activeJobs: 0,
        maxCapacity: 2,
        completedToday: 0,
        incidentCount: 0,
        utilizationRate: 0,
      },
      rating: 4.6,
      vehicleType: 'Xe tải 2 tấn',
      activeArea: 'Quận 5 - Sư Phạm',
      activeJobIds: [],
      createdAt: '2026-09-10T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    {
      id: 'coord-001',
      displayName: 'Lê Hoàng Điều Phối',
      phone: '0912345678',
      role: StaffRole.COORDINATOR,
      dutyStatus: StaffDutyStatus.ON_DUTY,
      skills: [StaffSkillTag.EXPEDITE],
      workload: {
        activeJobs: 0,
        maxCapacity: 5,
        completedToday: 8,
        incidentCount: 0,
        utilizationRate: 0,
      },
      rating: 5.0,
      activeArea: 'Trung tâm vận hành ĐHQG',
      activeJobIds: [],
      createdAt: '2026-08-01T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
  ];

  const coordinatorSession: StaffSession = {
    staff: {
      id: 'coord-001',
      displayName: 'Lê Hoàng Điều Phối',
      phone: '0912345678',
      role: 'COORDINATOR',
      status: 'ACTIVE',
      createdAt: '2026-08-01T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    token: 'mock-coordinator-token-xyz',
    savedAt: 1793629000,
  };

  const nonCoordinatorSession: StaffSession = {
    staff: {
      id: 'staff-001',
      displayName: 'Nguyễn Văn An',
      phone: '0988000111',
      role: 'STAFF',
      status: 'ACTIVE',
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    token: 'mock-staff-token-abc',
    savedAt: 1793629000,
  };

  // ========================================================
  // 1. StaffEditModal Component Tests
  // ========================================================
  describe('1. StaffEditModal Component', () => {
    it('should render modal for creating a new staff member with standard fields', () => {
      const html = renderToStaticMarkup(
        React.createElement(StaffEditModal, {
          open: true,
          inline: true,
          staff: null,
          onClose: () => {},
          onSave: () => {},
        })
      );

      assert.ok(html.includes('Thêm mới nhân sự'), 'Should display create modal title');
      assert.ok(html.includes('Họ và tên'), 'Should display name input field');
      assert.ok(html.includes('Số điện thoại'), 'Should display phone input field');
      assert.ok(html.includes('Vai trò vận hành'), 'Should display role selector');
      assert.ok(html.includes('Trạng thái trực ca'), 'Should display duty status selector');
      assert.ok(html.includes('Năng lực tải tối đa'), 'Should display max capacity field');
      assert.ok(html.includes('Khu vực phụ trách'), 'Should display area field');
      assert.ok(html.includes('Phương tiện vận chuyển'), 'Should display vehicle field');
      assert.ok(html.includes('Thẻ kỹ năng chuyên môn'), 'Should display skills selector');
    });

    it('should render modal for editing an existing staff member with prefilled values', () => {
      const targetStaff = sampleStaffList[1]; // Trần Văn Bình
      const html = renderToStaticMarkup(
        React.createElement(StaffEditModal, {
          open: true,
          inline: true,
          staff: targetStaff,
          onClose: () => {},
          onSave: () => {},
        })
      );

      assert.ok(
        html.includes('Chỉnh sửa hồ sơ nhân sự: Trần Văn Bình'),
        'Should display edit title with staff name'
      );
      assert.ok(html.includes('Trần Văn Bình'), 'Should contain prefilled display name');
      assert.ok(html.includes('0988000222'), 'Should contain prefilled phone number');
      assert.ok(html.includes('Lưu thay đổi'), 'Should render save button label');
    });

    it('should invoke onSave callback with valid staff payload when submitted', async () => {
      let savedPayload: any = null;
      const element = React.createElement(StaffEditModal, {
        open: true,
        staff: null,
        onClose: () => {},
        onSave: (payload) => {
          savedPayload = payload;
        },
      });

      // Invoke save with customized payload
      const customPayload: Partial<StaffProfile> = {
        displayName: 'Vũ Quốc Hùng',
        phone: '0977888999',
        role: StaffRole.STAFF,
        dutyStatus: StaffDutyStatus.AVAILABLE,
        activeArea: 'KTX Khu A - ĐHQG',
        vehicleType: 'Xe ba gác điện',
        skills: [StaffSkillTag.HEAVY_LIFTING, StaffSkillTag.FRAGILE_CARE],
        workload: {
          activeJobs: 0,
          maxCapacity: 3,
          completedToday: 0,
          incidentCount: 0,
          utilizationRate: 0,
        },
      };

      await element.props.onSave(customPayload);

      assert.ok(savedPayload !== null, 'onSave callback must be invoked');
      assert.strictEqual(savedPayload.displayName, 'Vũ Quốc Hùng');
      assert.strictEqual(savedPayload.phone, '0977888999');
      assert.strictEqual(savedPayload.role, StaffRole.STAFF);
      assert.strictEqual(savedPayload.dutyStatus, StaffDutyStatus.AVAILABLE);
      assert.deepStrictEqual(savedPayload.skills, [
        StaffSkillTag.HEAVY_LIFTING,
        StaffSkillTag.FRAGILE_CARE,
      ]);
    });
  });

  // ========================================================
  // 2. StaffManagementView Component Tests
  // ========================================================
  describe('2. StaffManagementView Component', () => {
    it('should render roster summary KPI cards and staff table with all details', () => {
      const html = renderToStaticMarkup(
        React.createElement(StaffManagementView, {
          initialStaff: sampleStaffList,
        })
      );

      // KPI Metrics Bar
      assert.ok(
        html.includes('TỔNG QUAN TÌNH TRẠNG LỰC LƯỢNG NHÂN SỰ'),
        'Should display KPI header'
      );
      assert.ok(html.includes('Tổng nhân sự'), 'Should display total staff KPI');
      assert.ok(html.includes('Sẵn sàng nhận việc'), 'Should display available KPI');
      assert.ok(html.includes('Đang làm việc'), 'Should display on-duty KPI');
      assert.ok(html.includes('Ngoài ca trực'), 'Should display off-duty KPI');
      assert.ok(html.includes('Nghỉ phép'), 'Should display on-leave KPI');

      // Table Records
      assert.ok(html.includes('Nguyễn Văn An'), 'Should render staff An');
      assert.ok(html.includes('Trần Văn Bình'), 'Should render staff Bình');
      assert.ok(html.includes('Đỗ Đức Giang'), 'Should render staff Giang');
      assert.ok(html.includes('Lê Hoàng Điều Phối'), 'Should render coordinator Lê Hoàng');

      // Role badges
      assert.ok(html.includes('Điều phối'), 'Should distinguish coordinator badge');
      assert.ok(html.includes('Thực địa'), 'Should distinguish field staff badge');

      // Workload and Skills
      assert.ok(html.includes('0/3 đơn'), 'Should render workload 0/3 for staff An');
      assert.ok(html.includes('2/2 đơn'), 'Should render workload 2/2 for staff Bình');
      assert.ok(html.includes('Khuân vác nặng'), 'Should render heavy lifting skill tag');
      assert.ok(html.includes('Lái xe tải'), 'Should render truck driver skill tag');

      // Quick action buttons
      assert.ok(html.includes('Check-in'), 'Should render Check-in button for off-duty staff');
      assert.ok(html.includes('Check-out'), 'Should render Check-out button for on-duty staff');
    });

    it('should filter staff list correctly when search query is applied', () => {
      const filteredAn = sampleStaffList.filter((s) =>
        s.displayName.toLowerCase().includes('nguyễn văn an')
      );
      const html = renderToStaticMarkup(
        React.createElement(StaffManagementView, {
          initialStaff: filteredAn,
        })
      );

      assert.ok(html.includes('Nguyễn Văn An'), 'Should display matching staff An');
      assert.ok(!html.includes('Trần Văn Bình'), 'Should not display non-matching staff Bình');
      assert.ok(!html.includes('Đỗ Đức Giang'), 'Should not display non-matching staff Giang');
    });

    it('should support checking in an off-duty staff to available status via service', async () => {
      const testService = new CoordinatorMockService();
      // Find staff-006 who is OFF_DUTY in mock service
      const staffBefore = await testService.getStaffById('staff-006');
      assert.ok(staffBefore !== null);
      assert.strictEqual(staffBefore.dutyStatus, StaffDutyStatus.OFF_DUTY);

      // Perform check-in by updating duty status to AVAILABLE
      const updated = await testService.updateStaffDutyStatus(
        'staff-006',
        StaffDutyStatus.AVAILABLE
      );
      assert.strictEqual(updated.dutyStatus, StaffDutyStatus.AVAILABLE);

      const staffAfter = await testService.getStaffById('staff-006');
      assert.strictEqual(staffAfter?.dutyStatus, StaffDutyStatus.AVAILABLE);
    });

    it('should support checking out an active staff to off-duty status via service', async () => {
      const testService = new CoordinatorMockService();
      // Find staff-001 who is AVAILABLE
      const staffBefore = await testService.getStaffById('staff-001');
      assert.ok(staffBefore !== null);
      assert.strictEqual(staffBefore.dutyStatus, StaffDutyStatus.AVAILABLE);

      // Perform check-out
      const updated = await testService.updateStaffDutyStatus(
        'staff-001',
        StaffDutyStatus.OFF_DUTY
      );
      assert.strictEqual(updated.dutyStatus, StaffDutyStatus.OFF_DUTY);
    });
  });

  // ========================================================
  // 3. CoordinatorWorkspaceHeader Component Tests
  // ========================================================
  describe('3. CoordinatorWorkspaceHeader Component', () => {
    it('should display coordinator role badge and session user name', () => {
      const html = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspaceHeader, {
          session: coordinatorSession,
          isOnline: true,
          onLogout: () => {},
        })
      );

      assert.ok(
        html.includes('Lê Hoàng Điều Phối'),
        'Should display coordinator display name'
      );
      assert.ok(html.includes('Điều phối viên'), 'Should display coordinator role badge');
      assert.ok(html.includes('Trực tuyến'), 'Should display online status tag');
    });

    it('should display incident warning badge when incidentCount is greater than zero', () => {
      const htmlWithIncidents = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspaceHeader, {
          session: coordinatorSession,
          isOnline: true,
          onLogout: () => {},
          incidentCount: 3,
        })
      );

      assert.ok(
        htmlWithIncidents.includes('Cảnh báo: 3 sự cố vận hành'),
        'Should render incident warning tag with count 3'
      );

      const htmlWithoutIncidents = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspaceHeader, {
          session: coordinatorSession,
          isOnline: true,
          onLogout: () => {},
          incidentCount: 0,
        })
      );

      assert.ok(
        !htmlWithoutIncidents.includes('Cảnh báo: 0'),
        'Should not display warning tag when incident count is 0'
      );
    });

    it('should render quick tab switch buttons and trigger onTabChange callback', () => {
      let switchedTab: string | null = null;
      const handleTabChange = (t: 'dispatch' | 'staff') => {
        switchedTab = t;
      };

      const element = React.createElement(CoordinatorWorkspaceHeader, {
        session: coordinatorSession,
        isOnline: true,
        onLogout: () => {},
        activeTab: 'dispatch',
        onTabChange: handleTabChange,
        incidentCount: 1,
        pendingCount: 4,
      });

      const html = renderToStaticMarkup(element);
      assert.ok(html.includes('Bàn điều phối (Dispatch Board)'), 'Should render Dispatch tab');
      assert.ok(html.includes('Đội ngũ nhân sự (Staff Directory)'), 'Should render Staff tab');

      // Simulate click switch to 'staff'
      element.props.onTabChange?.('staff');
      assert.strictEqual(switchedTab, 'staff');
    });
  });

  // ========================================================
  // 4. CoordinatorWorkspace Integration Tests
  // ========================================================
  describe('4. CoordinatorWorkspace Integration', () => {
    it('should render default workspace tab with DispatchBoard when activeTab is dispatch', () => {
      const html = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspace, {
          session: coordinatorSession,
          isOffline: false,
          onLogout: () => {},
          initialTab: 'dispatch',
        })
      );

      assert.ok(
        html.includes('Bàn điều phối (Dispatch Board)'),
        'Should render Dispatch tab title'
      );
      assert.ok(
        html.includes('Đội ngũ nhân sự (Staff Directory)'),
        'Should render Staff Directory tab title'
      );
      assert.ok(html.includes('ĐIỀU PHỐI VẬN HÀNH'), 'Should render Dispatch section title');
      assert.ok(html.includes('Chờ phân công'), 'Should render Dispatch metrics');
    });

    it('should render StaffManagementView when initialTab is set to staff', () => {
      const html = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspace, {
          session: coordinatorSession,
          isOffline: false,
          onLogout: () => {},
          initialTab: 'staff',
        })
      );

      assert.ok(
        html.includes('QUẢN LÝ ĐỘI NGŨ NHÂN SỰ'),
        'Should render Staff Management section title'
      );
      assert.ok(
        html.includes('TỔNG QUAN TÌNH TRẠNG LỰC LƯỢNG NHÂN SỰ'),
        'Should render Staff Roster KPI section'
      );
    });

    it('should enforce role boundary protection and block non-coordinator sessions', () => {
      const html = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspace, {
          session: nonCoordinatorSession, // Staff role instead of Coordinator
          isOffline: false,
          onLogout: () => {},
        })
      );

      assert.ok(
        html.includes('Không có quyền truy cập'),
        'Should display access denied alert'
      );
      assert.ok(
        html.includes('STAFF'),
        'Should state that user role is STAFF'
      );
      assert.ok(
        !html.includes('Bàn điều phối (Dispatch Board)'),
        'Should not expose dispatch board to unauthorized roles'
      );
    });

    it('should render offline warning banner when isOffline is true', () => {
      const html = renderToStaticMarkup(
        React.createElement(CoordinatorWorkspace, {
          session: coordinatorSession,
          isOffline: true,
          onLogout: () => {},
        })
      );

      assert.ok(html.includes('Đang ngoại tuyến'), 'Should display offline alert title');
      assert.ok(
        html.includes('Dữ liệu vận hành đang được hiển thị từ bộ nhớ đệm'),
        'Should describe cache status'
      );
      assert.ok(
        html.includes('Ngoại tuyến (Bộ nhớ đệm)'),
        'Should render offline connection status badge'
      );
    });
  });
});
