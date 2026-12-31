import { Colors } from "@/constants/Colors";
import { useTheme } from "@/theme";

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark
) {
  const { palette, isDark } = useTheme();
  const colorFromProps = isDark ? props.dark : props.light;
  if (colorFromProps) {
    return colorFromProps;
  }

  switch (colorName) {
    case "background":
      return palette.background;
    case "text":
      return palette.textPrimary;
    case "tint":
    case "tabIconSelected":
      return palette.primary;
    case "icon":
    case "tabIconDefault":
      return palette.textMuted;
    default:
      return palette.textPrimary;
  }
}
