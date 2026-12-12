import { haversineDistanceKm, roundDistanceKm } from '../pricing.js';
import { DEFAULT_ECONOMY_CONFIG } from './economy.config.js';
import type {
  EconomyBulkyItemInput,
  EconomyConfig,
  EconomyCostCategory,
  EconomyDistanceTier,
  EconomyFrictionConfig,
  EconomyLocationAccess,
  EconomyQuoteBreakdown,
  EconomyQuoteInput,
  EconomyQuoteLineItem,
  EconomySettlementSummary,
  EconomyVehicleTier,
  PriceAdjustmentItem,
} from './economy.types.js';

interface DeadheadCalculation {
  billableKm: number;
  feeVnd: number;
  isWithinFreeRadius: boolean;
  isCapped: boolean;
}

/**
 * Shared deadhead calculator for both Depot -> Pickup (approach) and
 * Dropoff -> Depot (return) legs: charges only excess beyond freeRadiusKm,
 * capped at maxCapVnd.
 */
function calculateDeadheadFee(
  roadKm: number,
  freeRadiusKm: number,
  ratePerKmVnd: number,
  maxCapVnd: number
): DeadheadCalculation {
  const normalizedKm = roundDistanceKm(Math.max(0, roadKm));
  const billableKm = roundDistanceKm(Math.max(0, normalizedKm - freeRadiusKm));
  if (billableKm <= 0) {
    return {
      billableKm: 0,
      feeVnd: 0,
      isWithinFreeRadius: true,
      isCapped: false,
    };
  }
  const rawFee = Math.round(billableKm * ratePerKmVnd);
  const feeVnd = Math.min(rawFee, maxCapVnd);
  return {
    billableKm,
    feeVnd,
    isWithinFreeRadius: false,
    isCapped: rawFee > maxCapVnd,
  };
}

/**
 * Computes progressive/tapered transit fee for distance beyond includedTransitKm.
 */
export function calculateTieredTransitFee(
  transitRoadKm: number,
  includedTransitKm: number,
  toleranceKm: number,
  tiers: EconomyDistanceTier[]
): number {
  const normalizedKm = roundDistanceKm(Math.max(0, transitRoadKm));
  if (normalizedKm <= includedTransitKm + toleranceKm) {
    return 0;
  }

  let cursor = includedTransitKm;
  let totalFee = 0;

  for (const tier of tiers) {
    if (cursor >= normalizedKm) break;
    const upperBound = tier.upToKm == null ? normalizedKm : Math.min(normalizedKm, tier.upToKm);
    if (upperBound > cursor) {
      const segmentKm = upperBound - cursor;
      totalFee += Math.round(segmentKm * tier.ratePerKmVnd);
      cursor = upperBound;
    }
  }

  return totalFee;
}

function normalizeAccess(access?: Partial<EconomyLocationAccess> | null): EconomyLocationAccess {
  return {
    stairFloors: Math.max(0, Math.floor(access?.stairFloors ?? 0)),
    hasElevator: Boolean(access?.hasElevator ?? false),
    alleyDistanceMeters: Math.max(0, Math.round(access?.alleyDistanceMeters ?? 0)),
  };
}

function calculateEndpointFriction(
  endpointLabel: string,
  codePrefix: string,
  access: EconomyLocationAccess,
  friction: EconomyFrictionConfig
): EconomyQuoteLineItem[] {
  const items: EconomyQuoteLineItem[] = [];

  if (access.stairFloors > 0) {
    if (access.hasElevator) {
      if (friction.elevatorFlatFeeVnd > 0) {
        items.push({
          code: `${codePrefix}_ELEVATOR`,
          category: 'FRICTION',
          label: `Phụ phí thang máy (${endpointLabel})`,
          amountVnd: friction.elevatorFlatFeeVnd,
          meta: { floors: access.stairFloors, hasElevator: true },
        });
      }
    } else {
      const stairFee = access.stairFloors * friction.stairRatePerFloorVnd;
      if (stairFee > 0) {
        items.push({
          code: `${codePrefix}_STAIRS`,
          category: 'FRICTION',
          label: `Phí leo thang bộ ${access.stairFloors} tầng (${endpointLabel})`,
          amountVnd: stairFee,
          meta: { floors: access.stairFloors, ratePerFloor: friction.stairRatePerFloorVnd },
        });
      }
    }
  }

  const excessAlleyMeters = Math.max(0, access.alleyDistanceMeters - friction.freeAlleyMeters);
  if (excessAlleyMeters > 0 && friction.alleyStepMeters > 0) {
    const blocks = Math.ceil(excessAlleyMeters / friction.alleyStepMeters);
    const alleyFee = blocks * friction.alleyStepFeeVnd;
    if (alleyFee > 0) {
      items.push({
        code: `${codePrefix}_ALLEY`,
        category: 'FRICTION',
        label: `Phí hẻm sâu ${access.alleyDistanceMeters}m (${endpointLabel})`,
        amountVnd: alleyFee,
        meta: {
          alleyDistanceMeters: access.alleyDistanceMeters,
          excessMeters: excessAlleyMeters,
          blocks,
        },
      });
    }
  }

  return items;
}

const BULKY_ITEM_LABELS: Record<EconomyBulkyItemInput['type'], string> = {
  REFRIGERATOR: 'Tủ lạnh',
  WASHING_MACHINE: 'Máy giặt',
  MATTRESS: 'Nệm lớn',
  WARDROBE: 'Tủ quần áo / Kệ lớn',
  MOTORBIKE: 'Xe máy',
  OTHER_HEAVY: 'Đồ nặng / cồng kềnh khác',
};

/**
 * Pure Core Economy calculation engine.
 * Supports both preliminary quotes (must-have fields only) and full quotes
 * prior to locking the base total at Booking CONFIRMED.
 */
export function calculateEconomyQuote(
  input: EconomyQuoteInput,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): EconomyQuoteBreakdown {
  const vehicleRule = config.vehicles[input.vehicleTier];
  const lineItems: EconomyQuoteLineItem[] = [];
  const notes: string[] = [];

  const approachAirKm = haversineDistanceKm(config.depot, input.pickup);
  const returnAirKm = haversineDistanceKm(input.dropoff, config.depot);

  const approachRoadKm = roundDistanceKm(
    Math.max(0, input.approachRouteKm ?? approachAirKm)
  );
  const transitRoadKm = roundDistanceKm(Math.max(0, input.transitRouteKm));
  const returnRoadKm = roundDistanceKm(
    Math.max(0, input.returnRouteKm ?? returnAirKm)
  );

  // Layer 1: Base opening fee (includes includedTransitKm)
  lineItems.push({
    code: 'BASE_FEE',
    category: 'TRANSPORT',
    label: `Giá mở cửa ${vehicleRule.label} (gồm ${vehicleRule.includedTransitKm} km đầu)`,
    amountVnd: vehicleRule.baseFeeVnd,
    meta: { includedKm: vehicleRule.includedTransitKm },
  });

  // Layer 2a: Depot -> Pickup deadhead fee (excess only, capped)
  const approach = calculateDeadheadFee(
    approachRoadKm,
    config.freePickupRadiusKm,
    config.deadheadRatePerKmVnd,
    config.maxDeadheadCapVnd
  );
  if (approach.feeVnd > 0) {
    lineItems.push({
      code: 'APPROACH_DEADHEAD',
      category: 'TRANSPORT',
      label: approach.isCapped
        ? `Phí điều xe vượt ${config.freePickupRadiusKm} km (đã áp trần tối đa)`
        : `Phí điều xe vượt bán kính ${config.freePickupRadiusKm} km (${approach.billableKm} km)`,
      amountVnd: approach.feeVnd,
      meta: { billableKm: approach.billableKm, isCapped: approach.isCapped },
    });
  }

  // Layer 2b: Pickup -> Dropoff tiered transit fee
  const transitFee = calculateTieredTransitFee(
    transitRoadKm,
    vehicleRule.includedTransitKm,
    vehicleRule.toleranceKm,
    vehicleRule.transitTiers
  );
  if (transitFee > 0) {
    const billableTransitKm = roundDistanceKm(
      Math.max(0, transitRoadKm - vehicleRule.includedTransitKm)
    );
    lineItems.push({
      code: 'TRANSIT_DISTANCE',
      category: 'TRANSPORT',
      label: `Cước vận chuyển bậc thang (${billableTransitKm} km vượt mở cửa)`,
      amountVnd: transitFee,
      meta: { transitRoadKm, billableTransitKm },
    });
  }

  // Layer 2c: Dropoff -> Depot return deadhead fee (excess only, capped)
  const returnDeadhead = calculateDeadheadFee(
    returnRoadKm,
    config.freeReturnRadiusKm,
    config.returnDeadheadRatePerKmVnd,
    config.maxReturnDeadheadCapVnd
  );
  if (returnDeadhead.feeVnd > 0) {
    lineItems.push({
      code: 'RETURN_DEADHEAD',
      category: 'TRANSPORT',
      label: returnDeadhead.isCapped
        ? `Phí quay đầu vùng xa > ${config.freeReturnRadiusKm} km (đã áp trần tối đa)`
        : `Phí quay đầu vùng xa > ${config.freeReturnRadiusKm} km (${returnDeadhead.billableKm} km)`,
      amountVnd: returnDeadhead.feeVnd,
      meta: { billableKm: returnDeadhead.billableKm, isCapped: returnDeadhead.isCapped },
    });
  }

  // Layer 3a: Labor helpers
  const helperCount = Math.max(0, Math.floor(input.laborHelperCount ?? 0));
  if (helperCount > 0) {
    const laborFee = helperCount * vehicleRule.laborRatePerHelperVnd;
    lineItems.push({
      code: 'LABOR_HELPERS',
      category: 'LABOR',
      label: `Nhân công bốc xếp (${helperCount} người)`,
      amountVnd: laborFee,
      meta: { helperCount, unitRateVnd: vehicleRule.laborRatePerHelperVnd },
    });
  }

  // Layer 3b: Bulky items
  for (const item of input.bulkyItems ?? []) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (qty <= 0) continue;
    const unitRate = config.bulkyItemRatesVnd[item.type] ?? 0;
    const amountVnd = qty * unitRate;
    if (amountVnd > 0) {
      lineItems.push({
        code: `BULKY_${item.type}`,
        category: 'BULKY_ITEM',
        label: `Phụ phí ${BULKY_ITEM_LABELS[item.type]} (x${qty})`,
        amountVnd,
        meta: { type: item.type, quantity: qty, unitRateVnd: unitRate },
      });
    }
  }

  // Layer 4: Terrain friction (stairs & alley)
  const pickupAccess = normalizeAccess(input.pickupAccess);
  const dropoffAccess = normalizeAccess(input.dropoffAccess);
  lineItems.push(
    ...calculateEndpointFriction('Điểm đi', 'PICKUP', pickupAccess, config.friction),
    ...calculateEndpointFriction('Điểm đến', 'DROPOFF', dropoffAccess, config.friction)
  );

  const subtotals = {
    transportVnd: 0,
    laborVnd: 0,
    bulkyItemsVnd: 0,
    frictionVnd: 0,
  };

  for (const item of lineItems) {
    if (item.category === 'TRANSPORT') subtotals.transportVnd += item.amountVnd;
    else if (item.category === 'LABOR') subtotals.laborVnd += item.amountVnd;
    else if (item.category === 'BULKY_ITEM') subtotals.bulkyItemsVnd += item.amountVnd;
    else if (item.category === 'FRICTION') subtotals.frictionVnd += item.amountVnd;
  }

  const baseTotalVnd =
    subtotals.transportVnd +
    subtotals.laborVnd +
    subtotals.bulkyItemsVnd +
    subtotals.frictionVnd;

  const isPreliminary = Boolean(input.isPreliminary);
  if (isPreliminary) {
    notes.push(
      'Giá tạm tính từ thông tin cơ bản; Coordinator sẽ xác nhận thêm địa hình (lầu/hẻm), đồ nặng và bốc xếp trước khi khóa đơn.'
    );
  }
  if (input.approachRouteKm == null) {
    notes.push('Quãng đường điều xe đang ước tính theo đường chim bay từ Depot.');
  }

  return {
    pricingVersion: config.version,
    isPreliminary,
    vehicleTier: input.vehicleTier,
    distance: {
      approachAirKm,
      approachRoadKm,
      approachBillableKm: approach.billableKm,
      isWithinFreePickupRadius: approach.isWithinFreeRadius,
      transitRoadKm,
      returnAirKm,
      returnRoadKm,
      returnBillableKm: returnDeadhead.billableKm,
      isWithinFreeReturnRadius: returnDeadhead.isWithinFreeRadius,
    },
    subtotals,
    baseTotalVnd,
    lineItems,
    notes,
  };
}

/**
 * Reconciles the locked CONFIRMED quote with Coordinator's post-confirmation
 * adjustment ledger to produce the final settlement total and category totals
 * (ready for future Payment & Payout modules).
 */
export function calculateEconomySettlement(
  lockedBreakdown: Pick<EconomyQuoteBreakdown, 'pricingVersion' | 'subtotals' | 'baseTotalVnd'>,
  adjustments: PriceAdjustmentItem[]
): EconomySettlementSummary {
  const categoryTotals: Record<EconomyCostCategory, number> = {
    TRANSPORT: lockedBreakdown.subtotals.transportVnd,
    LABOR: lockedBreakdown.subtotals.laborVnd,
    BULKY_ITEM: lockedBreakdown.subtotals.bulkyItemsVnd,
    FRICTION: lockedBreakdown.subtotals.frictionVnd,
    OTHER: 0,
  };

  let adjustmentTotalVnd = 0;
  for (const adj of adjustments) {
    const rounded = Math.round(adj.amountVnd);
    adjustmentTotalVnd += rounded;
    categoryTotals[adj.category] += rounded;
  }

  const finalTotalVnd = Math.max(0, lockedBreakdown.baseTotalVnd + adjustmentTotalVnd);

  return {
    pricingVersion: lockedBreakdown.pricingVersion,
    lockedBaseTotalVnd: lockedBreakdown.baseTotalVnd,
    adjustmentTotalVnd,
    finalTotalVnd,
    adjustments: [...adjustments],
    categoryTotals,
  };
}

/**
 * Helper mapping estimated volume (m3) from legacy/basic booking input
 * to a recommended EconomyVehicleTier.
 */
export function recommendVehicleTierByVolume(volumeM3: number): EconomyVehicleTier {
  if (!Number.isFinite(volumeM3) || volumeM3 <= 2.5) {
    return 'MINI_TRUCK_350';
  }
  if (volumeM3 <= 6.0) {
    return 'VAN_500';
  }
  return 'TRUCK_1000';
}
