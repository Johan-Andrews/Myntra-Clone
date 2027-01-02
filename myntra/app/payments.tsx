import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  ArrowLeft,
  Download,
  FileText,
  History,
  X,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { api, API_BASE_URL, extractApiError } from "@/services/api";
import { getAuthToken } from "@/utils/storage";
import { useTheme } from "@/theme";
import { OfflineBanner, StateView } from "@/components/StateView";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useResponsive } from "@/hooks/useResponsive";

type StatusFilter = "" | "pending" | "success" | "failed" | "refunded";
type ModeFilter = "" | "CARD" | "UPI" | "COD";

export default function PaymentsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { palette } = useTheme();
  const { isOffline } = useNetworkStatus();
  const { isWide, headerTopPadding } = useResponsive();
  const maxContentWidth = 1040;

  const [items, setItems] = useState<any[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("");
  const [minAmountRupees, setMinAmountRupees] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "amountPaise">("createdAt");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const [auditModalVisible, setAuditModalVisible] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditTx, setAuditTx] = useState<any>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  const buildQueryParams = useCallback(
    (cursor?: string | null) => {
      const params: Record<string, string | number> = {
        sortBy,
        sortDir,
        limit: 20,
      };
      if (statusFilter) params.status = statusFilter;
      if (modeFilter) params.mode = modeFilter;
      const minVal = Number(minAmountRupees);
      if (minAmountRupees.trim() && Number.isFinite(minVal) && minVal >= 0) {
        params.minAmountPaise = Math.round(minVal * 100);
      }
      if (cursor) params.cursor = cursor;
      return params;
    },
    [statusFilter, modeFilter, minAmountRupees, sortBy, sortDir]
  );

  const fetchTransactions = useCallback(
    async (cursor?: string | null) => {
      if (!user) {
        setIsLoading(false);
        return;
      }
      const isNextPage = Boolean(cursor);
      try {
        if (isNextPage) {
          setLoadingMore(true);
        } else {
          setIsLoading(true);
        }
        setErrorMessage("");
        const res = await api.get("/transactions", { params: buildQueryParams(cursor) });
        const pageItems = Array.isArray(res.data?.items) ? res.data.items : [];
        setItems((prev) => (isNextPage ? [...prev, ...pageItems] : pageItems));
        setNextCursor(res.data?.nextCursor ?? null);
        setHasMore(Boolean(res.data?.hasMore));
      } catch (error) {
        setErrorMessage(extractApiError(error).message);
      } finally {
        setIsLoading(false);
        setLoadingMore(false);
      }
    },
    [user, buildQueryParams]
  );

  useEffect(() => {
    fetchTransactions(null);
  }, [fetchTransactions]);

  const handleLoadMore = () => {
    if (hasMore && nextCursor && !loadingMore && !isLoading) {
      fetchTransactions(nextCursor);
    }
  };

  const handleOpenAudit = async (tx: any) => {
    setAuditTx(tx);
    setAuditModalVisible(true);
    setAuditLoading(true);
    try {
      const res = await api.get(`/transactions/${tx._id}/audit`);
      setAuditLogs(Array.isArray(res.data?.auditLogs) ? res.data.auditLogs : []);
    } catch (error) {
      setActionNotice(extractApiError(error).message);
    } finally {
      setAuditLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setActionNotice("");
    try {
      const params = buildQueryParams(null);
      delete params.limit;
      const search = new URLSearchParams(
        Object.entries(params).map(([k, v]) => [k, String(v)])
      ).toString();
      const token = await getAuthToken();
      const url = `${API_BASE_URL}/transactions/export.csv?${search}`;
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error("Failed to export CSV");
      }
      const csvText = await response.text();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = "transactions.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        setActionNotice("Transactions CSV downloaded.");
      } else {
        await Share.share({ message: csvText, title: "transactions.csv" });
      }
    } catch (error) {
      setActionNotice(extractApiError(error).message);
    }
  };

  const handleDownloadReceipt = async (tx: any) => {
    setActionNotice("");
    try {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const token = await getAuthToken();
        const response = await fetch(`${API_BASE_URL}/transactions/${tx._id}/receipt.pdf`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!response.ok) {
          throw new Error("Failed to download PDF receipt");
        }
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = `receipt-${tx.invoiceNumber}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        setActionNotice(`Receipt ${tx.invoiceNumber} downloaded.`);
      } else {
        const res = await api.post(`/transactions/${tx._id}/receipt-token`);
        const dlToken = res.data?.dlToken;
        if (!dlToken) throw new Error("Could not generate receipt download token");
        await WebBrowser.openBrowserAsync(
          `${API_BASE_URL}/transactions/${tx._id}/receipt.pdf?dlToken=${encodeURIComponent(
            dlToken
          )}`
        );
      }
    } catch (error) {
      setActionNotice(extractApiError(error).message);
    }
  };

  const statusBadgeColors = (status: string) => {
    switch (status) {
      case "success":
        return { bg: palette.successBg, fg: palette.success };
      case "failed":
        return { bg: palette.dangerBg, fg: palette.danger };
      case "refunded":
        return { bg: palette.warningBg, fg: palette.warning };
      default:
        return { bg: palette.primarySoft, fg: palette.primary };
    }
  };

  if (!user) {
    return (
      <StateView
        mode="empty"
        title="Please login to view transactions"
        message="Sign in to inspect your payment history, audit logs, and receipts."
        actionLabel="Login"
        onAction={() => router.push("/login")}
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
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>My Transactions</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Export transactions CSV"
            onPress={handleExportCsv}
            style={[
              styles.csvBtn,
              { backgroundColor: palette.primarySoft, borderColor: palette.primary },
            ]}
          >
            <Download size={16} color={palette.primary} />
            <Text style={[styles.csvBtnText, { color: palette.primary }]}>CSV</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View
        style={[
          styles.filtersOuter,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <View style={[styles.filtersBar, { maxWidth: maxContentWidth }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {(["", "success", "pending", "failed", "refunded"] as StatusFilter[]).map((st) => {
              const active = statusFilter === st;
              return (
                <TouchableOpacity
                  key={st || "all"}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Filter status ${st || "All"}`}
                  onPress={() => setStatusFilter(st)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceSecondary,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? palette.textOnPrimary : palette.textPrimary },
                    ]}
                  >
                    {st ? st.toUpperCase() : "ALL STATUS"}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {(["", "CARD", "UPI", "COD"] as ModeFilter[]).map((md) => {
              const active = modeFilter === md;
              return (
                <TouchableOpacity
                  key={md || "all-mode"}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Filter mode ${md || "All"}`}
                  onPress={() => setModeFilter(md)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceSecondary,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? palette.textOnPrimary : palette.textPrimary },
                    ]}
                  >
                    {md || "ALL MODES"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.sortRow}>
            <TextInput
              accessibilityLabel="Minimum amount in rupees"
              style={[
                styles.minAmountInput,
                {
                  backgroundColor: palette.surfaceSecondary,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
              placeholder="Min ₹"
              placeholderTextColor={palette.textMuted}
              keyboardType="numeric"
              value={minAmountRupees}
              onChangeText={setMinAmountRupees}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Toggle sort field"
              onPress={() =>
                setSortBy((s) => (s === "createdAt" ? "amountPaise" : "createdAt"))
              }
              style={[
                styles.sortBtn,
                { backgroundColor: palette.surfaceSecondary, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.sortBtnText, { color: palette.textPrimary }]}>
                Sort: {sortBy === "createdAt" ? "Date" : "Amount"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Toggle sort direction"
              onPress={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              style={[
                styles.sortBtn,
                { backgroundColor: palette.surfaceSecondary, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.sortBtnText, { color: palette.textPrimary }]}>
                {sortDir === "desc" ? "Newest/High ↓" : "Oldest/Low ↑"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {actionNotice ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.primarySoft, borderBottomColor: palette.primary },
          ]}
        >
          <Text style={[styles.noticeText, { color: palette.primary }]}>{actionNotice}</Text>
        </View>
      ) : null}

      {isLoading && items.length === 0 ? (
        <StateView mode="loading" message="Loading transactions..." />
      ) : errorMessage && items.length === 0 ? (
        <StateView
          mode={isOffline ? "offline" : "error"}
          title="Unable to load transactions"
          message={errorMessage}
          actionLabel="Retry"
          onAction={() => fetchTransactions(null)}
        />
      ) : items.length === 0 ? (
        <StateView
          mode="empty"
          title="No transactions found"
          message="No payment records match your current filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setStatusFilter("");
            setModeFilter("");
            setMinAmountRupees("");
          }}
        />
      ) : (
        <FlatList
          style={styles.list}
          data={items}
          keyExtractor={(item) => String(item._id)}
          contentContainerStyle={[styles.listContent, { maxWidth: maxContentWidth }]}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => {
            const colors = statusBadgeColors(item.status);
            return (
              <View
                style={[
                  styles.txCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    shadowColor: palette.shadow,
                  },
                ]}
              >
                <View style={styles.txTopRow}>
                  <View style={styles.txIdBlock}>
                    <Text style={[styles.invoiceText, { color: palette.textPrimary }]}>
                      {item.invoiceNumber}
                    </Text>
                    <Text style={[styles.dateText, { color: palette.textSecondary }]}>
                      {new Date(item.createdAt).toLocaleString()} · {item.mode}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                    <Text style={[styles.statusText, { color: colors.fg }]}>
                      {String(item.status).toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.txBottomRow}>
                  <Text style={[styles.amountText, { color: palette.textPrimary }]}>
                    ₹{(Number(item.amountPaise || 0) / 100).toFixed(2)}
                  </Text>
                  <View style={styles.txActions}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`View audit log for ${item.invoiceNumber}`}
                      onPress={() => handleOpenAudit(item)}
                      style={[
                        styles.actionChip,
                        { backgroundColor: palette.surfaceSecondary, borderColor: palette.border },
                      ]}
                    >
                      <History size={15} color={palette.textPrimary} />
                      <Text style={[styles.actionChipText, { color: palette.textPrimary }]}>
                        Audit
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Download PDF receipt for ${item.invoiceNumber}`}
                      onPress={() => handleDownloadReceipt(item)}
                      style={[
                        styles.actionChip,
                        { backgroundColor: palette.primarySoft, borderColor: palette.primary },
                      ]}
                    >
                      <FileText size={15} color={palette.primary} />
                      <Text style={[styles.actionChipText, { color: palette.primary }]}>PDF</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          }}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={palette.primary} />
              </View>
            ) : null
          }
        />
      )}

      <Modal
        visible={auditModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAuditModalVisible(false)}
      >
        <View
          style={[
            styles.modalBackdrop,
            isWide && styles.modalBackdropWide,
            { backgroundColor: palette.overlay },
          ]}
        >
          <View
            style={[
              styles.modalCard,
              isWide && styles.modalCardWide,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
                Audit Trail · {auditTx?.invoiceNumber}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close audit modal"
                onPress={() => setAuditModalVisible(false)}
                style={styles.closeModalBtn}
              >
                <X size={20} color={palette.textPrimary} />
              </TouchableOpacity>
            </View>
            {auditLoading ? (
              <View style={styles.modalLoader}>
                <ActivityIndicator size="large" color={palette.primary} />
              </View>
            ) : (
              <ScrollView style={styles.modalBody}>
                {auditLogs.map((log) => (
                  <View
                    key={String(log._id)}
                    style={[styles.auditRow, { borderBottomColor: palette.border }]}
                  >
                    <Text style={[styles.auditEvent, { color: palette.textPrimary }]}>
                      {log.event} ({log.fromStatus || "init"} → {log.toStatus})
                    </Text>
                    <Text style={[styles.auditMeta, { color: palette.textSecondary }]}>
                      Actor: {log.actor} · {new Date(log.timestamp).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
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
    marginRight: 6,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "bold",
    flex: 1,
  },
  csvBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
  },
  csvBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  filtersOuter: {
    borderBottomWidth: 1,
  },
  filtersBar: {
    width: "100%",
    alignSelf: "center",
    paddingVertical: 10,
    paddingHorizontal: 15,
    gap: 10,
  },
  chipScroll: {
    flexGrow: 0,
  },
  filterChip: {
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: "center",
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  sortRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  minAmountInput: {
    width: 90,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
  },
  sortBtn: {
    flex: 1,
    minWidth: 120,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  sortBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  noticeBanner: {
    padding: 10,
    borderBottomWidth: 1,
  },
  noticeText: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    width: "100%",
    alignSelf: "center",
    padding: 15,
    paddingBottom: 32,
  },
  txCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  txTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  txIdBlock: {
    flex: 1,
    paddingRight: 10,
  },
  invoiceText: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 2,
  },
  dateText: {
    fontSize: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  txBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  amountText: {
    fontSize: 18,
    fontWeight: "bold",
  },
  txActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  footerLoader: {
    paddingVertical: 16,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdropWide: {
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    maxHeight: "75%",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
  },
  modalCardWide: {
    maxWidth: 600,
    width: "100%",
    alignSelf: "center",
    borderRadius: 16,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 15,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  closeModalBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  modalLoader: {
    padding: 32,
  },
  modalBody: {
    padding: 15,
  },
  auditRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  auditEvent: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 2,
  },
  auditMeta: {
    fontSize: 12,
  },
});
