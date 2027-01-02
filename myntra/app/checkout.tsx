import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  Truck,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { StateView } from "@/components/StateView";
import { useResponsive } from "@/hooks/useResponsive";

export default function Checkout() {
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [address, setAddress] = useState("123 Main Street, Apt 4B, Mumbai, MH 400001");
  const [paymentMode, setPaymentMode] = useState<"CARD" | "UPI" | "COD">("CARD");
  const [validation, setValidation] = useState<any>(null);
  const [priceConfirmed, setPriceConfirmed] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState("");
  const checkoutKeyRef = useRef<string>("");
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isWide, containerMaxWidth, headerTopPadding } = useResponsive();

  const validateBag = useCallback(async () => {
    if (!user) {
      setValidating(false);
      return;
    }
    try {
      setValidating(true);
      setErrorMessage("");
      const res = await api.post("/bag/validate");
      setValidation(res.data);
      checkoutKeyRef.current = `checkout-${user._id}-${Date.now()}`;
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setValidating(false);
    }
  }, [user]);

  useEffect(() => {
    validateBag();
  }, [validateBag]);

  const handlePlaceOrder = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (loading) return;

    const priceChanges = validation?.priceChanges || [];
    if (priceChanges.length > 0 && !priceConfirmed) {
      setErrorMessage("Please confirm the updated prices before placing your order.");
      return;
    }

    setErrorMessage("");
    try {
      setLoading(true);
      if (!checkoutKeyRef.current) {
        checkoutKeyRef.current = `checkout-${user._id}-${Date.now()}`;
      }
      await api.post(
        "/bag/checkout",
        {
          shippingAddress: address,
          paymentMethod: paymentMode,
          confirmPriceChanges: priceConfirmed,
        },
        {
          headers: {
            "Idempotency-Key": checkoutKeyRef.current,
          },
        }
      );
      setConfirmationMsg(
        `Order confirmed using ${paymentMode} (Test/Demo mode — no real payment charged).`
      );
      setTimeout(() => {
        router.replace("/orders");
      }, 900);
    } catch (error) {
      const parsed = extractApiError(error);
      setErrorMessage(parsed.message);
      if (parsed.code === "PRICE_CHANGED" || parsed.code === "BLOCKED_ITEMS") {
        await validateBag();
      }
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <StateView
        mode="empty"
        title="Login required"
        message="Please sign in to complete your order."
        actionLabel="Login"
        onAction={() => router.push("/login")}
      />
    );
  }

  if (validating) {
    return <StateView mode="loading" message="Verifying prices and stock..." />;
  }

  const summary = validation?.summary;
  const priceChanges = validation?.priceChanges || [];
  const blockingItems = validation?.blockingItems || [];
  const placeDisabled =
    loading || blockingItems.length > 0 || (validation?.activeCount ?? 0) === 0;

  const renderPlaceOrderBtn = () => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Place order"
      disabled={placeDisabled}
      style={[
        styles.placeOrderButton,
        {
          backgroundColor: placeDisabled ? palette.surfaceSecondary : palette.primary,
        },
      ]}
      onPress={handlePlaceOrder}
    >
      {loading ? (
        <ActivityIndicator color={palette.textOnPrimary} />
      ) : (
        <Text
          style={[
            styles.placeOrderButtonText,
            { color: placeDisabled ? palette.textMuted : palette.textOnPrimary },
          ]}
        >
          PLACE ORDER
        </Text>
      )}
    </TouchableOpacity>
  );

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
            styles.header,
            { maxWidth: containerMaxWidth, paddingTop: headerTopPadding },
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
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>Checkout</Text>
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.mainContainer, { maxWidth: containerMaxWidth }]}>
          {confirmationMsg ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.alertBox,
                { backgroundColor: palette.successBg, borderColor: palette.success },
              ]}
            >
              <CheckCircle2 size={20} color={palette.success} />
              <Text style={[styles.alertText, { color: palette.success }]}>{confirmationMsg}</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.alertBox,
                { backgroundColor: palette.dangerBg, borderColor: palette.danger },
              ]}
            >
              <AlertTriangle size={20} color={palette.danger} />
              <Text style={[styles.alertText, { color: palette.danger }]}>{errorMessage}</Text>
            </View>
          ) : null}

          {priceChanges.length > 0 ? (
            <View
              style={[
                styles.section,
                { backgroundColor: palette.warningBg, borderColor: palette.warning },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.warning, marginLeft: 0 }]}>
                Price Update Confirmation Required
              </Text>
              {priceChanges.map((pc: any) => (
                <Text
                  key={String(pc.itemId)}
                  style={[styles.priceChangeText, { color: palette.warning }]}
                >
                  • {pc.name}: ₹{pc.oldPrice} → ₹{pc.newPrice}
                </Text>
              ))}
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityState={{ checked: priceConfirmed }}
                accessibilityLabel="Confirm updated prices"
                style={[
                  styles.confirmPriceBtn,
                  {
                    backgroundColor: priceConfirmed ? palette.primary : palette.surface,
                    borderColor: palette.primary,
                  },
                ]}
                onPress={() => setPriceConfirmed((v) => !v)}
              >
                <Text
                  style={[
                    styles.confirmPriceBtnText,
                    { color: priceConfirmed ? palette.textOnPrimary : palette.primary },
                  ]}
                >
                  {priceConfirmed ? "Updated Prices Confirmed ✓" : "Confirm Updated Prices"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={[styles.columns, isWide && styles.columnsWide]}>
            <View style={styles.leftCol}>
              <View
                style={[
                  styles.section,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <MapPin size={24} color={palette.primary} />
                  <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                    Shipping Address
                  </Text>
                </View>
                <TextInput
                  accessibilityLabel="Shipping address"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surfaceSecondary,
                      color: palette.textPrimary,
                      borderColor: palette.border,
                    },
                  ]}
                  placeholder="Full shipping address"
                  placeholderTextColor={palette.textMuted}
                  value={address}
                  onChangeText={setAddress}
                  multiline
                />
              </View>

              <View
                style={[
                  styles.section,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <CreditCard size={24} color={palette.primary} />
                  <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                    Payment Options (Demo / Signed Mock)
                  </Text>
                </View>
                <View style={styles.modeRow}>
                  {(
                    [
                      { id: "CARD", label: "Card (Demo)" },
                      { id: "UPI", label: "UPI (Demo)" },
                      { id: "COD", label: "Cash on Delivery" },
                    ] as const
                  ).map((opt) => {
                    const selected = paymentMode === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Select ${opt.label}`}
                        onPress={() => setPaymentMode(opt.id)}
                        style={[
                          styles.modeChip,
                          {
                            backgroundColor: selected
                              ? palette.primarySoft
                              : palette.surfaceSecondary,
                            borderColor: selected ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.modeText,
                            { color: selected ? palette.primary : palette.textPrimary },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={[styles.demoHint, { color: palette.textSecondary }]}>
                  Simulated checkout: selecting an option creates an order and verified transaction record without charging a real card.
                </Text>
              </View>
            </View>

            {summary ? (
              <View style={isWide ? styles.rightColWide : undefined}>
                <View
                  style={[
                    styles.section,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      shadowColor: palette.shadow,
                    },
                  ]}
                >
                  <View style={styles.sectionHeader}>
                    <Truck size={24} color={palette.primary} />
                    <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                      Order Summary
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: palette.textSecondary }]}>
                      Subtotal
                    </Text>
                    <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                      ₹{summary.subtotal.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: palette.textSecondary }]}>
                      Shipping
                    </Text>
                    <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                      ₹{summary.shipping.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: palette.textSecondary }]}>
                      Tax (5%)
                    </Text>
                    <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                      ₹{summary.tax.toFixed(2)}
                    </Text>
                  </View>
                  <View
                    style={[styles.summaryRow, styles.totalRow, { borderTopColor: palette.border }]}
                  >
                    <Text style={[styles.totalLabel, { color: palette.textPrimary }]}>Total</Text>
                    <Text style={[styles.totalValue, { color: palette.primary }]}>
                      ₹{summary.total.toFixed(2)}
                    </Text>
                  </View>

                  {isWide ? <View style={styles.inlineOrderBtn}>{renderPlaceOrderBtn()}</View> : null}
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {!isWide ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          {renderPlaceOrderBtn()}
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
  columns: {
    flexDirection: "column",
  },
  columnsWide: {
    flexDirection: "row",
    gap: 20,
    alignItems: "flex-start",
  },
  leftCol: {
    flex: 1,
  },
  rightColWide: {
    width: 360,
  },
  alertBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  section: {
    marginBottom: 20,
    borderRadius: 10,
    borderWidth: 1,
    padding: 15,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginLeft: 10,
  },
  priceChangeText: {
    fontSize: 14,
    fontWeight: "600",
    marginTop: 6,
  },
  confirmPriceBtn: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmPriceBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  input: {
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 56,
  },
  modeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  modeChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
  },
  modeText: {
    fontSize: 14,
    fontWeight: "600",
  },
  demoHint: {
    fontSize: 13,
    marginTop: 10,
    lineHeight: 18,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  summaryLabel: {
    fontSize: 15,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  totalRow: {
    borderTopWidth: 1,
    marginTop: 8,
    paddingTop: 10,
  },
  totalLabel: {
    fontSize: 17,
    fontWeight: "700",
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  inlineOrderBtn: {
    marginTop: 16,
  },
  footer: {
    padding: 15,
    borderTopWidth: 1,
  },
  placeOrderButton: {
    padding: 15,
    minHeight: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  placeOrderButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
});
