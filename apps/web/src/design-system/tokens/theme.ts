import type { ThemeConfig } from 'antd';

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: '#2457a6',
    colorPrimaryHover: '#1d4a91',
    colorPrimaryActive: '#173d78',
    colorSuccess: '#2f7d32',
    colorWarning: '#a66a00',
    colorError: '#b42318',
    colorInfo: '#2457a6',
    colorTextBase: '#1f2328',
    colorBgBase: '#ffffff',
    colorBgLayout: '#f5f6f8',
    colorBorder: '#d9dde3',
    colorBorderSecondary: '#e8eaed',
    borderRadius: 4,
    borderRadiusSM: 2,
    borderRadiusLG: 6,
    fontFamily: 'Inter, "Segoe UI", Roboto, Arial, sans-serif',
    fontSize: 14,
    lineHeight: 1.5714,
    controlHeight: 36,
    controlHeightSM: 32,
    controlHeightLG: 40,
    boxShadow: 'none',
    boxShadowSecondary: '0 1px 2px rgba(0, 0, 0, 0.06)',
  },
  components: {
    Button: {
      controlHeight: 36,
      borderRadius: 4,
      primaryShadow: 'none',
      fontWeight: 500,
    },
    Input: {
      controlHeight: 36,
      borderRadius: 4,
      colorBorder: '#d9dde3',
    },
    Select: {
      controlHeight: 36,
      borderRadius: 4,
      colorBorder: '#d9dde3',
    },
    Table: {
      borderRadius: 4,
      headerBg: '#fafafa',
      headerColor: '#1f2328',
      headerSplitColor: '#e8eaed',
      rowHoverBg: '#f5f6f8',
      borderColor: '#d9dde3',
    },
    Card: {
      borderRadiusLG: 6,
      colorBorderSecondary: '#d9dde3',
    },
    Modal: {
      borderRadiusLG: 6,
    },
    Tabs: {
      itemSelectedColor: '#2457a6',
      inkBarColor: '#2457a6',
    },
    Tag: {
      borderRadiusSM: 2,
    },
  },
};
