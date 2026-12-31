import { Stack } from "expo-router";
import React from "react";
import { useTheme } from "@/theme";

export default function AuthLayout() {
  const { palette } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.textPrimary,
        headerTitleStyle: { fontWeight: "bold" },
        contentStyle: { backgroundColor: palette.background },
      }}
    />
  );
}
