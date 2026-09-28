import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  UserRole,
  AuthRole,
  normalizeUserRole,
  normalizeAuthRole,
  isCustomer,
  isStaff,
  isCoordinator,
  canExecuteFieldJob,
  canCoordinateJob,
  canBookCustomerService,
  assertRoleBoundary,
  isValidVietnamesePhone,
  normalizeVietnamesePhone,
  isValidPassword,
  isValidDisplayName,
  validateSignupPayload,
  validateLoginPayload,
  base64UrlEncode,
  base64UrlDecode,
  timingSafeEqualString,
  computeSha256,
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  decodeJwt,
  isTokenExpired,
  JwtTokenPayload,
} from '../src/index.js';

describe('Shared Domain: Authentication & 3-Actor Security', () => {
  describe('1. Actor Model & Role Boundary Invariants', () => {
    it('should define canonical roles for Customer, Staff, and Coordinator', () => {
      assert.strictEqual(UserRole.CUSTOMER, 'CUSTOMER');
      assert.strictEqual(UserRole.STAFF, 'STAFF');
      assert.strictEqual(UserRole.COORDINATOR, 'COORDINATOR');

      assert.strictEqual(AuthRole.CUSTOMER, 'customer');
      assert.strictEqual(AuthRole.STAFF, 'staff');
      assert.strictEqual(AuthRole.COORDINATOR, 'coordinator');
    });

    it('should normalize uppercase, lowercase, and mixed-case roles', () => {
      assert.strictEqual(normalizeUserRole('customer'), UserRole.CUSTOMER);
      assert.strictEqual(normalizeUserRole('CUSTOMER'), UserRole.CUSTOMER);
      assert.strictEqual(normalizeUserRole('Staff'), UserRole.STAFF);
      assert.strictEqual(normalizeUserRole('coordinator'), UserRole.COORDINATOR);
      assert.strictEqual(normalizeUserRole('UNKNOWN'), null);
      assert.strictEqual(normalizeUserRole(null), null);

      assert.strictEqual(normalizeAuthRole('CUSTOMER'), AuthRole.CUSTOMER);
      assert.strictEqual(normalizeAuthRole('staff'), AuthRole.STAFF);
      assert.strictEqual(normalizeAuthRole('Coordinator'), AuthRole.COORDINATOR);
      assert.strictEqual(normalizeAuthRole('admin'), null);
    });

    it('should accurately test role type guards', () => {
      assert.strictEqual(isCustomer('CUSTOMER'), true);
      assert.strictEqual(isCustomer('customer'), true);
      assert.strictEqual(isCustomer('STAFF'), false);

      assert.strictEqual(isStaff('STAFF'), true);
      assert.strictEqual(isStaff('staff'), true);
      assert.strictEqual(isStaff('COORDINATOR'), false);

      assert.strictEqual(isCoordinator('COORDINATOR'), true);
      assert.strictEqual(isCoordinator('coordinator'), true);
      assert.strictEqual(isCoordinator('CUSTOMER'), false);
    });

    it('should enforce field execution invariant: only STAFF can execute field operations', () => {
      assert.strictEqual(canExecuteFieldJob(UserRole.STAFF), true);
      assert.strictEqual(canExecuteFieldJob(AuthRole.STAFF), true);
      assert.strictEqual(canExecuteFieldJob(UserRole.COORDINATOR), false);
      assert.strictEqual(canExecuteFieldJob(UserRole.CUSTOMER), false);
      assert.strictEqual(canExecuteFieldJob('random'), false);
    });

    it('should enforce coordination invariant: only COORDINATOR can manage jobs', () => {
      assert.strictEqual(canCoordinateJob(UserRole.COORDINATOR), true);
      assert.strictEqual(canCoordinateJob(AuthRole.COORDINATOR), true);
      assert.strictEqual(canCoordinateJob(UserRole.STAFF), false);
      assert.strictEqual(canCoordinateJob(UserRole.CUSTOMER), false);
    });

    it('should enforce customer booking invariant: only CUSTOMER can create customer bookings', () => {
      assert.strictEqual(canBookCustomerService(UserRole.CUSTOMER), true);
      assert.strictEqual(canBookCustomerService(AuthRole.CUSTOMER), true);
      assert.strictEqual(canBookCustomerService(UserRole.STAFF), false);
      assert.strictEqual(canBookCustomerService(UserRole.COORDINATOR), false);
    });

    it('should assert role boundary and throw on unauthorized access', () => {
      assert.doesNotThrow(() => {
        assertRoleBoundary('staff', [UserRole.STAFF, UserRole.COORDINATOR]);
      });
      assert.doesNotThrow(() => {
        assertRoleBoundary('CUSTOMER', ['customer']);
      });

      assert.throws(
        () => assertRoleBoundary('customer', [UserRole.STAFF, UserRole.COORDINATOR]),
        /Role Boundary Violation/i
      );
      assert.throws(
        () => assertRoleBoundary('staff', [UserRole.COORDINATOR]),
        /Role Boundary Violation/i
      );
    });
  });

  describe('2. Validation & Normalization Helpers', () => {
    it('should accept valid 10-digit Vietnamese mobile phone numbers', () => {
      const validNumbers = [
        '0912345678',
        '0987654321',
        '0381234567',
        '0521234567',
        '0709876543',
        '0855554321',
      ];
      for (const phone of validNumbers) {
        assert.strictEqual(isValidVietnamesePhone(phone), true, `Failed on ${phone}`);
      }
    });

    it('should reject invalid phone numbers', () => {
      const invalidNumbers = [
        '',
        '   ',
        '091234567',      // 9 digits
        '09123456789',     // 11 digits
        '0241234567',      // Landline 024
        '0123456789',      // Deprecated 01 prefix
        '0412345678',      // Unknown prefix 04
        '0612345678',      // Unknown prefix 06
        '091234567a',      // Contains letter
        'abcdefghij',
        null,
        undefined,
        1234567890,
      ];
      for (const phone of invalidNumbers) {
        assert.strictEqual(isValidVietnamesePhone(phone), false, `Should reject ${phone}`);
      }
    });

    it('should normalize international and formatted phone numbers', () => {
      assert.strictEqual(normalizeVietnamesePhone('+84912345678'), '0912345678');
      assert.strictEqual(normalizeVietnamesePhone('84912345678'), '0912345678');
      assert.strictEqual(normalizeVietnamesePhone('091 234 5678'), '0912345678');
      assert.strictEqual(normalizeVietnamesePhone('091-234-5678'), '0912345678');
      assert.strictEqual(normalizeVietnamesePhone('(091) 234.5678'), '0912345678');
    });

    it('should validate password length (>= 6 chars)', () => {
      assert.strictEqual(isValidPassword('123456'), true);
      assert.strictEqual(isValidPassword('Password123!'), true);
      assert.strictEqual(isValidPassword('12345'), false);
      assert.strictEqual(isValidPassword(''), false);
      assert.strictEqual(isValidPassword(null), false);
    });

    it('should validate display name length (2 to 100 characters)', () => {
      assert.strictEqual(isValidDisplayName('Nguyễn Văn A'), true);
      assert.strictEqual(isValidDisplayName('AB'), true);
      assert.strictEqual(isValidDisplayName('A'), false);
      assert.strictEqual(isValidDisplayName('   '), false);
      assert.strictEqual(isValidDisplayName('A'.repeat(101)), false);
      assert.strictEqual(isValidDisplayName(null), false);
    });

    it('should validate complete signup payload', () => {
      const valid = validateSignupPayload({
        phone: '0912345678',
        displayName: 'Nguyễn Văn A',
        password: 'Password123',
      });
      assert.strictEqual(valid.valid, true);
      assert.deepStrictEqual(valid.errors, {});

      const invalid = validateSignupPayload({
        phone: '012345',
        displayName: ' ',
        password: '123',
      });
      assert.strictEqual(invalid.valid, false);
      assert.ok(invalid.errors.phone);
      assert.ok(invalid.errors.displayName);
      assert.ok(invalid.errors.password);
    });

    it('should validate complete login payload', () => {
      const valid = validateLoginPayload({
        phone: '0912345678',
        password: 'anyPassword',
      });
      assert.strictEqual(valid.valid, true);

      const invalid = validateLoginPayload({
        phone: 'invalid',
        password: '',
      });
      assert.strictEqual(invalid.valid, false);
      assert.ok(invalid.errors.phone);
      assert.ok(invalid.errors.password);
    });
  });

  describe('3. Base64Url & Cryptographic Hashing Utilities', () => {
    it('should encode and decode arbitrary UTF-8 strings in base64url', () => {
      const original = 'Sinh viên chuyển trọ: Phường Linh Trung, Thủ Đức 🎓🚚';
      const encoded = base64UrlEncode(original);
      assert.strictEqual(encoded.includes('+'), false);
      assert.strictEqual(encoded.includes('/'), false);
      assert.strictEqual(encoded.includes('='), false);

      const decoded = base64UrlDecode(encoded);
      assert.strictEqual(decoded, original);
    });

    it('should perform timing-safe string comparison', () => {
      assert.strictEqual(timingSafeEqualString('token-abc-123', 'token-abc-123'), true);
      assert.strictEqual(timingSafeEqualString('token-abc-123', 'token-abc-124'), false);
      assert.strictEqual(timingSafeEqualString('token-abc-123', 'token-abc'), false);
    });

    it('should compute SHA-256 digests deterministically', async () => {
      const hash1 = await computeSha256('test-payload');
      const hash2 = await computeSha256('test-payload');
      assert.strictEqual(hash1, hash2);
      assert.strictEqual(hash1.length, 64);
    });

    it('should hash passwords with salt and verify successfully', async () => {
      const password = 'SuperSecretPassword@123';
      const hashedPassword = await hashPassword(password);

      assert.ok(hashedPassword.startsWith('s256$'));
      const parts = hashedPassword.split('$');
      assert.strictEqual(parts.length, 3);
      assert.strictEqual(parts[1].length, 32); // 16 bytes hex salt

      // Verification with correct password
      const isMatch = await verifyPassword(password, hashedPassword);
      assert.strictEqual(isMatch, true);

      // Verification with incorrect password
      const isWrongMatch = await verifyPassword('WrongPassword', hashedPassword);
      assert.strictEqual(isWrongMatch, false);

      // Distinct hashes across different calls for same password (random salt)
      const anotherHash = await hashPassword(password);
      assert.notStrictEqual(hashedPassword, anotherHash);
      assert.strictEqual(await verifyPassword(password, anotherHash), true);
    });
  });

  describe('4. JWT Token Generation, Verification & Expiry', () => {
    const SECRET = 'development-super-secret-key-32-bytes-min!';

    it('should sign and verify JWT for Customer actor', async () => {
      const customerPayload: JwtTokenPayload = {
        sub: 'cust-uuid-0001',
        phone: '0912345678',
        role: 'customer',
        displayName: 'Nguyễn Văn Customer',
      };

      const token = await signJwt(customerPayload, SECRET, { expiresInSeconds: 3600 });
      assert.strictEqual(typeof token, 'string');
      assert.strictEqual(token.split('.').length, 3);

      const verified = await verifyJwt(token, SECRET);
      assert.strictEqual(verified.sub, customerPayload.sub);
      assert.strictEqual(verified.phone, customerPayload.phone);
      assert.strictEqual(verified.role, 'customer');
      assert.strictEqual(verified.displayName, 'Nguyễn Văn Customer');
      assert.ok(typeof verified.iat === 'number');
      assert.ok(typeof verified.exp === 'number');
      assert.strictEqual(verified.exp! - verified.iat!, 3600);
    });

    it('should sign and verify JWT for Staff and Coordinator actors', async () => {
      const staffPayload: JwtTokenPayload = {
        sub: 'staff-uuid-0002',
        phone: '0987654321',
        role: 'staff',
        status: 'ACTIVE',
      };

      const staffToken = await signJwt(staffPayload, SECRET);
      const verifiedStaff = await verifyJwt(staffToken, SECRET);
      assert.strictEqual(verifiedStaff.role, 'staff');
      assert.strictEqual(verifiedStaff.status, 'ACTIVE');

      const coordPayload: JwtTokenPayload = {
        sub: 'coord-uuid-0003',
        phone: '0901234567',
        role: 'coordinator',
        status: 'ACTIVE',
      };

      const coordToken = await signJwt(coordPayload, SECRET);
      const verifiedCoord = await verifyJwt(coordToken, SECRET);
      assert.strictEqual(verifiedCoord.role, 'coordinator');
    });

    it('should reject tokens with invalid signature', async () => {
      const payload: JwtTokenPayload = {
        sub: 'test-id',
        phone: '0912345678',
        role: 'customer',
      };
      const token = await signJwt(payload, SECRET);

      await assert.rejects(
        async () => {
          await verifyJwt(token, 'wrong-secret-key');
        },
        /Invalid JWT signature/i
      );
    });

    it('should reject tampered tokens', async () => {
      const payload: JwtTokenPayload = {
        sub: 'test-id',
        phone: '0912345678',
        role: 'customer',
      };
      const token = await signJwt(payload, SECRET);
      const [h, p, s] = token.split('.');

      // Tamper with payload
      const tamperedPayload = base64UrlEncode(
        JSON.stringify({ ...payload, role: 'coordinator' })
      );
      const tamperedToken = `${h}.${tamperedPayload}.${s}`;

      await assert.rejects(
        async () => {
          await verifyJwt(tamperedToken, SECRET);
        },
        /Invalid JWT signature/i
      );
    });

    it('should reject expired tokens', async () => {
      const now = Math.floor(Date.now() / 1000);
      const expiredPayload: JwtTokenPayload = {
        sub: 'test-id',
        phone: '0912345678',
        role: 'customer',
        iat: now - 3600,
        exp: now - 10, // Expired 10 seconds ago
      };

      const expiredToken = await signJwt(expiredPayload, SECRET);

      assert.strictEqual(isTokenExpired(expiredToken), true);
      assert.strictEqual(isTokenExpired(expiredPayload), true);

      await assert.rejects(
        async () => {
          await verifyJwt(expiredToken, SECRET);
        },
        /JWT token has expired/i
      );
    });

    it('should decode JWT payload without secret verification', async () => {
      const payload: JwtTokenPayload = {
        sub: 'client-decode-id',
        phone: '0912345678',
        role: 'customer',
      };
      const token = await signJwt(payload, SECRET);

      const decoded = decodeJwt(token);
      assert.ok(decoded);
      assert.strictEqual(decoded.sub, 'client-decode-id');
      assert.strictEqual(decoded.role, 'customer');

      assert.strictEqual(decodeJwt('invalid.token'), null);
      assert.strictEqual(decodeJwt(''), null);
    });
  });
});
