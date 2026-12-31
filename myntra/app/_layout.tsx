import {
  DarkTheme as NavDarkTheme,
  DefaultTheme as NavLightTheme,
  ThemeProvider as NavigationThemeProvider,
} from "@react-navigation/native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo } from "react";
import "react-native-reanimated";
import { AuthProvider } from "@/context/AuthContext";
import { AppThemeProvider, useTheme } from "@/theme";
import "@/services/recentlyViewed";

// Prevent the splash screen from auto-hiding until fonts and persisted theme finish loading.
SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { palette, isDark, isThemeLoaded } = useTheme();
  const [fontsLoaded] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  const ready = fontsLoaded && isThemeLoaded;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  const navigationTheme = useMemo(() => {
    const base = isDark ? NavDarkTheme : NavLightTheme;
    return {
      ...base,
      dark: isDark,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.background,
        card: palette.surface,
        text: palette.textPrimary,
        border: palette.border,
        notification: palette.primary,
      },
    };
  }, [isDark, palette]);

  if (!ready) {
    return null;
  }

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <AuthProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: palette.background },
            headerStyle: { backgroundColor: palette.surface },
            headerTintColor: palette.textPrimary,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="product/[id]" />
          <Stack.Screen name="checkout" />
          <Stack.Screen name="orders" />
          <Stack.Screen name="payments" />
          <Stack.Screen name="settings" />
        </Stack>
        <StatusBar style={palette.statusBarStyle} />
      </AuthProvider>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <RootNavigator />
    </AppThemeProvider>
  );
}
