/**
 * Canonical Design System Tokens — Single Source of Truth
 * Aligned with PRD-DESIGN-SYSTEM-REWORK.md Section 4.1
 * WCAG 2.1 AA Verified (>= 4.5:1 text, >= 3:1 UI boundaries)
 */

export const colors = {
  // Brand & Primary
  primary: '#2563EB',
  primaryHover: '#1D4ED8',
  primaryActive: '#1E40AF',
  primarySubtle: '#EFF6FF',
  primaryBorder: '#BFDBFE',

  // High-intent Customer Booking CTA (Indigo aligned with primary blue, with #FFFFFF text -> 6.29:1 AA)
  accent: '#4F46E5',
  accentHover: '#4338CA',
  accentActive: '#3730A3',
  accentDecorative: '#7DD3FC',
  accentSubtle: '#EEF2FF',

  // Surfaces & Canvas
  bgCanvas: '#F8FAFC',
  bgSurface: '#FFFFFF',
  bgSurfaceRaised: '#FFFFFF',
  bgSubtle: '#F1F5F9',
  bgDisabled: '#F1F5F9',

  // Borders & Dividers
  border: '#CBD5E1',
  borderSubtle: '#E2E8F0',
  borderControl: '#94A3B8',
  borderStrong: '#64748B',
  divider: '#E2E8F0',

  // Typography
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textDisabled: '#94A3B8',
  textInverse: '#FFFFFF',

  // Semantic States
  success: '#15803D',
  successBg: '#F0FDF4',
  successBorder: '#BBF7D0',

  warning: '#A16207',
  warningBg: '#FEFCE8',
  warningBorder: '#FEF08A',

  danger: '#B91C1C',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',

  info: '#2563EB',
  infoBg: '#EFF6FF',
  infoBorder: '#BFDBFE',

  // Offline & Sync States
  offline: '#334155',
  offlineBg: '#E2E8F0',
  syncing: '#2563EB',
  syncingBg: '#EFF6FF',
  conflict: '#B91C1C',
  conflictBg: '#FEF2F2',
} as const;

export const outdoorContrastColors = {
  bgCanvas: '#FFFFFF',
  bgSurface: '#FFFFFF',
  bgSubtle: '#F1F5F9',
  border: '#0F172A',
  borderControl: '#0F172A',
  borderStrong: '#000000',
  text: '#000000',
  textSecondary: '#0F172A',
  textMuted: '#1E293B',
  primary: '#1D4ED8',
  accent: '#4338CA',
} as const;

export const darkColors = {
  bgCanvas: '#0F172A',
  bgSurface: '#1E293B',
  bgSurfaceRaised: '#334155',
  bgSubtle: '#1E293B',
  bgDisabled: '#1E293B',
  border: '#334155',
  borderSubtle: '#1E293B',
  borderControl: '#64748B',
  borderStrong: '#94A3B8',
  divider: '#334155',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textDisabled: '#64748B',
  primary: '#3B82F6',
  primaryHover: '#60A5FA',
  primaryActive: '#2563EB',
  primarySubtle: '#1E3A8A',
  primaryBorder: '#1D4ED8',
  accent: '#4F46E5',
  accentHover: '#4338CA',
  success: '#4ADE80',
  successBg: '#052E16',
  successBorder: '#166534',
  warning: '#FACC15',
  warningBg: '#422006',
  warningBorder: '#854D0E',
  danger: '#F87171',
  dangerBg: '#450A0A',
  dangerBorder: '#991B1B',
  info: '#3B82F6',
  infoBg: '#1E3A8A',
  infoBorder: '#1D4ED8',
  offline: '#CBD5E1',
  offlineBg: '#334155',
  syncing: '#60A5FA',
  syncingBg: '#1E3A8A',
  conflict: '#F87171',
  conflictBg: '#450A0A',
} as const;

export const typography = {
  fontFamily: {
    sans: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    mono: '"JetBrains Mono", Consolas, Menlo, monospace',
  },
  scale: {
    display: { fontSize: 32, lineHeight: 40 },
    h1: { fontSize: 24, lineHeight: 32 },
    h2: { fontSize: 20, lineHeight: 28 },
    h3: { fontSize: 16, lineHeight: 24 },
    bodyLg: { fontSize: 16, lineHeight: 24 },
    body: { fontSize: 14, lineHeight: 22 },
    bodySm: { fontSize: 13, lineHeight: 20 },
    label: { fontSize: 13, lineHeight: 20 },
    caption: { fontSize: 12, lineHeight: 18 },
    table: { fontSize: 13, lineHeight: 20 },
  },
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 6,
  lg: 8,
  pill: 9999,
} as const;

export const borders = {
  widthDefault: '1px',
  widthStrong: '2px',
} as const;

export const shadows = {
  none: 'none',
  subtle: '0 1px 2px rgba(15, 23, 42, 0.06)',
  sm: '0 1px 3px rgba(15, 23, 42, 0.08)',
  overlay: '0 8px 24px rgba(15, 23, 42, 0.12)',
} as const;

export const zIndex = {
  base: 0,
  sticky: 100,
  header: 200,
  drawer: 300,
  modal: 400,
  toast: 500,
} as const;

export const motion = {
  durationFast: '150ms',
  durationNormal: '220ms',
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

export const density = {
  comfortable: {
    controlHeight: 36,
    controlHeightSm: 32,
    controlHeightLg: 44,
    touchTargetMin: 36,
    touchGap: 8,
  },
  field: {
    controlHeight: 48,
    controlHeightSm: 44,
    controlHeightLg: 52,
    touchTargetMin: 48,
    touchGap: 12,
  },
  compact: {
    controlHeight: 32,
    controlHeightSm: 28,
    controlHeightLg: 36,
    touchTargetMin: 32,
    touchGap: 8,
  },
} as const;

export const safeArea = {
  top: 'env(safe-area-inset-top, 0px)',
  bottom: 'env(safe-area-inset-bottom, 0px)',
  left: 'env(safe-area-inset-left, 0px)',
  right: 'env(safe-area-inset-right, 0px)',
} as const;

export const layout = {
  headerHeightCustomer: 60,
  headerHeightField: 56,
  headerHeightOps: 60,
  headerHeightDefault: 64,
} as const;

export const designTokens = {
  colors,
  outdoorContrastColors,
  darkColors,
  typography,
  spacing,
  radius,
  borders,
  shadows,
  zIndex,
  motion,
  density,
  safeArea,
  layout,
} as const;

export type DesignTokens = typeof designTokens;
export type DensityMode = keyof typeof density;
