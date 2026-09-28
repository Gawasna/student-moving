import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { authService } from '../src/services/auth.service';

/**
 * Feature Test: Customer Signup Validation
 * Ownership: apps/web
 * Traceability: contracts/CONTRACT-AUTH-SIGNUP.md (Section 14: Validation Architecture)
 */
describe('Frontend Feature: Customer Signup Validation', () => {
  describe('1. Phone Number Validation Rules (VN Mobile)', () => {
    it('should accept valid 10-digit Vietnamese mobile numbers with standard prefixes (03, 05, 07, 08, 09)', () => {
      const validPhones = [
        '0988123456',
        '0381234567',
        '0799887766',
        '0868112233',
        '0567890123',
      ];

      for (const phone of validPhones) {
        assert.strictEqual(
          authService.validatePhone(phone),
          true,
          `Expected phone ${phone} to be valid`
        );
      }
    });

    it('should reject invalid phone prefixes, lengths, non-numeric strings, and empty input', () => {
      const invalidPhones = [
        '0123456789', // Deprecated 11-digit prefix
        '0243123456', // Landline prefix
        '098812345',  // 9 digits (too short)
        '09881234567', // 11 digits (too long)
        '098812345a', // Alphanumeric
        '',           // Empty
        null,         // Null
        undefined,    // Undefined
      ];

      for (const phone of invalidPhones) {
        assert.strictEqual(
          authService.validatePhone(phone),
          false,
          `Expected phone ${phone} to be invalid`
        );
      }
    });
  });

  describe('2. Password Validation Rules', () => {
    it('should accept passwords with 6 or more characters', () => {
      assert.strictEqual(authService.validatePassword('123456'), true);
      assert.strictEqual(authService.validatePassword('securePassword2026'), true);
    });

    it('should reject passwords shorter than 6 characters or null/undefined', () => {
      assert.strictEqual(authService.validatePassword('12345'), false);
      assert.strictEqual(authService.validatePassword(''), false);
      assert.strictEqual(authService.validatePassword(null), false);
      assert.strictEqual(authService.validatePassword(undefined), false);
    });
  });

  describe('3. Display Name Validation Rules', () => {
    it('should accept display names with at least 2 non-whitespace characters', () => {
      assert.strictEqual(authService.validateDisplayName('An'), true);
      assert.strictEqual(authService.validateDisplayName('Nguyễn Văn Nam'), true);
      assert.strictEqual(authService.validateDisplayName('  Lê Bình  '), true);
    });

    it('should reject display names shorter than 2 characters or whitespace-only', () => {
      assert.strictEqual(authService.validateDisplayName('A'), false);
      assert.strictEqual(authService.validateDisplayName('   '), false);
      assert.strictEqual(authService.validateDisplayName(''), false);
      assert.strictEqual(authService.validateDisplayName(null), false);
    });
  });
});
