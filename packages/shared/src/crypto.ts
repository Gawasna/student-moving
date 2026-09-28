import { JwtTokenPayload } from './auth.js';

/**
 * Vietnamese Mobile Phone Validation Regex
 * Format: 10 digits starting with 03, 05, 07, 08, 09
 */
export const VN_PHONE_REGEX = /^(0[3|5|7|8|9])[0-9]{8}$/;

/**
 * Validates Vietnamese mobile phone format
 */
export function isValidVietnamesePhone(phone: unknown): boolean {
  if (typeof phone !== 'string') return false;
  return VN_PHONE_REGEX.test(phone.trim());
}

/**
 * Normalizes Vietnamese phone number
 * Replaces leading '+84' with '0' and strips common delimiters (spaces, dashes, dots)
 */
export function normalizeVietnamesePhone(phone: unknown): string {
  if (typeof phone !== 'string') return '';
  let cleaned = phone.trim().replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+84')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('84') && cleaned.length === 11) {
    cleaned = '0' + cleaned.slice(2);
  }
  return cleaned;
}

/**
 * Password validation rule: minimum length of 6 characters
 */
export function isValidPassword(password: unknown, minLength = 6): boolean {
  if (typeof password !== 'string') return false;
  return password.length >= minLength;
}

/**
 * Display name / Alias validation rule: 2 to 100 characters (trimmed)
 */
export function isValidDisplayName(
  displayName: unknown,
  minLength = 2,
  maxLength = 100
): boolean {
  if (typeof displayName !== 'string') return false;
  const trimmed = displayName.trim();
  return trimmed.length >= minLength && trimmed.length <= maxLength;
}

/**
 * Validates Customer Signup payload fields
 */
export function validateSignupPayload(payload: unknown): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: { payload: 'Payload must be an object' } };
  }

  const p = payload as Record<string, unknown>;
  const phone = normalizeVietnamesePhone(p.phone);

  if (!isValidVietnamesePhone(phone)) {
    errors.phone = 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam.';
  }

  if (!isValidDisplayName(p.displayName)) {
    errors.displayName = 'Họ và tên hoặc bí danh phải từ 2 đến 100 ký tự.';
  }

  if (!isValidPassword(p.password)) {
    errors.password = 'Mật khẩu phải có độ dài tối thiểu 6 ký tự.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Customer Login payload fields
 */
export function validateLoginPayload(payload: unknown): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: { payload: 'Payload must be an object' } };
  }

  const p = payload as Record<string, unknown>;
  const phone = normalizeVietnamesePhone(p.phone);

  if (!isValidVietnamesePhone(phone)) {
    errors.phone = 'Số điện thoại không đúng định dạng.';
  }

  if (typeof p.password !== 'string' || p.password.length === 0) {
    errors.password = 'Vui lòng nhập mật khẩu.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

// -----------------------------------------------------------------------------
// Base64Url & Encoding Helpers (Isomorphic across Node.js and Browser)
// -----------------------------------------------------------------------------

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(binary, 'binary').toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(base64url: string): Uint8Array {
  let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return bytesToBase64Url(bytes);
}

export function base64UrlDecode(input: string): string {
  const bytes = base64UrlToBytes(input);
  return new TextDecoder().decode(bytes);
}

/**
 * Constant-time string equality check to mitigate timing attacks
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

// -----------------------------------------------------------------------------
// Cryptographic Hash & Password Security (Web Crypto API Isomorphic)
// -----------------------------------------------------------------------------

interface SubtleCryptoShim {
  digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
  importKey(
    format: string,
    keyData: Uint8Array,
    algorithm: Record<string, unknown>,
    extractable: boolean,
    keyUsages: string[]
  ): Promise<unknown>;
  sign(algorithm: Record<string, unknown> | string, key: unknown, data: Uint8Array): Promise<ArrayBuffer>;
  verify(
    algorithm: Record<string, unknown> | string,
    key: unknown,
    signature: Uint8Array,
    data: Uint8Array
  ): Promise<boolean>;
}

function getCryptoSubtle(): SubtleCryptoShim {
  const c = typeof globalThis !== 'undefined' ? (globalThis as unknown as { crypto?: { subtle?: SubtleCryptoShim } }).crypto : undefined;
  if (!c?.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available in the current runtime environment.');
  }
  return c.subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const c = typeof globalThis !== 'undefined' ? (globalThis as unknown as { crypto?: { getRandomValues: (arr: Uint8Array) => Uint8Array } }).crypto : undefined;
  if (c?.getRandomValues) {
    c.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Compute SHA-256 digest in hex format
 */
export async function computeSha256(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const subtle = getCryptoSubtle();
  const digestBuffer = await subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digestBuffer));
}

/**
 * Hashes a plain password with random salt using SHA-256
 * Format: s256$<salt_hex>$<hash_hex>
 */
export async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? saltHex : bytesToHex(getRandomBytes(16));
  const hash = await computeSha256(`${salt}:${password}`);
  return `s256$${salt}$${hash}`;
}

/**
 * Verifies a plain password against stored salt-hash format
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !password) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 's256') {
    return timingSafeEqualString(password, storedHash);
  }
  const [, salt, expectedHash] = parts;
  const actualHash = await computeSha256(`${salt}:${password}`);
  return timingSafeEqualString(actualHash, expectedHash);
}

// -----------------------------------------------------------------------------
// JWT Token Utilities (HS256 via Web Crypto API)
// -----------------------------------------------------------------------------

const JWT_HEADER = {
  alg: 'HS256',
  typ: 'JWT',
};

async function getHmacKey(secret: string): Promise<unknown> {
  const subtle = getCryptoSubtle();
  const keyBytes = new TextEncoder().encode(secret);
  return subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Signs a JWT token with HMAC-SHA256
 */
export async function signJwt(
  payload: JwtTokenPayload,
  secret: string,
  options?: { expiresInSeconds?: number }
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const tokenPayload: JwtTokenPayload = {
    ...payload,
    iat: payload.iat ?? now,
    exp: payload.exp ?? (now + (options?.expiresInSeconds ?? 86400)), // Default 24h
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(JWT_HEADER));
  const encodedPayload = base64UrlEncode(JSON.stringify(tokenPayload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await getHmacKey(secret);
  const subtle = getCryptoSubtle();
  const signatureBuffer = await subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );

  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));
  return `${signingInput}.${encodedSignature}`;
}

/**
 * Verifies and decodes a JWT token using HMAC-SHA256
 */
export async function verifyJwt<T extends JwtTokenPayload = JwtTokenPayload>(
  token: string,
  secret: string
): Promise<T> {
  if (typeof token !== 'string') {
    throw new Error('JWT token must be a string');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format: Token must have 3 dot-separated segments');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  const subtle = getCryptoSubtle();
  const key = await getHmacKey(secret);
  const signatureBytes = base64UrlToBytes(signatureB64);

  const isValid = await subtle.verify(
    'HMAC',
    key,
    signatureBytes,
    new TextEncoder().encode(signingInput)
  );

  if (!isValid) {
    throw new Error('Invalid JWT signature');
  }

  let payload: T;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    throw new Error('Invalid JWT payload: Failed to parse JSON');
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp !== undefined && payload.exp < now) {
    throw new Error('JWT token has expired');
  }

  return payload;
}

/**
 * Decodes JWT payload without signature verification (useful for client session restore)
 */
export function decodeJwt<T extends JwtTokenPayload = JwtTokenPayload>(token: string): T | null {
  if (typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(base64UrlDecode(parts[1])) as T;
  } catch {
    return null;
  }
}

/**
 * Checks if a JWT token or payload is expired
 */
export function isTokenExpired(tokenOrPayload: string | JwtTokenPayload): boolean {
  let exp: number | undefined;
  if (typeof tokenOrPayload === 'string') {
    const payload = decodeJwt(tokenOrPayload);
    exp = payload?.exp;
  } else {
    exp = tokenOrPayload.exp;
  }

  if (exp === undefined) return false;
  const now = Math.floor(Date.now() / 1000);
  return exp <= now;
}
