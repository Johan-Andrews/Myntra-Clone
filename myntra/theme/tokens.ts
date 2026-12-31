export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "400" as const },
  bodySmall: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" as const },
  bodySemiBold: { fontSize: 16, lineHeight: 24, fontWeight: "600" as const },
  subtitle: { fontSize: 18, lineHeight: 24, fontWeight: "700" as const },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "700" as const },
  hero: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const },
} as const;

export const layout = {
  minTouchTarget: 44,
} as const;

export type ThemePalette = {
  id: string;
  label: string;
  description: string;
  isDark: boolean;
  statusBarStyle: "light" | "dark";
  background: string;
  surface: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnPrimary: string;
  primary: string;
  primarySoft: string;
  danger: string;
  dangerBg: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  overlay: string;
  overlayText: string;
  shadow: string;
  tabBarBackground: string;
  tabBarBorder: string;
  tabActive: string;
  tabInactive: string;
};

export const tokens = {
  spacing,
  radius,
  typography,
  layout,
} as const;
