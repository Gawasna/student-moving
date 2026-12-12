import { DEFAULT_PRICING_CONFIG } from '../pricing.js';
import type { EconomyConfig } from './economy.types.js';

export const DEFAULT_ECONOMY_VERSION = '2026.12.v1';

/**
 * Baseline Da Nang student-moving economy config calibrated to avoid
 * psychological price shock (~500k–650k standard rooms) while protecting
 * driver/helper unit economics on long or high-friction jobs.
 */
export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = {
  version: DEFAULT_ECONOMY_VERSION,
  depot: DEFAULT_PRICING_CONFIG.depot,
  depotLabel: DEFAULT_PRICING_CONFIG.depotLabel,
  freePickupRadiusKm: 4,
  deadheadRatePerKmVnd: 6000,
  maxDeadheadCapVnd: 50000,
  freeReturnRadiusKm: 10,
  returnDeadheadRatePerKmVnd: 6000,
  maxReturnDeadheadCapVnd: 60000,
  vehicles: {
    MINI_TRUCK_350: {
      label: 'Xe ba gác / Bán tải nhỏ (350kg)',
      baseFeeVnd: 105000,
      includedTransitKm: 3,
      toleranceKm: 0.1,
      transitTiers: [
        { upToKm: 10, ratePerKmVnd: 10000 },
        { upToKm: null, ratePerKmVnd: 8000 },
      ],
      laborRatePerHelperVnd: 100000,
    },
    VAN_500: {
      label: 'Xe tải Van 500kg',
      baseFeeVnd: 125000,
      includedTransitKm: 3,
      toleranceKm: 0.1,
      transitTiers: [
        { upToKm: 10, ratePerKmVnd: 12000 },
        { upToKm: null, ratePerKmVnd: 9000 },
      ],
      laborRatePerHelperVnd: 120000,
    },
    TRUCK_1000: {
      label: 'Xe tải nhỏ 1 – 1.25 tấn',
      baseFeeVnd: 180000,
      includedTransitKm: 3,
      toleranceKm: 0.1,
      transitTiers: [
        { upToKm: 10, ratePerKmVnd: 14000 },
        { upToKm: null, ratePerKmVnd: 10000 },
      ],
      laborRatePerHelperVnd: 140000,
    },
  },
  bulkyItemRatesVnd: {
    REFRIGERATOR: 30000,
    WASHING_MACHINE: 30000,
    MATTRESS: 25000,
    WARDROBE: 35000,
    MOTORBIKE: 50000,
    OTHER_HEAVY: 30000,
  },
  friction: {
    stairRatePerFloorVnd: 25000,
    elevatorFlatFeeVnd: 0,
    freeAlleyMeters: 20,
    alleyStepMeters: 20,
    alleyStepFeeVnd: 30000,
  },
};
