import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  StaffDutyStatus,
  StaffSkillTag,
  CoordinatorJobStatus,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
} from '../src/routes/staff/coordinator/types';
import {
  initialJobs,
  initialStaffProfiles,
  initialIncidents,
} from '../src/routes/staff/coordinator/mockData';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from '../src/routes/staff/coordinator/coordinatorMockService';

/**
 * Feature Test: Coordinator Domain Models, Mock Dataset and State Service
 * Ownership: apps/web
 * Traceability:
 * - contracts/CONTRACT-COORDINATOR-WORKSPACE.md (AC-CO-01, AC-CO-02, AC-CO-03, AC-CO-04)
 * - tasks/TASK-20261102-0007.md
 */
describe('Coordinator Domain Models, Mock Dataset and State Service', () => {
  let service: CoordinatorMockService;

  beforeEach(() => {
    service = new CoordinatorMockService();
    coordinatorMockService.resetState();
  });

  // ==========================================
  // 1. Domain Models & Constants Verification
  // ==========================================
  describe('1. Domain Models & Constants Verification', () => {
    it('should export all required StaffDutyStatus enum values', () => {
      assert.strictEqual(StaffDutyStatus.AVAILABLE, 'AVAILABLE');
      assert.strictEqual(StaffDutyStatus.ON_DUTY, 'ON_DUTY');
      assert.strictEqual(StaffDutyStatus.BUSY, 'BUSY');
      assert.strictEqual(StaffDutyStatus.OFF_DUTY, 'OFF_DUTY');
      assert.strictEqual(StaffDutyStatus.ON_LEAVE, 'ON_LEAVE');
    });

    it('should export all required StaffSkillTag enum values for student moving', () => {
      assert.strictEqual(StaffSkillTag.HEAVY_LIFTING, 'HEAVY_LIFTING');
      assert.strictEqual(StaffSkillTag.FRAGILE_CARE, 'FRAGILE_CARE');
      assert.strictEqual(StaffSkillTag.DISASSEMBLY, 'DISASSEMBLY');
      assert.strictEqual(StaffSkillTag.TRUCK_DRIVER, 'TRUCK_DRIVER');
      assert.strictEqual(StaffSkillTag.MOTORBIKE_EXPRESS, 'MOTORBIKE_EXPRESS');
      assert.strictEqual(StaffSkillTag.EXPEDITE, 'EXPEDITE');
    });

    it('should support CoordinatorJobStatus extending JobStatus with PENDING and INCIDENT', () => {
      assert.strictEqual(CoordinatorJobStatus.PENDING, 'PENDING');
      assert.strictEqual(CoordinatorJobStatus.ASSIGNED, 'ASSIGNED');
      assert.strictEqual(CoordinatorJobStatus.IN_PROGRESS, 'IN_PROGRESS');
      assert.strictEqual(CoordinatorJobStatus.INCIDENT, 'INCIDENT');
      assert.strictEqual(CoordinatorJobStatus.COMPLETED, 'COMPLETED');
    });

    it('should export Incident types, severities, and statuses', () => {
      assert.strictEqual(IncidentSeverity.LOW, 'LOW');
      assert.strictEqual(IncidentSeverity.MEDIUM, 'MEDIUM');
      assert.strictEqual(IncidentSeverity.HIGH, 'HIGH');
      assert.strictEqual(IncidentSeverity.CRITICAL, 'CRITICAL');

      assert.strictEqual(IncidentStatus.OPEN, 'OPEN');
      assert.strictEqual(IncidentStatus.INVESTIGATING, 'INVESTIGATING');
      assert.strictEqual(IncidentStatus.RESOLVED, 'RESOLVED');

      assert.strictEqual(IncidentType.DAMAGE, 'DAMAGE');
      assert.strictEqual(IncidentType.DELAY, 'DELAY');
      assert.strictEqual(IncidentType.CUSTOMER_ISSUE, 'CUSTOMER_ISSUE');
    });
  });

  // ==========================================
  // 2. Mock Dataset Contract Compliance
  // ==========================================
  describe('2. Mock Dataset Contract Compliance', () => {
    it('should provide at least 10 jobs in initial mock dataset', () => {
      assert.ok(initialJobs.length >= 10, `Expected at least 10 jobs, received ${initialJobs.length}`);
    });

    it('should contain jobs spanning all essential coordinator statuses (PENDING, ASSIGNED, IN_PROGRESS, INCIDENT, COMPLETED)', () => {
      const statuses = new Set(initialJobs.map((j) => j.status));
      assert.ok(statuses.has(CoordinatorJobStatus.PENDING), 'Missing PENDING status');
      assert.ok(statuses.has(CoordinatorJobStatus.ASSIGNED), 'Missing ASSIGNED status');
      assert.ok(statuses.has(CoordinatorJobStatus.IN_PROGRESS), 'Missing IN_PROGRESS status');
      assert.ok(statuses.has(CoordinatorJobStatus.INCIDENT), 'Missing INCIDENT status');
      assert.ok(statuses.has(CoordinatorJobStatus.COMPLETED), 'Missing COMPLETED status');
    });

    it('should contain at least 8 staff profiles with complete attributes', () => {
      assert.ok(
        initialStaffProfiles.length >= 8,
        `Expected at least 8 staff profiles, received ${initialStaffProfiles.length}`
      );

      for (const staff of initialStaffProfiles) {
        assert.ok(staff.id, 'Staff must have an ID');
        assert.ok(staff.displayName, 'Staff must have a displayName');
        assert.ok(staff.phone, 'Staff must have a phone number');
        assert.ok(staff.dutyStatus, 'Staff must have a dutyStatus');
        assert.ok(Array.isArray(staff.skills), 'Staff must have a skills array');
        assert.ok(staff.workload, 'Staff must have workload metrics');
        assert.ok(staff.workload.maxCapacity > 0, 'Staff maxCapacity must be > 0');
      }
    });

    it('should contain operational incidents with valid associations', () => {
      assert.ok(initialIncidents.length > 0, 'Must have initial incidents');
      for (const inc of initialIncidents) {
        assert.ok(inc.id, 'Incident must have an ID');
        assert.ok(inc.jobId, 'Incident must be tied to a jobId');
        assert.ok(inc.type, 'Incident must have a type');
        assert.ok(inc.severity, 'Incident must have a severity');
        assert.ok(inc.status, 'Incident must have a status');
      }
    });
  });

  // ==========================================
  // 3. Coordinator Mock Service - Job Queries & Filtering
  // ==========================================
  describe('3. Coordinator Mock Service - Job Queries & Filtering', () => {
    it('should retrieve all jobs when no filter is provided', async () => {
      const jobs = await service.getJobs();
      assert.strictEqual(jobs.length, initialJobs.length);
    });

    it('should retrieve a job by ID accurately', async () => {
      const job = await service.getJobById('job-001');
      assert.ok(job);
      assert.strictEqual(job?.id, 'job-001');
      assert.strictEqual(job?.status, CoordinatorJobStatus.PENDING);
    });

    it('should return null when querying non-existent job ID', async () => {
      const job = await service.getJobById('non-existent-id');
      assert.strictEqual(job, null);
    });

    it('should filter jobs strictly by status', async () => {
      const pendingJobs = await service.getJobs({ status: CoordinatorJobStatus.PENDING });
      assert.ok(pendingJobs.length > 0);
      assert.ok(pendingJobs.every((j) => j.status === CoordinatorJobStatus.PENDING));

      const incidentJobs = await service.getJobs({ status: CoordinatorJobStatus.INCIDENT });
      assert.ok(incidentJobs.length > 0);
      assert.ok(incidentJobs.every((j) => j.status === CoordinatorJobStatus.INCIDENT));
    });

    it('should filter jobs by search query across customer, address, and ID', async () => {
      // Search by job ID fragment
      const byId = await service.getJobs({ search: 'job-001' });
      assert.strictEqual(byId.length, 1);
      assert.strictEqual(byId[0].id, 'job-001');

      // Search by address fragment
      const byAddress = await service.getJobs({ search: 'KTX Khu A' });
      assert.ok(byAddress.length >= 1);
      assert.ok(
        byAddress.every(
          (j) =>
            (j.booking?.pickupAddress || '').includes('KTX Khu A') ||
            (j.booking?.dropoffAddress || '').includes('KTX Khu A')
        )
      );

      // Search by customer name
      const byCustomer = await service.getJobs({ search: 'Bách Khoa' });
      assert.ok(byCustomer.length >= 1);
    });

    it('should filter jobs by assigned staff ID', async () => {
      const staffId = 'staff-003';
      const jobs = await service.getJobs({ staffId });
      assert.ok(jobs.length > 0);
      assert.ok(jobs.every((j) => j.assignedStaffId === staffId));
    });

    it('should filter jobs by incident status (hasIncident)', async () => {
      const withIncidents = await service.getJobs({ hasIncident: true });
      assert.ok(withIncidents.length >= 2);
      assert.ok(
        withIncidents.every(
          (j) =>
            j.status === CoordinatorJobStatus.INCIDENT ||
            (j.incidents && j.incidents.some((i) => i.status !== IncidentStatus.RESOLVED))
        )
      );

      const withoutIncidents = await service.getJobs({ hasIncident: false });
      assert.ok(
        withoutIncidents.every(
          (j) =>
            j.status !== CoordinatorJobStatus.INCIDENT &&
            (!j.incidents || j.incidents.every((i) => i.status === IncidentStatus.RESOLVED))
        )
      );
    });

    it('should filter jobs by priority', async () => {
      const urgentJobs = await service.getJobs({ priority: 'URGENT' });
      assert.ok(urgentJobs.length >= 1);
      assert.ok(urgentJobs.every((j) => j.priority === 'URGENT'));
    });
  });

  // ==========================================
  // 4. Coordinator Mock Service - Staff Queries & Management
  // ==========================================
  describe('4. Coordinator Mock Service - Staff Queries & Management', () => {
    it('should retrieve full staff list without filter', async () => {
      const staffList = await service.getStaffList();
      assert.strictEqual(staffList.length, initialStaffProfiles.length);
    });

    it('should retrieve a staff member by ID', async () => {
      const staff = await service.getStaffById('staff-001');
      assert.ok(staff);
      assert.strictEqual(staff?.id, 'staff-001');
      assert.strictEqual(staff?.displayName, 'Nguyễn Văn An');
    });

    it('should return null when querying non-existent staff ID', async () => {
      const staff = await service.getStaffById('unknown-staff');
      assert.strictEqual(staff, null);
    });

    it('should filter staff by dutyStatus', async () => {
      const available = await service.getStaffList({ dutyStatus: StaffDutyStatus.AVAILABLE });
      assert.ok(available.length > 0);
      assert.ok(available.every((s) => s.dutyStatus === StaffDutyStatus.AVAILABLE));

      const offDuty = await service.getStaffList({ dutyStatus: StaffDutyStatus.OFF_DUTY });
      assert.ok(offDuty.length > 0);
      assert.ok(offDuty.every((s) => s.dutyStatus === StaffDutyStatus.OFF_DUTY));
    });

    it('should filter staff by skill tag', async () => {
      const truckDrivers = await service.getStaffList({ skill: StaffSkillTag.TRUCK_DRIVER });
      assert.ok(truckDrivers.length > 0);
      assert.ok(truckDrivers.every((s) => s.skills.includes(StaffSkillTag.TRUCK_DRIVER)));
    });

    it('should filter staff by remaining capacity (hasCapacity = true)', async () => {
      const capableStaff = await service.getStaffList({ hasCapacity: true });
      assert.ok(capableStaff.length > 0);
      assert.ok(
        capableStaff.every(
          (s) =>
            s.workload.activeJobs < s.workload.maxCapacity &&
            s.dutyStatus !== StaffDutyStatus.OFF_DUTY &&
            s.dutyStatus !== StaffDutyStatus.ON_LEAVE
        )
      );
    });

    it('should update staff duty status successfully', async () => {
      const updated = await service.updateStaffDutyStatus('staff-001', StaffDutyStatus.ON_DUTY);
      assert.strictEqual(updated.dutyStatus, StaffDutyStatus.ON_DUTY);

      const verified = await service.getStaffById('staff-001');
      assert.strictEqual(verified?.dutyStatus, StaffDutyStatus.ON_DUTY);
    });

    it('should reject updating duty status for non-existent staff', async () => {
      await assert.rejects(
        () => service.updateStaffDutyStatus('invalid-staff-id', StaffDutyStatus.ON_DUTY),
        /Staff not found/
      );
    });

    it('should update staff workload metrics and recalculate utilization rate', async () => {
      const updated = await service.updateStaffWorkload('staff-001', {
        activeJobs: 2,
        completedToday: 5,
      });

      assert.strictEqual(updated.workload.activeJobs, 2);
      assert.strictEqual(updated.workload.completedToday, 5);
      // capacity is 3 -> utilizationRate = round(2/3 * 100) = 67
      assert.strictEqual(updated.workload.utilizationRate, 67);
    });
  });

  // ==========================================
  // 5. Job Assignment Lifecycle & Safety Invariants
  // ==========================================
  describe('5. Job Assignment Lifecycle & Safety Invariants', () => {
    it('should successfully assign an unassigned job to an available staff member', async () => {
      // job-001 is PENDING, staff-001 is AVAILABLE (0 active jobs, capacity 3)
      const assignedJob = await service.assignJob({
        jobId: 'job-001',
        staffId: 'staff-001',
        assignedBy: 'Điều phối viên A',
        note: 'Đã liên hệ xác nhận giờ hẹn với sinh viên',
      });

      // Verify Job state
      assert.strictEqual(assignedJob.status, CoordinatorJobStatus.ASSIGNED);
      assert.strictEqual(assignedJob.assignedStaffId, 'staff-001');
      assert.strictEqual(assignedJob.assignedStaff?.displayName, 'Nguyễn Văn An');
      assert.strictEqual(assignedJob.notes, 'Đã liên hệ xác nhận giờ hẹn với sinh viên');

      // Verify Staff state
      const staff = await service.getStaffById('staff-001');
      assert.ok(staff);
      assert.strictEqual(staff.workload.activeJobs, 1);
      assert.ok(staff.activeJobIds.includes('job-001'));
      assert.strictEqual(staff.dutyStatus, StaffDutyStatus.ON_DUTY);
    });

    it('should transition staff to BUSY when assignment reaches max capacity', async () => {
      // staff-007 has capacity 2, activeJobs 1 -> assigning job-001 reaches capacity 2
      const assigned = await service.assignJob({
        jobId: 'job-001',
        staffId: 'staff-007',
      });

      assert.strictEqual(assigned.assignedStaffId, 'staff-007');

      const staff = await service.getStaffById('staff-007');
      assert.strictEqual(staff?.workload.activeJobs, 2);
      assert.strictEqual(staff?.dutyStatus, StaffDutyStatus.BUSY);
      assert.strictEqual(staff?.workload.utilizationRate, 100);
    });

    it('should reject assignment when staff is OFF_DUTY or ON_LEAVE', async () => {
      // staff-006 is OFF_DUTY
      await assert.rejects(
        () => service.assignJob({ jobId: 'job-001', staffId: 'staff-006' }),
        /Staff is not available/
      );

      // staff-008 is ON_LEAVE
      await assert.rejects(
        () => service.assignJob({ jobId: 'job-001', staffId: 'staff-008' }),
        /Staff is not available/
      );
    });

    it('should reject assignment when staff has reached max capacity', async () => {
      // staff-004 is BUSY with 2 active jobs out of 2 capacity
      await assert.rejects(
        () => service.assignJob({ jobId: 'job-001', staffId: 'staff-004' }),
        /maximum workload capacity/
      );
    });

    it('should reject assignment for non-existent job or non-existent staff', async () => {
      await assert.rejects(
        () => service.assignJob({ jobId: 'unknown-job', staffId: 'staff-001' }),
        /Job not found/
      );

      await assert.rejects(
        () => service.assignJob({ jobId: 'job-001', staffId: 'unknown-staff' }),
        /Staff not found/
      );
    });

    it('should reject assignment if job is already in COMPLETED status', async () => {
      // job-010 is COMPLETED
      await assert.rejects(
        () => service.assignJob({ jobId: 'job-010', staffId: 'staff-001' }),
        /Cannot assign job in terminal status/
      );
    });

    it('should reassign job from previous staff to new staff and adjust workloads correctly', async () => {
      // job-004 was assigned to staff-007 (activeJobs: 1)
      const prevStaffBefore = await service.getStaffById('staff-007');
      assert.strictEqual(prevStaffBefore?.workload.activeJobs, 1);

      // Reassign to staff-001 (activeJobs: 0)
      const reassigned = await service.assignJob({
        jobId: 'job-004',
        staffId: 'staff-001',
      });

      assert.strictEqual(reassigned.assignedStaffId, 'staff-001');

      // Previous staff workload should decrement
      const prevStaffAfter = await service.getStaffById('staff-007');
      assert.strictEqual(prevStaffAfter?.workload.activeJobs, 0);
      assert.ok(!prevStaffAfter?.activeJobIds.includes('job-004'));

      // New staff workload should increment
      const newStaffAfter = await service.getStaffById('staff-001');
      assert.strictEqual(newStaffAfter?.workload.activeJobs, 1);
      assert.ok(newStaffAfter?.activeJobIds.includes('job-004'));
    });

    it('should unassign a job, restoring PENDING status and decrementing staff workload', async () => {
      // job-003 is assigned to staff-002
      const staffBefore = await service.getStaffById('staff-002');
      const jobsBefore = staffBefore?.workload.activeJobs || 0;

      const unassigned = await service.unassignJob('job-003');
      assert.strictEqual(unassigned.status, CoordinatorJobStatus.PENDING);
      assert.strictEqual(unassigned.assignedStaffId, '');
      assert.strictEqual(unassigned.assignedStaff, undefined);

      const staffAfter = await service.getStaffById('staff-002');
      assert.strictEqual(staffAfter?.workload.activeJobs, jobsBefore - 1);
      assert.ok(!staffAfter?.activeJobIds.includes('job-003'));
    });
  });

  // ==========================================
  // 6. Incident Management Lifecycle
  // ==========================================
  describe('6. Incident Management Lifecycle', () => {
    it('should report an operational incident, update job status to INCIDENT and track staff workload', async () => {
      // Report an incident for job-003 (assigned to staff-002)
      const incident = await service.reportIncident({
        jobId: 'job-003',
        staffId: 'staff-002',
        type: IncidentType.DAMAGE,
        severity: IncidentSeverity.HIGH,
        description: 'Vỡ kính gương soi khi di chuyển lên lầu',
        reportedBy: 'Trần Văn Bình',
      });

      assert.ok(incident.id.startsWith('inc-'));
      assert.strictEqual(incident.status, IncidentStatus.OPEN);
      assert.strictEqual(incident.severity, IncidentSeverity.HIGH);

      // Verify Job status is now INCIDENT
      const job = await service.getJobById('job-003');
      assert.strictEqual(job?.status, CoordinatorJobStatus.INCIDENT);
      assert.ok(job?.incidents?.some((i) => i.id === incident.id));

      // Verify staff incidentCount incremented
      const staff = await service.getStaffById('staff-002');
      assert.ok((staff?.workload.incidentCount || 0) >= 2);
    });

    it('should resolve an operational incident and restore job status when no active incidents remain', async () => {
      // job-008 has active incident inc-001
      const jobBefore = await service.getJobById('job-008');
      assert.strictEqual(jobBefore?.status, CoordinatorJobStatus.INCIDENT);

      const resolved = await service.resolveIncident(
        'inc-001',
        'Đã bồi thường hỗ trợ sinh viên 200.000 VND và khách hàng đã ký biên bản đồng thuận'
      );

      assert.strictEqual(resolved.status, IncidentStatus.RESOLVED);
      assert.ok(resolved.resolvedAt);

      // Verify job status reverts to IN_PROGRESS or ASSIGNED
      const jobAfter = await service.getJobById('job-008');
      assert.notStrictEqual(jobAfter?.status, CoordinatorJobStatus.INCIDENT);
      assert.strictEqual(jobAfter?.status, CoordinatorJobStatus.IN_PROGRESS);
    });

    it('should reject resolving non-existent incident', async () => {
      await assert.rejects(
        () => service.resolveIncident('non-existent-inc', 'Resolution note'),
        /Incident not found/
      );
    });
  });

  // ==========================================
  // 7. Real-time Overview KPI Metrics
  // ==========================================
  describe('7. Real-time Overview KPI Metrics', () => {
    it('should calculate initial real-time metrics accurately matching mock dataset', async () => {
      const metrics = await service.getOverviewMetrics();

      assert.strictEqual(metrics.totalJobs, 12);
      assert.strictEqual(metrics.pendingAssignment, 2); // job-001, job-002
      assert.strictEqual(metrics.assignedCount, 2); // job-003, job-004
      assert.strictEqual(metrics.inProgressCount, 3); // job-005, job-006, job-007
      assert.strictEqual(metrics.incidentCount, 2); // job-008, job-009
      assert.strictEqual(metrics.completedToday, 3); // job-010, job-011, job-012
      assert.strictEqual(metrics.totalStaff, 8);
      assert.strictEqual(metrics.availableStaffCount, 2); // staff-001, staff-005
      assert.strictEqual(metrics.onDutyStaffCount, 4); // staff-002, staff-003, staff-004, staff-007
      assert.strictEqual(metrics.offDutyStaffCount, 2); // staff-006, staff-008
      assert.strictEqual(metrics.activeStaffCount, 4); // staff-002, staff-003, staff-004, staff-007
    });

    it('should dynamically update overview metrics upon job assignment', async () => {
      // Assign job-001 to staff-001
      await service.assignJob({ jobId: 'job-001', staffId: 'staff-001' });

      const metrics = await service.getOverviewMetrics();
      // pending should decrement from 2 to 1
      assert.strictEqual(metrics.pendingAssignment, 1);
      // assigned should increment from 2 to 3
      assert.strictEqual(metrics.assignedCount, 3);
      // active staff should increment from 4 to 5 (staff-001 now has active job)
      assert.strictEqual(metrics.activeStaffCount, 5);
    });

    it('should dynamically update overview metrics upon reporting and resolving incidents', async () => {
      const metricsBefore = await service.getOverviewMetrics();

      // Report new incident for job-001
      const inc = await service.reportIncident({
        jobId: 'job-001',
        type: IncidentType.DELAY,
        severity: IncidentSeverity.LOW,
        description: 'Trễ hẹn',
      });

      const metricsDuring = await service.getOverviewMetrics();
      assert.strictEqual(metricsDuring.incidentCount, metricsBefore.incidentCount + 1);

      // Resolve the incident
      await service.resolveIncident(inc.id, 'Đã xử lý xong');
      const metricsAfter = await service.getOverviewMetrics();
      assert.strictEqual(metricsAfter.incidentCount, metricsBefore.incidentCount);
    });
  });

  // ==========================================
  // 8. State Isolation & Reset
  // ==========================================
  describe('8. State Isolation & Reset', () => {
    it('should restore clean initial state when resetState is invoked', async () => {
      // Mutate state by assigning a job and updating staff
      await service.assignJob({ jobId: 'job-001', staffId: 'staff-001' });
      await service.updateStaffDutyStatus('staff-006', StaffDutyStatus.AVAILABLE);

      const mutatedMetrics = await service.getOverviewMetrics();
      assert.strictEqual(mutatedMetrics.pendingAssignment, 1);

      // Call resetState
      service.resetState();

      // Metrics and data should be completely restored to initial
      const restoredMetrics = await service.getOverviewMetrics();
      assert.strictEqual(restoredMetrics.pendingAssignment, 2);

      const staff006 = await service.getStaffById('staff-006');
      assert.strictEqual(staff006?.dutyStatus, StaffDutyStatus.OFF_DUTY);
    });
  });
});
