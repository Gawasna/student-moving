/**
 * Default SLA and ETA thresholds for pickup arrival monitoring.
 */
export const SLA_AT_RISK_BEFORE_MINUTES = 15;
export const SLA_DELAYED_AFTER_MINUTES = 15;
export const ETA_GPS_RECALC_MIN_INTERVAL_MS = 60_000;

export const STAFF_DELAY_REASONS = [
  'Kẹt xe / ùn tắc giao thông',
  'Đơn trước kéo dài thời gian',
  'Sự cố phương tiện',
  'Thời tiết xấu / ngập nước',
  'Lý do khác',
] as const;
