import React, { useCallback, useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { api } from "@/services/api";
import { useTheme } from "@/theme";

type RecommendationsSectionProps = {
  productId?: string;
  title?: string;
  limit?: number;
};

export function RecommendationsSection({
  productId,
  title = "YOU MAY ALSO LIKE",
  limit = 10,
}: RecommendationsSectionProps) {
  const router = useRouter();
  const { palette } = useTheme();
  const [items, setItems] = useState<any[]>([]);

  const fetchRecs = useCallback(async () => {
    try {
      const params: Record<string, string | number> = { limit };
      if (productId) params.productId = productId;
      const res = await api.get("/recommendations", { params });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {
      // Non-blocking section on home/bag/product pages
    }
  }, [productId, limit]);

  useEffect(() => {
    fetchRecs();
  }, [fetchRecs]);

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
        {items.map((item) => (
          <TouchableOpacity
            key={item._id}
            accessibilityRole="button"
            accessibilityLabel={`Recommended ${item.brand} ${item.name}, ₹${item.price}`}
            style={[
              styles.card,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                shadowColor: palette.shadow,
              },
            ]}
            onPress={() => router.push(`/product/${item._id}`)}
          >
            <Image source={{ uri: item.images?.[0] }} style={styles.image} />
            <View style={styles.info}>
              <Text style={[styles.brand, { color: palette.textSecondary }]} numberOfLines={1}>
                {item.brand}
              </Text>
              <Text style={[styles.name, { color: palette.textPrimary }]} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.priceRow}>
                <Text style={[styles.price, { color: palette.textPrimary }]}>₹{item.price}</Text>
                {item.discount ? (
                  <Text style={[styles.discount, { color: palette.primary }]} numberOfLines={1}>
                    {item.discount}
                  </Text>
                ) : null}
              </View>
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
    paddingVertical: 15,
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
    width: 150,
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
    height: 165,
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
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  price: {
    fontSize: 14,
    fontWeight: "bold",
  },
  discount: {
    fontSize: 12,
    fontWeight: "600",
  },
});
