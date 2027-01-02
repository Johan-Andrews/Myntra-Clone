import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import {
  ChevronRight,
  CreditCard,
  Heart,
  LogOut,
  Package,
  Palette,
  Settings,
  User,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";

const menuItems = [
  { icon: Package, label: "Orders", route: "/orders" },
  { icon: Heart, label: "Wishlist", route: "/wishlist" },
  { icon: CreditCard, label: "My Transactions", route: "/payments" },
  { icon: Settings, label: "Appearance & Settings", route: "/settings" },
];

export default function Profile() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { palette, tokens, preference, availableThemes, setThemePreference } = useTheme();
  const { headerTopPadding } = useResponsive();
  const maxContentWidth = 760;

  const handleLogout = async () => {
    await logout();
    router.replace("/");
  };

  const themeChips = [
    { id: "system", label: "System" },
    ...availableThemes.map((t) => ({ id: t.id, label: t.label })),
  ];

  const renderThemeSwitcher = () => (
    <View
      style={[
        styles.themeSection,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          borderRadius: tokens.radius.md,
        },
      ]}
    >
      <View style={styles.themeHeaderRow}>
        <Palette size={20} color={palette.primary} />
        <Text style={[styles.themeTitle, { color: palette.textPrimary }]}>Theme</Text>
      </View>
      <View style={styles.themeChipsRow}>
        {themeChips.map((chip) => {
          const active = preference === chip.id;
          return (
            <TouchableOpacity
              key={chip.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Switch theme to ${chip.label}`}
              onPress={() => setThemePreference(chip.id)}
              style={[
                styles.themeChip,
                {
                  backgroundColor: active ? palette.primary : palette.surfaceSecondary,
                  borderColor: active ? palette.primary : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeChipText,
                  { color: active ? palette.textOnPrimary : palette.textPrimary },
                ]}
              >
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  if (!user) {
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
              styles.headerInner,
              { maxWidth: maxContentWidth, paddingTop: headerTopPadding },
            ]}
          >
            <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Profile</Text>
          </View>
        </View>
        <ScrollView style={styles.content} contentContainerStyle={styles.guestContent}>
          <View style={[styles.mainContainer, { maxWidth: maxContentWidth }]}>
            <View style={styles.emptyState}>
              <User size={64} color={palette.primary} />
              <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
                Please login to view your profile
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Login to your account"
                style={[styles.loginButton, { backgroundColor: palette.primary }]}
                onPress={() => router.push("/login")}
              >
                <Text style={[styles.loginButtonText, { color: palette.textOnPrimary }]}>LOGIN</Text>
              </TouchableOpacity>
            </View>
            {renderThemeSwitcher()}
          </View>
        </ScrollView>
      </View>
    );
  }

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
            styles.headerInner,
            { maxWidth: maxContentWidth, paddingTop: headerTopPadding },
          ]}
        >
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Profile</Text>
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.mainContainer, { maxWidth: maxContentWidth }]}>
          <View
            style={[
              styles.userInfo,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
              <User size={40} color={palette.textOnPrimary} />
            </View>
            <View style={styles.userDetails}>
              <Text style={[styles.userName, { color: palette.textPrimary }]}>{user.name}</Text>
              <Text style={[styles.userEmail, { color: palette.textSecondary }]}>{user.email}</Text>
            </View>
          </View>

          <View
            style={[
              styles.menuSection,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            {menuItems.map((item) => (
              <TouchableOpacity
                key={item.route}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.label}`}
                style={[
                  styles.menuItem,
                  { backgroundColor: palette.surface, borderBottomColor: palette.border },
                ]}
                onPress={() => router.push(item.route as any)}
              >
                <View style={styles.menuItemLeft}>
                  <item.icon size={24} color={palette.textPrimary} />
                  <Text style={[styles.menuItemLabel, { color: palette.textPrimary }]}>
                    {item.label}
                  </Text>
                </View>
                <ChevronRight size={24} color={palette.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.themeWrap}>{renderThemeSwitcher()}</View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Logout"
            style={[
              styles.logoutButton,
              { backgroundColor: palette.surface, borderColor: palette.danger },
            ]}
            onPress={handleLogout}
          >
            <LogOut size={24} color={palette.danger} />
            <Text style={[styles.logoutText, { color: palette.danger }]}>Logout</Text>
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
  headerInner: {
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 15,
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  mainContainer: {
    width: "100%",
    alignSelf: "center",
    padding: 15,
  },
  guestContent: {
    flexGrow: 1,
    paddingBottom: 32,
    justifyContent: "center",
  },
  emptyState: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 18,
    marginTop: 20,
    marginBottom: 20,
    textAlign: "center",
  },
  loginButton: {
    paddingHorizontal: 40,
    paddingVertical: 14,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 10,
  },
  loginButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: "center",
    alignItems: "center",
  },
  userDetails: {
    marginLeft: 15,
    flex: 1,
  },
  userName: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
  },
  menuSection: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    paddingVertical: 14,
    minHeight: 52,
    borderBottomWidth: 1,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  menuItemLabel: {
    fontSize: 16,
    marginLeft: 15,
  },
  themeWrap: {
    marginTop: 14,
  },
  themeSection: {
    padding: 15,
    borderWidth: 1,
  },
  themeHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  themeTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginLeft: 8,
  },
  themeChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  themeChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  themeChipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    marginTop: 16,
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 48,
  },
  logoutText: {
    marginLeft: 10,
    fontSize: 16,
    fontWeight: "bold",
  },
});
