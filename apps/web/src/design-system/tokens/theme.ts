import type { ThemeConfig } from 'antd';
import { designTokens } from './design-tokens';

const { colors, typography, radius, density, shadows } = designTokens;

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorPrimaryHover: colors.primaryHover,
    colorPrimaryActive: colors.primaryActive,
    colorSuccess: colors.success,
    colorWarning: colors.warning,
    colorError: colors.danger,
    colorInfo: colors.info,
    colorTextBase: colors.text,
    colorTextSecondary: colors.textSecondary,
    colorTextTertiary: colors.textMuted,
    colorBgBase: colors.bgSurface,
    colorBgLayout: colors.bgCanvas,
    colorBgContainer: colors.bgSurface,
    colorBorder: colors.border,
    colorBorderSecondary: colors.borderSubtle,
    borderRadius: radius.md,
    borderRadiusSM: radius.sm,
    borderRadiusLG: radius.lg,
    fontFamily: typography.fontFamily.sans,
    fontFamilyCode: typography.fontFamily.mono,
    fontSize: typography.scale.body.fontSize,
    lineHeight: Number((typography.scale.body.lineHeight / typography.scale.body.fontSize).toFixed(4)),
    controlHeight: density.comfortable.controlHeight,
    controlHeightSM: density.comfortable.controlHeightSm,
    controlHeightLG: density.comfortable.controlHeightLg,
    boxShadow: shadows.none,
    boxShadowSecondary: shadows.subtle,
  },
  components: {
    Button: {
      controlHeight: density.comfortable.controlHeight,
      borderRadius: radius.md,
      primaryShadow: shadows.none,
      fontWeight: typography.weights.medium,
    },
    Input: {
      controlHeight: density.comfortable.controlHeight,
      borderRadius: radius.md,
      colorBorder: colors.borderControl,
    },
    Select: {
      controlHeight: density.comfortable.controlHeight,
      borderRadius: radius.md,
      colorBorder: colors.borderControl,
    },
    Table: {
      borderRadius: radius.md,
      headerBg: colors.bgSubtle,
      headerColor: colors.text,
      headerSplitColor: colors.divider,
      rowHoverBg: colors.bgCanvas,
      borderColor: colors.border,
    },
    Card: {
      borderRadiusLG: radius.lg,
      colorBorderSecondary: colors.border,
    },
    Modal: {
      borderRadiusLG: radius.lg,
    },
    Tabs: {
      itemSelectedColor: colors.primary,
      inkBarColor: colors.primary,
    },
    Tag: {
      borderRadiusSM: radius.sm,
    },
  },
};
