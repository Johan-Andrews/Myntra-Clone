import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  userId: "myntra_userid",
  userName: "myntra_userName",
  userEmail: "myntra_userEmail",
  token: "myntra_authToken",
};

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const saveUserData = async (
  _id: string,
  name: string,
  email: string,
  token?: string
) => {
  await setItem(KEYS.userId, _id);
  await setItem(KEYS.userName, name);
  await setItem(KEYS.userEmail, email);
  if (token) {
    await setItem(KEYS.token, token);
  }
};

export const getUserData = async () => {
  const [_id, name, email, token] = await Promise.all([
    getItem(KEYS.userId),
    getItem(KEYS.userName),
    getItem(KEYS.userEmail),
    getItem(KEYS.token),
  ]);
  return { _id, name, email, token };
};

export const getAuthToken = async (): Promise<string | null> => {
  return getItem(KEYS.token);
};

export const clearUserData = async () => {
  await Promise.all([
    deleteItem(KEYS.userId),
    deleteItem(KEYS.userName),
    deleteItem(KEYS.userEmail),
    deleteItem(KEYS.token),
  ]);
};
