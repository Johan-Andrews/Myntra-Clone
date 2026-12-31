import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "@/services/api";
import { registerAuthLifecycleHook } from "@/context/AuthContext";

const PUSH_TOKEN_KEY = "@myntra_push_token_v1";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushRegistrationStatus =
  | { status: "registered"; token: string; platform: "ios" | "android" | "web" }
  | { status: "denied" | "unsupported"; reason: string };

async function registerWebPush(): Promise<PushRegistrationStatus> {
  if (
    typeof window === "undefined" ||
    typeof Notification === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return { status: "unsupported", reason: "Web Push is not supported in this browser." };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return { status: "denied", reason: "Browser notification permission was denied." };
  }

  let publicKey = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY || "";
  if (!publicKey) {
    try {
      const res = await api.get("/notifications/vapid-public-key");
      publicKey = res.data?.publicKey || "";
    } catch {
      publicKey = "";
    }
  }
  if (!publicKey) {
    return { status: "unsupported", reason: "VAPID public key is not configured." };
  }

  const reg = await navigator.serviceWorker.register("/sw.js");
  const existingSub = await reg.pushManager.getSubscription();
  const sub =
    existingSub ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    }));

  const subJson = sub.toJSON();
  const token = sub.endpoint;
  await api.post("/notifications/tokens", {
    token,
    platform: "web",
    subscription: subJson,
  });
  await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
  return { status: "registered", token, platform: "web" };
}

async function registerNativePush(): Promise<PushRegistrationStatus> {
  if (!Device.isDevice) {
    return {
      status: "unsupported",
      reason: "Remote push tokens require a physical device development build.",
    };
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    return { status: "denied", reason: "Notification permission was denied." };
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId;

  try {
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes.data;
    const platform = Platform.OS === "ios" ? "ios" : "android";

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
      });
    }

    await api.post("/notifications/tokens", { token, platform });
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    return { status: "registered", token, platform };
  } catch (err: any) {
    return {
      status: "unsupported",
      reason: err?.message || "Expo push token unavailable in this environment.",
    };
  }
}

export async function registerPushNotifications(): Promise<PushRegistrationStatus> {
  try {
    if (Platform.OS === "web") {
      return await registerWebPush();
    }
    return await registerNativePush();
  } catch (err: any) {
    return { status: "unsupported", reason: err?.message || "Push registration failed." };
  }
}

export async function unbindPushTokenOnLogout(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (token) {
      await api.post("/notifications/tokens/unbind", { token }).catch(() => {});
      await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    }
  } catch {
    // Non-fatal logout cleanup
  }
}

export function attachNotificationListeners(onNavigate: (url: string) => void): () => void {
  if (Platform.OS === "web") {
    return () => {};
  }

  // Handle terminated-state notification tap
  Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      const url = response?.notification?.request?.content?.data?.url;
      if (typeof url === "string" && url.startsWith("/")) {
        onNavigate(url);
      }
    })
    .catch(() => {});

  const receivedSub = Notifications.addNotificationReceivedListener(() => {
    // Foreground notifications are displayed via setNotificationHandler
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = response?.notification?.request?.content?.data?.url;
    if (typeof url === "string" && url.startsWith("/")) {
      onNavigate(url);
    }
  });

  const tokenSub = Notifications.addPushTokenListener((nextToken) => {
    const tokenStr = typeof nextToken?.data === "string" ? nextToken.data : "";
    if (!tokenStr) return;
    const platform = Platform.OS === "ios" ? "ios" : "android";
    api.post("/notifications/tokens", { token: tokenStr, platform }).catch(() => {});
    AsyncStorage.setItem(PUSH_TOKEN_KEY, tokenStr).catch(() => {});
  });

  return () => {
    receivedSub.remove();
    responseSub.remove();
    tokenSub.remove();
  };
}

registerAuthLifecycleHook({
  onLogin: async () => {
    await registerPushNotifications();
  },
  onLogout: async () => {
    await unbindPushTokenOnLogout();
  },
});
