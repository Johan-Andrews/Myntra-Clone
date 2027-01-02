import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Heart, Trash2 } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useResponsive } from "@/hooks/useResponsive";

export default function Wishlist() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const { isWide, containerMaxWidth, headerTopPadding } = useResponsive();
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const fetchWishlist = useCallback(async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      setErrorMessage("");
      const res = await api.get("/wishlist");
      setWishlist(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  useFocusEffect(
    useCallback(() => {
      fetchWishlist();
    }, [fetchWishlist])
  );

  const handleDelete = async (itemId: string) => {
    try {
      await api.delete(`/wishlist/${itemId}`);
      setWishlist((prev) => prev.filter((item) => item._id !== itemId));
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    }
  };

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
              { maxWidth: containerMaxWidth, paddingTop: headerTopPadding },
            ]}
          >
            <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Wishlist</Text>
          </View>
        </View>
        <View style={styles.emptyState}>
          <Heart size={64} color={palette.primary} />
          <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
            Please login to view your wishlist
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Login to view wishlist"
            style={[styles.loginButton, { backgroundColor: palette.primary }]}
            onPress={() => router.push("/login")}
          >
            <Text style={[styles.loginButtonText, { color: palette.textOnPrimary }]}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (isLoading && wishlist.length === 0) {
    return <StateView mode="loading" message="Loading your wishlist..." />;
  }

  if (errorMessage && wishlist.length === 0) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title={isOffline ? "You are offline" : "Unable to load wishlist"}
        message={errorMessage}
        actionLabel="Retry"
        onAction={fetchWishlist}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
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
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Wishlist</Text>
        </View>
      </View>

      {wishlist.length === 0 ? (
        <StateView
          mode="empty"
          title="Your wishlist is empty"
          message="Tap the heart icon on any product to save it here."
          actionLabel="Explore Catalog"
          onAction={() => router.push("/(tabs)")}
          icon={<Heart size={48} color={palette.primary} />}
        />
      ) : (
        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          <View
            style={[
              styles.mainContainer,
              { maxWidth: containerMaxWidth },
              isWide && styles.gridWide,
            ]}
          >
            {wishlist.map((item) => (
              <TouchableOpacity
                key={item._id}
                accessibilityRole="button"
                accessibilityLabel={`View ${item.productId?.brand} ${item.productId?.name}`}
                style={[
                  styles.wishlistItem,
                  isWide && styles.wishlistItemWide,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
                onPress={() => router.push(`/product/${item.productId?._id}`)}
              >
                <Image
                  source={{ uri: item.productId?.images?.[0] }}
                  style={styles.itemImage}
                />
                <View style={styles.itemInfo}>
                  <Text style={[styles.brandName, { color: palette.textSecondary }]}>
                    {item.productId?.brand}
                  </Text>
                  <Text style={[styles.itemName, { color: palette.textPrimary }]}>
                    {item.productId?.name}
                  </Text>
                  <View style={styles.priceContainer}>
                    <Text style={[styles.price, { color: palette.textPrimary }]}>
                      ₹{item.productId?.price}
                    </Text>
                    <Text style={[styles.discount, { color: palette.primary }]}>
                      {item.productId?.discount}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.productId?.name} from wishlist`}
                  style={styles.removeButton}
                  onPress={() => handleDelete(item._id)}
                >
                  <Trash2 size={24} color={palette.danger} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}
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
  gridWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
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
  wishlistItem: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 15,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  wishlistItemWide: {
    width: "48.5%",
    marginBottom: 4,
  },
  itemImage: {
    width: 100,
    height: 120,
  },
  itemInfo: {
    flex: 1,
    padding: 15,
  },
  brandName: {
    fontSize: 14,
    marginBottom: 5,
  },
  itemName: {
    fontSize: 16,
    marginBottom: 10,
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  price: {
    fontSize: 16,
    fontWeight: "bold",
    marginRight: 10,
  },
  discount: {
    fontSize: 14,
    fontWeight: "600",
  },
  removeButton: {
    minWidth: 48,
    minHeight: 48,
    padding: 12,
    justifyContent: "center",
    alignItems: "center",
  },
});
