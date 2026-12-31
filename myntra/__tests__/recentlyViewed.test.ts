import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { api } from "@/services/api";
import {
  clearRecentlyViewedUserCache,
  flushRecentlyViewedQueue,
  getLocalRecentlyViewed,
  GUEST_RV_KEY,
  mergeGuestRecentlyViewedOnLogin,
  recordRecentlyViewed,
  userQueueKey,
  userRvKey,
} from "@/services/recentlyViewed";

const mockStore = new Map<string, string>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k: string) => {
    mockStore.delete(k);
  }),
}));

jest.mock("@react-native-community/netinfo", () => ({
  fetch: jest.fn(async () => ({ isConnected: true })),
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock("@/services/api", () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

describe("Task B Frontend Hybrid Recently Viewed", () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: true });
  });

  test("offline views are queued and flushed when back online", async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });

    const product = {
      _id: "507f1f77bcf86cd799439011",
      name: "White Tee",
      brand: "Roadster",
      price: 499,
      isActive: true,
    };

    const localAfterOffline = await recordRecentlyViewed(product, "user1");
    expect(localAfterOffline).toHaveLength(1);
    expect(api.post).not.toHaveBeenCalled();
    expect(mockStore.get(userQueueKey("user1"))).toBeDefined();

    // Now come back online and flush
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: true });
    (api.post as jest.Mock).mockResolvedValueOnce({
      data: {
        merged: true,
        items: [{ productId: product._id, viewedAt: new Date().toISOString(), product }],
      },
    });

    const flushed = await flushRecentlyViewedQueue("user1");
    expect(api.post).toHaveBeenCalledWith("/recently-viewed/merge", {
      items: [{ productId: product._id, viewedAt: expect.any(String) }],
    });
    expect(flushed).toHaveLength(1);
    expect(mockStore.get(userQueueKey("user1"))).toBeUndefined();
  });

  test("clears guest list only after server confirms merge", async () => {
    const product = {
      _id: "507f1f77bcf86cd799439012",
      name: "Jacket",
      brand: "Levis",
      price: 2499,
      isActive: true,
    };

    await recordRecentlyViewed(product, null);
    expect(await getLocalRecentlyViewed(null)).toHaveLength(1);

    // Server fails merge -> guest list must NOT be cleared
    (api.post as jest.Mock).mockRejectedValueOnce(new Error("Server error"));
    await expect(mergeGuestRecentlyViewedOnLogin("user2")).rejects.toThrow("Server error");
    expect(mockStore.get(GUEST_RV_KEY)).toBeDefined();

    // Server confirms merge -> guest list IS cleared
    (api.post as jest.Mock).mockResolvedValueOnce({
      data: {
        merged: true,
        items: [{ productId: product._id, viewedAt: new Date().toISOString(), product }],
      },
    });
    const merged = await mergeGuestRecentlyViewedOnLogin("user2");
    expect(merged).toHaveLength(1);
    expect(mockStore.get(GUEST_RV_KEY)).toBeUndefined();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(GUEST_RV_KEY);
  });

  test("logout clears per-user cache and pending queue", async () => {
    mockStore.set(userRvKey("user3"), JSON.stringify([{ productId: "1" }]));
    mockStore.set(userQueueKey("user3"), JSON.stringify([{ productId: "1" }]));

    await clearRecentlyViewedUserCache("user3");

    expect(mockStore.get(userRvKey("user3"))).toBeUndefined();
    expect(mockStore.get(userQueueKey("user3"))).toBeUndefined();
  });
});
