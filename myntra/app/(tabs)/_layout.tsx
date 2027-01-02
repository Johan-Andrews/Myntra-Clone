import { Tabs } from "expo-router";
import React from "react";
import { Chrome, Heart, Search, ShoppingBag, User } from "lucide-react-native";
import { useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";

export default function TabLayout() {
  const { palette } = useTheme();
  const { bottomSafePadding, isWide } = useResponsive();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.tabActive,
        tabBarInactiveTintColor: palette.tabInactive,
        tabBarStyle: {
          backgroundColor: palette.tabBarBackground,
          borderTopColor: palette.tabBarBorder,
          height: 58 + (bottomSafePadding > 12 ? bottomSafePadding - 8 : 0),
          paddingBottom: Math.max(bottomSafePadding - 6, 6),
          paddingTop: 4,
          justifyContent: isWide ? "center" : undefined,
        },
        tabBarItemStyle: isWide ? { maxWidth: 160 } : undefined,
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarAccessibilityLabel: "Home tab",
          tabBarIcon: ({ color, size }) => <Chrome size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="categories"
        options={{
          title: "Categories",
          tabBarAccessibilityLabel: "Categories tab",
          tabBarIcon: ({ color, size }) => <Search size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="wishlist"
        options={{
          title: "Wishlist",
          tabBarAccessibilityLabel: "Wishlist tab",
          tabBarIcon: ({ color, size }) => <Heart size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bag"
        options={{
          title: "Bag",
          tabBarAccessibilityLabel: "Shopping bag tab",
          tabBarIcon: ({ color, size }) => <ShoppingBag size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarAccessibilityLabel: "Profile tab",
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
