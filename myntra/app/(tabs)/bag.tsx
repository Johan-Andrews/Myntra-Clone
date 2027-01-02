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
import { AlertTriangle, Bookmark, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useResponsive } from "@/hooks/useResponsive";
import { RecommendationsSection } from "@/components/RecommendationsSection";

type CartSummary = {
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  hasBlockingIssues: boolean;
  hasPriceChanges: boolean;
};

export default function Bag() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const { isDesktop, containerMaxWidth, headerTopPadding } = useResponsive();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [conflictNotice, setConflictNotice] = useState("");
  const [activeItems, setActiveItems] = useState<any[]>([]);
  const [savedItems, setSavedItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<CartSummary>({
    subtotal: 0,
    shipping: 0,
    tax: 0,
    total: 0,
    hasBlockingIssues: false,
    hasPriceChanges: false,
  });

  const applyServerCart = (data: any) => {
    setActiveItems(Array.isArray(data?.activeItems) ? data.activeItems : []);
    setSavedItems(Array.isArray(data?.savedItems) ? data.savedItems : []);
    if (data?.summary) {
      setSummary(data.summary);
    }
  };

  const fetchBag = useCallback(async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      setErrorMessage("");
      const res = await api.get("/bag");
      applyServerCart(res.data);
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

  const handleQuantityChange = async (item: any, delta: number) => {
    const nextQty = item.quantity + delta;
    if (nextQty < 1) return;

    const prevActive = activeItems;
    setConflictNotice("");
    setActiveItems((curr) =>
      curr.map((it) => (it._id === item._id ? { ...it, quantity: nextQty } : it))
    );

    try {
      await api.patch(`/bag/${item._id}/quantity`, {
        quantity: nextQty,
        version: item.version,
      });
      await fetchBag();
    } catch (error) {
      setActiveItems(prevActive);
      const parsed = extractApiError(error);
      if (parsed.status === 409) {
        setConflictNotice(
          "Your bag was updated in another session. Refreshed with the latest quantities."
        );
        await fetchBag();
      } else {
        setConflictNotice(parsed.message);
      }
    }
  };

  const handleSaveForLater = async (item: any) => {
    const prevActive = activeItems;
    const prevSaved = savedItems;
    setConflictNotice("");
    setActiveItems((curr) => curr.filter((it) => it._id !== item._id));
    setSavedItems((curr) => [{ ...item, state: "saved" }, ...curr]);

    try {
      await api.patch(`/bag/${item._id}/save`, { version: item.version });
      await fetchBag();
    } catch (error) {
      setActiveItems(prevActive);
      setSavedItems(prevSaved);
      const parsed = extractApiError(error);
      setConflictNotice(parsed.message);
      if (parsed.status === 409) {
        await fetchBag();
      }
    }
  };

  const handleMoveToCart = async (item: any) => {
    const prevActive = activeItems;
    const prevSaved = savedItems;
    setConflictNotice("");
    setSavedItems((curr) => curr.filter((it) => it._id !== item._id));
    setActiveItems((curr) => [{ ...item, state: "active" }, ...curr]);

    try {
      await api.patch(`/bag/${item._id}/move-to-cart`, { version: item.version });
      await fetchBag();
    } catch (error) {
      setActiveItems(prevActive);
      setSavedItems(prevSaved);
      const parsed = extractApiError(error);
      setConflictNotice(parsed.message);
      if (parsed.status === 409) {
        await fetchBag();
      }
    }
  };

  const handleDelete = async (item: any) => {
    const prevActive = activeItems;
    const prevSaved = savedItems;
    setConflictNotice("");
    setActiveItems((curr) => curr.filter((it) => it._id !== item._id));
    setSavedItems((curr) => curr.filter((it) => it._id !== item._id));

    try {
      await api.delete(`/bag/${item._id}?version=${item.version}`);
      await fetchBag();
    } catch (error) {
      setActiveItems(prevActive);
      setSavedItems(prevSaved);
      const parsed = extractApiError(error);
      setConflictNotice(parsed.message);
      await fetchBag();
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
            <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Shopping Bag</Text>
          </View>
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

  if (isLoading && activeItems.length === 0 && savedItems.length === 0) {
    return <StateView mode="loading" message="Loading shopping bag..." />;
  }

  if (errorMessage && activeItems.length === 0 && savedItems.length === 0) {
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

  const renderStatusBadge = (item: any) => {
    if (item.availabilityStatus === "discontinued") {
      return (
        <View style={[styles.badge, { backgroundColor: palette.dangerBg }]}>
          <AlertTriangle size={14} color={palette.danger} />
          <Text style={[styles.badgeText, { color: palette.danger }]}>Discontinued</Text>
        </View>
      );
    }
    if (item.availabilityStatus === "out_of_stock") {
      return (
        <View style={[styles.badge, { backgroundColor: palette.dangerBg }]}>
          <AlertTriangle size={14} color={palette.danger} />
          <Text style={[styles.badgeText, { color: palette.danger }]}>Out of Stock</Text>
        </View>
      );
    }
    if (item.availabilityStatus === "insufficient_stock") {
      return (
        <View style={[styles.badge, { backgroundColor: palette.warningBg }]}>
          <AlertTriangle size={14} color={palette.warning} />
          <Text style={[styles.badgeText, { color: palette.warning }]}>
            Only {item.availableStock} left
          </Text>
        </View>
      );
    }
    return null;
  };

  const renderSummaryCard = (inline = false) => (
    <View
      style={[
        inline ? styles.summaryCardDesktop : styles.footer,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          borderTopColor: palette.border,
        },
      ]}
    >
      {inline ? (
        <>
          <Text style={[styles.summaryHeading, { color: palette.textPrimary }]}>PRICE DETAILS</Text>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryRowLabel, { color: palette.textSecondary }]}>Subtotal</Text>
            <Text style={[styles.summaryRowValue, { color: palette.textPrimary }]}>
              ₹{summary.subtotal.toFixed(2)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryRowLabel, { color: palette.textSecondary }]}>Shipping</Text>
            <Text style={[styles.summaryRowValue, { color: palette.textPrimary }]}>
              ₹{summary.shipping.toFixed(2)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryRowLabel, { color: palette.textSecondary }]}>Tax (5%)</Text>
            <Text style={[styles.summaryRowValue, { color: palette.textPrimary }]}>
              ₹{summary.tax.toFixed(2)}
            </Text>
          </View>
        </>
      ) : null}

      {summary.hasBlockingIssues ? (
        <Text style={[styles.blockingHint, { color: palette.danger }]}>
          Remove or save unavailable/out-of-stock items before placing your order.
        </Text>
      ) : null}

      <View style={styles.totalContainer}>
        <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>
          {inline ? "Total Amount" : "Active Bag Total (incl. tax & shipping)"}
        </Text>
        <Text style={[styles.totalAmount, { color: palette.textPrimary }]}>
          ₹{summary.total.toFixed(2)}
        </Text>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Proceed to checkout"
        disabled={summary.hasBlockingIssues}
        style={[
          styles.checkoutButton,
          {
            backgroundColor: summary.hasBlockingIssues
              ? palette.surfaceSecondary
              : palette.primary,
          },
        ]}
        onPress={() => router.push("/checkout")}
      >
        <Text
          style={[
            styles.checkoutButtonText,
            {
              color: summary.hasBlockingIssues ? palette.textMuted : palette.textOnPrimary,
            },
          ]}
        >
          PLACE ORDER
        </Text>
      </TouchableOpacity>
    </View>
  );

  const hasAnyItems = activeItems.length > 0 || savedItems.length > 0;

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
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Shopping Bag</Text>
        </View>
      </View>

      {conflictNotice ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.warningBg, borderBottomColor: palette.warning },
          ]}
        >
          <Text style={[styles.noticeText, { color: palette.warning }]}>{conflictNotice}</Text>
        </View>
      ) : null}

      {!hasAnyItems ? (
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
          <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
            <View style={[styles.mainContainer, { maxWidth: containerMaxWidth }]}>
              <View style={[styles.bagColumns, isDesktop && styles.bagColumnsDesktop]}>
                <View style={styles.itemsColumn}>
                  {activeItems.length > 0 ? (
                    <View style={styles.sectionBlock}>
                      <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
                        ACTIVE ITEMS ({activeItems.length})
                      </Text>
                      {activeItems.map((item) => (
                        <View
                          key={item._id}
                          style={[
                            styles.bagItem,
                            {
                              backgroundColor: palette.surface,
                              borderColor: item.isBlocked ? palette.danger : palette.border,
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
                              {item.productId?.brand || "Brand"}
                            </Text>
                            <Text style={[styles.itemName, { color: palette.textPrimary }]}>
                              {item.productId?.name || "Unavailable product"}
                            </Text>
                            <Text style={[styles.itemSize, { color: palette.textSecondary }]}>
                              Size: {item.size}
                            </Text>

                            <View style={styles.priceRow}>
                              <Text style={[styles.itemPrice, { color: palette.textPrimary }]}>
                                ₹{item.currentPrice}
                              </Text>
                              {item.priceChanged ? (
                                <Text style={[styles.oldPrice, { color: palette.textMuted }]}>
                                  Was ₹{item.priceAtAdd}
                                </Text>
                              ) : null}
                            </View>

                            {renderStatusBadge(item)}

                            <View style={styles.quantityContainer}>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Decrease quantity"
                                disabled={item.quantity <= 1 || item.isBlocked}
                                onPress={() => handleQuantityChange(item, -1)}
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
                                disabled={item.isBlocked}
                                onPress={() => handleQuantityChange(item, 1)}
                                style={[
                                  styles.quantityButton,
                                  { backgroundColor: palette.surfaceSecondary },
                                ]}
                              >
                                <Plus size={18} color={palette.textPrimary} />
                              </TouchableOpacity>
                            </View>

                            <View style={styles.actionsRow}>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Save ${item.productId?.name || "item"} for later`}
                                style={[
                                  styles.secondaryBtn,
                                  {
                                    borderColor: palette.border,
                                    backgroundColor: palette.surfaceSecondary,
                                  },
                                ]}
                                onPress={() => handleSaveForLater(item)}
                              >
                                <Bookmark size={14} color={palette.textPrimary} />
                                <Text
                                  style={[styles.secondaryBtnText, { color: palette.textPrimary }]}
                                >
                                  Save for Later
                                </Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${item.productId?.name || "item"} from bag`}
                                style={styles.removeButton}
                                onPress={() => handleDelete(item)}
                              >
                                <Trash2 size={20} color={palette.danger} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.emptyActiveBox}>
                      <Text style={[styles.emptyActiveText, { color: palette.textSecondary }]}>
                        No active items in your bag. Move a saved item back to your bag when ready.
                      </Text>
                    </View>
                  )}

                  {savedItems.length > 0 ? (
                    <View style={styles.sectionBlock}>
                      <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
                        SAVED FOR LATER ({savedItems.length})
                      </Text>
                      {savedItems.map((item) => (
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
                              {item.productId?.brand || "Brand"}
                            </Text>
                            <Text style={[styles.itemName, { color: palette.textPrimary }]}>
                              {item.productId?.name || "Unavailable product"}
                            </Text>
                            <Text style={[styles.itemSize, { color: palette.textSecondary }]}>
                              Size: {item.size} · Qty: {item.quantity}
                            </Text>
                            <Text style={[styles.itemPrice, { color: palette.textPrimary }]}>
                              ₹{item.currentPrice}
                            </Text>
                            {renderStatusBadge(item)}
                            <View style={styles.actionsRow}>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Move ${item.productId?.name || "item"} to bag`}
                                disabled={item.isBlocked}
                                style={[
                                  styles.secondaryBtn,
                                  {
                                    borderColor: palette.primary,
                                    backgroundColor: palette.primarySoft,
                                  },
                                ]}
                                onPress={() => handleMoveToCart(item)}
                              >
                                <Text style={[styles.secondaryBtnText, { color: palette.primary }]}>
                                  Move to Bag
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${item.productId?.name || "item"}`}
                                style={styles.removeButton}
                                onPress={() => handleDelete(item)}
                              >
                                <Trash2 size={20} color={palette.danger} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>

                {isDesktop && activeItems.length > 0 ? (
                  <View style={styles.summarySidebar}>{renderSummaryCard(true)}</View>
                ) : null}
              </View>

              <RecommendationsSection title="COMPLETE YOUR LOOK" limit={8} />
            </View>
          </ScrollView>

          {!isDesktop && activeItems.length > 0 ? renderSummaryCard(false) : null}
        </>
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
  noticeBanner: {
    padding: 12,
    borderBottomWidth: 1,
  },
  noticeText: {
    fontSize: 13,
    fontWeight: "600",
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
  bagColumns: {
    flexDirection: "column",
  },
  bagColumnsDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
  },
  itemsColumn: {
    flex: 1,
  },
  summarySidebar: {
    width: 360,
  },
  summaryCardDesktop: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
  },
  summaryHeading: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  summaryRowLabel: {
    fontSize: 14,
  },
  summaryRowValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  sectionBlock: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyActiveBox: {
    paddingVertical: 16,
  },
  emptyActiveText: {
    fontSize: 14,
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
    marginBottom: 14,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  itemImage: {
    width: 110,
    height: 155,
  },
  itemInfo: {
    flex: 1,
    padding: 12,
  },
  brandName: {
    fontSize: 13,
    marginBottom: 2,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  itemSize: {
    fontSize: 13,
    marginBottom: 4,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: "bold",
  },
  oldPrice: {
    fontSize: 13,
    textDecorationLine: "line-through",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  quantityContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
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
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  removeButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  footer: {
    padding: 15,
    borderTopWidth: 1,
  },
  blockingHint: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 12,
  },
  totalLabel: {
    fontSize: 14,
    flex: 1,
    paddingRight: 8,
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
