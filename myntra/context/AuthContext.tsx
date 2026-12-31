import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/services/api";
import { clearUserData, getUserData, saveUserData } from "@/utils/storage";

export type AuthUser = {
  _id: string;
  name: string;
  email: string;
};

type AuthContextType = {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthUser | null;
  Signup: (fullName: string, email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

type AuthLifecycleHook = {
  onLogin?: (user: AuthUser) => Promise<void> | void;
  onLogout?: (previousUserId: string | null) => Promise<void> | void;
};

const lifecycleHooks: AuthLifecycleHook[] = [];

export function registerAuthLifecycleHook(hook: AuthLifecycleHook): () => void {
  lifecycleHooks.push(hook);
  return () => {
    const idx = lifecycleHooks.indexOf(hook);
    if (idx !== -1) lifecycleHooks.splice(idx, 1);
  };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await getUserData();
        if (data._id && data.name && data.email && data.token) {
          setUser({ _id: data._id, name: data.name, email: data.email });
          setIsAuthenticated(true);
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const runLoginHooks = async (authUser: AuthUser) => {
    for (const hook of lifecycleHooks) {
      if (hook.onLogin) {
        try {
          await hook.onLogin(authUser);
        } catch (err) {
          console.warn("Auth login hook error:", err);
        }
      }
    }
  };

  const login = async (email: string, password: string) => {
    const res = await api.post("/user/login", { email, password });
    const { user: data, token } = res.data;
    const displayName = data?.fullName || data?.name;
    if (!data?._id || !displayName || !token) {
      throw new Error("Invalid authentication response from server");
    }
    const authUser: AuthUser = {
      _id: data._id,
      name: displayName,
      email: data.email,
    };
    await saveUserData(authUser._id, authUser.name, authUser.email, token);
    setUser(authUser);
    setIsAuthenticated(true);
    await runLoginHooks(authUser);
  };

  const Signup = async (fullName: string, email: string, password: string) => {
    const res = await api.post("/user/signup", { fullName, email, password });
    const { user: data, token } = res.data;
    const displayName = data?.fullName || data?.name;
    if (!data?._id || !displayName || !token) {
      throw new Error("Invalid signup response from server");
    }
    const authUser: AuthUser = {
      _id: data._id,
      name: displayName,
      email: data.email,
    };
    await saveUserData(authUser._id, authUser.name, authUser.email, token);
    setUser(authUser);
    setIsAuthenticated(true);
    await runLoginHooks(authUser);
  };

  const logout = async () => {
    const previousUserId = user?._id ?? null;
    for (const hook of lifecycleHooks) {
      if (hook.onLogout) {
        try {
          await hook.onLogout(previousUserId);
        } catch (err) {
          console.warn("Auth logout hook error:", err);
        }
      }
    }
    await clearUserData();
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isLoading, user, Signup, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext)!;
