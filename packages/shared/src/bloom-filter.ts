import { normalizeVietnamesePhone } from './crypto.js';

export interface BloomFilterOptions {
  /** Expected number of distinct items to insert (default: 10_000) */
  expectedItems?: number;
  /** Target false-positive probability in (0, 1) (default: 0.01) */
  falsePositiveRate?: number;
  /** Optional deterministic normalization applied before hashing (default: trim) */
  normalize?: (item: string) => string;
}

export interface SerializedBloomFilter {
  expectedItems: number;
  falsePositiveRate: number;
  bitCount: number;
  hashCount: number;
  itemCount: number;
  bitsHex: string;
}

export interface BloomFilterParams {
  bitCount: number;
  hashCount: number;
}

const textEncoder = new TextEncoder();

/**
 * Computes optimal bit array size (m) and hash function count (k)
 * for a Bloom filter given expected item count (n) and false-positive rate (p).
 */
export function computeOptimalBloomParams(
  expectedItems: number,
  falsePositiveRate: number
): BloomFilterParams {
  if (!Number.isFinite(expectedItems) || expectedItems <= 0) {
    throw new RangeError('expectedItems must be a positive finite number');
  }
  if (
    !Number.isFinite(falsePositiveRate) ||
    falsePositiveRate <= 0 ||
    falsePositiveRate >= 1
  ) {
    throw new RangeError('falsePositiveRate must be strictly between 0 and 1');
  }

  const bitCount = Math.max(
    8,
    Math.ceil(-(expectedItems * Math.log(falsePositiveRate)) / (Math.LN2 * Math.LN2))
  );
  const hashCount = Math.max(1, Math.round((bitCount / expectedItems) * Math.LN2));

  return { bitCount, hashCount };
}

/**
 * Deterministic 32-bit FNV-1a hash over UTF-8 bytes.
 */
function hashFnv1a32(bytes: Uint8Array, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Secondary deterministic 32-bit Murmur-style mix hash over UTF-8 bytes.
 */
function hashSecondary32(bytes: Uint8Array): number {
  let hash = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x85ebca6b) >>> 0;
    hash ^= hash >>> 13;
  }
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return (hash >>> 0) || 1;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) {
    throw new Error('Invalid hex string length for BloomFilter bitset');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) {
      throw new Error('Invalid hex character in BloomFilter bitset');
    }
    bytes[i] = byte;
  }
  return bytes;
}

/**
 * Deterministic, cross-runtime Bloom filter using Kirsch-Mitzenmacher double hashing.
 */
export class BloomFilter {
  public readonly expectedItems: number;
  public readonly falsePositiveRate: number;
  public readonly bitCount: number;
  public readonly hashCount: number;

  private readonly bits: Uint8Array;
  private readonly normalize: (item: string) => string;
  private _itemCount = 0;

  constructor(options: BloomFilterOptions = {}) {
    this.expectedItems = options.expectedItems ?? 10_000;
    this.falsePositiveRate = options.falsePositiveRate ?? 0.01;
    this.normalize = options.normalize ?? ((item: string) => item.trim());

    const params = computeOptimalBloomParams(this.expectedItems, this.falsePositiveRate);
    this.bitCount = params.bitCount;
    this.hashCount = params.hashCount;
    this.bits = new Uint8Array(Math.ceil(this.bitCount / 8));
  }

  get itemCount(): number {
    return this._itemCount;
  }

  /**
   * Inserts an item into the Bloom filter after applying normalization.
   * Empty normalized values are ignored.
   */
  add(item: string): void {
    const normalized = this.normalize(item);
    if (!normalized) return;

    const { h1, h2 } = this.computeHashPair(normalized);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      this.bits[bitIndex >>> 3] |= 1 << (bitIndex & 7);
    }
    this._itemCount += 1;
  }

  /**
   * Returns false if the item is definitely not in the set,
   * or true if the item might be in the set.
   */
  mightContain(item: string): boolean {
    const normalized = this.normalize(item);
    if (!normalized) return false;

    const { h1, h2 } = this.computeHashPair(normalized);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitCount;
      if ((this.bits[bitIndex >>> 3] & (1 << (bitIndex & 7))) === 0) {
        return false;
      }
    }
    return true;
  }

  /**
   * Resets all bits and item count to zero.
   */
  clear(): void {
    this.bits.fill(0);
    this._itemCount = 0;
  }

  /**
   * Serializes the Bloom filter state to a JSON-safe object.
   */
  toJSON(): SerializedBloomFilter {
    return {
      expectedItems: this.expectedItems,
      falsePositiveRate: this.falsePositiveRate,
      bitCount: this.bitCount,
      hashCount: this.hashCount,
      itemCount: this._itemCount,
      bitsHex: bytesToHex(this.bits),
    };
  }

  /**
   * Restores a Bloom filter from a serialized snapshot.
   */
  static fromJSON(
    data: SerializedBloomFilter,
    normalize?: (item: string) => string
  ): BloomFilter {
    const filter = new BloomFilter({
      expectedItems: data.expectedItems,
      falsePositiveRate: data.falsePositiveRate,
      normalize,
    });
    const decoded = hexToBytes(data.bitsHex);
    if (decoded.length !== filter.bits.length) {
      throw new Error('Serialized BloomFilter bitset size mismatch');
    }
    filter.bits.set(decoded);
    filter._itemCount = data.itemCount ?? 0;
    return filter;
  }

  private computeHashPair(normalized: string): { h1: number; h2: number } {
    const bytes = textEncoder.encode(normalized);
    return {
      h1: hashFnv1a32(bytes),
      h2: hashSecondary32(bytes),
    };
  }
}

/**
 * Creates a BloomFilter preconfigured with Vietnamese phone number normalization
 * (+84 / 84 / delimiters -> canonical 0xxxxxxxxx).
 */
export function createPhoneBloomFilter(
  options: Omit<BloomFilterOptions, 'normalize'> = {}
): BloomFilter {
  return new BloomFilter({
    ...options,
    normalize: normalizeVietnamesePhone,
  });
}
