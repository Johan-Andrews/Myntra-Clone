import { lightPalette } from "@/theme/palettes/light";
import { darkPalette } from "@/theme/palettes/dark";

export const Colors = {
  light: {
    text: lightPalette.textPrimary,
    background: lightPalette.background,
    tint: lightPalette.primary,
    icon: lightPalette.textMuted,
    tabIconDefault: lightPalette.tabInactive,
    tabIconSelected: lightPalette.tabActive,
  },
  dark: {
    text: darkPalette.textPrimary,
    background: darkPalette.background,
    tint: darkPalette.primary,
    icon: darkPalette.textMuted,
    tabIconDefault: darkPalette.tabInactive,
    tabIconSelected: darkPalette.tabActive,
  },
};
