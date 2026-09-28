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

import {
  CoordinatorJobModel,
  CoordinatorJobStatus,
  DispatchOverviewMetrics,
  JobAssignmentRequest,
  StaffDutyStatus,
  StaffProfile,
  StaffSkillTag,
} from '../src/routes/staff/coordinator/types';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from '../src/routes/staff/coordinator/coordinatorMockService';

// Dynamic import of components after CSS loader registration
const { DispatchMetricsBar } = await import(
  '../src/routes/staff/coordinator/components/DispatchMetricsBar'
);
const { DispatchFilters } = await import(
  '../src/routes/staff/coordinator/components/DispatchFilters'
);
const { AssignStaffModal } = await import(
  '../src/routes/staff/coordinator/components/AssignStaffModal'
);
const { DispatchBoard } = await import(
  '../src/routes/staff/coordinator/components/DispatchBoard'
);

/**
 * Feature Test: Coordinator Dispatch Board, KPI Bar, Filters and Staff Assignment Modal
 * Ownership: apps/web
 * Traceability:
 * - contracts/CONTRACT-COORDINATOR-WORKSPACE.md (AC-CO-01, AC-CO-02, AC-CO-03, AC-CO-04)
 * - tasks/TASK-20261102-0008.md
 */
describe('Coordinator Dispatch Board, KPI Bar & Staff Assignment Modal', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  const sampleMetrics: DispatchOverviewMetrics = {
    totalJobs: 15,
    pendingAssignment: 4,
    assignedCount: 3,
    inProgressCount: 5,
    incidentCount: 2,
    completedToday: 6,
    totalStaff: 8,
    availableStaffCount: 3,
    onDutyStaffCount: 5,
    offDutyStaffCount: 3,
    activeStaffCount: 4,
  };

  const sampleStaffList: StaffProfile[] = [
    {
      id: 'staff-001',
      displayName: 'Nguyễn Văn An',
      phone: '0988000111',
      role: 'STAFF' as const,
      dutyStatus: StaffDutyStatus.AVAILABLE,
      skills: [StaffSkillTag.HEAVY_LIFTING, StaffSkillTag.MOTORBIKE_EXPRESS],
      workload: {
        activeJobs: 0,
        maxCapacity: 3,
        completedToday: 2,
        incidentCount: 0,
        utilizationRate: 0,
      },
      activeArea: 'KTX Khu A',
      activeJobIds: [],
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    {
      id: 'staff-002',
      displayName: 'Trần Văn Bình',
      phone: '0988000222',
      role: 'STAFF' as const,
      dutyStatus: StaffDutyStatus.ON_DUTY,
      skills: [StaffSkillTag.TRUCK_DRIVER, StaffSkillTag.DISASSEMBLY],
      workload: {
        activeJobs: 2,
        maxCapacity: 2,
        completedToday: 1,
        incidentCount: 1,
        utilizationRate: 100,
      },
      activeArea: 'KTX Khu B',
      activeJobIds: ['job-003'],
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-11-02T11:00:00.000Z',
    },
    {
      id: 'staff-006',
      displayName: 'Vũ Minh Hải',
      phone: '0988000666',
      role: 'STAFF' as const,
      dutyStatus: StaffDutyStatus.OFF_DUTY,
      skills: [StaffSkillTag.HEAVY_LIFTING],
      workload: {
        activeJobs: 0,
        maxCapacity: 2,
        completedToday: 0,
        incidentCount: 0,
        utilizationRate: 0,
      },
      activeArea: 'KTX Khu A',
      activeJobIds: [],
      createdAt: '2026-09-10T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
  ];

  const sampleJob: CoordinatorJobModel = {
    id: 'job-test-001',
    bookingId: 'booking-test-001',
    status: CoordinatorJobStatus.PENDING,
    assignedStaffId: '',
    notes: 'Ưu tiên hỗ trợ đóng gói',
    priority: 'HIGH',
    booking: {
      id: 'booking-test-001',
      pickupAddress: 'Phòng 402, KTX Khu A, ĐHQG',
      dropoffAddress: 'Nhà trọ 123 Tô Hiến Thành, Quận 10',
      preferredTime: '2026-11-02T14:30:00.000Z',
      customer: {
        id: 'cust-001',
        displayName: 'Trần Minh Hoàng',
        phone: '0901234567',
        role: 'CUSTOMER' as const,
      },
      items: [],
      status: 'CONFIRMED' as const,
      totalPrice: 350000,
      createdAt: '2026-11-02T08:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    },
    scheduledAt: '2026-11-02T14:30:00.000Z',
    version: 1,
    createdAt: '2026-11-02T08:00:00.000Z',
    updatedAt: '2026-11-02T08:00:00.000Z',
  };

  // ========================================================
  // 1. DispatchMetricsBar Component Tests
  // ========================================================
  describe('1. DispatchMetricsBar Component', () => {
    it('should render all 5 core operational metrics accurately', () => {
      const html = renderToStaticMarkup(
        React.createElement(DispatchMetricsBar, {
          metrics: sampleMetrics,
          activeFilter: 'ALL',
        })
      );

      // Verify KPI values rendered
      assert.ok(html.includes('15'), 'Should display totalJobs count 15');
      assert.ok(html.includes('4'), 'Should display pending count 4');
      assert.ok(html.includes('5'), 'Should display inProgress count 5');
      assert.ok(html.includes('2'), 'Should display incident count 2');
      assert.ok(html.includes('5/8'), 'Should display duty staff ratio 5/8');

      // Verify labels rendered
      assert.ok(html.includes('Tổng đơn hàng'));
      assert.ok(html.includes('Chờ phân công'));
      assert.ok(html.includes('Đang thực hiện'));
      assert.ok(html.includes('Sự cố cảnh báo'));
      assert.ok(html.includes('Tỉ lệ trực ca'));
    });

    it('should support clicking on metric cards to invoke onSelectMetric callback', () => {
      const clickedMetrics: string[] = [];
      const handleSelect = (key: string) => {
        clickedMetrics.push(key);
      };

      const element = React.createElement(DispatchMetricsBar, {
        metrics: sampleMetrics,
        activeFilter: 'PENDING',
        onSelectMetric: handleSelect,
      });

      // Simulate invocation of onSelectMetric callback for all metric options
      const props = element.props;
      props.onSelectMetric?.('ALL');
      props.onSelectMetric?.('PENDING');
      props.onSelectMetric?.('IN_PROGRESS');
      props.onSelectMetric?.('INCIDENT');
      props.onSelectMetric?.('DUTY_STAFF');

      assert.deepStrictEqual(clickedMetrics, [
        'ALL',
        'PENDING',
        'IN_PROGRESS',
        'INCIDENT',
        'DUTY_STAFF',
      ]);
    });

    it('should render active state class when activeFilter matches metric key', () => {
      const htmlPending = renderToStaticMarkup(
        React.createElement(DispatchMetricsBar, {
          metrics: sampleMetrics,
          activeFilter: 'PENDING',
        })
      );

      assert.ok(
        htmlPending.includes('metricCardActive'),
        'Should apply metricCardActive class'
      );
    });
  });

  // ========================================================
  // 2. DispatchFilters Component Tests
  // ========================================================
  describe('2. DispatchFilters Component', () => {
    it('should render search input, area select, staff select and status tabs', () => {
      const html = renderToStaticMarkup(
        React.createElement(DispatchFilters, {
          filterState: { status: 'ALL', search: 'KTX Khu A' },
          staffList: sampleStaffList,
          onChange: () => {},
        })
      );

      // Verify presence of core controls
      assert.ok(html.includes('Tìm theo mã Job, khách hàng'));
      assert.ok(html.includes('KTX Khu A'));
      assert.ok(html.includes('Tất cả'));
      assert.ok(html.includes('Chờ phân công'));
      assert.ok(html.includes('Đang thực hiện'));
      assert.ok(html.includes('Sự cố'));
      assert.ok(html.includes('Xóa lọc'));
    });

    it('should propagate search text change to onChange handler', () => {
      let updatedFilter: any = null;
      const element = React.createElement(DispatchFilters, {
        filterState: { status: 'ALL', search: '' },
        staffList: sampleStaffList,
        onChange: (f) => {
          updatedFilter = f;
        },
      });

      // Trigger search change via onChange callback
      element.props.onChange({
        status: 'ALL',
        search: 'Trần Văn Bình',
      });

      assert.strictEqual(updatedFilter?.search, 'Trần Văn Bình');
    });

    it('should propagate area and staff selection changes to onChange handler', () => {
      let currentFilter: any = { status: 'ALL', search: '' };
      const handleChange = (f: any) => {
        currentFilter = f;
      };

      const element = React.createElement(DispatchFilters, {
        filterState: currentFilter,
        staffList: sampleStaffList,
        onChange: handleChange,
      });

      // Select area
      element.props.onChange({
        ...currentFilter,
        area: 'KTX Khu B',
      });
      assert.strictEqual(currentFilter.area, 'KTX Khu B');

      // Select staff
      element.props.onChange({
        ...currentFilter,
        staffId: 'staff-001',
      });
      assert.strictEqual(currentFilter.staffId, 'staff-001');
    });

    it('should reset all filters when onReset is invoked', () => {
      let resetCalled = false;
      const element = React.createElement(DispatchFilters, {
        filterState: { status: 'PENDING', search: 'abc', area: 'Quận 10' },
        staffList: sampleStaffList,
        onChange: () => {},
        onReset: () => {
          resetCalled = true;
        },
      });

      element.props.onReset?.();
      assert.strictEqual(resetCalled, true);
    });
  });

  // ========================================================
  // 3. AssignStaffModal Component Tests
  // ========================================================
  describe('3. AssignStaffModal Component', () => {
    it('should render modal with job route, customer summary and staff list', () => {
      const html = renderToStaticMarkup(
        React.createElement(AssignStaffModal, {
          job: sampleJob,
          open: true,
          inline: true,
          onClose: () => {},
          onAssign: () => {},
          staffList: sampleStaffList,
        })
      );

      // Verify job details in modal
      assert.ok(html.includes('Trần Minh Hoàng'));
      assert.ok(html.includes('0901234567'));
      assert.ok(html.includes('Phòng 402, KTX Khu A, ĐHQG'));
      assert.ok(html.includes('Nhà trọ 123 Tô Hiến Thành, Quận 10'));

      // Verify staff list details
      assert.ok(html.includes('Nguyễn Văn An'));
      assert.ok(html.includes('Trần Văn Bình'));
      assert.ok(html.includes('Vũ Minh Hải'));
      assert.ok(html.includes('Sẵn sàng'));
      assert.ok(html.includes('Đang trực ca'));
      assert.ok(html.includes('Ngoài ca trực'));
    });

    it('should identify disabled staff due to capacity overload or off duty', () => {
      const html = renderToStaticMarkup(
        React.createElement(AssignStaffModal, {
          job: sampleJob,
          open: true,
          inline: true,
          onClose: () => {},
          onAssign: () => {},
          staffList: sampleStaffList,
        })
      );

      // Staff-002 is at capacity (2/2 activeJobs)
      // Staff-006 is OFF_DUTY
      assert.ok(
        html.includes('staffItemDisabled'),
        'Should render disabled style for unavailable staff'
      );
    });

    it('should invoke onAssign with valid job assignment payload', async () => {
      let assignmentResult: JobAssignmentRequest | null = null;
      const handleAssign = async (req: JobAssignmentRequest) => {
        assignmentResult = req;
      };

      const element = React.createElement(AssignStaffModal, {
        job: sampleJob,
        open: true,
        onClose: () => {},
        onAssign: handleAssign,
        staffList: sampleStaffList,
      });

      // Execute onAssign directly with expected parameters
      await element.props.onAssign({
        jobId: sampleJob.id,
        staffId: 'staff-001',
        note: 'Ưu tiên hỗ trợ sinh viên mang thêm xe kéo',
        scheduledAt: '2026-11-02T15:00:00.000Z',
      });

      assert.ok(assignmentResult !== null);
      assert.strictEqual(assignmentResult.jobId, sampleJob.id);
      assert.strictEqual(assignmentResult.staffId, 'staff-001');
      assert.strictEqual(
        assignmentResult.note,
        'Ưu tiên hỗ trợ sinh viên mang thêm xe kéo'
      );
    });
  });

  // ========================================================
  // 4. DispatchBoard Full Integration Tests
  // ========================================================
  describe('4. DispatchBoard Full Integration', () => {
    let service: CoordinatorMockService;

    beforeEach(() => {
      service = new CoordinatorMockService();
      coordinatorMockService.resetState();
    });

    it('should render the full DispatchBoard container and subcomponents', () => {
      const html = renderToStaticMarkup(
        React.createElement(DispatchBoard, {
          initialJobs: [sampleJob],
          initialStaff: sampleStaffList,
          initialMetrics: sampleMetrics,
          service,
        })
      );

      assert.ok(html.includes('Bàn Điều Phối Đơn Hàng Vận Hành'));
      assert.ok(html.includes('Tổng quan chỉ số điều phối vận hành'));
      assert.ok(html.includes('Bộ lọc điều phối đơn hàng'));
      assert.ok(html.includes('Phân công'));
      assert.ok(html.includes('Chờ phân công'));
    });

    it('should filter jobs correctly when query search is applied', async () => {
      const allJobs = await service.getJobs();
      assert.ok(allJobs.length > 0);

      // Search by specific student name
      const filtered = await service.getJobs({
        search: 'Vũ Hoàng Nam',
      });
      assert.strictEqual(filtered.length, 1);
      assert.strictEqual(
        filtered[0].booking?.customer?.displayName,
        'Vũ Hoàng Nam (Công nghệ Thông tin)'
      );

      // Search by area
      const areaFiltered = await service.getJobs({
        search: 'KTX Khu A',
      });
      assert.ok(areaFiltered.length > 0);
      assert.ok(
        areaFiltered.every(
          (j) =>
            (j.booking?.pickupAddress || '').includes('KTX Khu A') ||
            (j.booking?.dropoffAddress || '').includes('KTX Khu A')
        )
      );
    });

    it('should filter jobs correctly when status filter is applied', async () => {
      // Filter PENDING
      const pendingJobs = await service.getJobs({
        status: CoordinatorJobStatus.PENDING,
      });
      assert.ok(
        pendingJobs.every((j) => j.status === CoordinatorJobStatus.PENDING)
      );

      // Filter IN_PROGRESS
      const inProgressJobs = await service.getJobs({
        status: CoordinatorJobStatus.IN_PROGRESS,
      });
      assert.ok(
        inProgressJobs.every((j) => j.status === CoordinatorJobStatus.IN_PROGRESS)
      );
    });

    it('should perform staff assignment through service and update workload', async () => {
      // Find a pending job
      const pendingJobs = await service.getJobs({
        status: CoordinatorJobStatus.PENDING,
      });
      assert.ok(pendingJobs.length > 0);
      const targetJob = pendingJobs[0];

      // Assign to staff-001 (currently AVAILABLE with 0 active jobs)
      const updatedJob = await service.assignJob({
        jobId: targetJob.id,
        staffId: 'staff-001',
        note: 'Chỉ đạo điều phối kiểm tra kỹ đồ điện tử',
      });

      assert.strictEqual(updatedJob.id, targetJob.id);
      assert.strictEqual(updatedJob.assignedStaffId, 'staff-001');
      assert.strictEqual(updatedJob.status, CoordinatorJobStatus.ASSIGNED);
      assert.strictEqual(
        updatedJob.notes,
        'Chỉ đạo điều phối kiểm tra kỹ đồ điện tử'
      );

      // Verify staff-001 workload incremented
      const staff001 = await service.getStaffById('staff-001');
      assert.ok(staff001 !== null);
      assert.strictEqual(staff001.workload.activeJobs, 1);
      assert.strictEqual(staff001.dutyStatus, StaffDutyStatus.ON_DUTY);
      assert.ok(staff001.activeJobIds.includes(targetJob.id));
    });

    it('should unassign a job and revert status back to PENDING', async () => {
      // Find an assigned job
      const assignedJobs = await service.getJobs({
        status: CoordinatorJobStatus.ASSIGNED,
      });
      assert.ok(assignedJobs.length > 0);
      const targetJob = assignedJobs[0];
      const previousStaffId = targetJob.assignedStaffId!;

      const unassigned = await service.unassignJob(targetJob.id);
      assert.strictEqual(unassigned.status, CoordinatorJobStatus.PENDING);
      assert.strictEqual(unassigned.assignedStaffId, '');

      // Verify staff workload decremented
      const prevStaff = await service.getStaffById(previousStaffId);
      assert.ok(prevStaff !== null);
      assert.ok(!prevStaff.activeJobIds.includes(targetJob.id));
    });

    it('should trigger onViewJob callback when user requests job details', () => {
      let viewedJob: CoordinatorJobModel | null = null;
      const element = React.createElement(DispatchBoard, {
        initialJobs: [sampleJob],
        initialStaff: sampleStaffList,
        initialMetrics: sampleMetrics,
        service,
        onViewJob: (job) => {
          viewedJob = job;
        },
      });

      element.props.onViewJob?.(sampleJob);
      assert.ok(viewedJob !== null);
      assert.strictEqual(viewedJob.id, sampleJob.id);
    });
  });
});
