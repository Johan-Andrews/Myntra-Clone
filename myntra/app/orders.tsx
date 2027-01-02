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
import {
  ArrowLeft,
  ChevronRight,
  CreditCard,
  MapPin,
  Package,
  Truck,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useResponsive } from "@/hooks/useResponsive";

export default function Orders() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const { headerTopPadding } = useResponsive();
  const maxContentWidth = 960;
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [orders, setOrders] = useState<any[]>([]);

  const fetchOrders = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setErrorMessage("");
      const res = await api.get("/order/user");
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const toggleOrderDetails = (orderId: string) => {
    setExpandedOrder((prev) => (prev === orderId ? null : orderId));
  };

  if (!user) {
    return (
      <StateView
        mode="empty"
        title="Please login to view orders"
        message="Sign in to track your orders and delivery status."
        actionLabel="Login"
        onAction={() => router.push("/login")}
      />
    );
  }

  if (isLoading && orders.length === 0) {
    return <StateView mode="loading" message="Loading your orders..." />;
  }

  if (errorMessage && orders.length === 0) {
    return (
      <StateView
        mode={isOffline ? "offline" : "error"}
        title={isOffline ? "You are offline" : "Unable to load orders"}
        message={errorMessage}
        actionLabel="Retry"
        onAction={fetchOrders}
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
            styles.header,
            { maxWidth: maxContentWidth, paddingTop: headerTopPadding },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <ArrowLeft size={22} color={palette.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>My Orders</Text>
        </View>
      </View>

      {orders.length === 0 ? (
        <StateView
          mode="empty"
          title="No orders yet"
          message="Your placed orders will appear here."
          actionLabel="Start Shopping"
          onAction={() => router.push("/(tabs)")}
          icon={<Package size={48} color={palette.primary} />}
        />
      ) : (
        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          <View style={[styles.mainContainer, { maxWidth: maxContentWidth }]}>
            {orders.map((order) => (
              <View
                key={order._id}
                style={[
                  styles.orderCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Toggle details for order ${order._id}`}
                  style={[styles.orderHeader, { borderBottomColor: palette.border }]}
                  onPress={() => toggleOrderDetails(order._id)}
                >
                  <View>
                    <Text style={[styles.orderId, { color: palette.textPrimary }]}>
                      Order #{String(order._id).slice(-8).toUpperCase()}
                    </Text>
                    <Text style={[styles.orderDate, { color: palette.textSecondary }]}>
                      {order.date ? new Date(order.date).toLocaleDateString() : ""}
                    </Text>
                  </View>
                  <View style={[styles.statusContainer, { backgroundColor: palette.successBg }]}>
                    <Package size={16} color={palette.success} />
                    <Text style={[styles.orderStatus, { color: palette.success }]}>
                      {order.status}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.itemsContainer}>
                  {(order.items || []).map((item: any, idx: number) => (
                    <View key={item._id || idx} style={styles.orderItem}>
                      <Image
                        source={{ uri: item.productId?.images?.[0] }}
                        style={styles.itemImage}
                      />
                      <View style={styles.itemInfo}>
                        <Text style={[styles.brandName, { color: palette.textSecondary }]}>
                          {item.productId?.brand || "Brand"}
                        </Text>
                        <Text style={[styles.itemName, { color: palette.textPrimary }]}>
                          {item.productId?.name || "Product"}
                        </Text>
                        <Text style={[styles.itemSize, { color: palette.textSecondary }]}>
                          Size: {item.size} · Qty: {item.quantity}
                        </Text>
                        <Text style={[styles.itemPrice, { color: palette.textPrimary }]}>
                          ₹{item.price ?? item.productId?.price ?? 0}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {expandedOrder === order._id ? (
                  <View style={[styles.orderDetails, { borderTopColor: palette.border }]}>
                    <View style={styles.detailSection}>
                      <View style={styles.detailHeader}>
                        <MapPin size={20} color={palette.textPrimary} />
                        <Text style={[styles.detailTitle, { color: palette.textPrimary }]}>
                          Shipping Address
                        </Text>
                      </View>
                      <Text style={[styles.detailText, { color: palette.textSecondary }]}>
                        {order.shippingAddress}
                      </Text>
                    </View>

                    <View style={styles.detailSection}>
                      <View style={styles.detailHeader}>
                        <CreditCard size={20} color={palette.textPrimary} />
                        <Text style={[styles.detailTitle, { color: palette.textPrimary }]}>
                          Payment Method
                        </Text>
                      </View>
                      <Text style={[styles.detailText, { color: palette.textSecondary }]}>
                        {order.paymentMethod}
                      </Text>
                    </View>

                    {order.tracking ? (
                      <View style={styles.detailSection}>
                        <View style={styles.detailHeader}>
                          <Truck size={20} color={palette.textPrimary} />
                          <Text style={[styles.detailTitle, { color: palette.textPrimary }]}>
                            Tracking Information
                          </Text>
                        </View>
                        <View style={styles.trackingInfo}>
                          <Text style={[styles.trackingNumber, { color: palette.textSecondary }]}>
                            Tracking Number: {order.tracking.number}
                          </Text>
                          <Text style={[styles.trackingCarrier, { color: palette.textSecondary }]}>
                            Carrier: {order.tracking.carrier}
                          </Text>
                        </View>

                        <View style={styles.timeline}>
                          {(order.tracking.timeline || []).map((event: any, index: number) => (
                            <View key={index} style={styles.timelineEvent}>
                              <View
                                style={[styles.timelinePoint, { backgroundColor: palette.primary }]}
                              />
                              <View style={styles.timelineContent}>
                                <Text style={[styles.timelineStatus, { color: palette.textPrimary }]}>
                                  {event.status}
                                </Text>
                                <Text
                                  style={[styles.timelineLocation, { color: palette.textSecondary }]}
                                >
                                  {event.location}
                                </Text>
                                <Text style={[styles.timelineTimestamp, { color: palette.textMuted }]}>
                                  {event.timestamp}
                                </Text>
                              </View>
                              {index !== (order.tracking.timeline?.length ?? 0) - 1 ? (
                                <View
                                  style={[styles.timelineLine, { backgroundColor: palette.border }]}
                                />
                              ) : null}
                            </View>
                          ))}
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                <View style={[styles.orderFooter, { borderTopColor: palette.border }]}>
                  <View style={styles.totalContainer}>
                    <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>
                      Order Total
                    </Text>
                    <Text style={[styles.totalAmount, { color: palette.textPrimary }]}>
                      ₹{order.total}
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={
                      expandedOrder === order._id ? "Hide order details" : "View order details"
                    }
                    style={styles.detailsButton}
                    onPress={() => toggleOrderDetails(order._id)}
                  >
                    <Text style={[styles.detailsButtonText, { color: palette.primary }]}>
                      {expandedOrder === order._id ? "Hide Details" : "View Details"}
                    </Text>
                    <ChevronRight size={20} color={palette.primary} />
                  </TouchableOpacity>
                </View>
              </View>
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
  header: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingBottom: 12,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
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
  orderCard: {
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 15,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    overflow: "hidden",
  },
  orderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    minHeight: 56,
    borderBottomWidth: 1,
  },
  orderId: {
    fontSize: 16,
    fontWeight: "bold",
  },
  orderDate: {
    fontSize: 14,
    marginTop: 2,
  },
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
  },
  orderStatus: {
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 5,
  },
  itemsContainer: {
    padding: 15,
  },
  orderItem: {
    flexDirection: "row",
    marginBottom: 15,
  },
  itemImage: {
    width: 80,
    height: 100,
    borderRadius: 5,
  },
  itemInfo: {
    flex: 1,
    marginLeft: 15,
  },
  brandName: {
    fontSize: 14,
    marginBottom: 2,
  },
  itemName: {
    fontSize: 16,
    marginBottom: 2,
  },
  itemSize: {
    fontSize: 14,
    marginBottom: 2,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: "bold",
  },
  orderDetails: {
    padding: 15,
    borderTopWidth: 1,
  },
  detailSection: {
    marginBottom: 20,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  detailTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginLeft: 10,
  },
  detailText: {
    fontSize: 14,
    lineHeight: 20,
  },
  trackingInfo: {
    marginBottom: 15,
  },
  trackingNumber: {
    fontSize: 14,
    marginBottom: 5,
  },
  trackingCarrier: {
    fontSize: 14,
  },
  timeline: {
    marginTop: 15,
  },
  timelineEvent: {
    flexDirection: "row",
    marginBottom: 20,
    position: "relative",
  },
  timelinePoint: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 5,
  },
  timelineLine: {
    position: "absolute",
    left: 5,
    top: 17,
    width: 2,
    height: "100%",
  },
  timelineContent: {
    marginLeft: 15,
    flex: 1,
  },
  timelineStatus: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 2,
  },
  timelineLocation: {
    fontSize: 14,
    marginBottom: 2,
  },
  timelineTimestamp: {
    fontSize: 12,
  },
  orderFooter: {
    padding: 15,
    borderTopWidth: 1,
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  totalLabel: {
    fontSize: 16,
  },
  totalAmount: {
    fontSize: 18,
    fontWeight: "bold",
  },
  detailsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingVertical: 10,
  },
  detailsButtonText: {
    fontSize: 16,
    fontWeight: "600",
    marginRight: 5,
  },
});
