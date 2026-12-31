import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { WifiOff, AlertCircle, Inbox } from "lucide-react-native";
import { useTheme } from "@/theme";

type StateViewProps = {
  mode: "loading" | "empty" | "error" | "offline";
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
};

export function StateView({
  mode,
  title,
  message,
  actionLabel,
  onAction,
  icon,
}: StateViewProps) {
  const { palette, tokens } = useTheme();

  if (mode === "loading") {
    return (
      <View style={[styles.container, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
        {message ? (
          <Text style={[styles.message, { color: palette.textSecondary, marginTop: tokens.spacing.sm }]}>
            {message}
          </Text>
        ) : null}
      </View>
    );
  }

  const defaultIcon =
    mode === "offline" ? (
      <WifiOff size={48} color={palette.warning} />
    ) : mode === "error" ? (
      <AlertCircle size={48} color={palette.danger} />
    ) : (
      <Inbox size={48} color={palette.primary} />
    );

  const defaultTitle =
    title ||
    (mode === "offline"
      ? "You are offline"
      : mode === "error"
      ? "Something went wrong"
      : "Nothing here yet");

  return (
    <View style={[styles.container, { backgroundColor: palette.background, padding: tokens.spacing.lg }]}>
      <View style={{ marginBottom: tokens.spacing.md }}>{icon || defaultIcon}</View>
      <Text style={[styles.title, { color: palette.textPrimary }]}>{defaultTitle}</Text>
      {message ? (
        <Text style={[styles.message, { color: palette.textSecondary }]}>{message}</Text>
      ) : null}
      {onAction && actionLabel ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={[
            styles.button,
            {
              backgroundColor: palette.primary,
              borderRadius: tokens.radius.md,
              paddingHorizontal: tokens.spacing.xl,
              paddingVertical: tokens.spacing.sm,
              minHeight: tokens.layout.minTouchTarget,
              minWidth: tokens.layout.minTouchTarget,
            },
          ]}
          onPress={onAction}
        >
          <Text style={[styles.buttonText, { color: palette.textOnPrimary }]}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function OfflineBanner() {
  const { palette, tokens } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: palette.warningBg,
          borderColor: palette.warning,
          paddingHorizontal: tokens.spacing.md,
          paddingVertical: tokens.spacing.xs,
        },
      ]}
    >
      <WifiOff size={16} color={palette.warning} />
      <Text style={[styles.bannerText, { color: palette.warning, marginLeft: tokens.spacing.xs }]}>
        Offline mode: showing cached data and queuing updates
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  button: {
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "700",
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 1,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
