import React, { useCallback, useEffect, useState } from "react";
import { AppState, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import NetInfo from "@react-native-community/netinfo";
import { useAuth } from "@/context/AuthContext";
import {
  fetchRecentlyViewed,
  flushRecentlyViewedQueue,
  RecentlyViewedItem,
} from "@/services/recentlyViewed";
import { useTheme } from "@/theme";

export function RecentlyViewedStrip() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  const load = useCallback(async () => {
    const list = await fetchRecentlyViewed(user?._id);
    setItems(list);
  }, [user?._id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        load();
      }
    });

    const netSub = NetInfo.addEventListener((state) => {
      if (state.isConnected && user?._id) {
        flushRecentlyViewedQueue(user._id)
          .then((updated) => {
            if (updated) setItems(updated);
          })
          .catch(() => {});
      }
    });

    return () => {
      appSub.remove();
      netSub();
    };
  }, [load, user?._id]);

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>RECENTLY VIEWED</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
        {items.map((entry) => (
          <TouchableOpacity
            key={entry.productId}
            accessibilityRole="button"
            accessibilityLabel={`Recently viewed ${entry.product.brand} ${entry.product.name}`}
            style={[
              styles.card,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                shadowColor: palette.shadow,
              },
            ]}
            onPress={() => router.push(`/product/${entry.productId}`)}
          >
            <Image source={{ uri: entry.product.images?.[0] }} style={styles.image} />
            <View style={styles.info}>
              <Text style={[styles.brand, { color: palette.textSecondary }]} numberOfLines={1}>
                {entry.product.brand}
              </Text>
              <Text style={[styles.name, { color: palette.textPrimary }]} numberOfLines={1}>
                {entry.product.name}
              </Text>
              <Text style={[styles.price, { color: palette.textPrimary }]}>
                ₹{entry.product.price}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 15,
    paddingTop: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  scroll: {
    marginHorizontal: -15,
    paddingHorizontal: 15,
  },
  card: {
    width: 140,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 12,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  image: {
    width: "100%",
    height: 150,
  },
  info: {
    padding: 8,
  },
  brand: {
    fontSize: 12,
    marginBottom: 2,
  },
  name: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 4,
  },
  price: {
    fontSize: 14,
    fontWeight: "bold",
  },
});
