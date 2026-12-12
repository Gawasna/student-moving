export type CalcOperator = '+' | '-' | '×' | '÷';

export type EvalResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Evaluates a binary arithmetic operation with divide-by-zero protection
 * and IEEE-754 rounding cleanup.
 */
export function evaluateBinaryOperation(
  left: number,
  operator: CalcOperator,
  right: number
): EvalResult {
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return { ok: false, error: 'Giá trị không hợp lệ' };
  }

  let raw: number;
  switch (operator) {
    case '+':
      raw = left + right;
      break;
    case '-':
      raw = left - right;
      break;
    case '×':
      raw = left * right;
      break;
    case '÷':
      if (right === 0) {
        return { ok: false, error: 'Không thể chia cho 0' };
      }
      raw = left / right;
      break;
  }

  if (!Number.isFinite(raw)) {
    return { ok: false, error: 'Kết quả vượt giới hạn' };
  }

  const normalized = Number(raw.toPrecision(12));
  return { ok: true, value: Object.is(normalized, -0) ? 0 : normalized };
}

/**
 * Formats a numeric value for calculator display with grouping separators.
 */
export function formatCalculatorNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const clean = Object.is(value, -0) ? 0 : Number(value.toPrecision(12));
  const [intPart, decPart] = String(clean).split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Strictly parses a YYYY-MM-DD string into a local Date at 00:00:00.
 */
export function parseIsoDateLocal(iso: string): Date | null {
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Formats a Date into YYYY-MM-DD in local time.
 */
export function formatIsoDateLocal(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUtcDayIndex(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY
  );
}

/**
 * Computes signed calendar day difference (toIso - fromIso).
 */
export function diffDaysBetween(fromIso: string, toIso: string): number | null {
  const fromDate = parseIsoDateLocal(fromIso);
  const toDate = parseIsoDateLocal(toIso);
  if (!fromDate || !toDate) return null;
  return toUtcDayIndex(toDate) - toUtcDayIndex(fromDate);
}

/**
 * Adds or subtracts integer calendar days from a YYYY-MM-DD string.
 */
export function addDaysToIsoDate(baseIso: string, deltaDays: number): string | null {
  if (!Number.isFinite(deltaDays)) return null;
  const base = parseIsoDateLocal(baseIso);
  if (!base) return null;
  const wholeDays = Math.trunc(deltaDays);
  const result = new Date(base.getFullYear(), base.getMonth(), base.getDate() + wholeDays);
  return formatIsoDateLocal(result);
}

const VI_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

/**
 * Formats YYYY-MM-DD into Vietnamese weekday + DD/MM/YYYY.
 */
export function formatVietnameseFullDate(iso: string): string {
  const date = parseIsoDateLocal(iso);
  if (!date) return '';
  const weekday = VI_WEEKDAYS[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${weekday}, ${dd}/${mm}/${yyyy}`;
}

export interface CalendarDayCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

/**
 * Builds a Monday-first 42-cell (6x7) calendar grid for a given year and 0-based month.
 */
export function buildMonthCalendarCells(
  year: number,
  monthIndex: number
): CalendarDayCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      iso: formatIsoDateLocal(cellDate),
      day: cellDate.getDate(),
      inCurrentMonth:
        cellDate.getFullYear() === year && cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

export type CoordinateParseResult =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; error: string };

/**
 * Validates separate latitude and longitude text inputs.
 */
export function validateCoordinateValues(
  latRaw: string,
  lngRaw: string
): CoordinateParseResult {
  const latTrimmed = latRaw.trim();
  const lngTrimmed = lngRaw.trim();
  if (!latTrimmed || !lngTrimmed) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ vĩ độ và kinh độ' };
  }

  const lat = Number(latTrimmed);
  const lng = Number(lngTrimmed);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, error: 'Tọa độ phải là số hợp lệ' };
  }
  if (lat < -90 || lat > 90) {
    return { ok: false, error: 'Vĩ độ (Lat) phải nằm trong [-90, 90]' };
  }
  if (lng < -180 || lng > 180) {
    return { ok: false, error: 'Kinh độ (Lng) phải nằm trong [-180, 180]' };
  }

  return {
    ok: true,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };
}

/**
 * Smartly parses a coordinate pair from common pasted formats:
 * "16.0544, 108.2022", "16.0544 108.2022", "(16.0544; 108.2022)",
 * "@16.0544,108.2022", or "16.0544° N, 108.2022° E".
 */
export function parseCoordinatePair(input: string): CoordinateParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Chưa có tọa độ để phân tích' };
  }

  const cardinalMatches = Array.from(
    trimmed.matchAll(/([+-]?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?/gi)
  );
  const tokens = cardinalMatches.filter((m) => m[1] !== undefined);
  if (tokens.length !== 2) {
    return {
      ok: false,
      error: 'Nhập đúng định dạng "lat, lng" (ví dụ: 16.054400, 108.202200)',
    };
  }

  const applySign = (rawNum: string, dir?: string): string => {
    const upper = dir?.toUpperCase();
    const num = Number(rawNum);
    if (!Number.isFinite(num)) return rawNum;
    if (upper === 'S' || upper === 'W') return String(-Math.abs(num));
    if (upper === 'N' || upper === 'E') return String(Math.abs(num));
    return rawNum;
  };

  return validateCoordinateValues(
    applySign(tokens[0][1], tokens[0][2]),
    applySign(tokens[1][1], tokens[1][2])
  );
}

/**
 * Formats coordinates consistently to 6 decimal places.
 */
export function formatCoordinatePair(
  latitude: number,
  longitude: number,
  decimals = 6
): string {
  return `${latitude.toFixed(decimals)}, ${longitude.toFixed(decimals)}`;
}

export type UtilityToolId = 'calculator' | 'calendar' | 'map';

export const DEFAULT_UTILITY_TOOL_ORDER: readonly UtilityToolId[] = [
  'calculator',
  'calendar',
  'map',
];

export type UtilityUsageCounts = Record<UtilityToolId, number>;

const DRAWER_OPEN_STORAGE_KEY = 'coordinator_utility_drawer_open_v1';
const UTILITY_USAGE_STORAGE_KEY = 'coordinator_utility_usage_v1';
const UTILITY_COLLAPSED_STORAGE_KEY = 'coordinator_utility_collapsed_v1';

/**
 * Sorts utility tool IDs by descending usage frequency, preserving default order on ties.
 */
export function sortToolsByUsage(
  counts: Partial<UtilityUsageCounts>
): UtilityToolId[] {
  return [...DEFAULT_UTILITY_TOOL_ORDER].sort((a, b) => {
    const countA = typeof counts[a] === 'number' && counts[a]! > 0 ? counts[a]! : 0;
    const countB = typeof counts[b] === 'number' && counts[b]! > 0 ? counts[b]! : 0;
    if (countB !== countA) return countB - countA;
    return (
      DEFAULT_UTILITY_TOOL_ORDER.indexOf(a) -
      DEFAULT_UTILITY_TOOL_ORDER.indexOf(b)
    );
  });
}

export function loadUtilityDrawerOpenState(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DRAWER_OPEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveUtilityDrawerOpenState(isOpen: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAWER_OPEN_STORAGE_KEY, isOpen ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadUtilityUsageCounts(): UtilityUsageCounts {
  const fallback: UtilityUsageCounts = { calculator: 0, calendar: 0, map: 0 };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(UTILITY_USAGE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UtilityUsageCounts>;
    return {
      calculator: typeof parsed.calculator === 'number' ? parsed.calculator : 0,
      calendar: typeof parsed.calendar === 'number' ? parsed.calendar : 0,
      map: typeof parsed.map === 'number' ? parsed.map : 0,
    };
  } catch {
    return fallback;
  }
}

export function incrementUtilityUsageCount(
  toolId: UtilityToolId
): UtilityUsageCounts {
  const current = loadUtilityUsageCounts();
  const next: UtilityUsageCounts = {
    ...current,
    [toolId]: current[toolId] + 1,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(UTILITY_USAGE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return next;
}

export function loadCollapsedTools(): Record<UtilityToolId, boolean> {
  const fallback: Record<UtilityToolId, boolean> = {
    calculator: false,
    calendar: false,
    map: false,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(UTILITY_COLLAPSED_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<UtilityToolId, boolean>>;
    return {
      calculator: Boolean(parsed.calculator),
      calendar: Boolean(parsed.calendar),
      map: Boolean(parsed.map),
    };
  } catch {
    return fallback;
  }
}

export function saveCollapsedTools(
  state: Record<UtilityToolId, boolean>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      UTILITY_COLLAPSED_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Builds an official Google Maps URLs universal directions link (`api=1`)
 * for external user-initiated navigation without an API key.
 */
export function buildGoogleMapsDirectionsUrl(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number }
): string {
  const params = new URLSearchParams({
    api: '1',
    origin: `${origin.latitude},${origin.longitude}`,
    destination: `${destination.latitude},${destination.longitude}`,
    travelmode: 'driving',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
