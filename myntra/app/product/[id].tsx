import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Heart, ShoppingBag } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useResponsive } from "@/hooks/useResponsive";
import { recordRecentlyViewed } from "@/services/recentlyViewed";
import { RecommendationsSection } from "@/components/RecommendationsSection";

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const { width, isWide, containerMaxWidth, headerTopPadding } = useResponsive();
  const { user } = useAuth();
  const [selectedSize, setSelectedSize] = useState("");
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [carouselWidth, setCarouselWidth] = useState(Math.min(width, 520));
  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const scrollViewRef = useRef<ScrollView>(null);
  const currentIndexRef = useRef(0);
  const [product, setProduct] = useState<any>(null);
  const [isWishlist, setIsWishlist] = useState(false);

  const fetchProduct = useCallback(async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      setErrorMessage("");
      const res = await api.get(`/product/${id}`);
      setProduct(res.data);
      if (res.data?._id) {
        recordRecentlyViewed(res.data, user?._id).catch(() => {});
      }
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, [id, user?._id]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  useEffect(() => {
    if (!product?.images?.length) return;
    const timer = setInterval(() => {
      if (!scrollViewRef.current || carouselWidth <= 0) return;
      const nextIndex = (currentIndexRef.current + 1) % product.images.length;
      currentIndexRef.current = nextIndex;
      scrollViewRef.current.scrollTo({ x: nextIndex * carouselWidth, animated: true });
      setCurrentImageIndex(nextIndex);
    }, 3000);
    return () => clearInterval(timer);
  }, [product, carouselWidth]);

  const handleAddWishlist = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    try {
      await api.post("/wishlist", { productId: id });
      setIsWishlist(true);
      setFeedbackMessage("Added to wishlist");
    } catch (error) {
      setFeedbackMessage(extractApiError(error).message);
    }
  };

  const handleAddToBag = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!selectedSize) {
      setFeedbackMessage("Please select a size first.");
      return;
    }
    try {
      setSubmitting(true);
      setFeedbackMessage("");
      await api.post(
        "/bag",
        {
          productId: id,
          size: selectedSize,
          quantity: 1,
        },
        {
          headers: {
            "Idempotency-Key": `add-${user._id}-${id}-${selectedSize}-${Date.now()}`,
          },
        }
      );
      router.push("/bag");
    } catch (error) {
      setFeedbackMessage(extractApiError(error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleScroll = (event: any) => {
    const offset = event.nativeEvent.contentOffset;
    const imageIndex = Math.round(offset.x / Math.max(carouselWidth, 1));
    currentIndexRef.current = imageIndex;
    setCurrentImageIndex(imageIndex);
  };

  if (isLoading) {
    return <StateView mode="loading" message="Loading product details..." />;
  }

  if (errorMessage || !product) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title="Product not found"
        message={errorMessage || "Unable to load this product."}
        actionLabel="Retry"
        onAction={fetchProduct}
      />
    );
  }

  const renderAddToBagButton = () => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Add to bag"
      style={[styles.addToBagButton, { backgroundColor: palette.primary }]}
      onPress={handleAddToBag}
      disabled={submitting}
    >
      {submitting ? (
        <ActivityIndicator size="small" color={palette.textOnPrimary} />
      ) : (
        <>
          <ShoppingBag size={20} color={palette.textOnPrimary} />
          <Text style={[styles.addToBagText, { color: palette.textOnPrimary }]}>ADD TO BAG</Text>
        </>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.topBarOuter,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.topBar,
            { maxWidth: containerMaxWidth, paddingTop: headerTopPadding },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <ArrowLeft size={22} color={palette.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.topBarTitle, { color: palette.textPrimary }]} numberOfLines={1}>
            {product.brand} — {product.name}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.mainContainer, { maxWidth: containerMaxWidth }]}>
          <View style={[styles.detailLayout, isWide && styles.detailLayoutWide]}>
            <View
              style={[styles.carouselContainer, isWide && styles.carouselWide]}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0 && w !== carouselWidth) {
                  setCarouselWidth(w);
                }
              }}
            >
              <ScrollView
                ref={scrollViewRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={handleScroll}
                scrollEventThrottle={16}
              >
                {(product.images || []).map((image: string, index: number) => (
                  <Image
                    key={index}
                    source={{ uri: image }}
                    style={[
                      styles.productImage,
                      { width: carouselWidth, height: isWide ? 480 : 380 },
                    ]}
                    resizeMode="cover"
                  />
                ))}
              </ScrollView>
              <View style={styles.pagination}>
                {(product.images || []).map((_: string, index: number) => (
                  <View
                    key={index}
                    style={[
                      styles.paginationDot,
                      {
                        backgroundColor:
                          currentImageIndex === index
                            ? palette.primary
                            : palette.surfaceSecondary,
                      },
                      currentImageIndex === index && styles.paginationDotActive,
                    ]}
                  />
                ))}
              </View>
            </View>

            <View style={[styles.content, isWide && styles.contentWide]}>
              <View style={styles.header}>
                <View style={styles.titleBlock}>
                  <Text style={[styles.brand, { color: palette.textSecondary }]}>
                    {product.brand}
                  </Text>
                  <Text style={[styles.name, { color: palette.textPrimary }]}>{product.name}</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={isWishlist ? "Saved in wishlist" : "Add to wishlist"}
                  style={styles.wishlistButton}
                  onPress={handleAddWishlist}
                >
                  <Heart
                    size={24}
                    color={isWishlist ? palette.primary : palette.textMuted}
                    fill={isWishlist ? palette.primary : "none"}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.priceContainer}>
                <Text style={[styles.price, { color: palette.textPrimary }]}>₹{product.price}</Text>
                <Text style={[styles.discount, { color: palette.primary }]}>
                  {product.discount}
                </Text>
              </View>

              <Text style={[styles.description, { color: palette.textSecondary }]}>
                {product.description}
              </Text>

              {feedbackMessage ? (
                <View
                  accessibilityRole="alert"
                  style={[
                    styles.feedbackBox,
                    { backgroundColor: palette.primarySoft, borderColor: palette.primary },
                  ]}
                >
                  <Text style={[styles.feedbackText, { color: palette.primary }]}>
                    {feedbackMessage}
                  </Text>
                </View>
              ) : null}

              <View style={styles.sizeSection}>
                <Text style={[styles.sizeTitle, { color: palette.textPrimary }]}>Select Size</Text>
                <View style={styles.sizeGrid}>
                  {(product.sizes || []).map((size: string) => {
                    const selected = selectedSize === size;
                    return (
                      <TouchableOpacity
                        key={size}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Select size ${size}`}
                        style={[
                          styles.sizeButton,
                          {
                            borderColor: selected ? palette.primary : palette.border,
                            backgroundColor: selected ? palette.primarySoft : palette.surface,
                          },
                        ]}
                        onPress={() => setSelectedSize(size)}
                      >
                        <Text
                          style={[
                            styles.sizeText,
                            { color: selected ? palette.primary : palette.textPrimary },
                          ]}
                        >
                          {size}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {isWide ? <View style={styles.inlineAction}>{renderAddToBagButton()}</View> : null}
            </View>
          </View>

          <RecommendationsSection productId={String(id)} title="YOU MAY ALSO LIKE" />
        </View>
      </ScrollView>

      {!isWide ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          {renderAddToBagButton()}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  topBarOuter: {
    borderBottomWidth: 1,
  },
  topBar: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    paddingHorizontal: 12,
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: "700",
    flex: 1,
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
  detailLayout: {
    flexDirection: "column",
  },
  detailLayoutWide: {
    flexDirection: "row",
    padding: 20,
    gap: 28,
    alignItems: "flex-start",
  },
  carouselContainer: {
    position: "relative",
    width: "100%",
  },
  carouselWide: {
    width: "48%",
    maxWidth: 520,
    borderRadius: 12,
    overflow: "hidden",
  },
  productImage: {
    height: 380,
  },
  pagination: {
    position: "absolute",
    bottom: 16,
    flexDirection: "row",
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  paginationDotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  content: {
    padding: 20,
  },
  contentWide: {
    flex: 1,
    padding: 0,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  titleBlock: {
    flex: 1,
    paddingRight: 10,
  },
  brand: {
    fontSize: 16,
    marginBottom: 5,
  },
  name: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 10,
  },
  wishlistButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  price: {
    fontSize: 22,
    fontWeight: "bold",
    marginRight: 10,
  },
  discount: {
    fontSize: 16,
    fontWeight: "600",
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 20,
  },
  feedbackBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 16,
  },
  feedbackText: {
    fontSize: 14,
    fontWeight: "600",
  },
  sizeSection: {
    marginBottom: 20,
  },
  sizeTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 10,
  },
  sizeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  sizeButton: {
    minWidth: 56,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 28,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  sizeText: {
    fontSize: 16,
    fontWeight: "600",
  },
  inlineAction: {
    marginTop: 8,
    maxWidth: 340,
  },
  footer: {
    padding: 15,
    borderTopWidth: 1,
  },
  addToBagButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    padding: 15,
    minHeight: 48,
    borderRadius: 10,
    gap: 10,
  },
  addToBagText: {
    fontSize: 16,
    fontWeight: "bold",
  },
});
