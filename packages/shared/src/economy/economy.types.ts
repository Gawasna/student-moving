import type { GeoPoint } from '../pricing.js';

export type EconomyVehicleTier = 'MINI_TRUCK_350' | 'VAN_500' | 'TRUCK_1000';

export type EconomyCostCategory =
  | 'TRANSPORT'
  | 'LABOR'
  | 'BULKY_ITEM'
  | 'FRICTION'
  | 'OTHER';

export type EconomyBulkyItemType =
  | 'REFRIGERATOR'
  | 'WASHING_MACHINE'
  | 'MATTRESS'
  | 'WARDROBE'
  | 'MOTORBIKE'
  | 'OTHER_HEAVY';

export interface EconomyBulkyItemInput {
  type: EconomyBulkyItemType;
  quantity: number;
}

export interface EconomyLocationAccess {
  /** Number of stair floors above ground (0 = ground floor). */
  stairFloors: number;
  /** Whether a freight-capable elevator is available. */
  hasElevator: boolean;
  /** Walking distance from vehicle parking spot to door in meters. */
  alleyDistanceMeters: number;
}

export interface EconomyDistanceTier {
  /** Inclusive upper bound of total trip km (null = unbounded). */
  upToKm: number | null;
  ratePerKmVnd: number;
}

export interface EconomyVehiclePricingRule {
  label: string;
  baseFeeVnd: number;
  includedTransitKm: number;
  /** Small distance tolerance beyond includedTransitKm before charging per-km. */
  toleranceKm: number;
  transitTiers: EconomyDistanceTier[];
  laborRatePerHelperVnd: number;
}

export interface EconomyFrictionConfig {
  stairRatePerFloorVnd: number;
  elevatorFlatFeeVnd: number;
  freeAlleyMeters: number;
  alleyStepMeters: number;
  alleyStepFeeVnd: number;
}

export interface EconomyConfig {
  version: string;
  depot: GeoPoint;
  depotLabel: string;
  freePickupRadiusKm: number;
  deadheadRatePerKmVnd: number;
  maxDeadheadCapVnd: number;
  freeReturnRadiusKm: number;
  returnDeadheadRatePerKmVnd: number;
  maxReturnDeadheadCapVnd: number;
  vehicles: Record<EconomyVehicleTier, EconomyVehiclePricingRule>;
  bulkyItemRatesVnd: Record<EconomyBulkyItemType, number>;
  friction: EconomyFrictionConfig;
}

export interface EconomyQuoteInput {
  vehicleTier: EconomyVehicleTier;
  pickup: GeoPoint;
  dropoff: GeoPoint;
  /** Actual road distance from Depot to Pickup (km). Falls back to air distance if omitted. */
  approachRouteKm?: number | null;
  /** Actual road distance from Pickup to Dropoff (km). */
  transitRouteKm: number;
  /** Actual road distance from Dropoff back to Depot (km). Falls back to air distance if omitted. */
  returnRouteKm?: number | null;
  /** Number of moving helpers requested (0 = self-load). */
  laborHelperCount?: number;
  bulkyItems?: EconomyBulkyItemInput[];
  pickupAccess?: Partial<EconomyLocationAccess> | null;
  dropoffAccess?: Partial<EconomyLocationAccess> | null;
  /** True when quote is computed only from must-have fields before full consultation. */
  isPreliminary?: boolean;
}

export interface EconomyQuoteLineItem {
  code: string;
  category: EconomyCostCategory;
  label: string;
  amountVnd: number;
  meta?: Record<string, number | string | boolean>;
}

export interface EconomyDistanceMetrics {
  approachAirKm: number;
  approachRoadKm: number;
  approachBillableKm: number;
  isWithinFreePickupRadius: boolean;
  transitRoadKm: number;
  returnAirKm: number;
  returnRoadKm: number;
  returnBillableKm: number;
  isWithinFreeReturnRadius: boolean;
}

export interface EconomyQuoteBreakdown {
  pricingVersion: string;
  isPreliminary: boolean;
  vehicleTier: EconomyVehicleTier;
  distance: EconomyDistanceMetrics;
  subtotals: {
    transportVnd: number;
    laborVnd: number;
    bulkyItemsVnd: number;
    frictionVnd: number;
  };
  baseTotalVnd: number;
  lineItems: EconomyQuoteLineItem[];
  notes: string[];
}

export type AdjustmentReporter = 'STAFF' | 'CUSTOMER' | 'COORDINATOR';

export interface PriceAdjustmentItem {
  id: string;
  category: EconomyCostCategory;
  /** Positive for surcharge, negative for deduction/waiver. */
  amountVnd: number;
  reason: string;
  reportedBy: AdjustmentReporter;
  createdByStaffId: string;
  createdAt: string;
}

export interface EconomySettlementSummary {
  pricingVersion: string;
  lockedBaseTotalVnd: number;
  adjustmentTotalVnd: number;
  finalTotalVnd: number;
  adjustments: PriceAdjustmentItem[];
  categoryTotals: Record<EconomyCostCategory, number>;
}
