import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, ColorSchemeName } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ThemePalette, tokens } from "./tokens";
import { ThemePreference, ThemeRegistry } from "./registry";

const THEME_STORAGE_KEY = "@myntra_theme_preference_v1";

type ThemeContextValue = {
  preference: ThemePreference;
  palette: ThemePalette;
  tokens: typeof tokens;
  isDark: boolean;
  isThemeLoaded: boolean;
  availableThemes: ThemePalette[];
  setThemePreference: (pref: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(
    typeof Appearance?.getColorScheme === "function"
      ? Appearance.getColorScheme() ?? "light"
      : "light"
  );
  const [isThemeLoaded, setIsThemeLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!mounted || !stored) return;
        if (stored === "system" || ThemeRegistry.has(stored)) {
          setPreference(stored);
        }
      })
      .catch(() => {
        // Keep default "system" on storage read error
      })
      .finally(() => {
        if (mounted) setIsThemeLoaded(true);
      });

    const subscription =
      typeof Appearance?.addChangeListener === "function"
        ? Appearance.addChangeListener(({ colorScheme }) => {
            setSystemScheme(colorScheme ?? "light");
          })
        : null;

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  const setThemePreference = async (next: ThemePreference) => {
    const valid = next === "system" || ThemeRegistry.has(next) ? next : "system";
    setPreference(valid);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // Non-fatal persistence error
    }
  };

  const palette = useMemo(
    () => ThemeRegistry.resolve(preference, systemScheme === "dark" ? "dark" : "light"),
    [preference, systemScheme]
  );

  const availableThemes = useMemo(() => ThemeRegistry.list(), []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      palette,
      tokens,
      isDark: palette.isDark,
      isThemeLoaded,
      availableThemes,
      setThemePreference,
    }),
    [preference, palette, isThemeLoaded, availableThemes]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside AppThemeProvider");
  }
  return ctx;
}
