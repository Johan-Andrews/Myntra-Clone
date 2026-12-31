import { Link, Stack } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme";

export default function NotFoundScreen() {
  const { palette } = useTheme();
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View style={[styles.container, { backgroundColor: palette.background }]}>
        <Text style={[styles.text, { color: palette.textPrimary }]}>
          This screen doesn&apos;t exist.
        </Text>
        <Link href="/" style={styles.link} accessibilityLabel="Go to home screen">
          <Text style={[styles.linkText, { color: palette.primary }]}>Go to home screen!</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  text: {
    fontSize: 20,
    fontWeight: "600",
  },
  link: {
    marginTop: 15,
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 12,
  },
  linkText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
