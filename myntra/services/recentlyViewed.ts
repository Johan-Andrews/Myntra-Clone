import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { api } from "@/services/api";
import { registerAuthLifecycleHook } from "@/context/AuthContext";

export const MAX_ITEMS = 20;
export const GUEST_RV_KEY = "@myntra_rv_guest_v1";
export const userRvKey = (userId: string) => `@myntra_rv_user_${userId}_v1`;
export const userQueueKey = (userId: string) => `@myntra_rv_queue_${userId}_v1`;

export type RecentlyViewedProduct = {
  _id: string;
  name: string;
  brand: string;
  price: number;
  discount?: string;
  images?: string[];
  isActive?: boolean;
};

export type RecentlyViewedItem = {
  productId: string;
  viewedAt: string;
  product: RecentlyViewedProduct;
};

type QueuedView = {
  productId: string;
  viewedAt: string;
};

function mergeLocalLists(
  existing: RecentlyViewedItem[],
  incoming: RecentlyViewedItem[]
): RecentlyViewedItem[] {
  const byId = new Map<string, RecentlyViewedItem>();
  for (const item of [...existing, ...incoming]) {
    if (!item?.productId || item.product?.isActive === false) continue;
    const prev = byId.get(item.productId);
    const incomingTs = new Date(item.viewedAt).getTime();
    const prevTs = prev ? new Date(prev.viewedAt).getTime() : -1;
    if (!prev || incomingTs >= prevTs) {
      byId.set(item.productId, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
    .slice(0, MAX_ITEMS);
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Non-fatal storage error
  }
}

function normalizeServerItems(serverItems: any[]): RecentlyViewedItem[] {
  if (!Array.isArray(serverItems)) return [];
  return serverItems
    .filter((entry) => entry?.product && entry.product.isActive !== false)
    .map((entry) => ({
      productId: String(entry.productId || entry.product._id),
      viewedAt: new Date(entry.viewedAt).toISOString(),
      product: entry.product,
    }))
    .slice(0, MAX_ITEMS);
}

export async function getLocalRecentlyViewed(userId?: string | null): Promise<RecentlyViewedItem[]> {
  const key = userId ? userRvKey(userId) : GUEST_RV_KEY;
  const list = await readJson<RecentlyViewedItem[]>(key, []);
  return list.filter((item) => item?.product && item.product.isActive !== false);
}

async function enqueuePendingView(userId: string, item: QueuedView): Promise<void> {
  const key = userQueueKey(userId);
  const current = await readJson<QueuedView[]>(key, []);
  const byId = new Map<string, QueuedView>();
  for (const q of [...current, item]) {
    const prev = byId.get(q.productId);
    if (!prev || new Date(q.viewedAt).getTime() >= new Date(prev.viewedAt).getTime()) {
      byId.set(q.productId, q);
    }
  }
  await writeJson(key, Array.from(byId.values()));
}

export async function flushRecentlyViewedQueue(userId: string): Promise<RecentlyViewedItem[] | null> {
  const key = userQueueKey(userId);
  const queued = await readJson<QueuedView[]>(key, []);
  if (queued.length === 0) return null;

  const net = await NetInfo.fetch();
  if (net.isConnected === false) {
    return null;
  }

  const res = await api.post("/recently-viewed/merge", { items: queued });
  // Clear pending queue only after server confirms merge
  await AsyncStorage.removeItem(key);
  const normalized = normalizeServerItems(res.data?.items);
  await writeJson(userRvKey(userId), normalized);
  return normalized;
}

export async function recordRecentlyViewed(
  product: RecentlyViewedProduct,
  userId?: string | null,
  viewedAtInput?: Date
): Promise<RecentlyViewedItem[]> {
  if (!product?._id || product.isActive === false) {
    return getLocalRecentlyViewed(userId);
  }

  const now = new Date();
  const rawDate = viewedAtInput ?? now;
  const clampedDate = rawDate.getTime() > now.getTime() ? now : rawDate;
  const viewedAt = clampedDate.toISOString();

  const newEntry: RecentlyViewedItem = {
    productId: String(product._id),
    viewedAt,
    product,
  };

  const storageKey = userId ? userRvKey(userId) : GUEST_RV_KEY;
  const existing = await getLocalRecentlyViewed(userId);
  const updatedLocal = mergeLocalLists(existing, [newEntry]);
  await writeJson(storageKey, updatedLocal);

  if (userId) {
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        await enqueuePendingView(userId, { productId: newEntry.productId, viewedAt });
        return updatedLocal;
      }
      const res = await api.post("/recently-viewed", {
        productId: newEntry.productId,
        viewedAt,
      });
      const serverNormalized = normalizeServerItems(res.data?.items);
      await writeJson(userRvKey(userId), serverNormalized);
      return serverNormalized;
    } catch {
      await enqueuePendingView(userId, { productId: newEntry.productId, viewedAt });
    }
  }

  return updatedLocal;
}

export async function mergeGuestRecentlyViewedOnLogin(userId: string): Promise<RecentlyViewedItem[]> {
  const guestItems = await getLocalRecentlyViewed(null);
  const payloadItems = guestItems.map((item) => ({
    productId: item.productId,
    viewedAt: item.viewedAt,
  }));

  if (payloadItems.length > 0) {
    const res = await api.post("/recently-viewed/merge", { items: payloadItems });
    if (res.data?.merged) {
      // Clear guest list only after server confirms merge
      await AsyncStorage.removeItem(GUEST_RV_KEY);
    }
    const normalized = normalizeServerItems(res.data?.items);
    await writeJson(userRvKey(userId), normalized);
    return normalized;
  }

  return fetchRecentlyViewed(userId);
}

export async function fetchRecentlyViewed(userId?: string | null): Promise<RecentlyViewedItem[]> {
  if (!userId) {
    return getLocalRecentlyViewed(null);
  }

  try {
    const net = await NetInfo.fetch();
    if (net.isConnected === false) {
      return getLocalRecentlyViewed(userId);
    }
    await flushRecentlyViewedQueue(userId);
    const res = await api.get("/recently-viewed");
    const normalized = normalizeServerItems(res.data?.items);
    await writeJson(userRvKey(userId), normalized);
    return normalized;
  } catch {
    return getLocalRecentlyViewed(userId);
  }
}

export async function clearRecentlyViewedUserCache(userId: string | null): Promise<void> {
  if (!userId) return;
  await Promise.all([
    AsyncStorage.removeItem(userRvKey(userId)),
    AsyncStorage.removeItem(userQueueKey(userId)),
  ]);
}

// Automatically merge guest views on login and clear per-user cache on logout
registerAuthLifecycleHook({
  onLogin: async (authUser) => {
    await mergeGuestRecentlyViewedOnLogin(authUser._id);
  },
  onLogout: async (previousUserId) => {
    await clearRecentlyViewedUserCache(previousUserId);
  },
});
