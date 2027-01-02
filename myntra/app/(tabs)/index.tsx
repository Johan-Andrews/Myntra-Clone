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
import { useResponsive } from "@/hooks/useResponsive";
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
  const { productColumns, isWide, containerMaxWidth, headerTopPadding } = useResponsive();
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

  const cardWidthPercent =
    productColumns === 4 ? "23.5%" : productColumns === 3 ? "31.5%" : "48%";

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      {isOffline ? <OfflineBanner /> : null}
      <View
        style={[
          styles.headerOuter,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.headerInner,
            { maxWidth: containerMaxWidth, paddingTop: headerTopPadding },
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
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.mainContainer, { maxWidth: containerMaxWidth }]}>
          <Image
            source={{
              uri: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=1200&auto=format&fit=crop",
            }}
            style={[
              styles.banner,
              isWide && styles.bannerWide,
            ]}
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
            <View style={isWide ? styles.dealsGridWide : styles.dealsColumn}>
              {deals.map((deal) => (
                <TouchableOpacity
                  key={deal.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Deal ${deal.title}`}
                  style={[styles.dealCard, isWide ? styles.dealCardWide : styles.dealCardMobile]}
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
            </View>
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
                        width: cardWidthPercent,
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        shadowColor: palette.shadow,
                      },
                    ]}
                    onPress={() => handleProductPress(item._id)}
                  >
                    <Image source={{ uri: item.images?.[0] }} style={styles.productImage} />
                    <View style={styles.productInfo}>
                      <Text
                        style={[styles.brandName, { color: palette.textSecondary }]}
                        numberOfLines={1}
                      >
                        {item.brand}
                      </Text>
                      <Text
                        style={[styles.productName, { color: palette.textPrimary }]}
                        numberOfLines={1}
                      >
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
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  headerOuter: {
    borderBottomWidth: 1,
  },
  headerInner: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingBottom: 12,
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
    height: 190,
    resizeMode: "cover",
  },
  bannerWide: {
    height: 300,
    borderRadius: 12,
    marginTop: 14,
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
    paddingHorizontal: 15,
  },
  categoryCard: {
    width: 100,
    marginRight: 16,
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
  dealsGridWide: {
    flexDirection: "row",
    gap: 16,
  },
  dealsColumn: {
    flexDirection: "row",
    gap: 12,
  },
  dealCard: {
    height: 160,
    borderRadius: 10,
    overflow: "hidden",
  },
  dealCardWide: {
    flex: 1,
    height: 200,
  },
  dealCardMobile: {
    flex: 1,
    height: 140,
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
    padding: 14,
  },
  dealTitle: {
    fontSize: 17,
    fontWeight: "bold",
  },
  productsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  productCard: {
    marginBottom: 8,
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
    aspectRatio: 0.85,
    resizeMode: "cover",
  },
  productInfo: {
    padding: 10,
  },
  brandName: {
    fontSize: 13,
    marginBottom: 2,
  },
  productName: {
    fontSize: 15,
    marginBottom: 5,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  productPrice: {
    fontSize: 15,
    fontWeight: "bold",
    marginRight: 8,
  },
  discount: {
    fontSize: 13,
    fontWeight: "600",
  },
});
