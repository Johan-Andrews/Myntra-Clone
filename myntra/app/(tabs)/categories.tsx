import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Search, X } from "lucide-react-native";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";

export default function CategoriesScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [categories, setCategories] = useState<any[]>([]);

  const fetchCategories = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");
      const cat = await api.get("/category");
      setCategories(Array.isArray(cat.data) ? cat.data : []);
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  if (isLoading && categories.length === 0) {
    return <StateView mode="loading" message="Loading categories..." />;
  }

  if (errorMessage && categories.length === 0) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title={isOffline ? "You are offline" : "Unable to load categories"}
        message={errorMessage}
        actionLabel="Retry"
        onAction={fetchCategories}
      />
    );
  }

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    setSelectedCategory(null);
    setSelectedSubcategory(null);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setSelectedCategory(null);
    setSelectedSubcategory(null);
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedSubcategory(null);
    setSearchQuery("");
  };

  const handleSubcategorySelect = (subcategoryName: string) => {
    setSelectedSubcategory((prev) => (prev === subcategoryName ? null : subcategoryName));
    setSearchQuery("");
  };

  const queryLower = searchQuery.toLowerCase();
  const filteredCategories = categories.filter(
    (category) =>
      category.name.toLowerCase().includes(queryLower) ||
      (category.subcategory || []).some((sub: string) =>
        sub.toLowerCase().includes(queryLower)
      ) ||
      (category.productId || []).some(
        (product: any) =>
          product?.name?.toLowerCase().includes(queryLower) ||
          product?.brand?.toLowerCase().includes(queryLower)
      )
  );

  const selectedCategoryData = selectedCategory
    ? categories.find((cat) => cat._id === selectedCategory)
    : null;

  const displayedProducts = (selectedCategoryData?.productId || []).filter((p: any) => {
    if (!p) return false;
    if (!selectedSubcategory) return true;
    return !p.subcategory || p.subcategory.toLowerCase() === selectedSubcategory.toLowerCase();
  });

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      {isOffline ? <OfflineBanner /> : null}
      <View
        style={[
          styles.header,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Categories</Text>
      </View>

      <View
        style={[
          styles.searchContainer,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.searchInputContainer,
            { backgroundColor: palette.surfaceSecondary, borderColor: palette.border },
          ]}
        >
          <Search size={20} color={palette.textMuted} style={styles.searchIcon} />
          <TextInput
            accessibilityLabel="Search categories and products"
            style={[styles.searchInput, { color: palette.textPrimary }]}
            placeholder="Search for products, brands and more"
            placeholderTextColor={palette.textMuted}
            value={searchQuery}
            onChangeText={handleSearch}
          />
          {searchQuery !== "" ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearButton}
              onPress={clearSearch}
            >
              <X size={20} color={palette.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView style={styles.content}>
        {!selectedCategory && filteredCategories.length === 0 ? (
          <View style={styles.emptyWrap}>
            <StateView
              mode="empty"
              title="No matching categories"
              message="Try clearing your search filter."
              actionLabel={searchQuery ? "Clear Search" : undefined}
              onAction={searchQuery ? clearSearch : undefined}
            />
          </View>
        ) : null}

        {!selectedCategory && filteredCategories.length > 0 ? (
          <View style={styles.categoriesGrid}>
            {filteredCategories.map((category) => (
              <TouchableOpacity
                key={category._id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${category.name} category`}
                style={[
                  styles.categoryCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
                onPress={() => handleCategorySelect(category._id)}
              >
                <Image source={{ uri: category.image }} style={styles.categoryImage} />
                <View style={styles.categoryInfo}>
                  <Text style={[styles.categoryName, { color: palette.textPrimary }]}>
                    {category.name}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.subcategories}>
                      {category?.subcategory?.map((sub: string, index: number) => (
                        <TouchableOpacity
                          key={index}
                          accessibilityRole="button"
                          accessibilityLabel={`Filter by ${sub}`}
                          style={[
                            styles.subcategoryTag,
                            { backgroundColor: palette.surfaceSecondary },
                          ]}
                          onPress={() => {
                            handleCategorySelect(category._id);
                            setSelectedSubcategory(sub);
                          }}
                        >
                          <Text style={[styles.subcategoryText, { color: palette.textSecondary }]}>
                            {sub}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {selectedCategoryData ? (
          <View style={styles.categoryDetail}>
            <View style={styles.categoryHeader}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Back to categories"
                style={styles.backButton}
                onPress={() => setSelectedCategory(null)}
              >
                <Text style={[styles.backButtonText, { color: palette.primary }]}>
                  ← Back to Categories
                </Text>
              </TouchableOpacity>
              <Text style={[styles.categoryTitle, { color: palette.textPrimary }]}>
                {selectedCategoryData.name}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.subcategoriesScroll}
            >
              {(selectedCategoryData.subcategory || []).map((sub: string, index: number) => {
                const active = selectedSubcategory === sub;
                return (
                  <TouchableOpacity
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter ${sub}`}
                    style={[
                      styles.subcategoryButton,
                      {
                        backgroundColor: active ? palette.primary : palette.surfaceSecondary,
                      },
                    ]}
                    onPress={() => handleSubcategorySelect(sub)}
                  >
                    <Text
                      style={[
                        styles.subcategoryButtonText,
                        { color: active ? palette.textOnPrimary : palette.textPrimary },
                      ]}
                    >
                      {sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.productsGrid}>
              {displayedProducts.map((product: any) => (
                <TouchableOpacity
                  key={product._id}
                  accessibilityRole="button"
                  accessibilityLabel={`${product.brand} ${product.name}`}
                  style={[
                    styles.productCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      shadowColor: palette.shadow,
                    },
                  ]}
                  onPress={() => router.push(`/product/${product._id}`)}
                >
                  <Image source={{ uri: product.images?.[0] }} style={styles.productImage} />
                  <View style={styles.productInfo}>
                    <Text style={[styles.brandName, { color: palette.textSecondary }]}>
                      {product.brand}
                    </Text>
                    <Text style={[styles.productName, { color: palette.textPrimary }]}>
                      {product.name}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={[styles.price, { color: palette.textPrimary }]}>
                        ₹{product.price}
                      </Text>
                      <Text style={[styles.discount, { color: palette.primary }]}>
                        {product.discount}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 15,
    paddingTop: 50,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  searchContainer: {
    padding: 15,
    borderBottomWidth: 1,
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    minHeight: 48,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    minHeight: 44,
  },
  clearButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    flex: 1,
  },
  emptyWrap: {
    minHeight: 300,
  },
  categoriesGrid: {
    padding: 15,
  },
  categoryCard: {
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 15,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  categoryImage: {
    width: "100%",
    height: 150,
  },
  categoryInfo: {
    padding: 15,
  },
  categoryName: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 10,
  },
  subcategories: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  subcategoryTag: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 15,
    marginRight: 8,
    marginBottom: 8,
  },
  subcategoryText: {
    fontSize: 14,
  },
  categoryDetail: {
    flex: 1,
    padding: 15,
  },
  categoryHeader: {
    marginBottom: 15,
  },
  backButton: {
    minHeight: 44,
    justifyContent: "center",
    alignSelf: "flex-start",
    marginBottom: 4,
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  categoryTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  subcategoriesScroll: {
    marginBottom: 15,
  },
  subcategoryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 20,
    marginRight: 10,
  },
  subcategoryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  productsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  productCard: {
    width: "48%",
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 15,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  productImage: {
    width: "100%",
    height: 200,
    resizeMode: "cover",
  },
  productInfo: {
    padding: 10,
  },
  brandName: {
    fontSize: 14,
    marginBottom: 4,
  },
  productName: {
    fontSize: 16,
    marginBottom: 8,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  price: {
    fontSize: 16,
    fontWeight: "bold",
    marginRight: 8,
  },
  discount: {
    fontSize: 14,
    fontWeight: "600",
  },
});
