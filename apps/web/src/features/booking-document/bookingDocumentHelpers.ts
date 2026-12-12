import type {
  EconomyBulkyItemInput,
  EconomyBulkyItemType,
  EconomyLocationAccess,
  EconomyVehicleTier,
} from '@student-moving/shared';

export interface VehicleTierOption {
  tier: EconomyVehicleTier;
  label: string;
  capacityHint: string;
  packageId: string;
  defaultVolume: number;
}

export const VEHICLE_TIER_OPTIONS: VehicleTierOption[] = [
  {
    tier: 'MINI_TRUCK_350',
    label: 'Xe ba gác / Bán tải nhỏ (350kg)',
    capacityHint: 'Phù hợp phòng KTX, ít đồ (~1.8 m³)',
    packageId: 'student-mini',
    defaultVolume: 1.8,
  },
  {
    tier: 'VAN_500',
    label: 'Xe tải Van 500kg (Không cấm giờ)',
    capacityHint: 'Phù hợp phòng trọ đơn (~3.5 m³)',
    packageId: 'standard-room',
    defaultVolume: 3.5,
  },
  {
    tier: 'TRUCK_1000',
    label: 'Xe tải thùng 1 tấn',
    capacityHint: 'Phù hợp phòng ghép 2-3 người (~7.5 m³)',
    packageId: 'shared-apartment',
    defaultVolume: 7.5,
  },
];

export interface BulkyItemOption {
  type: EconomyBulkyItemType;
  label: string;
}

export const BULKY_ITEM_OPTIONS: BulkyItemOption[] = [
  { type: 'REFRIGERATOR', label: 'Tủ lạnh' },
  { type: 'WASHING_MACHINE', label: 'Máy giặt' },
  { type: 'MATTRESS', label: 'Nệm lớn / Đệm dày' },
  { type: 'WARDROBE', label: 'Tủ quần áo' },
  { type: 'MOTORBIKE', label: 'Xe máy' },
  { type: 'OTHER_HEAVY', label: 'Đồ nặng khác' },
];

export function toDatetimeLocalValue(isoOrDate?: string | Date | null): string {
  const d = isoOrDate ? new Date(isoOrDate) : new Date(Date.now() + 3 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date(Date.now() + 3 * 60 * 60 * 1000);
    return toDatetimeLocalValue(fallback);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function normalizeAccessPayload(
  stairFloorsStr: string,
  hasElevator: boolean,
  alleyMetersStr: string,
): Partial<EconomyLocationAccess> | null {
  const hasFloors = stairFloorsStr.trim() !== '';
  const hasAlley = alleyMetersStr.trim() !== '';
  if (!hasFloors && !hasAlley && !hasElevator) {
    return null;
  }
  const stairFloors = Math.max(0, Math.floor(Number(stairFloorsStr) || 0));
  const alleyDistanceMeters = Math.max(0, Math.round(Number(alleyMetersStr) || 0));
  return {
    stairFloors,
    hasElevator,
    alleyDistanceMeters,
  };
}

export function getBulkyItemQuantity(
  items: EconomyBulkyItemInput[],
  type: EconomyBulkyItemType,
): number {
  return items.find((i) => i.type === type)?.quantity ?? 0;
}

export function updateBulkyItemQuantity(
  items: EconomyBulkyItemInput[],
  type: EconomyBulkyItemType,
  delta: number,
): EconomyBulkyItemInput[] {
  const current = getBulkyItemQuantity(items, type);
  const next = Math.max(0, Math.min(10, current + delta));
  const filtered = items.filter((i) => i.type !== type);
  if (next === 0) return filtered;
  return [...filtered, { type, quantity: next }];
}
