import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Bell, Check, Monitor, Moon, Palette, Sun } from "lucide-react-native";
import { useTheme } from "@/theme";
import { registerPushNotifications } from "@/services/notifications";
import { useAuth } from "@/context/AuthContext";
import { useResponsive } from "@/hooks/useResponsive";

export default function SettingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette, tokens, preference, availableThemes, setThemePreference } = useTheme();
  const { headerTopPadding } = useResponsive();
  const maxContentWidth = 760;
  const [pushStatus, setPushStatus] = React.useState("");

  const handleEnablePush = async () => {
    if (!user) {
      setPushStatus("Please login first to register push notifications.");
      return;
    }
    const res = await registerPushNotifications();
    if (res.status === "registered") {
      setPushStatus(`Push notifications enabled (${res.platform}).`);
    } else {
      setPushStatus(res.reason);
    }
  };

  const options = [
    {
      id: "system",
      label: "System Default",
      description: "Follows your device light or dark appearance automatically",
      icon: Monitor,
    },
    ...availableThemes.map((theme) => ({
      id: theme.id,
      label: theme.label,
      description: theme.description,
      icon: theme.id === "light" ? Sun : theme.id === "dark" ? Moon : Palette,
    })),
  ];

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.headerOuter,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.header,
            {
              maxWidth: maxContentWidth,
              paddingTop: headerTopPadding,
              paddingHorizontal: tokens.spacing.md,
            },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <ArrowLeft size={22} color={palette.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            Appearance & Settings
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.mainContainer,
            { maxWidth: maxContentWidth, padding: tokens.spacing.md },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            THEME PREFERENCE
          </Text>

          {options.map((opt) => {
            const isSelected = preference === opt.id;
            const IconComponent = opt.icon;
            return (
              <TouchableOpacity
                key={opt.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Select ${opt.label} theme`}
                onPress={() => setThemePreference(opt.id)}
                style={[
                  styles.optionCard,
                  {
                    backgroundColor: isSelected ? palette.primarySoft : palette.surface,
                    borderColor: isSelected ? palette.primary : palette.border,
                    borderRadius: tokens.radius.md,
                    padding: tokens.spacing.md,
                    marginBottom: tokens.spacing.sm,
                  },
                ]}
              >
                <View style={styles.optionLeft}>
                  <View
                    style={[
                      styles.iconBox,
                      {
                        backgroundColor: palette.surfaceSecondary,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <IconComponent
                      size={20}
                      color={isSelected ? palette.primary : palette.textPrimary}
                    />
                  </View>
                  <View style={styles.optionTextWrap}>
                    <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                      {opt.label}
                    </Text>
                    <Text style={[styles.optionDescription, { color: palette.textSecondary }]}>
                      {opt.description}
                    </Text>
                  </View>
                </View>
                {isSelected ? <Check size={20} color={palette.primary} /> : null}
              </TouchableOpacity>
            );
          })}

          <Text
            style={[
              styles.sectionTitle,
              { color: palette.textSecondary, marginTop: tokens.spacing.lg },
            ]}
          >
            PUSH NOTIFICATIONS
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Enable push notifications"
            onPress={handleEnablePush}
            style={[
              styles.optionCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                borderRadius: tokens.radius.md,
                padding: tokens.spacing.md,
              },
            ]}
          >
            <View style={styles.optionLeft}>
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: palette.primarySoft,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Bell size={20} color={palette.primary} />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionLabel, { color: palette.textPrimary }]}>
                  Order & Cart Alerts
                </Text>
                <Text style={[styles.optionDescription, { color: palette.textSecondary }]}>
                  {pushStatus || "Tap to register this device for order and cart reminders"}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  headerOuter: {
    borderBottomWidth: 1,
  },
  header: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  scroll: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  mainContainer: {
    width: "100%",
    alignSelf: "center",
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    minHeight: 64,
  },
  optionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
  },
  iconBox: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  optionDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
});
