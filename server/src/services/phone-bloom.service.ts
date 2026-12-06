import {
  BloomFilter,
  createPhoneBloomFilter,
  normalizeVietnamesePhone,
} from '@student-moving/shared';
import { prisma } from '../db/prisma';

export type PhoneCheckSource = 'bloom_negative' | 'db_verified' | 'db_fallback';

export interface PhoneAvailabilityResult {
  phone: string;
  registered: boolean;
  available: boolean;
  source: PhoneCheckSource;
}

export interface PhoneBloomServiceDeps {
  expectedItems?: number;
  falsePositiveRate?: number;
  loadPhones?: () => Promise<string[]>;
  checkPhoneInDb?: (normalizedPhone: string) => Promise<boolean>;
}

/**
 * Server-side Bloom filter service for fast phone number registration checks.
 * - Negative hits (`mightContain === false`) short-circuit without querying DB.
 * - Positive hits (`mightContain === true`) always verify against DB as source of truth,
 *   preventing false positives from ever blocking valid new registrations.
 */
export class PhoneBloomService {
  private readonly filter: BloomFilter;
  private readonly loadPhones: () => Promise<string[]>;
  private readonly checkPhoneInDb: (normalizedPhone: string) => Promise<boolean>;

  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor(deps: PhoneBloomServiceDeps = {}) {
    this.filter = createPhoneBloomFilter({
      expectedItems: deps.expectedItems ?? 100_000,
      falsePositiveRate: deps.falsePositiveRate ?? 0.01,
    });

    this.loadPhones =
      deps.loadPhones ??
      (async () => {
        const customers = await prisma.customer.findMany({
          select: { phone: true },
        });
        return customers.map((c) => c.phone);
      });

    this.checkPhoneInDb =
      deps.checkPhoneInDb ??
      (async (normalizedPhone: string) => {
        const existing = await prisma.customer.findUnique({
          where: { phone: normalizedPhone },
          select: { id: true },
        });
        return existing !== null;
      });
  }

  /**
   * Concurrency-safe warmup of the Bloom filter from existing DB phone numbers.
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        const phones = await this.loadPhones();
        for (const phone of phones) {
          this.filter.add(phone);
        }
        this.initialized = true;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  /**
   * Records a newly registered phone number in the Bloom filter.
   */
  recordPhone(phone: string): void {
    const normalized = normalizeVietnamesePhone(phone);
    if (!normalized) return;
    this.filter.add(normalized);
  }

  /**
   * Checks whether a phone number is already registered.
   * Uses Bloom filter for fast negative check, falling back to DB on positive hit.
   */
  async checkPhoneAvailability(phone: string): Promise<PhoneAvailabilityResult> {
    const normalized = normalizeVietnamesePhone(phone);
    if (!normalized) {
      return {
        phone: '',
        registered: false,
        available: true,
        source: 'bloom_negative',
      };
    }

    if (!this.initialized) {
      try {
        await this.initialize();
      } catch {
        // Degrade gracefully to direct DB check if warmup fails
        const exists = await this.checkPhoneInDb(normalized);
        if (exists) {
          this.filter.add(normalized);
        }
        return {
          phone: normalized,
          registered: exists,
          available: !exists,
          source: 'db_fallback',
        };
      }
    }

    if (!this.filter.mightContain(normalized)) {
      return {
        phone: normalized,
        registered: false,
        available: true,
        source: 'bloom_negative',
      };
    }

    // Positive hit in Bloom filter: verify against DB as source of truth
    const exists = await this.checkPhoneInDb(normalized);
    return {
      phone: normalized,
      registered: exists,
      available: !exists,
      source: 'db_verified',
    };
  }

  async isPhoneRegistered(phone: string): Promise<boolean> {
    const result = await this.checkPhoneAvailability(phone);
    return result.registered;
  }

  reset(): void {
    this.filter.clear();
    this.initialized = false;
    this.initPromise = null;
  }

  getStats(): {
    initialized: boolean;
    bitCount: number;
    hashCount: number;
    itemCount: number;
  } {
    return {
      initialized: this.initialized,
      bitCount: this.filter.bitCount,
      hashCount: this.filter.hashCount,
      itemCount: this.filter.itemCount,
    };
  }
}

export const phoneBloomService = new PhoneBloomService();
