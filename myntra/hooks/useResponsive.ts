import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const isWeb = Platform.OS === "web";
  const isTablet = width >= 640 && width < 1024;
  const isDesktop = width >= 1024;
  const isWide = width >= 768;

  const productColumns = width >= 1150 ? 4 : width >= 768 ? 3 : 2;
  const categoryColumns = width >= 1024 ? 3 : width >= 640 ? 2 : 1;
  const containerMaxWidth = 1200;
  const headerTopPadding = isWeb ? 16 : Math.max(insets.top + 8, 16);
  const bottomSafePadding = isWeb ? 16 : Math.max(insets.bottom, 12);

  return {
    width,
    height,
    isWeb,
    isMobile: width < 640,
    isTablet,
    isDesktop,
    isWide,
    productColumns,
    categoryColumns,
    containerMaxWidth,
    headerTopPadding,
    bottomSafePadding,
    insets,
  };
}
