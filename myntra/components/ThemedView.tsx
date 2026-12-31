import { View, type ViewProps } from "react-native";
import { useTheme } from "@/theme";

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
};

export function ThemedView({ style, lightColor, darkColor, ...otherProps }: ThemedViewProps) {
  const { palette, isDark } = useTheme();
  const overrideColor = isDark ? darkColor : lightColor;
  const backgroundColor = overrideColor ?? palette.background;

  return <View style={[{ backgroundColor }, style]} {...otherProps} />;
}
