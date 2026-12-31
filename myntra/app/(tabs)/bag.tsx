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
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";

export default function Bag() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [bag, setBag] = useState<any[]>([]);

  const fetchBag = useCallback(async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      setErrorMessage("");
      const res = await api.get("/bag");
      const items = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data)
        ? res.data
        : [];
      setBag(items);
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchBag();
  }, [fetchBag]);

  useFocusEffect(
    useCallback(() => {
      fetchBag();
    }, [fetchBag])
  );

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: palette.background }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}
        >
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Shopping Bag</Text>
        </View>
        <View style={styles.emptyState}>
          <ShoppingBag size={64} color={palette.primary} />
          <Text style={[styles.emptyTitle, { color: palette.textPrimary }]}>
            Please login to view your bag
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Login to view bag"
            style={[styles.loginButton, { backgroundColor: palette.primary }]}
            onPress={() => router.push("/login")}
          >
            <Text style={[styles.loginButtonText, { color: palette.textOnPrimary }]}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (isLoading && bag.length === 0) {
    return <StateView mode="loading" message="Loading shopping bag..." />;
  }

  if (errorMessage && bag.length === 0) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title={isOffline ? "You are offline" : "Unable to load bag"}
        message={errorMessage}
        actionLabel="Retry"
        onAction={fetchBag}
      />
    );
  }

  const total = bag.reduce(
    (sum, item) => sum + (item.productId?.price ?? 0) * (item.quantity ?? 1),
    0
  );

  const handleDelete = async (itemId: string) => {
    try {
      await api.delete(`/bag/${itemId}`);
      await fetchBag();
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      {isOffline ? <OfflineBanner /> : null}
      <View
        style={[
          styles.header,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Shopping Bag</Text>
      </View>

      {bag.length === 0 ? (
        <StateView
          mode="empty"
          title="Your bag is empty"
          message="Add items from the catalog to start shopping."
          actionLabel="Browse Products"
          onAction={() => router.push("/(tabs)")}
          icon={<ShoppingBag size={48} color={palette.primary} />}
        />
      ) : (
        <>
          <ScrollView style={styles.content}>
            {bag.map((item) => (
              <View
                key={item._id}
                style={[
                  styles.bagItem,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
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
                  <Text style={[styles.itemSize, { color: palette.textSecondary }]}>
                    Size: {item.size}
                  </Text>
                  <Text style={[styles.itemPrice, { color: palette.textPrimary }]}>
                    ₹{item.productId?.price}
                  </Text>

                  <View style={styles.quantityContainer}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Decrease quantity"
                      style={[
                        styles.quantityButton,
                        { backgroundColor: palette.surfaceSecondary },
                      ]}
                    >
                      <Minus size={18} color={palette.textPrimary} />
                    </TouchableOpacity>
                    <Text style={[styles.quantity, { color: palette.textPrimary }]}>
                      {item.quantity}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Increase quantity"
                      style={[
                        styles.quantityButton,
                        { backgroundColor: palette.surfaceSecondary },
                      ]}
                    >
                      <Plus size={18} color={palette.textPrimary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.productId?.name} from bag`}
                      style={styles.removeButton}
                      onPress={() => handleDelete(item._id)}
                    >
                      <Trash2 size={20} color={palette.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          <View
            style={[
              styles.footer,
              { backgroundColor: palette.surface, borderTopColor: palette.border },
            ]}
          >
            <View style={styles.totalContainer}>
              <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>
                Total Amount
              </Text>
              <Text style={[styles.totalAmount, { color: palette.textPrimary }]}>₹{total}</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Proceed to checkout"
              style={[styles.checkoutButton, { backgroundColor: palette.primary }]}
              onPress={() => router.push("/checkout")}
            >
              <Text style={[styles.checkoutButtonText, { color: palette.textOnPrimary }]}>
                PLACE ORDER
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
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
  content: {
    flex: 1,
    padding: 15,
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
  bagItem: {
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
  itemImage: {
    width: 100,
    height: 130,
  },
  itemInfo: {
    flex: 1,
    padding: 12,
  },
  brandName: {
    fontSize: 14,
    marginBottom: 4,
  },
  itemName: {
    fontSize: 16,
    marginBottom: 4,
  },
  itemSize: {
    fontSize: 14,
    marginBottom: 4,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 10,
  },
  quantityContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  quantityButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  quantity: {
    marginHorizontal: 12,
    fontSize: 16,
    fontWeight: "600",
  },
  removeButton: {
    marginLeft: "auto",
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  footer: {
    padding: 15,
    borderTopWidth: 1,
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  totalLabel: {
    fontSize: 16,
  },
  totalAmount: {
    fontSize: 18,
    fontWeight: "bold",
  },
  checkoutButton: {
    padding: 15,
    minHeight: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  checkoutButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
});
