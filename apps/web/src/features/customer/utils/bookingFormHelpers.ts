import { isLikelyOutsideDaNangAddress } from '@student-moving/shared';

export const MIN_LEAD_TIME_MS = 2 * 60 * 60 * 1000;
export const LEAD_TIME_GRACE_MS = 60 * 1000;

const SERVER_BOOKING_FIELD_MAP: Record<string, string> = {
  pickupAddress: 'pickupStreet',
  dropoffAddress: 'dropoffStreet',
  estimatedVolume: 'volume',
};

/**
 * Map server validation error field names to client booking form field keys.
 */
export function mapServerBookingErrorField(field: string): string {
  return SERVER_BOOKING_FIELD_MAP[field] ?? field;
}

export interface BookingFormValidationInput {
  phone: string;
  pickupStreet: string;
  dropoffStreet: string;
  volume: string;
  preferredTime: string;
  nowMs?: number;
}

/**
 * Validate that preferredTime is valid and at least 2 hours in advance.
 */
export function isLeadTimeValid(dateInput: string | Date, nowMs: number = Date.now()): boolean {
  if (!dateInput) return false;
  const selected = new Date(dateInput).getTime();
  if (Number.isNaN(selected)) return false;
  const minAllowed = nowMs + MIN_LEAD_TIME_MS - LEAD_TIME_GRACE_MS;
  return selected >= minAllowed;
}

/**
 * Format street address with standardized accessibility suffix (FR-01.3).
 */
export function formatAccessAddress(
  street: string,
  floor: string,
  elevator: 'yes' | 'no',
  alley: 'truck' | 'walk',
): string {
  const floorLabel = floor.trim() || 'trệt';
  const elevatorLabel = elevator === 'yes' ? 'Thang máy' : 'Thang bộ';
  const alleyLabel = alley === 'truck' ? 'Xe tải vào được' : 'Hẻm sâu đi bộ > 50m';
  return `${street.trim()} (Tầng ${floorLabel}, ${elevatorLabel}, ${alleyLabel})`;
}

/**
 * Validate customer booking form fields and return field-keyed error messages.
 */
export function validateBookingFormInput(
  input: BookingFormValidationInput,
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.phone || !/^[0-9+]{9,15}$/.test(input.phone.trim())) {
    errors.phone = 'Số điện thoại phải từ 9 đến 15 chữ số';
  }

  if (!input.pickupStreet.trim()) {
    errors.pickupStreet = 'Vui lòng nhập địa chỉ lấy đồ';
  } else if (isLikelyOutsideDaNangAddress(input.pickupStreet)) {
    errors.pickupStreet = 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.';
  }

  if (!input.dropoffStreet.trim()) {
    errors.dropoffStreet = 'Vui lòng nhập địa chỉ giao đồ';
  } else if (isLikelyOutsideDaNangAddress(input.dropoffStreet)) {
    errors.dropoffStreet = 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.';
  }

  const volNum = parseFloat(input.volume);
  if (Number.isNaN(volNum) || volNum <= 0) {
    errors.volume = 'Thể tích phải lớn hơn 0 m³';
  } else if (volNum > 50) {
    errors.volume = 'Thể tích không được vượt quá 50 m³';
  }

  if (!input.preferredTime) {
    errors.preferredTime = 'Vui lòng chọn thời gian đón';
  } else if (!isLeadTimeValid(input.preferredTime, input.nowMs)) {
    errors.preferredTime = 'Thời gian hẹn phải trước thời điểm hiện tại tối thiểu 2 giờ';
  }

  return errors;
}
