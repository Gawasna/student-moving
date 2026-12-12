import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaffDutyStatus } from '@student-moving/shared';
import {
  isCheckedInDutyStatus,
  shouldShowCheckinGate,
} from '../src/routes/staff/workspace/useStaffAttendance';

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

const { StaffCheckinGate } = await import('../src/routes/staff/workspace/StaffCheckinGate');

describe('Staff Check-in Gate & Online Duty Policy', () => {
  it('shows gate on /staff only when staff dutyStatus is OFF_DUTY or ON_LEAVE', () => {
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: true, dutyStatus: StaffDutyStatus.OFF_DUTY }),
      true
    );
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: true, dutyStatus: StaffDutyStatus.ON_LEAVE }),
      true
    );
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: true, dutyStatus: StaffDutyStatus.AVAILABLE }),
      false
    );
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: true, dutyStatus: StaffDutyStatus.ON_DUTY }),
      false
    );
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: true, dutyStatus: StaffDutyStatus.BUSY }),
      false
    );
    assert.equal(
      shouldShowCheckinGate({ isStaffFieldRoute: false, dutyStatus: StaffDutyStatus.OFF_DUTY }),
      false
    );

    assert.equal(isCheckedInDutyStatus(StaffDutyStatus.AVAILABLE), true);
    assert.equal(isCheckedInDutyStatus(StaffDutyStatus.OFF_DUTY), false);
  });

  it('renders StaffCheckinGate with disabled CTA and offline warning when offline, and logout escape hatch', () => {
    const htmlOffline = renderToStaticMarkup(
      React.createElement(StaffCheckinGate, {
        staffName: 'Lê Văn Cường',
        isOnline: false,
        isLoading: false,
        isSubmitting: false,
        error: null,
        onClearError: () => {},
        onCheckIn: async () => true,
        onLogout: () => {},
      })
    );

    assert.ok(htmlOffline.includes('data-testid="staff-checkin-gate"'));
    assert.ok(htmlOffline.includes('Cần kết nối mạng để chấm công'));
    assert.ok(htmlOffline.includes('Đăng xuất'));
    assert.ok(htmlOffline.includes('disabled'));

    const htmlOnline = renderToStaticMarkup(
      React.createElement(StaffCheckinGate, {
        staffName: 'Lê Văn Cường',
        isOnline: true,
        isLoading: false,
        isSubmitting: false,
        error: null,
        onClearError: () => {},
        onCheckIn: async () => true,
        onLogout: () => {},
      })
    );

    assert.ok(htmlOnline.includes('Check-in vào ca (Sẵn sàng)'));
    assert.ok(!htmlOnline.includes('Cần kết nối mạng để chấm công'));
  });
});
