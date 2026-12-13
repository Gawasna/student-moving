import { StaffRole, StaffStatus } from './enums.js';

/**
 * Canonical 3-Actor Model Roles
 * per MIGRATION-001-COORDINATOR-ACTOR.md and CONTRACT-HTTP-API.md Section 7
 */
export const UserRole = {
  CUSTOMER: 'CUSTOMER',
  STAFF: 'STAFF',
  COORDINATOR: 'COORDINATOR',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/**
 * Normalized lowercase role representation
 * Used across HTTP API payloads and frontend route identifiers
 */
export const AuthRole = {
  CUSTOMER: 'customer',
  STAFF: 'staff',
  COORDINATOR: 'coordinator',
} as const;
export type AuthRole = (typeof AuthRole)[keyof typeof AuthRole];

/**
 * Normalizes input role to canonical uppercase UserRole
 */
export function normalizeUserRole(role: unknown): UserRole | null {
  if (typeof role !== 'string') return null;
  const upper = role.trim().toUpperCase();
  if (upper === UserRole.CUSTOMER) return UserRole.CUSTOMER;
  if (upper === UserRole.STAFF) return UserRole.STAFF;
  if (upper === UserRole.COORDINATOR) return UserRole.COORDINATOR;
  return null;
}

/**
 * Normalizes input role to canonical lowercase AuthRole
 */
export function normalizeAuthRole(role: unknown): AuthRole | null {
  if (typeof role !== 'string') return null;
  const lower = role.trim().toLowerCase();
  if (lower === AuthRole.CUSTOMER) return AuthRole.CUSTOMER;
  if (lower === AuthRole.STAFF) return AuthRole.STAFF;
  if (lower === AuthRole.COORDINATOR) return AuthRole.COORDINATOR;
  return null;
}

/**
 * Actor Model Invariant Guards
 */
export function isCustomer(role: unknown): boolean {
  return normalizeUserRole(role) === UserRole.CUSTOMER;
}

export function isStaff(role: unknown): boolean {
  return normalizeUserRole(role) === UserRole.STAFF;
}

export function isCoordinator(role: unknown): boolean {
  return normalizeUserRole(role) === UserRole.COORDINATOR;
}

/**
 * Field execution invariant:
 * Only STAFF actor can execute physical field operations (pickup, inspection, delivery).
 * COORDINATOR and CUSTOMER are strictly forbidden.
 */
export function canExecuteFieldJob(role: unknown): boolean {
  return isStaff(role);
}

/**
 * Dispatcher invariant:
 * Only COORDINATOR actor can manage assignments and bookings.
 */
export function canCoordinateJob(role: unknown): boolean {
  return isCoordinator(role);
}

/**
 * Booking invariant:
 * Only CUSTOMER actor can submit personal booking requests.
 */
export function canBookCustomerService(role: unknown): boolean {
  return isCustomer(role);
}

/**
 * Asserts that the given role matches allowed roles, throwing Error if violated
 */
export function assertRoleBoundary(
  role: unknown,
  allowedRoles: (UserRole | AuthRole | string)[]
): void {
  const norm = normalizeUserRole(role);
  const isAllowed = allowedRoles.some((allowed) => normalizeUserRole(allowed) === norm);
  if (!norm || !isAllowed) {
    throw new Error(
      `Role Boundary Violation: Actor with role '${String(role)}' is not authorized for this resource.`
    );
  }
}

/**
 * DTO: Customer Registration (No-OTP Policy per CONTRACT-HTTP-API.md Section 12a)
 */
export interface CustomerSignupDto {
  phone: string;
  displayName: string;
  password: string;
}

/**
 * DTO: Customer Login
 */
export interface CustomerLoginDto {
  phone: string;
  password: string;
}

/**
 * DTO: Staff / Coordinator Login
 */
export interface StaffLoginDto {
  phone: string;
  password?: string;
  role?: StaffRole | AuthRole | UserRole | string;
}

/**
 * Customer Identity Profile Representation
 */
export interface CustomerProfileDto {
  id: string;
  phone: string;
  displayName: string;
  createdAt: string;
  updatedAt?: string;
}

/**
 * Staff / Coordinator Identity Profile Representation
 */
export interface StaffProfileDto {
  id: string;
  phone: string;
  displayName: string;
  role: StaffRole;
  status: StaffStatus;
  avatarKey?: string | null;
  createdAt: string;
  updatedAt?: string;
}

/**
 * Authenticated Principal attached to request context
 */
export interface AuthPrincipal {
  id: string;
  phone: string;
  displayName: string;
  role: AuthRole;
  status?: StaffStatus;
  mustChangePassword?: boolean;
  avatarKey?: string | null;
  sid?: string;
}

/**
 * JWT Token Payload Contract
 * Signed with HMAC-SHA256
 */
export interface JwtTokenPayload {
  sub: string;
  phone: string;
  role: AuthRole | UserRole | 'customer' | 'staff' | 'coordinator';
  displayName?: string;
  status?: StaffStatus;
  sid?: string;
  iat?: number;
  exp?: number;
}

/**
 * Standard Error Payload
 */
export interface AuthErrorDto {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Customer Session stored on Web Client (Secure LocalStorage)
 */
export interface CustomerSession {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  customer: CustomerProfileDto;
}

/**
 * Staff / Coordinator Session stored on Web Client (Secure LocalStorage)
 */
export interface StaffSession {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  staff: StaffProfileDto;
}

/**
 * Generic User Session Contract
 */
export interface UserSession<T = CustomerProfileDto | StaffProfileDto> {
  token: string;
  role: AuthRole | UserRole | 'customer' | 'staff' | 'coordinator';
  user: T;
}
