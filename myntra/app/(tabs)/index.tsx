import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { ChevronRight, Search } from "lucide-react-native";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { RecommendationsSection } from "@/components/RecommendationsSection";

const deals = [
  {
    id: 1,
    title: "Under ₹599",
    image:
      "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=500&auto=format&fit=crop",
  },
  {
    id: 2,
    title: "40-70% Off",
    image:
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500&auto=format&fit=crop",
  },
];

export default function Home() {
  const router = useRouter();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  const fetchCatalog = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");
      const [catRes, prodRes] = await Promise.all([
        api.get("/category"),
        api.get("/product"),
      ]);
      setCategories(Array.isArray(catRes.data) ? catRes.data : []);
      setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const handleProductPress = (productId: string) => {
    router.push(`/product/${productId}`);
  };

  if (isLoading && products.length === 0) {
    return <StateView mode="loading" message="Loading catalog..." />;
  }

  if (errorMessage && products.length === 0) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title={isOffline ? "You are offline" : "Unable to load store"}
        message={errorMessage}
        actionLabel="Retry"
        onAction={fetchCatalog}
      />
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: palette.background }]}>
      {isOffline ? <OfflineBanner /> : null}
      <View
        style={[
          styles.header,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Text style={[styles.logo, { color: palette.textPrimary }]}>MYNTRA</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Search categories and products"
          style={styles.searchButton}
          onPress={() => router.push("/(tabs)/categories")}
        >
          <Search size={24} color={palette.textPrimary} />
        </TouchableOpacity>
      </View>

      <Image
        source={{
          uri: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&auto=format&fit=crop",
        }}
        style={styles.banner}
      />

      <RecentlyViewedStrip />
      <RecommendationsSection title="YOU MAY ALSO LIKE" />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            SHOP BY CATEGORY
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="View all categories"
            style={styles.viewAll}
            onPress={() => router.push("/(tabs)/categories")}
          >
            <Text style={[styles.viewAllText, { color: palette.primary }]}>View All</Text>
            <ChevronRight size={20} color={palette.primary} />
          </TouchableOpacity>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoriesScroll}
        >
          {categories.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
              No categories available
            </Text>
          ) : (
            categories.map((category) => (
              <TouchableOpacity
                key={category._id}
                accessibilityRole="button"
                accessibilityLabel={`Browse ${category.name}`}
                style={styles.categoryCard}
                onPress={() => router.push("/(tabs)/categories")}
              >
                <Image source={{ uri: category.image }} style={styles.categoryImage} />
                <Text style={[styles.categoryName, { color: palette.textPrimary }]}>
                  {category.name}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            DEALS OF THE DAY
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.dealsScroll}
        >
          {deals.map((deal) => (
            <TouchableOpacity
              key={deal.id}
              accessibilityRole="button"
              accessibilityLabel={`Deal ${deal.title}`}
              style={styles.dealCard}
              onPress={() => router.push("/(tabs)/categories")}
            >
              <Image source={{ uri: deal.image }} style={styles.dealImage} />
              <View style={[styles.dealOverlay, { backgroundColor: palette.overlay }]}>
                <Text style={[styles.dealTitle, { color: palette.overlayText }]}>
                  {deal.title}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            TRENDING NOW
          </Text>
        </View>
        {products.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
            No products available
          </Text>
        ) : (
          <View style={styles.productsGrid}>
            {products.map((item) => (
              <TouchableOpacity
                key={item._id}
                accessibilityRole="button"
                accessibilityLabel={`${item.brand} ${item.name}, ₹${item.price}`}
                style={[
                  styles.productCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
                onPress={() => handleProductPress(item._id)}
              >
                <Image source={{ uri: item.images?.[0] }} style={styles.productImage} />
                <View style={styles.productInfo}>
                  <Text style={[styles.brandName, { color: palette.textSecondary }]}>
                    {item.brand}
                  </Text>
                  <Text style={[styles.productName, { color: palette.textPrimary }]}>
                    {item.name}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={[styles.productPrice, { color: palette.textPrimary }]}>
                      ₹{item.price}
                    </Text>
                    <Text style={[styles.discount, { color: palette.primary }]}>
                      {item.discount}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    paddingTop: 50,
    borderBottomWidth: 1,
  },
  emptyText: {
    textAlign: "center",
    marginTop: 20,
    fontSize: 16,
  },
  logo: {
    fontSize: 24,
    fontWeight: "bold",
  },
  searchButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  banner: {
    width: "100%",
    height: 200,
    resizeMode: "cover",
  },
  section: {
    padding: 15,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
  },
  viewAll: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 4,
  },
  viewAllText: {
    marginRight: 4,
    fontWeight: "600",
  },
  categoriesScroll: {
    marginHorizontal: -15,
  },
  categoryCard: {
    width: 100,
    marginHorizontal: 8,
    minHeight: 44,
  },
  categoryImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  categoryName: {
    textAlign: "center",
    marginTop: 8,
    fontSize: 14,
  },
  dealsScroll: {
    marginHorizontal: -15,
  },
  dealCard: {
    width: 280,
    height: 150,
    marginHorizontal: 8,
    borderRadius: 10,
    overflow: "hidden",
  },
  dealImage: {
    width: "100%",
    height: "100%",
  },
  dealOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 15,
  },
  dealTitle: {
    fontSize: 18,
    fontWeight: "bold",
  },
  productsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -6,
  },
  productCard: {
    width: "48%",
    marginHorizontal: "1%",
    marginBottom: 15,
    borderRadius: 10,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  productImage: {
    width: "100%",
    height: 200,
  },
  productInfo: {
    padding: 10,
  },
  brandName: {
    fontSize: 14,
    marginBottom: 2,
  },
  productName: {
    fontSize: 16,
    marginBottom: 5,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  productPrice: {
    fontSize: 16,
    fontWeight: "bold",
    marginRight: 8,
  },
  discount: {
    fontSize: 14,
    fontWeight: "600",
  },
});
