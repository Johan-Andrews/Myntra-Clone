import React, { useState } from "react";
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
import { ArrowLeft, CreditCard, MapPin } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/services/api";
import { useTheme } from "@/theme";

export default function Checkout() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [address, setAddress] = useState("123 Main Street, Apt 4B, Mumbai, MH 400001");
  const [paymentMode, setPaymentMode] = useState<"card" | "upi" | "cod">("card");
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();

  const handlePlaceOrder = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setErrorMessage("");
    try {
      setLoading(true);
      await api.post("/order/create", {
        shippingAddress: address,
        paymentMethod: paymentMode.toUpperCase(),
      });
      router.replace("/orders");
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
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

      <ScrollView style={styles.content}>
        {errorMessage ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.errorBox,
              { backgroundColor: palette.dangerBg, borderColor: palette.danger },
            ]}
          >
            <Text style={[styles.errorText, { color: palette.danger }]}>{errorMessage}</Text>
          </View>
        ) : null}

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
              Payment Method
            </Text>
          </View>
          <View style={styles.modeRow}>
            {(
              [
                { id: "card", label: "Card" },
                { id: "upi", label: "UPI" },
                { id: "cod", label: "Cash on Delivery" },
              ] as const
            ).map((opt) => {
              const selected = paymentMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Pay with ${opt.label}`}
                  onPress={() => setPaymentMode(opt.id)}
                  style={[
                    styles.modeChip,
                    {
                      backgroundColor: selected ? palette.primarySoft : palette.surfaceSecondary,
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
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: palette.surface, borderTopColor: palette.border },
        ]}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Place order"
          style={[styles.placeOrderButton, { backgroundColor: palette.primary }]}
          onPress={handlePlaceOrder}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={palette.textOnPrimary} />
          ) : (
            <Text style={[styles.placeOrderButtonText, { color: palette.textOnPrimary }]}>
              PLACE ORDER
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    paddingTop: 50,
    borderBottomWidth: 1,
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
    padding: 15,
  },
  errorBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 14,
    fontWeight: "600",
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
